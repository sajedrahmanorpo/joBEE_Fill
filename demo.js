/* joBEE Fill demo page — fake Teletalk-style form for safe testing.
   Sample data below is invented for the demo and is never saved
   unless the user explicitly presses "Save from this form". */
(function () {
  'use strict';

  var resultEl = document.getElementById('result');

  function resetOptions(select, label) {
    select.textContent = '';
    var option = document.createElement('option');
    option.value = '';
    option.textContent = label;
    select.appendChild(option);
  }

  var UPAZILAS = {
    'Rangpur': ['Rangpur Sadar', 'Mithapukur', 'Pirganj', 'Badarganj'],
    'Dhaka': ['Mirpur Model', 'Kalabagan', 'Uttara', 'Dhanmondi'],
    'Dinajpur': ['Dinajpur Sadar', 'Birganj', 'Parbatipur'],
    'Chattogram': ['Panchlaish', 'Kotwali', 'Hathazari'],
    'Rajshahi': ['Rajshahi Sadar', 'Paba', 'Godagari'],
    'Khulna': ['Khulna Sadar', 'Rupsa', 'Dumuria']
  };

  var BOARDS = ['Dhaka', 'Dinajpur', 'Rajshahi', 'Chattogram', 'Khulna',
    'Barishal', 'Sylhet', 'Cumilla', 'Jashore', 'Mymensingh', 'Madrasah', 'Technical'];

  /* ---------- build dependent district -> upazila selects ---------- */
  document.querySelectorAll('.district-select').forEach(function (select) {
    Object.keys(UPAZILAS).forEach(function (district) {
      var option = document.createElement('option');
      option.textContent = district;
      option.value = district;
      select.appendChild(option);
    });
    var targetId = select.getAttribute('data-upazila');
    if (targetId) {
      select.addEventListener('change', function () {
        var upazila = document.getElementById(targetId);
        resetOptions(upazila, '-- Select --');
        (UPAZILAS[select.value] || []).forEach(function (name) {
          var option = document.createElement('option');
          option.textContent = name;
          option.value = name;
          upazila.appendChild(option);
        });
      });
    }
  });

  /* ---------- build education rows ---------- */
  var eduTable = document.getElementById('eduTable');
  var levels = [
    { key: 'ssc', label: 'SSC', boardSelect: true },
    { key: 'hsc', label: 'HSC', boardSelect: true },
    { key: 'honours', label: 'Honours', boardSelect: false },
    { key: 'masters', label: 'Masters', boardSelect: false }
  ];

  levels.forEach(function (level) {
    var row = document.createElement('tr');

    var examCell = document.createElement('td');
    examCell.className = 'label';
    examCell.textContent = level.label + ' ';
    var examInput = document.createElement('input');
    examInput.type = 'text';
    examInput.setAttribute('aria-label', level.label + ' Examination');
    examInput.placeholder = level.label;
    examCell.appendChild(examInput);
    row.appendChild(examCell);

    var boardCell = document.createElement('td');
    if (level.boardSelect) {
      var boardSelect = document.createElement('select');
      resetOptions(boardSelect, '-- Select --');
      BOARDS.forEach(function (board) {
        var option = document.createElement('option');
        option.textContent = board;
        option.value = board;
        boardSelect.appendChild(option);
      });
      boardCell.appendChild(boardSelect);
    } else {
      var boardInput = document.createElement('input');
      boardInput.type = 'text';
      boardInput.name = level.key + '_university';
      boardCell.appendChild(boardInput);
    }
    row.appendChild(boardCell);

    ['roll', 'reg'].forEach(function () {
      var cell = document.createElement('td');
      var input = document.createElement('input');
      input.type = 'text';
      cell.appendChild(input);
      row.appendChild(cell);
    });

    var typeCell = document.createElement('td');
    var typeSelect = document.createElement('select');
    resetOptions(typeSelect, '-- Select --');
    ['GPA', 'CGPA', 'Division'].forEach(function (typeName) {
      var typeOption = document.createElement('option');
      typeOption.textContent = typeName;
      typeOption.value = typeName;
      typeSelect.appendChild(typeOption);
    });
    typeCell.appendChild(typeSelect);
    row.appendChild(typeCell);

    var resultCell = document.createElement('td');
    var resultInput = document.createElement('input');
    resultInput.type = 'text';
    resultCell.appendChild(resultInput);
    row.appendChild(resultCell);

    var subjectCell = document.createElement('td');
    var subjectInput = document.createElement('input');
    subjectInput.type = 'text';
    subjectCell.appendChild(subjectInput);
    row.appendChild(subjectCell);

    var yearCell = document.createElement('td');
    var yearSelect = document.createElement('select');
    resetOptions(yearSelect, '-- Select --');
    for (var year = 2012; year <= 2027; year++) {
      var yearOption = document.createElement('option');
      yearOption.textContent = String(year);
      yearOption.value = String(year);
      yearSelect.appendChild(yearOption);
    }
    yearCell.appendChild(yearSelect);
    row.appendChild(yearCell);

    var durationCell = document.createElement('td');
    var durationInput = document.createElement('input');
    durationInput.type = 'text';
    durationCell.appendChild(durationInput);
    row.appendChild(durationCell);

    eduTable.appendChild(row);
  });

  /* ---------- Same as Present Address checkbox ---------- */
  var sameBox = document.getElementById('sameAsPresentDemo');
  if (sameBox) {
    sameBox.addEventListener('change', function () {
      if (!sameBox.checked) return;
      [['p_careof', 'pm_careof'], ['p_village', 'pm_village'],
       ['p_postoffice', 'pm_postoffice'], ['p_postcode', 'pm_postcode']]
        .forEach(function (pair) {
          document.querySelector('[name="' + pair[1] + '"]').value =
            document.querySelector('[name="' + pair[0] + '"]').value;
        });
      var pmDistrict = document.querySelector('[name="pm_district"]');
      pmDistrict.value = document.querySelector('[name="p_district"]').value;
      pmDistrict.dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('[name="pm_upazila"]').value =
        document.querySelector('[name="p_upazila"]').value;
    });
  }

  /* ---------- sample profile (fake, demo only) ---------- */
  var SAMPLE = {
    nameEn: 'MD. SAMPLE RAHMAN',
    nameBn: 'মোঃ স্যাম্পল রহমান',
    fatherName: 'MD. SAMPLE UDDIN',
    fatherNameBn: 'মোঃ স্যাম্পল উদ্দিন',
    motherName: 'MST. SAMPLE BEGUM',
    motherNameBn: 'মোছাঃ স্যাম্পল বেগম',
    dob: '2001-05-17',
    gender: 'Male',
    religion: 'Islam',
    nationality: 'Bangladeshi',
    maritalStatus: 'Single',
    nid: '1234567890',
    birthReg: '20011234567890123',
    passportId: 'AB1234567',
    mobile: '01700000000',
    email: 'sample@example.com',
    homeDistrict: 'Rangpur',
    quota: 'None',
    departmentalStatus: 'Not Applicable',
    spouseName: 'MST. SAMPLE SPOUSE',
    bloodGroup: 'B+',
    presentCareOf: 'MD. SAMPLE UDDIN',
    presentVillageRoadHouse: 'House 1, Road 2, College Para',
    presentDistrict: 'Rangpur',
    presentUpazila: 'Rangpur Sadar',
    presentPostOffice: 'Rangpur',
    presentPostCode: '5400',
    permanentCareOf: 'MD. SAMPLE UDDIN',
    permanentVillageRoadHouse: 'Village Sample, Union Sample',
    permanentDistrict: 'Dhaka',
    permanentUpazila: 'Mirpur Model',
    permanentPostOffice: 'Mirpur',
    permanentPostCode: '1216',
    sscExamName: 'SSC',
    sscBoardUniversity: 'Dinajpur',
    sscRoll: '123456',
    sscRegNo: '1712345678',
    sscPassingYear: '2018',
    sscResultType: 'GPA',
    sscResult: '5.00',
    sscSubjectGroup: 'Science',
    hscExamName: 'HSC',
    hscBoardUniversity: 'Dinajpur',
    hscRoll: '654321',
    hscRegNo: '1812345678',
    hscPassingYear: '2020',
    hscResultType: 'GPA',
    hscResult: '4.92',
    hscSubjectGroup: 'Science',
    honoursExamName: 'Honours',
    honoursBoardUniversity: 'Sample University',
    honoursRoll: '20123456',
    honoursRegNo: 'REG-2020-1234',
    honoursPassingYear: '2024',
    honoursResultType: 'CGPA',
    honoursResult: '3.50',
    honoursSubjectGroup: 'Computer Science',
    honoursDuration: '4'
  };

  /* expose for the Node/jsdom tests */
  window.JobeeDemoSample = SAMPLE;

  function loadProfile() {
    return window.JobeeVault.loadProfile();
  }

  function saveProfile(profile) {
    return window.JobeeVault.saveProfile(profile);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function strong(text) { return el('strong', '', text); }
  function showResult(parts) {
    resultEl.textContent = '';
    (Array.isArray(parts) ? parts : [parts]).forEach(function (part) {
      resultEl.appendChild(typeof part === 'string' ? document.createTextNode(part) : part);
    });
    resultEl.classList.remove('show');
    void resultEl.offsetWidth;
    resultEl.classList.add('show');
  }
  function lockedMessage() {
    showResult([strong('Profile locked আছে। '),
      'আগে extension popup বা Edit profile থেকে passphrase দিয়ে unlock করো, তারপর আবার চেষ্টা করো। ' +
      'Sample data দিয়ে টেস্ট এখনো করা যাবে।']);
  }

  function reportFill(report, sourceLabel) {
    var parts = [strong(report.filledCount + 'টি field পূরণ হয়েছে'),
      ' (' + sourceLabel + ')।'];
    if (report.missed.length) {
      parts.push(el('p', 'mt-6', 'হয়নি: ' + report.missed.slice(0, 6).map(function (item) {
        return item.label;
      }).join(', ')));
    }
    parts.push(el('p', 'muted small mt-6',
      'Password, captcha আর photo ছোঁয়া হয়নি — নিচে দেখো।'));
    showResult(parts);
  }

  document.getElementById('fillMineBtn').addEventListener('click', function () {
    loadProfile().then(function (profile) {
      var c = window.JobeeSchema.completeness(profile);
      if (c.filled <= 1) {
        showResult([strong('Profile খালি আছে। '),
          'Extension-এর Edit profile-এ তথ্য দাও, অথবা আগে Sample data দিয়ে টেস্ট চাপো।']);
        return null;
      }
      return window.JobeeFill.fill(profile).then(function (report) {
        reportFill(report, 'তোমার profile');
      });
    }).catch(function (error) {
      if (error && error.code === 'LOCKED') lockedMessage();
    });
  });

  document.getElementById('fillSampleBtn').addEventListener('click', function () {
    window.JobeeFill.fill(SAMPLE).then(function (report) {
      reportFill(report, 'sample data, সেভ হয়নি');
    });
  });

  document.getElementById('captureBtn').addEventListener('click', function () {
    var report = window.JobeeFill.capture();
    if (report.savedCount === 0) {
      showResult([strong('কিছু সেভ হয়নি। '),
        'আগে ফর্মটা পূরণ করো (Sample দিয়েও পারো, কিন্তু তাহলে sample তথ্যই profile-এ যাবে — টেস্টের পর Clear করে দিও)।']);
      return;
    }
    loadProfile().then(function (profile) {
      var merged = window.JobeeSchema.cleanProfile(profile);
      Object.keys(report.captured).forEach(function (key) {
        var value = String(report.captured[key] || '').trim();
        if (value && window.JobeeSchema.BY_KEY[key]) merged[key] = value;
      });
      return saveProfile(merged);
    }).then(function () {
      showResult([strong(report.savedCount + 'টি field profile-এ সেভ হয়েছে। '),
        'Edit profile-এ গিয়ে দেখতে পারো।']);
    }).catch(function (error) {
      if (error && error.code === 'LOCKED') lockedMessage();
    });
  });

  document.getElementById('clearBtn').addEventListener('click', function () {
    document.getElementById('demoForm').reset();
    document.querySelectorAll('[data-upazila]').forEach(function (select) {
      var upazila = document.getElementById(select.getAttribute('data-upazila'));
      if (upazila) resetOptions(upazila, '-- Select district first --');
    });
    showResult('Form খালি করা হয়েছে।');
  });

  document.getElementById('demoForm').addEventListener('submit', function (event) {
    event.preventDefault();
    showResult([strong('এটা demo, কোথাও submit হয়নি। '),
      'আসল ফর্মে submit সবসময় নিজে চেক করে করবে।']);
  });
})();
