/* ==========================================================================
   우리 같이 갈 수 있나요? — 바닐라 JavaScript (game.js)
   window.SITE_DATA를 읽어 일행·질문·AI 변경, 도로 굴러가기 애니메이션,
   /data/q/{slug}.json 불러오기, 4가지 다음 할 일을 처리합니다.
   ========================================================================== */

(function () {
  'use strict';

  var VERDICT_META = {
    pass: {
      symbol: '○',
      label: '통과',
      shortDesc: '들어가는 길에 걸림이 없다는 기록이 있음',
      className: 'verdict-pass',
      markerClass: 'milestone-marker--pass'
    },
    partial: {
      symbol: '△',
      label: '일부 막힘',
      shortDesc: '일부 구간이 어렵다는 기록이 있음',
      className: 'verdict-partial',
      markerClass: 'milestone-marker--partial'
    },
    blocked: {
      symbol: '×',
      label: '막힘',
      shortDesc: '들어가기 어렵다는 기록이 있음',
      className: 'verdict-blocked',
      markerClass: 'milestone-marker--blocked'
    },
    unknown: {
      symbol: '?',
      label: '모름',
      shortDesc: '무장애 정보에 기록이 없음',
      className: 'verdict-unknown',
      markerClass: 'milestone-marker--unknown'
    }
  };

  var COMPANION_META = {
    baby: {
      label: '아기와 함께',
      inquiry: '아기랑 유모차로 가려고 하는데 계단 없이 들어갈 수 있나요? 수유실이나 기저귀 교환대가 있나요?'
    },
    wheelchair: {
      label: '휠체어',
      inquiry: '휠체어로 방문하려고 하는데 입구에 계단이나 턱이 없나요? 장애인 화장실과 엘리베이터가 있나요?'
    },
    elder: {
      label: '어르신',
      inquiry: '걷기 힘드신 어르신과 가려고 하는데 계단 없이 이동할 수 있나요? 중간에 앉아 쉴 곳이나 휠체어 대여가 되나요?'
    }
  };

  var BABY_DEFAULT_CHECKS = [
    { key: 'strollerRent', label: '유모차 대여' },
    { key: 'lactation', label: '수유실' },
    { key: 'diaper', label: '기저귀 교환대' },
    { key: 'babyChair', label: '유아 의자' },
    { key: 'elevator', label: '엘리베이터' }
  ];

  var SVG_NS = 'http://www.w3.org/2000/svg';

  /* ---------- 유틸리티 ---------- */

  function prefersReducedMotion() {
    return (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function formatKoreanDate(isoDate) {
    if (!isoDate || typeof isoDate !== 'string') return '';
    var parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    return parts[0] + '년 ' + parseInt(parts[1], 10) + '월 ' + parseInt(parts[2], 10) + '일';
  }

  function formatMonthDay(isoDate) {
    if (!isoDate || typeof isoDate !== 'string') return '';
    var parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    return parseInt(parts[1], 10) + '월 ' + parseInt(parts[2], 10) + '일';
  }

  function safeUrl(url) {
    if (typeof url !== 'string') return '#';
    if (url.indexOf('https://') === 0 || url.indexOf('http://') === 0 || url.indexOf('/') === 0) {
      return url;
    }
    return '#';
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof text === 'string') node.textContent = text;
    return node;
  }

  function clearChildren(node) {
    while (node && node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        node.setAttribute(k, String(attrs[k]));
      });
    }
    return node;
  }

  /* 일행별 32px 도로 위 선 그림 SVG 생성 */
  function createRiderSvg(companion) {
    var svg = svgEl('svg', {
      viewBox: '0 0 32 32',
      width: '24',
      height: '24',
      class: 'road-rider-svg',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true'
    });

    if (companion === 'wheelchair') {
      /* 휠체어 */
      svg.appendChild(svgEl('circle', { cx: '13', cy: '7', r: '2.5' }));
      svg.appendChild(svgEl('path', { d: 'M13 10.5v7h7l2.5 6h2' }));
      svg.appendChild(svgEl('path', { d: 'M13 14h5.5' }));
      var wheelBig = svgEl('g', { class: 'rider-wheel' });
      wheelBig.appendChild(svgEl('circle', { cx: '12.5', cy: '21.5', r: '5.5' }));
      wheelBig.appendChild(svgEl('line', { x1: '12.5', y1: '16', x2: '12.5', y2: '27' }));
      wheelBig.appendChild(svgEl('line', { x1: '7', y1: '21.5', x2: '18', y2: '21.5' }));
      svg.appendChild(wheelBig);

      var wheelSmall = svgEl('g', { class: 'rider-wheel' });
      wheelSmall.appendChild(svgEl('circle', { cx: '23', cy: '25', r: '2' }));
      svg.appendChild(wheelSmall);
      return svg;
    }

    if (companion === 'elder') {
      /* 지팡이를 든 어르신 */
      svg.appendChild(svgEl('circle', { cx: '13', cy: '7', r: '2.6' }));
      svg.appendChild(svgEl('path', { d: 'M12.5 10.5c1.5 1.8 2 4.5 1.5 7.5' }));
      svg.appendChild(svgEl('path', { d: 'M14 18l-3.5 8' }));
      svg.appendChild(svgEl('path', { d: 'M14 18l3 8' }));
      svg.appendChild(svgEl('path', { d: 'M13.5 13l5.5 2.5' }));
      var caneGroup = svgEl('g', { class: 'rider-cane' });
      caneGroup.appendChild(svgEl('path', { d: 'M19.5 15.5c1.6 0 2.5 1 2.5 2.2V26' }));
      svg.appendChild(caneGroup);
      return svg;
    }

    /* 기본: 아기와 함께 (유모차를 미는 사람) */
    svg.appendChild(svgEl('circle', { cx: '8.5', cy: '7.5', r: '2.4' }));
    svg.appendChild(svgEl('path', { d: 'M8.5 10.5v7.5l-2.5 7.5' }));
    svg.appendChild(svgEl('path', { d: 'M8.5 18l3 7.5' }));
    svg.appendChild(svgEl('path', { d: 'M8.5 13l5.5 1.5' }));
    /* 유모차 본체 */
    svg.appendChild(svgEl('path', { d: 'M14 14.5h11.5l-1.5 6.5h-8.5z' }));
    svg.appendChild(svgEl('path', { d: 'M18.5 14.5c0-3 2.3-4.5 5-4.5' }));
    /* 회전하는 유모차 바퀴 2개 */
    var w1 = svgEl('g', { class: 'rider-wheel' });
    w1.appendChild(svgEl('circle', { cx: '17', cy: '24.5', r: '2.4' }));
    w1.appendChild(svgEl('line', { x1: '17', y1: '22.1', x2: '17', y2: '26.9' }));
    svg.appendChild(w1);

    var w2 = svgEl('g', { class: 'rider-wheel' });
    w2.appendChild(svgEl('circle', { cx: '23.5', cy: '24.5', r: '2.4' }));
    w2.appendChild(svgEl('line', { x1: '23.5', y1: '22.1', x2: '23.5', y2: '26.9' }));
    svg.appendChild(w2);

    return svg;
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).catch(function () {
        return fallbackCopy(text);
      });
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        resolve();
      } catch (err) {
        reject(err);
      }
    });
  }

  function downloadNextSundayIcs(nextWeekIso) {
    var cleanDate = (nextWeekIso || '2026-12-27').replace(/-/g, '');
    var stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//CanWeGoTogether//GenRank//KO',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      'UID:can-we-go-weekly-' + cleanDate + '@genrank.com',
      'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + cleanDate,
      'RRULE:FREQ=WEEKLY;BYDAY=SU',
      'SUMMARY:우리 같이 갈 수 있나요? 주간 측정 확인',
      'DESCRIPTION:매주 일요일 GenRank.com 새 측정과 한국관광공사 무장애 여행 정보 대조 결과를 확인합니다.',
      'END:VEVENT',
      'END:VCALENDAR'
    ];
    var blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'can-we-go-weekly-' + cleanDate + '.ics';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function hasRecordOf(place) {
    return Boolean(place && Array.isArray(place.baby) && place.baby.length);
  }

  var UNKNOWN_WITH_RECORD = '시설 기록은 있지만 들어갈 수 있는지는 알 수 없음';

  /* 통과지만 들어가는 길 기록이 없는 곳: 무엇을 보고 통과로 했는지 그대로 적음 */
  var PASS_WITHOUT_ROUTE = {
    baby: '유모차 대여 기록이 있음. 들어가는 길 기록은 없음',
    elder: '엘리베이터 기록이 있음. 들어가는 길 기록은 없음'
  };

  function verdictNote(place, companion, rec) {
    if (rec.verdict === 'unknown' && hasRecordOf(place)) return UNKNOWN_WITH_RECORD;
    if (rec.verdict === 'pass' && PASS_WITHOUT_ROUTE[companion] &&
        !rec.reasons.some(function (r) { return /^출입 경로:/.test(r.text); })) {
      return PASS_WITHOUT_ROUTE[companion];
    }
    return VERDICT_META[rec.verdict].shortDesc;
  }

  function getVerdictRecord(place, companion) {
    if (!place || !place.verdicts || !place.verdicts[companion]) {
      return {
        verdict: 'unknown',
        reasons: [{ ok: null, text: '무장애 정보에 이 장소의 기록이 없습니다' }]
      };
    }
    var rec = place.verdicts[companion];
    var raw = rec.verdict === 'block' ? 'blocked' : rec.verdict; /* 빌드 데이터는 block으로 씀 */
    var key = VERDICT_META[raw] ? raw : 'unknown';
    return {
      verdict: key,
      reasons: Array.isArray(rec.reasons) && rec.reasons.length
        ? rec.reasons
        : [{ ok: null, text: '무장애 정보에 이 장소의 기록이 없습니다' }]
    };
  }

  function getBabyChecklist(place) {
    if (!place || !Array.isArray(place.baby) || place.baby.length === 0) {
      /* 무장애 정보에 기록 자체가 없는 곳은 다섯 줄 대신 한 줄로 */
      return [{ key: 'none', label: '아기 시설', ok: false }];
    }
    return place.baby;
  }

  /* ==========================================================================
     1. 메인 페이지 (index.html): 코스 굴러가기
     ========================================================================== */
  function initCoursePage() {
    var root = document.getElementById('course-app');
    if (!root || !window.SITE_DATA) return;

    var siteData = window.SITE_DATA;
    /* 다음 측정일(일요일)에서 사흘이 지나도 새 자료가 없으면 지난 자료 안내를 띄움 */
    if (siteData.nextWeek && Date.now() > Date.parse(siteData.nextWeek + 'T00:00:00+09:00') + 3 * 864e5) {
      siteData.stale = true;
    }
    var questionCache = {};
    if (siteData.current && siteData.current.slug) {
      questionCache[siteData.current.slug] = siteData.current;
    }

    var state = {
      companion: root.getAttribute('data-party') || 'baby',
      current: siteData.current,
      modelId: root.getAttribute('data-model') || (siteData.models && siteData.models[0] && siteData.models[0].id) || '',
      passOnlyMode: false,
      isRolling: false,
      isPausedBlocked: false,
      isComplete: false,
      activeIndex: -1,
      fetchErrorSlug: null,
      timers: []
    };

    /* DOM 참조 */
    var liveRegion = document.getElementById('course-live-region');
    var staleNotice = document.getElementById('notice-stale');
    var slowNotice = document.getElementById('notice-slow');
    var errorPanel = document.getElementById('state-error');
    var retryBtn = document.getElementById('btn-retry-fetch');
    var emptyPanel = document.getElementById('state-empty');

    var companionButtons = root.querySelectorAll('[data-companion]');
    var questionButtons = root.querySelectorAll('[data-question-slug]');
    var aiTabList = document.getElementById('ai-tablist');
    var aiTabs = root.querySelectorAll('[data-model-id]');

    var courseHeadingEl = document.getElementById('course-toolbar-title');
    var questionCompareLink = document.getElementById('link-question-compare');
    var roadStage = document.getElementById('road-stage');
    var roadTrack = document.getElementById('road-track');
    var roadRider = document.getElementById('road-rider');
    var roadRiderInner = document.getElementById('road-rider-inner');
    var stopListEl = document.getElementById('stop-list');

    var summarySection = document.getElementById('course-summary');
    var summaryTextEl = document.getElementById('course-summary-text');
    var summarySubEl = document.getElementById('course-summary-sub');
    var summaryResetBtn = document.getElementById('btn-reset-roll');
    var exitPassOnlyBtn = document.getElementById('btn-exit-pass-only');

    var askPanel = document.getElementById('ask-panel');
    var askCloseBtn = document.getElementById('btn-close-ask');
    var askScriptText = document.getElementById('ask-script-text');
    var askCopyBtn = document.getElementById('btn-copy-script');
    var askCopyFeedback = document.getElementById('ask-copy-feedback');
    var askPlaceList = document.getElementById('ask-place-list');

    var stickyBar = document.getElementById('sticky-bar');
    var stickyRollWrap = document.getElementById('sticky-roll-wrap');
    var rollBtn = document.getElementById('btn-roll');
    var stickyStatusLine = document.getElementById('sticky-status-line');
    var stickyActionsWrap = document.getElementById('sticky-actions-wrap');
    var stickyFeedback = document.getElementById('sticky-feedback');

    var btnPassOnly = document.getElementById('btn-action-pass-only');
    var btnAskUnknown = document.getElementById('btn-action-ask');
    var btnShareCourse = document.getElementById('btn-action-share');
    var btnAddCalendar = document.getElementById('btn-action-calendar');

    function announce(message) {
      if (!liveRegion) return;
      liveRegion.textContent = '';
      setTimeout(function () {
        liveRegion.textContent = message;
      }, 30);
    }

    function clearTimers() {
      state.timers.forEach(function (id) {
        clearTimeout(id);
      });
      state.timers = [];
    }

    function schedule(fn, delay) {
      var id = setTimeout(fn, delay);
      state.timers.push(id);
      return id;
    }

    function getModelName(modelId) {
      var list = siteData.models || [];
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === modelId) return list[i].name;
      }
      var answers = (state.current && state.current.answers) || [];
      for (var j = 0; j < answers.length; j++) {
        if (answers[j].model === modelId && answers[j].modelName) {
          return answers[j].modelName;
        }
      }
      return modelId;
    }

    function getActivePlaces() {
      var current = state.current;
      if (!current || !current.places) return [];
      var placesMap = current.places;
      var answers = current.answers || [];

      if (state.passOnlyMode) {
        var seen = {};
        var passed = [];
        answers.forEach(function (ans) {
          (ans.places || []).forEach(function (key) {
            if (seen[key]) return;
            var p = placesMap[key];
            if (!p) return;
            var rec = getVerdictRecord(p, state.companion);
            if (rec.verdict === 'pass') {
              seen[key] = true;
              passed.push(p);
            }
          });
        });
        return passed.slice(0, 8);
      }

      var matchedAnswer = null;
      for (var i = 0; i < answers.length; i++) {
        if (answers[i].model === state.modelId) {
          matchedAnswer = answers[i];
          break;
        }
      }
      if (!matchedAnswer || !Array.isArray(matchedAnswer.places)) {
        return [];
      }

      var list = [];
      matchedAnswer.places.slice(0, 8).forEach(function (key) {
        if (placesMap[key]) {
          list.push(placesMap[key]);
        }
      });
      return list;
    }

    function updateRiderGraphic() {
      document.dispatchEvent(new CustomEvent('wegocan:companion', { detail: { companion: state.companion } }));
      if (!roadRiderInner) return;
      var oldSvg = roadRiderInner.querySelector('svg.road-rider-svg');
      if (oldSvg) oldSvg.remove();
      roadRiderInner.appendChild(createRiderSvg(state.companion));
    }

    function setRiderPositionToIndex(idx, instant) {
      document.dispatchEvent(new CustomEvent('wegocan:progress', { detail: { index: idx, total: stopListEl ? stopListEl.querySelectorAll('.stop-item').length : 0 } }));
      if (!roadRider || !stopListEl || !roadStage) return;
      var items = stopListEl.querySelectorAll('.stop-item');
      if (!items.length) return;

      var targetIdx = idx < 0 ? 0 : Math.min(idx, items.length - 1);
      var marker = items[targetIdx].querySelector('.milestone-marker');
      if (!marker) return;

      var stageRect = roadStage.getBoundingClientRect();
      var markerRect = marker.getBoundingClientRect();
      var y = markerRect.top - stageRect.top + (markerRect.height - 32) / 2;

      if (instant || prefersReducedMotion()) {
        roadRider.style.transition = 'none';
        roadRider.style.transform = 'translateY(' + Math.round(y) + 'px)';
        /* 리플로우 후 트랜지션 복구 */
        void roadRider.offsetHeight;
        roadRider.style.transition = '';
      } else {
        roadRider.style.transform = 'translateY(' + Math.round(y) + 'px)';
      }
    }

    function updateStaleNotice() {
      if (!staleNotice) return;
      var currentWeek = (state.current && state.current.week) || siteData.week;
      var isStale = Boolean(siteData.stale || (siteData.week && currentWeek && currentWeek !== siteData.week));
      if (isStale) {
        staleNotice.textContent =
          formatMonthDay(siteData.nextWeek) +
          ' 측정을 아직 받지 못했어요. 지금 보이는 건 ' +
          formatMonthDay(currentWeek) +
          ' 자료예요.';
        staleNotice.hidden = false;
      } else {
        staleNotice.hidden = true;
      }
    }

    function updateStickyBar(places) {
      if (!stickyBar) return;

      if (!places.length) {
        stickyRollWrap.hidden = false;
        stickyActionsWrap.hidden = true;
        rollBtn.disabled = true;
        rollBtn.textContent = '굴러갈 장소가 없어요';
        rollBtn.setAttribute('aria-label', '굴러갈 장소가 없습니다');
        stickyStatusLine.textContent = '';
        document.body.classList.remove('course-done');
        return;
      }

      if (state.isComplete) {
        stickyRollWrap.hidden = true;
        stickyActionsWrap.hidden = false;
        document.body.classList.add('course-done');
        return;
      }

      stickyRollWrap.hidden = false;
      stickyActionsWrap.hidden = true;
      document.body.classList.remove('course-done');
      rollBtn.disabled = false;

      if (state.isPausedBlocked) {
        var remain = places.length - (state.activeIndex + 1);
        rollBtn.textContent = remain > 0 ? '이어서 굴러가기 (' + remain + '곳 남음)' : '끝까지 확인하기';
        rollBtn.setAttribute('aria-label', '막힌 정류장을 지나 이어서 굴러가기');
        stickyStatusLine.textContent = '막힘 구간에서 멈췄어요. 다시 누르면 이어 갑니다.';
      } else if (state.isRolling) {
        rollBtn.textContent = '잠시 멈추기';
        rollBtn.setAttribute('aria-label', '코스 굴러가기 잠시 멈추기');
        stickyStatusLine.textContent =
          (state.activeIndex + 1) + ' / ' + places.length + '번째 정류장 확인 중';
      } else {
        rollBtn.textContent = '굴러가기';
        rollBtn.setAttribute('aria-label', '선택한 코스를 처음부터 굴러가기');
        stickyStatusLine.textContent = '';
      }
    }

    function renderSummary(places) {
      if (!summarySection || !summaryTextEl || !summarySubEl) return;
      if (!places.length) {
        summarySection.hidden = true;
        return;
      }
      summarySection.hidden = false;

      var counts = { pass: 0, partial: 0, blocked: 0, unknown: 0 };
      places.forEach(function (p) {
        var v = getVerdictRecord(p, state.companion).verdict;
        counts[v] = (counts[v] || 0) + 1;
      });

      var sourceLabel = state.passOnlyMode
        ? '통과한 곳만 다시 묶은 코스'
        : getModelName(state.modelId) + '의 추천';
      var companionLabel = COMPANION_META[state.companion].label;

      clearChildren(summaryTextEl);
      summaryTextEl.appendChild(
        document.createTextNode(sourceLabel + ' ' + places.length + '곳, ' + companionLabel + ' ')
      );

      var countsWrap = el('span', 'summary-counts');
      [
        ['pass', '○', counts.pass, '통과'],
        ['partial', '△', counts.partial, '일부 막힘'],
        ['blocked', '×', counts.blocked, '막힘'],
        ['unknown', '?', counts.unknown, '모름']
      ].forEach(function (entry) {
        var span = el('span', 'verdict-' + entry[0], entry[1] + entry[2]);
        span.setAttribute('aria-label', entry[3] + ' ' + entry[2] + '곳');
        countsWrap.appendChild(span);
      });
      summaryTextEl.appendChild(countsWrap);

      if (counts.unknown > 0) {
        clearChildren(summarySubEl);
        summarySubEl.appendChild(document.createTextNode('모름 ' + counts.unknown + '곳은 '));
        summarySubEl.appendChild(el('mark', 'hl', '막힌 게 아니라 아직 기록이 부족한 곳'));
        summarySubEl.appendChild(document.createTextNode('이에요. 가기 전에 전화로 물어보세요.'));
      } else if (counts.blocked > 0) {
        summarySubEl.textContent =
          '막힘 기록이 있는 곳(' + counts.blocked + '곳)이 있어요. 출발 전에 다른 코스를 함께 살펴보세요.';
      } else {
        summarySubEl.textContent =
          '추천된 모든 장소에 대한 무장애 기록을 확인했어요.';
      }

      if (exitPassOnlyBtn) {
        exitPassOnlyBtn.hidden = !state.passOnlyMode;
      }
    }

    function renderAskPanel(places) {
      if (!askPanel || !askPlaceList || !askScriptText) return;
      askScriptText.textContent = COMPANION_META[state.companion].inquiry;

      var unknowns = places.filter(function (p) {
        return getVerdictRecord(p, state.companion).verdict === 'unknown';
      });

      clearChildren(askPlaceList);

      if (!unknowns.length) {
        var emptyLi = el('li', 'ask-place-item');
        emptyLi.appendChild(
          el('span', '', '지금 코스에는 ? 모름인 곳이 없어요. 아래 질문 문장은 다른 곳에 전화할 때도 복사해 쓸 수 있어요.')
        );
        askPlaceList.appendChild(emptyLi);
        return;
      }

      unknowns.forEach(function (p) {
        var li = el('li', 'ask-place-item');
        var nameLink = el('a', '', p.name);
        nameLink.href = '/p/' + encodeURIComponent(p.key) + '/';
        li.appendChild(nameLink);

        if (p.tel) {
          var telLink = el('a', '', p.tel);
          telLink.href = 'tel:' + p.tel.replace(/[^0-9+]/g, '');
          telLink.setAttribute('aria-label', p.name + ' 전화번호 ' + p.tel);
          li.appendChild(telLink);
        } else {
          li.appendChild(el('span', 'verdict-unknown', '전화번호 기록 없음'));
        }
        askPlaceList.appendChild(li);
      });
    }

    /* 지금 고른 질문·일행·AI를 주소에 남겨 공유하거나 새로고침해도 같은 화면이 열리게 함 */
    function stateUrl(forShare) {
      var u = new URL(window.location.href);
      u.search = '';
      u.hash = '';
      if (state.current && state.current.slug && state.current.slug !== root.getAttribute('data-question')) {
        u.searchParams.set('q', state.current.slug);
      }
      if (state.companion !== 'baby') u.searchParams.set('party', state.companion);
      if (state.modelId && state.modelId !== root.getAttribute('data-model')) u.searchParams.set('ai', state.modelId);
      if (state.passOnlyMode) u.searchParams.set('mode', 'pass');
      /* 공유받은 사람은 굴러가기를 마친 결과 화면부터 봄 */
      if (forShare) u.searchParams.set('view', 'result');
      return u.toString();
    }

    function syncUrl() {
      if (window.history && typeof window.history.replaceState === 'function') {
        try { window.history.replaceState(null, '', stateUrl()); } catch (e) { /* 무시 */ }
      }
    }

    function buildAskLine(place) {
      var p = el('p', 'stop-ask');
      p.appendChild(el('span', 'stop-ask-label', '가기 전에 물어보기'));
      if (place.tel) {
        var tel = el('a', 'stop-ask-tel', place.tel);
        tel.href = 'tel:' + place.tel.replace(/[^0-9+]/g, '');
        tel.setAttribute('aria-label', place.name + '에 전화하기 ' + place.tel);
        p.appendChild(tel);
      } else {
        p.appendChild(el('span', 'stop-ask-none', '전화번호 기록 없음'));
      }
      var btn = el('button', 'stop-ask-copy', '물어볼 문장 복사');
      btn.type = 'button';
      btn.setAttribute('data-ask-copy', '');
      p.appendChild(btn);
      return p;
    }

    /* 공유 브리핑: 링크를 누르지 않아도 단톡방 글만으로 결과를 알 수 있게 */

    function shortText(t, n) {
      t = String(t || '').replace(/\s+/g, ' ').trim();
      return t.length > n ? t.slice(0, n - 1) + '…' : t;
    }

    /* 모름에는 두 가지가 있음: 기록이 아예 없는 곳, 시설 기록만 있고 들어가는 길을 모르는 곳 */
    function unknownNote(p) {
      if (!hasRecordOf(p)) return '기록 없음';
      var reasons = getVerdictRecord(p, state.companion).reasons;
      var route = reasons.filter(function (r) { return /^출입 경로:/.test(r.text); })[0];
      if (route) return shortText(route.text.replace(/^[^:]+:\s*/, ''), 30);
      var labels = reasons
        .map(function (r) { return (/^([^:]{1,12}):/.exec(r.text) || [])[1]; })
        .filter(function (x, i, arr) { return x && arr.indexOf(x) === i; });
      return labels.length ? labels.join('·') + ' 기록만 있고 들어가는 길은 기록 없음' : '들어가는 길 기록 없음';
    }

    function placeNote(p, v) {
      if (v === 'unknown') {
        return unknownNote(p) + (p.tel ? ', 전화 ' + p.tel : ', 가기 전에 확인');
      }
      if (state.companion === 'baby' && Array.isArray(p.baby)) {
        var ok = p.baby.filter(function (c) { return c.ok; }).map(function (c) { return c.label; });
        if (ok.length) return ok.join('·') + ' 있음';
      }
      var rec = getVerdictRecord(p, state.companion);
      var r = rec.reasons && rec.reasons[0];
      return r ? shortText(r.text.replace(/^[^:]+:\s*/, ''), 30) : '';
    }

    function buildShareText(places) {
      var groups = { pass: [], partial: [], blocked: [], unknown: [] };
      places.forEach(function (p) {
        groups[getVerdictRecord(p, state.companion).verdict].push(p);
      });
      var n = places.length;
      var source = state.passOnlyMode ? 'AI 6곳 추천 중 통과한 곳만 다시 묶은 코스' : getModelName(state.modelId) + '의 추천 코스';
      var week = (state.current && state.current.week) || siteData.week;

      var headline;
      if (groups.blocked.length) {
        headline = n + '곳 중 ' + groups.blocked.length + '곳은 들어가기 어렵다는 기록이 있어요. 그곳은 빼고 가는 게 좋아요.';
      } else if (groups.unknown.length === n) {
        headline = n + '곳 모두 기록이 없거나 부족해요. 가기 전에 전화로 확인해야 해요.';
      } else if (groups.unknown.length) {
        headline = n + '곳 중 ' + (n - groups.unknown.length) + '곳은 기록으로 확인되고, ' + groups.unknown.length + '곳은 기록이 없거나 부족해 가기 전에 물어봐야 해요.';
      } else if (groups.partial.length) {
        headline = n + '곳 모두 기록이 있지만 ' + groups.partial.length + '곳은 일부 구간이 어려워요.';
      } else {
        headline = n + '곳 모두 기록으로 통과예요.';
      }

      var out = [
        '[우리 같이 갈 수 있나요? 나들이 브리핑]',
        '',
        '질문: ' + ((state.current && state.current.text) || ''),
        '일행: ' + COMPANION_META[state.companion].label,
        '코스: ' + source + ' ' + n + '곳',
        '',
        '요약: ' + headline
      ];
      if (state.companion === 'baby') {
        var lact = places.filter(function (p) {
          return (p.baby || []).some(function (c) { return c.key === 'lactation' && c.ok; });
        }).length;
        out.push('수유실 기록이 있는 곳은 ' + lact + '곳이에요.');
      }

      [
        ['pass', '○ 통과'],
        ['partial', '△ 일부 막힘'],
        ['blocked', '× 막힘'],
        ['unknown', '? 확인 필요']
      ].forEach(function (g2) {
        var list = groups[g2[0]];
        if (!list.length) return;
        out.push('');
        out.push(g2[1] + ' ' + list.length + '곳');
        list.forEach(function (p) {
          var note = placeNote(p, g2[0]);
          out.push('- ' + p.name + (note ? ' (' + note + ')' : ''));
        });
      });

      out.push('');
      out.push('기준: 한국관광공사 무장애 여행 정보, AI 추천은 GenRank.com ' + formatKoreanDate(week) + ' 측정');
      out.push('장소별 기록과 다른 AI의 추천은 링크에서 볼 수 있어요.');
      return out.join('\n');
    }

    function renderCourse() {
      clearTimers();
      /* 공유 화면에서 위로 올렸던 요약을 원래 자리(길 끝)로 */
      if (summarySection && roadStage && roadStage.nextElementSibling !== summarySection) {
        roadStage.parentNode.insertBefore(summarySection, roadStage.nextSibling);
      }
      state.isRolling = false;
      state.isPausedBlocked = false;
      state.isComplete = false;
      state.activeIndex = -1;

      if (roadRider) {
        roadRider.classList.remove('is-rolling', 'anim-partial', 'anim-unknown');
      }
      if (stickyFeedback) {
        stickyFeedback.hidden = true;
        stickyFeedback.textContent = '';
      }
      if (askPanel) {
        askPanel.hidden = true;
      }

      /* 일행 버튼 상태 동기화 */
      companionButtons.forEach(function (btn) {
        var active = btn.getAttribute('data-companion') === state.companion;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      /* 질문 칩 상태 동기화 */
      var currentSlug = state.current && state.current.slug;
      questionButtons.forEach(function (btn) {
        var active = btn.getAttribute('data-question-slug') === currentSlug;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      /* 이 질문에 답이 없는 AI는 탭을 끄고, 고른 AI가 없으면 답이 있는 첫 AI로 옮김 */
      var answered = {};
      ((state.current && state.current.answers) || []).forEach(function (ans) {
        answered[ans.model] = true;
      });
      if (!answered[state.modelId]) {
        var firstAns = state.current && state.current.answers && state.current.answers[0];
        if (firstAns) state.modelId = firstAns.model;
      }
      aiTabs.forEach(function (tab) {
        var has = Boolean(answered[tab.getAttribute('data-model-id')]);
        tab.disabled = !has;
        tab.title = has ? '' : '이번 주 이 질문에는 답이 없어요';
      });

      /* AI 탭 상태 동기화 */
      aiTabs.forEach(function (tab) {
        var active = !state.passOnlyMode && tab.getAttribute('data-model-id') === state.modelId;
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.setAttribute('tabindex', active ? '0' : '-1');
      });

      if (questionCompareLink && currentSlug) {
        questionCompareLink.href = '/q/' + encodeURIComponent(currentSlug) + '/';
      }

      updateStaleNotice();
      updateRiderGraphic();
      syncUrl();

      var places = getActivePlaces();
      var weekText = formatKoreanDate((state.current && state.current.week) || siteData.week) + ' 측정';

      if (courseHeadingEl) {
        if (state.passOnlyMode) {
          courseHeadingEl.textContent =
            (state.current ? state.current.text : '') + ' · 통과한 곳만 다시 묶음';
        } else {
          courseHeadingEl.textContent =
            (state.current ? state.current.text : '') + ' · ' + getModelName(state.modelId);
        }
      }

      if (errorPanel) errorPanel.hidden = true;

      if (!places.length) {
        if (roadStage) roadStage.hidden = true;
        if (emptyPanel) {
          var emptyMsg = emptyPanel.querySelector('.state-panel-message');
          if (emptyMsg) {
            emptyMsg.textContent = state.passOnlyMode
              ? '이 질문에서 통과(○) 기록이 있는 장소를 찾지 못했어요'
              : '이 AI 답에서 장소 이름을 찾지 못했어요';
          }
          emptyPanel.hidden = false;
        }
        renderSummary([]);
        updateStickyBar([]);
        return;
      }

      if (emptyPanel) emptyPanel.hidden = true;
      if (roadStage) roadStage.hidden = false;

      clearChildren(stopListEl);

      places.forEach(function (place, index) {
        var rec = getVerdictRecord(place, state.companion);
        var meta = VERDICT_META[rec.verdict];

        var li = el('li', 'stop-item');
        li.setAttribute('data-stop-index', String(index));
        li.setAttribute('data-verdict', rec.verdict);

        /* 왼쪽 도로 위 원형 이정표 */
        var markerCol = el('div', 'stop-milestone-col');
        var markerBtn = el('button', 'milestone-marker ' + meta.markerClass, meta.symbol);
        markerBtn.type = 'button';
        markerBtn.setAttribute(
          'aria-label',
          (index + 1) + '번째 정류장 ' + place.name + ', 판정 ' + meta.symbol + ' ' + meta.label
        );
        markerBtn.addEventListener('click', function () {
          jumpToStop(index);
        });
        markerCol.appendChild(markerBtn);
        li.appendChild(markerCol);

        /* 오른쪽 판정 카드 (상자 없음, 1px 선으로 구분) */
        var card = el('article', 'stop-card');

        var nameHeading = el('h3', 'stop-place-name');
        var placeLink = el('a', '', place.name);
        placeLink.href = '/p/' + encodeURIComponent(place.key) + '/';
        nameHeading.appendChild(placeLink);
        card.appendChild(nameHeading);

        var verdictP = el('p', 'stop-verdict');
        var verdictBadge = el('span', meta.className, meta.symbol + ' ' + meta.label);
        verdictP.appendChild(verdictBadge);
        var noteEl = el('span', 'stop-verdict-note', verdictNote(place, state.companion, rec));
        verdictP.appendChild(noteEl);
        card.appendChild(verdictP);

        var hasRecord = hasRecordOf(place);

        /* 아기와 함께일 때 체크리스트 한 줄 (무장애 기록이 있는 곳만) */
        if (state.companion === 'baby' && hasRecord) {
          var checkP = el('p', 'baby-checklist');
          checkP.setAttribute('aria-label', '아기 편의시설 확인 목록');
          var checks = getBabyChecklist(place);
          checks.forEach(function (item) {
            var span = el(
              'span',
              'baby-check-item ' + (item.ok ? 'baby-check-item--ok' : 'baby-check-item--none'),
              item.ok ? '○ ' + item.label : '- ' + item.label + ' 기록 없음'
            );
            checkP.appendChild(span);
          });
          card.appendChild(checkP);
        }

        /* 근거 2~3줄 (기록이 없는 곳은 위 설명과 같은 말이라 생략) */
        if (hasRecord) {
          var reasonList = el('ul', 'stop-reasons');
          rec.reasons.slice(0, 3).forEach(function (r) {
            reasonList.appendChild(el('li', '', r.text));
          });
          card.appendChild(reasonList);
        }

        /* 모름인 곳: 그 자리에서 바로 물어볼 수 있게 전화번호와 문장 복사 */
        if (rec.verdict === 'unknown') {
          card.appendChild(buildAskLine(place));
        }

        /* 원문 링크 · 측정 주 */
        var metaDiv = el('div', 'stop-meta');
        var srcLink = el('a', '', 'GenRank.com에서 원문 보기');
        srcLink.href = safeUrl(place.genrankUrl || (state.current && state.current.genrankUrl));
        srcLink.target = '_blank';
        srcLink.rel = 'noopener noreferrer';
        metaDiv.appendChild(srcLink);
        var sep = el('span', '', '·');
        sep.setAttribute('aria-hidden', 'true');
        metaDiv.appendChild(sep);
        metaDiv.appendChild(el('span', '', weekText));
        card.appendChild(metaDiv);

        li.appendChild(card);
        stopListEl.appendChild(li);
      });

      renderSummary(places);
      renderAskPanel(places);
      updateStickyBar(places);

      /* 도로 트랙과 캐릭터 초기 위치 정렬 */
      requestAnimationFrame(function () {
        setRiderPositionToIndex(0, true);
      });
    }

    function highlightStop(index) {
      var items = stopListEl.querySelectorAll('.stop-item');
      items.forEach(function (item, idx) {
        if (idx === index) {
          item.classList.add('is-active');
        } else {
          item.classList.remove('is-active');
        }
      });
    }

    /* 공유 링크로 들어온 사람: 애니메이션 없이 길 끝 결과 화면을 바로 보여 줌 */
    function showResult() {
      var places = getActivePlaces();
      if (!places.length) return;
      state.activeIndex = places.length - 1;
      setRiderPositionToIndex(places.length - 1, true);
      finishCourse(places);
      /* 공유 화면에서는 요약을 장소 목록보다 위에 두고, 질문 제목부터 보이게 함
         (2026-12-26 아이폰 SE3 확인: 요약이 아래에 있어 화면 맨 아래에서 열렸음) */
      if (summarySection && roadStage) {
        roadStage.parentNode.insertBefore(summarySection, roadStage);
      }
      var toolbar = document.querySelector('.course-toolbar');
      function toTop() {
        if (toolbar) window.scrollTo(0, toolbar.getBoundingClientRect().top + window.pageYOffset);
        setRiderPositionToIndex(places.length - 1, true);
      }
      toTop();
      /* 글꼴이 늦게 와서 줄 높이가 바뀌면 한 번 더 맞춤. 그 사이 직접 움직였으면 건드리지 않음 */
      var y = window.pageYOffset;
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () {
          if (state.isComplete && Math.abs(window.pageYOffset - y) < 4) toTop();
        });
      }
    }

    function finishCourse(places) {
      clearTimers();
      state.isRolling = false;
      state.isPausedBlocked = false;
      state.isComplete = true;
      if (roadRider) {
        roadRider.classList.remove('is-rolling', 'anim-partial', 'anim-unknown');
      }
      updateStickyBar(places);

      var counts = { pass: 0, partial: 0, blocked: 0, unknown: 0 };
      places.forEach(function (p) {
        var v = getVerdictRecord(p, state.companion).verdict;
        counts[v] = (counts[v] || 0) + 1;
      });
      announce(
        '길 끝에 도착했습니다. 통과 ' +
          counts.pass +
          '곳, 일부 막힘 ' +
          counts.partial +
          '곳, 막힘 ' +
          counts.blocked +
          '곳, 모름 ' +
          counts.unknown +
          '곳입니다.'
      );
    }

    function stepToStop(index, places) {
      if (index >= places.length) {
        finishCourse(places);
        return;
      }

      state.activeIndex = index;
      state.isRolling = true;
      state.isPausedBlocked = false;
      highlightStop(index);
      updateStickyBar(places);

      var place = places[index];
      var rec = getVerdictRecord(place, state.companion);
      var meta = VERDICT_META[rec.verdict];
      var items = stopListEl.querySelectorAll('.stop-item');
      var activeItem = items[index];
      var marker = activeItem ? activeItem.querySelector('.milestone-marker') : null;

      if (roadRider) {
        roadRider.classList.remove('anim-partial', 'anim-unknown');
        roadRider.classList.add('is-rolling');
      }

      setRiderPositionToIndex(index, false);

      if (activeItem && typeof activeItem.scrollIntoView === 'function') {
        activeItem.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'center'
        });
      }

      /* 0.5초 이동 후 도착 반응 */
      schedule(function () {
        if (roadRider) {
          roadRider.classList.remove('is-rolling');
        }

        if (rec.verdict === 'blocked') {
          state.isRolling = false;
          state.isPausedBlocked = true;
          if (marker) {
            marker.classList.remove('anim-blocked');
            void marker.offsetWidth;
            marker.classList.add('anim-blocked');
          }
          updateStickyBar(places);
          announce(
            (index + 1) +
              '번째 정류장 ' +
              place.name +
              ', ' +
              meta.symbol +
              ' ' +
              meta.label +
              '. 멈췄습니다. 이어서 가려면 버튼을 다시 누르세요.'
          );
          return;
        }

        announce((index + 1) + '번째 정류장 ' + place.name + ', ' + meta.symbol + ' ' + meta.label + '.');

        if (rec.verdict === 'partial') {
          if (roadRider) {
            roadRider.classList.add('anim-partial');
          }
          schedule(function () {
            if (roadRider) roadRider.classList.remove('anim-partial');
            stepToStop(index + 1, places);
          }, 680);
          return;
        }

        if (rec.verdict === 'unknown') {
          if (roadRider) {
            roadRider.classList.add('anim-unknown');
          }
          schedule(function () {
            if (roadRider) roadRider.classList.remove('anim-unknown');
            stepToStop(index + 1, places);
          }, 1150);
          return;
        }

        /* 통과: 매끄럽게 지나감 */
        schedule(function () {
          stepToStop(index + 1, places);
        }, 380);
      }, 520);
    }

    function jumpToStop(index) {
      var places = getActivePlaces();
      if (!places[index]) return;
      clearTimers();
      state.isRolling = false;
      state.isPausedBlocked = false;
      state.activeIndex = index;
      if (roadRider) {
        roadRider.classList.remove('is-rolling', 'anim-partial', 'anim-unknown');
      }
      highlightStop(index);
      setRiderPositionToIndex(index, prefersReducedMotion());
      var rec = getVerdictRecord(places[index], state.companion);
      var meta = VERDICT_META[rec.verdict];
      announce(places[index].name + ', 판정 ' + meta.symbol + ' ' + meta.label + '.');
      updateStickyBar(places);
    }

    function handleRollButtonClick() {
      var places = getActivePlaces();
      if (!places.length) return;

      /* 움직임 줄이기 설정: 애니메이션 없이 결과 바로 표시 */
      if (prefersReducedMotion()) {
        state.activeIndex = places.length - 1;
        highlightStop(state.activeIndex);
        setRiderPositionToIndex(state.activeIndex, true);
        finishCourse(places);
        if (summarySection && typeof summarySection.scrollIntoView === 'function') {
          summarySection.scrollIntoView({ behavior: 'auto', block: 'center' });
        }
        return;
      }

      if (state.isRolling) {
        clearTimers();
        state.isRolling = false;
        if (roadRider) roadRider.classList.remove('is-rolling');
        updateStickyBar(places);
        announce('잠시 멈췄습니다.');
        return;
      }

      if (state.isPausedBlocked) {
        stepToStop(state.activeIndex + 1, places);
        return;
      }

      var startIdx = state.activeIndex >= 0 && state.activeIndex < places.length - 1 ? state.activeIndex + 1 : 0;
      stepToStop(startIdx, places);
    }

    /* 질문 JSON 비동기 불러오기 (/data/q/{slug}.json) */
    var pendingView = null;

    function applyPendingView() {
      if (!pendingView) return;
      var pv = pendingView;
      pendingView = null;
      if (pv.pass) {
        state.passOnlyMode = true;
        if (!getActivePlaces().length) state.passOnlyMode = false;
        renderCourse();
      }
      if (pv.result) {
        requestAnimationFrame(function () {
          showResult();
          syncUrl();
        });
      }
    }

    function loadQuestion(slug) {
      if (!slug) return;
      if (questionCache[slug]) {
        state.current = questionCache[slug];
        state.passOnlyMode = false;
        if (slowNotice) slowNotice.hidden = true;
        renderCourse();
        announce(state.current.text + ' 코스를 열었습니다.');
        return;
      }

      clearTimers();
      state.fetchErrorSlug = slug;
      if (errorPanel) errorPanel.hidden = true;
      if (slowNotice) slowNotice.hidden = true;

      var slowTimer = setTimeout(function () {
        if (slowNotice) {
          slowNotice.textContent = '4초가 넘었어요. 연결이 느린 것 같아요';
          slowNotice.hidden = false;
        }
        announce('4초가 넘었어요. 연결이 느린 것 같아요.');
      }, 4000);

      fetch('/data/q/' + encodeURIComponent(slug) + '.json')
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(function (data) {
          clearTimeout(slowTimer);
          if (slowNotice) slowNotice.hidden = true;
          var nextCurrent = data && data.current ? data.current : data;
          if (!nextCurrent || !nextCurrent.answers) {
            throw new Error('Invalid question payload');
          }
          questionCache[slug] = nextCurrent;
          state.current = nextCurrent;
          state.passOnlyMode = false;
          renderCourse();
          applyPendingView();
          announce(nextCurrent.text + ' 코스를 불러왔습니다.');
        })
        .catch(function () {
          clearTimeout(slowTimer);
          if (slowNotice) slowNotice.hidden = true;
          if (roadStage) roadStage.hidden = true;
          if (emptyPanel) emptyPanel.hidden = true;
          if (summarySection) summarySection.hidden = true;
          if (errorPanel) errorPanel.hidden = false;
          updateStickyBar([]);
          announce('자료를 읽지 못했어요. 다시 시도 버튼을 눌러 주세요.');
        });
    }

    /* ---------- 이벤트 연결 ---------- */

    companionButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextComp = btn.getAttribute('data-companion');
        if (!COMPANION_META[nextComp] || nextComp === state.companion) return;
        state.companion = nextComp;
        renderCourse();
        announce(COMPANION_META[nextComp].label + ' 기준으로 판정을 다시 표시했습니다.');
      });
    });

    questionButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var slug = btn.getAttribute('data-question-slug');
        if (!slug) return;
        loadQuestion(slug);
      });
    });

    aiTabs.forEach(function (tab, idx) {
      tab.addEventListener('click', function () {
        var nextModel = tab.getAttribute('data-model-id');
        if (!nextModel) return;
        state.modelId = nextModel;
        state.passOnlyMode = false;
        renderCourse();
        announce(getModelName(nextModel) + ' 추천 장소로 바꿨습니다.');
      });

      tab.addEventListener('keydown', function (ev) {
        if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
        ev.preventDefault();
        var nextIdx =
          ev.key === 'ArrowRight'
            ? (idx + 1) % aiTabs.length
            : (idx - 1 + aiTabs.length) % aiTabs.length;
        aiTabs[nextIdx].focus();
        aiTabs[nextIdx].click();
      });
    });

    if (rollBtn) {
      rollBtn.addEventListener('click', handleRollButtonClick);
    }

    if (retryBtn) {
      retryBtn.addEventListener('click', function () {
        if (state.fetchErrorSlug) {
          loadQuestion(state.fetchErrorSlug);
        }
      });
    }

    if (summaryResetBtn) {
      summaryResetBtn.addEventListener('click', function () {
        renderCourse();
        if (roadStage && typeof roadStage.scrollIntoView === 'function') {
          roadStage.scrollIntoView({
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            block: 'start'
          });
        }
        announce('코스 처음으로 돌아갔습니다.');
      });
    }

    if (exitPassOnlyBtn) {
      exitPassOnlyBtn.addEventListener('click', function () {
        state.passOnlyMode = false;
        renderCourse();
        announce(getModelName(state.modelId) + ' 원래 추천 코스로 돌아갔습니다.');
      });
    }

    /* 2×2 다음 할 일 버튼 4개 */
    if (btnPassOnly) {
      btnPassOnly.addEventListener('click', function () {
        state.passOnlyMode = true;
        var passedPlaces = getActivePlaces();
        if (!passedPlaces.length) {
          state.passOnlyMode = false;
          if (stickyFeedback) {
            stickyFeedback.textContent = '이 질문에 통과 기록이 있는 장소가 아직 없어요.';
            stickyFeedback.hidden = false;
          }
          announce('이 질문에 통과 기록이 있는 장소가 아직 없습니다.');
          return;
        }
        renderCourse();
        if (roadStage && typeof roadStage.scrollIntoView === 'function') {
          roadStage.scrollIntoView({
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            block: 'start'
          });
        }
        announce('다른 AI 추천 중 통과한 곳 ' + passedPlaces.length + '곳으로 새 코스를 묶었습니다.');
      });
    }

    if (btnAskUnknown) {
      btnAskUnknown.addEventListener('click', function () {
        if (!askPanel) return;
        askPanel.hidden = false;
        renderAskPanel(getActivePlaces());
        if (typeof askPanel.scrollIntoView === 'function') {
          askPanel.scrollIntoView({
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            block: 'center'
          });
        }
        if (askCopyBtn) askCopyBtn.focus();
      });
    }

    if (askCloseBtn) {
      askCloseBtn.addEventListener('click', function () {
        if (askPanel) askPanel.hidden = true;
      });
    }

    if (askCopyBtn) {
      askCopyBtn.addEventListener('click', function () {
        var text = COMPANION_META[state.companion].inquiry;
        copyToClipboard(text).then(function () {
          if (askCopyFeedback) {
            askCopyFeedback.textContent = '복사했어요';
            askCopyFeedback.hidden = false;
          }
          announce('물어볼 문장을 복사했습니다.');
        });
      });
    }

    if (btnShareCourse) {
      btnShareCourse.addEventListener('click', function () {
        var places = getActivePlaces();
        var shareUrl = stateUrl(true);
        var shareText = buildShareText(places);

        if (navigator.share) {
          /* 주소를 글 안에 넣음: 앱에 따라 url 칸을 버리는 경우가 있어서 */
          navigator
            .share({
              title: '우리 같이 갈 수 있나요?',
              text: shareText,
              url: shareUrl
            })
            .catch(function () {
              /* 사용자가 공유 창을 닫은 경우 무시 */
            });
          return;
        }

        copyToClipboard(shareText + '\n' + shareUrl).then(function () {
          if (stickyFeedback) {
            stickyFeedback.textContent = '코스 요약과 주소를 복사했어요 (' + places.length + '곳)';
            stickyFeedback.hidden = false;
          }
          announce('코스 요약과 주소를 복사했습니다.');
        });
      });
    }

    if (btnAddCalendar) {
      btnAddCalendar.addEventListener('click', function () {
        downloadNextSundayIcs(siteData.nextWeek);
        if (stickyFeedback) {
          stickyFeedback.textContent =
            '매주 일요일(' + formatMonthDay(siteData.nextWeek) + '부터) 달력 파일을 내려받았어요.';
          stickyFeedback.hidden = false;
        }
        announce('다음 측정일 달력 파일을 내려받았습니다.');
      });
    }

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && askPanel && !askPanel.hidden) {
        askPanel.hidden = true;
      }
    });

    window.addEventListener('resize', function () {
      if (!roadStage || roadStage.hidden) return;
      var idx = state.activeIndex >= 0 ? state.activeIndex : 0;
      setRiderPositionToIndex(idx, true);
    });

    /* 초기 상태 렌더링 (URL 파라미터 ?q= 지원) */
    if (stopListEl) {
      stopListEl.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-ask-copy]') : null;
        if (!btn) return;
        copyToClipboard(COMPANION_META[state.companion].inquiry).then(function () {
          btn.textContent = '복사했어요';
          announce('물어볼 문장을 복사했어요');
          setTimeout(function () { btn.textContent = '물어볼 문장 복사'; }, 2000);
        }).catch(function () {
          btn.textContent = '복사하지 못했어요';
        });
      });
    }

    var params = new URLSearchParams(window.location.search);
    var initSlug = params.get('q');
    if (COMPANION_META[params.get('party')]) state.companion = params.get('party');
    if (params.get('ai')) state.modelId = params.get('ai');
    pendingView = { pass: params.get('mode') === 'pass', result: params.get('view') === 'result' };
    if (initSlug && initSlug !== (state.current && state.current.slug)) {
      renderCourse();
      loadQuestion(initSlug);
    } else {
      renderCourse();
      applyPendingView();
    }
  }

  /* ==========================================================================
     2. 질문 페이지 (question.html): 질문 전환 및 비교표 갱신
     ========================================================================== */
  function initQuestionPage() {
    var tableBody = document.getElementById('question-table-body');
    if (!tableBody || !window.SITE_DATA) return;

    var siteData = window.SITE_DATA;
    var titleEl = document.getElementById('question-page-title');
    var metaEl = document.getElementById('question-page-meta');
    var chips = document.querySelectorAll('[data-question-slug]');
    var liveRegion = document.getElementById('question-live-region');
    var errorPanel = document.getElementById('state-error');
    var slowNotice = document.getElementById('notice-slow');

    function renderTable(current) {
      if (!current || !current.places) return;
      if (titleEl) titleEl.textContent = current.text;
      if (metaEl) {
        metaEl.textContent =
          formatKoreanDate(current.week || siteData.week) +
          ' 측정 · AI ' +
          (current.answers ? current.answers.length : 0) +
          '곳 추천 비교';
      }

      chips.forEach(function (chip) {
        var active = chip.getAttribute('data-question-slug') === current.slug;
        chip.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      /* 장소별 추천 AI 목록 집계 */
      var byPlace = {};
      var order = [];
      (current.answers || []).forEach(function (ans) {
        (ans.places || []).forEach(function (key) {
          if (!current.places[key]) return;
          if (!byPlace[key]) {
            byPlace[key] = [];
            order.push(key);
          }
          byPlace[key].push(ans.modelName || ans.model);
        });
      });

      clearChildren(tableBody);

      order.forEach(function (key) {
        var place = current.places[key];
        var tr = document.createElement('tr');

        var tdName = document.createElement('td');
        var a = el('a', 'table-place-link', place.name);
        a.href = '/p/' + encodeURIComponent(place.key) + '/';
        tdName.appendChild(a);
        tdName.appendChild(el('span', 'table-ai-list', byPlace[key].join(' · ')));
        tr.appendChild(tdName);

        ['baby', 'wheelchair', 'elder'].forEach(function (comp) {
          var rec = getVerdictRecord(place, comp);
          var meta = VERDICT_META[rec.verdict];
          var td = el('td', 'verdict-col ' + meta.className, meta.symbol + ' ' + meta.label);
          tr.appendChild(td);
        });

        tableBody.appendChild(tr);
      });

      if (liveRegion) {
        liveRegion.textContent = current.text + ' 비교표에 장소 ' + order.length + '곳을 표시했습니다.';
      }
    }

    function fetchQuestion(slug) {
      if (slug === siteData.current.slug) {
        if (errorPanel) errorPanel.hidden = true;
        renderTable(siteData.current);
        return;
      }
      if (slowNotice) slowNotice.hidden = true;
      var slowTimer = setTimeout(function () {
        if (slowNotice) slowNotice.hidden = false;
      }, 4000);

      fetch('/data/q/' + encodeURIComponent(slug) + '.json')
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(function (data) {
          clearTimeout(slowTimer);
          if (slowNotice) slowNotice.hidden = true;
          if (errorPanel) errorPanel.hidden = true;
          renderTable(data && data.current ? data.current : data);
        })
        .catch(function () {
          clearTimeout(slowTimer);
          if (slowNotice) slowNotice.hidden = true;
          if (errorPanel) errorPanel.hidden = false;
        });
    }

    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        fetchQuestion(chip.getAttribute('data-question-slug'));
      });
    });

    var params = new URLSearchParams(window.location.search);
    var qSlug = params.get('q');
    if (qSlug) {
      fetchQuestion(qSlug);
    }
  }

  /* ==========================================================================
     3. 장소 페이지 (place.html): 쿼리 파라미터로 장소 데이터 표시 & 문장 복사
     ========================================================================== */
  function initPlacePage() {
    var placeRoot = document.getElementById('place-app');
    if (!placeRoot) return;

    var copyBtn = document.getElementById('btn-place-copy-inquiry');
    var copyFeedback = document.getElementById('place-copy-feedback');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        copyToClipboard(COMPANION_META.baby.inquiry).then(function () {
          if (copyFeedback) {
            copyFeedback.textContent = '복사했어요';
            copyFeedback.hidden = false;
          }
        });
      });
    }

    if (!window.SITE_DATA || !window.SITE_DATA.current || !window.SITE_DATA.current.places) {
      return;
    }

    var params = new URLSearchParams(window.location.search);
    var key = params.get('place');
    var place = key && window.SITE_DATA.current.places[key];
    if (!place) return;

    var titleEl = document.getElementById('place-title');
    if (titleEl) titleEl.textContent = place.name;
    document.title = place.name + ' — 우리 같이 갈 수 있나요?';

    var telEl = document.getElementById('place-tel');
    if (telEl) {
      clearChildren(telEl);
      if (place.tel) {
        var telA = el('a', '', place.tel);
        telA.href = 'tel:' + place.tel.replace(/[^0-9+]/g, '');
        telEl.appendChild(telA);
      } else {
        telEl.textContent = '전화번호 기록 없음';
      }
    }

    var genrankLink = document.getElementById('place-genrank-link');
    if (genrankLink && place.genrankUrl) {
      genrankLink.href = safeUrl(place.genrankUrl);
    }

    /* 일행별 판정 갱신 */
    ['baby', 'wheelchair', 'elder'].forEach(function (comp) {
      var valEl = document.getElementById('place-verdict-' + comp);
      var reasonEl = document.getElementById('place-reason-' + comp);
      var rec = getVerdictRecord(place, comp);
      var meta = VERDICT_META[rec.verdict];
      if (valEl) {
        valEl.className = 'verdict-row-value ' + meta.className;
        valEl.textContent = meta.symbol + ' ' + meta.label;
      }
      if (reasonEl) {
        reasonEl.textContent = rec.reasons.map(function (r) { return r.text; }).join(' / ');
      }
    });

    /* 아기 체크리스트 갱신 */
    var checklistEl = document.getElementById('place-baby-checklist');
    if (checklistEl) {
      clearChildren(checklistEl);
      getBabyChecklist(place).forEach(function (item) {
        checklistEl.appendChild(
          el(
            'span',
            'baby-check-item ' + (item.ok ? 'baby-check-item--ok' : 'baby-check-item--none'),
            item.ok ? '○ ' + item.label : '- ' + item.label + ' 기록 없음'
          )
        );
      });
    }

    /* 무장애 8개 항목 기록 갱신 (place.records가 있을 때) */
    if (place.records) {
      [
        'accessRoute',
        'stroller',
        'lactation',
        'infantFamily',
        'restroom',
        'elevator',
        'parking',
        'wheelchairRent'
      ].forEach(function (field) {
        var dd = document.getElementById('record-' + field);
        if (!dd) return;
        var val = place.records[field];
        if (val) {
          dd.textContent = val;
          dd.classList.remove('record-desc--empty');
        } else {
          dd.textContent = '무장애 정보에 기록이 없습니다';
          dd.classList.add('record-desc--empty');
        }
      });
    }
  }

  /* 초기화 */
  document.addEventListener('DOMContentLoaded', function () {
    initCoursePage();
    initQuestionPage();
    initPlacePage();
  });
})();
