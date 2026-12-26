// 원자료 → 사이트 자료. 순수 함수라 테스트하기 쉽습니다.
import { normalize } from './match.js';
import { mentionsMobility, mobilityWords } from './extract.js';
import { babyChecks, cleanDetail } from './judge.js';
import { isAreaName, isForeignPlace } from './places.js';

export const GENRANK = 'https://www.genrank.com';
export const questionUrl = (slug) => `${GENRANK}/ko-kr/q/${slug}`;
export const entityUrl = (slug) => `${GENRANK}/ko-kr/e/${slug}`;

// 장소 키: 주소에 쓰기 좋은 GenRank 슬러그를 그대로 씁니다.
export const placeKey = (slug, id, name) => slug || id || normalize(name);

function addDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function buildSite({ questions, models, results, list, details, checks = [], aliases = {}, reviewed = {}, deps }) {
  const { buildIndex, matchOne, judge, PARTIES, isDomesticQuestion } = deps;
  const qText = new Map(questions.map((q) => [q.slug, q.text]));
  const modelName = new Map(models.map((m) => [m.model_id, m.name]));
  const index = buildIndex(list);
  const rowById = new Map(list.map((r) => [r[0], r]));

  // 질문별로 주를 모읍니다.
  const bySlug = new Map();
  for (const r of results) {
    if (!r?.slug || !r.week || !isDomesticQuestion(r)) continue;
    if (!bySlug.has(r.slug)) bySlug.set(r.slug, []);
    bySlug.get(r.slug).push(r);
  }
  const latestWeek = [...bySlug.values()].flat().map((r) => r.week).sort().at(-1) ?? null;
  // 지금 GenRank.com이 점수를 매기는 AI 6곳만 셉니다. 예전 주에만 있던 다른 서비스의 답은 뺍니다.
  const panel = new Set(models.map((m) => m.model_id));
  if (panel.size) for (const weeks of bySlug.values()) for (const w of weeks) w.res = w.res.filter((x) => panel.has(x.m));

  // 코스에서 뺄 이름: 지역 이름, 해외 장소, 장소가 아닌 이름
  const drop = new Set([...(reviewed.foreign || []), ...(reviewed.notPlace || [])]);
  const isPlaceName = (name) => !isAreaName(name) && !isForeignPlace(name) && !drop.has(name);
  const blocked = reviewed.blocked || {};
  // 음식점 기록은 맛집·카페 질문에서 나온 이름에만 씁니다. 쇼핑 거리 "압구정"에 밀양 식당 기록이 붙는 일을 막습니다.
  const FOOD_Q = /dining|cafes|restaurants/;
  const foodNames = new Set();
  for (const [slug, weeks] of bySlug) if (FOOD_Q.test(slug)) for (const w of weeks) for (const x of w.res) for (const e of x.ents) foodNames.add(e[0]);

  // 앞선 주에 한 번이라도 나온 이름. 이번 주에 처음 나온 곳을 알려 주는 데 씁니다.
  const before = new Set();
  let hasBefore = false;
  for (const weeks of bySlug.values()) for (const w of weeks) if (w.week !== latestWeek) { hasBefore = true; for (const x of w.res) for (const e of x.ents) before.add(placeKey(e[2], e[3], e[0])); }

  const places = {};
  const needDetail = new Set();
  const matchCache = new Map();
  const ensurePlace = (name, slug, id) => {
    const key = placeKey(slug, id, name);
    if (places[key]) return key;
    if (!matchCache.has(name)) {
      let found = blocked[name] ? { contentid: null, how: 'blocked' } : matchOne(name, index, list, aliases);
      if (found.contentid && rowById.get(found.contentid)?.[1] === '39' && !foodNames.has(name)) found = { contentid: null, how: 'none' };
      matchCache.set(name, found);
    }
    const m = matchCache.get(name);
    const row = m.contentid ? rowById.get(m.contentid) : null;
    const detail = m.contentid ? cleanDetail(details[m.contentid]) : null;
    if (m.contentid && !detail) needDetail.add(m.contentid);
    const verdicts = {};
    const d = detail && Object.keys(detail).length ? detail : null;
    for (const p of Object.keys(PARTIES)) verdicts[p] = judge(d, p);
    const baby = babyChecks(d);
    const humanChecks = checks.filter((c) => c.place === key || c.place === name);
    places[key] = {
      key, name, genrankUrl: slug ? entityUrl(slug) : null,
      match: { how: m.how, title: m.title ?? null, contentid: m.contentid ?? null, count: m.count ?? null },
      addr: row?.[3] || null, tel: row?.[6] || null,
      x: Number(row?.[4]) || null, y: Number(row?.[5]) || null, type: row?.[1] || null,
      hasDetail: !!(detail && Object.keys(detail).length),
      detail: detail && Object.keys(detail).length ? detail : null,
      verdicts, baby, checks: humanChecks, mentions: [], isNew: hasBefore && !before.has(key),
    };
    return key;
  };

  const outQuestions = [];
  for (const [slug, weeks] of bySlug) {
    weeks.sort((a, b) => a.week.localeCompare(b.week));
    const latest = weeks.at(-1);
    if (latest.week !== latestWeek) continue; // 지난주에 멈춘 질문은 화면에 내지 않습니다
    const answers = latest.res
      .map((x) => ({ ...x, ents: x.ents.filter(([name]) => isPlaceName(name)) }))
      .filter((x) => x.st === 'ok' && x.ents.length > 0) // 장소를 하나도 부르지 않은 답은 코스로 쓸 수 없습니다
      .map((x) => {
        const keys = x.ents
          .slice()
          .sort((a, b) => (a[1] ?? 99) - (b[1] ?? 99))
          .map(([name, rank, eslug, id]) => {
            const k = ensurePlace(name, eslug, id);
            places[k].mentions.push({ q: slug, m: x.m, rank, week: latest.week });
            return k;
          });
        return {
          model: x.m, modelName: modelName.get(x.m) || x.m,
          places: [...new Set(keys)],
          mentionsAccess: mentionsMobility(x.acc, x.snip),
          accessWords: mobilityWords(x.acc, x.snip),
          snippets: x.snip || [],
        };
      });

    // 여러 주에 걸친 사실: 이 질문의 AI 답 중 접근성 단어가 나온 답의 수
    let total = 0, withAccess = 0;
    for (const w of weeks) for (const x of w.res) if (x.st === 'ok') { total++; if (mentionsMobility(x.acc, x.snip)) withAccess++; }

    outQuestions.push({
      slug, text: latest.q || qText.get(slug) || slug,
      genrankUrl: questionUrl(slug), week: latest.week,
      weeks: weeks.map((w) => w.week),
      fact: {
        answers: latest.res.filter((x) => x.st === 'ok').length,
        answersMentioningAccess: latest.res.filter((x) => x.st === 'ok' && mentionsMobility(x.acc, x.snip)).length,
        historyAnswers: total, historyMentioningAccess: withAccess,
        fromWeek: weeks[0].week, toWeek: latest.week,
      },
      answers,
    });
  }

  // 질문별 일행 요약
  for (const q of outQuestions) {
    const all = [...new Set(q.answers.flatMap((a) => a.places))];
    q.placeCount = all.length;
    q.summary = {};
    for (const p of Object.keys(PARTIES)) {
      const c = { pass: 0, partial: 0, block: 0, unknown: 0 };
      for (const k of all) c[places[k].verdicts[p].verdict]++;
      q.summary[p] = c;
    }
  }
  outQuestions.sort((a, b) => b.placeCount - a.placeCount);

  // AI 서비스별: 여러 주 동안 접근성 단어를 꺼낸 답의 비율
  const byModel = {};
  for (const [slug, weeks] of bySlug) {
    if (!outQuestions.some((q) => q.slug === slug)) continue;
    for (const w of weeks) for (const x of w.res) {
      if (x.st !== 'ok') continue;
      byModel[x.m] ??= { model: x.m, name: modelName.get(x.m) || x.m, answers: 0, mentioning: 0, words: {} };
      byModel[x.m].answers++;
      const ws = mobilityWords(x.acc, x.snip);
      if (ws.length) byModel[x.m].mentioning++;
      for (const word of ws) byModel[x.m].words[word] = (byModel[x.m].words[word] || 0) + 1;
    }
  }

  const wordTotals = {};
  for (const m of Object.values(byModel)) for (const [w, n] of Object.entries(m.words)) wordTotals[w] = (wordTotals[w] || 0) + n;
  // 접근 정보를 말한 답이 어느 질문에 몰려 있는지
  const mentionByQuestion = outQuestions
    .map((q) => ({ slug: q.slug, text: q.text, n: q.fact.historyMentioningAccess, of: q.fact.historyAnswers }))
    .filter((x) => x.n > 0).sort((a, b) => b.n - a.n);

  const allPlaces = Object.values(places);
  const familyQs = outQuestions.filter((q) => /가족|아이|아기|동물원|아쿠아리움|키즈|어린이/.test(q.text));
  const familyKeys = [...new Set(familyQs.flatMap((q) => q.answers.flatMap((a) => a.places)))];
  const has = (k, key) => (places[k].baby || []).some((c) => c.key === key && c.ok);
  const babyFacts = {
    questions: familyQs.map((q) => ({ slug: q.slug, text: q.text })),
    places: familyKeys.length,
    withDetail: familyKeys.filter((k) => places[k].hasDetail).length,
    lactation: familyKeys.filter((k) => has(k, 'lactation')).length,
    diaper: familyKeys.filter((k) => has(k, 'diaper')).length,
    strollerRent: familyKeys.filter((k) => has(k, 'strollerRent')).length,
    answers: familyQs.reduce((n, q) => n + q.fact.historyAnswers, 0),
    answersSayingLactation: 0,
  };
  for (const [slug, weeks] of bySlug) {
    if (!familyQs.some((q) => q.slug === slug)) continue;
    for (const w of weeks) for (const x of w.res) if (x.st === 'ok' && x.acc?.['수유실']) babyFacts.answersSayingLactation++;
  }
  const stats = {
    baby: babyFacts,
    places: allPlaces.length,
    matched: allPlaces.filter((p) => p.match.contentid).length,
    withDetail: allPlaces.filter((p) => p.hasDetail).length,
    ambiguous: allPlaces.filter((p) => p.match.how === 'ambiguous').length,
    answers: outQuestions.reduce((s, q) => s + q.fact.answers, 0),
    answersMentioningAccess: outQuestions.reduce((s, q) => s + q.fact.answersMentioningAccess, 0),
    historyAnswers: outQuestions.reduce((s, q) => s + q.fact.historyAnswers, 0),
    historyMentioningAccess: outQuestions.reduce((s, q) => s + q.fact.historyMentioningAccess, 0),
    wordTotals,
    mentionByQuestion,
    fromWeek: outQuestions.map((q) => q.fact.fromWeek).sort()[0] ?? null,
    verdicts: Object.fromEntries(Object.keys(PARTIES).map((p) => [p, allPlaces.reduce((c, x) => (c[x.verdicts[p].verdict]++, c), { pass: 0, partial: 0, block: 0, unknown: 0 })])),
  };

  return {
    week: latestWeek,
    nextWeek: latestWeek ? addDays(latestWeek, 7) : null,
    models: models.map((m) => ({ id: m.model_id, name: m.name, weight: m.weight })),
    questions: outQuestions,
    places,
    stats,
    byModel: Object.values(byModel).sort((a, b) => b.mentioning / b.answers - a.mentioning / a.answers),
    needDetail: [...needDetail],
  };
}
