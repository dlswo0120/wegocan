// 수유 시간 코스 화면 동작. 계산과 그리기는 빌드 때와 같은 파일(/plan.js, /planview.js)을 씁니다.
import { makePlan, toQuery, briefing, hm } from '/plan.js';
import { planHtml, headline } from '/planview.js';

const D = window.BABY;
const $ = (s) => document.querySelector(s);
const form = $('#plan-form');
const live = $('#plan-live');
const feedback = $('#plan-feedback');
const dateBox = $('#plan-date');
let state = Object.fromEntries(new URLSearchParams(location.search));
let plan = null;

const today = (add = 0) => new Date(Date.now() + 9 * 3600e3 + add * 864e5).toISOString().slice(0, 10);
const validDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && d >= today();

function say(text) {
  feedback.textContent = '';
  setTimeout(() => { feedback.textContent = text; }, 30);
}

function draw({ push = false, focus = false } = {}) {
  plan = makePlan(D.places, state);
  const { input } = plan;
  form.at.value = hm(input.at);
  form.last.value = hm(input.last);
  form.gap.value = String(input.gap);
  form.hours.value = String(input.hours);
  form.must.value = input.must;
  $('#plan-result').innerHTML = planHtml(plan, { region: D.name, models: D.models });
  document.querySelectorAll('[data-swap]').forEach((b) => { b.hidden = false; });
  $('#plan-actions').hidden = !plan.stops.length && !input.no.length;
  $('.plan-cal').hidden = !plan.stops.length;
  $('#plan-share').hidden = !plan.stops.length;
  if (push) history.replaceState(null, '', `${location.pathname}?${toQuery(input)}`);
  calendarLink();
  if (focus) {
    live.textContent = headline(plan);
    const t = $('#plan-title');
    t.focus({ preventScroll: true });
    t.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
}

function calendarLink() {
  const date = validDate(dateBox.value) ? dateBox.value : today(1);
  $('#plan-ics').href = `/api/alarm?${toQuery(plan.input, { region: D.id, date })}`;
}

const formState = () => ({ at: form.at.value, last: form.last.value, gap: form.gap.value, hours: form.hours.value, must: form.must.value, no: state.no });

form.addEventListener('submit', (e) => {
  e.preventDefault();
  // 꼭 가고 싶은 곳으로 다시 고른 장소는 뺀 목록에서 되돌립니다.
  const next = formState();
  next.no = String(next.no || '').split(',').filter((k) => k && k !== next.must).join(',');
  state = next;
  say('');
  draw({ push: true, focus: true });
});

$('#plan-result').addEventListener('click', (e) => {
  const b = e.target.closest('[data-swap]');
  if (!b) return;
  const k = b.dataset.swap;
  const input = plan.input;
  state = { at: hm(input.at), last: hm(input.last), gap: input.gap, hours: input.hours, must: input.must === k ? '' : input.must, no: [...input.no, k].join(',') };
  draw({ push: true, focus: true });
});

$('#plan-reset').addEventListener('click', () => {
  state = {};
  history.replaceState(null, '', location.pathname);
  say('');
  draw({ focus: true });
});

dateBox.min = today();
dateBox.value = today(1);
dateBox.addEventListener('change', () => {
  if (!validDate(dateBox.value)) { dateBox.value = today(1); say('지난 날은 고를 수 없어 내일로 맞췄어요.'); }
  calendarLink();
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
  const url = `${location.origin}${location.pathname}?${toQuery(plan.input)}`;
  const text = briefing(plan, D.name, D.week);
  if (navigator.share) {
    try { await navigator.share({ title: '아기 수유 시간 코스', text, url }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  say(await copy(`${text}\n\n코스 보기: ${url}`) ? '코스를 복사했어요. 채팅방에 붙여 넣으세요.' : '복사가 막혀 있어요. 주소창의 링크를 보내 주세요.');
});

// 다음 측정일에서 사흘이 지나도 새 자료가 없으면 지난 자료라고 알립니다. 첫 화면과 같은 기준입니다.
if (D.nextWeek && Date.now() > Date.parse(`${D.nextWeek}T00:00:00+09:00`) + 3 * 864e5) {
  const [, m, d] = D.nextWeek.split('-').map(Number);
  $('#baby-stale').textContent = `${m}월 ${d}일 측정을 아직 받지 못했어요. 지금 코스는 ${D.week} 자료로 짠 거예요.`;
  $('#baby-stale').hidden = false;
}

draw();
if (location.search) $('#plan-title').scrollIntoView({ block: 'start' });
