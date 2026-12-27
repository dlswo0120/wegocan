// 수유 시간 코스 검사. 규칙을 코스 만드는 코드와 따로 다시 적어 결과를 확인합니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { makePlan, refeed, cleanInput, roomNote, parseHm, hm, travel, km, toQuery, briefing, icsPlan, regionOf, GAPS, HOURS, REGIONS, stays } from '../src/lib/plan.mjs';
import { planHtml, headline, womenOnly } from '../src/lib/planview.mjs';
import { babyRegions } from '../src/lib/baby.js';
import { weekLabel } from '../src/lib/html.js';
import { orderFact } from '../src/lib/order.js';

const P = (k, x, y, o = {}) => ({ k, n: k, x, y, t: '14', ai: ['a'], room: true, note: '1층', diaper: true, rent: true, long: false, g: 'https://www.genrank.com/', ...o });
const near = [P('가', 127, 37.5), P('나', 127.01, 37.5, { room: false, note: '' }), P('다', 127.02, 37.51), P('라', 127.05, 37.52)];

test('F01 수유실 기록에서 위치만 남긴다', () => {
  for (const [a, b] of [['수유실 있음(3층 엘리베이터 옆)', '3층 엘리베이터 옆'], ['수유실 있음', ''], ['수유실 있음.', ''], ['*수유실 있음(2곳, 에코리움)', '2곳, 에코리움'], ['위치 : 3층 EAST관', '3층 EAST관'],
    ['수유실 있음(매표소 옆/아기침대', '매표소 옆/아기침대'], ['수유실 있음(1층 맞은편)아기침대, 소파', '1층 맞은편. 아기침대, 소파'], ['수유실 있음(외부(정문) 옆)', '외부(정문) 옆'], ['수유실있음 (2층)', '2층'], [null, '']]) assert.equal(roomNote(a), b, a);
});
test('F02 여자화장실 안쪽 수유실을 알아본다', () => {
  assert.ok(womenOnly('흥례문, 주차장 여자화장실 내부') && womenOnly('98층/여성휴게실') && womenOnly('1층여자화장실 옆'));
  assert.ok(!womenOnly('낙선재 맞은편 화장실') && !womenOnly(''));
});
test('F03 시각과 이상한 입력을 바로잡고 알린다', () => {
  assert.equal(parseHm('24:00', null), null); assert.equal(parseHm('0930', null), 570); assert.equal(hm(570), '09:30');
  const c = cleanInput({ at: '10:00', last: '11:00', gap: '7', hours: '99', must: 'x', no: 'x,가,가' }, near);
  assert.deepEqual([c.at, c.last, c.gap, c.hours, c.must, c.no], [600, 540, 180, 6, '', ['가']]); assert.match(c.notes[0], /늦어서/);
  assert.match(cleanInput({ at: '03:00', last: '02:00' }, near).notes[0], /07:00/);
  assert.match(cleanInput({ at: '16:00', last: '08:00' }, near).notes[0], /6시간/);
  assert.equal(cleanInput({ at: '10:00', last: '09:10' }, near).notes.length, 0);
});
test('F04 이동 시간: 가까우면 걷고 멀면 차, 거리가 늘면 줄지 않는다', () => {
  assert.ok(travel(near[0], P('b', 127.005, 37.5)).walk); assert.ok(!travel(near[0], near[3]).walk);
  let prev = 0; for (let d = 0.02; d < 1.5; d += 0.02) { const t = travel(near[0], P('b', 127 + d, 37.5)).min; assert.ok(t >= prev, `${d}: ${t} < ${prev}`); prev = t; }
  assert.ok(Math.abs(km({ x: 126.977, y: 37.5796 }, { x: 129.0403, y: 35.1151 }) - 329) < 10, '서울-부산 직선거리');
});
test('F05 갈 곳이 없거나 수유실이 없으면 됐다고 하지 않는다', () => {
  const none = makePlan([], {}); assert.equal(none.stops.length, 0); assert.match(headline(none), /만들지 못/);
  const bad = makePlan(near.map((p) => ({ ...p, room: false, note: '' })), {});
  assert.equal(bad.feeds.length, 0); assert.match(headline(bad), /수유\(12:00\) 전에 끝나는/);
  const forced = makePlan([P('긴', 127, 37.5, { long: true, room: false, note: '' })], {});
  assert.equal(forced.miss, 1); assert.match(headline(forced), /수유실 기록이 없어요/);
  assert.match(planHtml(forced, { region: 'x', models: {}, week: '2026년 12월 20일 측정' }), /수유실 기록이 없어요/);
});
test('F06 이름에 든 특수문자가 화면과 달력에서 새지 않는다', () => {
  const plan = makePlan([P('<img src=x onerror=1>', 127, 37.5, { note: '"&<b>' })], {});
  assert.doesNotMatch(planHtml(plan, { region: '<i>', models: {}, week: '2026년 12월 20일 측정' }), /<img|<i>|&<b>/);
  const ics = icsPlan(makePlan([P('a;b,c', 127, 37.5)], {}), '서울', '2026-12-27'); assert.match(ics, /a\\;b\\,c/);
});
test('F07 권역 이름이 주소와 맞는다', () => {
  assert.equal(regionOf('서울특별시 종로구'), 'seoul'); assert.equal(regionOf('전남광주통합특별시 북구'), 'jeolla'); assert.equal(regionOf(''), null);
});

const skip = !existsSync('data/derived/site.json');
const site = skip ? null : JSON.parse(readFileSync('data/derived/site.json', 'utf8'));
const regions = skip ? [] : babyRegions(site);

// 코스가 지켜야 할 약속. makePlan의 내부 값을 믿지 않고 결과만 보고 다시 계산합니다.
function check(plan, places, raw) {
  const e = [];
  const { input } = plan;
  const end = Math.min(input.at + input.hours * 60, 1200);
  const byKey = new Map(places.map((p) => [p.k, p]));
  const seen = new Set();
  plan.stops.forEach((s, i) => {
    if (seen.has(s.p.k)) e.push('같은 곳 두 번'); seen.add(s.p.k);
    if (input.no.includes(s.p.k)) e.push('뺀 곳이 나옴');
    if (s.leave > end) e.push('끝나는 시간 넘김');
    if (!stays(s.p).includes(s.leave - s.arrive)) e.push('머무는 시간');
    const before = i ? plan.stops[i - 1] : null;
    if (before ? s.arrive !== before.leave + travel(before.p, s.p).min : s.arrive !== input.at) e.push('이어지지 않는 시각');
    if (before && travel(before.p, s.p).min > 60) e.push('1시간 넘는 이동');
    for (const f of s.feeds) {
      if (f.at < s.arrive || f.at + 25 > s.leave) e.push(`머무는 시간 밖 수유 ${hm(f.at)}`);
      if (f.ok && !byKey.get(s.p.k).room) e.push('수유실 없는 곳을 있다고 함');
    }
  });
  let prev = input.last;
  plan.feeds.forEach((f, i) => {
    const wait = f.at - prev;
    if (f.ok && wait < input.gap - 45) e.push(`너무 이른 수유 ${wait}`);
    if (f.ok && wait > input.gap + 20 && i > 0) e.push(`너무 늦은 수유 ${wait}`);
    prev = f.at;
  });
  if (plan.stops.length && plan.nextFeed !== prev + input.gap) e.push('다음 수유 시각');
  if (plan.stops.length && plan.nextFeed <= plan.end) e.push('빠뜨린 수유');
  if (plan.miss !== plan.feeds.filter((f) => !f.ok).length) e.push('못 맞춘 수');
  if (input.must && plan.stops.length && !seen.has(input.must)) e.push(`꼭 갈 곳 빠짐 ${input.must}`);
  return e.length ? `${JSON.stringify(raw)}: ${[...new Set(e)].join(', ')}` : null;
}
const sweep = (list) => { const bad = []; let n = 0; let miss = 0; let single = 0; for (const [r, raw] of list) { const p = makePlan(r.places, raw); n++; if (p.miss) miss++; if (p.stops.length < 2) single++; const e = check(p, r.places, raw); if (e) bad.push(`${r.name} ${e}`); } return { bad, n, miss, single }; };

test('F08 모든 지역 × 시각 × 간격 × 길이에서 코스 약속을 지킨다', { skip }, (t) => {
  const list = [];
  for (const r of regions) for (const at of [420, 600, 780, 1020]) for (const d of [0, 95, 240]) for (const gap of GAPS) for (const hours of HOURS) list.push([r, { at, last: at - d, gap, hours }]);
  const o = sweep(list); t.diagnostic(`${o.n}가지 중 수유실을 못 맞춘 것 ${o.miss}, 한 곳뿐 ${o.single}`);
  assert.deepEqual(o.bad.slice(0, 8), [], `${o.bad.length}가지`);
  assert.ok(o.miss / o.n < 0.02, `수유실을 못 맞춘 비율 ${o.miss}/${o.n}`);
});
test('F09 어느 장소를 "꼭 가고 싶은 곳"으로 골라도 코스에 들어간다', { skip }, (t) => {
  const o = sweep(regions.flatMap((r) => r.places.flatMap((p) => [[r, { must: p.k }], [r, { must: p.k, gap: 120, hours: 4 }], [r, { must: p.k, gap: 240, hours: 8 }]])));
  t.diagnostic(`${o.n}가지 중 수유실을 못 맞춘 것 ${o.miss}`); assert.deepEqual(o.bad.slice(0, 8), [], `${o.bad.length}가지`);
});
test('F10 "다른 곳으로"를 끝까지 눌러도 약속을 지키고 멈추지 않는다', { skip }, () => {
  for (const r of regions) { const no = []; for (let i = 0; i < 20; i++) { const p = makePlan(r.places, { no }); const e = check(p, r.places, { no }); assert.equal(e, null, `${r.name} ${e}`); if (!p.stops.length) break; no.push(p.stops[0].p.k); } }
});
test('F11 같은 주소를 열면 같은 코스가 나온다', { skip }, () => {
  for (const r of regions) for (const raw of [{}, { gap: 150, must: r.places.at(-1).k, no: [r.places[0].k] }]) {
    const a = makePlan(r.places, raw); const b = makePlan(r.places, Object.fromEntries(new URLSearchParams(toQuery(a.input))));
    assert.deepEqual(b.stops.map((s) => [s.p.k, s.arrive, s.leave]), a.stops.map((s) => [s.p.k, s.arrive, s.leave])); assert.deepEqual(b.feeds, a.feeds);
  }
});
test('F12 코스에 쓰는 곳은 모두 통과 기록이 있고 수유실·위치가 원문과 같다', { skip }, () => {
  assert.equal(regions.length, REGIONS.length);
  for (const r of regions) {
    assert.ok(r.places.length >= 5 && r.rooms.length >= 1, r.name);
    assert.equal(new Set(r.places.map((p) => p.cid)).size, r.places.length, '같은 곳이 두 이름으로');
    for (const p of r.places) {
      const s = site.places[p.k];
      assert.equal(s.verdicts.baby.verdict, 'pass', p.n);
      assert.equal(p.room, s.baby.some((c) => c.key === 'lactation' && c.ok), p.n);
      if (p.room) assert.ok(/수유/.test(s.detail.lactationroom) || /위치|층/.test(s.detail.lactationroom), `${p.n}: ${s.detail.lactationroom}`);
      if (p.note) for (const w of p.note.replace(/[.\s]+/g, ' ').split(' ')) assert.ok(s.detail.lactationroom.includes(w), `${p.n}: ${w}`);
      assert.ok(p.x > 124 && p.x < 132 && p.y > 33 && p.y < 39, `${p.n} 좌표`);
    }
  }
});
test('F13 달력: 수유마다 20분 전 알림, 한국 시각, 한 줄 75바이트', { skip }, () => {
  for (const r of regions) {
    const plan = makePlan(r.places, { hours: 8, gap: 120 }); const t = icsPlan(plan, r.name, '2026-12-31'); const lines = t.split('\r\n');
    assert.ok(lines.every((l) => Buffer.byteLength(l) <= 75)); assert.equal(lines.filter((l) => l === 'TRIGGER:-PT20M').length, plan.feeds.length);
    assert.equal(lines.filter((l) => l === 'BEGIN:VEVENT').length, plan.stops.length + plan.feeds.length);
    const uid = lines.filter((l) => l.startsWith('UID:')); assert.equal(new Set(uid).size, uid.length);
    assert.ok(t.includes('DTSTART:20261231T010000Z'), '10:00 한국 = 01:00 UTC');
  }
});
test('F15 달력: 다른 장소의 일정은 번호가 다르고, 같은 코스를 다시 넣으면 번호가 같다', { skip }, () => {
  const ids = (t) => { const L = t.replace(/\r\n /g, '').split('\r\n'); return L.flatMap((l, i) => (l.startsWith('UID:') ? [[l, L.slice(i + 2, i + 5).join('|')]] : [])); };
  for (const r of regions) {
    const seen = new Map();
    for (const raw of [{}, { gap: 120 }, { gap: 240, hours: 8 }, { no: r.places.slice(0, 1).map((p) => p.k) }, { no: r.places.slice(0, 3).map((p) => p.k) }]) {
      for (const [uid, what] of ids(icsPlan(makePlan(r.places, raw), r.name, '2026-12-28'))) { if (seen.has(uid)) assert.equal(seen.get(uid), what, r.name); seen.set(uid, what); }
    }
    const p = makePlan(r.places, {}); assert.deepEqual(ids(icsPlan(p, r.name, '2026-12-28')), ids(icsPlan(p, r.name, '2026-12-28', '20270101T000000Z')));
  }
});
test('F14 공유 글: 코스의 시각·장소·수유가 모두 있고 출처와 한계를 밝힌다', { skip }, () => {
  for (const r of regions) { const plan = makePlan(r.places, {}); const t = briefing(plan, r.name, weekLabel(site.week)); for (const s of plan.stops) assert.ok(t.includes(`${hm(s.arrive)}~${hm(s.leave)} ${s.p.n}`)); for (const f of plan.feeds) assert.ok(t.includes(`${hm(f.at)} 수유`)); assert.match(t, /출처: GenRank\.com/); assert.match(t, /어림/); assert.doesNotMatch(t, /(\S+) \1(?![가-힣0-9])/, '같은 말 두 번'); assert.match(t, /쉬는 날/); }
});
test('F16 실제로 먹인 시각을 넣으면: 지난 일정은 그대로, 남은 수유는 간격에 맞고, 끝나는 시간을 지킨다', { skip }, (t) => {
  let n = 0; let miss = 0;
  for (const r of regions) for (const raw of [{}, { gap: 120, hours: 8 }, { gap: 150, at: 660, last: 630 }]) {
    const base = makePlan(r.places, raw);
    for (let i = 0; i < base.feeds.length; i++) for (const d of [-45, -15, 15, 30, 60]) {
      const p = refeed(r.places, base, i, base.feeds[i].at + d); n++; if (p.miss > base.miss) miss++;
      const si = base.stops.findIndex((s) => s.feeds.includes(base.stops.flatMap((x) => x.feeds)[i]));
      assert.deepEqual(p.stops.slice(0, si + 1).map((s) => [s.p.k, s.arrive]), base.stops.slice(0, si + 1).map((s) => [s.p.k, s.arrive]), '지난 일정');
      assert.ok(p.feeds[i].fed && p.feeds[i].at >= p.stops[si].arrive && p.feeds[i].at + 25 <= p.stops[si].leave);
      for (let k = i + 1; k < p.feeds.length; k++) { const w = p.feeds[k].at - p.feeds[k - 1].at; if (p.feeds[k].ok) assert.ok(w >= p.input.gap - 45 && w <= p.input.gap + 20, `${r.name} 간격 ${w}`); }
      assert.equal(p.nextFeed, p.feeds.at(-1).at + p.input.gap); assert.ok(p.nextFeed > p.end, '빠뜨린 수유');
      assert.ok(p.end <= Math.max(p.limit, p.stops[si].leave)); assert.equal(new Set(p.stops.map((s) => s.p.k)).size, p.stops.length);
      for (let k = si + 1; k < p.stops.length; k++) assert.equal(p.stops[k].arrive, p.stops[k - 1].leave + travel(p.stops[k - 1].p, p.stops[k].p).min);
      const again = makePlan(r.places, Object.fromEntries(new URLSearchParams(toQuery(p.input))));
      if (i === 0) assert.deepEqual(again.stops.map((s) => [s.p.k, s.arrive, s.leave]), p.stops.map((s) => [s.p.k, s.arrive, s.leave]), '주소로 다시 열기');
    }
  }
  t.diagnostic(`${n}가지 중 수유실을 더 놓친 것 ${miss}`); assert.ok(miss / n < 0.1, `${miss}/${n}`);
});
test('F17 "AI가 부른 순서" 숫자: 따로 센 값과 같고, 순서만 바꾼 코스는 같은 장소다', { skip }, () => {
  const f = orderFact(site, regions);
  assert.equal(f.feeds, f.rows.reduce((n, r) => n + r.feeds, 0)); assert.equal(f.models.reduce((n, m) => n + m.ok, 0), f.ok); assert.ok(f.ok <= f.best && f.best <= f.feeds);
  for (const r of f.rows) { assert.deepEqual(r.re.map((p) => p.k).sort(), r.asIs.map((p) => p.k).sort()); const a = site.questions.find((q) => q.slug === r.q).answers.find((x) => x.modelName === r.model); const cids = a.places.map((k) => site.places[k].match.contentid); const idx = r.asIs.map((p) => cids.indexOf(p.cid)); assert.deepEqual(idx, [...idx].sort((x, y) => x - y), 'AI가 부른 순서'); assert.ok(idx.every((i) => i >= 0)); }
  // 따로 세기: 코스를 다시 걸어 보고 수유 시각에 있던 곳을 직접 봅니다
  let ok = 0; for (const r of f.rows) { let t = 600; let prev = null; const st = r.asIs.map((p) => { const a = t + (prev ? travel(prev, p).min : 0); t = a + (p.long ? 180 : 90); prev = p; return [p.room, a, t]; }); for (const d of [720, 900]) if (d <= t && st.some(([room, a, l]) => room && a - 15 <= d && l >= d - 20)) ok++; }
  assert.equal(ok, f.ok);
  if (f.example) { assert.equal(f.example.before.flatMap((s) => s.feeds).filter((x) => x.ok).length, f.example.ok); assert.equal(f.example.after.flatMap((s) => s.feeds).filter((x) => x.ok).length, f.example.best); }
});
