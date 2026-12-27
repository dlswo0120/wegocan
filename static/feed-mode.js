// 수유 모드: 폰을 엎으면 시작, 들면 끝. 단추로도 똑같이 할 수 있습니다.
// 화면이 꺼지거나 새로고침해도 이어지도록, 시계를 돌리지 않고 시작한 시각을 휴대폰에 적어 둡니다.
import { flipDetector, applyFeeding, tookText } from '/feeding.js';
import { hm } from '/plan.js';

const KEY = 'wegocan.feeding';
const MAX = 3 * 3600e3; // 3시간이 넘은 기록은 끄는 것을 잊은 것으로 봅니다
const minuteOf = (ms) => { const d = new Date(ms + 9 * 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

export function initFeedMode({ places, getPlan, isDay, apply, restore }) {
  const $ = (s) => document.querySelector(s);
  const dlg = $('#feed-mode');
  const bar = () => $('#feed-open'); // 코스를 다시 그리면 단추도 새로 생깁니다
  const title = $('#feed-title');
  const text = $('#feed-text');
  const time = $('#feed-time');
  const main = $('#feed-main');
  const sub = $('#feed-sub');
  const sensor = $('#feed-sensor');
  let state = 'ready';
  let start = null;
  let tick = 0;
  let lock = null;
  let audio = null;
  let before = null;
  let detect = flipDetector();
  let listening = false;
  let seen = false;

  const read = () => { try { const v = Number(localStorage.getItem(KEY)); return v > 0 && Date.now() - v < MAX && v <= Date.now() ? v : null; } catch { return null; } };
  const write = (v) => { try { if (v) localStorage.setItem(KEY, String(v)); else localStorage.removeItem(KEY); } catch { /* 저장이 막힌 브라우저 */ } };

  function beep(notes) {
    if (!audio) return;
    notes.forEach((f, i) => {
      const o = audio.createOscillator(); const g = audio.createGain(); const t = audio.currentTime + i * 0.18;
      o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.17);
    });
  }
  async function awake(on) {
    try {
      if (on && navigator.wakeLock) lock = await navigator.wakeLock.request('screen');
      else if (!on && lock) { await lock.release(); lock = null; }
    } catch { lock = null; /* 없어도 시각으로 재므로 괜찮습니다 */ }
  }

  function show(next) {
    state = next;
    dlg.dataset.state = next;
    clearInterval(tick);
    if (next === 'ready') {
      title.textContent = '폰을 엎어 놓으세요';
      text.textContent = '화면이 바닥을 보면 수유를 시작한 것으로 재요. 다 먹이고 폰을 들면 끝나요.';
      main.textContent = '단추로 시작하기';
      sub.textContent = '닫기';
    } else if (next === 'feeding') {
      title.textContent = '수유 중이에요';
      text.textContent = `${hm(minuteOf(start))}에 시작했어요. 다 먹이면 폰을 들거나 아래를 누르세요.`;
      main.textContent = '다 먹였어요';
      sub.textContent = '잘못 시작했어요';
      const paint = () => { time.textContent = clock(Date.now() - start); };
      paint();
      tick = setInterval(paint, 1000);
    }
  }

  function begin(at = Date.now()) {
    if (state !== 'ready') return;
    start = at;
    write(start);
    show('feeding');
    beep([523, 784]);
    awake(true);
    navigator.vibrate?.(60);
  }

  function finish(at = Date.now()) {
    if (state !== 'feeding') return;
    const plan = getPlan();
    const s = minuteOf(start);
    const took = Math.max(0, (at - start) / 60e3);
    const out = applyFeeding({ places, plan, start: s, end: s + took, day: isDay() });
    write(null);
    awake(false);
    beep([784, 523]);
    navigator.vibrate?.([40, 60, 40]);
    before = restore();
    const next = out.state ? apply(out) : null;
    show('done');
    time.textContent = clock(at - start);
    title.textContent = `${tookText(out.took)} 먹였어요`;
    const where = !next ? '' : next.after ? `다음 수유는 코스가 끝난 뒤 ${hm(next.at)}쯤이에요.` : `다음 수유는 ${hm(next.at)}, ${next.name}. ${next.ok ? '수유실이 있어요.' : '수유실 기록은 없어요.'}`;
    text.textContent = {
      day: `남은 코스를 다시 짰어요. ${where}`,
      now: `${hm(s)}에 먹인 것부터 세어, 지금 나가면 갈 수 있는 코스를 짰어요. ${where}`,
      practice: `지금은 나들이할 시간이 아니라서 첫 수유가 ${tookText(out.took)} 걸린 것으로 해 봤어요. ${where}`,
      none: '이 지역에 짤 수 있는 코스가 없어 시간만 쟀어요.',
    }[out.kind];
    main.textContent = '코스 보기';
    sub.textContent = '되돌리기';
    sensor.textContent = '';
    main.focus();
  }

  function onTilt(e) {
    if (e.beta === null || e.beta === undefined) return;
    if (!seen) { seen = true; sensor.textContent = '기울기를 읽고 있어요.'; }
    const r = detect(e.beta, e.gamma, Date.now());
    if (!r) return;
    if (r.type === 'down') begin(r.at); else finish(r.at);
  }
  async function listen() {
    if (listening) return;
    const D = window.DeviceOrientationEvent;
    if (!D) { sensor.textContent = '이 기기에서는 기울기를 읽을 수 없어요. 아래 단추로 재 주세요.'; return; }
    if (typeof D.requestPermission === 'function') {
      let ok = 'denied';
      try { ok = await D.requestPermission(); } catch { ok = 'denied'; }
      if (ok !== 'granted') { sensor.textContent = '동작 사용을 허락하지 않아 엎기를 알 수 없어요. 아래 단추로 재 주세요.'; return; }
    }
    listening = true;
    seen = false;
    sensor.textContent = '';
    window.addEventListener('deviceorientation', onTilt);
    setTimeout(() => { if (listening && !seen && dlg.open) sensor.textContent = '기울기 신호가 없어요. 컴퓨터라면 아래 단추로 해 보세요.'; }, 1500);
  }
  function stopListening() { window.removeEventListener('deviceorientation', onTilt); listening = false; }

  function open() {
    start = read();
    detect = flipDetector();
    show(start ? 'feeding' : 'ready');
    if (!start) time.textContent = '00:00';
    if (!dlg.open) dlg.showModal();
    if (start) awake(true);
    try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch { audio = null; }
    listen(); // 아이폰은 손으로 누른 순간에만 허락을 물을 수 있어 여기서 부릅니다
  }
  function close() { stopListening(); awake(false); clearInterval(tick); if (dlg.open) dlg.close(); label(); }

  function label() {
    if (!bar()) return;
    const s = read();
    bar().hidden = false;
    bar().classList.toggle('is-feeding', !!s);
    $('#feed-open-title').textContent = s ? '수유 중이에요' : '폰을 엎으면 수유 시작';
    $('#feed-open-text').textContent = s ? `${hm(minuteOf(s))}에 시작했어요. 눌러서 이어 보기` : '들면 끝나고, 남은 코스를 다시 짜요';
  }

  document.addEventListener('click', (e) => { if (e.target.closest('#feed-open')) open(); });
  main.addEventListener('click', () => {
    if (state === 'ready') begin();
    else if (state === 'feeding') finish();
    else { close(); $('#plan-title').focus({ preventScroll: true }); $('#plan-title').scrollIntoView({ block: 'start' }); }
  });
  sub.addEventListener('click', () => {
    if (state === 'feeding') { write(null); awake(false); start = null; time.textContent = '00:00'; detect = flipDetector(); show('ready'); return; }
    if (state === 'done' && before) before();
    close();
    bar()?.focus();
  });
  // Esc나 뒤로 닫아도 재는 것은 이어집니다. 첫 화면 단추에 "수유 중"이 남습니다.
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); bar()?.focus(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; label(); if (dlg.open && state === 'feeding') { show('feeding'); awake(true); } });
  label();
  return { label };
}
