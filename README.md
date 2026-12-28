# 우리 같이 갈 수 있나요?

**다음 수유 때, 우리는 어디에 있을까요?** 마지막 수유 시각을 넣으면, 수유할 때마다 수유실이 있는 곳에 있도록 아기 나들이 하루 코스를 짜 주는 웹 서비스입니다.

**사이트: https://wegocan.vercel.app** · 시연 영상: https://youtube.com/shorts/9RAqgxS92RY

| 첫 화면 | 수유 카드 | 폰을 엎으면 수유 시작 | AI가 부른 순서 |
|---|---|---|---|
| ![첫 화면](docs/screens/1-home.png) | ![수유 카드](docs/screens/2-feed.png) | ![수유 모드](docs/screens/3-flip.png) | ![AI 순서와 수유실](docs/screens/4-order.png) |

화면 너비 375px(아이폰 SE 크기)에서 찍은 실제 화면입니다.

## 누가 언제 쓰나

- **전날 밤:** 아기와 나들이 갈 부모가 마지막 수유 시각과 간격을 넣고 코스를 짭니다. 수유실이 몇 층 어디인지 보고, 수유 20분 전 알림을 달력에 넣습니다.
- **나들이 날:** 아기를 안고 있으면 두 손이 없습니다. **폰을 엎어 놓으면 수유를 시작한 것으로 재고, 들면 끝납니다.** 실제로 먹인 시각과 걸린 시간에 맞춰 남은 코스를 바로 다시 짭니다. 다녀온 곳은 그대로 둡니다. 단추로도 똑같이 할 수 있습니다.
- **다음 나들이:** 짠 코스가 휴대폰에 남습니다. 첫 화면이 다음 수유까지 남은 시간을 알려 줍니다. 추천 장소는 매주 새 측정으로 바뀝니다.

## 자료를 이어 보니 보인 것

**AI가 부른 순서 그대로 다니면, 수유 130번 중 59번(45%)만 수유실 기록이 있는 곳에 있습니다.** 장소는 그대로 두고 순서만 바꾸면 77번이 됩니다(2026년 12월 27일 측정, 코스 89개). 한 주 전에는 144번 중 63번(44%)이었습니다.

- GenRank.com에는 AI가 장소를 부른 순서가 있고, 한국관광공사에는 수유실과 좌표가 있습니다. 둘을 이어야 셀 수 있는 숫자입니다.
- 세는 방법과 가정은 [src/lib/order.js](src/lib/order.js)와 사이트의 [사실 페이지](https://wegocan.vercel.app/facts/#order)에 있습니다. 머무는 시간을 달리 잡으면 숫자도 달라집니다.
- 아이·가족 나들이 질문에 AI가 한 답 348개 중 '수유실'을 말한 답은 9개입니다(10월 25일~12월 27일).

## 빈 결과, 느린 응답, 오류

**[안 될 때](https://wegocan.vercel.app/help/)** 페이지에서 "화면에서 보기"를 누르면 실제 화면에 안내를 띄워 볼 수 있습니다. 문구는 [src/lib/notices.mjs](src/lib/notices.mjs) 한 파일에 있습니다.

| 언제 | 화면에 나오는 말 | 띄우는 코드 | 화면에서 보기 |
|---|---|---|---|
| 응답이 4초 넘게 느림 | 연결이 느려요. 아래 예시 코스를 먼저 보세요. | [src/load-guard.js](src/load-guard.js) `slow` | [보기](https://wegocan.vercel.app/?try=slow) |
| 파일을 못 받음 | 시각을 바꾸는 기능을 불러오지 못했어요. + "다시 불러오기" | [src/load-guard.js](src/load-guard.js) `loadFail` | [보기](https://wegocan.vercel.app/?try=fail) |
| 인터넷이 끊김 | 인터넷이 끊겼어요. 지금 화면의 코스는 계속 쓸 수 있고… | [src/load-guard.js](src/load-guard.js) `offline` | [보기](https://wegocan.vercel.app/?try=offline) |
| 맞는 코스가 없음 | 이 조건으로는 코스를 만들지 못했어요 + "처음 코스 보기" | [src/lib/planview.mjs](src/lib/planview.mjs) `planHtml` | [보기](https://wegocan.vercel.app/baby/seoul/?try=empty) |
| 달력 서버가 실패하거나 12초 넘게 답이 없음 | 달력 파일을 만들지 못했어요. 잠시 뒤 다시 눌러 주세요. | [static/baby.js](static/baby.js) `#plan-ics` | [보기](https://wegocan.vercel.app/baby/seoul/?try=calendar) |

- 코스는 HTML에 들어 있어 어느 경우에도 예시 코스를 볼 수 있습니다. GenRank.com API는 빌드할 때만 부르므로, API가 멈춰도 사이트는 받아 둔 자료로 돌아갑니다.
- **굴러가기:** 응답이 느리면 연결 안내, 실패하면 "다시 시도" 단추, 빈 답이면 안내 문구가 나옵니다.
- **새 측정이 늦으면:** 측정일에서 사흘이 지나도 새 자료가 없으면 어느 주 자료인지 화면에 알립니다.
- **받는 쪽:** `npm run pull`은 받은 주를 파일로 저장해 건너뛰고, 없는 질문(404)은 표시한 뒤 이어서 받습니다.

## 코스를 짜는 방법

- 후보: 이번 주 AI 답에 나온 곳 가운데 유모차로 들어갈 수 있다는 기록이 있는 곳
- 수유: 간격보다 45분까지 당기거나 20분까지 늦춰, 수유실 기록이 있는 곳에 있을 때 먹이도록 순서와 머무는 시간을 맞춥니다.
- 계산은 [src/lib/plan.mjs](src/lib/plan.mjs) 하나에 있습니다. 첫 HTML, 브라우저, 달력 파일(`/api/alarm`)이 같은 파일을 써서 어긋나지 않습니다.
- 모든 지역 × 시각 × 간격 1,440가지에서 수유실을 놓친 코스는 없었습니다. 15분 일찍이나 늦게 먹여도 더 놓치지 않았습니다. 45분쯤 일찍 먹이면 그때 있던 곳에 수유실 기록이 없을 수 있고, 시각을 바꾸지 않고 그대로 적습니다. '꼭 가고 싶은 곳' 근처에 수유실이 없으면 맞추지 못할 수 있고, 그때는 화면에 그렇게 적습니다.
- 한계: 이동 시간은 직선거리로 어림합니다. 문 여는 시간과 쉬는 날은 확인하지 못합니다. 직접 가 본 기록이 아니라 공개된 기록입니다.

**AI 코스 굴러가기(`/roll/`)** 에서는 질문마다 AI 6곳이 추천한 코스를 유모차·휠체어·어르신 기준으로 통과(○), 일부 막힘(△), 막힘(×), 모름(?)으로 봅니다. 정보가 없으면 막힘이 아니라 모름입니다. 규칙은 [src/rules.json](src/rules.json)에 있습니다.

## 폰을 엎으면 수유 시작

- **판단:** 기울기(`deviceorientation`)로 화면이 바닥을 보는지 셉니다. 0.8초 넘게 엎혀 있으면 시작, 0.5초 넘게 들려 있으면 끝입니다. 시작과 끝의 기준을 떨어뜨려 흔들림에 반응하지 않습니다. [src/lib/feeding.mjs](src/lib/feeding.mjs)
- **화면이 꺼져도:** 시계를 돌리지 않고 시작한 시각을 적어 둡니다. 잠기거나 새로고침해도 이어집니다. [static/feed-mode.js](static/feed-mode.js)
- **언제 해도 뜻이 있게:** 나들이 날에는 다음 수유를 바꾸고, 평소 낮에는 방금 먹인 시각부터 세어 지금 나가는 코스를 짭니다. 밤에는 연습이라고 밝힙니다. 결과가 마음에 안 들면 되돌립니다.
- **센서가 없거나 허락하지 않으면** 그렇게 알리고 단추로 잽니다. 기울기와 잰 시간은 휴대폰 밖으로 보내지 않습니다.
- 센서 판단은 흉내 낸 기울기 값으로 검사했습니다. 실제 기기 확인 기록은 [docs/device.md](docs/device.md)에 적습니다.

## 화면 원칙

- **길이 곧 시간표:** 물결 길의 가로가 시각입니다. 번호는 장소, 노란 깃발은 수유, 유모차는 첫 수유까지(나들이 날에는 지금 시각까지) 굴러갑니다.
- **색은 뜻이 있을 때만:** 바탕은 종이색, 글자는 먹색. 노란색은 수유와 가장 중요한 말에, 초록·황토·빨강은 판정에만 씁니다. 그라데이션과 그림자를 쓰지 않습니다.
- **한 손으로:** 아이폰 SE 크기(375×667)에서 스크롤하지 않아도 고르는 칸, 결과, 물결 길이 다 보입니다. 단추 높이는 40px 이상입니다.
- **확인:** 화면 너비 320·360·375·390·430·768·1280px에서 잘림과 가로 스크롤을 자동으로 검사하고, WCAG 2.1 AA 자동 검사(axe)를 통과합니다. 움직임 줄이기 설정을 따릅니다.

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

## 따로 열리는 주소

빌드가 [src/render.js](src/render.js)의 `renderSite()`와 [src/baby.js](src/baby.js)의 `renderBaby()`에서 주소마다 `index.html`을 하나씩 만듭니다. 모두 정적 HTML이고, 제목·설명·공유 그림이 페이지마다 다릅니다. 전체 목록은 [sitemap.xml](https://wegocan.vercel.app/sitemap.xml)에 있습니다.

| 주소 | 내용 | 예 |
|---|---|---|
| `/baby/{지역}/` | 지역별 수유 시간 코스와 수유실 위치 (8곳) | [/baby/busan/](https://wegocan.vercel.app/baby/busan/) |
| `/q/{질문}/` | 질문별 AI 6곳 비교 (49개) | [/q/attractions-families-ko/](https://wegocan.vercel.app/q/attractions-families-ko/) |
| `/p/{장소}/` | 장소별 판정과 근거, 추천한 AI | 첫 화면의 장소 이름을 누르면 열립니다 |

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
| 비슷한 작품과 겹치지 않게 수유 시간 코스를 더하기로 정함 | Claude: 기능 제안, 규칙과 계산 |
| 수유 시간 코스를 아이폰 SE3로 쓰며 녹화함. 여기서 문제 4개가 드러남 | Claude: 녹화를 장면별로 보고 원인을 찾아 고침 |
| 폰을 엎으면 수유 시작을 아이폰 SE3에서 해 보고, 엎으면 시작하고 들면 끝나는 것을 확인함 | Claude: 기능 제안, 판단 규칙과 화면 개발 |
| 자기 PC에서 12월 27일 측정 자료를 받음 | Claude: 새 이름 118개를 읽고 이름만 같은 다른 곳 9개를 뺌, 유모차 대여를 잘못 읽던 규칙과 먹인 시각을 코스에 맞춰 바꿔 적던 문제를 고침 |
| 1차 심사평을 보고 개편을 맡김 | Claude: 수유 시간 코스를 첫 화면으로, 먹인 시각 반영, AI 순서 분석 |
| 두 번째 심사평을 보고 다음에 할 일을 고름(안정성 되돌리기, 폰 엎기) | Claude: 폰을 엎으면 수유 시작하는 기능 제안과 구현 |
| | Claude: 자동 테스트 작성과 실행([테스트 케이스](docs/test-cases.md)), 화면 크기 7종 점검 |

아직 하지 않은 일: 실기기 확인의 나머지 항목(docs/device.md), 장소 직접 확인(data/human/checks.json). 하면 이 표에 옮깁니다.

이 표는 실제로 한 일만 적습니다. 아직 하지 않은 일은 채우지 않습니다.

## 구조

```
scripts/   pull-genrank, pull-access (받기) · derive (가공) · build (정적 사이트)
src/lib/   extract(답에서 필요한 것만) · match(이름 맞추기) · judge(판정) · derive · html · plan(수유 시간 코스 계산) · planview(그 결과 화면) · order(AI가 부른 순서 분석) · feeding(폰 엎기 판단) · baby(지역별 장소)
src/       render.js(페이지) · og.js(공유 그림) · rules.json(판정 규칙)
src/templates/index.html  코스 굴러가기 화면 틀(AI Studio 디자인)
static/    baby.js(첫 화면과 지역별 코스) · feed-mode.js(수유 모드) · game.js(코스 굴러가기) · wave.js(맨 위 물결 도로) · style.css · fonts/(Pretendard, OFL)
data/raw/  받은 자료 · data/human/ 사람이 직접 확인한 기록
tests/     node:test
```

출처: GenRank.com · 한국관광공사 무장애 여행 정보(공공데이터포털, 이용허락범위 제한 없음)
