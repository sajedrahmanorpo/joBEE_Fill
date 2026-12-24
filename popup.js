/* joBEE Fill popup — fill / capture the current tab on demand.
   Permissions used: storage, activeTab, scripting. Nothing else.
   Profile data comes from JobeeVault (plain or passphrase-encrypted).
   Before any fill, the target site domain is shown for confirmation. */
(function () {
  'use strict';

  var schema = window.JobeeSchema;
  var vault = window.JobeeVault;
  var ringValue = document.getElementById('ringValue');
  var ringCount = document.getElementById('ringCount');
  var ringPct = document.getElementById('ringPct');
  var profileNote = document.getElementById('profileNote');
  var chipsEl = document.getElementById('sectionChips');
  var resultEl = document.getElementById('result');
  var fillBtn = document.getElementById('fillBtn');
  var captureBtn = document.getElementById('captureBtn');
  var editBtn = document.getElementById('editBtn');
  var lockCard = document.getElementById('lockCard');
  var unlockPass = document.getElementById('unlockPass');
  var unlockBtn = document.getElementById('unlockBtn');
  var unlockError = document.getElementById('unlockError');
  var securityText = document.getElementById('securityText');
  var securityBtn = document.getElementById('securityBtn');
  var confirmPanel = document.getElementById('confirmPanel');
  var confirmText = document.getElementById('confirmText');
  var confirmDomain = document.getElementById('confirmDomain');
  var confirmHint = document.getElementById('confirmHint');
  var confirmYes = document.getElementById('confirmYes');
  var confirmNo = document.getElementById('confirmNo');

  var RING_CIRCUMFERENCE = 2 * Math.PI * 32;
  ringValue.setAttribute('stroke-dasharray', String(RING_CIRCUMFERENCE));
  ringValue.setAttribute('stroke-dashoffset', String(RING_CIRCUMFERENCE));

  var state = { protected: false, locked: false };
  var pendingAction = null; /* {kind: 'fill'|'capture', tab: tab} */

  /* ---------- small DOM helpers (textContent only, never HTML strings) ---------- */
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
  function successCheck() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'check-draw');
    svg.setAttribute('viewBox', '0 0 32 32');
    svg.setAttribute('aria-hidden', 'true');
    var circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', '16'); circle.setAttribute('cy', '16'); circle.setAttribute('r', '14');
    var tick = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    tick.setAttribute('points', '10 16.5 14.5 21 22.5 11.5');
    svg.appendChild(circle);
    svg.appendChild(tick);
    return svg;
  }
  function showResult(nodes) {
    resultEl.textContent = '';
    (Array.isArray(nodes) ? nodes : [nodes]).forEach(function (node) {
      resultEl.appendChild(typeof node === 'string' ? document.createTextNode(node) : node);
    });
    resultEl.classList.remove('show');
    void resultEl.offsetWidth; /* restart the slide-in */
    resultEl.classList.add('show');
  }
  function strong(text) { return el('strong', '', text); }
  function mutedLine(text) {
    var p = el('p', 'muted small mt-6', text);
    return p;
  }

  /* ---------- profile / security state ---------- */
  var CHIP_GROUPS = [
    { label: 'Personal', sections: ['personal'] },
    { label: 'Address', sections: ['present', 'permanent'] },
    { label: 'Education', sections: ['education'] }
  ];
  function renderProfile(profile) {
    var c = schema.completeness(profile);
    var pct = c.total ? Math.round((c.filled / c.total) * 100) : 0;
    ringCount.textContent = c.filled + '/' + c.total;
    ringPct.textContent = pct + '% saved';
    /* set after paint so the ring animates from empty */
    requestAnimationFrame(function () {
      ringValue.setAttribute('stroke-dashoffset',
        String(RING_CIRCUMFERENCE * (1 - (c.total ? c.filled / c.total : 0))));
    });
    profileNote.textContent = c.filled === 0
      ? 'Profile খালি · Edit profile-এ তথ্য দাও'
      : 'Profile saved · প্রোফাইল সেভ আছে';
    var counts = schema.sectionCompleteness(profile);
    chipsEl.textContent = '';
    CHIP_GROUPS.forEach(function (group) {
      var filled = 0; var total = 0;
      group.sections.forEach(function (id) {
        filled += counts[id].filled;
        total += counts[id].total;
      });
      var done = total > 0 && filled === total;
      var chip = el('span', 'chip' + (done ? ' done' : ''));
      if (done) chip.appendChild(svgIcon(['M5 12.5l4.5 4.5L19 7.5']));
      chip.appendChild(document.createTextNode(group.label + ' ' + filled + '/' + total));
      chipsEl.appendChild(chip);
    });
  }
  function renderLocked() {
    ringCount.textContent = '–';
    ringPct.textContent = 'locked';
    ringValue.setAttribute('stroke-dashoffset', String(RING_CIRCUMFERENCE));
    profileNote.textContent = 'Profile encrypted · passphrase দিয়ে unlock করো';
    chipsEl.textContent = '';
    var chip = el('span', 'chip', 'Protected · সুরক্ষিত');
    chipsEl.appendChild(chip);
  }
  function renderSecurity() {
    securityBtn.hidden = false;
    if (!state.protected) {
      securityText.textContent = '';
      securityText.appendChild(strong('Not protected · '));
      securityText.appendChild(document.createTextNode(
        'passphrase lock চালু নেই। চালু করলে তথ্য encrypted থাকবে।'));
      securityBtn.textContent = 'Secure করো';
    } else if (state.locked) {
      securityText.textContent = '';
      securityText.appendChild(strong('Protected · সুরক্ষিত। '));
      securityText.appendChild(document.createTextNode('এখন locked আছে।'));
      securityBtn.hidden = true;
    } else {
      securityText.textContent = '';
      securityText.appendChild(strong('Protected · সুরক্ষিত। '));
      securityText.appendChild(document.createTextNode(
        'Browser বন্ধ করলে বা ৩০ মিনিট ব্যবহার না করলে নিজে lock হয়ে যাবে।'));
      securityBtn.textContent = 'Lock now';
    }
  }
  function applyState() {
    var locked = state.protected && state.locked;
    lockCard.hidden = !locked;
    fillBtn.disabled = locked;
    captureBtn.disabled = locked;
    editBtn.disabled = locked;
    renderSecurity();
    if (locked) {
      renderLocked();
      setTimeout(function () { unlockPass.focus(); }, 60);
    }
  }
  function refresh() {
    return vault.status().then(function (status) {
      state = status;
      applyState();
      if (status.protected && status.locked) return null;
      return vault.loadProfile().then(renderProfile);
    }).catch(function () {
      showResult('Profile পড়া যায়নি। Extension-টা reload করে আবার চেষ্টা করো।');
    });
  }

  /* ---------- unlock / lock ---------- */
  function tryUnlock() {
    var pass = unlockPass.value;
    if (!pass) {
      unlockError.textContent = 'Passphrase লিখো। · Type your passphrase.';
      unlockPass.focus();
      return;
    }
    unlockBtn.disabled = true;
    unlockError.textContent = 'Unlock হচ্ছে…';
    vault.unlock(pass).then(function (profile) {
      unlockPass.value = '';
      unlockError.textContent = '';
      state.locked = false;
      applyState();
      renderProfile(profile);
      showResult([strong('Unlock হয়েছে। '),
        document.createTextNode('এখন Fill this form চাপতে পারো।')]);
    }).catch(function (error) {
      unlockError.textContent = error && error.code === 'WRONG_PASSPHRASE'
        ? 'Passphrase মেলেনি। আবার চেষ্টা করো। · Wrong passphrase, try again.'
        : 'Unlock হয়নি। আবার চেষ্টা করো।';
      lockCard.classList.remove('shake');
      void lockCard.offsetWidth;
      lockCard.classList.add('shake');
      unlockPass.select();
    }).then(function () { unlockBtn.disabled = false; });
  }
  unlockBtn.addEventListener('click', tryUnlock);
  unlockPass.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') tryUnlock();
  });

  securityBtn.addEventListener('click', function () {
    if (!state.protected) {
      openOptions('#security');
      return;
    }
    vault.lock().then(function () {
      state.locked = true;
      applyState();
      showResult('Lock করা হয়েছে। Fill করতে হলে আবার unlock করতে হবে।');
    });
  });

  /* ---------- tab helpers ---------- */
  function hasChromeTabs() {
    return typeof chrome !== 'undefined' && chrome.tabs && chrome.scripting;
  }
  function activeTab() {
    if (!hasChromeTabs()) return Promise.reject(new Error('NO_CHROME_TABS'));
    return chrome.tabs.query({ active: true, currentWindow: true }).then(function (tabs) {
      var tab = tabs && tabs[0];
      if (!tab || !tab.id) throw new Error('No active tab found.');
      return tab;
    });
  }
  function domainOf(tab) {
    try {
      var url = new URL(tab.url || '');
      return url.hostname || url.protocol.replace(':', '');
    } catch (e) {
      return 'এই পেজ';
    }
  }
  function friendlyError(error) {
    var message = String((error && error.message) || error || '');
    if (error && error.code === 'LOCKED') {
      return [strong('Profile locked আছে। '),
        document.createTextNode('আগে উপরে passphrase দিয়ে unlock করো, তারপর Fill চাপো।')];
    }
    if (/Cannot access|chrome:\/\//i.test(message) || /extensions gallery/i.test(message)) {
      return [document.createTextNode(
        'এই পেজে Fill চলবে না — Chrome-এর নিজের পেজ (chrome://) বা Web Store-এ extension কাজ করে না। ' +
        'আবেদনের ওয়েবসাইটের ফর্ম পেজটা খুলে আবার চেষ্টা করো।'),
        mutedLine('Open the application form page on a normal website, then try again.')];
    }
    if (/file/i.test(message)) {
      return [document.createTextNode(
        'File পেজে কাজ করতে হলে chrome://extensions → joBEE Fill → Details → ' +
        '“Allow access to file URLs” চালু করো। অথবা Demo form দিয়ে টেস্ট করো।')];
    }
    if (message === 'NO_CHROME_TABS') {
      return [document.createTextNode(
        'এটা extension-এর বাইরে preview, তাই আসল tab-এ Fill চলবে না। ' +
        'Chrome-এ extension install করে আবেদনের পেজে চেষ্টা করো, অথবা Demo form দেখো।')];
    }
    return [document.createTextNode('কাজটা হয়নি: ' + message),
      mutedLine('ফর্মের পেজটা reload করে আবার চেষ্টা করো।')];
  }
  function runOnTab(tab, action, profile) {
    return chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['schema.js', 'content.js']
    }).then(function () {
      return chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: function (act, prof) {
          if (act === 'fill') return window.JobeeFill.fill(prof);
          return window.JobeeFill.capture();
        },
        args: [action, profile]
      });
    }).then(function (results) {
      return results && results[0] && results[0].result;
    });
  }
  function setBusy(busy) {
    var locked = state.protected && state.locked;
    fillBtn.disabled = busy || locked;
    captureBtn.disabled = busy || locked;
  }

  /* ---------- confirmation before data leaves the popup ---------- */
  function askConfirm(kind, tab) {
    pendingAction = { kind: kind, tab: tab };
    confirmText.textContent = kind === 'fill'
      ? 'তোমার profile-এর তথ্য এই সাইটের ফর্মে বসবে:'
      : 'এই সাইটের ফর্ম থেকে তথ্য তোমার profile-এ সেভ হবে:';
    confirmDomain.textContent = domainOf(tab);
    confirmHint.textContent = kind === 'fill'
      ? 'সাইটটা ঠিক কিনা দেখো — ভুল বা নকল সাইট হলে বাতিল করো। NID, মোবাইলসহ তথ্য এই পেজেই যাবে।'
      : 'সাইটটা ঠিক কিনা দেখো — অচেনা সাইটের তথ্য profile-এ সেভ কোরো না।';
    confirmYes.textContent = kind === 'fill' ? 'হ্যাঁ, Fill করো' : 'হ্যাঁ, Save করো';
    confirmPanel.hidden = false;
    resultEl.classList.remove('show');
    confirmYes.focus();
  }
  function hideConfirm() {
    confirmPanel.hidden = true;
    pendingAction = null;
  }
  confirmNo.addEventListener('click', function () {
    hideConfirm();
    showResult('বাতিল করা হয়েছে। কোনো তথ্য কোথাও যায়নি।');
  });
  confirmYes.addEventListener('click', function () {
    if (!pendingAction) return;
    var action = pendingAction;
    hideConfirm();
    if (action.kind === 'fill') doFill(action.tab);
    else doCapture(action.tab);
  });

  function startAction(kind) {
    if (state.protected && state.locked) {
      showResult(friendlyError({ code: 'LOCKED' }));
      return;
    }
    hideConfirm();
    activeTab().then(function (tab) {
      askConfirm(kind, tab);
    }).catch(function (error) {
      showResult(friendlyError(error));
    });
  }
  fillBtn.addEventListener('click', function () { startAction('fill'); });
  captureBtn.addEventListener('click', function () { startAction('capture'); });

  /* ---------- fill / capture ---------- */
  function doFill(tab) {
    setBusy(true);
    showResult('ফর্ম পূরণ হচ্ছে… · Filling the form…');
    vault.loadProfile().then(function (profile) {
      var c = schema.completeness(profile);
      if (c.filled === 0) {
        showResult([strong('Profile খালি আছে। '),
          document.createTextNode('আগে Edit profile-এ গিয়ে তথ্য দাও, অথবা একটা ফর্ম নিজে পূরণ করে ' +
            'Save from this form চাপো — তারপর থেকে এক ক্লিকেই হবে।')]);
        return null;
      }
      return runOnTab(tab, 'fill', profile).then(function (report) {
        if (!report) throw new Error('No result from the page.');
        var row = el('div', 'success-row');
        row.appendChild(successCheck());
        var headline = el('p');
        headline.appendChild(strong(report.filledCount + 'টি field পূরণ হয়েছে'));
        headline.appendChild(document.createTextNode(
          ' · ' + report.filledCount + ' fields filled on ' + domainOf(tab) + '.'));
        row.appendChild(headline);
        var nodes = [row];
        if (report.missed && report.missed.length) {
          nodes.push(el('p', 'mt-6', 'এইগুলো হয়নি, নিজে দেখে দাও:'));
          var list = el('ul');
          report.missed.slice(0, 6).forEach(function (item) {
            var why = item.reason === 'empty-profile'
              ? ' (profile-এ খালি — Edit profile-এ দাও)'
              : ' (option মেলেনি — নিজে select করো)';
            list.appendChild(el('li', '', item.label + why));
          });
          nodes.push(list);
          if (report.missed.length > 6) {
            nodes.push(mutedLine('আরও ' + (report.missed.length - 6) + 'টি বাকি আছে।'));
          }
        }
        nodes.push(mutedLine('Submit করার আগে পুরো ফর্মটা একবার চেক করো। ' +
          'ছবি, signature, captcha নিজে দিতে হবে।'));
        showResult(nodes);
      });
    }).catch(function (error) {
      if (error && error.code === 'LOCKED') { state.locked = true; applyState(); }
      showResult(friendlyError(error));
    }).then(function () { setBusy(false); });
  }

  function doCapture(tab) {
    setBusy(true);
    showResult('ফর্ম থেকে সেভ হচ্ছে… · Saving from this form…');
    vault.loadProfile().then(function (profile) {
      return runOnTab(tab, 'capture', profile).then(function (report) {
        if (!report || !report.captured) throw new Error('No result from the page.');
        if (report.savedCount === 0) {
          showResult([strong('কিছু সেভ হয়নি। '),
            document.createTextNode('এই পেজে পূরণ করা কোনো field পাইনি। ' +
              'আগে ফর্মটা নিজে পূরণ করো, তারপর Save চাপো।')]);
          return null;
        }
        var merged = schema.cleanProfile(profile);
        Object.keys(report.captured).forEach(function (key) {
          var value = String(report.captured[key] || '').trim();
          if (value && schema.BY_KEY[key]) merged[key] = value; /* never wipe with empties */
        });
        return vault.saveProfile(merged).then(function () {
          renderProfile(merged);
          var row = el('div', 'success-row');
          row.appendChild(successCheck());
          var headline = el('p');
          headline.appendChild(strong(report.savedCount + 'টি field সেভ হয়েছে'));
          headline.appendChild(document.createTextNode(
            ' · ' + report.savedCount + ' fields saved to your profile.'));
          row.appendChild(headline);
          showResult([row, mutedLine('পরের আবেদনে Fill this form চাপলেই এগুলো বসে যাবে। ' +
            'Edit profile-এ গিয়ে দেখে নিতে পারো।')]);
        });
      });
    }).catch(function (error) {
      if (error && error.code === 'LOCKED') { state.locked = true; applyState(); }
      showResult(friendlyError(error));
    }).then(function () { setBusy(false); });
  }

  /* ---------- navigation ---------- */
  function openOptions(hash) {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.openOptionsPage && !hash) {
      chrome.runtime.openOptionsPage();
    } else if (typeof chrome !== 'undefined' && chrome.tabs && chrome.runtime) {
      chrome.tabs.create({ url: chrome.runtime.getURL('options.html') + (hash || '') });
    } else {
      window.open('options.html' + (hash || ''), '_blank');
    }
  }
  editBtn.addEventListener('click', function () { openOptions(''); });
  document.getElementById('demoBtn').addEventListener('click', function () {
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.runtime) {
      chrome.tabs.create({ url: chrome.runtime.getURL('demo.html') });
    } else {
      window.open('demo.html', '_blank');
    }
  });

  refresh();
})();
