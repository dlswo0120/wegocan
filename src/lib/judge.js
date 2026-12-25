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
const ROUTE_OK = /(단차|턱|계단)[이가은는도]?\s*(전혀\s*)?없|무단차|편하게\s*이동|이동\s*(이\s*)?용이|휠체어\s*(로\s*)?(접근|진입|출입|이동|관람)\s*(이\s*)?가능|경사로|평탄|무단차/;
const ROUTE_BAD = /(접근|진입|출입|이동)\s*(이\s*)?(불가|어려|힘들)|계단(만|으로만)|계단을?\s*이용해야|휠체어\s*(로\s*)?(접근|진입|이용)\s*(이\s*)?(불가|어려|힘들)/;
const ROUTE_SOME = /일부|구간|부분|제외|경사\s*(가\s*)?(있|심)|오르막|비탈|자갈|흙|비포장|숲길|계단/;

const NO_WORD = /없음|없습니다|불가|미설치|미운영|않/;

export function readSignals(d) {
  if (!d || typeof d !== 'object') return null;
  const route = d.route || '';
  const s = {
    hasAny: Object.entries(d).some(([k, v]) => k !== 'contentid' && has(v)),
    routeOk: ROUTE_OK.test(route),
    routeBad: ROUTE_BAD.test(route),
    routeSome: ROUTE_SOME.test(route),
    restroom: has(d.restroom) && /장애인/.test(d.restroom) && !NO_WORD.test(d.restroom),
    elevator: has(d.elevator) && !NO_WORD.test(d.elevator),
    wheelchairRent: has(d.wheelchair) && /대여|비치/.test(d.wheelchair) && !/대여\s*(불가|안)/.test(d.wheelchair),
    strollerRent: has(d.stroller) && !NO_WORD.test(d.stroller),
    strollerNo: has(d.stroller) && NO_WORD.test(d.stroller),
    parking: has(d.parking) && /장애인|가능|있/.test(d.parking) && !/불가/.test(d.parking),
    lactation: has(d.lactationroom) && !NO_WORD.test(d.lactationroom),
    diaper: /기저귀/.test(`${d.infantsfamilyetc || ''} ${d.lactationroom || ''} ${d.restroom || ''}`),
    babyChair: (has(d.babysparechair) && !NO_WORD.test(d.babysparechair)) || /유아용\s*(보조|보호)?\s*의자|아기\s*의자/.test(d.infantsfamilyetc || ''),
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

  if (s.routeBad) note(false, `출입 경로: ${detail.route}`);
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
  if (s.routeBad) verdict = s.elevator ? 'partial' : 'block';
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
