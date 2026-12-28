// 화면 동작 파일(/baby.js)이 느리거나, 실패하거나, 인터넷이 끊기면 첫 화면에 알립니다.
// 파일을 못 받은 때에도 돌아야 하므로 빌드할 때 이 함수를 HTML 안에 그대로 넣습니다.
// 코스는 HTML에 들어 있어 어느 경우에도 볼 수 있습니다.
export function loadGuard(text, slowMs) {
  const box = document.getElementById('load-notice');
  const line = document.getElementById('load-text');
  const show = (message) => { line.textContent = message; box.hidden = false; };
  const hide = () => { box.hidden = true; };

  // 느린 응답
  const slow = setTimeout(() => show(text.slow), slowMs);
  // 오류: <script onerror="loadFail()">가 부릅니다
  window.loadFail = () => { clearTimeout(slow); show(text.fail); };
  // 다 받음: /baby.js가 끝에서 부릅니다
  window.loadDone = () => { clearTimeout(slow); if (!trying) hide(); };
  document.getElementById('load-retry').onclick = () => { if (trying) location.replace(location.pathname); else location.reload(); };
  // 연결 끊김
  window.addEventListener('offline', () => show(text.offline));
  window.addEventListener('online', hide);

  // /help/에서 "화면에서 보기"를 누르면 같은 안내를 띄워 봅니다
  const trying = { slow: text.slow, fail: text.fail, offline: text.offline }[new URLSearchParams(location.search).get('try')];
  if (trying) show(`[시험 보기] ${trying}`);
}
