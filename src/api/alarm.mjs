// 수유 알림 달력 파일. 아이폰은 실제 주소로 연 달력 파일만 바로 달력에 넣을 수 있어 서버에서 만듭니다.
// 아무것도 저장하지 않습니다. 받은 시각으로 화면과 같은 코스를 다시 계산해 돌려줄 뿐입니다.
import { makePlan, icsPlan } from './_plan.mjs';
import { REGION_PLACES } from './_places.mjs';

export default function handler(req, res) {
  const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  const region = Object.hasOwn(REGION_PLACES, q.region) ? REGION_PLACES[q.region] : null;
  const okDate = /^20\d\d-\d\d-\d\d$/.test(q.date || '') && !Number.isNaN(Date.parse(q.date)) && new Date(q.date).toISOString().slice(0, 10) === q.date;
  const plan = region && okDate ? makePlan(region.places, q) : null;
  if (!plan || !plan.stops.length) {
    res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' }).end('지역이나 날짜가 맞지 않아 달력을 만들지 못했습니다. 코스 화면에서 다시 눌러 주세요.');
    return;
  }
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  res.writeHead(200, {
    'content-type': 'text/calendar; charset=utf-8',
    'content-disposition': 'inline; filename="feeding-course.ics"',
    'cache-control': 'no-store',
  }).end(icsPlan(plan, region.name, q.date, stamp));
}
