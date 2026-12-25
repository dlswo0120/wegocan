// 작은 HTML 도우미. 모든 데이터는 esc()를 거쳐 들어갑니다.
export const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const VERDICT_TEXT = {
  pass: { mark: '○', label: '통과' },
  partial: { mark: '△', label: '일부 막힘' },
  block: { mark: '×', label: '막힘' },
  unknown: { mark: '?', label: '모름' },
};

export const PARTY_TEXT = {
  baby: '아기와 함께',
  wheelchair: '휠체어',
  elder: '어르신',
};

// 측정 주 표기: 2026-12-20 → "2026년 12월 20일 측정"
export function weekLabel(week) {
  if (!week) return '';
  const [y, m, d] = week.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일 측정`;
}

export function page({ title, description, path, ogImage, body, site, extraHead = '' }) {
  const url = `${site.origin}${path}`;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(site.origin + ogImage)}">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/style.css">
${extraHead}
</head>
<body>
${body}
</body>
</html>`;
}
