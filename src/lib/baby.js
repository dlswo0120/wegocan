// site.json에서 수유 시간 코스에 쓸 장소를 지역별로 고릅니다.
// 유모차로 들어갈 수 있다는 기록(아기와 함께 통과)이 있는 곳만 씁니다.
import { REGIONS, regionOf, roomNote, isWaterPark, isLongStay } from './plan.mjs';

const FOOD_OR_STAY = new Set(['39', '32']); // 음식점과 숙소는 머무는 방식이 달라 코스에서 뺍니다

export function babyRegions(site) {
  const byId = new Map();
  for (const p of Object.values(site.places)) {
    if (!p.x || !p.y || !p.detail || p.verdicts.baby.verdict !== 'pass') continue;
    const ok = (key) => p.baby.some((c) => c.key === key && c.ok);
    const ai = [...new Set(p.mentions.map((m) => m.m))];
    const cur = byId.get(p.match.contentid);
    // "광안리"와 "광안리 해수욕장"처럼 같은 곳을 가리키는 이름은 하나로 모읍니다.
    if (cur) {
      cur.ai = [...new Set([...cur.ai, ...ai])];
      cur.nw = cur.nw && p.isNew;
      if (p.mentions.length > cur.count) { cur.k = p.key; cur.n = p.name; cur.count = p.mentions.length; }
      continue;
    }
    byId.set(p.match.contentid, {
      k: p.key, cid: p.match.contentid, n: p.name, x: p.x, y: p.y, t: p.type, ai, count: p.mentions.length,
      room: ok('lactation'), note: ok('lactation') ? roomNote(p.detail.lactationroom) : '',
      diaper: ok('diaper'), rent: ok('strollerRent'), long: isLongStay(p.name), g: p.genrankUrl, nw: !!p.isNew,
      region: regionOf(p.addr), water: isWaterPark(p.name), addr: p.addr,
    });
  }
  const all = [...byId.values()].filter((p) => p.region).sort((a, b) => b.ai.length - a.ai.length || (a.k < b.k ? -1 : 1));
  return REGIONS.map((r) => {
    const inRegion = all.filter((p) => p.region === r.id);
    const slim = ({ count, region, water, addr, ...p }) => p;
    return {
      id: r.id, name: r.name,
      rooms: inRegion.filter((p) => p.room), // 목록에는 음식점·물놀이장도 보여 줌
      places: inRegion.filter((p) => !p.water && !FOOD_OR_STAY.has(p.t)).map(slim),
    };
  });
}
