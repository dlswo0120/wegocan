// 2026-12-26 전체 점검에서 더한 테스트. 화면은 멀쩡해도 내용이 틀릴 수 있는 곳을 봅니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, cleanDetail } from '../src/lib/judge.js';
import { isAreaName, isForeignPlace, isDomesticQuestion, FOREIGN_SLUGS } from '../src/lib/places.js';
import { buildIndex, matchOne } from '../src/lib/match.js';
import { PARTIES } from '../src/lib/judge.js';
import { buildSite } from '../src/lib/derive.js';

const w = (route, more = {}) => judge(cleanDetail({ route, ...more }), 'wheelchair').verdict;

test('D01 "경사로 없음"은 통과가 아니다 (라플란드)', () => assert.equal(w('출입구 경사로 없음'), 'unknown'));
test('D02 괄호 속 일부 장소의 접근 불가는 일부 막힘 (석촌호수)', () => assert.equal(w('무단차 산책로로 구성되어 있으며 단차가 있는 곳은 단차제거가 되어 있음(팔각정은 접근 불가하며 돌길,숲길,흙길 있음)'), 'partial'));
test('D03 가파름·도움 필요·모래·불편·협소는 일부 막힘', () => {
  for (const r of ['출입구까지 경사로가 설치되어 있음(가파름)', '주차장에서 매표소 진입로까지 경사로가 있으며 도움이 필요', '해변가까지 접근 가능한 경사로가 설치되어 있으나 모래가 있음(경사로 중간에 낮은 턱의 단차가 있음)', '출입구까지 턱이 없어 휠체어 접근 가능함(보도 폭이 60cm인 곳이 있어 이용이 불편한 경우가 있음)', '휠체어 사용자가 손쉽게 이용할 수 있음 (평지)이동경로 폭 : 약 1m (매우 협소함)']) assert.equal(w(r), 'partial', r);
});
test('D04 "손쉽게 이용", "이용 쉬움"은 통과', () => {
  for (const r of ['휠체어 사용자가 손쉽게 이용 가능', '관광지 내부가 넓어 휠체어, 전동 스쿠터 사용자 이용 쉬움.', '경사 및 단차 없음', '출입구까지 계단이 없어 휠체어 접근 가능함']) assert.equal(w(r), 'pass', r);
});
test('D05 전체가 접근 불가면 여전히 막힘', () => assert.equal(w('계단만 있어 휠체어 접근 불가'), 'block'));
test('D06 기록 문장에서 <br/>와 뒤에 붙은 분류 이름을 지운다', () => {
  const d = cleanDetail({ route: '이용 쉬움.<br/>내부 턱 없음.', parking: '장애인 전용 주차구역 있음_무장애 편의시설', braileblock: '점자블록 있음_시각장애인 편의시설', handicapetc: '장애인 활동보조 필요_어려움' });
  assert.equal(d.route, '이용 쉬움. 내부 턱 없음.');
  assert.equal(d.parking, '장애인 전용 주차구역 있음');
  assert.equal(d.braileblock, '점자블록 있음');
  assert.equal(d.handicapetc, '장애인 활동보조 필요, 어려움');
});
test('D07 지역 이름만 이어진 것은 장소가 아니다', () => {
  for (const n of ['강원도 원주', '강원도 (삼척)', '경북 영양군', '한림읍', '전북 무주']) assert.ok(isAreaName(n), n);
  for (const n of ['제주 (우도)', '강릉 중앙시장', '정읍사', '춘천 남이섬']) assert.ok(!isAreaName(n), n);
});
test('D08 해외 장소는 뺀다. 이름에 외국 도시가 든 국내 가게는 남긴다', () => {
  for (const n of ['베트남 다낭', '도쿄', '발리', '이탈리아 북부', '몰디브']) assert.ok(isForeignPlace(n), n);
  for (const n of ['런던 베이글 뮤지엄', '파리바게뜨', '일본식당 하루', '인도네', 'N서울타워', '상하이스파이시']) assert.ok(!isForeignPlace(n), n);
});
test('D09 답이 대부분 해외인 질문은 뺀다', () => {
  for (const slug of FOREIGN_SLUGS) assert.equal(isDomesticQuestion({ slug, q: '휴양하기 가장 좋은 섬은?', cats: [] }), false);
});

const list = [
  ['39a', '39', '압구정', '경상남도 밀양시', '', '', '', '', '48', '1', 0],
  ['39b', '39', '태극당', '경상북도 영주시', '', '', '', '', '47', '2', 0],
  ['12a', '12', '광안리해수욕장', '부산 수영구', '', '', '', '', '26', '3', 0],
];
const site = (slug, names, reviewed = {}) => buildSite({
  questions: [{ slug, text: '질문' }], models: [{ model_id: 'a', name: 'A' }], list,
  details: { '39a': { route: '턱이 없음' }, '39b': { route: '턱이 없음' }, '12a': { route: '턱이 없음' } },
  results: [{ q: '질문', slug, cats: [], week: '2026-12-20', res: [{ m: 'a', st: 'ok', len: 1, ents: names.map((n, i) => [n, i + 1, n, n]), acc: {}, snip: [], cit: 0 }] }],
  reviewed, deps: { buildIndex, matchOne, judge, PARTIES, isDomesticQuestion },
});
test('D10 쇼핑 거리 "압구정"에 밀양 식당 기록을 붙이지 않는다', () => {
  assert.equal(site('shopping-streets', ['압구정']).places['압구정'].hasDetail, false);
  assert.equal(site('dining-best', ['압구정']).places['압구정'].hasDetail, true);
});
test('D11 검토해서 막은 이름과 장소가 아닌 이름', () => {
  const s = site('cafes-best', ['태극당', '네이버 예약', '도쿄'], { blocked: { 태극당: '서울' }, notPlace: ['네이버 예약'] });
  assert.deepEqual(Object.keys(s.places), ['태극당']);
  assert.equal(s.places['태극당'].verdicts.baby.verdict, 'unknown');
});
