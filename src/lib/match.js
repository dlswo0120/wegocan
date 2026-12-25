// AI가 부른 장소 이름을 무장애 여행 정보의 장소와 맞춥니다.
// 확신이 없으면 맞추지 않습니다. 틀린 장소의 정보를 보여 주는 것보다 "정보 없음"이 안전합니다.

// 관광지·문화시설·레포츠·쇼핑을 먼저 봅니다. 숙박(32)과 음식점(39)은 같은 이름의 가게가 많아 뒤로 둡니다.
const PLACE_TYPES = new Set(['12', '14', '28', '38', '15']);
const TYPE_PRIORITY = { '12': 0, '14': 0, '28': 1, '38': 1, '15': 2, '39': 3, '32': 4 };

// 이름 앞에 붙는 지역 이름: "경주 불국사", "부산 감천문화마을", "제주 함덕해수욕장"
const REGIONS = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주',
  '경주', '안동', '강릉', '속초', '양양', '전주', '여수', '순천', '통영', '거제', '남해', '가평', '양평', '수원', '파주', '춘천', '평창', '정선', '단양',
  '태안', '보령', '포항', '목포', '군산', '공주', '부여', '담양', '고성', '삼척', '동해', '서귀포', '영도', '해운대', '김해', '용인', '고양', '성남', '하남',
  '여의도', '잠실', '송도', '광교', '판교', '일산', '분당', '평택', '이천', '여주', '양주', '안성', '시흥', '김포', '영종도', '강화'];
const REGION_RE = new RegExp(`^(${REGIONS.join('|')})(특별시|광역시|특별자치시|특별자치도|도|시|군|구)?\\s+`);

const SAME_PLACE_TAIL = /^(국립공원|도립공원|어드벤처|어뮤즈먼트|본점|점|일원|해수욕장|해변|관광지|관광특구|테마파크|마을|거리)$/;

export function normalize(name) {
  return String(name || '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/[\s·・‧.,'"’“”\-_/&]/g, '')
    .toLowerCase();
}

// 괄호 속 말: "불국사(서울)" → "서울"
const qualifier = (title) => (String(title).match(/\(([^)]*)\)/) || [])[1]?.trim() || '';
const isRegionWord = (q) => q && (REGIONS.includes(q) || /(시|군|구|동|읍|면|점)$/.test(q));
const stripRegion = (name) => String(name || '').replace(REGION_RE, '');

// 목록 행: [contentid, typeid, title, addr1, mapx, mapy, tel, lcls3, regn, signgu, hasimg]
export function buildIndex(list) {
  const byNorm = new Map();
  const add = (k, row) => {
    if (!k) return;
    if (!byNorm.has(k)) byNorm.set(k, []);
    if (!byNorm.get(k).includes(row)) byNorm.get(k).push(row);
  };
  for (const row of list) {
    add(normalize(row[2]), row);
    add(normalize(stripRegion(row[2])), row); // "경주 불국사"는 "불국사"로도 찾습니다
  }
  return byNorm;
}

function rank(rows) {
  return [...rows].sort((a, b) => (TYPE_PRIORITY[a[1]] ?? 9) - (TYPE_PRIORITY[b[1]] ?? 9));
}

function decide(name, rows, how) {
  // 지역을 뜻하는 괄호가 붙은 곳은 그 지역 이름이 AI 답에도 있을 때만 씁니다: 불국사 ≠ 불국사(서울)
  let cands = rows.filter((r) => {
    const q = qualifier(r[2]);
    return !isRegionWord(q) || String(name).includes(q.replace(/(시|군|구|점)$/, ''));
  });
  if (!cands.length) return null;
  const places = cands.filter((r) => PLACE_TYPES.has(r[1]));
  if (places.length) cands = places;
  const areas = new Set(cands.map((r) => `${r[8]}-${r[9]}`));
  if (areas.size > 1) return { contentid: null, how: 'ambiguous', count: cands.length };
  const r = rank(cands)[0];
  return { contentid: r[0], title: r[2], how };
}

export function matchOne(name, index, list, aliases = {}) {
  // 사람이 '맞추지 않음'으로 정한 이름(값이 null)은 건너뜁니다. 예: 서울 남산인지 경주 남산인지 알 수 없는 "남산"
  if (Object.prototype.hasOwnProperty.call(aliases, name) && aliases[name] === null) return { contentid: null, how: 'blocked' };
  const raw = aliases[name] || name;
  const tries = [
    [normalize(raw), aliases[name] ? 'alias' : 'exact'],
    [normalize(stripRegion(raw)), 'exact'],
    [normalize(`${stripRegion(raw)}국립공원`), 'similar'],
  ];
  for (const [n, how] of tries) {
    if (n.length < 2) continue;
    const rows = index.get(n);
    if (rows?.length) {
      const d = decide(name, rows, how);
      if (d) return d;
    }
  }
  // 무장애 정보의 이름이 AI가 부른 이름으로 시작하는 경우: "롯데월드" → "롯데월드 어드벤처"
  // 관광지·문화시설만, 뒤에 붙은 말이 같은 장소를 가리킬 때만 씁니다. 북한산 ≠ 북한산 자락길
  const n = normalize(stripRegion(raw));
  if (n.length >= 3) {
    const starts = list.filter((r) => {
      if (!PLACE_TYPES.has(r[1])) return false;
      const t = normalize(stripRegion(r[2]));
      return t.startsWith(n) && SAME_PLACE_TAIL.test(t.slice(n.length));
    });
    if (starts.length && new Set(starts.map((r) => normalize(stripRegion(r[2])))).size === 1) {
      const d = decide(name, starts, 'similar');
      if (d) return d;
    }
  }
  return { contentid: null, how: 'none' };
}

export function matchAll(places, list, aliases = {}) {
  const index = buildIndex(list);
  const out = {};
  for (const p of Object.values(places)) {
    out[p.id] = { name: p.name, slug: p.slug, ...matchOne(p.name, index, list, aliases) };
  }
  return out;
}
