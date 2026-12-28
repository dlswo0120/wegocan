// 일행별 판정 규칙. 사람이 정한 원칙:
//  1. 무장애 정보에 근거가 있을 때만 "통과"나 "막힘"이라고 합니다.
//  2. 정보가 없으면 "모름(?)"입니다. 막힘으로 치지 않고, 전화로 물어볼 수 있게 합니다.
//  3. 일부 구간만 어렵다는 기록이 있으면 "일부 막힘"입니다.
// 규칙의 문장은 rules.json에 사람이 읽을 수 있게 따로 적어 둡니다(빌드 때 화면에 보여 줌).

// 주 고객은 아기와 함께 나들이하는 가족입니다(2026-12-25 전인재 결정). 휠체어·어르신 일행도 같이 봅니다.
export const PARTIES = {
  baby: { label: '아기와 함께', short: '아기' },
  wheelchair: { label: '휠체어', short: '휠체어' },
  elder: { label: '어르신', short: '어르신' },
};

// 아기와 함께 갈 때 확인할 것. 판정(들어갈 수 있나)과 따로, 있는지 없는지만 보여 줍니다.
export const BABY_CHECKS = [
  ['strollerRent', '유모차 대여'],
  ['lactation', '수유실'],
  ['diaper', '기저귀 교환대'],
  ['babyChair', '유아 의자'],
  ['elevator', '엘리베이터'],
];

export const VERDICT = {
  pass: { label: '통과', mark: '○' },
  partial: { label: '일부 막힘', mark: '△' },
  block: { label: '막힘', mark: '×' },
  unknown: { label: '모름', mark: '?' },
};

const has = (s) => typeof s === 'string' && s.trim().length > 0;

// 출입 경로(route) 문장에서 읽는 신호
// 2026-12-26 점검: 기록 문장 전체를 읽고 "손쉽게 이용", "이용 쉬움" 같은 표현을 더함
const ROUTE_OK = /손쉽게\s*이용|이용\s*(이\s*)?쉬움|다니기에\s*무리는?\s*없|무장애\s*(탐방로|나눔길)|접근\s*가능한|출입구까지\s*평지|(단차|턱|계단)[이가은는도]?\s*(전혀\s*)?없|무단차|편하게\s*이동|이동\s*(이\s*)?용이|휠체어\s*(로\s*)?(접근|진입|출입|이동|관람)\s*(이\s*)?가능|경사로|평탄|무단차/;
const ROUTE_BAD = /(접근|진입|출입|이동)\s*(이\s*)?(불가|어려|힘들)|계단(만|으로만)|계단을?\s*이용해야|휠체어\s*(로\s*)?(접근|진입|이용)\s*(이\s*)?(불가|어려|힘들)/;
const ROUTE_SOME = /가파|급함|급경사|도움이?\s*필요|모래|불편|협소|1대만|탐방로|(단차|턱)[이가]?\s*있|일부|구간|부분|제외|경사\s*(가\s*)?(있|심)|오르막|비탈|자갈|흙|비포장|숲길|계단/;

const NO_WORD = /없음|없습니다|불가|미설치|미운영|않/;

// 화면과 판정에 쓰기 전에 기록 문장을 다듬습니다: <br/> 같은 표시, 뒤에 붙은 "_무장애 편의시설", 붙어 버린 문장
export function cleanText(v) {
  if (typeof v !== 'string') return v;
  return v
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/_\s*(무장애|[가-힣]{2,4}장애인)\s*편의(시설|정보)/g, '')
    .replace(/_/g, ', ')
    .replace(/([가-힣)])\.(?=[가-힣(])/g, '$1. ')
    .replace(/\s+/g, ' ')
    .trim();
}
export function cleanDetail(d) {
  if (!d || typeof d !== 'object') return d;
  return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, cleanText(v)]));
}

// 괄호 속은 덧붙임이라 빼고 있는지 없는지를 읽습니다.
// 예: "유모차 무료대여 가능함 (단, 공원 내 동물원 출입 불가)"는 빌릴 수 있다는 기록입니다.
const isNo = (v) => NO_WORD.test(String(v).replace(/\([^)]*\)/g, ' ').trim() || v);

export function readSignals(d) {
  if (!d || typeof d !== 'object') return null;
  // "경사로 없음"은 들어갈 수 있다는 기록이 아닙니다(예: 라플란드). 이 말은 빼고 나머지로 봅니다.
  const route = (d.route || '').replace(/경사로[가는은]?\s*(없|미설치)[가-힣]*/g, ' ');
  const main = route.replace(/\([^)]*\)/g, ' '); // 괄호 속은 일부 구간에 대한 덧붙임
  const s = {
    hasAny: Object.entries(d).some(([k, v]) => k !== 'contentid' && has(v)),
    routeOk: ROUTE_OK.test(route),
    routeBad: ROUTE_BAD.test(route),
    routeSome: ROUTE_SOME.test(route.replace(/(계단|단차|턱)[이가은는도]?\s*(전혀\s*)?없[가-힣]*/g, ' ')),
    routeBadPart: ROUTE_BAD.test(route) && !ROUTE_BAD.test(main) && ROUTE_OK.test(main),
    restroom: has(d.restroom) && /장애인/.test(d.restroom) && !isNo(d.restroom),
    elevator: has(d.elevator) && !isNo(d.elevator),
    wheelchairRent: has(d.wheelchair) && /대여|비치/.test(d.wheelchair) && !/대여\s*(불가|안)/.test(d.wheelchair),
    strollerRent: has(d.stroller) && !isNo(d.stroller),
    strollerNo: has(d.stroller) && isNo(d.stroller),
    parking: has(d.parking) && /장애인|가능|있/.test(d.parking) && !/불가/.test(d.parking),
    lactation: has(d.lactationroom) && !isNo(d.lactationroom),
    diaper: /기저귀/.test(`${d.infantsfamilyetc || ''} ${d.lactationroom || ''} ${d.restroom || ''}`),
    babyChair: (has(d.babysparechair) && !isNo(d.babysparechair)) || /유아용\s*(보조|보호)?\s*의자|아기\s*의자/.test(d.infantsfamilyetc || ''),
    familyRestroom: /가족\s*화장실|키즈\s*화장실|유아용\s*화장실/.test(`${d.infantsfamilyetc || ''} ${d.restroom || ''}`),
  };
  return s;
}

// 결과: { verdict, reasons: [{ok:boolean, text}] }
export function judge(detail, party) {
  const s = readSignals(detail);
  if (!s || !s.hasAny) return { verdict: 'unknown', reasons: [{ ok: null, text: '무장애 정보에 이 장소의 기록이 없습니다' }] };

  const reasons = [];
  const note = (ok, text) => reasons.push({ ok, text });

  if (s.routeBadPart) note(null, `출입 경로: ${detail.route}`);
  else if (s.routeBad) note(false, `출입 경로: ${detail.route}`);
  else if (s.routeOk) note(true, `출입 경로: ${detail.route}`);
  else if (has(detail.route)) note(null, `출입 경로: ${detail.route}`);

  if (party === 'wheelchair') {
    if (s.restroom) note(true, `화장실: ${detail.restroom}`);
    if (s.elevator) note(true, `엘리베이터: ${detail.elevator}`);
    if (s.wheelchairRent) note(true, `휠체어: ${detail.wheelchair}`);
    if (s.parking) note(true, `주차: ${detail.parking}`);
  }
  if (party === 'baby') {
    if (s.strollerRent) note(true, `유모차: ${detail.stroller}`);
    if (s.strollerNo) note(false, `유모차: ${detail.stroller}`);
    if (s.lactation) note(true, `수유실: ${detail.lactationroom}`);
    if (has(detail.infantsfamilyetc)) note(true, `영유아 가족: ${detail.infantsfamilyetc}`);
    if (s.elevator) note(true, `엘리베이터: ${detail.elevator}`);
  }
  if (party === 'elder') {
    if (s.elevator) note(true, `엘리베이터: ${detail.elevator}`);
    if (s.wheelchairRent) note(true, `휠체어: ${detail.wheelchair}`);
    if (s.restroom) note(true, `화장실: ${detail.restroom}`);
    if (s.parking) note(true, `주차: ${detail.parking}`);
  }

  let verdict;
  // 접근 불가가 괄호 속 일부 장소에 대한 말이면 일부 막힘(예: 석촌호수의 팔각정)
  if (s.routeBadPart) verdict = 'partial';
  else if (s.routeBad) verdict = s.elevator ? 'partial' : 'block';
  else if (s.routeOk) verdict = s.routeSome ? 'partial' : 'pass';
  else if (party === 'baby' && s.strollerNo) verdict = 'block';
  else if (party === 'baby' && s.strollerRent) verdict = 'pass';
  // 어르신: 휠체어 대여만으로는 걷는 길이 편하다고 볼 수 없어(예: 성산일출봉) 엘리베이터 기록이 있을 때만 통과로 봅니다.
  else if (party === 'elder' && s.elevator) verdict = 'pass';
  else verdict = 'unknown';

  if (verdict === 'unknown' && reasons.length === 0) {
    reasons.push({ ok: null, text: '기록은 있지만 출입 경로에 대한 내용이 없습니다' });
  }
  return { verdict, reasons };
}

// 아기와 함께 갈 때 체크리스트: [{ key, label, ok }]. 기록이 없으면 빈 배열.
export function babyChecks(detail) {
  const s = readSignals(detail);
  if (!s || !s.hasAny) return [];
  return BABY_CHECKS.map(([key, label]) => ({ key, label, ok: !!s[key] }));
}
