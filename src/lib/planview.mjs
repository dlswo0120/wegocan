// 수유 시간 코스의 결과 화면. 빌드(첫 HTML)와 브라우저(다시 짜기)가 같은 함수를 씁니다.
import { hm, gapText, mapUrl } from './plan.mjs';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
export const womenOnly = (note) => /여자\s*화장실|여성\s*휴게/.test(note || '');
export const roomText = (p) => (p.note ? p.note : '수유실이 있다는 기록만 있어요. 위치는 도착해서 물어보세요.');
const WOMEN = '여자화장실이나 여성휴게실 안쪽이라는 기록이에요. 아빠 혼자라면 전화로 먼저 물어보세요.';

export function headline(plan) {
  const n = plan.feeds.length;
  const ok = plan.feeds.filter((f) => f.ok).length;
  if (!plan.stops.length) return '이 조건으로는 코스를 만들지 못했어요';
  if (!n) return `다음 수유(${hm(plan.nextFeed)}) 전에 끝나는 코스예요`;
  if (ok === n) return n === 1 ? '수유할 때 수유실이 있는 곳에 있어요' : `수유 ${n}번 모두 수유실이 있는 곳이에요`;
  if (!ok) return '수유할 때 있을 곳에 수유실 기록이 없어요';
  return `수유 ${n}번 중 ${ok}번만 수유실이 있는 곳이에요`;
}

function band(plan) {
  const a = plan.stops[0].arrive;
  const span = plan.end - a;
  const pc = (m) => `${(((m - a) / span) * 100).toFixed(2)}%`;
  return `<div class="day-band" aria-hidden="true">
          <div class="day-band-track">
            ${plan.stops.map((s, i) => `<span class="day-band-stop" style="left:${pc(s.arrive)};width:${(((s.leave - s.arrive) / span) * 100).toFixed(2)}%">${i + 1}</span>`).join('\n            ')}
          </div>
          ${plan.feeds.map((f) => `<span class="day-band-feed${f.ok ? '' : ' day-band-feed--no'}" style="left:${pc(f.at)}">수유<br />${hm(f.at)}</span>`).join('\n          ')}
        </div>`;
}

function stop(s, i, ctx) {
  const { p } = s;
  const move = s.go.min ? `<p class="plan-move">${s.go.walk ? '걸어서' : '차로'} 약 ${s.go.min}분 <span>(직선거리 ${s.go.km / 1.3 < 1 ? `${Math.round((s.go.km / 1.3) * 100) * 10}m` : `${(s.go.km / 1.3).toFixed(1)}km`}로 어림)</span></p>` : '';
  const ais = p.ai.map((id) => ctx.models[id] || id).join(' · ');
  const feeds = s.feeds.map((f) => (f.ok
    ? `<div class="plan-feed"><p class="plan-feed-time">${hm(f.at)} 수유</p><p class="plan-feed-room">${p.note ? `수유실: ${esc(p.note)}` : esc(roomText(p))}</p>${womenOnly(p.note) ? `<p class="plan-feed-warn">${WOMEN}</p>` : ''}</div>`
    : `<div class="plan-feed plan-feed--no"><p class="plan-feed-time">${hm(f.at)} 수유할 때</p><p class="plan-feed-room">${p.room ? '도착이 늦어 수유 시간을 넘겨요. 출발 전에 먼저 먹이거나 시간을 바꿔 보세요.' : '이곳은 수유실 기록이 없어요. 전화로 물어보거나 다른 곳으로 바꿔 보세요.'}</p></div>`)).join('');
  const have = [['수유실', p.room], ['기저귀 교환대', p.diaper], ['유모차 대여', p.rent]];
  return `<li class="plan-stop">
            <div class="plan-num" aria-hidden="true">${i + 1}</div>
            <div class="plan-body">
              ${move}
              <p class="plan-time">${hm(s.arrive)}~${hm(s.leave)}</p>
              <h3 class="stop-place-name"><a href="/p/${esc(p.k)}/">${esc(p.n)}</a></h3>
              ${feeds}
              <p class="baby-checklist">${have.map(([l, ok]) => `<span class="baby-check-item baby-check-item--${ok ? 'ok' : 'none'}">${ok ? `○ ${l}` : `- ${l} 기록 없음`}</span>`).join(' ')}</p>
              <p class="stop-verdict-note plan-ai">AI ${p.ai.length}곳이 추천: ${esc(ais)}</p>
              <div class="stop-meta">
                <a href="${esc(mapUrl(p.n))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(p.n)} 네이버 지도에서 보기(새 창)">네이버 지도</a>
                <span aria-hidden="true">·</span>
                <a href="${esc(p.g)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(p.n)} GenRank.com 원문(새 창)">GenRank.com 원문</a>
              </div>
              <button type="button" class="stop-ask-copy plan-swap" data-swap="${esc(p.k)}" aria-label="${esc(p.n)} 대신 다른 곳 넣기" hidden>다른 곳으로 바꾸기</button>
            </div>
          </li>`;
}

export function planHtml(plan, ctx) {
  const { input } = plan;
  const notes = input.notes.map((t) => `<p class="plan-note">${esc(t)}</p>`).join('');
  if (!plan.stops.length) {
    return `<h2 id="plan-title" class="section-heading" tabindex="-1">${headline(plan)}</h2>${notes}
        <p class="page-lead">뺀 장소가 많거나 시간이 짧아요. 처음 코스로 되돌리거나 시간을 늘려 보세요.</p>`;
  }
  const first = plan.feeds[0];
  const wait = input.last + input.gap < input.at - 20
    ? `<p class="plan-note">첫 장소에 도착하면 마지막 수유에서 ${gapWait(first.at - input.last)}이 지나요. 출발 전에 한 번 먹이면 여유가 생겨요.</p>` : '';
  const shortDay = plan.end - plan.stops[0].arrive < input.hours * 60 - 60
    ? `<p class="plan-note">수유 시간에 맞춰 더 이을 만한 곳이 가까이에 없어 ${hm(plan.end)}에 끝나요.</p>` : '';
  return `<h2 id="plan-title" class="section-heading" tabindex="-1"><mark class="hl">${headline(plan)}</mark></h2>
        <p class="page-lead">${esc(ctx.region)} · ${hm(plan.stops[0].arrive)}부터 ${hm(plan.end)}까지 ${plan.stops.length}곳 · 마지막 수유 ${hm(input.last)}, ${gapText(input.gap)} 간격</p>
        ${notes}${wait}${shortDay}
        ${band(plan)}
        <ol class="plan-list">
          ${plan.stops.map((s, i) => stop(s, i, ctx)).join('\n          ')}
        </ol>
        <p class="plan-next">코스가 끝나고 <strong>다음 수유는 ${hm(plan.nextFeed)}쯤</strong>이에요. 쉬는 날과 문 여는 시간은 확인하지 못했으니 가기 전에 네이버 지도에서 봐 주세요.</p>`;
}
const gapWait = (m) => `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`;
