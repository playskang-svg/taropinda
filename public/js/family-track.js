/* 핀다 운세 패밀리 링크 클릭을 GA4 이벤트로 남긴다(family_click: to, from, placement). 실패해도 이동에는 영향 없음 */
(function () {
  document.addEventListener('click', function (e) {
    try {
      var a = e.target.closest && e.target.closest('a[data-family]');
      if (!a || typeof window.gtag !== 'function') return;
      window.gtag('event', 'family_click', { to: a.getAttribute('data-family'), from: 'taro', placement: a.getAttribute('data-placement') || '', transport_type: 'beacon' });
    } catch (err) {}
  }, true);
})();
