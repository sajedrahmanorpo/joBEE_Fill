/* joBEE Fill — fill + capture engine.
   Injected on demand from the popup (chrome.scripting, activeTab only).
   Also loaded directly by the demo page and by the Node/jsdom tests.
   Rules that never bend:
   - never auto-submit, never click a submit button
   - never touch password / captcha / OTP / file inputs
   - no network calls of any kind */
(function (global) {
  'use strict';

  /* ---------------- text helpers ---------------- */

  function norm(value) {
    return String(value === null || value === undefined ? '' : value)
      .toLowerCase()
      .replace(/[’']/g, '')
      .replace(/[^a-z0-9\u0980-\u09FF+]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* "presentDistrict" / "present_district" / "txtPresentDistrict" -> words */
  function nameWords(value) {
    return norm(String(value || '')
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
      .replace(/[_-]+/g, ' '));
  }

  function has(text, phrases) {
    if (!text) return false;
    var padded = ' ' + text + ' ';
    for (var i = 0; i < phrases.length; i++) {
      var phrase = norm(phrases[i]);
      if (phrase && padded.indexOf(' ' + phrase + ' ') !== -1) return true;
      if (phrase && text.indexOf(phrase) !== -1 && phrase.length > 4) return true;
    }
    return false;
  }

  function hasBangla(text) {
    return /[\u0980-\u09FF]/.test(String(text || ''));
  }

  /* ---------------- field context ---------------- */

  function cleanText(el) {
    if (!el) return '';
    var cloneText = '';
    try { cloneText = el.innerText || el.textContent || ''; } catch (e) { cloneText = ''; }
    return String(cloneText).replace(/\s+/g, ' ').trim().slice(0, 160);
  }

  function labelTexts(el, doc) {
    var texts = [];
    if (el.id) {
      var labels = doc.querySelectorAll('label[for="' + cssEscape(el.id) + '"]');
      for (var i = 0; i < labels.length; i++) texts.push(cleanText(labels[i]));
    }
    var wrapping = el.closest ? el.closest('label') : null;
    if (wrapping) texts.push(cleanText(wrapping));
    if (el.getAttribute && el.getAttribute('aria-label')) texts.push(el.getAttribute('aria-label'));
    if (el.getAttribute && el.getAttribute('placeholder')) texts.push(el.getAttribute('placeholder'));
    if (el.getAttribute && el.getAttribute('title')) texts.push(el.getAttribute('title'));
    /* text right after a radio/checkbox is usually its option label */
    if ((el.type === 'radio' || el.type === 'checkbox') && el.nextSibling) {
      var sib = el.nextSibling;
      if (sib.nodeType === 3) texts.push(String(sib.textContent || '').trim());
      else if (sib.nodeType === 1 && !/INPUT|SELECT|TEXTAREA/.test(sib.tagName)) texts.push(cleanText(sib));
    }
    var seen = {};
    return texts.filter(function (text) {
      var key = norm(text);
      if (!key || seen[key]) return false;
      seen[key] = true;
      return true;
    });
  }

  function cssEscape(value) {
    if (global.CSS && typeof global.CSS.escape === 'function') return global.CSS.escape(value);
    return String(value).replace(/["\\]/g, '\\$&');
  }

  /* Teletalk-style tables: row label in first/previous cell,
     column header (Present/Permanent, Board/Roll/...) in the header row. */
  function tableContext(el) {
    var out = { rowLabel: '', prevCell: '', columnHeader: '' };
    var cell = el.closest ? el.closest('td, th') : null;
    if (!cell) return out;
    var row = cell.parentElement;
    if (!row) return out;
    var cells = Array.prototype.slice.call(row.children);
    var index = cells.indexOf(cell);
    if (cells.length && index > 0) out.rowLabel = cleanText(cells[0]);
    if (index > 0) out.prevCell = cleanText(cells[index - 1]);
    var table = el.closest('table');
    if (table && index >= 0) {
      var headerRows = table.querySelectorAll('thead tr, tr:first-child');
      for (var i = 0; i < headerRows.length; i++) {
        var headerCells = headerRows[i].children;
        if (headerCells[index]) {
          var text = cleanText(headerCells[index]);
          if (text && headerRows[i] !== row) { out.columnHeader = text; break; }
        }
      }
    }
    return out;
  }

  function sectionContext(el, doc) {
    var parts = [];
    var fieldset = el.closest ? el.closest('fieldset') : null;
    if (fieldset) {
      var legend = fieldset.querySelector('legend');
      if (legend) parts.push(cleanText(legend));
    }
    var headings = doc.querySelectorAll('h1, h2, h3, h4, h5, h6, legend, caption');
    var before = [];
    for (var i = 0; i < headings.length; i++) {
      var pos = el.compareDocumentPosition ? el.compareDocumentPosition(headings[i]) : 0;
      /* Node.DOCUMENT_POSITION_PRECEDING = 2 */
      if (pos & 2) before.push(cleanText(headings[i]));
    }
    parts = parts.concat(before.slice(-3));
    return parts.filter(Boolean).join(' | ');
  }

  /* Side-by-side address columns (alljobs style) carry their scope in a
     heading/pill bar inside the column, not in the field label itself.
     Climb ancestors and collect heading-like child text + class/id words. */
  function containerContext(el) {
    var parts = [];
    var node = el.parentElement;
    var depth = 0;
    while (node && depth < 7) {
      var words = nameWords((node.id || '') + ' ' + (typeof node.className === 'string' ? node.className : ''));
      if (has(words, ['present', 'permanent'])) parts.push(words);
      if (node.children) {
        for (var i = 0; i < node.children.length; i++) {
          var child = node.children[i];
          var cls = typeof child.className === 'string' ? child.className : '';
          if (/^H[1-6]$/.test(child.tagName) || child.tagName === 'LEGEND' ||
              /(pill-bar|section-title|card-head|column-head)/.test(cls)) {
            parts.push(cleanText(child));
          }
        }
      }
      node = node.parentElement;
      depth += 1;
    }
    return parts.filter(Boolean).join(' | ');
  }

  function fieldContext(el, doc) {
    var labels = labelTexts(el, doc);
    var table = tableContext(el);
    var nameId = nameWords((el.name || '') + ' ' + (el.id || ''));
    var primary = norm([nameId].concat(labels).join(' '));
    var nearby = norm([table.rowLabel, table.prevCell].join(' '));
    var column = norm(table.columnHeader);
    var section = norm(sectionContext(el, doc) + ' ' + containerContext(el));
    return {
      el: el,
      doc: doc,
      nameId: nameId,
      labels: labels,
      primary: primary,
      nearby: nearby,
      column: column,
      section: section,
      all: norm([primary, nearby, column, section].join(' ')),
      rawLabel: labels.join(' ') + ' ' + table.rowLabel + ' ' + table.prevCell + ' ' + table.columnHeader
    };
  }

  /* ---------------- safety ---------------- */

  function isSensitive(ctx) {
    var el = ctx.el;
    var type = String(el.type || '').toLowerCase();
    if (type === 'password' || type === 'file') return true;
    if (['hidden', 'submit', 'button', 'reset', 'image'].indexOf(type) !== -1) return true;
    var text = ctx.primary + ' ' + ctx.nearby;
    return has(text, [
      'captcha', 'verification code', 'security code', 'otp', 'one time',
      'password', 'pass word', 'pin code', 'secret code', 'ক্যাপচা', 'পাসওয়ার্ড'
    ]);
  }

  /* ---------------- identification ---------------- */

  var LEVELS = [
    ['masters', ['masters', 'master', 'postgraduate', 'post graduate', 'msc', 'm sc', 'ma', 'mba', 'm com', 'স্নাতকোত্তর', 'মাস্টার্স']],
    ['honours', ['honours', 'honors', 'honor', 'bachelor', 'graduation', 'graduate', 'bsc', 'b sc', 'ba', 'bba', 'b com', 'degree', 'স্নাতক', 'অনার্স']],
    ['hsc', ['hsc', 'h s c', 'higher secondary', 'intermediate', 'এইচএসসি', 'উচ্চ মাধ্যমিক']],
    ['ssc', ['ssc', 's s c', 'secondary school', 'secondary', 'এসএসসি', 'মাধ্যমিক']]
  ];

  function detectLevel(ctx) {
    var sources = [ctx.nameId, ctx.primary, ctx.nearby, ctx.section];
    for (var s = 0; s < sources.length; s++) {
      for (var i = 0; i < LEVELS.length; i++) {
        if (has(sources[s], LEVELS[i][1])) return LEVELS[i][0];
      }
    }
    return null;
  }

  function detectEduPart(ctx) {
    var text = ctx.column + ' ' + ctx.primary + ' ' + ctx.nearby;
    if (has(text, ['result type', 'type of result'])) return 'ResultType';
    if (has(text, ['board university', 'board', 'university', 'বোর্ড', 'বিশ্ববিদ্যালয়'])) return 'BoardUniversity';
    if (has(text, ['registration', 'reg no', 'reg number', 'reg', 'রেজিস্ট্রেশন'])) return 'RegNo';
    if (has(text, ['roll', 'রোল'])) return 'Roll';
    if (has(text, ['passing year', 'year of passing', 'passing', 'year', 'পাসের বছর', 'সাল'])) return 'PassingYear';
    if (has(text, ['subject', 'group', 'department', 'major', 'বিষয়', 'বিভাগ'])) return 'SubjectGroup';
    if (has(text, ['duration', 'মেয়াদ'])) return 'Duration';
    if (has(text, ['result', 'gpa', 'cgpa', 'division', 'grade', 'class', 'ফলাফল'])) return 'Result';
    if (has(text, ['examination', 'exam', 'degree name', 'পরীক্ষা'])) return 'ExamName';
    return null;
  }

  function detectAddressScope(ctx) {
    var sources = [ctx.nameId, ctx.column, ctx.primary, ctx.section, ctx.nearby];
    for (var s = 0; s < sources.length; s++) {
      if (has(sources[s], ['permanent', 'স্থায়ী', 'স্থায়ী'])) return 'permanent';
      if (has(sources[s], ['present', 'current address', 'mailing', 'বর্তমান'])) return 'present';
    }
    return null;
  }

  function detectAddressPart(ctx) {
    var text = ctx.primary + ' ' + ctx.nearby + ' ' + ctx.column;
    if (has(text, ['care of', 'c o', 'যত্নে'])) return 'CareOf';
    if (has(text, ['post office', 'ডাকঘর'])) return 'PostOffice';
    if (has(text, ['post code', 'postal code', 'zip code', 'zip', 'পোস্ট কোড', 'পোষ্টকোড'])) return 'PostCode';
    if (has(text, ['upazila', 'thana', 'police station', 'উপজেলা', 'থানা'])) return 'Upazila';
    if (has(text, ['district', 'zila', 'জেলা'])) return 'District';
    if (has(text, ['vill', 'village', 'road', 'house', 'flat', 'address line', 'গ্রাম', 'বাসা', 'মহল্লা', 'পাড়া'])) return 'VillageRoadHouse';
    return null;
  }

  function identify(ctx) {
    if (isSensitive(ctx)) return null;
    var text = ctx.primary + ' ' + ctx.nearby;
    var banglaLabel = hasBangla(ctx.rawLabel);

    /* "Same as Present Address" is a form control, not profile data:
       never fill it, never capture its label as an address */
    if (has(text, ['same as present', 'same as permanent', 'একই ঠিকানা'])) return null;

    /* departmental status before education 'department' subject matching */
    if (has(text, ['departmental', 'বিভাগীয়'])) return 'departmentalStatus';
    if (has(text, ['passport', 'পাসপোর্ট'])) return 'passportId';

    /* date-of-birth split into day / month / year controls */
    var dobContext = has(text + ' ' + ctx.section, ['date of birth', 'birth', 'dob', 'জন্ম']);
    if (dobContext) {
      if (has(ctx.primary, ['day', 'দিন']) && !has(ctx.primary, ['date'])) return '__dobDay';
      if (has(ctx.primary, ['month', 'মাস'])) return '__dobMonth';
      if (has(ctx.primary, ['year', 'বছর'])) return '__dobYear';
    }

    /* education: level (SSC/HSC/Honours/Masters) + column part */
    var level = detectLevel(ctx);
    var eduPart = detectEduPart(ctx);
    if (level && eduPart) {
      if (eduPart === 'BoardUniversity' && has(text, ['institute', 'school name', 'college name']) &&
          !has(text, ['board', 'university'])) return null;
      return level + eduPart;
    }

    /* home / birth district before generic address district */
    if (has(text, ['home district', 'own district', 'birth district', 'district of birth',
      'place of birth', 'নিজ জেলা', 'জন্মস্থান'])) return 'homeDistrict';

    /* addresses */
    var scope = detectAddressScope(ctx);
    var addressPart = detectAddressPart(ctx);
    if (addressPart && (scope || has(text + ' ' + ctx.section, ['address', 'ঠিকানা']) ||
        ['CareOf', 'VillageRoadHouse', 'PostOffice', 'PostCode', 'Upazila', 'District'].indexOf(addressPart) !== -1)) {
      if (!has(text, ['father', 'mother', 'spouse', 'office address', 'workplace'])) {
        return (scope || 'present') + addressPart;
      }
    }
    if (scope && has(text, ['address', 'ঠিকানা'])) return scope + 'VillageRoadHouse';

    /* family names first, so "Father's Name" never becomes applicant name */
    if (has(text, ['father', 'পিতা'])) return banglaLabel && !has(ctx.primary, ['english']) ? 'fatherNameBn' : 'fatherName';
    if (has(text, ['mother', 'মাতা'])) return banglaLabel && !has(ctx.primary, ['english']) ? 'motherNameBn' : 'motherName';
    if (has(text, ['spouse', 'husband', 'wife', 'স্বামী', 'স্ত্রী'])) return 'spouseName';

    /* specific personal fields */
    if (has(text, ['national id', 'nid', 'national identity', 'জাতীয় পরিচয়'])) return 'nid';
    if (has(text, ['birth registration', 'birth reg', 'জন্ম নিবন্ধন'])) return 'birthReg';
    if (has(text, ['date of birth', 'birth date', 'dob', 'জন্ম তারিখ', 'জন্মতারিখ'])) return 'dob';
    if (has(text, ['marital', 'বৈবাহিক'])) return 'maritalStatus';
    if (has(text, ['nationality', 'জাতীয়তা'])) return 'nationality';
    if (has(text, ['religion', 'ধর্ম'])) return 'religion';
    if (has(text, ['gender', 'sex', 'লিঙ্গ', 'জেন্ডার'])) return 'gender';
    if (has(text, ['blood group', 'রক্তের গ্রুপ'])) return 'bloodGroup';
    if (has(text, ['quota', 'কোটা'])) return 'quota';
    if (has(text, ['email', 'e mail', 'ইমেইল', 'ই-মেইল'])) return 'email';
    /* Confirm Mobile Number gets the same number; it is not stored twice */
    if (has(text, ['confirm mobile', 'confirm phone', 'retype mobile', 'মোবাইল নম্বর আবার'])) return 'mobile';
    if (has(text, ['mobile', 'cell phone', 'phone', 'contact number', 'মোবাইল']) &&
        !has(text, ['emergency', 'guardian', 'reference'])) return 'mobile';
    if (has(text, ['experience', 'অভিজ্ঞতা'])) return 'experience';
    if (has(text, ['computer skill', 'skills', 'skill', 'দক্ষতা'])) return 'skills';

    /* applicant name last (generic "name") */
    if (has(text, ['name in bangla', 'name bangla', 'name in bengali', 'আবেদনকারীর নাম', 'প্রার্থীর নাম'])) return 'nameBn';
    if (has(text, ['applicant name', 'applicants name', 'candidate name', 'full name',
      'name in english', 'your name', 'name']) &&
      !has(text, ['post', 'organization', 'organisation', 'institute', 'institution',
        'board', 'university', 'district', 'upazila', 'school', 'college', 'office'])) {
      return banglaLabel && !has(ctx.primary, ['english']) ? 'nameBn' : 'nameEn';
    }

    /* alias dictionary fallback from the schema */
    var schema = global.JobeeSchema;
    if (schema) {
      var best = null;
      var bestScore = 0;
      schema.FIELDS.forEach(function (field) {
        (field.aliases || []).forEach(function (alias) {
          var a = norm(alias);
          if (a.length >= 4 && text.indexOf(a) !== -1 && a.length > bestScore) {
            best = field.key;
            bestScore = a.length;
          }
        });
      });
      if (best) return best;
    }
    return null;
  }

  /* ---------------- value formatting ---------------- */

  function parseDob(value) {
    var text = String(value || '').trim();
    var m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) return { y: m[1], mo: pad(m[2]), d: pad(m[3]) };
    m = text.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    if (m) return { y: m[3], mo: pad(m[2]), d: pad(m[1]) }; /* BD: dd/mm/yyyy */
    return null;
  }

  function pad(n) { return String(n).length === 1 ? '0' + n : String(n); }

  function formatForField(key, value, ctx) {
    var el = ctx.el;
    if (key === '__dobDay' || key === '__dobMonth' || key === '__dobYear') {
      var parts = parseDob(value);
      if (!parts) return '';
      if (key === '__dobDay') return String(parseInt(parts.d, 10));
      if (key === '__dobMonth') return String(parseInt(parts.mo, 10));
      return parts.y;
    }
    if (key === 'dob') {
      var dob = parseDob(value);
      if (!dob) return value;
      var type = String(el.type || '').toLowerCase();
      if (type === 'date') return dob.y + '-' + dob.mo + '-' + dob.d;
      var hint = norm((el.getAttribute && (el.getAttribute('placeholder') || '')) + ' ' + ctx.primary);
      if (hint.indexOf('yyyy mm dd') !== -1 || hint.indexOf('yyyy-mm-dd') !== -1) {
        return dob.y + '-' + dob.mo + '-' + dob.d;
      }
      if (hint.indexOf('mm dd yyyy') !== -1) return dob.mo + '/' + dob.d + '/' + dob.y;
      return dob.d + '/' + dob.mo + '/' + dob.y; /* Bangladesh default */
    }
    return value;
  }

  /* synonyms so "Islam" matches a "Muslim" option, "Single" matches "Unmarried", etc. */
  var SYNONYMS = [
    ['male', 'পুরুষ', 'm'],
    ['female', 'মহিলা', 'নারী', 'f'],
    ['islam', 'muslim', 'ইসলাম'],
    ['hinduism', 'hindu', 'হিন্দু'],
    ['buddhism', 'buddhist', 'বৌদ্ধ'],
    ['christianity', 'christian', 'খ্রিস্টান'],
    ['single', 'unmarried', 'অবিবাহিত'],
    ['married', 'বিবাহিত'],
    ['bangladeshi', 'bangladesh', 'বাংলাদেশী'],
    ['none', 'general', 'not applicable', 'n a', 'প্রযোজ্য নয়'],
    ['freedom fighter', 'ff', 'মুক্তিযোদ্ধা'],
    ['ethnic minority', 'tribal', 'ক্ষুদ্র নৃগোষ্ঠী'],
    ['physically challenged', 'disabled', 'প্রতিবন্ধী'],
    ['orphan', 'এতিম'],
    ['departmental candidate', 'departmental', 'বিভাগীয় প্রার্থী', 'বিভাগীয়'], 
    ['division', 'div'],
    ['gpa', 'grade point'],
    ['cgpa', 'c g p a']
  ];

  function valueVariants(value) {
    var base = norm(value);
    var variants = [base];
    SYNONYMS.forEach(function (group) {
      var normalized = group.map(norm);
      if (normalized.indexOf(base) !== -1) {
        normalized.forEach(function (item) {
          if (variants.indexOf(item) === -1) variants.push(item);
        });
      }
    });
    /* month number <-> month name for split DOB selects */
    var months = ['january', 'february', 'march', 'april', 'may', 'june',
      'july', 'august', 'september', 'october', 'november', 'december'];
    var num = parseInt(base, 10);
    if (num >= 1 && num <= 12 && String(num) === base) {
      variants.push(months[num - 1]);
      variants.push(months[num - 1].slice(0, 3));
      variants.push(pad(num));
    }
    return variants;
  }

  function matchesValue(candidateText, candidateValue, value) {
    var variants = valueVariants(value);
    var texts = [norm(candidateText), norm(candidateValue)];
    for (var i = 0; i < variants.length; i++) {
      for (var j = 0; j < texts.length; j++) {
        if (texts[j] && texts[j] === variants[i]) return 3;
      }
    }
    /* word-boundary partial match only: "Male" must never match "Female" */
    for (var a = 0; a < variants.length; a++) {
      for (var b = 0; b < texts.length; b++) {
        if (texts[b] && variants[a].length >= 3 &&
            (' ' + texts[b] + ' ').indexOf(' ' + variants[a] + ' ') !== -1) return 2;
      }
    }
    for (var c = 0; c < variants.length; c++) {
      for (var d = 0; d < texts.length; d++) {
        if (texts[d] && texts[d].length >= 4 &&
            (' ' + variants[c] + ' ').indexOf(' ' + texts[d] + ' ') !== -1) return 1;
      }
    }
    return 0;
  }

  /* ---------------- DOM writing ---------------- */

  function dispatch(el, doc) {
    var view = doc.defaultView || global;
    ['input', 'change', 'blur'].forEach(function (name) {
      var event;
      try {
        event = new view.Event(name, { bubbles: true, cancelable: true });
      } catch (e) {
        event = doc.createEvent('Event');
        event.initEvent(name, true, true);
      }
      el.dispatchEvent(event);
    });
  }

  function setNativeValue(el, value) {
    var proto = el.tagName === 'TEXTAREA'
      ? (el.ownerDocument.defaultView || global).HTMLTextAreaElement.prototype
      : (el.ownerDocument.defaultView || global).HTMLInputElement.prototype;
    var descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) descriptor.set.call(el, value);
    else el.value = value;
  }

  function fillElement(ctx, key, rawValue) {
    var el = ctx.el;
    var doc = ctx.doc;
    var type = String(el.type || '').toLowerCase();
    var value = formatForField(key === '__dobDay' || key === '__dobMonth' || key === '__dobYear' ? key : key,
      key.indexOf('__dob') === 0 ? rawValue : rawValue, ctx);
    if (value === '' || value === null || value === undefined) return false;

    if (el.tagName === 'SELECT') {
      var bestIndex = -1;
      var bestScore = 0;
      for (var i = 0; i < el.options.length; i++) {
        var option = el.options[i];
        var score = matchesValue(option.text, option.value, value);
        if (score > bestScore) { bestScore = score; bestIndex = i; }
      }
      if (bestIndex === -1) return false;
      if (el.selectedIndex !== bestIndex) {
        el.selectedIndex = bestIndex;
        dispatch(el, doc);
      }
      return el.selectedIndex === bestIndex;
    }

    if (type === 'radio' || type === 'checkbox') {
      var label = ctx.labels.join(' ');
      var score2 = matchesValue(label, el.value, value);
      if (type === 'checkbox' && score2 < 2) {
        /* profile may hold a comma list, e.g. skills/quota */
        var parts = String(value).split(',');
        for (var p = 0; p < parts.length; p++) {
          if (matchesValue(label, el.value, parts[p].trim()) >= 2) { score2 = 2; break; }
        }
      }
      if (score2 < 2) return false;
      if (!el.checked) {
        el.checked = true;
        dispatch(el, doc);
      }
      return el.checked;
    }

    setNativeValue(el, value);
    dispatch(el, doc);
    return String(el.value) === String(value);
  }

  function collectFields(doc, out) {
    out = out || [];
    var nodes = doc.querySelectorAll('input, select, textarea');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.disabled) continue;
      var type = String(el.type || '').toLowerCase();
      if (['hidden', 'submit', 'button', 'reset', 'image'].indexOf(type) !== -1) continue;
      out.push(fieldContext(el, doc));
    }
    var frames = doc.querySelectorAll('iframe');
    for (var f = 0; f < frames.length; f++) {
      try {
        var inner = frames[f].contentDocument;
        if (inner) collectFields(inner, out);
      } catch (e) { /* cross-origin iframe: skip quietly */ }
    }
    return out;
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function labelFor(key) {
    var schema = global.JobeeSchema;
    if (schema && schema.BY_KEY[key]) {
      return schema.BY_KEY[key].labelEn + ' · ' + schema.BY_KEY[key].labelBn;
    }
    return key;
  }

  /* ---------------- fill ---------------- */

  /* Empty-profile misses are only reported for these key fields, so a
     profile without Masters (or spouse, blood group...) does not nag
     on every form. A value that exists but matches no option is always
     reported. */
  var CORE_KEYS = {};
  ['nameEn', 'nameBn', 'fatherName', 'motherName', 'dob', 'gender', 'religion',
   'nationality', 'maritalStatus', 'nid', 'mobile', 'email',
   'presentCareOf', 'presentVillageRoadHouse', 'presentDistrict', 'presentUpazila',
   'presentPostOffice', 'presentPostCode',
   'permanentCareOf', 'permanentVillageRoadHouse', 'permanentDistrict', 'permanentUpazila',
   'permanentPostOffice', 'permanentPostCode',
   'sscBoardUniversity', 'sscRoll', 'sscPassingYear', 'sscResult',
   'hscBoardUniversity', 'hscRoll', 'hscPassingYear', 'hscResult',
   'honoursBoardUniversity', 'honoursPassingYear', 'honoursResult', 'honoursSubjectGroup'
  ].forEach(function (key) { CORE_KEYS[key] = true; });

  async function fill(profile, doc) {
    doc = doc || global.document;
    profile = profile || {};
    var filledKeys = {};
    var identifiedKeys = {};
    var missed = {}; /* key -> reason */

    var delays = [0, 400, 900];
    for (var pass = 0; pass < delays.length; pass++) {
      if (delays[pass]) await sleep(delays[pass]);
      var fields = collectFields(doc);
      for (var i = 0; i < fields.length; i++) {
        var ctx = fields[i];
        var key = identify(ctx);
        if (!key) continue;
        var profileKey = key.indexOf('__dob') === 0 ? 'dob' : key;
        identifiedKeys[profileKey] = true;
        var value = String(profile[profileKey] || '').trim();
        if (!value) {
          if (!filledKeys[profileKey] && CORE_KEYS[profileKey]) {
            missed[profileKey] = 'empty-profile';
          }
          continue;
        }
        var ok = false;
        try { ok = fillElement(ctx, key, value); } catch (e) { ok = false; }
        if (ok) {
          filledKeys[profileKey] = true;
          delete missed[profileKey];
        } else if (!filledKeys[profileKey]) {
          var type = String(ctx.el.type || '').toLowerCase();
          if (type !== 'radio' && type !== 'checkbox') missed[profileKey] = 'no-match';
          else if (!missed[profileKey]) missed[profileKey] = 'no-match';
        }
      }
      /* district -> upazila style dependent dropdowns need the next pass */
    }

    var filled = Object.keys(filledKeys);
    var missedList = Object.keys(missed)
      .filter(function (key) { return !filledKeys[key]; })
      .map(function (key) { return { key: key, label: labelFor(key), reason: missed[key] }; });

    var notOnForm = [];
    var schema = global.JobeeSchema;
    if (schema) {
      schema.FIELDS.forEach(function (field) {
        if (String(profile[field.key] || '').trim() && !identifiedKeys[field.key]) {
          notOnForm.push(field.key);
        }
      });
    }

    return {
      filledCount: filled.length,
      filled: filled,
      identifiedCount: Object.keys(identifiedKeys).length,
      missed: missedList,
      notOnFormCount: notOnForm.length
    };
  }

  /* ---------------- capture ---------------- */

  function readElement(ctx, key) {
    var el = ctx.el;
    var type = String(el.type || '').toLowerCase();
    if (el.tagName === 'SELECT') {
      var option = el.options[el.selectedIndex];
      if (!option) return '';
      var text = String(option.text || '').trim();
      if (!text || /^(select|choose|--|please)/i.test(text)) return '';
      return text;
    }
    if (type === 'radio') {
      if (!el.checked) return '';
      var label = ctx.labels.join(' ').trim();
      return label || String(el.value || '').trim();
    }
    if (type === 'checkbox') {
      if (!el.checked) return '';
      var cbLabel = ctx.labels.join(' ').trim();
      return cbLabel || String(el.value || '').trim();
    }
    return String(el.value || '').trim();
  }

  function normalizeCaptured(key, value) {
    if (key === 'dob') {
      var dob = parseDob(value);
      if (dob) return dob.y + '-' + dob.mo + '-' + dob.d;
    }
    return value;
  }

  function capture(doc) {
    doc = doc || global.document;
    var captured = {};
    var dobParts = {};
    var fields = collectFields(doc);
    for (var i = 0; i < fields.length; i++) {
      var ctx = fields[i];
      var key = identify(ctx);
      if (!key) continue;
      var value = readElement(ctx, key);
      if (!value) continue;
      if (key.indexOf('__dob') === 0) {
        dobParts[key] = value;
        continue;
      }
      value = normalizeCaptured(key, value);
      if (String(ctx.el.type || '').toLowerCase() === 'checkbox' && captured[key]) {
        if (captured[key].split(',').map(function (s) { return s.trim(); }).indexOf(value) === -1) {
          captured[key] = captured[key] + ', ' + value;
        }
      } else if (!captured[key]) {
        captured[key] = value;
      }
    }
    if (dobParts.__dobDay && dobParts.__dobMonth && dobParts.__dobYear) {
      var month = dobParts.__dobMonth;
      var months = ['january', 'february', 'march', 'april', 'may', 'june',
        'july', 'august', 'september', 'october', 'november', 'december'];
      var monthIndex = months.indexOf(norm(month));
      if (monthIndex === -1) {
        for (var m = 0; m < months.length; m++) {
          if (months[m].slice(0, 3) === norm(month).slice(0, 3)) { monthIndex = m; break; }
        }
      }
      var monthNum = monthIndex >= 0 ? monthIndex + 1 : parseInt(month, 10);
      if (monthNum >= 1 && monthNum <= 12) {
        captured.dob = dobParts.__dobYear + '-' + pad(monthNum) + '-' + pad(parseInt(dobParts.__dobDay, 10));
      }
    }
    return {
      captured: captured,
      savedCount: Object.keys(captured).length,
      saved: Object.keys(captured).map(function (key) { return { key: key, label: labelFor(key) }; })
    };
  }

  global.JobeeFill = {
    fill: fill,
    capture: capture,
    identify: identify,
    _fieldContext: fieldContext,
    _norm: norm
  };
})(typeof window !== 'undefined' ? window : globalThis);
