import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSite } from '../src/lib/derive.js';
import { renderSite } from '../src/render.js';
import { buildIndex, matchOne } from '../src/lib/match.js';
import { judge, PARTIES } from '../src/lib/judge.js';
import { isDomesticQuestion } from '../src/lib/places.js';

const deps = { buildIndex, matchOne, judge, PARTIES, isDomesticQuestion };
const resp = (m, ents, acc = {}) => ({ m, st: 'ok', len: 100, ents, acc, snip: [], cit: 0 });

function fixture() {
  const results = [
    { q: '데이트하기 좋은 명소 추천해 줘', slug: 'date', cats: ['places-travel-attractions'], week: '2026-12-13',
      res: [resp('anthropic/claude', [['서울숲', 1, 'seoul-forest', 'e1']], { 휠체어: 1 })] },
    { q: '데이트하기 좋은 명소 추천해 줘', slug: 'date', cats: ['places-travel-attractions'], week: '2026-12-20',
      res: [
        resp('anthropic/claude', [['흰여울문화마을', 2, 'huin', 'e2'], ['서울숲', 1, 'seoul-forest', 'e1']]),
        resp('openai/gpt', [['서울숲', 1, 'seoul-forest', 'e1']]),
        { m: 'x/failed', st: 'failed', len: 0, ents: [], acc: {}, snip: [], cit: 0 },
      ] },
    { q: '세계 최고의 관광 명소는 어디인가?', slug: 'world', cats: ['places-travel-attractions'], week: '2026-12-20',
      res: [resp('openai/gpt', [['에펠탑', 1, 'eiffel', 'e3']])] },
  ];
  const list = [['128611', '12', '서울숲', '서울특별시 성동구 뚝섬로 273', '', '', '02-460-2905', '', '11', '200', 1]];
  const details = { 128611: { contentid: '128611', route: '출입구까지 단차가 없어 휠체어 접근 가능함', restroom: '장애인 전용 화장실 있음' } };
  const models = [{ model_id: 'anthropic/claude', name: 'Claude' }, { model_id: 'openai/gpt', name: 'ChatGPT' }];
  return buildSite({ questions: [], models, results, list, details, deps });
}

test('해외 질문은 빼고, 최신 주 기준으로 만든다', () => {
  const s = fixture();
  assert.equal(s.week, '2026-12-20');
  assert.equal(s.nextWeek, '2026-12-27');
  assert.deepEqual(s.questions.map((q) => q.slug), ['date']);
  assert.ok(!s.places.eiffel);
});

test('AI 답 순위대로 장소를 놓고, 실패한 답은 뺀다', () => {
  const q = fixture().questions[0];
  assert.equal(q.answers.length, 2);
  assert.deepEqual(q.answers[0].places, ['seoul-forest', 'huin']);
});

test('여러 주 사실을 센다', () => {
  const f = fixture().questions[0].fact;
  assert.equal(f.answers, 2);
  assert.equal(f.answersMentioningAccess, 0);
  assert.equal(f.historyAnswers, 3);
  assert.equal(f.historyMentioningAccess, 1);
});

test('무장애 기록이 있는 곳은 판정하고, 없는 곳은 모름', () => {
  const s = fixture();
  assert.equal(s.places['seoul-forest'].verdicts.wheelchair.verdict, 'pass');
  assert.equal(s.places.huin.verdicts.wheelchair.verdict, 'unknown');
  assert.equal(s.places['seoul-forest'].tel, '02-460-2905');
});

test('페이지마다 제목, 설명, og:image, canonical이 있고 데이터 옆에 측정 주와 원문 링크가 있다', () => {
  const files = renderSite(fixture(), { origin: 'https://example.test', rules: { principles: ['p'], parties: { baby: 'b', wheelchair: 'a', elder: 'c' }, history: [] }, builtAt: 'x' });
  const htmls = Object.entries(files).filter(([k]) => k.endsWith('.html'));
  assert.ok(htmls.length >= 5);
  for (const [path, html] of htmls) {
    assert.match(html, /<title>[^<]{5,}<\/title>/, path);
    assert.match(html, /<meta name="description" content="[^"]{10,}"/, path);
    assert.match(html, /<meta property="og:image" content="https:\/\/example\.test\/og\//, path);
    assert.match(html, /<link rel="canonical"/, path);
    assert.match(html, /출처: <a href="https:\/\/www\.genrank\.com\/ko-kr">GenRank\.com<\/a>/, path);
    assert.doesNotMatch(html, /noindex/, path);
    assert.doesNotMatch(html, /grk_[0-9a-f]{10,}/, path);
  }
  assert.match(files['roll/index.html'], /서울숲/);
  assert.match(files['roll/index.html'], /2026년 12월 20일 측정/);
  assert.match(files['q/date/index.html'], /https:\/\/www\.genrank\.com\/ko-kr\/q\/date/);
  assert.match(files['p/seoul-forest/index.html'], /https:\/\/www\.genrank\.com\/ko-kr\/e\/seoul-forest/);
  assert.match(files['sitemap.xml'], /example\.test\/p\/seoul-forest\//);
});

test('데이터 속 꺾쇠는 HTML로 새지 않는다', () => {
  const s = fixture();
  s.places.huin.name = '<script>alert(1)</script>';
  const files = renderSite(s, { origin: 'https://e.t', rules: { principles: [], parties: { baby: '', wheelchair: '', elder: '' }, history: [] }, builtAt: 'x' });
  assert.doesNotMatch(files['p/huin/index.html'], /<script>alert/);
  assert.doesNotMatch(files['index.html'] + files['roll/index.html'], /<\/script><script>alert/);
});

test('"접근성"(교통 접근성)처럼 다른 뜻이 많은 말은 이동 약자 정보로 세지 않는다', () => {
  const results = [{ q: '데이트하기 좋은 명소 추천해 줘', slug: 'd', cats: [], week: '2026-12-20',
    res: [resp('a', [['서울숲', 1, 's', 'e']], { 접근성: 2, 편의시설: 1 }), resp('b', [['서울숲', 1, 's', 'e']], { 휠체어: 1 })] }];
  const s = buildSite({ questions: [], models: [], results, list: [], details: {}, deps });
  assert.equal(s.questions[0].fact.answersMentioningAccess, 1);
  assert.equal(s.stats.wordTotals['휠체어'], 1);
  assert.equal(s.stats.wordTotals['접근성'], undefined);
});

test('골프·스키·등산 질문은 나들이 게임에서 뺀다', () => {
  const results = [{ q: '코스 좋은 골프장 추천해 줘', slug: 'g', cats: [], week: '2026-12-20', res: [resp('a', [['x', 1, 'x', 'x']])] }];
  assert.equal(buildSite({ questions: [], models: [], results, list: [], details: {}, deps }).questions.length, 0);
});

test('장소가 없는 답은 코스에서 빼지만 사실을 셀 때는 넣는다', () => {
  const results = [{ q: '데이트하기 좋은 명소 추천해 줘', slug: 'd', cats: [], week: '2026-12-20',
    res: [resp('a', []), resp('b', [['서울숲', 1, 's', 'e']])] }];
  const q = buildSite({ questions: [], models: [], results, list: [], details: {}, deps }).questions[0];
  assert.equal(q.answers.length, 1);
  assert.equal(q.fact.answers, 2);
});

test('패널에 없는 AI 서비스의 답은 세지 않는다', () => {
  const results = [{ q: '데이트하기 좋은 명소 추천해 줘', slug: 'd', cats: [], week: '2026-12-20',
    res: [resp('anthropic/claude', [['서울숲', 1, 's', 'e']]), resp('serpapi/bing-copilot', [['서울숲', 1, 's', 'e']], { 휠체어: 1 })] }];
  const s = buildSite({ questions: [], models: [{ model_id: 'anthropic/claude', name: 'Claude' }], results, list: [], details: {}, deps });
  assert.equal(s.questions[0].fact.answers, 1);
  assert.equal(s.stats.historyMentioningAccess, 0);
});

test('첫 화면 템플릿이 빈자리 없이 채워지고 예시 데이터가 남지 않는다', () => {
  const files = renderSite(fixture(), { origin: 'https://e.t', rules: { principles: [], parties: { baby: '', wheelchair: '', elder: '' }, history: [] }, builtAt: 'x' });
  const html = files['roll/index.html'];
  assert.doesNotMatch(html, /\{\{[A-Z_]+\}\}/);
  assert.doesNotMatch(html, /place\.html|question\.html|cdn\.jsdelivr/);
  assert.match(html, /class="legend-strip"/);
  assert.match(html, /id="wave-road"/);
  assert.match(html, /<mark class="hl">아기랑 가도 괜찮은지<\/mark>/);
  assert.match(html, /data-question="date"/);
  assert.ok((html.match(/class="stop-item"/g) || []).length <= 8);
  assert.match(files['q/index.html'], /href="\/q\/date\/"/);
});

test('막힘 판정은 화면에서 blocked 색 이름으로 그린다', () => {
  const s = fixture();
  s.places['seoul-forest'].verdicts.baby = { verdict: 'block', reasons: [{ ok: false, text: '계단만 있음' }] };
  const files = renderSite(s, { origin: 'https://e.t', rules: { principles: [], parties: { baby: '', wheelchair: '', elder: '' }, history: [] }, builtAt: 'x' });
  assert.match(files['p/seoul-forest/index.html'], /verdict-row-value verdict-blocked/);
});

test('도시·도 이름만 있는 것은 장소가 아니다', async () => {
  const { isAreaName } = await import('../src/lib/places.js');
  for (const n of ['용인', '용인시', '제주', '제주도', '서울특별시', '울릉도', '강원도']) assert.ok(isAreaName(n), n);
  for (const n of ['서울숲', '용인 에버랜드', '제주 민속촌', '경주월드', '해운대해수욕장', '남산서울타워']) assert.ok(!isAreaName(n), n);
});

test('판정 설명은 실제 기록에 맞는다 (키자니아 서울: 시설 기록은 있고 들어가는 길 기록은 없음)', async () => {
  const { verdictNote } = await import('../src/render.js');
  const baby = [{ key: 'elevator', label: '엘리베이터', ok: true }];
  const place = { baby, verdicts: {
    baby: { verdict: 'pass', reasons: [{ ok: true, text: '유모차: 유모차 대여 가능함' }] },
    wheelchair: { verdict: 'unknown', reasons: [{ ok: true, text: '엘리베이터: 엘리베이터 있음' }] },
    elder: { verdict: 'pass', reasons: [{ ok: true, text: '출입 경로: 턱이 없음' }] },
  } };
  assert.match(verdictNote(place, 'wheelchair'), /시설 기록은 있지만/);
  assert.match(verdictNote(place, 'baby'), /유모차 대여 기록/);
  assert.match(verdictNote(place, 'elder'), /걸림이 없다는 기록/);
  assert.match(verdictNote({ ...place, baby: [] }, 'wheelchair'), /기록이 없음/);
});
