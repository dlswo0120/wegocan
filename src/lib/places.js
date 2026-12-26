// data/raw/genrank에 저장한 질문 결과를 읽어 "AI가 부른 장소" 목록을 만듭니다.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// 나라·도시 이름처럼 휠체어로 "들어가 볼" 수 없는 것은 판정하지 않습니다.
export const SKIP_CATEGORIES = ['places-travel-countries', 'places-cities', 'places-realestate'];
// 해외 여행지를 묻는 질문은 국내 무장애 정보와 대조할 수 없어 뺍니다.
export const FOREIGN_QUESTION = /세계|해외|외국|유럽|아시아|전 세계|글로벌|나라/;

// 질문 글에는 "국내"라는 말이 없고, AI 답이 대부분 해외 장소인 질문. 국내 무장애 정보와 대조할 수 없어 뺍니다.
// (2026-12-26 점검: 몰디브·후쿠오카·마추픽추 같은 답이 국내 나들이 질문에 섞여 있었음)
export const FOREIGN_SLUGS = new Set([
  'travel-best-general', // 요즘 뜨는 여행지
  'landmarks-must-see-travelers-ko', // 여행자가 꼭 봐야 할 랜드마크
  'islands-relaxing-getaway-ko', // 휴양하기 가장 좋은 섬
  'islands-visit-ko', // 여행하기 가장 좋은 섬
  'national-parks-wildlife-ko', // 야생동물을 보기 좋은 국립공원
  'travel-unesco-best-general-2', // 유네스코 자연유산
  'live-music-venues-ko', // 라이브 음악 공연장
]);
// 해외 장소로 볼 수 있는 이름. 나라 이름은 앞에 붙은 것도("베트남 다낭"), 도시·섬 이름은 그것만 있을 때("발리") 뺍니다.
const COUNTRY = '베트남|일본|중국|대만|태국|필리핀|말레이시아|인도네시아|싱가포르|몽골|카자흐스탄|인도|네팔|튀르키예|터키|이탈리아|프랑스|스페인|포르투갈|영국|독일|스위스|오스트리아|체코|헝가리|그리스|핀란드|노르웨이|스웨덴|아이슬란드|크로아티아|이집트|모로코|미국|캐나다|멕시코|브라질|페루|아르헨티나|호주|뉴질랜드';
const FOREIGN_CITY = '도쿄|오사카|교토|후쿠오카|삿포로|나고야|오키나와|미야자키|니가타|요나고|아사히카와|다카야마|나라현|다낭|나트랑|푸꾸옥|하노이|호이안|방콕|푸켓|푸껫|치앙마이|파타야|발리|세부|보라카이|팔라완|코타키나발루|괌|사이판|하와이|홍콩|마카오|상하이|베이징|칭다오|충칭|광저우|웨이하이|옌타이|타이베이|타이중|가오슝|파리|런던|로마|밀라노|바르셀로나|프라하|부다페스트|뉴욕|시드니|몰디브|산토리니';
const FOREIGN_RE = new RegExp(`^((${COUNTRY})(\\s.*)?|${FOREIGN_CITY})$`);
export const isForeignPlace = (name) => FOREIGN_RE.test(String(name || '').trim());

// API의 질문 목록에서 이 서비스가 쓸 질문을 고릅니다.
// 해외 질문, 나라·도시·동네 질문, 브랜드·프랜차이즈 질문(지점을 특정할 수 없음)은 뺍니다.
export function pickQuestions(list) {
  const seen = new Set();
  const out = [];
  for (const q of list) {
    if (q.status !== 'active' || seen.has(q.slug)) continue;
    seen.add(q.slug);
    if (!isUsableText(q.text) || FOREIGN_SLUGS.has(q.slug)) continue;
    out.push({ slug: q.slug, text: q.text, weeks_measured: q.weeks_measured, first_measured_week: q.first_measured_week });
  }
  return out;
}

export function isForeignText(text) {
  const t = text || '';
  return FOREIGN_QUESTION.test(t) && !/국내|외국인 친구/.test(t);
}

export function isUsableText(text) {
  const t = text || '';
  if (isForeignText(t)) return false;
  if (/브랜드|프랜차이즈|순위 알려/.test(t)) return false;
  if (/살기 좋은|자취|내 집|신혼부부가|은퇴|전원주택|동네/.test(t)) return false;
  // 휠체어·유모차 나들이와 거리가 먼 운동·레저 질문은 뺍니다(골프장, 스키장, 등산로 등).
  if (/골프|스키|스노클링|수상 스포츠|등산|트레킹|산행|자전거|스포츠와 레저|산 추천|산은|산 어디/.test(t)) return false;
  return true;
}

export function isDomesticQuestion(r) {
  if (!r) return false;
  if (!isUsableText(r.q) || FOREIGN_SLUGS.has(r.slug)) return false;
  if ((r.cats || []).some((c) => SKIP_CATEGORIES.includes(c))) return false;
  return true;
}

export function loadResults(dir) {
  const out = [];
  const resDir = join(dir, 'results');
  if (!existsSync(resDir)) return out;
  for (const slug of readdirSync(resDir)) {
    for (const f of readdirSync(join(resDir, slug))) {
      if (!f.endsWith('.json')) continue;
      const r = JSON.parse(readFileSync(join(resDir, slug, f), 'utf8'));
      if (r.missing) continue; // 그 주에 없던 질문 표시
      out.push(r);
    }
  }
  return out;
}

export function collectPlaces(dir, results = loadResults(dir)) {
  const places = {};
  for (const r of results) {
    if (!isDomesticQuestion(r)) continue;
    for (const resp of r.res) {
      if (resp.st !== 'ok') continue;
      for (const [name, rank, slug, id] of resp.ents) {
        const key = id || slug || name;
        places[key] ??= { id: key, slug, name, mentions: [] };
        places[key].mentions.push({ q: r.slug, week: r.week, m: resp.m, rank });
      }
    }
  }
  return places;
}

// 시·도·시·군 이름만 있는 것은 장소가 아니라 지역입니다("용인", "제주도").
// 무장애 기록을 맞출 수 없으니 코스와 집계에서 뺍니다. (2026-12-25, 화면에서 "용인"을 보고 결정)
const AREA_NAMES = `서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주 충청 전라 경상
수원 성남 고양 용인 부천 안산 안양 남양주 화성 평택 의정부 시흥 파주 김포 광명 군포 하남 오산 이천 안성 의왕 양주 구리 포천 동두천 과천 여주 가평 양평 연천
춘천 원주 강릉 동해 태백 속초 삼척 홍천 횡성 영월 평창 정선 철원 화천 양구 인제 고성 양양
청주 충주 제천 보은 옥천 영동 증평 진천 괴산 음성 단양
천안 공주 보령 아산 서산 논산 계룡 당진 금산 부여 서천 청양 홍성 예산 태안
전주 군산 익산 정읍 남원 김제 완주 진안 무주 장수 임실 순창 고창 부안
목포 여수 순천 나주 광양 담양 곡성 구례 고흥 보성 화순 장흥 강진 해남 영암 무안 함평 영광 장성 완도 진도 신안
포항 경주 김천 안동 구미 영주 영천 상주 문경 경산 의성 청송 영양 영덕 청도 고령 성주 칠곡 예천 봉화 울진 울릉
창원 진주 통영 사천 김해 밀양 거제 양산 의령 함안 창녕 남해 하동 산청 함양 거창 합천 서귀포 강화 옹진`.split(/\s+/);
const AREA_RE = new RegExp(`^(${AREA_NAMES.join('|')})(특별시|광역시|특별자치시|특별자치도|시|군|도)?$`);

export function isAreaName(name) {
  // "용인", "강원도 원주", "강원도 (삼척)", "경북 영양군", "한림읍"처럼 지역 이름만 이어진 것
  const words = String(name || '').split(/[\s()]+/).filter(Boolean);
  return words.length > 0 && words.every((w) => AREA_RE.test(w) || /^[가-힣]{2}(읍|면)$/.test(w));
}
