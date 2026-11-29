(function () {
  'use strict';
  var panelIds = ['top', 'services', 'work', 'trade', 'area', 'faq', 'quote'];
  var serviceIds = ['storefronts', 'replacement', 'hardware', 'frameless', 'windows', 'sliding', 'custom', 'residential'];
  var panels = Array.from(document.querySelectorAll('[data-panel]'));
  var nav = document.getElementById('primary-nav');
  var menu = document.querySelector('.menu-toggle');
  var dialog = document.getElementById('project-dialog');
  var projects = Array.from(document.querySelectorAll('.project-open'));
  var selectedProject = 0;
  var galleryOrigin = null;
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var initialTitle = document.title;
  var pageTitles = {
    en: { services: 'Services', work: 'Our Work', trade: 'For the Trade', area: 'Coverage', faq: 'Frequently Asked Questions', quote: 'Get a Quote' },
    es: { services: 'Servicios', work: 'Proyectos', trade: 'Para el Gremio', area: 'Cobertura', faq: 'Preguntas Frecuentes', quote: 'Cotización' }
  };
  function language() { return document.documentElement.lang === 'es' ? 'es' : 'en'; }
  function hashTarget() {
    try { return decodeURIComponent(window.location.hash.slice(1)).toLowerCase() || 'top'; }
    catch (error) { return 'top'; }
  }
  function route(target) {
    if (panelIds.indexOf(target) !== -1) return target;
    return serviceIds.indexOf(target) !== -1 ? 'services' : 'top';
  }
  function closeMenu(restoreFocus) {
    var wasOpen = nav.classList.contains('is-open');
    nav.classList.remove('is-open');
    menu.setAttribute('aria-expanded', 'false');
    if (restoreFocus && wasOpen) menu.focus();
  }
  function titleFor(view) {
    document.title = view === 'top' ? initialTitle : pageTitles[language()][view] + ' | JF Aluminum Doors';
  }
  function showRoute(moveFocus) {
    var target = hashTarget();
    var view = route(target);
    panels.forEach(function (panel) { panel.hidden = panel.id !== view; });
    document.body.setAttribute('data-view', view);
    document.querySelectorAll('.primary-nav a, .header-quote').forEach(function (link) {
      if (link.getAttribute('href') === '#' + view) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    closeMenu(false);
    if (dialog.open) dialog.close();
    titleFor(view);
    if (moveFocus) {
      var destination = serviceIds.indexOf(target) !== -1 ? document.getElementById(target) : document.querySelector('#' + view + ' h1, #' + view + ' h2');
      if (destination) {
        if (!destination.hasAttribute('tabindex')) destination.setAttribute('tabindex', '-1');
        destination.focus({ preventScroll: true });
      }
      if (serviceIds.indexOf(target) !== -1 && destination) destination.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'start' });
      else window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }
  menu.addEventListener('click', function () {
    var open = !nav.classList.contains('is-open');
    nav.classList.toggle('is-open', open);
    menu.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', function (event) {
    var link = event.target.closest('a[href^="#"]');
    if (link) {
      var raw = link.getAttribute('href').slice(1);
      if (panelIds.indexOf(raw) !== -1 || serviceIds.indexOf(raw) !== -1) {
        // Keep normal links, history, deep linking and browser Back/Forward.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        if (window.location.hash === '#' + raw || (raw === 'top' && !window.location.hash)) {
          event.preventDefault();
          showRoute(true);
        }
        closeMenu(false);
      }
    }
    if (!event.target.closest('.site-header')) closeMenu(false);
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !dialog.open) closeMenu(true);
  });
  window.addEventListener('hashchange', function () { showRoute(true); });
  window.addEventListener('resize', function () { if (window.innerWidth > 1050) closeMenu(false); });
  function updateGallery() {
    var project = projects[selectedProject];
    var source = project.querySelector('img');
    var image = document.getElementById('lightbox-image');
    image.src = project.getAttribute('href');
    image.alt = source.alt;
    document.getElementById('lightbox-caption').textContent = project.parentElement.querySelector('figcaption').textContent;
    document.getElementById('lightbox-count').textContent = (language() === 'es' ? 'Proyecto ' : 'Project ') + (selectedProject + 1) + ' / ' + projects.length;
  }
  projects.forEach(function (project, index) {
    project.addEventListener('click', function (event) {
      if (typeof dialog.showModal !== 'function' || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      selectedProject = index;
      galleryOrigin = project;
      updateGallery();
      dialog.showModal();
      document.body.classList.add('modal-open');
      dialog.querySelector('.lightbox-close').focus();
    });
  });
  dialog.querySelector('.lightbox-close').addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('click', function (event) {
    if (event.target === dialog) {
      var bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    }
  });
  dialog.addEventListener('close', function () {
    document.body.classList.remove('modal-open');
    if (galleryOrigin && document.body.getAttribute('data-view') === 'work') galleryOrigin.focus({ preventScroll: true });
  });
  function stepGallery(step) {
    selectedProject = (selectedProject + step + projects.length) % projects.length;
    updateGallery();
  }
  dialog.querySelectorAll('[data-gallery-step]').forEach(function (button) {
    button.addEventListener('click', function () { stepGallery(Number(button.getAttribute('data-gallery-step'))); });
  });
  dialog.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      stepGallery(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  document.addEventListener('jf:language', function () {
    titleFor(route(hashTarget()));
    if (dialog.open) updateGallery();
  });
  showRoute(false);
})();
