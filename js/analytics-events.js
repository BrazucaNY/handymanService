(function () {
  'use strict';
  window.dataLayer = window.dataLayer || [];
  function hhGtag() {
    window.dataLayer.push(arguments);
  }

  var lastFired = {};
  window.hhTrackEvent = function (eventName, params) {
    try {
      var now = Date.now();
      var key = eventName + '|' + ((params && params.event_label) || '');
      if (lastFired[key] && now - lastFired[key] < 1000) return;
      lastFired[key] = now;

      var payload = Object.assign(
        {
          send_to: 'G-7QYNVWMYJJ',
          page_path: window.location.pathname
        },
        params || {}
      );
      hhGtag('event', eventName, payload);
    } catch (_) {}
  };

  document.addEventListener(
    'click',
    function (e) {
      var target = e.target;
      if (!target || !target.closest) return;
      var link = target.closest('a[href^="tel:"], a[href^="sms:"]');
      if (!link) return;

      var href = link.getAttribute('href') || '';
      var linkText = (link.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);

      if (href.indexOf('tel:') === 0) {
        window.hhTrackEvent('phone_call_click', {
          event_category: 'conversion',
          event_label: href,
          link_text: linkText,
          value: 1,
          currency: 'USD'
        });
      } else if (href.indexOf('sms:') === 0) {
        window.hhTrackEvent('text_us_click', {
          event_category: 'conversion',
          event_label: href.split('?')[0],
          link_text: linkText,
          value: 1,
          currency: 'USD'
        });
      }
    },
    true
  );
})();
