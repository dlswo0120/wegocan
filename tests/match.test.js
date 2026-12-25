import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, buildIndex, matchOne } from '../src/lib/match.js';

const row = (id, type, title, regn = '11', sig = '200') => [id, type, title, '', '', '', '', '', regn, sig, 0];
const list = [
  row('128611', '12', '서울숲'),
  row('3442142', '12', '서울숲 곤충식물원'),
  row('900', '12', '롯데월드 어드벤처'),
  row('a1', '39', '스타벅스', '11', '100'),
  row('a2', '39', '스타벅스', '26', '230'),
  row('a3', '39', '스타벅스', '41', '110'),
  row('t1', '12', '영도 흰여울해안터널', '26', '200'),
];
const idx = buildIndex(list);

test('이름 정리: 괄호와 띄어쓰기를 지운다', () => {
  assert.equal(normalize('별마당 도서관 (Starfield Library)'), '별마당도서관');
  assert.equal(normalize('N서울타워'), 'n서울타워');
});

test('같은 이름은 그대로 맞춘다', () => {
  assert.deepEqual(matchOne('서울숲', idx, list), { contentid: '128611', title: '서울숲', how: 'exact' });
});

test('앞부분이 같고 길이가 비슷하면 비슷한 이름으로 맞춘다', () => {
  const m = matchOne('롯데월드', idx, list);
  assert.equal(m.how, 'similar');
  assert.equal(m.contentid, '900');
});

test('여러 지역에 같은 이름이 있으면 맞추지 않는다', () => {
  assert.equal(matchOne('스타벅스', idx, list).how, 'ambiguous');
});

test('이름 일부만 겹치는 다른 장소는 맞추지 않는다', () => {
  // 흰여울문화마을 ≠ 흰여울해안터널
  assert.equal(matchOne('흰여울문화마을', idx, list).contentid, null);
});

import { pickQuestions, isDomesticQuestion } from '../src/lib/places.js';

test('질문 고르기: 해외·브랜드·동네 질문은 빼고 국내 유네스코·외국인 친구 식당은 남긴다', () => {
  const q = (slug, text) => ({ slug, text, status: 'active' });
  const picked = pickQuestions([
    q('a', '데이트하기 좋은 명소 추천해 줘'),
    q('b', '세계 최고의 해변은 어디인가?'),
    q('c', '국내 유네스코 세계유산 중에 가볼 만한 곳 추천해 줘'),
    q('d', '카페 프랜차이즈 순위 알려줘'),
    q('e', '사회초년생이 자취하기 좋은 동네 추천해 줘'),
    q('f', '외국인 친구 데려가기 좋은 한식당 추천해 줘'),
    q('g', '신혼여행 가기 좋은 나라 추천해 줘'),
    q('a', '데이트하기 좋은 명소 추천해 줘'),
    { slug: 'h', text: '가족 나들이', status: 'retired' },
  ]).map((x) => x.slug);
  assert.deepEqual(picked, ['a', 'c', 'f']);
  assert.equal(isDomesticQuestion({ q: '부모님 모시고 효도여행 가기 좋은 나라 어디야?', cats: [] }), false);
});

test('지역 괄호가 붙은 다른 장소는 쓰지 않고, 지역 이름을 뗀 등록명으로 찾는다', () => {
  const L = [
    row('126166', '12', '경주 불국사 [유네스코 세계유산]', '47', '130'),
    row('1603100', '12', '불국사(서울)', '11', '680'),
    row('126508', '12', '경복궁', '11', '110'),
    row('589111', '39', '경복궁(송도점)', '28', '185'),
    row('4183492', '39', '경복궁 구월점', '28', '200'),
    row('4175128', '32', '전주한옥마을펜션 다움', '52', '111'),
    row('127586', '12', '설악산 국립공원(외설악)', '51', '210'),
    row('125798', '12', '설악산 권금성', '51', '210'),
    row('126535', '12', '남산서울타워', '11', '170'),
  ];
  const I = buildIndex(L);
  assert.equal(matchOne('불국사', I, L).contentid, '126166');
  assert.equal(matchOne('경복궁', I, L).contentid, '126508');
  assert.equal(matchOne('전주 한옥마을', I, L).contentid, null);
  assert.equal(matchOne('설악산', I, L).contentid, '127586');
  assert.equal(matchOne('N서울타워', I, L, { N서울타워: '남산서울타워' }).how, 'alias');
});
