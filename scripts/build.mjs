// data/derived/site.json으로 정적 사이트(dist/)를 만듭니다.
// 모든 페이지는 첫 HTML에 내용이 들어 있습니다. 자바스크립트는 게임과 고르기에만 씁니다.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { renderSite } from '../src/render.js';
import { ogPng } from '../src/og.js';
import { VERDICT_TEXT } from '../src/lib/html.js';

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
// 공유 그림
const foot = `우리 같이 갈 수 있나요? · 출처 GenRank.com, 한국관광공사 · ${site.week} 측정`;
const og = (path, spec) => {
  const file = join(OUT, 'og', path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, ogPng({ foot, ...spec }));
};
const date = site.questions.find((q) => /가족이 가기 좋은 명소/.test(q.text)) || site.questions[0];
og('index.png', { kicker: 'AI가 추천한 가족 나들이 장소', title: '아기랑 같이 갈 수 있나요?', counts: date?.summary.baby });
og('facts.png', { kicker: '데이터에서 찾은 사실', title: `AI 답 ${site.stats.historyAnswers}개, "휠체어"를 말한 답은 ${site.stats.wordTotals?.['휠체어'] || 0}개` });
og('about.png', { kicker: '판정 규칙', title: '정보가 없으면 막힘이 아니라 모름입니다' });
for (const q of site.questions) og(`q/${q.slug}.png`, { kicker: 'AI 추천 × 아기와 함께', title: q.text, counts: q.summary.baby });
for (const p of Object.values(site.places)) {
  const v = p.verdicts;
  og(`p/${p.key}.png`, { kicker: `아기 ${VERDICT_TEXT[v.baby.verdict].label} · 휠체어 ${VERDICT_TEXT[v.wheelchair.verdict].label} · 어르신 ${VERDICT_TEXT[v.elder.verdict].label}`, title: p.name });
}
console.log(`페이지와 파일 ${Object.keys(files).length}개를 dist/에 만들었습니다 (${ORIGIN})`);
