// 수유 시간 코스의 결과 화면. 빌드(첫 HTML)와 브라우저(다시 짜기)가 같은 함수를 씁니다.
import { NOTICES } from './notices.mjs';
import { hm, gapText, mapUrl } from './plan.mjs';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
export const womenOnly = (note) => /여자\s*화장실|여성\s*휴게/.test(note || '');
export const roomText = (p) => (p.note ? p.note : '수유실이 있다는 기록만 있어요. 위치는 도착해서 물어보세요.');
const WOMEN = '여자화장실이나 여성휴게실 안쪽이라는 기록이에요. 아빠 혼자라면 전화로 먼저 물어보세요.';

export function headline(plan) {
  const n = plan.feeds.length;
  const ok = plan.feeds.filter((f) => f.ok).length;
  if (!plan.stops.length) return NOTICES.empty;
  if (!n) return `다음 수유(${hm(plan.nextFeed)}) 전에 끝나는 코스예요`;
  if (ok === n) return n === 1 ? '수유할 때 수유실이 있는 곳에 있어요' : `수유 ${n}번 모두 수유실이 있는 곳이에요`;
  if (!ok) return '수유할 때 있을 곳에 수유실 기록이 없어요';
  return `수유 ${n}번 중 ${ok}번만 수유실이 있는 곳이에요`;
}

// 물결 도로: 가로는 시각, 세로는 물결. 빌드와 브라우저(유모차 굴리기)가 같은 식을 씁니다.
const VW = 360; const VH = 60;
const ROAD_H = 56; // style.css .day-band-road 높이와 같은 값
export const waveY = (r) => (30 + 15 * Math.sin(r * Math.PI * 3.2 + 0.5)) / VH;
export const spot = (r) => 0.07 + r * 0.86; // 양 끝 여백
export function bandPos(plan, m) {
  const a = plan.stops[0].arrive;
  const x = spot(Math.min(1, Math.max(0, (m - a) / (plan.end - a))));
  return { x, y: waveY(x) };
}
const road = Array.from({ length: 73 }, (_, i) => `${i ? 'L' : 'M'}${((i / 72) * VW).toFixed(1)} ${(waveY(i / 72) * VH).toFixed(1)}`).join('');
export const STROLLER = '<svg class="band-rider-svg" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8.5" cy="7.5" r="2.4"/><path d="M8.5 10.5v7.5l-2.5 7.5"/><path d="M8.5 18l3 7.5"/><path d="M8.5 13l5.5 1.5"/><path d="M14 14.5h11.5l-1.5 6.5h-8.5z"/><path d="M18.5 14.5c0-3 2.3-4.5 5-4.5"/><g class="rider-wheel"><circle cx="17" cy="24.5" r="2.4"/><line x1="17" y1="22.1" x2="17" y2="26.9"/></g><g class="rider-wheel"><circle cx="23.5" cy="24.5" r="2.4"/><line x1="23.5" y1="22.1" x2="23.5" y2="26.9"/></g></svg>';

function band(plan) {
  const pc = (v) => `${(v * 100).toFixed(2)}%`;
  const at = (m) => { const p = bandPos(plan, m); return `left:${pc(p.x)};top:${pc(p.y)}`; };
  const start = plan.feeds[0] ? plan.feeds[0].at : plan.stops[0].arrive;
  // 깃발: 오른쪽 끝에서는 왼쪽으로 뒤집고, 앞 깃발과 겹치면 깃대를 높입니다(가장 좁은 320px 화면 기준 너비).
  const W = 0.215;
  const flags = [];
  for (const f of plan.feeds) {
    const { x, y } = bandPos(plan, f.at);
    const left = x > 0.77;
    const [a, b] = left ? [x - W, x] : [x, x + W];
    // 겹치는 앞 깃발의 윗변보다 3px 위로. 길 높이 56px, 깃발 높이 26px
    const lift = Math.ceil(flags.filter((g) => a < g.b && g.a < b).reduce((m, g) => Math.max(m, (y - g.y) * ROAD_H + g.lift + 29), 30));
    flags.push({ f, a, b, y, left, lift });
  }
  // 이름 너비는 옆 장소와의 거리만큼만 써서 서로 붙지 않게 합니다.
  const mids = plan.stops.map((s) => bandPos(plan, (s.arrive + s.leave) / 2).x);
  const names = plan.stops.map((s, i) => ({ n: s.p.n, x: mids[i], w: Math.min(0.42, mids[i] * 2, (1 - mids[i]) * 2, i ? mids[i] - mids[i - 1] : 1, i < mids.length - 1 ? mids[i + 1] - mids[i] : 1) - 0.015 }));
  const pad = Math.ceil(Math.max(40, ...flags.map((g) => g.lift + 28 - g.y * ROAD_H)));
  return `<div class="day-band" aria-hidden="true" style="padding-top:${pad}px">
          <div class="day-band-road">
            <svg viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="none"><path class="wave-path wave-path--road" d="${road}" /><path class="wave-path--dash" d="${road}" /></svg>
            ${plan.stops.map((s, i) => `<span class="day-band-stop" style="${at((s.arrive + s.leave) / 2)}">${i + 1}</span>`).join('')}
            ${flags.map(({ f, left, lift }) => `<span class="day-band-feed${f.ok ? '' : ' day-band-feed--no'}${left ? ' day-band-feed--left' : ''}" style="${at(f.at)};--lift:${lift}px"><b>${hm(f.at)}</b></span>`).join('')}
            <span class="band-rider" data-start="${start}" style="${at(start)}">${STROLLER}</span>
          </div>
          <div class="day-band-names">${names.map((n) => `<span style="left:${pc(n.x)};width:${pc(n.w)}">${esc(n.n)}</span>`).join('')}</div>
        </div>`;
}

// 아기는 시간표대로 먹지 않습니다. 실제로 먹인 시각을 누르면 남은 하루를 다시 짭니다.
const fedTools = (n) => `<div class="plan-fed" data-fed="${n}" hidden><span>먹인 시각이 달랐다면</span><button type="button" class="plan-fed-now" data-now hidden>지금 먹였어요</button><button type="button" data-d="-15" aria-label="이 수유를 15분 일찍 했어요">15분 일찍</button><button type="button" data-d="15" aria-label="이 수유를 15분 늦게 했어요">15분 늦게</button></div>`;

function stop(s, i, ctx, n0) {
  const { p } = s;
  const move = s.go.min ? `<p class="plan-move">${s.go.walk ? '걸어서' : '차로'} 약 ${s.go.min}분 <span>(직선거리 ${s.go.km / 1.3 < 1 ? `${Math.round((s.go.km / 1.3) * 100) * 10}m` : `${(s.go.km / 1.3).toFixed(1)}km`}로 어림)</span></p>` : '';
  const ais = p.ai.map((id) => ctx.models[id] || id).join(' · ');
  const feeds = s.feeds.map((f, fi) => (f.ok
    ? `<div class="plan-feed"><p class="plan-feed-time">${hm(f.at)} ${f.fed ? `먹였어요${f.took ? ` · ${f.took}분` : ''}` : '수유'}</p><p class="plan-feed-room">${p.note ? `수유실: ${esc(p.note)}` : esc(roomText(p))}</p>${womenOnly(p.note) ? `<p class="plan-feed-warn">${WOMEN}</p>` : ''}${fedTools(n0 + fi)}</div>`
    : f.fed ? `<div class="plan-feed plan-feed--no"><p class="plan-feed-time">${hm(f.at)} 먹였어요${f.took ? ` · ${f.took}분` : ''}</p><p class="plan-feed-room">이곳은 수유실 기록이 없어요. 남은 코스는 이 시각에 맞춰 짰어요.</p>${fedTools(n0 + fi)}</div>`
    : `<div class="plan-feed plan-feed--no"><p class="plan-feed-time">${hm(f.at)} 수유할 때</p><p class="plan-feed-room">${p.room ? '도착이 늦어 수유 시간을 넘겨요. 출발 전에 먼저 먹이거나 시간을 바꿔 보세요.' : '이곳은 수유실 기록이 없어요. 전화로 물어보거나 다른 곳으로 바꿔 보세요.'}</p>${fedTools(n0 + fi)}</div>`)).join('');
  const have = [['수유실', p.room], ['기저귀 교환대', p.diaper], ['유모차 대여', p.rent]];
  return `<li class="plan-stop">
            <div class="plan-num" aria-hidden="true">${i + 1}</div>
            <div class="plan-body">
              ${move}
              <p class="plan-time">${hm(s.arrive)}~${hm(s.leave)}</p>
              <h3 class="stop-place-name"><a href="/p/${esc(p.k)}/">${esc(p.n)}</a>${p.nw ? ' <span class="new-tag">이번 주 새로 나옴</span>' : ''}</h3>
              ${feeds}
              <p class="baby-checklist">${have.map(([l, ok]) => `<span class="baby-check-item baby-check-item--${ok ? 'ok' : 'none'}">${ok ? `○ ${l}` : `- ${l} 기록 없음`}</span>`).join(' ')}</p>
              <p class="stop-verdict-note plan-ai">AI ${p.ai.length}곳이 추천: ${esc(ais)}</p>
              <div class="stop-meta">
                <a href="${esc(mapUrl(p.n))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(p.n)} 네이버 지도에서 보기(새 창)">네이버 지도</a>
                <span aria-hidden="true">·</span>
                <a href="${esc(p.g)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(p.n)} GenRank.com 원문(새 창)">GenRank.com 원문</a>
                <span aria-hidden="true">·</span>
                <span>${esc(ctx.week)}</span>
              </div>
              <button type="button" class="stop-ask-copy plan-swap" data-swap="${esc(p.k)}" aria-label="${esc(p.n)} 대신 다른 곳 넣기" hidden>다른 곳으로 바꾸기</button>
            </div>
          </li>`;
}

export const PHONE = '<svg class="flip-phone" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 56h52"/><rect x="12" y="44" width="40" height="8" rx="3" fill="currentColor"/><path d="M14 30a19 19 0 0 1 32-9"/><path d="M47 11l0 11l-11 0"/></svg>';

export function planHtml(plan, ctx) {
  const { input } = plan;
  const notes = input.notes.map((t) => `<p class="plan-note">${esc(t)}</p>`).join('');
  if (!plan.stops.length) {
    return `<h2 id="plan-title" class="section-heading" tabindex="-1">${headline(plan)}</h2>${notes}
        <p class="page-lead">${NOTICES.emptyHelp}</p>
        <p><a class="inline-btn" href="?">처음 코스 보기</a></p>`;
  }
  const first = plan.feeds[0];
  const wait = !input.fed.length && input.last + input.gap < input.at - 20
    ? `<p class="plan-note">첫 장소에 도착하면 마지막 수유에서 ${gapWait(first.at - input.last)}이 지나요. 출발 전에 한 번 먹이면 여유가 생겨요.</p>` : '';
  const shortDay = plan.end - plan.stops[0].arrive < input.hours * 60 - 60
    ? `<p class="plan-note">수유 시간에 맞춰 더 이을 만한 곳이 가까이에 없어 ${hm(plan.end)}에 끝나요.</p>` : '';
  return `<h2 id="plan-title" class="section-heading" tabindex="-1"><mark class="hl">${headline(plan)}</mark></h2>
        ${band(plan)}
        <p class="page-lead">${esc(ctx.region)} · ${hm(plan.stops[0].arrive)}부터 ${hm(plan.end)}까지 ${plan.stops.length}곳 · 마지막 수유 ${hm(input.last)}, ${gapText(input.gap)} 간격</p>
        <button type="button" id="feed-open" class="feed-open" hidden>
        ${PHONE}
        <span><strong id="feed-open-title">폰을 엎으면 수유 시작</strong><span id="feed-open-text">들면 끝나고, 남은 코스를 다시 짜요</span></span>
      </button>
        ${notes}${wait}${shortDay}${input.fed.length ? '<p class="plan-note plan-note--ok">실제로 먹인 시각에 맞춰 남은 코스를 다시 짰어요.</p>' : ''}
        <ol class="plan-list">
          ${plan.stops.map((s, i) => stop(s, i, ctx, plan.stops.slice(0, i).reduce((n, x) => n + x.feeds.length, 0))).join('\n          ')}
        </ol>
        <p class="plan-next">코스가 끝나고 <strong>다음 수유는 ${hm(plan.nextFeed)}쯤</strong>이에요. 쉬는 날과 문 여는 시간은 확인하지 못했으니 가기 전에 네이버 지도에서 봐 주세요.</p>`;
}
const gapWait = (m) => `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`;
