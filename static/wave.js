/* 맨 위 물결 도로 장식: 아래 코스 진행에 맞춰 캐릭터가 물결 길을 따라 굴러감 */
(function () {
  'use strict';
  var wrap = document.getElementById('wave-road');
  if (!wrap) return;
  var path = wrap.querySelector('.wave-path');
  var rider = document.getElementById('wave-rider');
  var src = document.getElementById('road-rider');
  if (!path || !rider) return;
  var len = path.getTotalLength();
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function place(ratio) {
    var r = Math.max(0, Math.min(1, ratio));
    var pt = path.getPointAtLength(0.06 * len + r * 0.88 * len);
    var box = wrap.querySelector('svg').viewBox.baseVal;
    var w = wrap.clientWidth;
    var h = wrap.clientHeight;
    rider.style.left = (pt.x / box.width) * w + 'px';
    rider.style.top = (pt.y / box.height) * h + 'px';
  }

  function copyGraphic() {
    var svg = src && src.querySelector('svg.road-rider-svg');
    if (!svg) return;
    var clone = svg.cloneNode(true);
    clone.setAttribute('class', 'wave-rider-svg');
    clone.removeAttribute('width');
    clone.removeAttribute('height');
    rider.innerHTML = '';
    rider.appendChild(clone);
  }

  var last = 0;
  document.addEventListener('wegocan:progress', function (e) {
    var d = e.detail || {};
    last = d.total > 1 ? Math.max(0, d.index) / (d.total - 1) : 0;
    place(last);
  });
  document.addEventListener('wegocan:companion', function () {
    setTimeout(copyGraphic, 0);
  });
  if (src && !reduce) {
    new MutationObserver(function () {
      rider.classList.toggle('is-rolling', src.classList.contains('is-rolling'));
      rider.classList.toggle('anim-partial', src.classList.contains('anim-partial'));
    }).observe(src, { attributes: true, attributeFilter: ['class'] });
  }
  window.addEventListener('resize', function () { place(last); });
  copyGraphic();
  place(0);
})();
