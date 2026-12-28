// 페이지 템플릿. 디자인은 AI Studio 안을 뼈대로, 제미나이 안의 판정 기호 안내 줄과
// 사람이 정한 형광펜·물결 도로를 더한 것입니다(2026-12-25 전인재 결정).
// 이 파일이 지키는 것: 첫 HTML에 내용, 페이지마다 title·description·og:image,
// 데이터 옆 측정 주와 GenRank.com 원문 링크, 출처 표기.
import { HELP } from './lib/notices.mjs';
import { readFileSync } from 'node:fs';
import { esc, VERDICT_TEXT, PARTY_TEXT, weekLabel } from './lib/html.js';
import { babyRegions } from './lib/baby.js';
import { renderBaby, placeCourseLink, orderSection } from './baby.js';
import { orderFact } from './lib/order.js';

const PARTIES = ['baby', 'wheelchair', 'elder'];
const PARTY_WITH = { baby: '아기와 함께', wheelchair: '휠체어로', elder: '어르신과' };
const DEFAULT_PARTY = 'baby';
export const MAX_STOPS = 8; // static/game.js와 같은 값. AI 답의 앞쪽(먼저 추천한) 장소부터
const DEFAULT_Q_PATTERN = /가족이 가기 좋은 명소/;
const GENRANK_HOME = 'https://www.genrank.com/ko-kr';

// 첫 화면 질문 칩: 아기 가족이 먼저 물을 만한 질문부터
const CHIP_PATTERNS = [
  /가족이 가기 좋은 명소는/, /동물원/, /아쿠아리움/, /가족이 가기 좋은 해변/, /교육적 명소/,
  /비 오는 날/, /박물관/, /테마파크/, /가족 모임 식당/, /주말에 가볼 만한/, /데이트하기 좋은 명소/,
];

// 판정 짧은 설명 (static/game.js의 VERDICT_META와 같은 문장)
const VERDICT_NOTE = {
  pass: '들어가는 길에 걸림이 없다는 기록이 있음',
  partial: '일부 구간이 어렵다는 기록이 있음',
  block: '들어가기 어렵다는 기록이 있음',
  unknown: '무장애 정보에 기록이 없음',
};
const UNKNOWN_WITH_RECORD = '시설 기록은 있지만 들어갈 수 있는지는 알 수 없음';
const PASS_WITHOUT_ROUTE = {
  baby: '유모차 대여 기록이 있음. 들어가는 길 기록은 없음',
  elder: '엘리베이터 기록이 있음. 들어가는 길 기록은 없음',
};
// 판정 이유를 실제 기록에 맞게 적음 (static/game.js verdictNote와 같은 규칙)
export function verdictNote(place, party) {
  const { verdict, reasons } = place.verdicts[party];
  if (verdict === 'unknown' && place.baby?.length) return UNKNOWN_WITH_RECORD;
  if (verdict === 'pass' && PASS_WITHOUT_ROUTE[party] && !reasons.some((r) => /^출입 경로:/.test(r.text))) return PASS_WITHOUT_ROUTE[party];
  return VERDICT_NOTE[verdict];
}
const VCLASS = { pass: 'pass', partial: 'partial', block: 'blocked', unknown: 'unknown' };
const md = (w) => { const [, m, d] = String(w).split('-'); return `${Number(m)}월 ${Number(d)}일`; };
const vtext = (v) => `${VERDICT_TEXT[v].mark} ${VERDICT_TEXT[v].label}`;

export const INQUIRY = {
  baby: '아기랑 유모차로 가려고 하는데 계단 없이 들어갈 수 있나요? 수유실이나 기저귀 교환대가 있나요?',
  wheelchair: '휠체어로 방문하려고 하는데 입구에 계단이나 턱이 없나요? 장애인 화장실과 엘리베이터가 있나요?',
  elder: '걷기 힘드신 어르신과 가려고 하는데 계단 없이 이동할 수 있나요? 중간에 앉아 쉴 곳이나 휠체어 대여가 되나요?',
};

export const shortQuestion = (t) => t.replace(/\s*(추천해 줘|어디야\?|어디가 좋아\?|어디인가\?|는\?|은\?)$/, '').trim();

const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
const TEMPLATE_INDEX = readFileSync(new URL('./templates/index.html', import.meta.url), 'utf8');

function fill(tpl, vars) {
  return tpl.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => {
    if (!(k in vars)) throw new Error(`템플릿 자리 ${k}에 넣을 값이 없습니다`);
    return vars[k];
  });
}

// ---------- 공통 조각 ----------

function head({ title, description, path, ogImage, site, headExtra = '' }) {
  const url = `${site.origin}${path}`;
  return `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />
    <link rel="canonical" href="${esc(url)}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:url" content="${esc(url)}" />
    <meta property="og:image" content="${esc(site.origin + ogImage)}" />
    <meta property="og:locale" content="ko_KR" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="theme-color" content="#F6F1E7" />
    <link rel="stylesheet" href="/fonts/pretendard.css" />
    <link rel="stylesheet" href="/style.css" />${headExtra ? `\n    ${headExtra}` : ''}
  </head>`;
}

const NAV = [
  ['home', '/', '수유 시간 코스'],
  ['course', '/roll/', '굴러가기'],
  ['questions', '/q/', '질문별 비교'],
  ['facts', '/facts/', '사실'],
  ['about', '/about/', '소개'],
];

function header(active) {
  return `<header class="site-header">
      <div class="page-shell site-header-inner">
        <a class="site-brand" href="/">우리 같이 갈 수 있나요?</a>
        <nav class="site-nav" aria-label="주요 화면">
          ${NAV.map(([k, href, label]) => `<a href="${href}"${k === active ? ' aria-current="page"' : ''}>${label}</a>`).join('\n          ')}
        </nav>
      </div>
    </header>`;
}

function footer(site) {
  return `<footer class="site-footer">
      <div class="page-shell">
        <p class="source">출처: <a href="${GENRANK_HOME}">GenRank.com</a> (${esc(weekLabel(site.week))}) · <a href="https://www.data.go.kr">한국관광공사 무장애 여행 정보</a></p>
        <p>AI 추천은 GenRank.com이 매주 같은 질문을 AI 6곳에 물어 모은 답입니다. 무장애 기록은 한국관광공사가 공개한 정보를 그대로 씁니다.</p>
        <div class="site-footer-links">
          <a href="/baby/">지역별 수유실</a>
          <a href="/roll/">AI 코스 굴러가기</a>
          <a href="/q/">질문별 비교</a>
          <a href="/facts/">사실과 센 방법</a>
          <a href="/about/">판정 규칙과 소개</a>
          <a href="/help/">안 될 때</a>
        </div>
      </div>
    </footer>`;
}

function shell({ meta, site, ctx, active, main, scripts = '', headExtra = '' }) {
  return `${head({ ...meta, site: ctx, headExtra })}
  <body>
    <a class="skip-link" href="#main-content">본문으로 바로 가기</a>
    ${header(active)}
    <main id="main-content" class="page-shell">
${main}
    </main>
    ${footer(site)}
${scripts}
  </body>
</html>
`;
}

function weekMeta(week, url) {
  return `<div class="stop-meta">
                  <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">GenRank.com에서 원문 보기</a>
                  <span aria-hidden="true">·</span>
                  <span>${esc(weekLabel(week))}</span>
                </div>`;
}

export function babyItems(checks) {
  const list = checks?.length ? checks : [{ label: '아기 시설', ok: false }];
  return list.map((c) => `<span class="baby-check-item baby-check-item--${c.ok ? 'ok' : 'none'}">${c.ok ? `○ ${esc(c.label)}` : `- ${esc(c.label)} 기록 없음`}</span>`).join('\n                  ');
}

function countSpans(c) {
  return `<span class="summary-counts">
              <span class="verdict-pass" aria-label="통과 ${c.pass}곳">○${c.pass}</span>
              <span class="verdict-partial" aria-label="일부 막힘 ${c.partial}곳">△${c.partial}</span>
              <span class="verdict-blocked" aria-label="막힘 ${c.block}곳">×${c.block}</span>
              <span class="verdict-unknown" aria-label="모름 ${c.unknown}곳">?${c.unknown}</span>
            </span>`;
}

const countLine = (c) => ['pass', 'partial', 'block', 'unknown'].map((v) => `${VERDICT_TEXT[v].mark}${c[v]}`).join(' ');

function countStops(keys, places, party) {
  const c = { pass: 0, partial: 0, block: 0, unknown: 0 };
  for (const k of keys) c[places[k].verdicts[party].verdict]++;
  return c;
}

function summarySub(c) {
  if (c.unknown > 0) return `모름 ${c.unknown}곳은 <mark class="hl">막힌 게 아니라 아직 기록이 부족한 곳</mark>이에요. 가기 전에 전화로 물어보세요.`;
  if (c.block > 0) return `막힘 기록이 있는 곳(${c.block}곳)이 있어요. 출발 전에 다른 코스를 함께 살펴보세요.`;
  return '추천된 모든 장소에 대한 무장애 기록을 확인했어요.';
}

// ---------- 데이터 묶음 ----------

function qSubset(q, site) {
  const keys = [...new Set(q.answers.flatMap((a) => a.places))];
  const places = {};
  for (const k of keys) {
    const p = site.places[k];
    places[k] = { key: p.key, name: p.name, genrankUrl: p.genrankUrl, tel: p.tel, verdicts: p.verdicts, baby: p.baby, cid: p.match.contentid };
  }
  return { slug: q.slug, text: q.text, week: q.week, genrankUrl: q.genrankUrl, fact: q.fact, answers: q.answers.map(({ snippets, ...a }) => a), places };
}

function chipQuestions(site) {
  const out = [];
  for (const re of CHIP_PATTERNS) {
    const q = site.questions.find((x) => re.test(x.text) && x.answers.length && !out.includes(x));
    if (q) out.push(q);
  }
  return out;
}

function babyFact(site) {
  const b = site.stats.baby;
  if (!b || !b.answers) return null;
  return {
    number: `${b.answers}개 중 ${b.answersSayingLactation}개`,
    title: `${md(site.stats.fromWeek || site.week)}부터 ${md(site.week)}까지 아이·가족 나들이 질문에 AI가 한 답 ${b.answers}개 중 '수유실'을 말한 답은 ${b.answersSayingLactation}개입니다.`,
    body: `이번 주(${md(site.week)} 측정) 답에 나온 ${b.places}곳 중 한국관광공사 무장애 여행 정보에 수유실 기록이 있는 곳은 ${b.lactation}곳, 기저귀 교환대 ${b.diaper}곳, 유모차 대여 ${b.strollerRent}곳입니다. 정보는 있는데 AI 답에는 거의 나오지 않습니다.`,
    questions: b.questions,
  };
}

// ---------- 첫 화면 ----------

// 모름인 곳: 길 끝까지 가지 않아도 그 자리에서 물어볼 수 있게 (static/game.js buildAskLine과 같은 모양)
const mapUrl = (name) => `https://map.naver.com/p/search/${encodeURIComponent(name)}`;
const short = (t, n) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
export function askLine(place) {
  const tel = place.tel
    ? `<a class="stop-ask-tel" href="tel:${esc(place.tel.replace(/[^0-9+]/g, ''))}" aria-label="${esc(place.name)}에 전화하기 ${esc(place.tel)}">${esc(place.tel)}</a>`
    : `<a class="stop-ask-tel" href="${esc(mapUrl(place.name))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(place.name)} 네이버 지도에서 전화번호 찾기(새 창)">네이버 지도에서 전화번호 찾기</a>`;
  return `<p class="stop-ask"><span class="stop-ask-label">가기 전에 물어보기</span>${tel}<button type="button" class="stop-ask-copy" data-ask-copy>물어볼 문장 복사</button></p>`;
}

function stopItem(place, i, party, week) {
  const j = place.verdicts[party];
  const v = j.verdict;
  const hasRecord = Boolean(place.baby && place.baby.length);
  return `<li class="stop-item" data-stop-index="${i}" data-verdict="${VCLASS[v]}">
              <div class="stop-milestone-col">
                <button type="button" class="milestone-marker milestone-marker--${VCLASS[v]}" aria-label="${i + 1}번째 정류장 ${esc(place.name)}, 판정 ${vtext(v)}">${VERDICT_TEXT[v].mark}</button>
              </div>
              <article class="stop-card">
                <h3 class="stop-place-name"><a href="/p/${esc(place.key)}/">${esc(place.name)}</a></h3>
                <p class="stop-verdict">
                  <span class="verdict-${VCLASS[v]}">${vtext(v)}</span>
                  <span class="stop-verdict-note">${verdictNote(place, party)}</span>
                </p>
                ${party === 'baby' && hasRecord ? `<p class="baby-checklist" aria-label="아기 편의시설 확인 목록">
                  ${babyItems(place.baby)}
                </p>` : ''}
                ${hasRecord ? `<ul class="stop-reasons">
                  ${j.reasons.slice(0, 3).map((r) => `<li>${esc(short(r.text, 90))}</li>`).join('\n                  ')}
                </ul>` : ''}
                ${v === 'unknown' ? askLine(place) : ''}
                ${weekMeta(week, place.genrankUrl || GENRANK_HOME)}
              </article>
            </li>`;
}

function renderIndex(site, ctx) {
  const q = site.questions.find((x) => DEFAULT_Q_PATTERN.test(x.text) && x.answers.length) || site.questions.find((x) => x.answers.length);
  const answer = q.answers.find((a) => /claude/.test(a.model)) || q.answers[0];
  const party = DEFAULT_PARTY;
  const stops = answer.places.slice(0, MAX_STOPS);
  const c = countStops(stops, site.places, party);
  const chips = chipQuestions(site);
  const f = babyFact(site);
  const answered = new Set(q.answers.map((a) => a.model));

  const vars = {
    HEAD: head({
      title: 'AI가 추천한 가족 나들이 코스, 아기랑 가도 괜찮을까 | 우리 같이 갈 수 있나요?',
      description: `AI 6곳이 추천한 가족 나들이 장소에 유모차로 들어갈 수 있는지, 수유실과 기저귀 교환대가 있는지 한국관광공사 무장애 여행 정보로 확인합니다. ${weekLabel(site.week)}.`,
      path: '/roll/', ogImage: '/og/roll.png', site: ctx,
    }),
    HEADER: header('course'),
    APP_ATTRS: `data-question="${esc(q.slug)}" data-party="${party}" data-model="${esc(answer.model)}"`,
    QUESTIONS: [
      ...chips.map((x) => `<button type="button" class="question-chip" data-question-slug="${esc(x.slug)}" aria-pressed="${x.slug === q.slug}" aria-label="${esc(shortQuestion(x.text))} 질문 보기">${esc(shortQuestion(x.text))}</button>`),
      `<a class="question-chip question-chip--more" href="/q/">질문 ${site.questions.length}개 모두 보기</a>`,
    ].join('\n            '),
    MODELS: [...site.models].sort((x, y) => (y.id === answer.model) - (x.id === answer.model)).map((m) => {
      const sel = m.id === answer.model;
      return `<button type="button" role="tab" class="ai-tab" data-model-id="${esc(m.id)}" aria-selected="${sel}" aria-controls="road-stage" aria-label="${esc(m.name)} 추천 보기" tabindex="${sel ? 0 : -1}"${answered.has(m.id) ? '' : ' disabled'}>${esc(m.name)}</button>`;
    }).join('\n            '),
    TOOLBAR_TITLE: `${esc(q.text)} · ${esc(answer.modelName)}`,
    COMPARE_HREF: `/q/${esc(q.slug)}/`,
    STOPS: stops.map((k, i) => stopItem(site.places[k], i, party, q.week)).join('\n            '),
    SUMMARY: `${esc(answer.modelName)}의 추천 ${stops.length}곳, ${PARTY_TEXT[party]}\n            ${countSpans(c)}`,
    SUMMARY_SUB: summarySub(c),
    ASK_TEXT: esc(INQUIRY[party]),
    FACT: f ? `          <h2 id="bottom-fact-heading" class="field-label">데이터에서 찾은 사실</h2>
          <p class="bottom-fact-number">${esc(f.number)}</p>
          <p class="bottom-fact-desc">${esc(f.title)} ${esc(f.body)}</p>
          <a class="bottom-fact-link" href="/facts/">근거와 전체 숫자 보기</a>` : `          <h2 id="bottom-fact-heading" class="field-label">데이터에서 찾은 사실</h2>
          <a class="bottom-fact-link" href="/facts/">근거와 전체 숫자 보기</a>`,
    FOOTER: footer(site),
    DATA: `<script>window.SITE_DATA=${json({ week: site.week, nextWeek: site.nextWeek, models: site.models.map(({ id, name }) => ({ id, name })), current: qSubset(q, site) })}</script>`,
  };
  return fill(TEMPLATE_INDEX, vars);
}

// ---------- 질문 ----------

function factSentence(q) {
  const f = q.fact;
  let s = `이번 주 이 질문에 답한 AI ${f.answers}곳 중 유모차·수유실·휠체어·엘리베이터 같은 말을 꺼낸 곳은 ${f.answersMentioningAccess}곳입니다.`;
  if (f.historyAnswers > f.answers) s += ` ${weekLabel(f.fromWeek).replace(' 측정', '')}부터 답 ${f.historyAnswers}개 중에서는 ${f.historyMentioningAccess}개입니다.`;
  return s;
}

function renderQuestion(q, site, ctx) {
  const keys = [...new Set(q.answers.flatMap((a) => a.places))];
  const rows = keys.map((k) => {
    const p = site.places[k];
    const by = q.answers.filter((a) => a.places.includes(k)).map((a) => a.modelName).join(' · ');
    return `<tr>
                <th scope="row"><a class="table-place-link" href="/p/${esc(k)}/">${esc(p.name)}</a><span class="table-ai-list">${esc(by)}</span></th>
                ${PARTIES.map((party) => { const v = p.verdicts[party].verdict; return `<td class="verdict-col verdict-${VCLASS[v]}">${vtext(v)}</td>`; }).join('\n                ')}
              </tr>`;
  }).join('\n              ');
  const chips = chipQuestions(site);
  const main = `      <section class="hero-section" aria-labelledby="question-page-title">
        <h1 id="question-page-title" class="page-title">${esc(q.text)}</h1>
        <p class="page-lead">${esc(weekLabel(q.week))} · AI ${q.answers.length}곳이 추천한 장소 ${keys.length}곳을 일행 3가지로 판정했습니다. <a href="${esc(q.genrankUrl)}" target="_blank" rel="noopener noreferrer">GenRank.com 원문</a></p>
      </section>

      <section class="question-section" aria-labelledby="q-switch-label">
        <h2 id="q-switch-label" class="field-label">다른 질문 보기</h2>
        <div class="question-scroller">
          ${chips.map((x) => `<a class="question-chip" href="/q/${esc(x.slug)}/"${x.slug === q.slug ? ' aria-current="true"' : ''}>${esc(shortQuestion(x.text))}</a>`).join('\n          ')}
          <a class="question-chip question-chip--more" href="/q/">질문 ${site.questions.length}개 모두 보기</a>
        </div>
      </section>

      <section class="bottom-fact" aria-labelledby="q-fact-heading">
        <h2 id="q-fact-heading" class="field-label">이 질문에서 찾은 사실</h2>
        <p class="bottom-fact-number">${q.fact.answers}곳 중 ${q.fact.answersMentioningAccess}곳</p>
        <p class="bottom-fact-desc">${esc(factSentence(q))}</p>
      </section>

      <section aria-labelledby="table-heading">
        <div class="course-toolbar">
          <h2 id="table-heading" class="section-heading heading-flush">추천 장소와 일행별 판정</h2>
          <a class="course-toolbar-link" href="/roll/?q=${esc(q.slug)}">이 질문으로 굴러가기</a>
        </div>
        <p class="page-lead mb-14">아기와 함께 ${countLine(q.summary.baby)} · 휠체어 ${countLine(q.summary.wheelchair)} · 어르신 ${countLine(q.summary.elder)}. 장소 이름을 누르면 무장애 기록 전체를 볼 수 있어요.</p>
        <p class="legend-strip" aria-label="판정 기호 안내">
          <span class="verdict-pass">○ 통과</span>
          <span class="verdict-partial">△ 일부 막힘</span>
          <span class="verdict-blocked">× 막힘</span>
          <span class="verdict-unknown">? 모름</span>
        </p>
        <div class="table-wrap">
          <table class="data-table compare-table">
            <thead>
              <tr><th scope="col">장소 · 추천한 AI</th><th scope="col">아기</th><th scope="col">휠체어</th><th scope="col">어르신</th></tr>
            </thead>
            <tbody>
              ${rows}
            </tbody>
          </table>
        </div>
        <div class="stop-meta mt-10">
          <a href="${esc(q.genrankUrl)}" target="_blank" rel="noopener noreferrer">GenRank.com에서 이 질문 원문 보기</a>
          <span aria-hidden="true">·</span>
          <span>${esc(weekLabel(q.week))}</span>
        </div>
      </section>`;
  return shell({
    meta: {
      title: `${q.text} — 아기·휠체어·어르신과 갈 수 있는 곳 | 우리 같이 갈 수 있나요?`,
      description: `「${q.text}」에 AI 6곳이 추천한 ${keys.length}곳을 무장애 정보와 대조했습니다. 아기와 함께 ${countLine(q.summary.baby)}. ${weekLabel(q.week)}.`,
      path: `/q/${q.slug}/`, ogImage: `/og/q/${q.slug}.png`,
    },
    site, ctx, active: 'questions', main,
  });
}

function renderQuestionIndex(site, ctx) {
  const family = new Set((site.stats.baby?.questions || []).map((x) => x.slug));
  const item = (q) => `<li><a href="/q/${esc(q.slug)}/">${esc(q.text)}</a><span class="question-index-meta">장소 ${q.placeCount}곳 · 아기와 함께 ${countLine(q.summary.baby)}</span></li>`;
  const fam = site.questions.filter((q) => family.has(q.slug));
  const rest = site.questions.filter((q) => !family.has(q.slug));
  const main = `      <section class="hero-section">
        <h1 class="page-title">AI에게 물은 질문 ${site.questions.length}개</h1>
        <p class="page-lead">${esc(weekLabel(site.week))} · GenRank.com이 매주 AI 6곳에 묻는 국내 나들이 질문입니다. 질문을 누르면 추천 장소마다 아기·휠체어·어르신 판정을 볼 수 있어요.</p>
      </section>
      <h2 class="section-heading question-group-title">아이·가족 나들이 질문</h2>
      <ul class="question-index">
        ${fam.map(item).join('\n        ')}
      </ul>
      <h2 class="section-heading question-group-title">다른 나들이 질문</h2>
      <ul class="question-index">
        ${rest.map(item).join('\n        ')}
      </ul>`;
  return shell({
    meta: {
      title: 'AI에게 물은 나들이 질문 전체 | 우리 같이 갈 수 있나요?',
      description: `GenRank.com이 AI 6곳에 묻는 국내 나들이 질문 ${site.questions.length}개와 추천 장소별 무장애 판정. ${weekLabel(site.week)}.`,
      path: '/q/', ogImage: '/og/index.png',
    },
    site, ctx, active: 'questions', main,
  });
}

// ---------- 장소 ----------

const DETAIL_FIELDS = [
  ['route', '출입 경로'], ['exit', '출입 통로'], ['stroller', '유모차'], ['lactationroom', '수유실'],
  ['babysparechair', '유아용 의자'], ['infantsfamilyetc', '영유아 가족'], ['restroom', '화장실'],
  ['elevator', '엘리베이터'], ['parking', '주차'], ['wheelchair', '휠체어'], ['publictransport', '대중교통'],
  ['ticketoffice', '매표소'], ['braileblock', '점자블록'], ['helpdog', '보조견'], ['audioguide', '음성 안내'],
  ['handicapetc', '기타'],
];
const ALWAYS_SHOW = new Set(['route', 'stroller', 'lactationroom', 'restroom', 'elevator', 'parking']);

function renderPlace(p, site, ctx, regions) {
  const qs = [...new Set(p.mentions.map((m) => m.q))].map((slug) => site.questions.find((q) => q.slug === slug)).filter(Boolean);
  const records = p.detail
    ? DETAIL_FIELDS.filter(([k]) => p.detail[k] || ALWAYS_SHOW.has(k)).map(([k, label]) => `<div class="record-item">
            <dt class="record-term">${label}</dt>
            <dd class="record-desc${p.detail[k] ? '' : ' record-desc--empty'}">${p.detail[k] ? esc(p.detail[k]) : '무장애 정보에 기록이 없습니다'}</dd>
          </div>`).join('\n          ')
    : '';
  const matchNote = p.match.how === 'similar' ? `무장애 정보에서는 「${esc(p.match.title)}」(으)로 등록돼 있어 그 기록을 씁니다.`
    : p.match.how === 'ambiguous' ? `같은 이름이 여러 지역에 ${p.match.count}곳 있어 어느 곳인지 정할 수 없습니다. 그래서 모름으로 둡니다.`
      : !p.hasDetail ? '한국관광공사 무장애 여행 정보에 이 장소의 기록이 없습니다. 막힌 게 아니라 아직 적히지 않은 곳이에요.' : '';
  const main = `      <div id="place-app">
      <section class="hero-section" aria-labelledby="place-title">
        <p class="field-label">장소 무장애 기록</p>
        <h1 id="place-title" class="page-title">${esc(p.name)}</h1>
        ${p.addr ? `<p class="page-lead">${esc(p.addr)}</p>` : ''}
        <p class="page-lead">${p.tel ? `전화번호: <a href="tel:${esc(p.tel.replace(/[^0-9+]/g, ''))}">${esc(p.tel)}</a> · ` : ''}<a href="${esc(mapUrl(p.name))}" target="_blank" rel="noopener noreferrer">네이버 지도에서 찾기</a> · <a href="${esc(p.genrankUrl || GENRANK_HOME)}" target="_blank" rel="noopener noreferrer">GenRank.com에서 원문 보기</a> · ${esc(weekLabel(site.week))}</p>
      </section>
      ${matchNote ? `<p class="place-note">${matchNote}</p>` : ''}
      ${placeCourseLink(p, regions)}

      <section class="prose-section" aria-labelledby="verdict-heading">
        <h2 id="verdict-heading" class="section-heading">일행별 판정</h2>
        <ul class="verdict-list">
          ${PARTIES.map((party) => { const j = p.verdicts[party]; return `<li class="verdict-row">
            <span class="verdict-row-label">${PARTY_TEXT[party]}</span>
            <span class="verdict-row-value verdict-${VCLASS[j.verdict]}">${vtext(j.verdict)}</span>
            <p class="verdict-row-reason">${esc(j.reasons.map((r) => r.text).join(' / '))}</p>
          </li>`; }).join('\n          ')}
        </ul>
      </section>

      <section class="prose-section" aria-labelledby="baby-heading">
        <h2 id="baby-heading" class="section-heading">아기 편의시설 확인</h2>
        <p class="baby-checklist">
                  ${babyItems(p.baby)}
        </p>
        <p class="place-note">기록이 없으면 가기 전에 전화로 이렇게 물어보세요: “${esc(INQUIRY.baby)}”</p>
        <button type="button" id="btn-place-copy-inquiry" class="inline-btn">물어볼 문장 복사하기</button>
        <span id="place-copy-feedback" class="copy-feedback" role="status" hidden></span>
      </section>

      ${records ? `<section class="prose-section" aria-labelledby="record-heading">
        <h2 id="record-heading" class="section-heading">한국관광공사 무장애 기록 전체</h2>
        <dl class="record-list">
          ${records}
        </dl>
      </section>` : ''}

      ${p.checks.length ? `<section class="prose-section" aria-labelledby="check-heading">
        <h2 id="check-heading" class="section-heading">직접 확인한 기록</h2>
        <ul class="source-list">${p.checks.map((c) => `<li>${esc(c.date)} ${esc(c.by)}: ${esc(c.note)}</li>`).join('')}</ul>
      </section>` : ''}

      <section class="prose-section prose-section--last" aria-labelledby="ai-heading">
        <h2 id="ai-heading" class="section-heading">이 장소를 추천한 AI와 질문</h2>
        <ul class="source-list">
          ${qs.map((q) => `<li><a href="/q/${esc(q.slug)}/">${esc(q.text)}</a><br />${esc(q.answers.filter((a) => a.places.includes(p.key)).map((a) => a.modelName).join(' · '))}</li>`).join('\n          ')}
        </ul>
        <div class="stop-meta mt-10"><span>${esc(weekLabel(site.week))}</span><span aria-hidden="true">·</span><a href="/roll/">AI 코스 굴러가기</a></div>
      </section>
      </div>`;
  const okBaby = (p.baby || []).filter((c) => c.ok).map((c) => c.label);
  return shell({
    meta: {
      title: `${p.name} 아기·휠체어·어르신과 갈 때 | 우리 같이 갈 수 있나요?`,
      description: `${p.name}: 아기와 함께 ${VERDICT_TEXT[p.verdicts.baby.verdict].label}${okBaby.length ? ` (${okBaby.join('·')})` : ''}, 휠체어 ${VERDICT_TEXT[p.verdicts.wheelchair.verdict].label}, 어르신 ${VERDICT_TEXT[p.verdicts.elder.verdict].label}. 한국관광공사 무장애 여행 정보 기준.`,
      path: `/p/${p.key}/`, ogImage: `/og/p/${p.key}.png`,
    },
    site, ctx, active: '', main, scripts: '    <script src="/game.js" defer></script>',
  });
}

// ---------- 사실 ----------

function orderBlock(site, ctx) {
  const o = ctx.order;
  if (!o?.feeds) return '';
  return `<div id="order">${orderSection(o, site, { link: false })}
        <div class="table-wrap mt-14"><table class="data-table"><caption class="sr-only">AI별로 부른 순서대로 다녔을 때</caption>
          <thead><tr><th scope="col">AI 서비스</th><th scope="col" class="num-col">코스</th><th scope="col" class="num-col">수유실에 맞은 수유</th><th scope="col" class="num-col">순서만 바꾸면</th></tr></thead>
          <tbody>${o.models.map((m) => `<tr><td>${esc(m.model)}</td><td class="num-col">${m.courses}</td><td class="num-col">${m.feeds}번 중 ${m.ok}번</td><td class="num-col">${m.best}번</td></tr>`).join('')}</tbody>
        </table></div>
        <p class="fact-body mt-10">센 방법: 이번 주 국내 나들이 질문 ${site.questions.length}개의 답에서, 아기와 함께 통과이고 같은 권역인 곳을 AI가 부른 순서대로 이었습니다. 10시에 시작해 16시까지, 한 곳에 90분(놀이공원처럼 오래 있는 곳은 180분) 머뭅니다. 낮 12시와 오후 3시 수유를 45분 당기거나 15분 늦춰서 수유실 기록이 있는 곳에 있으면 맞은 것으로 셌습니다. 두 곳 이상 이어지는 코스만 셌고, 이동 시간은 직선거리로 어림했습니다. 머무는 시간이나 수유 시각을 달리 잡으면 숫자도 달라집니다.</p></div>`;
}

function renderFacts(site, ctx) {
  const s = site.stats;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const n = (x) => Number(x).toLocaleString('ko-KR');
  const w = s.wordTotals || {};
  const from = s.fromWeek || site.week;
  const top = (s.mentionByQuestion || []).slice(0, 3);
  const facts = [];
  const b = babyFact(site);
  if (b) {
    facts.push({ number: b.number, title: b.title, body: b.body,
      proof: b.questions.slice(0, 3).map((x) => `<a href="/q/${esc(x.slug)}/">${esc(shortQuestion(x.text))}</a>`).join(' · ') });
  }
  facts.push({
    number: `${n(s.places)}곳 중 ${n(s.places - s.withDetail)}곳`,
    title: `AI가 부른 장소의 ${pct(s.places - s.withDetail, s.places)}%는 한국관광공사 무장애 여행 정보에 기록이 없습니다.`,
    body: '이 곳들은 막힘이 아니라 ‘? 모름’으로 둡니다. 가기 전에 전화로 확인해야 하는 곳입니다.',
    proof: '<a href="/about/">판정 규칙</a>',
  });
  facts.push({
    number: `${n(s.historyAnswers)}개 중 ${n(w['휠체어'] || 0)}개`,
    title: `AI 답 ${n(s.historyAnswers)}개 중 “휠체어”라는 말을 한 번이라도 한 답의 수입니다.`,
    body: `휠체어·유모차·경사로·장애인·엘리베이터·수유실 같은 말을 한 번이라도 꺼낸 답은 ${n(s.historyMentioningAccess)}개(${pct(s.historyMentioningAccess, s.historyAnswers)}%)입니다.`,
    proof: top.map((x) => `<a href="/q/${esc(x.slug)}/">${esc(shortQuestion(x.text))}</a> ${x.n}개`).join(' · '),
  });
  const d = site.questions.find((q) => /데이트하기 좋은 명소/.test(q.text));
  if (d) {
    const dw = d.summary.wheelchair;
    facts.push({
      number: `${d.fact.historyAnswers}개 중 ${d.fact.historyMentioningAccess}개`,
      title: `“데이트하기 좋은 명소” 답 ${d.fact.historyAnswers}개 중 휠체어·유모차 같은 이동 약자 이야기를 꺼낸 답은 ${d.fact.historyMentioningAccess}개입니다.`,
      body: `그런데 AI가 부른 ${d.placeCount}곳 중 ${dw.pass + dw.partial}곳은 휠체어로 들어갈 수 있다는 무장애 기록이 있습니다.`,
      proof: `<a href="/q/${esc(d.slug)}/">데이트 명소 비교표</a> · <a href="${esc(d.genrankUrl)}" target="_blank" rel="noopener noreferrer">GenRank.com 원문</a>`,
    });
  }
  if (s.withDetail) {
    const v = s.verdicts.wheelchair;
    facts.push({
      number: `${n(s.withDetail)}곳 중 ${n(v.pass)}곳`,
      title: '무장애 기록이 있는 곳은 대부분 휠체어로 들어갈 수 있다는 기록입니다.',
      body: `일부 막힘 ${v.partial}곳, 막힘 ${v.block}곳입니다. 무장애 정보는 주로 “들어갈 수 있다”를 적어 두는 자료라, 이 사이트에서 가장 큰 차이는 ‘기록 있음’과 ‘모름’ 사이에서 납니다.`,
      proof: '<a href="/about/">판정 규칙</a>',
    });
  }
  const rows = (site.byModel || []).map((m) => `<tr>
                <th scope="row">${esc(m.name)}</th>
                <td class="num-col">${m.mentioning} / ${m.answers}</td>
                <td>${esc(Object.entries(m.words).sort((a, c) => c[1] - a[1]).map(([k, x]) => `${k} ${x}`).join(', ') || '없음')}</td>
              </tr>`).join('\n              ');
  const main = `      <section class="hero-section">
        <h1 class="page-title">데이터에서 찾은 사실</h1>
        <p class="page-lead">${esc(weekLabel(from).replace(' 측정', ''))}부터 ${esc(md(site.week))}까지 매주 측정한, 국내 나들이 질문 ${site.questions.length}개에 AI 6곳이 한 답을 한국관광공사 무장애 여행 정보와 대조해 센 숫자입니다.</p>
      </section>
      ${orderBlock(site, ctx)}
      ${facts.map((f) => `<article class="fact-item">
        <p class="fact-number">${esc(f.number)}</p>
        <h2 class="fact-title">${esc(f.title)}</h2>
        <p class="fact-body">${esc(f.body)}</p>
        ${f.proof ? `<p class="fact-proof">근거: ${f.proof}</p>` : ''}
      </article>`).join('\n      ')}

      <section class="prose-section" aria-labelledby="by-model-heading">
        <h2 id="by-model-heading" class="section-heading">AI 서비스별로 이동 약자 정보를 꺼낸 답</h2>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th scope="col">AI 서비스</th><th scope="col" class="num-col">꺼낸 답</th><th scope="col">나온 말</th></tr></thead>
            <tbody>
              ${rows}
            </tbody>
          </table>
        </div>
      </section>

      <section class="prose-section prose-section--last" aria-labelledby="method-heading">
        <h2 id="method-heading" class="section-heading">센 방법</h2>
        <ol class="rule-list">
          <li>매주 일요일 GenRank.com이 한국어 질문을 AI 6곳에 묻고 저장한 답 원문을 API로 받습니다.</li>
          <li>답마다 GenRank.com이 뽑아 둔 장소 이름을 순서대로 가져옵니다. “용인”, “제주도”처럼 지역 이름만 있는 것, 해외 장소, 예약 앱처럼 장소가 아닌 이름은 뺍니다. “광안리”와 “광안리 해수욕장”처럼 이름이 다르면 따로 셉니다. 한 코스에는 앞에서부터 최대 ${MAX_STOPS}곳을 놓습니다.</li>
          <li>장소 이름이 한국관광공사 무장애 여행 정보의 이름과 확실히 같을 때만 그 기록을 씁니다. 같은 이름이 여러 지역에 있으면 쓰지 않습니다.</li>
          <li>답 원문에 휠체어·유모차·경사로·장애인·엘리베이터·수유실 같은 말이 있는지 찾습니다. “접근성”(교통 접근성), “편의시설”, “경사”처럼 다른 뜻으로 더 자주 쓰이는 말은 세지 않습니다.</li>
          <li>무장애 정보에 기록이 없거나, 기록이 있어도 들어갈 수 있는지 알 수 없는 곳은 막힘으로 치지 않고 ‘? 모름’으로 둡니다.</li>
        </ol>
      </section>`;
  return shell({
    meta: {
      title: '데이터에서 찾은 사실 | 우리 같이 갈 수 있나요?',
      description: `${b ? `아이·가족 질문 AI 답 ${b.number}만 '수유실'을 말했습니다. ` : ''}AI 답 ${n(s.historyAnswers)}개 중 "휠체어"를 말한 답은 ${n(w['휠체어'] || 0)}개. ${weekLabel(site.week)}.`,
      path: '/facts/', ogImage: '/og/facts.png',
    },
    site, ctx, active: 'facts', main,
  });
}

// ---------- 소개 ----------

// 빈 결과, 느린 응답, 오류를 어떻게 알리는지. 문구는 src/lib/notices.mjs를 그대로 씁니다.
function renderHelp(site, ctx) {
  return shell({
    meta: { title: '안 될 때 | 우리 같이 갈 수 있나요?', description: '연결이 느리거나 끊겼을 때, 맞는 코스가 없을 때, 달력을 못 만들었을 때 화면이 무엇을 알리고 무엇을 하면 되는지 적었습니다.', path: '/help/', ogImage: '/og/index.png' },
    site, ctx, active: '',
    main: `      <section class="hero-section"><h1 class="page-title">안 될 때</h1><p class="page-lead">연결이 나빠도 코스는 볼 수 있어요. 문제가 생기면 화면이 이렇게 알려 드려요.</p></section>
      <ul class="help-list">
        ${HELP.map((h) => `<li><h2 class="help-when">${esc(h.when)}</h2><p class="help-how">${esc(h.how)}</p><p class="notice-banner">${esc(h.says)}</p><p>${esc(h.next)}</p><p><a href="${esc(h.see)}">화면에서 보기</a></p></li>`).join('\n        ')}
      </ul>
      <p class="page-lead">폰을 엎어도 시작하지 않으면 "단추로 시작하기"를 누르세요. 휴대폰이 기울기 사용을 막았거나 센서가 없는 경우예요.</p>`,
  });
}

function renderAbout(site, ctx) {
  const r = ctx.rules;
  const V = r.verdicts || {};
  const work = r.work || { human: [], ai: [] };
  const main = `      <section class="hero-section">
        <h1 class="page-title">판정 규칙과 만든 방법</h1>
        <p class="page-lead">AI가 추천한 나들이 장소를 아기·휠체어·어르신 일행 기준으로 한국관광공사 무장애 여행 정보와 맞춰 봅니다. ${esc(weekLabel(site.week))}.</p>
      </section>

      <section class="prose-section" aria-labelledby="rule-heading">
        <h2 id="rule-heading" class="section-heading">판정 기호</h2>
        <ul class="rule-list">
          ${['pass', 'partial', 'block', 'unknown'].map((v) => `<li><span class="rule-symbol verdict-${VCLASS[v]}">${vtext(v)}</span><span class="rule-desc">${esc((V[v] || '').replace(/^[^:]+:\s*/, ''))}</span></li>`).join('\n          ')}
        </ul>
      </section>

      <section class="prose-section" aria-labelledby="principle-heading">
        <h2 id="principle-heading" class="section-heading">원칙</h2>
        <ol class="rule-list">
          ${r.principles.map((x) => `<li>${esc(x)}</li>`).join('\n          ')}
        </ol>
      </section>

      <section class="prose-section" aria-labelledby="party-heading">
        <h2 id="party-heading" class="section-heading">일행별 기준</h2>
        <ul class="rule-list">
          ${PARTIES.map((p) => `<li><span class="rule-symbol">${PARTY_TEXT[p]}</span><span class="rule-desc">${esc(r.parties[p])}</span></li>`).join('\n          ')}
        </ul>
      </section>

      <section class="prose-section" aria-labelledby="work-heading">
        <h2 id="work-heading" class="section-heading">사람이 한 일과 AI가 한 일</h2>
        <p><strong>사람(전인재)</strong></p>
        <ul class="rule-list">
          ${work.human.map((x) => `<li>${esc(x)}</li>`).join('\n          ')}
        </ul>
        <p class="mt-16"><strong>AI</strong></p>
        <ul class="rule-list">
          ${work.ai.map((x) => `<li>${esc(x)}</li>`).join('\n          ')}
        </ul>
      </section>

      <section class="prose-section" aria-labelledby="history-heading">
        <h2 id="history-heading" class="section-heading">정한 기록</h2>
        <ul class="rule-list">
          ${r.history.map((h) => `<li>${esc(h.date)} ${esc(h.by)}<span class="rule-desc">${esc(h.what)}</span></li>`).join('\n          ')}
        </ul>
      </section>

      <section class="prose-section prose-section--last" aria-labelledby="data-heading">
        <h2 id="data-heading" class="section-heading">데이터 출처</h2>
        <ul class="source-list">
          <li>AI 추천: <a href="${GENRANK_HOME}">GenRank.com</a> API (질문별 AI 답과 장소, ${esc(weekLabel(site.week))}). 받은 답은 저장해 두고 새 측정 주가 나오면 다시 받습니다.</li>
          <li>무장애 정보: <a href="https://www.data.go.kr">한국관광공사 무장애 여행 정보</a> (공공데이터포털)</li>
        </ul>
      </section>`;
  return shell({
    meta: { title: '판정 규칙과 만든 방법 | 우리 같이 갈 수 있나요?', description: '정보가 없으면 막힘이 아니라 모름으로 둡니다. 아기와 함께·휠체어·어르신 판정 기준, 사람이 한 일과 AI가 한 일, 데이터 출처.', path: '/about/', ogImage: '/og/about.png' },
    site, ctx, active: 'about', main,
  });
}

// 매주 일요일 측정일 달력 파일. 휴대폰에서 열면 달력에 넣을 수 있습니다.
export function weeklyIcs(site, ctx) {
  const day = String(site.nextWeek || '').replace(/-/g, '');
  const stamp = String(ctx.builtAt || '').replace(/[-:]/g, '').replace(/\.\d+/, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//wegocan//weekly//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:weekly-${day}@wegocan.vercel.app`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${day}`, 'RRULE:FREQ=WEEKLY;BYDAY=SU',
    'SUMMARY:우리 같이 갈 수 있나요? 새 측정 확인', `DESCRIPTION:매주 일요일 GenRank.com의 새 측정이 나옵니다.`,
    `URL:${ctx.origin}/`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}

export function renderSite(site, ctx) {
  const files = {};
  const regions = babyRegions(site);
  const family = new Set((site.stats.baby?.questions || []).map((x) => x.slug));
  ctx = { ...ctx, order: orderFact(site, regions), familyQuestions: site.questions.filter((q) => family.has(q.slug)) };
  Object.assign(files, renderBaby(regions, site, ctx, shell));
  files['roll/index.html'] = renderIndex(site, ctx);
  files['q/index.html'] = renderQuestionIndex(site, ctx);
  for (const q of site.questions) {
    files[`q/${q.slug}/index.html`] = renderQuestion(q, site, ctx);
    files[`data/q/${q.slug}.json`] = json(qSubset(q, site));
  }
  for (const p of Object.values(site.places)) files[`p/${p.key}/index.html`] = renderPlace(p, site, ctx, regions);
  files['facts/index.html'] = renderFacts(site, ctx);
  files['about/index.html'] = renderAbout(site, ctx);
  files['help/index.html'] = renderHelp(site, ctx);
  files['404.html'] = shell({
    meta: { title: '찾는 페이지가 없어요 | 우리 같이 갈 수 있나요?', description: '주소가 바뀌었거나 이번 주 측정에서 빠진 장소일 수 있어요.', path: '/404.html', ogImage: '/og/index.png' },
    site, ctx, active: '',
    main: `      <section class="hero-section"><h1 class="page-title">찾는 페이지가 없어요</h1><p class="page-lead">주소가 바뀌었거나, 이번 주 AI 답에서 빠진 장소일 수 있어요.</p></section>
      <p><a class="inline-btn" href="/">첫 화면으로 가기</a></p>`,
  });
  files['genrank-weekly.ics'] = weeklyIcs(site, ctx);
  files['data/meta.json'] = JSON.stringify({ week: site.week, nextWeek: site.nextWeek, builtAt: ctx.builtAt });
  files['robots.txt'] = `User-agent: *\nAllow: /\nSitemap: ${ctx.origin}/sitemap.xml\n`;
  const urls = Object.keys(files).filter((f) => f.endsWith('index.html')).map((f) => `${ctx.origin}/${f.replace(/index\.html$/, '')}`);
  files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>\n`;
  return files;
}
