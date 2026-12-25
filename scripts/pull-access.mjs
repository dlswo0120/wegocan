// 한국관광공사 무장애 여행 정보(KorWithService2)에서
// 1) 전체 장소 목록을 받고  2) AI 추천 장소와 이름을 맞춘 뒤  3) 맞춘 곳만 무장애 상세를 받습니다.
// 키는 .env의 DATA_GO_KR_SERVICE_KEY에서만 읽습니다. 개발 계정은 하루 1,000건이라 받은 것은 다시 받지 않습니다.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnv, need, sleep } from './env.mjs';
import { collectPlaces } from '../src/lib/places.js';
import { matchAll } from '../src/lib/match.js';

loadEnv();
const KEY = need('DATA_GO_KR_SERVICE_KEY');
const BASE = 'https://apis.data.go.kr/B551011/KorWithService2';
const OUT = 'data/raw/access';
const common = `serviceKey=${encodeURIComponent(KEY)}&MobileOS=ETC&MobileApp=wegocan&_type=json`;

async function call(op, params) {
  const r = await fetch(`${BASE}/${op}?${common}&${params}`);
  const text = await r.text();
  try {
    return JSON.parse(text).response.body;
  } catch {
    throw new Error(`${op} 응답을 읽지 못함 (${r.status}): ${text.slice(0, 120)}`);
  }
}

mkdirSync(join(OUT, 'detail'), { recursive: true });

const listFile = join(OUT, 'list.json');
if (!existsSync(listFile) || process.env.REFRESH_LIST) {
  const rows = [];
  for (let page = 1; ; page++) {
    const body = await call('areaBasedList2', `numOfRows=1000&pageNo=${page}`);
    const items = body.items?.item || [];
    for (const x of items) {
      rows.push([x.contentid, x.contenttypeid, x.title, x.addr1, x.mapx, x.mapy, x.tel,
        x.lclsSystm3, x.lDongRegnCd, x.lDongSignguCd, x.firstimage ? 1 : 0]);
    }
    if (rows.length >= body.totalCount || items.length === 0) break;
    await sleep(400);
  }
  writeFileSync(listFile, JSON.stringify(rows));
  console.log('무장애 장소 목록', rows.length);
}

const list = JSON.parse(readFileSync(listFile, 'utf8'));
const places = collectPlaces('data/raw/genrank');
const aliases = existsSync('data/human/aliases.json') ? Object.fromEntries(Object.entries(JSON.parse(readFileSync('data/human/aliases.json', 'utf8'))).filter(([k]) => !k.startsWith('_'))) : {};
const matches = matchAll(places, list, aliases);
writeFileSync(join(OUT, 'match.json'), JSON.stringify(matches, null, 1));

let fetched = 0;
for (const m of Object.values(matches)) {
  if (!m.contentid) continue;
  const file = join(OUT, 'detail', `${m.contentid}.json`);
  if (existsSync(file)) continue;
  const body = await call('detailWithTour2', `contentId=${m.contentid}`);
  writeFileSync(file, JSON.stringify(body.items?.item?.[0] ?? {}));
  fetched++;
  await sleep(300);
}
console.log(`AI 추천 장소 ${Object.keys(matches).length}곳, 새로 받은 무장애 상세 ${fetched}건`);
