/* joBEE Fill — profile schema.
   Shared by popup, options page, demo page and the injected content script.
   No network, no tracking. Profile data lives only in chrome.storage.local. */
(function (global) {
  'use strict';

  var SECTIONS = [
    { id: 'personal', titleEn: 'Basic Information', titleBn: 'মৌলিক তথ্য' },
    { id: 'present', titleEn: 'Present address', titleBn: 'বর্তমান ঠিকানা' },
    { id: 'permanent', titleEn: 'Permanent address', titleBn: 'স্থায়ী ঠিকানা' },
    { id: 'education', titleEn: 'Education', titleBn: 'শিক্ষাগত যোগ্যতা' },
    { id: 'other', titleEn: 'Other Information', titleBn: 'অন্যান্য তথ্য' }
  ];

  function f(key, section, labelEn, labelBn, opts) {
    opts = opts || {};
    return {
      key: key,
      section: section,
      labelEn: labelEn,
      labelBn: labelBn,
      type: opts.type || 'text',
      options: opts.options || null,
      placeholder: opts.placeholder || '',
      aliases: opts.aliases || [],
      wide: !!opts.wide
    };
  }

  var FIELDS = [
    /* ---------- Basic information (order mirrors the real alljobs form) ---------- */
    f('nameEn', 'personal', "Applicant's Name", 'আবেদনকারীর নাম', {
      placeholder: 'As in SSC certificate, e.g. MD. RAHIM UDDIN',
      aliases: ['applicant name', 'applicants name', 'candidate name', 'full name', 'name in english', 'name english', 'your name']
    }),
    f('nameBn', 'personal', "Applicant's Name (Bangla)", 'আবেদনকারীর নাম (বাংলায়)', {
      placeholder: 'আবেদনকারীর নাম (বাংলায়)',
      aliases: ['name in bangla', 'name bangla', 'name in bengali', 'আবেদনকারীর নাম', 'প্রার্থীর নাম']
    }),
    f('fatherName', 'personal', "Father's Name", 'পিতার নাম', {
      placeholder: "Father's name in English",
      aliases: ['father name', 'fathers name', 'father']
    }),
    f('fatherNameBn', 'personal', "Father's Name (Bangla)", 'পিতার নাম (বাংলায়)', {
      placeholder: 'পিতার নাম (বাংলায়)',
      aliases: ['father name bangla', 'পিতার নাম']
    }),
    f('motherName', 'personal', "Mother's Name", 'মাতার নাম', {
      placeholder: "Mother's name in English",
      aliases: ['mother name', 'mothers name', 'mother']
    }),
    f('motherNameBn', 'personal', "Mother's Name (Bangla)", 'মাতার নাম (বাংলায়)', {
      placeholder: 'মাতার নাম (বাংলায়)',
      aliases: ['mother name bangla', 'মাতার নাম']
    }),
    f('dob', 'personal', 'Date of Birth', 'জন্ম তারিখ', {
      type: 'date',
      aliases: ['date of birth', 'birth date', 'dob', 'জন্ম তারিখ', 'জন্মতারিখ']
    }),
    f('nationality', 'personal', 'Nationality', 'জাতীয়তা', {
      placeholder: 'Bangladeshi',
      aliases: ['nationality', 'জাতীয়তা']
    }),
    f('religion', 'personal', 'Religion', 'ধর্ম', {
      type: 'select', options: ['Islam', 'Hinduism', 'Buddhism', 'Christianity', 'Other'],
      aliases: ['religion', 'ধর্ম']
    }),
    f('gender', 'personal', 'Gender', 'লিঙ্গ', {
      type: 'select', options: ['Male', 'Female', 'Other'],
      aliases: ['gender', 'sex', 'লিঙ্গ', 'জেন্ডার']
    }),
    f('nid', 'personal', 'National ID', 'জাতীয় পরিচয়পত্র (NID) নম্বর', {
      placeholder: '10 / 13 / 17 digit NID number',
      aliases: ['national id', 'nid', 'national identity', 'জাতীয় পরিচয়পত্র', 'জাতীয় পরিচয়']
    }),
    f('birthReg', 'personal', 'Birth Registration', 'জন্ম নিবন্ধন নম্বর', {
      placeholder: '17 digit birth registration number',
      aliases: ['birth registration', 'birth reg', 'জন্ম নিবন্ধন']
    }),
    f('passportId', 'personal', 'Passport ID', 'পাসপোর্ট নম্বর', {
      placeholder: 'Passport number, if you have one',
      aliases: ['passport id', 'passport no', 'passport number', 'passport', 'পাসপোর্ট']
    }),
    f('maritalStatus', 'personal', 'Marital Status', 'বৈবাহিক অবস্থা', {
      type: 'select', options: ['Single', 'Married', 'Divorced', 'Widowed'],
      aliases: ['marital status', 'marital', 'বৈবাহিক অবস্থা']
    }),
    f('mobile', 'personal', 'Mobile Number', 'মোবাইল নম্বর', {
      type: 'tel', placeholder: '01XXXXXXXXX',
      aliases: ['mobile', 'mobile number', 'confirm mobile', 'confirm mobile number', 'cell', 'phone', 'contact number', 'মোবাইল']
    }),
    f('email', 'personal', 'Email', 'ই-মেইল', {
      type: 'email', placeholder: 'you@example.com',
      aliases: ['email', 'e mail', 'ইমেইল', 'ই-মেইল']
    }),
    f('quota', 'personal', 'Quota', 'কোটা', {
      type: 'select',
      options: ['None', 'Freedom Fighter', 'Ethnic Minority', 'Physically Challenged', 'Orphan', 'Ansar/VDP', 'Other'],
      aliases: ['quota', 'কোটা']
    }),
    f('departmentalStatus', 'personal', 'Departmental Status', 'বিভাগীয় প্রার্থী কিনা', {
      type: 'select',
      options: ['Not Applicable', 'Departmental Candidate'],
      aliases: ['departmental status', 'departmental candidate', 'departmental', 'বিভাগীয়']
    })
  ];

  /* ---------- Addresses ---------- */
  var ADDRESS_PARTS = [
    ['CareOf', 'Care Of', 'যত্নে (Care of)', 'e.g. father / guardian name', ['care of', 'c o', 'যত্নে']],
    ['VillageRoadHouse', 'Village / Road / House / Flat', 'গ্রাম / রোড / বাসা / ফ্ল্যাট', 'Village, road, house or flat', ['vill road house', 'village road house', 'village', 'road house', 'house flat', 'address line', 'গ্রাম', 'বাসা ও সড়ক']],
    ['District', 'District', 'জেলা', 'e.g. Rangpur', ['district', 'zila', 'জেলা']],
    ['Upazila', 'Upazila / Thana', 'উপজেলা / থানা', 'e.g. Rangpur Sadar', ['upazila', 'thana', 'police station', 'p s', 'উপজেলা', 'থানা']],
    ['PostOffice', 'Post Office', 'ডাকঘর', 'Post office name', ['post office', 'ডাকঘর']],
    ['PostCode', 'Post Code', 'পোস্ট কোড', 'e.g. 5400', ['post code', 'postal code', 'zip', 'পোস্ট কোড', 'পোষ্টকোড']]
  ];

  ['present', 'permanent'].forEach(function (scope) {
    var scopeEn = scope === 'present' ? 'Present' : 'Permanent';
    var scopeBn = scope === 'present' ? 'বর্তমান' : 'স্থায়ী';
    ADDRESS_PARTS.forEach(function (part) {
      FIELDS.push(f(scope + part[0], scope,
        scopeEn + ' — ' + part[1], scopeBn + ' — ' + part[2],
        { placeholder: part[3], aliases: part[4], wide: part[0] === 'VillageRoadHouse' }));
    });
  });

  /* ---------- Education ---------- */
  var LEVELS = [
    ['ssc', 'SSC / Equivalent', 'এসএসসি / সমমান'],
    ['hsc', 'HSC / Equivalent', 'এইচএসসি / সমমান'],
    ['honours', 'Honours / Bachelor', 'স্নাতক (সম্মান)'],
    ['masters', 'Masters', 'স্নাতকোত্তর']
  ];

  var EDU_PARTS = [
    ['ExamName', 'Examination name', 'পরীক্ষার নাম', null, ['examination', 'exam name', 'degree name', 'পরীক্ষা']],
    ['BoardUniversity', 'Board / University', 'বোর্ড / বিশ্ববিদ্যালয়', null, ['board university', 'board', 'university', 'বোর্ড', 'বিশ্ববিদ্যালয়']],
    ['Roll', 'Roll number', 'রোল নম্বর', null, ['roll', 'roll number', 'রোল']],
    ['RegNo', 'Registration number', 'রেজিস্ট্রেশন নম্বর', null, ['registration', 'reg no', 'reg number', 'রেজিস্ট্রেশন']],
    ['PassingYear', 'Passing year', 'পাসের বছর', null, ['passing year', 'year of passing', 'year', 'পাসের বছর', 'সাল']],
    ['ResultType', 'Result type', 'ফলাফলের ধরন', ['GPA', 'CGPA', 'Division', 'Class'], ['result type', 'type of result']],
    ['Result', 'Result', 'ফলাফল', null, ['result', 'gpa', 'cgpa', 'division', 'grade', 'ফলাফল']],
    ['SubjectGroup', 'Subject / Group', 'বিষয় / বিভাগ', null, ['subject', 'group', 'department', 'major', 'বিষয়', 'বিভাগ']],
    ['Duration', 'Course duration (years)', 'কোর্সের মেয়াদ (বছর)', null, ['duration', 'course duration', 'মেয়াদ']]
  ];

  LEVELS.forEach(function (level) {
    EDU_PARTS.forEach(function (part) {
      var placeholder = '';
      if (part[0] === 'ExamName') placeholder = level[1];
      if (part[0] === 'BoardUniversity') placeholder = level[0] === 'ssc' || level[0] === 'hsc' ? 'e.g. Dinajpur' : 'University name';
      if (part[0] === 'PassingYear') placeholder = 'e.g. 2020';
      if (part[0] === 'Result') placeholder = 'e.g. 5.00';
      if (part[0] === 'SubjectGroup') placeholder = 'e.g. Science';
      FIELDS.push(f(level[0] + part[0], 'education',
        level[1] + ' — ' + part[1], level[2] + ' — ' + part[2],
        {
          type: part[3] ? 'select' : 'text',
          options: part[3],
          placeholder: placeholder,
          aliases: part[4],
          level: level[0]
        }));
      FIELDS[FIELDS.length - 1].level = level[0];
      FIELDS[FIELDS.length - 1].levelLabelEn = level[1];
      FIELDS[FIELDS.length - 1].levelLabelBn = level[2];
    });
  });

  /* ---------- Other ---------- */
  FIELDS.push(f('spouseName', 'other', "Spouse's Name", 'স্বামী/স্ত্রীর নাম (বিবাহিত হলে)', {
    placeholder: 'Spouse name, if applicable',
    aliases: ['spouse name', 'husband name', 'wife name', 'স্বামীর নাম', 'স্ত্রীর নাম']
  }));
  FIELDS.push(f('homeDistrict', 'other', 'Home District', 'নিজ জেলা', {
    placeholder: 'e.g. Rangpur',
    aliases: ['home district', 'own district', 'birth district', 'district of birth', 'place of birth', 'নিজ জেলা', 'জন্মস্থান']
  }));
  FIELDS.push(f('bloodGroup', 'other', 'Blood Group', 'রক্তের গ্রুপ', {
    type: 'select', options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
    aliases: ['blood group', 'blood', 'রক্তের গ্রুপ']
  }));
  FIELDS.push(f('experience', 'other', 'Experience (if any)', 'অভিজ্ঞতা (যদি থাকে)', {
    type: 'textarea', wide: true,
    placeholder: 'Job experience, if the form asks for it',
    aliases: ['experience', 'work experience', 'অভিজ্ঞতা']
  }));
  FIELDS.push(f('skills', 'other', 'Skills / training', 'দক্ষতা / প্রশিক্ষণ', {
    type: 'textarea', wide: true,
    placeholder: 'e.g. Computer (MS Word, Excel), typing Bangla + English',
    aliases: ['skills', 'skill', 'computer skill', 'training', 'দক্ষতা', 'প্রশিক্ষণ']
  }));

  var BY_KEY = {};
  FIELDS.forEach(function (field) { BY_KEY[field.key] = field; });

  function emptyProfile() {
    var profile = {};
    FIELDS.forEach(function (field) { profile[field.key] = ''; });
    /* the real form comes prefilled with this */
    profile.nationality = 'Bangladeshi';
    return profile;
  }

  function cleanProfile(raw) {
    var profile = emptyProfile();
    if (raw && typeof raw === 'object') {
      FIELDS.forEach(function (field) {
        var value = raw[field.key];
        if (value !== null && value !== undefined) profile[field.key] = String(value).trim();
      });
    }
    if (!profile.nationality) profile.nationality = 'Bangladeshi';
    return profile;
  }

  function completeness(profile) {
    var filled = 0;
    FIELDS.forEach(function (field) {
      if (profile && String(profile[field.key] || '').trim()) filled += 1;
    });
    return { filled: filled, total: FIELDS.length };
  }

  /* Fields shown masked in the profile editor (eye toggle reveals). */
  var SENSITIVE_KEYS = ['nid', 'birthReg', 'passportId', 'mobile'];

  function sectionCompleteness(profile) {
    var out = {};
    SECTIONS.forEach(function (section) { out[section.id] = { filled: 0, total: 0 }; });
    FIELDS.forEach(function (field) {
      out[field.section].total += 1;
      if (profile && String(profile[field.key] || '').trim()) out[field.section].filled += 1;
    });
    return out;
  }

  /* Strict check for imported profile JSON. Returns {ok, profile} or
     {ok:false, error}. Unknown keys, non-string values and oversized
     values are rejected, never silently accepted. */
  function validateImport(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, error: 'File-এর ভেতরে profile পাওয়া যায়নি। Export করা JSON file-টাই দাও।' };
    }
    var keys = Object.keys(raw);
    if (keys.length > FIELDS.length) {
      return { ok: false, error: 'File-এ অনেক বেশি তথ্য আছে, এটা joBEE Fill-এর backup মনে হচ্ছে না।' };
    }
    var unknown = keys.filter(function (key) { return !BY_KEY[key]; });
    if (unknown.length) {
      return { ok: false, error: 'File-এ অচেনা field আছে (' + unknown.slice(0, 3).join(', ') +
        ')। শুধু joBEE Fill থেকে Export করা file-ই import করা যাবে।' };
    }
    for (var i = 0; i < keys.length; i++) {
      var value = raw[keys[i]];
      if (typeof value !== 'string') {
        return { ok: false, error: 'File-এর তথ্য ঠিক format-এ নেই (' + keys[i] + ')। Export করা file-টাই দাও।' };
      }
      if (value.length > 2000) {
        return { ok: false, error: 'একটা field অস্বাভাবিক বড় (' + keys[i] + '), file-টা বিশ্বাস করা যাচ্ছে না।' };
      }
    }
    return { ok: true, profile: cleanProfile(raw) };
  }

  global.JobeeSchema = {
    SECTIONS: SECTIONS,
    FIELDS: FIELDS,
    BY_KEY: BY_KEY,
    LEVELS: LEVELS,
    SENSITIVE_KEYS: SENSITIVE_KEYS,
    emptyProfile: emptyProfile,
    cleanProfile: cleanProfile,
    completeness: completeness,
    sectionCompleteness: sectionCompleteness,
    validateImport: validateImport
  };
})(typeof window !== 'undefined' ? window : globalThis);
