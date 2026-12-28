// 빈 결과, 느린 응답, 오류를 화면에서 알리는 문구를 한곳에 모았습니다.
// 첫 화면(src/load-guard.js), 코스 화면(static/baby.js), 빈 결과(planview.mjs), "안 될 때" 페이지(/help/)가 같은 문구를 씁니다.
export const NOTICES = {
  slow: '연결이 느려요. 아래 예시 코스를 먼저 보세요. 다 받으면 시각을 바꿀 수 있어요.',
  fail: '시각을 바꾸는 기능을 불러오지 못했어요. 아래 예시 코스는 그대로 볼 수 있어요.',
  offline: '인터넷이 끊겼어요. 지금 화면의 코스는 계속 쓸 수 있고, 달력에 넣기만 잠시 안 돼요.',
  empty: '이 조건으로는 코스를 만들지 못했어요',
  emptyHelp: '뺀 장소가 많거나 시간이 짧아요. 처음 코스로 되돌리거나 시간을 늘려 보세요.',
  calendarSlow: '달력 파일을 만들고 있어요. 연결이 느리면 조금 걸려요.',
  calendarFail: '달력 파일을 만들지 못했어요. 잠시 뒤 다시 눌러 주세요. 코스는 그대로 있어요.',
  calendarOffline: '인터넷이 끊겨 달력 파일을 못 만들었어요. 연결되면 다시 눌러 주세요.',
};

export const SLOW_MS = 4000; // 이만큼 기다려도 화면 동작 파일이 안 오면 느리다고 알립니다
export const CALENDAR_SLOW_MS = 1200;
export const CALENDAR_LIMIT_MS = 12000; // 이보다 오래 걸리면 실패로 보고 알립니다

export const staleText = (month, day, week) => `${month}월 ${day}일 측정을 아직 받지 못했어요. 지금 코스는 ${week} 자료로 짠 거예요.`;

// /help/ 표. see는 그 안내를 실제 화면에 띄워 보는 주소입니다.
export const HELP = [
  { when: '연결이 느릴 때', how: `화면 동작 파일이 ${SLOW_MS / 1000}초 넘게 안 오면`, says: NOTICES.slow, next: '예시 코스를 먼저 봅니다. 다 받으면 안내가 사라집니다.', see: '/?try=slow' },
  { when: '파일을 못 받았을 때', how: '서버 오류나 막힌 연결로 실패하면', says: NOTICES.fail, next: '"다시 불러오기"를 누릅니다.', see: '/?try=fail' },
  { when: '인터넷이 끊겼을 때', how: '보는 중에 연결이 끊기면', says: NOTICES.offline, next: '코스는 계속 씁니다. 다시 연결되면 안내가 사라집니다.', see: '/?try=offline' },
  { when: '맞는 코스가 없을 때', how: '고른 조건으로 이을 장소가 없으면', says: `${NOTICES.empty}. ${NOTICES.emptyHelp}`, next: '"처음 코스 보기"를 누르거나 시간을 늘립니다.', see: '/baby/seoul/?try=empty' },
  { when: '달력을 못 만들었을 때', how: `서버가 실패하거나 ${CALENDAR_LIMIT_MS / 1000}초 넘게 답이 없으면`, says: NOTICES.calendarFail, next: '다시 누릅니다. 짠 코스는 그대로 있습니다.', see: '/baby/seoul/?try=calendar' },
];
