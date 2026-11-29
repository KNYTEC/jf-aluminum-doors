/* Shared EN/ES translation, preserving the original jf-lang preference. */
(function () {
  'use strict';
  function apply(lang, persist) {
    lang = lang === 'es' ? 'es' : 'en';
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-en]').forEach(function (el) {
      var value = el.getAttribute('data-' + lang);
      if (value !== null) el.innerHTML = value;
    });
    document.querySelectorAll('[data-placeholder-en]').forEach(function (el) {
      var value = el.getAttribute('data-placeholder-' + lang);
      if (value !== null) el.setAttribute('placeholder', value);
    });
    [['data-aria-', 'aria-label'], ['data-alt-', 'alt'], ['data-title-', 'title']].forEach(function (pair) {
      document.querySelectorAll('[' + pair[0] + 'en]').forEach(function (el) {
        var value = el.getAttribute(pair[0] + lang);
        if (value !== null) el.setAttribute(pair[1], value);
      });
    });
    document.querySelectorAll('[data-lang-set]').forEach(function (button) {
      var active = button.getAttribute('data-lang-set') === lang;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (persist) { try { localStorage.setItem('jf-lang', lang); } catch (error) { /* Storage is optional. */ } }
    document.dispatchEvent(new CustomEvent('jf:language', { detail: { language: lang } }));
  }
  function init() {
    var saved = 'en';
    try { saved = localStorage.getItem('jf-lang') || 'en'; } catch (error) { /* English is the default. */ }
    apply(saved, false);
    document.querySelectorAll('[data-lang-set]').forEach(function (button) {
      button.addEventListener('click', function () { apply(button.getAttribute('data-lang-set'), true); });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
