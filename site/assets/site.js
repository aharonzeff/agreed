/* Wires every [data-install] button to the settings in site-config.js and switches the pre/post-launch text. */
(function () {
  var cfg = window.AGREED_SITE || {};
  var placeholder = !cfg.MARKETPLACE_URL || /TODO|PLACEHOLDER/i.test(cfg.MARKETPLACE_URL);
  var live = cfg.LAUNCHED === true && !placeholder;
  if (cfg.LAUNCHED === true && placeholder && window.console) console.warn('Agreed site: LAUNCHED is true but MARKETPLACE_URL is still the placeholder.');
  document.documentElement.classList.toggle('is-live', live);
  if (!live) return;
  [].forEach.call(document.querySelectorAll('[data-install]'), function (a) {
    a.href = cfg.MARKETPLACE_URL;
    a.target = '_blank';
    a.rel = 'noopener';
    a.removeAttribute('aria-disabled');
  });
})();
