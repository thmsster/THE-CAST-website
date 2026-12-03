document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('.join-form');
  if (!form) return;

  const inputs = form.querySelectorAll(
    'input[type="text"], input[type="email"], input[type="tel"], input[type="date"]'
  );
  const checkboxes = form.querySelectorAll('input[type="checkbox"]');
  const fileInputs = form.querySelectorAll('input[type="file"]');
  const submitBtn = form.querySelector('.join-btn');

  const phoneInput = document.getElementById('phone-input');
  const phoneCountry = document.getElementById('phone-country');

  if (phoneInput && phoneInput.value.trim() === '') {
    phoneInput.value = '+';
  }

  const modal = document.getElementById('successModal');
  const closeBtn = document.getElementById('closeSuccessBtn');

  const MAX_SIZE = 10 * 1024 * 1024;
  const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const SERVER_URL = 'http://localhost:3000/submit-form';

  // Страны: код -> { short, maxNational, prefixes }
  // prefixes — первые 2 цифры национального номера
  const COUNTRIES = {
    RU: {
      short: 'RU',
      maxNational: 10,
      prefixes: ['90','91','92','93','94','95','96','97','98','99']
    },
    BY: {
      short: 'BY',
      maxNational: 9,
      prefixes: ['25','29','33','44']
    },
    UZ: {
      short: 'UZ',
      maxNational: 9,
      prefixes: ['90','91','93','94','95','97','98','99']
    }
  };

  // ---------- ТЕЛЕФОН ----------
  if (phoneInput) {
    phoneInput.addEventListener('input', () => {
      let raw = phoneInput.value;

      let digits = raw.replace(/[^\d+]/g, '');
      if (!digits) {
        phoneInput.value = '+';
        if (phoneCountry) phoneCountry.textContent = '';
        clearValidationState(phoneInput);
        return;
      }
      if (!digits.startsWith('+')) {
        if (digits.startsWith('8')) digits = '+7' + digits.slice(1);
        else digits = '+' + digits;
      }

      // Определяем страну по коду
      let country = null;
      let national = '';
      let code = '';
      if (digits.startsWith('+998')) { country = 'UZ'; national = digits.slice(4); code = '+998'; }
      else if (digits.startsWith('+375')) { country = 'BY'; national = digits.slice(4); code = '+375'; }
      else if (digits.startsWith('+7')) { country = 'RU'; national = digits.slice(2); code = '+7'; }
      else {
        phoneInput.value = digits;
        if (phoneCountry) phoneCountry.textContent = '';
        clearValidationState(phoneInput);
        return;
      }

      // Ограничиваем длину
      const max = COUNTRIES[country].maxNational;
      if (national.length > max) {
        national = national.slice(0, max);
      }

      const full = code + national;

      // Форматируем через AsYouType (пробелы)
      if (window.libphonenumber && window.libphonenumber.AsYouType) {
        const formatter = new window.libphonenumber.AsYouType();
        phoneInput.value = formatter.input(full);
      } else {
        phoneInput.value = full;
      }

      if (phoneCountry) phoneCountry.textContent = COUNTRIES[country].short;

      // Проверяем, когда длина достигнута
      if (national.length === max) {
        if (isPhoneValid(full, country, national)) {
          setValidState(phoneInput);
        } else {
          showError(phoneInput, 'Invalid prefix for ' + COUNTRIES[country].short);
        }
      } else {
        clearValidationState(phoneInput);
        clearError(phoneInput);
      }
    });

    phoneInput.addEventListener('blur', () => {
      if (phoneInput.value === '+' || phoneInput.value === '') {
        phoneInput.value = '+';
        if (phoneCountry) phoneCountry.textContent = '';
        clearValidationState(phoneInput);
        return;
      }
      validateTextInput(phoneInput);
    });
  }

  // Проверка валидности: сначала ручная проверка префикса, потом (опционально) libphonenumber
  function isPhoneValid(full, country, national) {
    const prefix = national.slice(0, 2);
    if (!COUNTRIES[country].prefixes.includes(prefix)) return false;
    // Дополнительная проверка через библиотеку, если доступна
    if (window.libphonenumber && window.libphonenumber.parsePhoneNumberFromString) {
      const pn = window.libphonenumber.parsePhoneNumberFromString(full);
      if (pn && pn.isValid && pn.isValid()) return true;
      // Если библиотека вернула false, но ручная проверка прошла — доверяем ручной
      // (на случай min-сборки без префиксов)
    }
    return true;
  }

  // ---------- Хелперы ----------
  function getFieldWrapper(input) {
    return input.closest('.field') || input.closest('.checkbox') || input.closest('.photo-upload');
  }

  function setValidState(input) {
    const field = input.closest('.field');
    if (!field) return;
    field.classList.remove('error');
    field.classList.add('valid');
    const errorEl = field.querySelector('.field-error');
    if (errorEl) errorEl.textContent = '';
  }

  function clearValidationState(input) {
    const field = input.closest('.field');
    if (!field) return;
    field.classList.remove('valid');
  }

  function showError(input, message) {
    const field = getFieldWrapper(input);
    if (!field) return;
    field.classList.remove('valid');
    field.classList.add('error');
    let errorEl = field.querySelector('.field-error');
    if (!errorEl) {
      errorEl = document.createElement('span');
      errorEl.className = 'field-error';
      field.appendChild(errorEl);
    }
    errorEl.textContent = message;
  }

  function clearError(input) {
    const field = getFieldWrapper(input);
    if (!field) return;
    field.classList.remove('error');
    const errorEl = field.querySelector('.field-error');
    if (errorEl) errorEl.textContent = '';
  }

  // ---------- Валидация текстовых полей ----------
  function validateTextInput(input) {
    const value = input.value.trim();
    clearValidationState(input);

    if (!value || (input.name === 'phone' && value === '+')) {
      showError(input, 'This field is required');
      return false;
    }

    // LOCATION
    if (input.name === 'location') {
      const commaCount = (value.match(/,/g) || []).length;
      if (commaCount !== 1) {
        showError(input, 'Exactly one comma required. Example: Minsk, Belarus');
        return false;
      }
      if (/\s,/.test(value)) {
        showError(input, 'Remove the space before the comma');
        return false;
      }
      const parts = value.split(',').map(p => p.trim());
      if (parts.length !== 2 || !parts[0] || !parts[1]) {
        showError(input, 'Format: City, Country. Example: Minsk, Belarus');
        return false;
      }
      const wordPattern = /^[A-Za-zА-Яа-яЁё]+(?:[\s\-][A-Za-zА-Яа-яЁё]+)*$/;
      if (!wordPattern.test(parts[0])) {
        showError(input, 'City: letters, spaces and hyphens only');
        return false;
      }
      if (!wordPattern.test(parts[1])) {
        showError(input, 'Country: letters, spaces and hyphens only');
        return false;
      }
      if (/\s{2,}/.test(value)) {
        showError(input, 'Remove double spaces');
        return false;
      }
    }

    // EMAIL
    if (input.name === 'email') {
      if (!/^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/.test(value)) {
        showError(input, 'Invalid e-mail. Example: name@example.com');
        return false;
      }
      const [local, domain] = value.split('@');
      if (local.startsWith('.') || local.endsWith('.')) {
        showError(input, 'Dot cannot be at the start/end of the name');
        return false;
      }
      if (/\.\./.test(local)) {
        showError(input, 'Two dots in a row in the name');
        return false;
      }
      if (/^[.\-]|[.\-]$/.test(domain)) {
        showError(input, 'Domain cannot start/end with a dot or hyphen');
        return false;
      }
      if (/\.\./.test(domain)) {
        showError(input, 'Two dots in a row in the domain');
        return false;
      }
      const domainParts = domain.split('.');
      for (const part of domainParts) {
        if (!part) {
          showError(input, 'Empty domain segment');
          return false;
        }
        if (part.startsWith('-') || part.endsWith('-')) {
          showError(input, 'Hyphen cannot be at the start/end of a domain segment');
          return false;
        }
      }
      const tld = domainParts[domainParts.length - 1];
      if (!/^[A-Za-z]{2,}$/.test(tld)) {
        showError(input, 'Invalid domain zone (e.g. .com, .by)');
        return false;
      }
    }

    // INSTAGRAM
    if (input.name === 'instagram') {
      if (!value.startsWith('@')) {
        showError(input, 'Instagram must start with @. Example: @username');
        return false;
      }
      const username = value.slice(1);
      if (!/^[A-Za-z0-9._]{1,30}$/.test(username)) {
        showError(input, 'Username: 1-30 chars, letters, numbers, dots, underscores');
        return false;
      }
    }

    // MEASUREMENTS
    if (['hips', 'waist', 'chest', 'height'].includes(input.name)) {
      if (!/^\d+$/.test(value)) {
        showError(input, 'Digits only, no "cm", spaces or dots. Example: 90');
        return false;
      }
    }

    // PHONE — финальная проверка
    if (input.name === 'phone') {
      const digits = value.replace(/[^\d+]/g, '');
      let country = null;
      let national = '';
      if (digits.startsWith('+998')) { country = 'UZ'; national = digits.slice(4); }
      else if (digits.startsWith('+375')) { country = 'BY'; national = digits.slice(4); }
      else if (digits.startsWith('+7')) { country = 'RU'; national = digits.slice(2); }

      if (!country) {
        showError(input, 'Only RU (+7), BY (+375) and UZ (+998) are allowed');
        return false;
      }
      const max = COUNTRIES[country].maxNational;
      if (national.length !== max) {
        showError(input, 'Wrong length for ' + COUNTRIES[country].short + ' (must be ' + max + ' digits)');
        return false;
      }
      if (!isPhoneValid(value, country, national)) {
        showError(input, 'Invalid prefix for ' + COUNTRIES[country].short);
        return false;
      }
    }

    if (!input.checkValidity()) {
      let msg = 'Invalid value';
      if (input.validity.patternMismatch) msg = input.title || 'Invalid format';
      else if (input.validity.typeMismatch) msg = 'Invalid format';
      else if (input.validity.tooShort) msg = `Minimum ${input.minLength} characters`;
      else if (input.validity.tooLong) msg = `Maximum ${input.maxLength} characters`;
      else if (input.validity.rangeOverflow) msg = 'Date is too late';
      else if (input.validity.rangeUnderflow) msg = 'Date is too early';
      showError(input, msg);
      return false;
    }

    clearError(input);
    setValidState(input);
    return true;
  }

  // ---------- Файлы / Чекбоксы ----------
  function validateFile(input) {
    const file = input.files[0];
    const field = input.closest('.photo-upload');
    if (!file) {
      if (field) field.classList.add('error');
      return false;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      showError(input, 'Allowed: JPG, PNG, WEBP');
      return false;
    }
    if (file.size > MAX_SIZE) {
      showError(input, 'File is larger than 10 MB');
      return false;
    }
    if (field) field.classList.remove('error');
    return true;
  }

  function validateCheckbox(input) {
    if (!input.checked) {
      showError(input, 'Required');
      return false;
    }
    clearError(input);
    return true;
  }

  fileInputs.forEach(input => {
    input.addEventListener('change', () => {
      const label = input.closest('.photo-upload');
      if (!label) return;
      const oldPreview = label.querySelector('img.preview');
      if (oldPreview) oldPreview.remove();
      const file = input.files[0];
      if (!file) { label.classList.remove('filled'); return; }
      if (!ALLOWED_TYPES.includes(file.type)) {
        showError(input, 'Allowed: JPG, PNG, WEBP');
        label.classList.add('error');
        label.classList.remove('filled');
        return;
      }
      if (file.size > MAX_SIZE) {
        showError(input, 'File is larger than 10 MB');
        label.classList.add('error');
        label.classList.remove('filled');
        return;
      }
      clearError(input);
      label.classList.remove('error');
      label.classList.add('filled');
      const reader = new FileReader();
      reader.onload = e => {
        const img = document.createElement('img');
        img.src = e.target.result;
        img.className = 'preview';
        img.alt = 'preview';
        label.appendChild(img);
      };
      reader.readAsDataURL(file);
    });
  });

  function validateForm() {
    let valid = true;
    inputs.forEach(input => { if (!validateTextInput(input)) valid = false; });
    fileInputs.forEach(input => { if (!validateFile(input)) valid = false; });
    checkboxes.forEach(input => { if (!validateCheckbox(input)) valid = false; });
    return valid;
  }

  inputs.forEach(input => {
    input.addEventListener('input', () => {
      const field = getFieldWrapper(input);
      if (field && (field.classList.contains('error') || field.classList.contains('valid'))) {
        validateTextInput(input);
      }
    });
    input.addEventListener('blur', () => {
      if (input.name !== 'phone') validateTextInput(input);
    });
  });

  checkboxes.forEach(cb => {
    cb.addEventListener('change', () => validateCheckbox(cb));
  });

  function resetForm() {
    form.reset();
    if (phoneCountry) phoneCountry.textContent = '';
    if (phoneInput) phoneInput.value = '+';
    document.querySelectorAll('.photo-upload').forEach(label => {
      label.classList.remove('filled', 'error');
      const preview = label.querySelector('img.preview');
      if (preview) preview.remove();
      const errorEl = label.querySelector('.field-error');
      if (errorEl) errorEl.textContent = '';
    });
    document.querySelectorAll('.field.error, .checkbox.error, .field.valid').forEach(el => {
      el.classList.remove('error', 'valid');
      const errorEl = el.querySelector('.field-error');
      if (errorEl) errorEl.textContent = '';
    });
    const summary = form.querySelector('.form-error-summary, .form-success');
    if (summary) summary.textContent = '';
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    let summary = form.querySelector('.form-error-summary, .form-success');
    if (!summary) {
      summary = document.createElement('p');
      summary.className = 'form-error-summary';
      submitBtn.before(summary);
    }
    summary.className = 'form-error-summary';
    summary.textContent = '';

    if (!validateForm()) {
      summary.textContent = 'Make sure all fields, photos and checkboxes are filled correctly.';
      const firstError = form.querySelector('.error');
      if (firstError) firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    try {
      submitBtn.disabled = true;
      summary.textContent = 'Sending...';
      const data = new FormData(form);
      const response = await fetch(SERVER_URL, { method: 'POST', body: data });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.message || 'Server error');
      }
      resetForm();
      if (modal) {
        modal.classList.add('active');
        const newCloseBtn = closeBtn.cloneNode(true);
        closeBtn.replaceWith(newCloseBtn);
        newCloseBtn.addEventListener('click', () => modal.classList.remove('active'));
        modal.addEventListener('click', (event) => {
          if (event.target === modal) modal.classList.remove('active');
        }, { once: true });
      }
    } catch (err) {
      summary.className = 'form-error-summary';
      summary.textContent = err.message || 'Failed to send. Please try again later.';
    } finally {
      submitBtn.disabled = false;
    }
  });
});