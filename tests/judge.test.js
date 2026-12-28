import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judge, readSignals } from '../src/lib/judge.js';

// 실제 무장애 여행 정보에서 받은 서울숲 기록(2026-12-24 조회)
const seoulForest = {
  contentid: '128611', parking: '가능',
  route: '출입구까지 단차가 없어 휠체어 접근 가능함(데크로드,숲길구간 있음)',
  wheelchair: '휠체어 대여 가능함(방문자센터에서 5대 대여 가능하고 신분증 필요 - 2시간 무료 대여)',
  restroom: '장애인 전용 화장실 있음(각 일반화장실마다)',
  stroller: '유모차 무료대여 가능함 (방문자센터)',
  elevator: '', lactationroom: '',
};

test('기록이 없으면 모름', () => {
  assert.equal(judge(null, 'wheelchair').verdict, 'unknown');
  assert.equal(judge({}, 'stroller').verdict, 'unknown');
  assert.equal(judge({ contentid: '1', route: '' }, 'elder').verdict, 'unknown');
});

test('단차 없음 + 숲길 구간이 있으면 일부 막힘으로 본다', () => {
  const r = judge(seoulForest, 'wheelchair');
  assert.equal(r.verdict, 'partial');
  assert.ok(r.reasons.some((x) => x.ok && x.text.includes('화장실')));
});

test('단차 없음만 있으면 통과', () => {
  const r = judge({ contentid: '2', route: '출입구까지 턱이 없어 휠체어 접근 가능함' }, 'wheelchair');
  assert.equal(r.verdict, 'pass');
});

test('접근 불가 기록은 막힘', () => {
  const r = judge({ contentid: '3', route: '출입구에 계단이 있어 휠체어 접근 불가' }, 'wheelchair');
  assert.equal(r.verdict, 'block');
  assert.equal(r.reasons[0].ok, false);
});

test('접근이 어렵지만 엘리베이터가 있으면 일부 막힘', () => {
  const r = judge({ contentid: '4', route: '정문은 계단만 있어 접근 어려움', elevator: '후문 엘리베이터 있음' }, 'wheelchair');
  assert.equal(r.verdict, 'partial');
});

test('아기와 함께: 경로 기록이 없어도 대여가 있으면 통과, "없음"이면 막힘', () => {
  assert.equal(judge({ contentid: '5', stroller: '유모차 대여 가능' }, 'baby').verdict, 'pass');
  assert.equal(judge({ contentid: '6', stroller: '유모차 대여 없음' }, 'baby').verdict, 'block');
});

test('"없음"이 들어간 화장실 기록은 근거로 쓰지 않는다', () => {
  const s = readSignals({ contentid: '7', restroom: '장애인 화장실 없음' });
  assert.equal(s.restroom, false);
});

test('어르신: 엘리베이터 기록만 있어도 통과', () => {
  assert.equal(judge({ contentid: '8', elevator: '엘리베이터 2대' }, 'elder').verdict, 'pass');
});

// 2026-12-24에 받은 실제 기록에서 고른 문장들
const R = (route, extra = {}) => ({ contentid: 'x', route, ...extra });
test('실제 기록 문장: 통과', () => {
  for (const t of ['출입구로 이어지는 길이 넓고 평탄함', '출입구가 여러곳 있으며 무단차진입 가능한 입구 있음', '출입구까지턱이 없어 휠체어 접근 가능함',
    '주출입구까지 경사로가 있어 휠체어 접근 가능', '휠체어 접근 가능', '산책로는 평탄하여 휠체어나 유모차도 편하게 이동할 수 있는 곳임']) {
    assert.equal(judge(R(t), 'wheelchair').verdict, 'pass', t);
  }
});
test('실제 기록 문장: 일부 막힘', () => {
  for (const t of ['일부구간 경사로가 설치되어 있음', '삼림욕을 즐길 수 있는 오솔길은 턱은 없지만 흙으로 되어 있는 비포장길 있음',
    '출입구까지 경사로가 설치되어 있음(보행로 대부분 흙길)', '출입구까지 턱이 없어 휠체어 접근 가능함(산책로 내 포토존 제외한 길 휠체어 이동 용이)']) {
    assert.equal(judge(R(t), 'wheelchair').verdict, 'partial', t);
  }
});
test('데크로드는 막힘 근거가 아니다', () => {
  assert.equal(judge(R('출입구까지 단차가 없어 휠체어 접근 가능함(데크로드)'), 'wheelchair').verdict, 'pass');
});
test('어르신: 경로 기록 없이 휠체어 대여만 있으면 모름 (성산일출봉)', () => {
  assert.equal(judge({ contentid: '126435', route: '', wheelchair: '대여가능(1대/관리사무소)', restroom: '장애인 화장실 있음' }, 'elder').verdict, 'unknown');
});

import { babyChecks } from '../src/lib/judge.js';
test('아기와 함께: 수유실·기저귀 교환대·유아 의자·유모차 대여를 체크리스트로 읽는다', () => {
  const c = babyChecks({ contentid: '1', lactationroom: '수유실 있음(1층)', infantsfamilyetc: '화장실 내 기저귀 교환대 있음', babysparechair: '유아용 보조의자 있음', stroller: '대여가능(5대)' });
  const ok = Object.fromEntries(c.map((x) => [x.key, x.ok]));
  assert.deepEqual(ok, { strollerRent: true, lactation: true, diaper: true, babyChair: true, elevator: false });
  assert.deepEqual(babyChecks(null), []);
});

test('괄호 속 "불가"를 유모차 대여 불가로 읽지 않는다', () => {
  const s = readSignals({ contentid: '1', stroller: '유모차 무료대여 가능함 (단, 공원 내 동물원 출입 불가) (4대)', lactationroom: '수유실 있음(전자레인지 없음)' });
  assert.equal(s.strollerRent, true);
  assert.equal(s.strollerNo, false);
  assert.equal(s.lactation, true);
  const no = readSignals({ contentid: '1', stroller: '대여 불가', lactationroom: '없음(1층)' });
  assert.equal(no.strollerNo, true);
  assert.equal(no.lactation, false);
});
