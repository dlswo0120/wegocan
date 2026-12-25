// 공유 그림(og:image, 1200×630). SVG를 만들어 resvg로 PNG로 바꿉니다.
import { Resvg } from '@resvg/resvg-js';
import { esc, VERDICT_TEXT } from './lib/html.js';

const FONT_DIR = 'node_modules/pretendard/dist/public/static/alternative';
const FONTS = ['Pretendard-Bold.ttf', 'Pretendard-Regular.ttf'].map((f) => `${FONT_DIR}/${f}`);
const COLOR = { pass: '#2e7d4f', partial: '#8a5d00', block: '#b0402b', unknown: '#5b5f69' };

// 긴 제목을 줄 단위로 자릅니다(글자 수 기준, 한글 폭 가정).
function wrap(text, max, lines) {
  const out = [];
  let cur = '';
  for (const word of String(text).split(/\s+/)) {
    if ((cur + ' ' + word).trim().length > max && cur) { out.push(cur); cur = word; } else cur = (cur + ' ' + word).trim();
  }
  if (cur) out.push(cur);
  // 마지막 줄에 한두 글자만 남으면 윗줄의 마지막 낱말을 내려 균형을 맞춥니다.
  if (out.length > 1 && out.at(-1).length < 4) {
    const prev = out[out.length - 2].split(' ');
    if (prev.length > 1) { out[out.length - 1] = `${prev.pop()} ${out.at(-1)}`; out[out.length - 2] = prev.join(' '); }
  }
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].replace(/.?$/, '…'); }
  return out;
}

export function ogSvg({ kicker, title, counts, foot }) {
  const titleLines = wrap(title, 16, 3);
  const countsSvg = counts
    ? ['pass', 'partial', 'block', 'unknown'].map((v, i) => `
      <g transform="translate(${80 + i * 170}, 470)">
        <text font-size="54" font-weight="700" fill="${COLOR[v]}">${VERDICT_TEXT[v].mark} ${counts[v]}</text>
        <text y="44" font-size="26" fill="#3a3f3c">${VERDICT_TEXT[v].label}</text>
      </g>`).join('')
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="Pretendard">
  <rect width="1200" height="630" fill="#f5f1e8"/>
  <path d="M1040 0 C 980 160, 1120 300, 1040 460 S 1000 630, 1060 630" fill="none" stroke="#3a3f3c" stroke-width="56"/>
  <path d="M1040 0 C 980 160, 1120 300, 1040 460 S 1000 630, 1060 630" fill="none" stroke="#f5f1e8" stroke-width="4" stroke-dasharray="22 26"/>
  <text x="80" y="110" font-size="30" fill="#3a3f3c">${esc(kicker)}</text>
  ${titleLines.map((l, i) => `<text x="80" y="${200 + i * 78}" font-size="64" font-weight="700" fill="#1f2421">${esc(l)}</text>`).join('')}
  ${countsSvg}
  <text x="80" y="600" font-size="24" fill="#3a3f3c">${esc(foot)}</text>
</svg>`;
}

export function ogPng(spec) {
  const r = new Resvg(ogSvg(spec), { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Pretendard' } });
  return r.render().asPng();
}
