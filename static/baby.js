// 수유 시간 코스 화면 동작. 계산과 그리기는 빌드 때와 같은 파일(/plan.js, /planview.js)을 씁니다.
import { makePlan, refeed, toQuery, briefing, hm } from '/plan.js';
import { planHtml, headline, bandPos } from '/planview.js';
import { initFeedMode } from '/feed-mode.js';
import { NOTICES, CALENDAR_SLOW_MS, CALENDAR_LIMIT_MS, staleText } from '/notices.js';

const D = window.BABY;
const TRY = new URLSearchParams(location.search).get('try'); // /help/의 "화면에서 보기"
if (TRY === 'empty') D.places = [];
const $ = (s) => document.querySelector(s);
const form = $('#plan-form');
const live = $('#plan-live');
const feedback = $('#plan-feedback');
const dateBox = $('#plan-date');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const KEY = 'wegocan.course';
const home = $('#baby-app').hasAttribute('data-home');
const base = `/baby/${D.id}/`; // 첫 화면에서 짠 코스도 지역 주소로 공유합니다
let state = Object.fromEntries(new URLSearchParams(location.search));
let plan = null;
let feedMode = null;

const kst = (add = 0) => new Date(Date.now() + 9 * 3600e3 + add * 864e5);
const today = (add = 0) => kst(add).toISOString().slice(0, 10);
const nowMin = () => kst().getUTCHours() * 60 + kst().getUTCMinutes();
const validDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '') && !Number.isNaN(Date.parse(d)) && d >= today();
const md = (d) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;
const waitText = (m) => (m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`);

function say(text, bad = false) {
  feedback.textContent = '';
  feedback.classList.toggle('is-bad', bad);
  setTimeout(() => { feedback.textContent = text; }, 30);
}

// ---------- 저장: 이 휴대폰에만 남습니다. 막혀 있으면 저장 없이 그대로 씁니다. ----------
function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
function save() {
  if (!plan.stops.length) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({
      region: D.id, name: D.name, date: dateBox.value, q: toQuery(plan.input),
      stops: plan.stops.map((s) => s.p.n), feeds: plan.feeds.map((f) => ({ at: f.at, n: f.name, ok: f.ok, fed: !!f.fed })),
    }));
  } catch { /* 저장이 막힌 브라우저 */ }
}
function savedCard() {
  const box = $('#saved-course');
  const c = load();
  box.hidden = true;
  if (location.search || !c || !Array.isArray(c.feeds) || !Array.isArray(c.stops) || !/^[a-z]+$/.test(c.region || '')) return;
  const isToday = c.date === today();
  const next = isToday ? c.feeds.find((f) => !f.fed && f.at >= nowMin() - 20) : null;
  const wait = next ? next.at - nowMin() : 0;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
  const when = isToday ? '오늘 코스' : c.date > today() ? `${md(c.date)} 코스` : '지난번 코스';
  const title = next ? (wait > 0 ? `다음 수유까지 ${waitText(wait)}` : '지금 수유할 때예요') : `${c.name} ${c.stops.length}곳`;
  const desc = next ? `${hm(next.at)} ${next.n}${next.ok ? '' : ' (수유실 기록 없음)'}` : c.stops.join(' → ');
  const go = el('a', 'inline-btn inline-btn--marker', '이어 보기');
  go.href = `/baby/${c.region}/?${c.q}&date=${encodeURIComponent(c.date)}`;
  go.setAttribute('aria-label', `${when} 이어 보기`);
  const del = el('button', 'text-action-btn', '지우기');
  del.type = 'button';
  del.setAttribute('aria-label', '저장된 코스 지우기');
  del.addEventListener('click', () => { try { localStorage.removeItem(KEY); } catch { /* 무시 */ } box.hidden = true; });
  const row = el('div', 'saved-row', '');
  row.append(go, del);
  box.replaceChildren(el('p', 'field-label', when), el('p', 'saved-title', title), el('p', 'saved-desc', desc), row);
  box.hidden = false;
}

// ---------- 유모차가 물결 길을 따라 굴러갑니다: 첫 수유까지, 나들이 날에는 지금 시각까지 ----------
let raf = 0;
function rideTo(m) {
  const el = $('.band-rider');
  if (!el || !plan.stops.length) return;
  cancelAnimationFrame(raf);
  const a = plan.stops[0].arrive;
  const put = (t) => { const p = bandPos(plan, t); el.style.left = `${p.x * 100}%`; el.style.top = `${p.y * 100}%`; };
  if (still.matches) { put(m); return; }
  const t0 = performance.now();
  const ms = 1500;
  el.classList.add('is-rolling');
  const step = (t) => {
    const k = Math.min(1, Math.max(0, (t - t0) / ms));
    put(a + (m - a) * (1 - (1 - k) ** 3));
    if (k < 1 && el.isConnected) raf = requestAnimationFrame(step); else el.classList.remove('is-rolling');
  };
  put(a);
  raf = requestAnimationFrame(step);
}

const isDay = () => dateBox.value === today() && plan.stops.length && nowMin() >= plan.stops[0].arrive - 60 && nowMin() <= plan.end + 60;

function draw({ push = false, focus = false, ride = true } = {}) {
  plan = makePlan(D.places, state);
  const { input } = plan;
  form.at.value = hm(input.at);
  form.last.value = hm(input.last);
  form.gap.value = String(input.gap);
  form.hours.value = String(input.hours);
  form.must.value = input.must;
  if (input.must) $('.plan-more').open = true; // 고른 곳이 무엇인지 보이게
  $('#plan-result').innerHTML = planHtml(plan, { region: D.name, models: D.models, week: D.week });
  document.querySelectorAll('[data-swap],.plan-fed').forEach((b) => { b.hidden = false; });
  dayTools();
  feedMode?.label();
  $('#plan-actions').hidden = !plan.stops.length && !input.no.length;
  $('.plan-cal').hidden = !plan.stops.length;
  $('#plan-share').hidden = !plan.stops.length;
  if (push) {
    history.replaceState(null, '', `${location.pathname}?${toQuery(input, { date: validDate(state.date) ? state.date : '' })}`);
    $('#saved-course').hidden = true;
    save();
  }
  calendarLink();
  if (ride && plan.stops.length) rideTo(isDay() ? nowMin() : (plan.feeds[0]?.at ?? plan.stops[0].arrive));
  if (focus) goResult();
}

// 나들이 날에만: 아직 안 한 첫 수유에 "지금 먹였어요"
function dayTools() {
  const day = isDay();
  const next = plan.feeds.findIndex((f) => !f.fed);
  document.querySelectorAll('.plan-fed').forEach((box) => { box.querySelector('[data-now]').hidden = !(day && Number(box.dataset.fed) === next); });
}

function goResult() {
  live.textContent = headline(plan);
  const t = $('#plan-title');
  t.focus({ preventScroll: true });
  t.scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' });
}

function calendarLink() {
  const date = validDate(dateBox.value) ? dateBox.value : today(1);
  $('#plan-ics').href = `/api/alarm?${toQuery(plan.input, { region: TRY === 'calendar' ? 'none' : D.id, date })}`;
}

const formState = () => ({ at: form.at.value, last: form.last.value, gap: form.gap.value, hours: form.hours.value, must: form.must.value, no: state.no, date: state.date });

function apply() {
  // 꼭 가고 싶은 곳으로 다시 고른 장소는 뺀 목록에서 되돌립니다. 조건을 바꾸면 먹인 시각은 처음부터 다시 셉니다.
  const next = formState();
  next.no = String(next.no || '').split(',').filter((k) => k && k !== next.must).join(',');
  state = next;
  say('');
  draw({ push: true });
  live.textContent = headline(plan);
}
form.addEventListener('submit', (e) => { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); goResult(); });
// 고르는 즉시 아래 코스가 바뀝니다. 시각은 아이폰에서 돌리는 동안에도 값이 바뀌므로 다 고르고 나올 때 한 번만 반영합니다.
form.addEventListener('change', (e) => { if (e.target.type !== 'time') apply(); });
form.must.addEventListener('change', apply); // 이 칸은 결과 아래에 있어 양식의 change가 닿지 않습니다
for (const t of [form.at, form.last]) t.addEventListener('blur', () => { if (t.value && t.value !== hm(plan.input[t.name])) apply(); });

$('#plan-result').addEventListener('click', (e) => {
  const swap = e.target.closest('[data-swap]');
  if (swap) {
    const k = swap.dataset.swap;
    const now = formState();
    state = { ...now, must: now.must === k ? '' : now.must, no: [...plan.input.no, k].join(',') };
    draw({ push: true, focus: true });
    return;
  }
  const btn = e.target.closest('.plan-fed button');
  if (!btn) return;
  const i = Number(btn.parentElement.dataset.fed);
  const at = btn.hasAttribute('data-now') ? nowMin() : plan.feeds[i].at + Number(btn.dataset.d);
  // 앞선 수유는 시간표대로 먹인 것으로 봅니다.
  const fed = [...plan.feeds.slice(0, i).map((f) => f.at), refeed(D.places, plan, i, at).input.fed.at(-1)];
  const which = btn.hasAttribute('data-now') ? '[data-now]' : `[data-d="${btn.dataset.d}"]`;
  state = { ...formState(), no: plan.input.no.join(','), fed: fed.map(hm).join(','), took: plan.input.took.slice(0, i).join(',') };
  const top = btn.getBoundingClientRect().top;
  draw({ push: true, ride: false });
  const nextFeed = plan.feeds[i + 1];
  live.textContent = `${hm(plan.feeds[i].at)}에 먹인 것으로 다시 짰어요. 다음 수유는 ${nextFeed ? `${hm(nextFeed.at)} ${nextFeed.name}` : `${hm(plan.nextFeed)}쯤`}.`;
  // 누른 단추가 손가락 밑에 그대로 있게 합니다.
  const back = document.querySelector(`.plan-fed[data-fed="${i}"] ${which}:not([hidden])`) || document.querySelector(`.plan-fed[data-fed="${i}"] button:not([hidden])`);
  if (back) { back.focus({ preventScroll: true }); window.scrollBy(0, back.getBoundingClientRect().top - top); }
});

$('#plan-reset').addEventListener('click', () => {
  state = {};
  history.replaceState(null, '', location.pathname);
  say('');
  draw({ focus: true });
});

dateBox.min = today();
dateBox.value = validDate(state.date) ? state.date : today(1);
dateBox.addEventListener('change', () => {
  if (!validDate(dateBox.value)) { dateBox.value = today(1); say('지난 날은 고를 수 없어 내일로 맞췄어요.'); }
  state.date = dateBox.value;
  history.replaceState(null, '', `${location.pathname}?${toQuery(plan.input, { date: dateBox.value })}`);
  save();
  dayTools();
  calendarLink();
});
// 달력 파일은 서버에서 만듭니다. 먼저 받아지는지 보고, 안 되면 화면에 알립니다.
$('#plan-ics').addEventListener('click', async (e) => {
  e.preventDefault();
  save();
  const { href } = e.currentTarget;
  const slow = setTimeout(() => say(NOTICES.calendarSlow), CALENDAR_SLOW_MS);
  try {
    const stop = new AbortController();
    const limit = setTimeout(() => stop.abort(), CALENDAR_LIMIT_MS);
    const res = await fetch(href, { signal: stop.signal });
    clearTimeout(limit);
    const body = res.ok ? await res.text() : '';
    if (!body.startsWith('BEGIN:VCALENDAR')) throw new Error(String(res.status));
    clearTimeout(slow);
    say('');
    location.href = href;
  } catch {
    clearTimeout(slow);
    say(navigator.onLine === false ? NOTICES.calendarOffline : NOTICES.calendarFail, true);
  }
});

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 아래 방법으로 */ }
  const t = document.createElement('textarea');
  t.value = text;
  t.setAttribute('readonly', '');
  t.style.cssText = 'position:fixed;top:0;opacity:0';
  document.body.append(t);
  t.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  t.remove();
  return ok;
}

$('#plan-share').addEventListener('click', async () => {
  save();
  const url = `${location.origin}${base}?${toQuery(plan.input, { date: dateBox.value })}`;
  const text = briefing(plan, D.name, D.week);
  if (navigator.share) {
    try { await navigator.share({ title: '아기 수유 시간 코스', text, url }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  say(await copy(`${text}\n\n코스 보기: ${url}`) ? '코스를 복사했어요. 채팅방에 붙여 넣으세요.' : '복사가 막혀 있어요. 주소창의 링크를 보내 주세요.');
});

// 다음 측정일에서 사흘이 지나도 새 자료가 없으면 지난 자료라고 알립니다. AI 코스 굴러가기와 같은 기준입니다.
if (D.nextWeek && Date.now() > Date.parse(`${D.nextWeek}T00:00:00+09:00`) + 3 * 864e5) {
  const [, m, d] = D.nextWeek.split('-').map(Number);
  $('#baby-stale').textContent = staleText(m, d, D.week);
  $('#baby-stale').hidden = false;
}

draw();
savedCard();
feedMode = initFeedMode({
  places: D.places,
  getPlan: () => plan,
  isDay: () => !!isDay(),
  // 되돌리기: 재기 전 코스로
  restore: () => { const old = { state: { ...state }, url: location.href, date: dateBox.value }; return () => { state = old.state; dateBox.value = old.date; draw(); history.replaceState(null, '', old.url); save(); }; },
  apply: (out) => {
    const s = out.state;
    if (out.kind === 'now') dateBox.value = today();
    state = { ...s, no: s.no.join(','), fed: s.fed.join(','), took: s.took.join(','), date: dateBox.value };
    draw({ push: true });
    return plan.feeds.find((f) => !f.fed) || { at: plan.nextFeed, name: '코스가 끝난 뒤', ok: true, after: true };
  },
});
if (TRY === 'calendar') { say('[시험 보기] "수유 알림 달력에 넣기"를 누르면 실패 안내가 나와요.'); $('#plan-actions').scrollIntoView({ block: 'center' }); }
window.loadDone?.();
if (location.search && !home && TRY !== 'calendar') $('#plan-title').scrollIntoView({ block: 'start' });
// 열어 둔 채로 시간이 지나면 남은 시간과 "지금 먹였어요"를 맞춥니다.
document.addEventListener('visibilitychange', () => { if (!document.hidden) { dayTools(); savedCard(); } });
