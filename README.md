# 우리 같이 갈 수 있나요?

AI가 추천한 가족 나들이 장소에 아기랑 가도 괜찮은지 미리 굴러가 보는 웹 서비스입니다. 휠체어·어르신 일행도 함께 봅니다.

**사이트: https://wegocan.vercel.app**

ChatGPT, 네이버 AI 브리핑, Claude, Gemini, 구글 AI 개요, 네이버 AI탭이 "데이트하기 좋은 명소 추천해 줘" 같은 질문에 한 답을 [GenRank.com](https://www.genrank.com/ko-kr) API로 받고, 답에 나온 장소를 한국관광공사 무장애 여행 정보와 대조합니다. 장소마다 통과(○), 일부 막힘(△), 막힘(×), 모름(?)으로 판정합니다.

- 쓰는 사람: 아기를 데리고 주말 나들이를 가려는 부모가, AI에게 물어본 장소에 유모차로 들어갈 수 있는지와 수유실·기저귀 교환대가 있는지 전날 밤에 확인합니다. 휠체어 이용자, 걷기 힘든 어르신과 가는 가족도 씁니다.
- 판정 원칙: 정보가 없으면 막힘이 아니라 모름입니다. 근거가 있을 때만 통과나 막힘이라고 합니다. 전체 규칙은 [src/rules.json](src/rules.json)과 사이트의 「판정 규칙」 페이지에 있습니다.

## 수유 시간 코스

마지막 수유 시각과 간격을 넣으면, 다음 수유 때마다 수유실 기록이 있는 곳에 있도록 하루 코스를 짭니다(`/baby/`).

- AI 추천(GenRank.com)만으로는 수유실을 알 수 없고, 무장애 정보(한국관광공사)만으로는 어디가 인기 있는지 알 수 없습니다. 두 자료를 이어야 나오는 코스입니다.
- 계산은 [src/lib/plan.mjs](src/lib/plan.mjs) 하나에 있습니다. 첫 HTML, 브라우저, 달력 파일(`/api/alarm`)이 같은 파일을 씁니다.
- 이동 시간은 직선거리로 어림합니다. 문 여는 시간과 쉬는 날은 확인하지 못하며, 화면에도 그렇게 적습니다.
- 수유실을 맞추지 못하면 못 맞췄다고 표시합니다. 입력한 시각은 저장하지 않습니다.

## 실행

Node.js 20 이상이 필요합니다.

```bash
npm install          # 공유 그림을 만드는 @resvg/resvg-js, Pretendard 글꼴
npm test             # 판정·이름 맞추기·자료·만들어진 사이트 전체 검사
npm run derive       # data/raw → data/derived/site.json
npm run build        # data/derived → dist/ (정적 사이트)
npm run serve        # http://localhost:4173
python3 tests/browser/regression.py   # 화면 검사 (pip install playwright)
```

받은 원자료는 GenRank.com 약관에 따라 저장소에 올리지 않습니다. 처음에는 키를 넣고 자료를 받은 뒤 빌드합니다. 테스트는 자료 없이도 돌아갑니다(만들어진 사이트 검사는 건너뜁니다).

```bash
cp .env.example .env # GENRANK_API_KEY, DATA_GO_KR_SERVICE_KEY 입력 (.env는 저장소에 올라가지 않습니다)
npm run pull         # 새 측정 주 받기
npm run derive && npm run build
```

GenRank.com은 매주 일요일에 측정합니다. 일요일에는 하루 100건 한도라 월요일에 받기를 권합니다.

## 쓰는 GenRank.com API 경로

| 경로 | 쓰는 곳 |
|---|---|
| `GET /api/v2/categories/places/questions` | 장소 카테고리의 질문 목록 |
| `GET /api/v2/categories/places-dining/questions`, `/places-cafes/questions` | 식당·카페 질문 목록 |
| `GET /api/v2/questions/{slug}/results?week=` | 질문별 AI 답: 장소 이름과 순위, 접근성 단어 |
| `GET /api/v2/runs` | 측정이 끝난 주 |
| `GET /api/v2/models` | AI 서비스 목록 |

AI 답 원문은 저장하지 않습니다. 장소 이름, 순위, 접근성 단어 주변의 짧은 구절만 저장합니다. 화면의 모든 데이터 옆에 측정 주와 GenRank.com 원문 링크가 있습니다.

## 쓰는 공공데이터

한국관광공사 무장애 여행 정보 `https://apis.data.go.kr/B551011/KorWithService2`

| 기능 | 쓰는 곳 |
|---|---|
| `areaBasedList2` | 무장애 정보가 있는 장소 전체 목록(15,167곳) |
| `detailWithTour2` | AI가 부른 장소와 이름이 맞은 곳의 출입 경로, 화장실, 엘리베이터, 유모차, 수유실 등 |

## 사람이 한 일과 AI가 한 일

| 사람 (전인재) | AI |
|---|---|
| 공모전 참가, 주제 선택(무장애) | Claude: 경쟁작 조사, 주제 후보 제안 |
| 서비스 이름 「우리 같이 갈 수 있나요?」 | |
| 판정 원칙: 정보가 없으면 '모름', 일행 셋 다 고르기 | Claude: 원칙을 코드(판정 규칙)와 문장으로 옮김 |
| 주 고객을 아기와 함께 가는 가족으로 정함 | Claude: 수유실·기저귀 교환대 등 체크리스트로 구현 |
| GenRank.com·공공데이터포털 API 키 발급, 자기 PC에서 데이터 받기 실행 | Claude: 데이터 받기·이름 맞추기·판정·빌드 코드 |
| 디자인 두 안(제미나이, AI Studio)을 같은 화면에서 비교해 AI Studio 안을 뼈대로 고름. 제미나이 안의 판정 기호 안내 줄을 가져오고, 형광펜 강조를 넣자고 정함. 물결 도로가 있는 안을 고름: "대중이 처음 보는 화면인데, 흥미를 돋구는 화면은 2번" | AI Studio·제미나이: 디자인 시안 / Claude: 두 안 비교 화면, 합치기, 빌드에 옮기기 |
| 유모차 대여 기록만 있는 곳은 '통과'로 두기로 정함. 전체 점검을 지시함 | Claude: 해외 장소, 이름만 같은 다른 가게의 기록, 잘못 읽은 판정을 찾아 고침 |
| 아이폰 SE3에서 공유하기를 직접 써 보고, 결과 화면이 맨 아래에서 열리는 문제를 찾음 | Claude: 요약을 위로 올려 고침 |
| | Claude: 자동 테스트 작성과 실행([테스트 케이스](docs/test-cases.md)), 화면 크기 7종 점검 |

아직 하지 않은 일: 실기기 확인의 나머지 항목(docs/device.md), 장소 직접 확인(data/human/checks.json). 하면 이 표에 옮깁니다.

이 표는 실제로 한 일만 적습니다. 아직 하지 않은 일은 채우지 않습니다.

## 구조

```
scripts/   pull-genrank, pull-access (받기) · derive (가공) · build (정적 사이트)
src/lib/   extract(답에서 필요한 것만) · match(이름 맞추기) · judge(판정) · derive · html · plan(수유 시간 코스 계산) · planview(그 결과 화면) · baby(지역별 장소)
src/       render.js(페이지) · og.js(공유 그림) · rules.json(판정 규칙)
src/templates/index.html  첫 화면 틀(AI Studio 디자인)
static/    game.js(코스 굴러가기) · wave.js(맨 위 물결 도로) · style.css · fonts/(Pretendard, OFL)
data/raw/  받은 자료 · data/human/ 사람이 직접 확인한 기록
tests/     node:test
```

출처: GenRank.com · 한국관광공사 무장애 여행 정보(공공데이터포털, 이용허락범위 제한 없음)
