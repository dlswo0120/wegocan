// 만들어진 사이트(dist) 전체를 훑는 검사. npm run build 뒤에 돌립니다. dist가 없으면 건너뜁니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'dist';
const skip = !existsSync(join(OUT, 'index.html')) || !existsSync('data/derived/site.json');
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return f === '.vercel' ? [] : statSync(p).isDirectory() ? walk(p) : [p]; });
const files = skip ? [] : walk(OUT);
const html = Object.fromEntries(files.filter((f) => f.endsWith('.html')).map((f) => ['/' + f.slice(OUT.length + 1).replace(/\\/g, '/').replace(/index\.html$/, ''), readFileSync(f, 'utf8')]));
const site = skip ? null : JSON.parse(readFileSync('data/derived/site.json', 'utf8'));
const un = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const each = (fn) => { const bad = []; for (const [p, h] of Object.entries(html)) { const r = fn(h, p); if (r) bad.push(`${p}: ${r}`); } assert.deepEqual(bad.slice(0, 10), [], `${bad.length}곳`); };

test('P01 모든 내부 링크와 파일 주소가 열린다', { skip }, () => each((h) => {
  for (const m of h.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    const u = decodeURIComponent(un(m[1]).split(/[?#]/)[0]);
    const f = join(OUT, u.endsWith('/') ? `${u}index.html` : u);
    if (!existsSync(f)) return m[1];
  }
  return null;
}));
test('P02 제목·설명·대표 주소·공유 그림이 있고 그림 파일이 실제로 있다', { skip }, () => each((h) => {
  if (!/<title>[^<]{5,}<\/title>/.test(h)) return '제목 없음';
  if (!/name="description" content="[^"]{20,}"/.test(h)) return '설명 없음';
  const c = h.match(/rel="canonical" href="https:\/\/[^/]+(\/[^"]*)"/); if (!c) return 'canonical 없음';
  const g = h.match(/og:image" content="https:\/\/[^/]+(\/[^"]*)"/); if (!g || !existsSync(join(OUT, decodeURIComponent(un(g[1]))))) return `공유 그림 ${g?.[1]}`;
  return null;
}));
test('P03 제목이 페이지마다 다르다', { skip }, () => {
  const seen = new Map(); const dup = [];
  for (const [p, h] of Object.entries(html)) { const t = h.match(/<title>([^<]*)/)[1]; if (seen.has(t)) dup.push(`${t}: ${p}, ${seen.get(t)}`); seen.set(t, p); }
  assert.deepEqual(dup, []);
});
test('P04 데이터 페이지마다 GenRank.com 링크와 측정 주가 있다', { skip }, () => each((h, p) => (p === '/404.html' || (/genrank\.com/.test(h) && /2\d{3}년 \d+월 \d+일 측정/.test(h)) ? null : '없음')));
test('P05 빈 값·깨진 문장·빈말·키가 새지 않는다', { skip }, () => each((h) => {
  const t = h.replace(/<script>[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
  return (t.match(/undefined|NaN|\[object|\bnull\b|\{\{|&lt;br|_무장애|AI 기반|한눈에|인사이트|스마트한|혁신적/) || h.match(/grk_[0-9a-f]{10}|serviceKey/))?.[0];
}));
test('P06 장소 페이지의 판정이 자료와 같다', { skip }, () => {
  const L = { pass: '○ 통과', partial: '△ 일부 막힘', block: '× 막힘', unknown: '? 모름' };
  for (const p of Object.values(site.places)) {
    const got = [...html[`/p/${p.key}/`].matchAll(/verdict-row-value[^>]*>([^<]*)/g)].map((m) => m[1]);
    assert.deepEqual(got, ['baby', 'wheelchair', 'elder'].map((y) => L[p.verdicts[y].verdict]), p.name);
  }
});
test('P07 "기록이 없습니다"는 기록이 정말 없는 장소에만 쓴다', { skip }, () => {
  for (const p of Object.values(site.places)) {
    const says = /이 장소의 기록이 없습니다/.test(html[`/p/${p.key}/`]);
    const none = !p.detail || !Object.entries(p.detail).some(([k, v]) => k !== 'contentid' && v);
    if (says) assert.ok(none, p.name);
  }
});
test('P08 통과에는 근거가 있다: 휠체어 통과는 모두 출입 경로 기록이 있다', { skip }, () => {
  for (const p of Object.values(site.places)) {
    if (p.verdicts.wheelchair.verdict === 'pass') assert.match(p.verdicts.wheelchair.reasons[0].text, /^출입 경로:/, p.name);
    if (p.verdicts.wheelchair.verdict !== 'unknown') assert.ok(p.verdicts.baby.verdict !== 'unknown' && p.verdicts.elder.verdict !== 'unknown', p.name);
    if (/없음|불가|어려/.test(p.detail?.route || '') && p.verdicts.wheelchair.verdict === 'pass') assert.match(p.detail.route, /(턱|단차|계단)[이가은는]?\s*없/, `${p.name}: ${p.detail.route}`);
  }
});
test('P09 질문별 비교표와 자료 파일이 같은 장소를 담는다', { skip }, () => {
  for (const q of site.questions) {
    const j = JSON.parse(readFileSync(join(OUT, 'data/q', `${q.slug}.json`), 'utf8'));
    const keys = [...new Set(q.answers.flatMap((a) => a.places))];
    assert.deepEqual(Object.keys(j.places).sort(), [...keys].sort());
    assert.equal((html[`/q/${q.slug}/`].match(/table-place-link/g) || []).length, keys.length, q.text);
    assert.ok(q.answers.length >= 1, q.text);
  }
});
test('P10 사실 페이지의 큰 숫자가 자료와 같다', { skip }, () => {
  const n = (x) => Number(x).toLocaleString('ko-KR'); const s = site.stats; const f = html['/facts/'];
  for (const t of [`${s.baby.answers}개 중 ${s.baby.answersSayingLactation}개`, `${n(s.places)}곳 중 ${n(s.places - s.withDetail)}곳`, `${n(s.historyAnswers)}개 중 ${n(s.wordTotals['휠체어'] || 0)}개`, `${n(s.withDetail)}곳 중 ${n(s.verdicts.wheelchair.pass)}곳`]) assert.ok(f.includes(t), t);
});
test('P11 사이트맵이 실제 페이지와 같다', { skip }, () => {
  const urls = [...readFileSync(join(OUT, 'sitemap.xml'), 'utf8').matchAll(/<loc>https:\/\/[^/]+([^<]*)/g)].map((m) => un(m[1])).sort();
  assert.deepEqual(urls.map((u) => decodeURIComponent(u)), Object.keys(html).filter((p) => p !== '/404.html').sort());
});
test('P12 달력 파일이 다음 측정일(일요일)부터 시작한다', { skip }, () => {
  const t = readFileSync(join(OUT, 'genrank-weekly.ics'), 'utf8');
  const d = t.match(/DTSTART;VALUE=DATE:(\d{4})(\d\d)(\d\d)/);
  assert.equal(new Date(Date.UTC(+d[1], d[2] - 1, +d[3])).getUTCDay(), 0);
  assert.ok(t.split('\r\n').every((l) => Buffer.byteLength(l) <= 75), '한 줄 75바이트 제한');
});
test('P14 마우스가 없는 화면에서는 누른 뒤 색이 남지 않는다', { skip }, () => {
  const css = readFileSync(join(OUT, 'style.css'), 'utf8').replace(/@media \(hover: hover\) \{\s*[^{}]*\{[^{}]*\}\s*\}/g, '');
  assert.doesNotMatch(css, /:hover/);
});
test('P13 첫 화면 질문의 추천에 해외 장소가 없다', { skip }, () => {
  assert.doesNotMatch(html['/q/attractions-families-ko/'], /도쿄|오사카|다낭|코타키나발루/);
});
