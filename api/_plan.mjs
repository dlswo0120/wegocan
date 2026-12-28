// 수유 시간 코스: 수유할 때마다 수유실 기록이 있는 장소에 있도록 하루 코스를 짭니다.
// 브라우저(/baby/), 달력 파일(api/alarm.mjs), 빌드, 테스트가 모두 이 파일 하나를 씁니다.
// 시각은 모두 자정부터의 분(分)입니다. 같은 입력이면 언제나 같은 코스가 나옵니다.

export const DEFAULTS = { at: 10 * 60, last: 9 * 60, gap: 180, hours: 6 };
export const GAPS = [120, 150, 180, 210, 240];
export const HOURS = [4, 6, 8];
export const FEED_MIN = 25; // 수유와 정리에 두는 시간
const EARLY = 45; // 이만큼까지는 당겨 먹이기
const LATE = 20; // 이만큼까지는 늦게 먹이기
const DAY_END = 20 * 60;

export const REGIONS = [
  ['seoul', '서울', ['서울특별시']],
  ['gyeonggi', '경기·인천', ['경기도', '인천광역시']],
  ['gangwon', '강원', ['강원특별자치도']],
  ['chungcheong', '대전·충청', ['대전광역시', '세종특별자치시', '충청남도', '충청북도']],
  ['jeolla', '광주·전라', ['전남광주통합특별시', '광주광역시', '전라남도', '전북특별자치도']],
  ['daegu', '대구·경북', ['대구광역시', '경상북도']],
  ['busan', '부산·울산·경남', ['부산광역시', '울산광역시', '경상남도']],
  ['jeju', '제주', ['제주특별자치도']],
].map(([id, name, sido]) => ({ id, name, sido }));
export const regionOf = (addr) => REGIONS.find((r) => r.sido.includes(String(addr || '').split(' ')[0]))?.id ?? null;

export const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export function parseHm(s, fallback) {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(String(s ?? ''));
  if (!m || +m[1] > 23 || +m[2] > 59) return fallback;
  return +m[1] * 60 + +m[2];
}

// 수유실 기록에서 위치와 비품만 남깁니다: "수유실 있음(3층 엘리베이터 옆)" → "3층 엘리베이터 옆"
export function roomNote(text) {
  let t = String(text || '').trim().replace(/^\*?\s*수유실\s*(이)?\s*있음\s*[.:]?\s*/, '').replace(/^위치\s*:\s*/, '').trim();
  while (/^\([^()]*(\([^()]*\)[^()]*)*\)$/.test(t)) t = t.slice(1, -1).trim();
  t = t.replace(/^\(([^()]*)\)\s*(?=\S)/, '$1. '); // "(1층 맞은편)아기침대" → "1층 맞은편. 아기침대"
  // 닫는 괄호가 빠진 원문
  if (/^\([^)]*$/.test(t)) t = t.slice(1).trim();
  return t;
}

// 물놀이장은 머무는 시간을 어림하기 어렵고 아기와 하루 코스에 끼워 넣기 맞지 않아 뺍니다.
export const isWaterPark = (name) => /워터|캐리비안|오션월드|플레이도시|리솜|아쿠아필드|스파비스/.test(name);
export const isLongStay = (name) => /에버랜드|롯데월드 어드벤처|서울랜드|레고랜드|이월드|경주월드|서울대공원|오월드|민속촌|순천만국가정원|남이섬/.test(name);
export const stays = (p) => (p.long ? [150, 180, 240] : [60, 90, 120]);

export function km(a, b) {
  const R = Math.PI / 180;
  const h = Math.sin(((b.y - a.y) * R) / 2) ** 2 + Math.cos(a.y * R) * Math.cos(b.y * R) * Math.sin(((b.x - a.x) * R) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
// 직선거리로 어림한 이동 시간. 가까우면 유모차로 걷고(시속 3km), 멀면 차로 가며 타고 내리는 15분을 더합니다.
// 처음 5km는 시속 20km, 그다음 15km는 40km, 그 뒤로는 60km로 잡아 거리가 늘면 시간도 반드시 늘어납니다.
export function travel(a, b) {
  const road = km(a, b) * 1.3;
  if (road <= 1.2) return { min: Math.max(5, Math.ceil((road / 3) * 60 / 5) * 5), walk: true, km: road };
  const drive = Math.min(road, 5) / 20 + Math.min(Math.max(road - 5, 0), 15) / 40 + Math.max(road - 20, 0) / 60;
  return { min: Math.ceil((drive * 60 + 15) / 5) * 5, walk: false, km: road };
}

export function cleanInput(raw, places) {
  const notes = [];
  const n = (v, list, d) => (list.includes(Number(v)) ? Number(v) : d);
  const read = (v, d) => (typeof v === 'number' ? v : parseHm(v, d));
  const gap = n(raw.gap, GAPS, DEFAULTS.gap);
  let at = read(raw.at, DEFAULTS.at);
  if (at < 7 * 60 || at > 17 * 60) {
    at = Math.min(Math.max(at, 7 * 60), 17 * 60);
    notes.push(`첫 장소 도착은 07:00부터 17:00까지 고를 수 있어 ${hm(at)}로 맞췄어요.`);
  }
  let last = read(raw.last, null);
  if (last === null) last = at - 60;
  else if (last > at || at - last > 360) {
    const why = last > at ? '마지막 수유가 도착보다 늦어서' : '마지막 수유가 도착보다 6시간 넘게 일러서';
    last = at - 60;
    notes.push(`${why} 도착 1시간 전(${hm(last)})으로 맞췄어요.`);
  }
  const keys = new Set(places.map((p) => p.k));
  const no = [...new Set(Array.isArray(raw.no) ? raw.no : String(raw.no || '').split(',').filter(Boolean))].filter((k) => keys.has(k)).slice(0, 20);
  const fed = (Array.isArray(raw.fed) ? raw.fed : String(raw.fed || '').split(',')).map((t) => (typeof t === 'number' ? t : parseHm(t, null))).filter((t) => Number.isInteger(t)).slice(0, 6);
  // 실제로 걸린 시간(분). 먹인 시각과 같은 순서입니다.
  const took = (Array.isArray(raw.took) ? raw.took : String(raw.took || '').split(',')).slice(0, fed.length).map((v) => { const m = Math.round(Number(v)); return m > 0 && m <= 120 ? m : 0; });
  const must = keys.has(raw.must) && !no.includes(raw.must) ? raw.must : '';
  return { at, last, gap, hours: n(raw.hours, HOURS, DEFAULTS.hours), must, no, fed, took, notes };
}

// 한 장소에 머무는 동안의 수유. 떠난 뒤 곧 먹을 때가 되면 떠나기 전에 당겨 먹입니다.
function feedsAt(p, arrive, leave, due, gap, first) {
  const feeds = [];
  let miss = 0;
  let off = 0;
  let d = due;
  // 수유실이 없는 곳에서는 떠난 뒤의 수유를 미리 떠안지 않습니다. 다음 장소의 수유실에서 먹입니다.
  while (d <= leave + (p.room ? LATE : 0)) {
    const at = Math.max(arrive + 5, Math.min(d, leave - FEED_MIN));
    const late = at - d;
    // 첫 장소에 오기 전에 이미 때가 지난 것은 코스 탓이 아니므로 도착해서 바로 먹이는 것으로 봅니다.
    const ok = p.room && (late <= LATE || (first && !feeds.length)) && -late <= EARLY;
    feeds.push({ at, due: d, ok });
    if (!ok) miss++;
    off += Math.abs(late);
    d = at + gap;
  }
  return { feeds, miss, off, due: d };
}

// 정해진 앞부분(from) 뒤에 장소를 이어 붙여 가장 좋은 하루를 찾습니다. 앞부분이 비어 있으면 처음부터 짭니다.
function search(places, input, end, from) {
  const pool = places.filter((p) => !input.no.includes(p.k));
  const must = pool.find((p) => p.k === input.must) || null;
  const near = must ? pool.filter((p) => travel(must, p).min <= 60) : pool;
  const base = (p) => 14 * p.ai.length + (p.note ? 8 : 0) + (p.diaper ? 6 : 0) + (p.k === input.must ? 5000 : 0);

  // 같은 두 곳 사이를 여러 번 재므로 한 번 잰 값은 적어 둡니다.
  const memo = new Map();
  const go2 = (a, b) => { const k = `${a.k}|${b.k}`; let v = memo.get(k); if (!v) { v = travel(a, b); memo.set(k, v); } return v; };
  let beam = [from];
  const rank = (s) => {
    const empty = end - s.t; // 비는 시간
    return s.score - 1000 * s.miss - (s.stops.length < 2 ? 400 : 0) - Math.max(0, empty - 45) * 0.9;
  };
  let best = from.stops.length ? from : null;
  for (let depth = from.stops.length; depth < 5; depth++) {
    const next = [];
    for (const s of beam) {
      const prev = s.stops.at(-1);
      for (const p of near) {
        if (s.stops.some((x) => x.p.k === p.k || go2(x.p, p).km < 0.325)) continue; // 같은 건물·단지 안은 한 번만
        const go = prev ? go2(prev.p, p) : { min: 0, walk: false, km: 0 };
        if (go.min > 60) continue;
        const arrive = s.t + go.min;
        for (const stay of stays(p)) {
          const leave = arrive + stay;
          if (leave > end) continue;
          const f = feedsAt(p, arrive, leave, s.due, input.gap, !prev);
          const same = s.stops.filter((x) => x.p.t === p.t).length;
          next.push({
            stops: [...s.stops, { p, arrive, leave, go, feeds: f.feeds }],
            t: leave, due: f.due, miss: s.miss + f.miss,
            score: s.score + base(p) - go.min * 1.6 - f.off * 0.5 - same * 14 - Math.abs(stay - (p.long ? 180 : 90)) * 0.15,
          });
        }
      }
    }
    if (!next.length) break;
    next.sort((a, b) => rank(b) - rank(a) || (a.stops.map((x) => x.p.k).join() < b.stops.map((x) => x.p.k).join() ? -1 : 1));
    if (!best || rank(next[0]) > rank(best)) best = next[0];
    // 꼭 갈 곳을 이미 넣은 순서만 남기면 "먼저 다른 곳, 그다음 꼭 갈 곳"을 놓치므로 반씩 남깁니다.
    const has = (s) => s.stops.some((x) => x.p.k === input.must);
    beam = must ? [...next.filter(has).slice(0, 160), ...next.filter((s) => !has(s)).slice(0, 160)] : next.slice(0, 240);
  }
  return best;
}

function finish(best, input, end) {
  if (!best) return { input, stops: [], feeds: [], miss: 0, nextFeed: input.last + input.gap, end: input.at, limit: end };
  const feeds = best.stops.flatMap((s) => s.feeds.map((f) => ({ ...f, k: s.p.k, name: s.p.n, room: s.p.room, note: s.p.note })));
  return { input, stops: best.stops, feeds, miss: feeds.filter((f) => !f.ok).length, nextFeed: best.due, end: best.t, limit: end };
}

// i번째 수유를 실제로는 actual에 했을 때: 거기까지는 그대로 두고 남은 하루를 다시 짭니다.
// 누른 시각을 코스에 맞춰 바꾸지 않습니다. 코스보다 일찍 도착해 먹였으면 도착을 당기고(30분까지),
// 그보다 이르면 아직 앞 장소에 있던 것으로 봅니다.
const PULL = 30;
export function refeed(places, plan, i, actual, took = 0) {
  const at0 = plan.feeds[i];
  if (!at0) return plan;
  const { input } = plan;
  const count = (n) => plan.stops.slice(0, n + 1).reduce((x, s) => x + s.feeds.length, 0);
  const holds = (j) => plan.stops.findIndex((_, n) => count(n) > j);
  let si = holds(i);
  const floor = i ? holds(i - 1) : 0; // 앞 수유를 한 곳보다 뒤로는 가지 않음
  while (si > floor && actual < plan.stops[si].arrive - PULL) si--;
  let s = plan.stops[si];
  const kept = s.feeds.slice(0, Math.max(0, i - (count(si) - s.feeds.length)));
  const head = plan.stops.slice(0, si);
  const before = i ? plan.feeds[i - 1].at + 30 : 0;
  let earliest = s.arrive;
  const prev = head.at(-1);
  const move = prev ? s.arrive - prev.leave : 0;
  if (prev && !kept.length) {
    const lastFeed = prev.feeds.at(-1);
    const stay = Math.max(prev.arrive + 20, lastFeed ? lastFeed.at + Math.max(FEED_MIN, (lastFeed.took || 0) + 5) : 0);
    earliest = Math.min(s.arrive, Math.max(s.arrive - PULL, stay + move));
  }
  const at = Math.min(Math.max(actual, earliest, before), s.leave + 60);
  if (at < s.arrive) {
    head[si - 1] = { ...prev, leave: at - move };
    s = { ...s, arrive: at };
  }
  // 조금 늦게 먹이면 그만큼 더 머뭅니다.
  const need = Math.max(FEED_MIN, Math.min(took, 120) + 5);
  const leave = Math.max(s.leave, at + need);
  const rest = feedsAt(s.p, at + need, leave, at + input.gap, input.gap, false);
  const feeds = [...kept, { at, due: at0.due, ok: s.p.room, fed: true, took }, ...rest.feeds];
  const stops = [...head, { ...s, leave, feeds }];
  const from = { stops, t: leave, due: rest.due, miss: stops.reduce((n, x) => n + x.feeds.filter((f) => !f.ok).length, 0), score: 0 };
  return finish(search(places, input, plan.limit, from), { ...input, fed: [...input.fed.slice(0, i), at], took: Array.from({ length: i + 1 }, (_, k) => (k < i ? input.took[k] || 0 : took)) }, plan.limit);
}

export function makePlan(places, raw = {}) {
  const input = cleanInput(raw, places);
  const end = Math.min(input.at + input.hours * 60, DAY_END);
  const want = input.fed;
  const spent = input.took;
  let plan = finish(search(places, { ...input, fed: [] }, end, { stops: [], t: input.at, due: input.last + input.gap, miss: 0, score: 0 }), { ...input, fed: [], took: [] }, end);
  for (let i = 0; i < want.length && i < plan.feeds.length; i++) plan = refeed(places, plan, i, want[i], spent[i] || 0);
  return plan;
}

export const mapUrl = (name) => `https://map.naver.com/p/search/${encodeURIComponent(name)}`;

export function toQuery(input, extra = {}) {
  const q = new URLSearchParams();
  q.set('at', hm(input.at));
  q.set('last', hm(input.last));
  q.set('gap', String(input.gap));
  q.set('hours', String(input.hours));
  if (input.must) q.set('must', input.must);
  if (input.no.length) q.set('no', input.no.join(','));
  if (input.fed.length) q.set('fed', input.fed.map(hm).join(','));
  if (input.took.some(Boolean)) q.set('took', input.took.join(','));
  for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
  return q.toString();
}

const place = (f) => (f.note ? `${f.name} 수유실: ${f.note}` : `${f.name} 수유실 (자세한 위치는 기록에 없어 도착해서 확인)`);

export function briefing(plan, regionName, week) {
  const { input } = plan;
  const out = ['[아기 수유 시간 코스]', '', `${regionName}, 첫 장소 도착 ${hm(input.at)}`, `마지막 수유 ${hm(input.last)}, 간격 ${gapText(input.gap)}`, ''];
  for (const s of plan.stops) {
    out.push(`${hm(s.arrive)}~${hm(s.leave)} ${s.p.n}`);
    for (const f of s.feeds) out.push(f.ok ? `  ${hm(f.at)} 수유 (수유실: ${s.p.note || '있음, 위치는 도착해서 확인'})` : `  ${hm(f.at)} 수유할 때인데 이곳은 수유실 기록이 없어요`);
  }
  out.push('', `다음 수유는 ${hm(plan.nextFeed)}쯤이에요.`, '이동 시간은 직선거리로 어림했어요. 쉬는 날과 문 여는 시간은 가기 전에 확인하세요.', `출처: GenRank.com(${week}), 한국관광공사 무장애 여행 정보`);
  return out.join('\n');
}
export const gapText = (g) => `${Math.floor(g / 60)}시간${g % 60 ? ' 30분' : ''}`;

// 달력 파일: 수유 시각마다 20분 전에 알림
export function icsPlan(plan, regionName, date, stamp = '20260101T000000Z') {
  const utc = (min) => {
    const d = new Date(`${date}T00:00:00+09:00`);
    d.setUTCMinutes(d.getUTCMinutes() + min);
    return d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  };
  const esc = (t) => String(t).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//wegocan//feeding//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  const add = (uid, from, to, title, desc, alarm) => {
    L.push('BEGIN:VEVENT', `UID:${uid}@wegocan.vercel.app`, `DTSTAMP:${stamp}`, `DTSTART:${utc(from)}`, `DTEND:${utc(to)}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(desc)}`);
    if (alarm) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, 'TRIGGER:-PT20M', 'END:VALARM');
    L.push('END:VEVENT');
  };
  // 일정 번호는 장소까지 넣어 만듭니다. 시각만 쓰면 다른 코스를 넣을 때 달력이 먼저 넣은 장소를 그대로 둡니다(아이폰 SE3에서 확인).
  const id = (kind, k, a, b) => {
    let h = 5381;
    for (const ch of `${kind}|${k}|${a}|${b}`) h = (h * 33 + ch.codePointAt(0)) >>> 0;
    return `${kind}-${date.replace(/-/g, '')}-${a}-${b}-${h.toString(36)}`;
  };
  plan.stops.forEach((s) => add(id('stop', s.p.k, s.arrive, s.leave), s.arrive, s.leave, s.p.n, `수유 시간 코스 (${regionName})`, false));
  plan.feeds.forEach((f) => add(id('feed', f.k, f.at, f.at + FEED_MIN), f.at, f.at + FEED_MIN, f.ok ? `수유: ${f.name}` : `수유: ${f.name} (수유실 기록 없음)`, f.ok ? place(f) : '수유실 기록이 없는 곳이에요. 가까운 수유실을 미리 찾아 주세요.', true));
  L.push('END:VCALENDAR', '');
  // 한 줄은 75바이트까지라 긴 줄은 접습니다.
  const enc = new TextEncoder();
  return L.flatMap((line) => {
    const parts = [];
    let cur = '';
    for (const ch of line) {
      if (enc.encode((parts.length ? ' ' : '') + cur + ch).length > 74) { parts.push(cur); cur = ''; }
      cur += ch;
    }
    parts.push(cur);
    return parts.map((x, i) => (i ? ` ${x}` : x));
  }).join('\r\n');
}
