// GenRank.com 질문 결과에서 이 서비스가 쓰는 것만 골라 작게 저장합니다.
// 답변 원문 전체는 저장하지 않습니다. 접근성 단어 주변의 짧은 구절만 남깁니다.

// 이동이 불편한 사람을 위한 정보라고 볼 수 있는 말. "접근성"(교통 접근성), "편의시설", "경사가"(골프 코스)처럼
// 다른 뜻으로 더 자주 쓰이는 말은 사실을 셀 때 쓰지 않습니다.
export const MOBILITY_WORDS = ['휠체어', '유모차', '유아차', '경사로', '무장애', '배리어프리', '배리어 프리', '장애인', '교통약자', '노약자', '거동', '엘리베이터', '수유실'];
// "거동"은 "하거동" 같은 동네 이름에도 들어가서, 짧은 구절에 "거동이"로 나올 때만 셉니다.
export function mobilityWords(acc, snip = []) {
  return Object.keys(acc || {}).filter((w) => MOBILITY_WORDS.includes(w) && (w !== '거동' || snip.some((t) => /거동이/.test(t))));
}
export const mentionsMobility = (acc, snip) => mobilityWords(acc, snip).length > 0;

export const ACCESS_WORDS = [
  '휠체어', '유모차', '유아차', '계단', '경사로', '경사가', '엘리베이터', '무장애',
  '배리어프리', '배리어 프리', '접근성', '장애인', '거동', '노약자', '어르신',
  '오르막', '언덕', '단차', '보행', '편의시설', '수유실', '교통약자',
];

const SNIP_HALF = 60;
const SNIP_MAX = 4;

export function findAccessWords(text) {
  const t = text || '';
  const counts = {};
  const snippets = [];
  for (const word of ACCESS_WORDS) {
    const i = t.indexOf(word);
    if (i < 0) continue;
    counts[word] = t.split(word).length - 1;
    if (snippets.length < SNIP_MAX) {
      snippets.push(t.slice(Math.max(0, i - SNIP_HALF), i + SNIP_HALF).replace(/\s+/g, ' ').trim());
    }
  }
  return { counts, snippets };
}

export function extractResult(d) {
  return {
    q: d.question?.text ?? null,
    slug: d.question?.slug ?? null,
    cats: d.question?.categories ?? [],
    week: d.week_start ?? null,
    res: (d.responses || []).map((x) => {
      const { counts, snippets } = findAccessWords(x.response_text);
      return {
        m: x.model_id,
        st: x.status,
        len: (x.response_text || '').length,
        ents: (x.entities || []).map((e) => [e.name, e.rank, e.slug, e.id]),
        acc: counts,
        snip: snippets,
        cit: (x.citations || []).length,
      };
    }),
  };
}
