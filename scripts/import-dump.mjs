// 브라우저에서 받은 GenRank 묶음 파일(wegocan_genrank_*.json)을 data/raw/genrank 형식으로 풀어 둡니다.
// 개발 중 한 번 쓴 도구입니다. 평소에는 npm run pull이 같은 형식으로 저장합니다.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'data/raw/genrank';
let added = 0;
for (const file of process.argv.slice(2)) {
  const dump = JSON.parse(readFileSync(file, 'utf8'));
  const qFile = join(OUT, 'questions.json');
  const known = existsSync(qFile) ? JSON.parse(readFileSync(qFile, 'utf8')) : [];
  const bySlug = new Map(known.map((q) => [q.slug, q]));
  for (const q of dump.questions || []) if (q.status === 'active') bySlug.set(q.slug, q);
  mkdirSync(join(OUT, 'results'), { recursive: true });
  writeFileSync(qFile, JSON.stringify([...bySlug.values()], null, 1));
  for (const r of Object.values(dump.results || {})) {
    if (!r.slug || !r.week) continue;
    const dir = join(OUT, 'results', r.slug);
    mkdirSync(dir, { recursive: true });
    const f = join(dir, `${r.week}.json`);
    if (!existsSync(f)) added++;
    writeFileSync(f, JSON.stringify(r));
  }
}
console.log('결과 파일', added, '개 추가');
