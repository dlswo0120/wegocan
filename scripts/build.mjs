// data/derived/site.json으로 정적 사이트(dist/)를 만듭니다.
// 모든 페이지는 첫 HTML에 내용이 들어 있습니다. 자바스크립트는 게임과 고르기에만 씁니다.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { renderSite } from '../src/render.js';
import { ogPng } from '../src/og.js';
import { VERDICT_TEXT } from '../src/lib/html.js';
import { babyRegions } from '../src/lib/baby.js';

const ORIGIN = process.env.SITE_ORIGIN || 'https://wegocan.vercel.app';
const site = JSON.parse(readFileSync('data/derived/site.json', 'utf8'));
const rules = JSON.parse(readFileSync('src/rules.json', 'utf8'));
const OUT = 'dist';

// dist/.vercel(Vercel 프로젝트 연결 정보)은 남겨 둡니다. 지우면 배포할 때마다 프로젝트를 다시 골라야 합니다.
const VERCEL_LINK = join(OUT, '.vercel');
const keepLink = existsSync(VERCEL_LINK) ? join(OUT, '..', '.vercel-link-tmp') : null;
if (keepLink) { rmSync(keepLink, { recursive: true, force: true }); cpSync(VERCEL_LINK, keepLink, { recursive: true }); }
rmSync(OUT, { recursive: true, force: true });
if (keepLink) { mkdirSync(OUT, { recursive: true }); cpSync(keepLink, VERCEL_LINK, { recursive: true }); rmSync(keepLink, { recursive: true, force: true }); }
mkdirSync(OUT, { recursive: true });
if (existsSync('static')) cpSync('static', OUT, { recursive: true });

const files = renderSite(site, { origin: ORIGIN, rules, builtAt: new Date().toISOString() });
for (const [path, content] of Object.entries(files)) {
  const file = join(OUT, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}
// 수유 시간 코스: 브라우저와 달력 함수가 빌드 때와 같은 계산 파일을 씁니다.
const regions = babyRegions(site);
cpSync('src/lib/plan.mjs', join(OUT, 'plan.js'));
cpSync('src/lib/notices.mjs', join(OUT, 'notices.js'));
writeFileSync(join(OUT, 'planview.js'), readFileSync('src/lib/planview.mjs', 'utf8').replace("'./plan.mjs'", "'/plan.js'").replace("'./notices.mjs'", "'/notices.js'"));
writeFileSync(join(OUT, 'feeding.js'), readFileSync('src/lib/feeding.mjs', 'utf8').replace("'./plan.mjs'", "'/plan.js'"));
mkdirSync(join(OUT, 'api'), { recursive: true });
cpSync('src/api/alarm.mjs', join(OUT, 'api/alarm.mjs'));
cpSync('src/lib/plan.mjs', join(OUT, 'api/_plan.mjs'));
writeFileSync(join(OUT, 'api/_places.mjs'), `export const REGION_PLACES = ${JSON.stringify(Object.fromEntries(regions.map((r) => [r.id, { name: r.name, places: r.places }])))};\n`);
// 공유 그림
const foot = `우리 같이 갈 수 있나요? · 출처 GenRank.com, 한국관광공사 · ${site.week} 측정`;
const og = (path, spec) => {
  const file = join(OUT, 'og', path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, ogPng({ foot, ...spec }));
};
const date = site.questions.find((q) => /가족이 가기 좋은 명소/.test(q.text)) || site.questions[0];
og('index.png', { kicker: '수유 시간에 맞춘 아기 나들이 코스', title: '다음 수유 때, 우리는 어디에 있을까요?' });
og('roll.png', { kicker: 'AI가 추천한 가족 나들이 장소', title: '아기랑 같이 갈 수 있나요?', counts: date?.summary.baby });
og('facts.png', { kicker: '데이터에서 찾은 사실', title: `AI 답 ${site.stats.historyAnswers}개, "휠체어"를 말한 답은 ${site.stats.wordTotals?.['휠체어'] || 0}개` });
og('about.png', { kicker: '판정 규칙', title: '정보가 없으면 막힘이 아니라 모름입니다' });
og('baby/index.png', { kicker: '수유 시간에 맞춘 아기 나들이', title: '다음 수유 때, 우리는 어디에 있을까요?' });
for (const r of regions) og(`baby/${r.id}.png`, { kicker: `수유실 있는 AI 추천 장소 ${r.rooms.length}곳`, title: `${r.name} 아기 나들이, 수유 시간에 맞춘 하루 코스` });
for (const q of site.questions) og(`q/${q.slug}.png`, { kicker: 'AI 추천 × 아기와 함께', title: q.text, counts: q.summary.baby });
for (const p of Object.values(site.places)) {
  const v = p.verdicts;
  og(`p/${p.key}.png`, { kicker: `아기 ${VERDICT_TEXT[v.baby.verdict].label} · 휠체어 ${VERDICT_TEXT[v.wheelchair.verdict].label} · 어르신 ${VERDICT_TEXT[v.elder.verdict].label}`, title: p.name });
}
console.log(`페이지와 파일 ${Object.keys(files).length}개를 dist/에 만들었습니다 (${ORIGIN})`);
