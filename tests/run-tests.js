/* joBEE Fill tests — run the real fill/capture engine against the real
   demo form in jsdom, plus a split-DOB fixture and safety checks.
   Run: node tests/run-tests.js   (needs jsdom: cd tests && npm install) */
'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
let passed = 0;
let failed = 0;

function check(name, condition, extra) {
  if (condition) {
    passed += 1;
    console.log('  PASS  ' + name);
  } else {
    failed += 1;
    console.log('  FAIL  ' + name + (extra ? '  -> ' + extra : ''));
  }
}

function loadDemo() {
  const html = fs.readFileSync(path.join(ROOT, 'demo.html'), 'utf8')
    .replace(/<link[^>]*>/g, '')
    .replace(/<script src="[^"]*"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'https://demo.example/', runScripts: 'outside-only' });
  const { window } = dom;
  for (const file of ['schema.js', 'vault.js', 'content.js', 'demo.js']) {
    window.eval(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  }
  return window;
}

async function main() {
  console.log('== schema ==');
  const window = loadDemo();
  const schema = window.JobeeSchema;
  console.log('  profile fields:', schema.FIELDS.length);
  check('schema has 50-90 fields', schema.FIELDS.length >= 50 && schema.FIELDS.length <= 90);
  check('profile has 71 fields', schema.FIELDS.length === 71, String(schema.FIELDS.length));
  check('passport + departmental fields exist',
    !!schema.BY_KEY.passportId && !!schema.BY_KEY.departmentalStatus);
  check('empty profile defaults nationality Bangladeshi',
    schema.emptyProfile().nationality === 'Bangladeshi' &&
    schema.completeness(schema.emptyProfile()).filled === 1);
  check('old v1 profile loads, new fields empty, nationality defaulted',
    (() => { const p = schema.cleanProfile({ nameEn: 'OLD USER', nid: '123' });
      return p.nameEn === 'OLD USER' && p.passportId === '' &&
        p.departmentalStatus === '' && p.nationality === 'Bangladeshi'; })());

  console.log('== fill demo form with sample profile ==');
  const sample = window.JobeeDemoSample;
  const doc = window.document;
  const report = await window.JobeeFill.fill(sample);
  console.log('  filled:', report.filledCount, '| missed:', JSON.stringify(report.missed));
  check('filled at least 40 fields', report.filledCount >= 40, 'filled=' + report.filledCount);
  check('no missed fields', report.missed.length === 0, JSON.stringify(report.missed));

  const val = (name) => doc.querySelector('[name="' + name + '"]').value;
  check('applicant name EN', val('applicant_name') === sample.nameEn, val('applicant_name'));
  check('applicant name BN', val('applicant_name_bn') === sample.nameBn, val('applicant_name_bn'));
  check('father name EN', val('father_name') === sample.fatherName);
  check('father name BN (Bangla label row)', val('father_name_bn') === sample.fatherNameBn, val('father_name_bn'));
  check('mother name EN', val('mother_name') === sample.motherName);
  check('mother name BN', val('mother_name_bn') === sample.motherNameBn);
  check('DOB dd/mm/yyyy in text field', val('dob') === '17/05/2001', val('dob'));
  check('gender select Male (real-form style)', val('gender') === 'Male', val('gender'));
  check('nationality filled Bangladeshi', val('nationality') === 'Bangladeshi', val('nationality'));
  check('passport ID filled', val('passport_id') === sample.passportId, val('passport_id'));
  check('departmental status filled', val('departmental_status') === 'Not Applicable',
    val('departmental_status'));
  check('confirm mobile filled from mobile', val('confirm_mobile') === sample.mobile,
    val('confirm_mobile'));
  check('spouse name filled', val('spouse_name') === sample.spouseName);
  check('blood group filled', val('blood_group') === 'B+', val('blood_group'));
  check('same-as-present checkbox left unchecked by fill',
    doc.getElementById('sameAsPresentDemo').checked === false);
  check('religion select Islam', val('religion') === 'Islam', val('religion'));
  check('marital Single -> Unmarried option', val('marital_status') === 'Unmarried', val('marital_status'));
  check('quota None -> General option', val('quota') === 'General', val('quota'));
  check('NID filled', val('nid_no') === sample.nid);
  check('mobile filled', val('mobile') === sample.mobile);
  check('email filled', val('email') === sample.email);
  check('home district select', val('home_district') === 'Rangpur', val('home_district'));

  console.log('== demo mirrors the real alljobs form layout ==');
  const basicLabels = [...doc.querySelectorAll('.form-section .frow-label')]
    .map((n) => n.textContent.trim()).slice(0, 19);
  check('demo Basic Information label order matches screenshot form',
    JSON.stringify(basicLabels) === JSON.stringify([
      "Applicant's Name", 'আবেদনকারীর নাম (বাংলায়)', "Father's Name", 'পিতার নাম (বাংলায়)',
      "Mother's Name", 'মাতার নাম (বাংলায়)', 'Date of Birth', 'Nationality', 'Religion',
      'Gender', 'National ID', 'Birth Registration', 'Passport ID', 'Marital Status',
      'Mobile Number', 'Confirm Mobile Number', 'Email', 'Quota', 'Departmental Status']),
    JSON.stringify(basicLabels));
  check('demo has Application Form + Basic Information pill bars',
    [...doc.querySelectorAll('.pill-bar')].some((n) => n.textContent.includes('Application Form')) &&
    [...doc.querySelectorAll('.pill-bar')].some((n) => n.textContent.includes('Basic Information')));
  check('demo present/permanent are side-by-side columns',
    doc.querySelectorAll('.address-columns .address-column').length === 2);

  console.log('== address: present vs permanent + dependent upazila ==');
  check('present care of', val('p_careof') === sample.presentCareOf);
  check('present village', val('p_village') === sample.presentVillageRoadHouse);
  check('present district', val('p_district') === 'Rangpur', val('p_district'));
  check('present upazila filled after district (dependent)',
    val('p_upazila') === 'Rangpur Sadar', val('p_upazila'));
  check('permanent village differs from present',
    val('pm_village') === sample.permanentVillageRoadHouse, val('pm_village'));
  check('permanent district', val('pm_district') === 'Dhaka', val('pm_district'));
  check('permanent upazila filled after district (dependent)',
    val('pm_upazila') === 'Mirpur Model', val('pm_upazila'));
  check('present post code', val('p_postcode') === '5400');
  check('permanent post code', val('pm_postcode') === '1216');

  console.log('== education table (row = level, column = part) ==');
  const eduRows = doc.querySelectorAll('#eduTable tr');
  const cellVal = (row, col) => {
    const el = eduRows[row].children[col].querySelector('input, select');
    return el ? el.value : '(none)';
  };
  /* row 1 SSC, row 2 HSC, row 3 Honours, row 4 Masters
     col 0 Exam, 1 Board, 2 Roll, 3 Reg, 4 ResultType, 5 Result, 6 Subject, 7 Year, 8 Duration */
  check('SSC exam name', cellVal(1, 0) === 'SSC', cellVal(1, 0));
  check('SSC board select Dinajpur', cellVal(1, 1) === 'Dinajpur', cellVal(1, 1));
  check('SSC roll', cellVal(1, 2) === sample.sscRoll, cellVal(1, 2));
  check('SSC reg no', cellVal(1, 3) === sample.sscRegNo);
  check('SSC result type GPA', cellVal(1, 4) === 'GPA', cellVal(1, 4));
  check('SSC result', cellVal(1, 5) === '5.00');
  check('SSC subject', cellVal(1, 6) === 'Science');
  check('SSC year select', cellVal(1, 7) === '2018', cellVal(1, 7));
  check('HSC board select Dinajpur', cellVal(2, 1) === 'Dinajpur');
  check('HSC roll (not SSC roll)', cellVal(2, 2) === sample.hscRoll, cellVal(2, 2));
  check('HSC year', cellVal(2, 7) === '2020');
  check('Honours university text', cellVal(3, 1) === 'Sample University', cellVal(3, 1));
  check('Honours result type CGPA', cellVal(3, 4) === 'CGPA');
  check('Honours subject', cellVal(3, 6) === 'Computer Science');
  check('Honours duration', cellVal(3, 8) === '4', cellVal(3, 8));
  check('Masters row left empty (no sample data)', cellVal(4, 2) === '', cellVal(4, 2));

  console.log('== safety: password / captcha / file untouched ==');
  check('password untouched', val('password') === '');
  check('captcha untouched', val('captcha') === '');
  check('file input untouched', doc.querySelector('[name="photo"]').value === '');

  console.log('== capture reads the filled form back ==');
  const capture = window.JobeeFill.capture();
  console.log('  captured:', capture.savedCount, 'fields');
  check('captured at least 40 fields', capture.savedCount >= 40, 'saved=' + capture.savedCount);
  check('capture nameEn', capture.captured.nameEn === sample.nameEn);
  check('capture nameBn', capture.captured.nameBn === sample.nameBn);
  check('capture fatherNameBn', capture.captured.fatherNameBn === sample.fatherNameBn);
  check('capture dob back to ISO', capture.captured.dob === '2001-05-17', capture.captured.dob);
  check('capture gender', capture.captured.gender === 'Male', capture.captured.gender);
  check('capture presentUpazila', capture.captured.presentUpazila === 'Rangpur Sadar');
  check('capture permanentDistrict', capture.captured.permanentDistrict === 'Dhaka');
  check('capture sscBoardUniversity', capture.captured.sscBoardUniversity === 'Dinajpur');
  check('capture hscRoll', capture.captured.hscRoll === sample.hscRoll);
  check('capture honoursSubjectGroup', capture.captured.honoursSubjectGroup === 'Computer Science');
  check('capture passportId', capture.captured.passportId === sample.passportId);
  check('capture departmentalStatus', capture.captured.departmentalStatus === 'Not Applicable',
    capture.captured.departmentalStatus);
  check('capture has no separate confirmMobile key', !('confirmMobile' in capture.captured));
  check('capture same-as-present label is not an address',
    capture.captured.presentVillageRoadHouse === sample.presentVillageRoadHouse);
  check('capture has no password/captcha keys',
    !('password' in capture.captured) && !('captcha' in capture.captured));

  console.log('== round trip: clear, refill from captured profile ==');
  doc.getElementById('demoForm').reset();
  const report2 = await window.JobeeFill.fill(capture.captured);
  check('refill from captured profile fills 40+', report2.filledCount >= 40,
    'filled=' + report2.filledCount + ' missed=' + JSON.stringify(report2.missed));
  check('refill present upazila again', val('p_upazila') === 'Rangpur Sadar', val('p_upazila'));

  console.log('== split DOB (day/month/year selects) + date input ==');
  const fixture = new JSDOM(`<!DOCTYPE html><body>
    <form>
      <table>
        <tr><td>Date of Birth</td><td>
          <select name="dob_day" aria-label="Day of birth">
            <option value="">Day</option><option>16</option><option>17</option><option>18</option>
          </select>
          <select name="dob_month" aria-label="Month of birth">
            <option value="">Month</option><option>April</option><option>May</option><option>June</option>
          </select>
          <select name="dob_year" aria-label="Year of birth">
            <option value="">Year</option><option>2000</option><option>2001</option><option>2002</option>
          </select>
        </td></tr>
        <tr><td>Birth Date</td><td><input type="date" name="birth_date"></td></tr>
      </table>
    </form></body>`, { url: 'https://fixture.example/', runScripts: 'outside-only' });
  const fw = fixture.window;
  fw.eval(fs.readFileSync(path.join(ROOT, 'schema.js'), 'utf8'));
  fw.eval(fs.readFileSync(path.join(ROOT, 'content.js'), 'utf8'));
  await fw.JobeeFill.fill({ dob: '2001-05-17' });
  const fdoc = fw.document;
  check('split DOB day', fdoc.querySelector('[name="dob_day"]').value === '17',
    fdoc.querySelector('[name="dob_day"]').value);
  check('split DOB month number -> May', fdoc.querySelector('[name="dob_month"]').value === 'May',
    fdoc.querySelector('[name="dob_month"]').value);
  check('split DOB year', fdoc.querySelector('[name="dob_year"]').value === '2001');
  check('date input yyyy-mm-dd', fdoc.querySelector('[name="birth_date"]').value === '2001-05-17',
    fdoc.querySelector('[name="birth_date"]').value);
  const fixtureCapture = fw.JobeeFill.capture();
  check('capture split DOB back to ISO', fixtureCapture.captured.dob === '2001-05-17',
    fixtureCapture.captured.dob);

  console.log('== empty profile fills nothing, reports empty-profile misses ==');
  const emptyWindow = loadDemo();
  const emptyReport = await emptyWindow.JobeeFill.fill({});
  check('empty profile filled 0', emptyReport.filledCount === 0);
  check('empty profile missed reported', emptyReport.missed.length > 0);


  console.log('== vault: passphrase encryption (WebCrypto in Node) ==');
  const vault = require(path.join(ROOT, 'vault.js'));
  global.JobeeSchema = schema; /* vault.clean uses the schema when present */
  function memoryArea() {
    const data = {};
    return {
      data,
      get: (key) => Promise.resolve(key in data ? { [key]: data[key] } : {}),
      set: (obj) => { Object.assign(data, obj); return Promise.resolve(); },
      remove: (key) => { delete data[key]; return Promise.resolve(); }
    };
  }
  const local = memoryArea();
  const session = memoryArea();
  vault.configure({ local, session });
  const secretProfile = Object.assign(schema.emptyProfile(), {
    nameEn: 'MD. SECRET PERSON', nid: '1990123456789', mobile: '01711111111',
    presentDistrict: 'Rangpur'
  });

  /* v1 plaintext profile keeps working untouched */
  local.data[vault.PROFILE_KEY] = Object.assign({}, secretProfile);
  let status = await vault.status();
  check('plain mode: not protected, not locked', !status.protected && !status.locked);
  let loaded = await vault.loadProfile();
  check('plain mode: v1 profile loads as-is', loaded.nid === secretProfile.nid);

  /* enable lock migrates + removes plaintext */
  await vault.enableLock('amar-pass-123');
  status = await vault.status();
  check('lock on: protected + unlocked in session', status.protected && !status.locked);
  check('lock on: plaintext key removed', !(vault.PROFILE_KEY in local.data));
  const blobText = JSON.stringify(local.data[vault.VAULT_KEY]);
  check('ciphertext blob has no NID', !blobText.includes(secretProfile.nid));
  check('ciphertext blob has no name', !blobText.includes('SECRET'));
  check('ciphertext blob has no mobile', !blobText.includes(secretProfile.mobile));
  check('PBKDF2 iterations >= 210k', local.data[vault.VAULT_KEY].iterations >= 210000,
    String(local.data[vault.VAULT_KEY].iterations));
  loaded = await vault.loadProfile();
  check('unlocked load decrypts profile', loaded.nameEn === secretProfile.nameEn);

  /* saving while unlocked stays encrypted, fresh IV each time */
  const ivBefore = local.data[vault.VAULT_KEY].iv;
  loaded.email = 'secret@example.com';
  await vault.saveProfile(loaded);
  check('save while unlocked re-encrypts (new IV)',
    local.data[vault.VAULT_KEY].iv !== ivBefore &&
    !JSON.stringify(local.data[vault.VAULT_KEY]).includes('secret@example.com'));

  /* lock blocks access */
  await vault.lock();
  status = await vault.status();
  check('after Lock: protected + locked', status.protected && status.locked);
  let lockedCode = null;
  try { await vault.loadProfile(); } catch (e) { lockedCode = e.code; }
  check('locked loadProfile throws LOCKED', lockedCode === 'LOCKED', String(lockedCode));
  lockedCode = null;
  try { await vault.saveProfile(secretProfile); } catch (e) { lockedCode = e.code; }
  check('locked saveProfile throws LOCKED', lockedCode === 'LOCKED', String(lockedCode));

  /* wrong passphrase fails, right one works */
  let wrongCode = null;
  try { await vault.unlock('bhul-pass-999', Date.now(), { noDelay: true }); }
  catch (e) { wrongCode = e.code; }
  check('wrong passphrase rejected', wrongCode === 'WRONG_PASSPHRASE', String(wrongCode));
  status = await vault.status();
  check('still locked after wrong passphrase', status.locked);
  loaded = await vault.unlock('amar-pass-123');
  check('right passphrase unlocks + data intact',
    loaded.nid === secretProfile.nid && loaded.email === 'secret@example.com');

  /* tampered ciphertext fails */
  const goodBlob = JSON.parse(JSON.stringify(local.data[vault.VAULT_KEY]));
  const tampered = JSON.parse(JSON.stringify(goodBlob));
  tampered.data = (tampered.data[0] === 'A' ? 'B' : 'A') + tampered.data.slice(1);
  let tamperFailed = false;
  try { await vault._decryptProfile(tampered, 'amar-pass-123'); }
  catch (e) { tamperFailed = true; }
  check('tampered ciphertext fails to decrypt', tamperFailed);
  const roundTrip = await vault._decryptProfile(
    await vault._encryptProfile(secretProfile, 'round-trip-pass'), 'round-trip-pass');
  check('encrypt/decrypt round-trip', roundTrip.nid === secretProfile.nid);

  /* auto-lock after 30 min inactivity */
  const later = Date.now() + vault.AUTO_LOCK_MS + 1000;
  status = await vault.status(later);
  check('auto-lock after 30 min idle', status.protected && status.locked);
  await vault.unlock('amar-pass-123');

  /* change passphrase */
  await vault.changePassphrase('amar-pass-123', 'notun-pass-456');
  await vault.lock();
  wrongCode = null;
  try { await vault.unlock('amar-pass-123', Date.now(), { noDelay: true }); }
  catch (e) { wrongCode = e.code; }
  check('old passphrase stops working after change', wrongCode === 'WRONG_PASSPHRASE');
  loaded = await vault.unlock('notun-pass-456');
  check('new passphrase works after change', loaded.nid === secretProfile.nid);

  /* encrypted backup opens only with passphrase */
  const backup = await vault.makeEncryptedBackupFromSession(loaded);
  check('encrypted backup has no plaintext NID',
    !JSON.stringify(backup).includes(secretProfile.nid));
  const opened = await vault.openEncryptedBackup(backup, 'notun-pass-456');
  check('encrypted backup opens with passphrase', opened.mobile === secretProfile.mobile);
  wrongCode = null;
  try { await vault.openEncryptedBackup(backup, 'bhul-pass'); }
  catch (e) { wrongCode = e.code; }
  check('encrypted backup rejects wrong passphrase', wrongCode === 'WRONG_PASSPHRASE');

  /* disable lock restores plaintext, no data loss */
  const restored = await vault.disableLock('notun-pass-456');
  status = await vault.status();
  check('disable lock: back to plain mode', !status.protected && !status.locked);
  check('disable lock: vault blob removed', !(vault.VAULT_KEY in local.data));
  check('disable lock: profile restored intact',
    restored.nid === secretProfile.nid && restored.email === 'secret@example.com');
  loaded = await vault.loadProfile();
  check('plain load after disable works', loaded.nameEn === secretProfile.nameEn);

  console.log('== import validation ==');
  check('valid import accepted',
    schema.validateImport({ nameEn: 'X', nid: '123' }).ok === true);
  check('unknown key rejected',
    schema.validateImport({ nameEn: 'X', hacker: 'y' }).ok === false);
  check('non-string value rejected',
    schema.validateImport({ nameEn: 42 }).ok === false);
  check('oversized value rejected',
    schema.validateImport({ nameEn: 'x'.repeat(2001) }).ok === false);
  check('non-object rejected', schema.validateImport('nope').ok === false);
  check('array rejected', schema.validateImport([1, 2]).ok === false);

  console.log('== options page: alljobs-style layout ==');
  const optHtml = fs.readFileSync(path.join(ROOT, 'options.html'), 'utf8')
    .replace(/<link[^>]*>/g, '')
    .replace(/<script src="[^"]*"><\/script>/g, '');
  const optDom = new JSDOM(optHtml, { url: 'https://options.example/', runScripts: 'outside-only' });
  const ow = optDom.window;
  for (const file of ['schema.js', 'vault.js', 'options.js']) {
    ow.eval(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  }
  await new Promise((resolve) => setTimeout(resolve, 50));
  const odoc = ow.document;
  const optBasicLabels = [...odoc.querySelectorAll('#sec-personal .frow-label')]
    .map((n) => n.textContent.trim());
  check('options Basic Information order matches real form (+confirm row)',
    JSON.stringify(optBasicLabels) === JSON.stringify([
      "Applicant's Name", 'আবেদনকারীর নাম (বাংলায়)', "Father's Name", 'পিতার নাম (বাংলায়)',
      "Mother's Name", 'মাতার নাম (বাংলায়)', 'Date of Birth', 'Nationality', 'Religion',
      'Gender', 'National ID', 'Birth Registration', 'Passport ID', 'Marital Status',
      'Mobile Number', 'Confirm Mobile Number', 'Email', 'Quota', 'Departmental Status']),
    JSON.stringify(optBasicLabels));
  check('options pill bars present (Application/Basic/Education/Security/Backup)',
    ['Application Form', 'Basic Information', 'Education', 'Security', 'Backup']
      .every((title) => [...odoc.querySelectorAll('.pill-bar')]
        .some((n) => n.textContent.includes(title))));
  check('options address columns side by side with same-as-present checkbox',
    odoc.querySelectorAll('.address-columns .address-column').length === 2 &&
    !!odoc.getElementById('sameAsPresent'));
  check('options nationality prefilled Bangladeshi',
    odoc.getElementById('field-nationality').value === 'Bangladeshi',
    odoc.getElementById('field-nationality').value);
  check('options confirm mobile mirrors mobile (not stored)',
    (() => {
      const mobile = odoc.getElementById('field-mobile');
      const confirm = odoc.getElementById('field-confirmMobile');
      mobile.value = '01712345678';
      mobile.dispatchEvent(new ow.Event('input', { bubbles: true }));
      return confirm.value === '01712345678';
    })());
  check('options same-as-present copies + locks permanent column',
    (() => {
      odoc.getElementById('field-presentVillageRoadHouse').value = 'House 9, Road 3';
      const box = odoc.getElementById('sameAsPresent');
      box.checked = true;
      box.dispatchEvent(new ow.Event('change', { bubbles: true }));
      const perm = odoc.getElementById('field-permanentVillageRoadHouse');
      return perm.value === 'House 9, Road 3' && perm.disabled === true;
    })());
  check('options sticky save bar shows progress',
    /\/ 71 fields/.test(odoc.getElementById('toolbarCount').textContent),
    odoc.getElementById('toolbarCount').textContent);
  check('options passport field masked with eye toggle',
    odoc.getElementById('field-passportId').type === 'password');

  console.log('== manifest / CSP / permissions ==');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  check('version is 1.4.2', manifest.version === '1.4.2', manifest.version);
  const uiCss = fs.readFileSync(path.join(ROOT, 'ui.css'), 'utf8');
  check('ui.css uses forest primary #1f4d3a', uiCss.includes('#1f4d3a'));
  check('ui.css uses forest deep shade #173b2c', uiCss.includes('#173b2c'));
  check('ui.css uses ivory #f7f3ea', uiCss.includes('#f7f3ea'));
  check('no old greens left in ui.css', !/#00a63e|#008532|#2fb457|#357a52|0, 166, 62|0, 133, 50|47, 180, 87|53, 122, 82/i.test(uiCss));
  check('no maroon left in ui.css', !/maroon|641e2e|4a1521|100, 30, 46|74, 21, 33/i.test(uiCss));
  check('permissions unchanged (storage, activeTab, scripting)',
    JSON.stringify([...manifest.permissions].sort()) ===
    JSON.stringify(['activeTab', 'scripting', 'storage']));
  check('no host_permissions', !manifest.host_permissions);
  const csp = (manifest.content_security_policy || {}).extension_pages || '';
  check('CSP script-src self', csp.includes("script-src 'self'"), csp);
  check('CSP object-src self', csp.includes("object-src 'self'"), csp);
  check('CSP no unsafe-inline/eval', !/unsafe-inline|unsafe-eval/.test(csp), csp);
  check('CSP connect-src none (zero network)', csp.includes("connect-src 'none'"), csp);

  console.log('== source safety greps ==');
  const extFiles = ['schema.js', 'vault.js', 'content.js', 'popup.js', 'options.js', 'demo.js'];
  const extSource = extFiles.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  check('zero network APIs in extension source',
    !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/.test(extSource));
  check('zero innerHTML in extension source', !/innerHTML/.test(extSource));
  const extHtml = ['popup.html', 'options.html', 'demo.html']
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  check('no inline <style> or style= in pages',
    !/<style[\s>]/.test(extHtml) && !/\sstyle=/.test(extHtml));
  check('no inline event handlers in pages', !/\son(click|load|submit|change)=/.test(extHtml));
  check('header art is the clean arch/form/seal composition on all pages',
    ['popup.html', 'options.html', 'demo.html'].every((f) => {
      const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
      return html.includes('art-arch') && html.includes('art-seal-outer') &&
        html.includes('art-hex') && html.includes('art-sheet');
    }));
  check('bee-form logo mark (concept A) is inline in all page headers',
    ['popup.html', 'options.html', 'demo.html'].every((f) => {
      const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
      return html.includes('class="logo-mark"') && html.includes('logo-wing') &&
        html.includes('logo-tick') && !html.includes('src="icons/icon48.png"');
    }));
  check('bee-form logo source asset exists (assets/logo.svg)',
    fs.existsSync(path.join(ROOT, 'assets/logo.svg')) &&
    fs.readFileSync(path.join(ROOT, 'assets/logo.svg'), 'utf8').includes('#1f4d3a'));
  check('old crowded header art elements are gone',
    !/art-bird|art-sparkle|art-sun|art-foliage|art-route|art-idcard|art-badge|art-pointer/.test(extHtml + uiCss));

  console.log('');
  console.log('RESULT: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error('TEST CRASH:', error);
  process.exit(1);
});
