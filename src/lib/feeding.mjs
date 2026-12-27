// 폰을 엎으면 수유 시작, 들면 끝. 아기를 안고 있으면 두 손이 없어 단추를 누르기 어렵기 때문입니다.
// 센서 값을 받아 "엎었다/들었다"를 정하는 부분과, 잰 시간을 코스에 넣는 규칙만 있습니다. 화면은 static/feed-mode.js.
import { hm, refeed } from './plan.mjs';

const RAD = Math.PI / 180;
// 화면이 하늘을 보면 1, 바닥을 보면 -1. 아이폰과 안드로이드에서 부호가 같은 기울기(beta, gamma)로 셉니다.
export const faceUp = (beta, gamma) => Math.cos(beta * RAD) * Math.cos(gamma * RAD);

export const DOWN = -0.85; // 이보다 작으면 엎은 것(바닥에서 약 30도 안)
export const UP = -0.3; // 이보다 크면 든 것. 두 값을 떨어뜨려 살짝 흔들려도 바뀌지 않게 합니다
export const DOWN_MS = 800; // 이만큼 이어져야 엎은 것으로 봅니다
export const UP_MS = 500;

// 센서 값을 차례로 넣으면 바뀌는 순간에만 'down' / 'up'을 돌려줍니다. at은 자세가 바뀌기 시작한 시각입니다.
export function flipDetector() {
  let state = 'up';
  let since = null;
  return (beta, gamma, t) => {
    if (typeof beta !== 'number' || typeof gamma !== 'number' || Number.isNaN(beta + gamma)) return null;
    const z = faceUp(beta, gamma);
    const want = state === 'up' ? z < DOWN : z > UP;
    if (!want) { since = null; return null; }
    if (since === null) since = t;
    if (t - since < (state === 'up' ? DOWN_MS : UP_MS)) return null;
    state = state === 'up' ? 'down' : 'up';
    const at = since;
    since = null;
    return { type: state, at };
  };
}

export const tookText = (min) => (min < 1 ? '1분 안 되게' : `${min}분`);

// 잰 수유(start~end, 자정부터의 분)를 코스에 넣습니다. 언제 쟀느냐에 따라 뜻이 다릅니다.
//  day      나들이 날, 코스 시간 안: 다음 수유를 실제 시각으로 바꾸고 남은 코스를 다시 짬
//  now      나들이 날이 아니어도 낮이면: 방금 먹인 시각부터 세어, 30분 뒤에 도착하는 코스를 새로 짬
//  practice 저녁이나 밤: 지금 시각은 코스에 넣을 수 없으므로, 첫 수유가 그만큼 걸린 것으로만 해 봄
export function applyFeeding({ places, plan, start, end, day }) {
  const took = Math.max(0, Math.round(end - start));
  const base = { gap: plan.input.gap, hours: plan.input.hours, must: plan.input.must, no: plan.input.no };
  const next = plan.feeds.findIndex((f) => !f.fed);
  if (day && next >= 0) {
    const p = refeed(places, plan, next, start, took);
    return { kind: 'day', took, state: { ...base, at: hm(plan.input.at), last: hm(plan.input.last), fed: p.input.fed.map(hm), took: p.input.took } };
  }
  const at = Math.ceil((end + 30) / 5) * 5;
  if (at >= 7 * 60 && at <= 17 * 60) return { kind: 'now', took, state: { ...base, at: hm(at), last: hm(start), fed: [], took: [] } };
  if (!plan.feeds.length) return { kind: 'none', took, state: null };
  const p = refeed(places, plan, 0, plan.feeds[0].at, took);
  return { kind: 'practice', took, state: { ...base, at: hm(plan.input.at), last: hm(plan.input.last), fed: p.input.fed.map(hm), took: p.input.took } };
}
