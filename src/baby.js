// 수유 시간 코스 페이지: /baby/(지역 고르기)와 /baby/{지역}/(코스). 계산은 lib/plan.mjs, 결과 화면은 lib/planview.mjs.
import { esc, weekLabel } from './lib/html.js';
import { makePlan, DEFAULTS, GAPS, HOURS, gapText, hm } from './lib/plan.mjs';
import { planHtml, roomText, womenOnly } from './lib/planview.mjs';

const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
const objMark = (name) => { const c = name.charCodeAt(name.length - 1); return c >= 0xac00 && (c - 0xac00) % 28 ? '을' : '를'; };
export const regionPath = (id, must) => `/baby/${id}/${must ? `?must=${encodeURIComponent(must)}` : ''}`;

const chips = (regions, cur) => regions.map((r) => `<a class="question-chip" href="/baby/${r.id}/"${r.id === cur ? ' aria-current="true"' : ''}>${esc(r.name)}</a>`).join('\n          ');
const radios = (name, list, cur, label) => list.map((v) => `<label class="pick"><input type="radio" name="${name}" value="${v}"${v === cur ? ' checked' : ''} /><span>${label(v)}</span></label>`).join('\n              ');

const RULES = [
  'GenRank.com이 모은 이번 주 AI 답에서 추천된 곳 가운데, 한국관광공사 무장애 여행 정보로 ‘아기와 함께 통과’인 곳만 씁니다. 음식점, 숙소, 물놀이장은 뺍니다.',
  '마지막 수유 시각에 고른 간격을 더해 다음 수유 시각을 정합니다. 그 시각에 수유실 기록이 있는 곳에 있도록 순서와 머무는 시간을 맞춥니다. 45분까지 당기거나 20분까지 늦춥니다.',
  '조건이 같으면 여러 AI가 추천한 곳, 가까운 곳, 수유실 위치가 적힌 곳, 기저귀 교환대가 있는 곳을 먼저 고릅니다.',
  '이동 시간은 직선거리로 어림한 값입니다. 가까우면 유모차로 걷는 속도로, 멀면 차로 가며 타고 내리는 15분을 더합니다. 길이 막히면 더 걸립니다.',
  '문 여는 시간과 쉬는 날, 수유실을 지금 쓸 수 있는지는 확인하지 못합니다. 가기 전에 꼭 확인해 주세요.',
];

function renderRegion(r, regions, site, ctx, shell) {
  const models = Object.fromEntries(site.models.map((m) => [m.id, m.name]));
  const plan = makePlan(r.places, {});
  const names = [...r.places].sort((a, b) => a.n.localeCompare(b.n, 'ko'));
  const women = r.rooms.filter((p) => womenOnly(p.note)).length;
  const main = `      <div id="baby-app" data-region="${r.id}">
      <section class="hero-section" aria-labelledby="baby-title">
        <h1 id="baby-title" class="page-title">${esc(r.name)} 아기 나들이, <mark class="hl">수유할 때마다 수유실이 있는</mark> 하루 코스</h1>
        <p class="page-lead">마지막 수유 시각을 알려 주시면 다음 수유 때 수유실이 있는 곳에 있도록 순서를 짜 드려요. ${esc(weekLabel(site.week))}.</p>
      </section>

      <nav class="question-section" aria-labelledby="region-label">
        <h2 id="region-label" class="field-label">어디로 가나요?</h2>
        <div class="question-scroller">
          ${chips(regions, r.id)}
        </div>
      </nav>

      <p id="baby-stale" class="notice-banner" role="status" hidden></p>
      <form id="plan-form" class="plan-form">
        <div class="plan-times">
          <label class="plan-field"><span class="field-label">첫 장소 도착</span><input type="time" name="at" value="${hm(DEFAULTS.at)}" min="07:00" max="17:00" step="300" required /></label>
          <label class="plan-field"><span class="field-label">마지막 수유</span><input type="time" name="last" value="${hm(DEFAULTS.last)}" step="300" required /></label>
        </div>
        <fieldset class="plan-set">
          <legend class="field-label">수유 간격 (평소대로 고르세요)</legend>
          <div class="pick-row">
              ${radios('gap', GAPS, DEFAULTS.gap, gapText)}
          </div>
        </fieldset>
        <fieldset class="plan-set">
          <legend class="field-label">나들이 시간</legend>
          <div class="pick-row">
              ${radios('hours', HOURS, DEFAULTS.hours, (v) => `${v}시간`)}
          </div>
        </fieldset>
        <label class="plan-field plan-field--wide"><span class="field-label">꼭 가고 싶은 곳</span>
          <select name="must">
            <option value="">없음 (알아서 골라 주세요)</option>
            ${names.map((p) => `<option value="${esc(p.k)}">${esc(p.n)}${p.room ? ' (수유실 있음)' : ''}</option>`).join('\n            ')}
          </select></label>
        <button type="submit" class="roll-btn">이 시간에 맞춰 코스 짜기</button>
        <noscript><p class="plan-note">시간을 바꾸려면 자바스크립트가 필요해요. 아래는 10시에 도착하는 예시 코스예요.</p></noscript>
      </form>

      <p id="plan-live" class="sr-only" aria-live="polite" aria-atomic="true"></p>
      <section id="plan-result" class="plan-result" aria-labelledby="plan-title">
        ${planHtml(plan, { region: r.name, models })}
      </section>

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

      <section class="prose-section" aria-labelledby="rooms-title">
        <h2 id="rooms-title" class="section-heading">${esc(r.name)} 수유실이 있는 AI 추천 장소 ${r.rooms.length}곳</h2>
        <p class="page-lead">한국관광공사 무장애 여행 정보에 적힌 위치를 그대로 옮겼어요.${women ? ` ${women}곳은 여자화장실이나 여성휴게실 안쪽으로 적혀 있어요.` : ''}</p>
        <ul class="room-list">
          ${r.rooms.map((p) => `<li><a href="/p/${esc(p.k)}/">${esc(p.n)}</a><span>${esc(roomText(p))}</span></li>`).join('\n          ')}
        </ul>
      </section>

      <section class="prose-section prose-section--last" aria-labelledby="how-title">
        <h2 id="how-title" class="section-heading">코스를 짜는 방법</h2>
        <ol class="rule-list">
          ${RULES.map((t) => `<li>${esc(t)}</li>`).join('\n          ')}
        </ol>
        <div class="stop-meta mt-14"><a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener noreferrer">GenRank.com</a><span aria-hidden="true">·</span><span>${esc(weekLabel(site.week))}</span></div>
      </section>
      </div>`;
  return shell({
    meta: {
      title: `${r.name} 수유실 있는 나들이 코스, 아기 수유 시간에 맞춘 하루 | 우리 같이 갈 수 있나요?`,
      description: `${r.name}에서 수유할 때마다 수유실이 있는 곳에 있도록 하루 코스를 짜 드립니다. AI가 추천한 곳 중 수유실 기록이 있는 ${r.rooms.length}곳과 위치. ${weekLabel(site.week)}.`,
      path: `/baby/${r.id}/`, ogImage: `/og/baby/${r.id}.png`,
    },
    site, ctx, active: 'baby', main,
    scripts: `    <script>window.BABY=${json({ id: r.id, name: r.name, week: weekLabel(site.week), nextWeek: site.nextWeek, models, places: r.places })}</script>
    <script type="module" src="/baby.js"></script>`,
  });
}

function renderHub(regions, site, ctx, shell) {
  const rooms = regions.reduce((a, r) => a + r.rooms.length, 0);
  const b = site.stats.baby;
  const main = `      <section class="hero-section">
        <h1 class="page-title">다음 수유 때, <mark class="hl">우리는 어디에 있을까요?</mark></h1>
        <p class="page-lead">수유 시간에 맞춰 하루 코스를 짜 드려요. 수유할 때마다 수유실이 있는 곳에 있게요. 지역을 먼저 골라 주세요. ${esc(weekLabel(site.week))}.</p>
      </section>
      <ul class="region-list">
        ${regions.map((r) => {
    const plan = makePlan(r.places, {});
    return `<li><a href="/baby/${r.id}/"><strong>${esc(r.name)}</strong><span class="region-count">수유실 있는 곳 ${r.rooms.length}곳</span><span class="region-sample">예: ${plan.stops.map((s) => `${esc(s.p.n)}${s.feeds.some((f) => f.ok) ? ` (${s.feeds.filter((f) => f.ok).map((f) => hm(f.at)).join(', ')} 수유)` : ''}`).join(' → ')}</span></a></li>`;
  }).join('\n        ')}
      </ul>
      <section class="bottom-fact" aria-labelledby="hub-fact">
        <h2 id="hub-fact" class="field-label">왜 만들었나요?</h2>
        <p class="bottom-fact-number">${b.answers}개 중 ${b.answersSayingLactation}개</p>
        <p class="bottom-fact-desc">아이·가족 나들이 질문에 AI가 한 답 중 ‘수유실’을 말한 답의 수입니다. 그런데 이번 주 AI가 추천한 곳 중 ${rooms}곳은 아기와 함께 들어갈 수 있고 수유실도 있다는 기록이 있어요. 두 자료를 이어 붙이면 AI가 말해 주지 않은 하루를 짤 수 있습니다.</p>
        <a class="bottom-fact-link" href="/facts/">근거와 전체 숫자 보기</a>
      </section>`;
  return shell({
    meta: {
      title: '수유 시간에 맞춘 아기 나들이 코스 | 우리 같이 갈 수 있나요?',
      description: `마지막 수유 시각을 넣으면 다음 수유 때 수유실이 있는 곳에 있도록 하루 코스를 짜 드립니다. 전국 8개 지역, 수유실 기록이 있는 AI 추천 장소 ${rooms}곳. ${weekLabel(site.week)}.`,
      path: '/baby/', ogImage: '/og/baby/index.png',
    },
    site, ctx, active: 'baby', main,
  });
}

export function renderBaby(regions, site, ctx, shell) {
  const files = { 'baby/index.html': renderHub(regions, site, ctx, shell) };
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
