// 수유 시간 코스 페이지: 첫 화면(/), 지역 고르기(/baby/), 지역별 코스(/baby/{지역}/).
// 계산은 lib/plan.mjs, 결과 화면은 lib/planview.mjs. 첫 화면과 지역 페이지는 같은 틀을 씁니다.
import { esc, weekLabel } from './lib/html.js';
import { makePlan, DEFAULTS, GAPS, HOURS, gapText, hm } from './lib/plan.mjs';
import { planHtml, roomText, womenOnly, PHONE } from './lib/planview.mjs';

const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
const objMark = (name) => { const c = name.charCodeAt(name.length - 1); return c >= 0xac00 && (c - 0xac00) % 28 ? '을' : '를'; };
const md = (w) => { const [, m, d] = String(w).split('-'); return `${Number(m)}월 ${Number(d)}일`; };
const n = (x) => Number(x).toLocaleString('ko-KR');
export const regionPath = (id, must) => `/baby/${id}/${must ? `?must=${encodeURIComponent(must)}` : ''}`;

const chips = (regions, cur) => regions.map((r) => `<a class="question-chip" href="/baby/${r.id}/"${r.id === cur ? ' aria-current="true"' : ''}>${esc(r.name)}</a>`).join('\n          ');
const options = (list, cur, label) => list.map((v) => `<option value="${v}"${v === cur ? ' selected' : ''}>${label(v)}</option>`).join('');

const RULES = [
  'GenRank.com이 모은 이번 주 AI 답에서 추천된 곳 가운데, 한국관광공사 무장애 여행 정보로 ‘아기와 함께 통과’인 곳만 씁니다. 음식점, 숙소, 물놀이장은 뺍니다.',
  '마지막 수유 시각에 고른 간격을 더해 다음 수유 시각을 정합니다. 그 시각에 수유실 기록이 있는 곳에 있도록 순서와 머무는 시간을 맞춥니다. 45분까지 당기거나 20분까지 늦춥니다.',
  '폰을 엎어 잰 시각이나 누른 시각을 넣으면, 이미 다녀온 곳은 그대로 두고 남은 시간만 다시 짭니다. 25분보다 오래 먹이면 그만큼 더 머뭅니다. 기울기와 잰 시간은 휴대폰 밖으로 보내지 않습니다.',
  '조건이 같으면 여러 AI가 추천한 곳, 가까운 곳, 수유실 위치가 적힌 곳, 기저귀 교환대가 있는 곳을 먼저 고릅니다.',
  '이동 시간은 직선거리로 어림한 값입니다. 가까우면 유모차로 걷는 속도로, 멀면 차로 가며 타고 내리는 15분을 더합니다. 길이 막히면 더 걸립니다.',
  '문 여는 시간과 쉬는 날, 수유실을 지금 쓸 수 있는지는 확인하지 못합니다. 가기 전에 꼭 확인해 주세요.',
];

function mustPick(r) {
  const names = [...r.places].sort((a, b) => a.n.localeCompare(b.n, 'ko'));
  return `<details class="plan-more"><summary>꼭 가고 싶은 곳이 있어요</summary>
          <label class="plan-field"><span class="sr-only">꼭 가고 싶은 곳</span>
          <select name="must" form="plan-form">
            <option value="">없음 (알아서 골라 주세요)</option>
            ${names.map((p) => `<option value="${esc(p.k)}">${esc(p.n)}${p.room ? ' (수유실 있음)' : ''}</option>`).join('\n            ')}
          </select></label>
        </details>`;
}

function form(r) {
  return `<form id="plan-form" class="plan-form">
        <div class="plan-times">
          <label class="plan-field"><span class="field-label">첫 장소 도착</span><input type="time" name="at" value="${hm(DEFAULTS.at)}" min="07:00" max="17:00" step="300" required /></label>
          <label class="plan-field"><span class="field-label">마지막 수유</span><input type="time" name="last" value="${hm(DEFAULTS.last)}" step="300" required /></label>
          <label class="plan-field"><span class="field-label">수유 간격</span><select name="gap">${options(GAPS, DEFAULTS.gap, gapText)}</select></label>
          <label class="plan-field"><span class="field-label">나들이 시간</span><select name="hours">${options(HOURS, DEFAULTS.hours, (v) => `${v}시간`)}</select></label>
        </div>
        <noscript><p class="plan-note">시간을 바꾸려면 자바스크립트가 필요해요. 아래는 10시에 도착하는 예시 코스예요.</p></noscript>
      </form>`;
}

// 예시 코스 두 줄: AI가 부른 순서 / 순서만 바꾼 것
const storyLine = (stops) => `<ol class="order-line">${stops.map((s) => `<li><span class="order-time">${hm(s.arrive)}</span> <a href="/p/${esc(s.k)}/">${esc(s.n)}</a>${s.feeds.map((f) => `<span class="order-feed order-feed--${f.ok ? 'ok' : 'no'}">${hm(f.due)} 수유, ${f.ok ? '수유실 있음' : '수유실 기록 없음'}</span>`).join('')}</li>`).join('')}</ol>`;

export function orderSection(fact, site, { link = true } = {}) {
  if (!fact || !fact.feeds) return '';
  const e = fact.example;
  const pct = Math.round((fact.ok / fact.feeds) * 100);
  return `<section class="order-fact" aria-labelledby="order-title">
        <h2 id="order-title" class="section-heading">AI가 부른 순서대로 다니면, 수유할 때 수유실은?</h2>
        <p class="bottom-fact-number">${n(fact.feeds)}번 중 ${n(fact.ok)}번</p>
        <div class="order-bar" role="img" aria-label="수유 ${fact.feeds}번 가운데 ${fact.ok}번, ${pct}퍼센트만 수유실 기록이 있는 곳"><span style="width:${pct}%"></span></div>
        <p class="bottom-fact-desc">이번 주 AI 답에서 코스 ${n(fact.courses)}개를 뽑아 부른 순서 그대로 다녀 봤어요. 낮 12시와 오후 3시에 먹인다면 <strong>${pct}%만</strong> 수유실 기록이 있는 곳이었어요. 장소는 그대로 두고 <strong>순서만 바꿔도</strong> ${n(fact.improved)}개 코스가 나아져 ${n(fact.best)}번이 됩니다.</p>
        ${e ? `<div class="order-example">
          <p class="field-label"><a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">“${esc(e.text)}” ${esc(e.model)}의 답</a> (${esc(weekLabel(site.week))})</p>
          <p class="order-label">AI가 부른 순서 · 수유 ${e.feeds}번 중 ${e.ok}번</p>
          ${storyLine(e.before)}
          <p class="order-label order-label--good">순서만 바꾸면 · ${e.feeds}번 중 ${e.best}번</p>
          ${storyLine(e.after)}
        </div>` : ''}
        ${link ? '<a class="bottom-fact-link" href="/facts/#order">어떻게 셌는지, AI별로 보기</a>' : ''}
      </section>`;
}

function newPlaces(regions, only) {
  return regions.filter((r) => !only || r.id === only).flatMap((r) => r.places.filter((p) => p.nw && p.room).map((p) => ({ r, p })));
}

function againSection(regions, site, only) {
  const fresh = newPlaces(regions, only);
  return `<section class="prose-section" aria-labelledby="again-title">
        <h2 id="again-title" class="section-heading">다음 나들이 때 다시 오세요</h2>
        <ul class="again-list">
          <li><strong>코스가 이 휴대폰에 남아요.</strong> 나들이 날 다시 열면 다음 수유까지 몇 분 남았는지 보여 드려요. 회원 가입은 없습니다.</li>
          <li><strong>매주 새 추천이 들어와요.</strong> GenRank.com이 일요일마다 AI 6곳에 다시 묻습니다. ${fresh.length
    ? `이번 주(${md(site.week)})에 처음 나온 수유실 있는 곳은 ${fresh.slice(0, 5).map(({ p }) => `<a href="/p/${esc(p.k)}/">${esc(p.n)}</a>`).join(', ')}${fresh.length > 5 ? ` 등 ${fresh.length}곳` : ''}입니다.`
    : `이번 주(${md(site.week)})에는 ${only ? '이 지역에 ' : ''}처음 나온 수유실 있는 곳이 없어요.`} <a href="/genrank-weekly.ics">새 측정일을 달력에 넣기</a></li>
        </ul>
      </section>`;
}

function page(r, regions, site, ctx, { home }) {
  const models = Object.fromEntries(site.models.map((m) => [m.id, m.name]));
  const plan = makePlan(r.places, {});
  const women = r.rooms.filter((p) => womenOnly(p.note)).length;
  const total = regions.reduce((a, x) => a + x.rooms.length, 0);
  const heading = home
    ? '다음 수유 때, <mark class="hl">우리는 어디에 있을까요?</mark>'
    : `${esc(r.name)} 아기 나들이, <mark class="hl">수유 시간에 맞춘</mark> 하루 코스`;
  return `      <div id="baby-app" data-region="${r.id}"${home ? ' data-home' : ''}>
      <section class="hero-section hero-section--tight" aria-labelledby="baby-title">
        <h1 id="baby-title" class="page-title">${heading}</h1>
        <p class="page-lead">수유할 때마다 수유실이 있는 곳으로 코스를 짜 드려요.</p>
      </section>

      <section id="saved-course" class="saved-course" aria-label="저장된 코스" hidden></section>

      <nav class="question-section" aria-label="지역 고르기">
        <div class="question-scroller">
          ${chips(regions, r.id)}
        </div>
      </nav>

      <p id="baby-stale" class="notice-banner" role="status" hidden></p>
      <div id="load-notice" class="notice-banner load-notice" role="alert" hidden><p id="load-text"></p><button type="button" id="load-retry" class="inline-btn">다시 불러오기</button></div>
      ${form(r)}

      <p id="plan-live" class="sr-only" aria-live="polite" aria-atomic="true"></p>
      <section id="plan-result" class="plan-result" aria-labelledby="plan-title">
        ${planHtml(plan, { region: r.name, models, week: weekLabel(site.week) })}
      </section>
      ${mustPick(r)}

      <section id="plan-actions" class="plan-actions" aria-labelledby="plan-actions-title" hidden>
        <h2 id="plan-actions-title" class="field-label">이 코스로 갈래요</h2>
        <div class="plan-cal">
          <label class="plan-field"><span class="field-label">가는 날</span><input type="date" id="plan-date" /></label>
          <a id="plan-ics" class="next-action-btn" href="/baby/${r.id}/">수유 알림 달력에 넣기</a>
        </div>
        <p class="stop-verdict-note">‘수유’ 일정에 20분 전 알림이 들어 있어요. 코스를 바꿔 다시 넣으면 예전 일정은 달력에서 지워 주세요.</p>
        <div class="next-actions-grid">
          <button type="button" id="plan-share" class="next-action-btn next-action-btn--primary">같이 갈 사람에게 보내기</button>
          <button type="button" id="plan-reset" class="next-action-btn">처음 코스로</button>
        </div>
        <p id="plan-feedback" class="sticky-feedback" role="status"></p>
      </section>

      ${home ? orderSection(ctx.order, site) : ''}
      ${againSection(regions, site, home ? null : r.id)}

      <section class="prose-section" aria-labelledby="rooms-title">
        <h2 id="rooms-title" class="section-heading">${esc(r.name)} 수유실이 있는 AI 추천 장소 ${r.rooms.length}곳</h2>
        <p class="page-lead">AI 추천은 GenRank.com(${esc(weekLabel(site.week))}), 위치는 한국관광공사 무장애 여행 정보에 적힌 그대로예요.${women ? ` ${women}곳은 여자화장실이나 여성휴게실 안쪽으로 적혀 있어요.` : ''}</p>
        ${home ? `<ul class="room-list">
          ${r.rooms.slice(0, 8).map(roomItem).join('\n          ')}
        </ul>
        <p class="page-lead mt-10"><a href="/baby/${r.id}/#rooms-title">${esc(r.name)} ${r.rooms.length}곳 모두 보기</a> · <a href="/baby/">다른 지역까지 ${total}곳</a></p>` : `<ul class="room-list">
          ${r.rooms.map(roomItem).join('\n          ')}
        </ul>`}
      </section>

      ${home ? `<section class="prose-section" aria-labelledby="more-title">
        <h2 id="more-title" class="section-heading">AI가 추천한 코스, 그대로 가도 될까?</h2>
        <p class="page-lead">질문마다 AI 6곳이 추천한 장소를 유모차, 휠체어, 어르신 기준으로 굴러가 봅니다.</p>
        <p class="mt-10"><a class="inline-btn inline-btn--marker" href="/roll/">AI 코스 굴러가기</a></p>
        <ul class="question-index question-index--short">
          ${ctx.familyQuestions.map((q) => `<li><a href="/q/${esc(q.slug)}/">${esc(q.text)}</a></li>`).join('\n          ')}
          <li><a href="/q/">질문 ${site.questions.length}개 모두 보기</a></li>
        </ul>
      </section>` : ''}

      <dialog id="feed-mode" class="feed-mode" aria-labelledby="feed-title" data-state="ready">
        ${PHONE}
        <p id="feed-time" class="feed-time" aria-hidden="true">00:00</p>
        <h2 id="feed-title" class="feed-title">폰을 엎어 놓으세요</h2>
        <p id="feed-text" class="feed-text" aria-live="polite">화면이 바닥을 보면 수유를 시작한 것으로 재요. 다 먹이고 폰을 들면 끝나요.</p>
        <p id="feed-sensor" class="feed-sensor" role="status"></p>
        <div class="feed-buttons">
          <button type="button" id="feed-main" class="feed-main">단추로 시작하기</button>
          <button type="button" id="feed-sub" class="feed-sub">닫기</button>
        </div>
      </dialog>

      <section class="prose-section prose-section--last" aria-labelledby="how-title">
        <h2 id="how-title" class="section-heading">코스를 짜는 방법</h2>
        <ol class="rule-list">
          ${RULES.map((t) => `<li>${esc(t)}</li>`).join('\n          ')}
        </ol>
        <div class="stop-meta mt-14"><a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener noreferrer">GenRank.com</a><span aria-hidden="true">·</span><span>${esc(weekLabel(site.week))}</span></div>
      </section>
      </div>`;
}
const roomItem = (p) => `<li><a href="/p/${esc(p.k)}/">${esc(p.n)}</a><span>${esc(roomText(p))}</span></li>`;

// 화면 동작 파일을 못 받거나 늦으면 알립니다. 코스는 HTML에 들어 있어 그대로 볼 수 있습니다.
// 이 부분은 파일을 못 받은 때에 쓰므로 HTML 안에 넣습니다.
const LOAD_GUARD = `(function(){var n=document.getElementById('load-notice'),t=document.getElementById('load-text');
function show(m){t.textContent=m;n.hidden=false}
window.loadFail=function(){clearTimeout(slow);show('시각을 바꾸는 기능을 불러오지 못했어요. 아래 예시 코스는 그대로 볼 수 있어요.')};
window.loadDone=function(){clearTimeout(slow);n.hidden=true};
var slow=setTimeout(function(){show('연결이 느려요. 아래 예시 코스를 먼저 보세요. 다 받으면 시각을 바꿀 수 있어요.')},4000);
document.getElementById('load-retry').onclick=function(){location.reload()};
window.addEventListener('offline',function(){show('인터넷이 끊겼어요. 지금 화면의 코스는 계속 쓸 수 있고, 달력에 넣기만 잠시 안 돼요.')});
window.addEventListener('online',function(){n.hidden=true})})()`;

const scripts = (r, site) => `    <script>window.BABY=${json({ id: r.id, name: r.name, week: weekLabel(site.week), nextWeek: site.nextWeek, models: Object.fromEntries(site.models.map((m) => [m.id, m.name])), places: r.places })}</script>
    <script>${LOAD_GUARD}</script>
    <script type="module" src="/baby.js" onerror="loadFail()"></script>`;

export function renderHome(regions, site, ctx, shell) {
  const r = regions[0];
  const total = regions.reduce((a, x) => a + x.rooms.length, 0);
  return shell({
    meta: {
      title: '우리 같이 갈 수 있나요? 수유 시간에 맞춘 아기 나들이 코스',
      description: `마지막 수유 시각을 넣으면 수유할 때마다 수유실이 있는 곳에 있도록 하루 코스를 짜 드립니다. AI가 추천한 곳 중 수유실 기록이 있는 전국 ${total}곳. ${weekLabel(site.week)}.`,
      path: '/', ogImage: '/og/index.png',
    },
    // 예전에 공유한 "코스 굴러가기" 링크(/?q=…)는 옮긴 주소로 보냅니다.
    headExtra: '<script>if(/[?&](q|party|ai|view|mode)=/.test(location.search))location.replace("/roll/"+location.search)</script>',
    site, ctx, active: 'home', main: page(r, regions, site, ctx, { home: true }), scripts: scripts(r, site),
  });
}

function renderRegion(r, regions, site, ctx, shell) {
  return shell({
    meta: {
      title: `${r.name} 수유실 있는 나들이 코스, 아기 수유 시간에 맞춘 하루 | 우리 같이 갈 수 있나요?`,
      description: `${r.name}에서 수유할 때마다 수유실이 있는 곳에 있도록 하루 코스를 짜 드립니다. AI가 추천한 곳 중 수유실 기록이 있는 ${r.rooms.length}곳과 위치. ${weekLabel(site.week)}.`,
      path: `/baby/${r.id}/`, ogImage: `/og/baby/${r.id}.png`,
    },
    site, ctx, active: 'home', main: page(r, regions, site, ctx, { home: false }), scripts: scripts(r, site),
  });
}

function renderHub(regions, site, ctx, shell) {
  const rooms = regions.reduce((a, r) => a + r.rooms.length, 0);
  const main = `      <section class="hero-section">
        <h1 class="page-title">지역별 <mark class="hl">수유실 있는 나들이 장소</mark> ${rooms}곳</h1>
        <p class="page-lead">지역을 고르면 수유 시간에 맞춘 하루 코스와 수유실 위치를 볼 수 있어요. ${esc(weekLabel(site.week))}.</p>
      </section>
      <ul class="region-list">
        ${regions.map((r) => {
    const plan = makePlan(r.places, {});
    return `<li><a href="/baby/${r.id}/"><strong>${esc(r.name)}</strong><span class="region-count">수유실 있는 곳 ${r.rooms.length}곳</span><span class="region-sample">예: ${plan.stops.map((s) => `${esc(s.p.n)}${s.feeds.some((f) => f.ok) ? ` (${s.feeds.filter((f) => f.ok).map((f) => hm(f.at)).join(', ')} 수유)` : ''}`).join(' → ')}</span></a></li>`;
  }).join('\n        ')}
      </ul>
      <div class="stop-meta mt-14"><a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener noreferrer">GenRank.com</a><span aria-hidden="true">·</span><span>${esc(weekLabel(site.week))}</span></div>`;
  return shell({
    meta: {
      title: '지역별 수유실 있는 아기 나들이 장소 | 우리 같이 갈 수 있나요?',
      description: `전국 8개 지역에서 AI가 추천한 곳 중 아기와 함께 갈 수 있고 수유실 기록이 있는 ${rooms}곳과 하루 코스. ${weekLabel(site.week)}.`,
      path: '/baby/', ogImage: '/og/baby/index.png',
    },
    site, ctx, active: 'home', main,
  });
}

export function renderBaby(regions, site, ctx, shell) {
  const files = { 'index.html': renderHome(regions, site, ctx, shell), 'baby/index.html': renderHub(regions, site, ctx, shell) };
  for (const r of regions) files[`baby/${r.id}/index.html`] = renderRegion(r, regions, site, ctx, shell);
  return files;
}

// 장소 페이지에서 코스로 이어 주는 링크
export function placeCourseLink(p, regions) {
  for (const r of regions) {
    const hit = r.places.find((x) => x.cid === p.match?.contentid);
    if (hit) return `<a class="inline-btn inline-btn--marker" href="${esc(regionPath(r.id, hit.k))}">${esc(p.name)}${objMark(p.name)} 넣어 수유 시간 코스 짜기</a>`;
  }
  return '';
}
