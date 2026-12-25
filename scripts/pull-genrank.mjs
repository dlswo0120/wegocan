// GenRank.com API에서 국내 나들이 질문과 질문별 AI 답을 받아 data/raw/genrank에 저장합니다.
// 이미 받은 주는 다시 받지 않으므로, 중간에 멈춰도 다시 실행하면 이어서 받습니다.
// 키는 .env의 GENRANK_API_KEY에서만 읽습니다.
//   npm run pull:genrank              최근 9주
//   WEEKS=1 npm run pull:genrank      최신 주만
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnv, need, sleep } from './env.mjs';
import { extractResult } from '../src/lib/extract.js';
import { pickQuestions } from '../src/lib/places.js';

loadEnv();
const KEY = need('GENRANK_API_KEY');
const BASE = 'https://www.genrank.com/api/v2';
const OUT = 'data/raw/genrank';
const WEEKS = Number(process.env.WEEKS || 9);
const GAP_MS = 2100; // 분당 30건보다 조금 느리게
let used = 0;

async function get(path) {
  for (let tries = 0; tries < 6; tries++) {
    const r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${KEY}` } });
    used++;
    if (r.status === 429) {
      const body = await r.text();
      if (/day|하루|daily/i.test(body) && !/minute/i.test(body)) throw new Error('오늘 한도를 다 썼습니다. 내일 다시 실행하면 이어서 받습니다.');
      await sleep((Number(r.headers.get('retry-after')) || 10) * 1000 + 500);
      continue;
    }
    if (r.status === 401 || r.status === 403) throw new Error(`키가 거절됐습니다(${r.status}). .env의 GENRANK_API_KEY를 확인해 주세요.`);
    if (r.status === 404) { await sleep(GAP_MS); return null; } // 그 주에는 없던 질문
    if (!r.ok) throw new Error(`${r.status} ${path}`);
    await sleep(GAP_MS);
    return r.json();
  }
  throw new Error(`429가 계속됨: ${path}`);
}

const kstDay = new Date(Date.now() + 9 * 3600e3).getUTCDay();
if (kstDay === 0) console.warn('오늘은 일요일(측정일)이라 하루 100건 한도입니다. 월요일에 받기를 권합니다.');

mkdirSync(join(OUT, 'results'), { recursive: true });

const lists = [];
for (const key of ['places', 'places-dining', 'places-cafes']) {
  const q = await get(`/categories/${key}/questions?language=ko&limit=200`);
  lists.push(...q.questions);
}
const questions = pickQuestions(lists);
writeFileSync(join(OUT, 'questions.json'), JSON.stringify(questions, null, 1));

const runs = await get('/runs?language=ko&weeks=26');
const weeks = [...new Set(runs.runs
  .filter((r) => r.status === 'completed' && r.scope !== 'regional' && r.questions_total > 1000)
  .map((r) => r.week_start))]
  .sort().reverse().slice(0, WEEKS);
writeFileSync(join(OUT, 'weeks.json'), JSON.stringify(weeks));

const todo = [];
for (const week of weeks) for (const { slug } of questions) {
  if (!existsSync(join(OUT, 'results', slug, `${week}.json`))) todo.push([slug, week]);
}
console.log(`질문 ${questions.length}개 × ${weeks.length}주, 받을 것 ${todo.length}건`);

let fetched = 0;
let missing = 0;
try {
  for (const [slug, week] of todo) {
    const d = await get(`/questions/${slug}/results?language=ko&week=${week}`);
    mkdirSync(join(OUT, 'results', slug), { recursive: true });
    if (!d) {
      // 그 주에 측정하지 않은 질문: 표시만 남겨 다음 실행에서 다시 묻지 않음
      writeFileSync(join(OUT, 'results', slug, `${week}.json`), JSON.stringify({ missing: true, slug, week }));
      missing++;
      continue;
    }
    writeFileSync(join(OUT, 'results', slug, `${week}.json`), JSON.stringify(extractResult(d)));
    fetched++;
    if (fetched % 20 === 0) console.log(`  ${fetched}/${todo.length}`);
  }
} catch (e) {
  console.warn(e.message);
}
console.log(`새로 받은 결과 ${fetched}건, 그 주에 없던 질문 ${missing}건, 남은 것 ${todo.length - fetched - missing}건 (이번 실행에서 쓴 요청 ${used}건)`);
