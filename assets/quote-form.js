(function () {
  'use strict';

  var MAX_FILES = 4;
  var MAX_IMAGE_EDGE = 1600;
  var form = document.getElementById('quote-form');
  if (!form) return;

  var rows = document.getElementById('opening-rows');
  var addButton = document.getElementById('add-opening');
  var errorBox = document.getElementById('quote-error');
  var thanks = document.getElementById('quote-thanks');
  var started = document.getElementById('quote-started');
  var submitButton = form.querySelector('.quote-submit');
  var submitLabel = submitButton.querySelector('span');
  var lastError = '';
  started.value = String(Date.now());

  var copy = {
    en: {
      missing_name: 'Please add your name.',
      missing_contact: 'Add a phone number or an email.',
      missing_address: 'Add the jobsite address.',
      missing_opening: 'Add a rough width and height for at least one opening.',
      bad_email: 'That email does not look right.',
      too_fast: 'Please wait a moment and try again.',
      too_many_files: 'Please attach 4 files or fewer.',
      file_too_large: 'One of those files is too large. Use a smaller photo or PDF.',
      file_type: 'Attach a photo or a PDF.',
      payload_too_large: 'Those files are too large to send together. Remove one and try again.',
      mail_unconfigured: 'The quote form is not finished being connected yet. Please email info@jfaluminumdoors.com.',
      mail_failed: 'We could not send that just now. Please email info@jfaluminumdoors.com.',
      rate_limited: 'Please wait a few minutes and try again.',
      generic: 'We could not send that just now. Please email info@jfaluminumdoors.com.',
      sending: 'Sending…',
      send: 'Send quote request'
    },
    es: {
      missing_name: 'Escriba su nombre.',
      missing_contact: 'Agregue un teléfono o un correo.',
      missing_address: 'Agregue la dirección de la obra.',
      missing_opening: 'Agregue el ancho y alto aproximado de al menos una abertura.',
      bad_email: 'Ese correo no parece válido.',
      too_fast: 'Espere un momento e intente de nuevo.',
      too_many_files: 'Adjunte 4 archivos o menos.',
      file_too_large: 'Uno de esos archivos es muy grande. Use una foto o un PDF más pequeño.',
      file_type: 'Adjunte una foto o un PDF.',
      payload_too_large: 'Esos archivos juntos son demasiado grandes. Quite uno e intente de nuevo.',
      mail_unconfigured: 'El formulario todavía no está conectado. Escriba a info@jfaluminumdoors.com.',
      mail_failed: 'No pudimos enviarlo en este momento. Escriba a info@jfaluminumdoors.com.',
      rate_limited: 'Espere unos minutos e intente de nuevo.',
      generic: 'No pudimos enviarlo en este momento. Escriba a info@jfaluminumdoors.com.',
      sending: 'Enviando…',
      send: 'Enviar solicitud'
    }
  };

  function localProblem(data, openings) {
    if (String(data.get('company_website') || '').trim()) return '';
    var name = String(data.get('name') || '').trim();
    var phone = String(data.get('phone') || '').trim();
    var email = String(data.get('email') || '').trim();
    var address = String(data.get('address') || '').trim();
    if (name.length < 2) return 'missing_name';
    if (!phone && !email) return 'missing_contact';
    if (phone && phone.replace(/\D/g, '').length < 7) return 'missing_contact';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'bad_email';
    if (address.length < 5) return 'missing_address';
    if (!openings.length) return 'missing_opening';
    return '';
  }

  function language() {
    return document.documentElement.lang === 'es' ? 'es' : 'en';
  }

  function say(code) {
    var table = copy[language()];
    return table[code] || table.generic;
  }

  function showError(code) {
    lastError = code;
    errorBox.hidden = false;
    errorBox.textContent = say(code);
  }

  function clearError() {
    lastError = '';
    errorBox.hidden = true;
    errorBox.textContent = '';
  }

  document.addEventListener('jf:language', function () {
    if (lastError) errorBox.textContent = say(lastError);
    if (!submitButton.disabled) submitLabel.textContent = say('send');
  });

  function syncRemoveButtons() {
    var buttons = rows.querySelectorAll('.remove-opening');
    buttons.forEach(function (button) { button.hidden = buttons.length < 2; });
  }

  addButton.addEventListener('click', function () {
    if (rows.children.length >= 12) return;
    var row = rows.firstElementChild.cloneNode(true);
    row.querySelector('input').value = '';
    rows.appendChild(row);
    syncRemoveButtons();
    row.querySelector('input').focus();
  });

  rows.addEventListener('click', function (event) {
    var button = event.target.closest('.remove-opening');
    if (!button || rows.children.length < 2) return;
    button.closest('.opening-row').remove();
    syncRemoveButtons();
  });

  function readBlob(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result).split(',')[1]); };
      reader.onerror = function () { reject(new Error('file_type')); };
      reader.readAsDataURL(blob);
    });
  }

  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var image = new Image();
      image.onload = function () {
        var scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.width, image.height));
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(function (blob) {
          if (!blob) { reject(new Error('file_type')); return; }
          if (blob.size > 1_400_000) { reject(new Error('file_too_large')); return; }
          readBlob(blob).then(function (data) {
            var base = file.name.replace(/\.[^.]+$/, '') || 'photo';
            resolve({ name: base + '.jpg', type: 'image/jpeg', data: data });
          }, reject);
        }, 'image/jpeg', 0.72);
      };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('file_type'));
      };
      image.src = url;
    });
  }

  function prepareFile(file) {
    var type = (file.type || '').toLowerCase();
    if (type.indexOf('image/') === 0 && type !== 'image/gif') {
      return compressImage(file).catch(function () {
        if (file.size > 1_200_000) throw new Error('file_too_large');
        if (type !== 'image/heic' && type !== 'image/heif' && type !== 'image/png' && type !== 'image/webp' && type !== 'image/jpeg') {
          throw new Error('file_type');
        }
        return readBlob(file).then(function (data) { return { name: file.name, type: type, data: data }; });
      });
    }
    if (type !== 'application/pdf' && type !== 'image/gif') throw new Error('file_type');
    if (file.size > 1_400_000) throw new Error('file_too_large');
    return readBlob(file).then(function (data) { return { name: file.name, type: type, data: data }; });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    clearError();
    var data = new FormData(form);
    var openings = Array.from(form.querySelectorAll('input[name="opening"]')).map(function (input) {
      return input.value.trim();
    }).filter(Boolean);
    var files = data.getAll('files').filter(function (file) { return file && file.size; });
    if (files.length > MAX_FILES) { showError('too_many_files'); return; }
    var problem = localProblem(data, openings);
    if (problem) { showError(problem); return; }

    submitButton.disabled = true;
    submitLabel.textContent = say('sending');

    Promise.all(files.map(prepareFile)).then(function (prepared) {
      var payload = JSON.stringify({
        name: data.get('name'),
        phone: data.get('phone'),
        email: data.get('email'),
        address: data.get('address'),
        openings: openings,
        notes: data.get('notes'),
        files: prepared,
        company_website: data.get('company_website'),
        started: Number(started.value)
      });
      if (payload.length > 4000000) throw new Error('payload_too_large');
      return fetch('/api/quote', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: payload
      });
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (payload) {
        var code = payload.error || (response.status === 413 ? 'payload_too_large' : '');
        return { ok: response.ok, status: response.status, error: code };
      });
    }).then(function (result) {
      if (!result.ok) throw new Error(result.error || 'generic');
      form.hidden = true;
      thanks.hidden = false;
      if (typeof window.va === 'function') window.va('event', { name: 'quote_submit' });
    }).catch(function (error) {
      showError(error && error.message ? error.message : 'generic');
      submitButton.disabled = false;
      submitLabel.textContent = say('send');
    });
  });
})();
