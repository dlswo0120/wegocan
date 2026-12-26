// "AI가 부른 순서 그대로 다니면 수유 때 어디에 있을까?" 이번 주 답으로 셉니다.
// 가정: 한 답에 나온 장소 가운데 아기와 함께 통과이고 같은 권역인 곳을 AI가 부른 순서대로 갑니다.
// 10시에 시작해 16시까지, 한 곳에 90분(놀이공원처럼 오래 있는 곳은 180분), 수유는 12시와 15시.
// 45분 당기거나 15분 늦춰서 수유실 기록이 있는 곳에 있으면 맞은 것으로 칩니다. 이동 시간은 코스와 같은 어림값입니다.
import { travel, FEED_MIN } from './plan.mjs';

const START = 600; const END = 960; const FEEDS = [720, 900];
const stay = (p) => (p.long ? 180 : 90);
const inTime = (s, d) => s.p.room && s.arrive <= d + 15 && s.leave - FEED_MIN >= d - 45;

function walk(ps, skip, end) {
  const out = []; let t = START; let prev = null;
  for (const p of ps) {
    const go = prev ? travel(prev, p).min : 0;
    if (go > 60) { if (skip) continue; return null; }
    const leave = t + go + stay(p);
    if (leave > end) { if (skip) break; return null; }
    out.push({ p, arrive: t + go, leave }); t = leave; prev = p;
  }
  return out;
}
const perms = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((y) => [x, ...y])));

export function orderFact(site, regions) {
  const byCid = new Map(regions.flatMap((r) => r.places.map((p) => [p.cid, { r, p }])));
  const rows = [];
  for (const q of site.questions) {
    for (const a of q.answers) {
      const groups = new Map();
      for (const k of a.places) {
        const hit = byCid.get(site.places[k].match?.contentid);
        if (!hit) continue;
        const list = groups.get(hit.r.id) || groups.set(hit.r.id, []).get(hit.r.id);
        if (!list.includes(hit.p)) list.push(hit.p);
      }
      for (const [region, ps] of groups) {
        const asIs = walk(ps, true, END);
        if (asIs.length < 2) continue;
        const due = FEEDS.filter((d) => d <= asIs.at(-1).leave);
        if (!due.length) continue;
        const count = (stops) => due.filter((d) => stops.some((s) => inTime(s, d))).length;
        const ok = count(asIs);
        let best = ok; let bestStops = asIs;
        for (const o of perms(asIs.map((s) => s.p))) { const w = walk(o, false, END + 30); if (w && count(w) > best) { best = count(w); bestStops = w; } }
        rows.push({ q: q.slug, text: q.text, url: q.genrankUrl, model: a.modelName, region, feeds: due.length, ok, best, asIs: asIs.map((s) => s.p), re: bestStops.map((s) => s.p) });
      }
    }
  }
  const story = (ps, feeds) => {
    const w = walk(ps, false, END + 30);
    const at = FEEDS.slice(0, feeds).map((d) => {
      const hit = w.find((s) => inTime(s, d));
      return { due: d, ok: !!hit, k: (hit || w.find((s) => d <= s.leave) || w.at(-1)).p.k };
    });
    return w.map((s) => ({ k: s.p.k, n: s.p.n, room: s.p.room, arrive: s.arrive, leave: s.leave, feeds: at.filter((f) => f.k === s.p.k) }));
  };
  const sum = (list, f) => list.reduce((n, r) => n + r[f], 0);
  const models = [...new Set(rows.map((r) => r.model))].map((m) => { const l = rows.filter((r) => r.model === m); return { model: m, courses: l.length, feeds: sum(l, 'feeds'), ok: sum(l, 'ok'), best: sum(l, 'best') }; }).sort((x, y) => y.ok / y.feeds - x.ok / x.feeds);
  // 보여 줄 예: 순서만 바꿔 모두 맞는 코스 중 여러 AI가 추천한 곳이 많은 것
  const example = rows.filter((r) => r.best > r.ok && r.best === r.feeds && r.asIs.length === 3).sort((x, y) => sum(y.asIs.map((p) => ({ n: p.ai.length })), 'n') - sum(x.asIs.map((p) => ({ n: p.ai.length })), 'n'))[0] || null;
  if (example) { example.before = story(example.asIs, example.feeds); example.after = story(example.re, example.feeds); }
  return { courses: rows.length, feeds: sum(rows, 'feeds'), ok: sum(rows, 'ok'), best: sum(rows, 'best'), improved: rows.filter((r) => r.best > r.ok).length, models, example, rows };
}
