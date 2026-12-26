// 받아 둔 원자료(data/raw)로 사이트가 쓰는 자료(data/derived/site.json)를 만듭니다.
// 네트워크를 쓰지 않습니다. 같은 원자료로는 언제나 같은 결과가 나옵니다.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadResults, isDomesticQuestion } from '../src/lib/places.js';
import { buildIndex, matchOne } from '../src/lib/match.js';
import { judge, PARTIES } from '../src/lib/judge.js';
import { buildSite } from '../src/lib/derive.js';

const RAW = 'data/raw';
const readJson = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback);

const questions = readJson(join(RAW, 'genrank/questions.json'), []);
const models = readJson(join(RAW, 'genrank/models.json'), []);
const results = loadResults(join(RAW, 'genrank'));
const list = readJson(join(RAW, 'access/list.json'), []);
const detailDir = join(RAW, 'access/detail');
const details = {};
if (existsSync(detailDir)) {
  for (const f of readdirSync(detailDir)) details[f.replace('.json', '')] = readJson(join(detailDir, f), {});
}
const checks = readJson('data/human/checks.json', []);
const aliases = Object.fromEntries(Object.entries(readJson('data/human/aliases.json', {})).filter(([k]) => !k.startsWith('_')));

const reviewed = readJson('data/reviewed/places.json', {});
const site = buildSite({ questions, models, results, list, details, checks, aliases, reviewed, deps: { buildIndex, matchOne, judge, PARTIES, isDomesticQuestion } });
mkdirSync('data/derived', { recursive: true });
writeFileSync('data/derived/site.json', JSON.stringify(site));
writeFileSync('data/derived/need-detail.json', JSON.stringify(site.needDetail));
// 다른 컴퓨터에서 같은 결과를 다시 만들 수 있게, 쓴 원자료를 파일 하나로 묶어 둡니다(저장소에는 올리지 않음).
writeFileSync('data/derived/raw-bundle.json', JSON.stringify({ questions, results, details }));
// 이름이 새로 맞춰진 장소는 사람이 한 번 보고 data/reviewed/matches.json에 넣습니다.
const known = new Set(readJson('data/reviewed/matches.json', []));
const fresh = Object.values(site.places).filter((p) => p.match.contentid && !known.has(`${p.name} => ${p.match.title}`));
if (fresh.length) console.log(`확인할 새 이름 ${fresh.length}개: ${fresh.map((p) => `${p.name} => ${p.match.title} (${(p.addr || '').split(' ').slice(0, 2).join(' ')})`).join(', ')}`);
console.log(`질문 ${site.questions.length}개, 장소 ${Object.keys(site.places).length}곳, 무장애 기록 있는 곳 ${site.stats.withDetail}곳, 상세가 더 필요한 곳 ${site.needDetail.length}곳`);
