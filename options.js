/* joBEE Fill options — profile editor + security settings.
   Data lives only in this browser (JobeeVault): plain, or AES-GCM
   encrypted when the passphrase lock is on. No network anywhere. */
(function () {
  'use strict';

  var schema = window.JobeeSchema;
  var vault = window.JobeeVault;
  var form = document.getElementById('profileForm');
  var statusEl = document.getElementById('status');
  var toastEl = document.getElementById('toast');
  var inputs = {};
  var confirmInput = null;
  var sameCheckbox = null;
  var sectionCounts = {};
  var state = { protected: false, locked: false };
  var pendingImport = null; /* parsed encrypted backup awaiting passphrase */
  var toastTimer = null;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function svgIcon(paths) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    paths.forEach(function (d) {
      var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    });
    return svg;
  }
  function setStatus(parts) {
    statusEl.textContent = '';
    (Array.isArray(parts) ? parts : [parts]).forEach(function (part) {
      statusEl.appendChild(typeof part === 'string' ? document.createTextNode(part) : part);
    });
  }
  function strong(text) { return el('strong', '', text); }
  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 3200);
  }
  function setSecurityError(text) {
    document.getElementById('securityError').textContent = text || '';
  }

  /* ---------- form building ---------- */
  function eyeButton(input, labelBn) {
    var btn = el('button', 'eye-btn');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'দেখাও / লুকাও · Show or hide ' + labelBn);
    btn.appendChild(svgIcon([
      'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z',
      'M12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z'
    ]));
    btn.addEventListener('click', function () {
      input.type = input.type === 'password' ? 'text' : 'password';
      input.focus();
    });
    return btn;
  }

  function pillBar(title, sectionId) {
    var bar = el('div', 'pill-bar');
    bar.appendChild(el('span', '', title));
    if (sectionId) {
      var count = el('span', 'pill-count', '–');
      bar.appendChild(count);
      sectionCounts[sectionId] = count;
    }
    return bar;
  }

  function makeInput(field) {
    var input;
    if (field.type === 'select') {
      input = document.createElement('select');
      var empty = document.createElement('option');
      empty.value = '';
      empty.textContent = 'Select';
      input.appendChild(empty);
      (field.options || []).forEach(function (optionText) {
        var option = document.createElement('option');
        option.value = optionText;
        option.textContent = optionText;
        input.appendChild(option);
      });
    } else if (field.type === 'textarea') {
      input = document.createElement('textarea');
      input.placeholder = field.placeholder || '';
    } else {
      input = document.createElement('input');
      var sensitive = schema.SENSITIVE_KEYS.indexOf(field.key) !== -1;
      /* NID / birth reg / passport / mobile stay masked until the eye is tapped */
      input.type = sensitive ? 'password' : (field.type || 'text');
      input.placeholder = field.placeholder || '';
      if (field.key === 'mobile' || field.key === 'nid' || field.key === 'birthReg') {
        input.inputMode = 'numeric';
      }
      if (sensitive) input.autocomplete = 'off';
    }
    input.id = 'field-' + field.key;
    input.name = field.key;
    input.addEventListener('input', refreshProgress);
    input.addEventListener('change', refreshProgress);
    inputs[field.key] = input;
    return input;
  }

  /* One row exactly like the real application form:
     bold label right-aligned on the left, wide input on the right. */
  function makeRow(field, labelText) {
    var row = el('div', 'frow');
    var label = el('label', 'frow-label', labelText);
    label.htmlFor = 'field-' + field.key;
    row.appendChild(label);
    var cell = el('div', 'frow-input');
    var input = makeInput(field);
    if (schema.SENSITIVE_KEYS.indexOf(field.key) !== -1) {
      var wrap = el('span', 'masked-wrap');
      wrap.appendChild(input);
      wrap.appendChild(eyeButton(input, field.labelEn));
      cell.appendChild(wrap);
    } else {
      cell.appendChild(input);
    }
    row.appendChild(cell);
    return row;
  }

  function basicLabel(field) {
    /* Bangla-name rows carry a Bangla label, the rest English — as on the form */
    return /Bn$/.test(field.key) ? field.labelBn : field.labelEn;
  }

  function confirmMobileRow() {
    var row = el('div', 'frow');
    var label = el('label', 'frow-label', 'Confirm Mobile Number');
    label.htmlFor = 'field-confirmMobile';
    row.appendChild(label);
    var cell = el('div', 'frow-input');
    var wrap = el('span', 'masked-wrap');
    confirmInput = document.createElement('input');
    confirmInput.type = 'password';
    confirmInput.id = 'field-confirmMobile';
    confirmInput.name = 'confirmMobile';
    confirmInput.placeholder = '01XXXXXXXXX';
    confirmInput.inputMode = 'numeric';
    confirmInput.autocomplete = 'off';
    /* not stored separately: it mirrors Mobile Number, both ways */
    confirmInput.addEventListener('input', function () {
      inputs.mobile.value = confirmInput.value;
      refreshProgress();
    });
    wrap.appendChild(confirmInput);
    wrap.appendChild(eyeButton(confirmInput, 'Confirm Mobile Number'));
    cell.appendChild(wrap);
    row.appendChild(cell);
    return row;
  }

  var ADDRESS_KEYS = ['CareOf', 'VillageRoadHouse', 'District', 'Upazila', 'PostOffice', 'PostCode'];

  function syncPermanentFromPresent() {
    ADDRESS_KEYS.forEach(function (part) {
      inputs['permanent' + part].value = inputs['present' + part].value;
      inputs['permanent' + part].disabled = !!(sameCheckbox && sameCheckbox.checked);
    });
  }

  function buildForm() {
    form.appendChild(pillBar('Application Form · আবেদন ফর্ম'));
    form.appendChild(el('p', 'form-note',
      'আসল সরকারি আবেদন ফর্মের মতোই সাজানো। সনদপত্রে যেভাবে আছে ঠিক সেভাবে লিখো, ' +
      'যেটা দিতে চাও না খালি রাখো। NID, মোবাইল লুকানো থাকে — চোখের বোতামে দেখা যাবে।'));

    /* ---- Basic Information, exact real-form order ---- */
    var basic = el('section', 'form-section');
    basic.id = 'sec-personal';
    basic.appendChild(pillBar('Basic Information', 'personal'));
    schema.FIELDS
      .filter(function (field) { return field.section === 'personal'; })
      .forEach(function (field) {
        basic.appendChild(makeRow(field, basicLabel(field)));
        if (field.key === 'mobile') {
          basic.appendChild(confirmMobileRow());
          inputs.mobile.addEventListener('input', function () {
            if (confirmInput) confirmInput.value = inputs.mobile.value;
          });
        }
      });
    form.appendChild(basic);

    /* ---- Present / Permanent address, side by side ---- */
    var address = el('section', 'form-section');
    address.id = 'sec-address';
    var columns = el('div', 'address-columns');
    [['present', 'Present Address (বর্তমান ঠিকানা)'],
     ['permanent', 'Permanent Address (স্থায়ী ঠিকানা)']].forEach(function (scope) {
      var column = el('div', 'address-column');
      var top = el('div', 'address-top');
      if (scope[0] === 'permanent') {
        var sameLabel = el('label', 'same-check');
        sameCheckbox = document.createElement('input');
        sameCheckbox.type = 'checkbox';
        sameCheckbox.id = 'sameAsPresent';
        sameCheckbox.addEventListener('change', function () {
          if (sameCheckbox.checked) syncPermanentFromPresent();
          else ADDRESS_KEYS.forEach(function (part) {
            inputs['permanent' + part].disabled = false;
          });
          refreshProgress();
          if (sameCheckbox.checked) {
            setStatus(['স্থায়ী ঠিকানায় বর্তমান ঠিকানা বসানো হয়েছে। ', strong('Save'), ' চাপতে ভুলো না।']);
          }
        });
        sameLabel.appendChild(sameCheckbox);
        sameLabel.appendChild(document.createTextNode(' Same as Present Address'));
        top.appendChild(sameLabel);
      }
      column.appendChild(top);
      column.appendChild(pillBar(scope[1], scope[0]));
      schema.FIELDS
        .filter(function (field) { return field.section === scope[0]; })
        .forEach(function (field) {
          column.appendChild(makeRow(field, field.labelEn.split(' — ')[1] || field.labelEn));
        });
      columns.appendChild(column);
    });
    address.appendChild(columns);
    ADDRESS_KEYS.forEach(function (part) {
      inputs['present' + part].addEventListener('input', function () {
        if (sameCheckbox && sameCheckbox.checked) syncPermanentFromPresent();
      });
    });
    form.appendChild(address);

    /* ---- Education ---- */
    var education = el('section', 'form-section');
    education.id = 'sec-education';
    education.appendChild(pillBar('Education · শিক্ষাগত যোগ্যতা', 'education'));
    education.appendChild(el('p', 'form-note',
      'যে পরীক্ষা দাওনি বা এখনো শেষ হয়নি, সেই অংশ খালি রাখো।'));
    schema.LEVELS.forEach(function (level) {
      var block = el('div', 'edu-level');
      block.appendChild(el('h3', '', level[1] + ' · ' + level[2]));
      var grid = el('div', 'edu-grid');
      schema.FIELDS
        .filter(function (field) { return field.section === 'education' && field.level === level[0]; })
        .forEach(function (field) {
          grid.appendChild(makeRow(field, field.labelEn.split(' — ')[1] || field.labelEn));
        });
      block.appendChild(grid);
      education.appendChild(block);
    });
    form.appendChild(education);

    /* ---- Other ---- */
    var other = el('section', 'form-section');
    other.id = 'sec-other';
    other.appendChild(pillBar('Other Information · অন্যান্য তথ্য', 'other'));
    schema.FIELDS
      .filter(function (field) { return field.section === 'other'; })
      .forEach(function (field) {
        other.appendChild(makeRow(field, field.labelEn));
      });
    form.appendChild(other);
  }

  function fillForm(profile) {
    schema.FIELDS.forEach(function (field) {
      var input = inputs[field.key];
      if (!input) return;
      var value = profile[field.key] || '';
      if (field.type === 'select' && value &&
          !Array.prototype.some.call(input.options, function (o) { return o.value === value; })) {
        var option = document.createElement('option');
        option.value = value;
        option.textContent = value;
        input.appendChild(option);
      }
      input.value = value;
    });
    if (confirmInput) confirmInput.value = profile.mobile || '';
    if (sameCheckbox) sameCheckbox.checked = false;
    ADDRESS_KEYS.forEach(function (part) {
      if (inputs['permanent' + part]) inputs['permanent' + part].disabled = false;
    });
    refreshProgress();
  }

  function readForm() {
    var profile = schema.emptyProfile();
    schema.FIELDS.forEach(function (field) {
      profile[field.key] = String(inputs[field.key].value || '').trim();
    });
    return profile;
  }

  function refreshProgress() {
    var profile = readForm();
    var c = schema.completeness(profile);
    document.getElementById('overallCount').textContent = c.filled + ' / ' + c.total;
    document.getElementById('overallBar').style.transform =
      'scaleX(' + (c.total ? c.filled / c.total : 0) + ')';
    var toolbarCount = document.getElementById('toolbarCount');
    if (toolbarCount) toolbarCount.textContent = c.filled + ' / ' + c.total + ' fields';
    var toolbarBar = document.getElementById('toolbarBar');
    if (toolbarBar) {
      toolbarBar.style.transform = 'scaleX(' + (c.total ? c.filled / c.total : 0) + ')';
    }
    var counts = schema.sectionCompleteness(profile);
    schema.SECTIONS.forEach(function (section) {
      var s = counts[section.id];
      if (sectionCounts[section.id]) {
        var done = s.total > 0 && s.filled === s.total;
        sectionCounts[section.id].textContent =
          (done ? '✓ ' : '') + s.filled + '/' + s.total;
        sectionCounts[section.id].classList.toggle('done', done);
      }
    });
    return c;
  }

  function refreshStatus(profile) {
    var c = schema.completeness(profile);
    setStatus([strong(c.filled + ' / ' + c.total), ' fields সেভ আছে']);
  }

  /* ---------- security UI ---------- */
  function renderSecurity() {
    var badge = document.getElementById('securityBadge');
    var statusBox = document.getElementById('securityStatus');
    statusBox.textContent = '';
    if (!state.protected) {
      badge.textContent = 'Not protected';
      statusBox.appendChild(strong('এখন passphrase lock চালু নেই। '));
      statusBox.appendChild(document.createTextNode(
        'তথ্য এই ব্রাউজারেই আছে, কিন্তু encryption ছাড়া। এই কম্পিউটার বা browser profile ' +
        'অন্য কারো হাতে গেলে সে তথ্য পড়তে পারবে। Lock চালু করলে passphrase ছাড়া পড়া যাবে না।'));
      document.getElementById('enableLockBox').hidden = false;
      document.getElementById('manageLockBox').hidden = true;
    } else {
      badge.textContent = state.locked ? 'Locked' : 'Protected';
      statusBox.appendChild(strong('Passphrase lock চালু আছে · Protected. '));
      statusBox.appendChild(document.createTextNode(
        'Profile AES-GCM encryption-এ সেভ থাকে। Browser বন্ধ করলে, Lock now চাপলে, বা ' +
        '৩০ মিনিট ব্যবহার না করলে নিজে lock হয়ে যাবে। তবে unlock করা অবস্থায় এই কম্পিউটার ' +
        'ব্যবহার করতে পারলে তথ্য দেখা যাবে — lock মূলত সেভ করা তথ্য রক্ষা করে।'));
      document.getElementById('enableLockBox').hidden = true;
      document.getElementById('manageLockBox').hidden = false;
    }
  }

  function applyState() {
    var locked = state.protected && state.locked;
    document.getElementById('lockCard').hidden = !locked;
    document.getElementById('mainArea').hidden = locked;
    document.getElementById('toolbar').hidden = locked;
    document.getElementById('overallBox').hidden = locked;
    renderSecurity();
    if (locked) {
      setTimeout(function () { document.getElementById('unlockPass').focus(); }, 60);
    }
  }

  function refresh() {
    return vault.status().then(function (status) {
      state = status;
      applyState();
      if (status.protected && status.locked) return null;
      return vault.loadProfile().then(function (profile) {
        fillForm(profile);
        refreshStatus(profile);
        if (window.location.hash === '#security') {
          document.getElementById('security').scrollIntoView();
        }
      });
    }).catch(function () {
      setStatus('Profile পড়া যায়নি। Page-টা reload করে আবার চেষ্টা করো।');
    });
  }

  /* ---------- unlock ---------- */
  function tryUnlock() {
    var passInput = document.getElementById('unlockPass');
    var errorEl = document.getElementById('unlockError');
    if (!passInput.value) {
      errorEl.textContent = 'Passphrase লিখো। · Type your passphrase.';
      passInput.focus();
      return;
    }
    var btn = document.getElementById('unlockBtn');
    btn.disabled = true;
    errorEl.textContent = 'Unlock হচ্ছে…';
    vault.unlock(passInput.value).then(function (profile) {
      passInput.value = '';
      errorEl.textContent = '';
      state.locked = false;
      applyState();
      fillForm(profile);
      refreshStatus(profile);
      showToast('Unlock হয়েছে · Profile খুলেছে');
    }).catch(function (error) {
      errorEl.textContent = error && error.code === 'WRONG_PASSPHRASE'
        ? 'Passphrase মেলেনি। আবার চেষ্টা করো। · Wrong passphrase, try again.'
        : 'Unlock হয়নি। আবার চেষ্টা করো।';
      var card = document.getElementById('lockCard');
      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');
      passInput.select();
    }).then(function () { btn.disabled = false; });
  }
  document.getElementById('unlockBtn').addEventListener('click', tryUnlock);
  document.getElementById('unlockPass').addEventListener('keydown', function (event) {
    if (event.key === 'Enter') tryUnlock();
  });

  /* ---------- save ---------- */
  document.getElementById('saveBtn').addEventListener('click', function () {
    var profile = readForm();
    vault.saveProfile(profile).then(function () {
      var c = schema.completeness(profile);
      setStatus([strong('সেভ হয়েছে। '), c.filled + ' / ' + c.total +
        ' fields — এখন যেকোনো আবেদন ফর্মে গিয়ে Fill চাপো।']);
      showToast('সেভ হয়েছে · ' + c.filled + ' / ' + c.total + ' fields');
    }).catch(function (error) {
      if (error && error.code === 'LOCKED') {
        state.locked = true;
        applyState();
        return;
      }
      setStatus('সেভ হয়নি: ' + String((error && error.message) || error));
    });
  });

  /* ---------- enable / manage lock ---------- */
  document.getElementById('enableLockBtn').addEventListener('click', function () {
    var pass = document.getElementById('newPass').value;
    var pass2 = document.getElementById('newPass2').value;
    setSecurityError('');
    if (pass.length < 6) {
      setSecurityError('Passphrase কমপক্ষে ৬ অক্ষরের হতে হবে। মনে রাখার মতো একটা দাও।');
      return;
    }
    if (pass !== pass2) {
      setSecurityError('দুই জায়গায় passphrase এক হয়নি। আবার লিখো।');
      return;
    }
    var sure = window.confirm(
      'Passphrase lock চালু হচ্ছে।\n\n' +
      'Passphrase ভুলে গেলে profile-এর তথ্য আর ফেরত পাওয়া যাবে না।\n' +
      'Backup Export করে রেখেছো তো?\n\n' +
      'চালু করতে OK চাপো।');
    if (!sure) return;
    /* save what is on screen first, so nothing typed is left unencrypted */
    vault.saveProfile(readForm()).then(function () {
      return vault.enableLock(pass);
    }).then(function (profile) {
      document.getElementById('newPass').value = '';
      document.getElementById('newPass2').value = '';
      state = { protected: true, locked: false };
      applyState();
      fillForm(profile);
      refreshStatus(profile);
      showToast('Passphrase lock চালু হয়েছে · Protected');
      setStatus([strong('সুরক্ষিত হয়েছে। '),
        'এখন থেকে profile encrypted থাকবে। Browser বন্ধ করলে unlock করতে হবে।']);
    }).catch(function (error) {
      setSecurityError('Lock চালু হয়নি: ' + String((error && error.message) || error));
    });
  });

  document.getElementById('lockNowBtn').addEventListener('click', function () {
    vault.lock().then(function () {
      state.locked = true;
      fillForm(schema.emptyProfile()); /* clear secrets from the screen */
      applyState();
      showToast('Lock করা হয়েছে');
    });
  });

  document.getElementById('changePassBtn').addEventListener('click', function () {
    var current = document.getElementById('currentPass').value;
    var next = document.getElementById('changePass').value;
    setSecurityError('');
    if (!current) { setSecurityError('আগে এখনকার passphrase লিখো।'); return; }
    if (next.length < 6) { setSecurityError('নতুন passphrase কমপক্ষে ৬ অক্ষরের হতে হবে।'); return; }
    vault.saveProfile(readForm()).then(function () {
      return vault.changePassphrase(current, next);
    }).then(function () {
      document.getElementById('currentPass').value = '';
      document.getElementById('changePass').value = '';
      showToast('Passphrase বদলানো হয়েছে');
      setStatus([strong('Passphrase বদলেছে। '), 'পরের বার নতুন passphrase দিয়ে unlock করতে হবে।']);
    }).catch(function (error) {
      setSecurityError(error && error.code === 'WRONG_PASSPHRASE'
        ? 'এখনকার passphrase মেলেনি। আবার চেষ্টা করো।'
        : 'Passphrase বদলানো যায়নি: ' + String((error && error.message) || error));
    });
  });

  document.getElementById('disableLockBtn').addEventListener('click', function () {
    var current = document.getElementById('currentPass').value;
    setSecurityError('');
    if (!current) { setSecurityError('Lock বন্ধ করতে এখনকার passphrase লিখো।'); return; }
    var sure = window.confirm(
      'Passphrase lock বন্ধ হয়ে যাবে।\n' +
      'তথ্য আবার encryption ছাড়া এই ব্রাউজারেই সেভ থাকবে।\n\n' +
      'বন্ধ করতে OK চাপো।');
    if (!sure) return;
    vault.saveProfile(readForm()).then(function () {
      return vault.disableLock(current);
    }).then(function (profile) {
      document.getElementById('currentPass').value = '';
      document.getElementById('changePass').value = '';
      state = { protected: false, locked: false };
      applyState();
      fillForm(profile);
      refreshStatus(profile);
      showToast('Passphrase lock বন্ধ হয়েছে');
    }).catch(function (error) {
      setSecurityError(error && error.code === 'WRONG_PASSPHRASE'
        ? 'Passphrase মেলেনি, lock বন্ধ হয়নি। আবার চেষ্টা করো।'
        : 'Lock বন্ধ করা যায়নি: ' + String((error && error.message) || error));
    });
  });

  /* ---------- export / import ---------- */
  function downloadJson(filename, data) {
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function doExport() {
    var profile = readForm();
    if (state.protected) {
      return vault.makeEncryptedBackupFromSession(profile).then(function (backup) {
        downloadJson('jobee-fill-backup-encrypted.json', backup);
        setStatus([strong('Encrypted backup নামানো হয়েছে। '),
          'এটা তোমার passphrase ছাড়া খুলবে না। Passphrase ভুলে গেলে backup-ও কাজ করবে না, মনে রেখো।']);
        showToast('Encrypted backup নামানো হয়েছে');
      });
    }
    var sure = window.confirm(
      'Backup file-এ তোমার NID, মোবাইলসহ সব তথ্য খোলা অবস্থায় থাকবে।\n' +
      'File-টা কারো কাছে পাঠিও না, নিরাপদ জায়গায় রাখো।\n\n' +
      'নামাতে OK চাপো।');
    if (!sure) return Promise.resolve();
    downloadJson('jobee-fill-profile.json', profile);
    setStatus([strong('Backup file নামানো হয়েছে। '),
      'এতে তোমার NID-সহ সব তথ্য আছে — কারো কাছে পাঠিও না। ' +
      'Passphrase lock চালু করলে backup-ও encrypted হবে।']);
    showToast('Backup নামানো হয়েছে');
    return Promise.resolve();
  }
  document.getElementById('exportBtn').addEventListener('click', function () {
    doExport().catch(function (error) {
      setStatus('Export হয়নি: ' + String((error && error.message) || error));
    });
  });
  document.getElementById('exportBeforeLockBtn').addEventListener('click', function () {
    doExport().catch(function (error) {
      setStatus('Export হয়নি: ' + String((error && error.message) || error));
    });
  });

  function applyImported(profile) {
    var checked = schema.validateImport(profile);
    if (!checked.ok) {
      setStatus(checked.error);
      showToast('Import হয়নি — file-টা ঠিক নয়');
      return Promise.resolve();
    }
    fillForm(checked.profile);
    return vault.saveProfile(checked.profile).then(function () {
      var c = schema.completeness(checked.profile);
      setStatus([strong('Import হয়েছে। '), c.filled + ' / ' + c.total + ' fields সেভ আছে।']);
      showToast('Import হয়েছে · ' + c.filled + ' / ' + c.total + ' fields');
    });
  }

  var importFile = document.getElementById('importFile');
  document.getElementById('importBtn').addEventListener('click', function () {
    importFile.click();
  });
  importFile.addEventListener('change', function () {
    var file = importFile.files && importFile.files[0];
    if (!file) return;
    if (file.size > 262144) {
      setStatus('File-টা অনেক বড় (256 KB-এর বেশি), এটা joBEE Fill-এর backup মনে হচ্ছে না।');
      importFile.value = '';
      return;
    }
    file.text().then(function (text) {
      var parsed = JSON.parse(text);
      if (parsed && parsed.kind === 'jobee-fill-encrypted-backup') {
        pendingImport = parsed;
        document.getElementById('importPassBox').hidden = false;
        document.getElementById('importPass').focus();
        setStatus('এটা encrypted backup। খুলতে backup-এর passphrase দাও।');
        return null;
      }
      return applyImported(parsed);
    }).catch(function () {
      setStatus('Import হয়নি — file-টা ঠিক JSON কিনা দেখো। Export করা file-টাই দাও।');
    }).then(function () { importFile.value = ''; });
  });
  document.getElementById('importPassBtn').addEventListener('click', function () {
    if (!pendingImport) return;
    var pass = document.getElementById('importPass').value;
    if (!pass) {
      setStatus('Backup-এর passphrase লিখো।');
      return;
    }
    vault.openEncryptedBackup(pendingImport, pass).then(function (profile) {
      pendingImport = null;
      document.getElementById('importPass').value = '';
      document.getElementById('importPassBox').hidden = true;
      return applyImported(profile);
    }).catch(function () {
      setStatus('Backup খোলেনি — passphrase মেলেনি। আবার চেষ্টা করো।');
    });
  });
  document.getElementById('importPassCancel').addEventListener('click', function () {
    pendingImport = null;
    document.getElementById('importPass').value = '';
    document.getElementById('importPassBox').hidden = true;
    setStatus('Import বাতিল করা হয়েছে।');
  });

  /* ---------- clear / demo ---------- */
  document.getElementById('clearBtn').addEventListener('click', function () {
    var sure = window.confirm(
      'সব তথ্য মুছে যাবে — নাম, NID, ঠিকানা, শিক্ষা সব। ' +
      'Passphrase lock-ও মুছে যাবে।\n' +
      'আগে Export করে backup রাখোনি তো?\n\n' +
      'মুছতে চাইলে OK চাপো।');
    if (!sure) return;
    vault.clearAll().then(function () {
      state = { protected: false, locked: false };
      applyState();
      fillForm(schema.emptyProfile());
      setStatus([strong('সব মুছে ফেলা হয়েছে। '), 'Profile এখন খালি।']);
      showToast('সব তথ্য মুছে ফেলা হয়েছে');
    });
  });

  document.getElementById('demoBtn').addEventListener('click', function () {
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.runtime) {
      chrome.tabs.create({ url: chrome.runtime.getURL('demo.html') });
    } else {
      window.open('demo.html', '_blank');
    }
  });

  buildForm();
  refresh();
})();
