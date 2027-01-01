<p align="center">
  <img src="assets/logo.svg" alt="joBEE Fill logo" width="160">
</p>

<h1 align="center">joBEE Fill</h1>

<p align="center">One-click autofill for Bangladeshi government job application forms — your data stays only in your browser.</p>

<p align="center">সরকারি চাকরির ফর্ম এক ক্লিকে পূরণ করো · তোমার তথ্য শুধু তোমার ব্রাউজারেই থাকে।</p>


<p align="center">
  বাংলা · English
</p>

<p align="center">
  <img alt="Chrome Manifest V3" src="https://img.shields.io/badge/Chrome-Manifest%20V3-20303c">
  <img alt="privacy local only" src="https://img.shields.io/badge/privacy-local%20only-e4573d">
</p>

<p align="center">
  <a href="https://github.com/sajedrahmanorpo/joBEE_Fill/releases">
    <img alt="Download ZIP" src="https://img.shields.io/badge/Download%20ZIP-e4573d?style=for-the-badge">
  </a>
</p>

---

প্রতিটা সরকারি চাকরির আবেদনে একই তথ্য বারবার লিখতে হয়: নাম, পিতা-মাতার নাম, NID, ঠিকানা, SSC/HSC-র বোর্ড, রোল, ফলাফল। joBEE Fill-এ একবার প্রোফাইল সেভ করে রাখলে, পরের প্রতিটা ফর্মে এক ক্লিকেই সেগুলো বসে যায়।

joBEE Fill is a small Chrome extension (Manifest V3, plain HTML/CSS/JS, no build step). It is the companion to joBEE, the weekly Bangla govt-job mail bot: joBEE finds the circular, joBEE Fill fills the form.

## Install · ইনস্টল করো

1. ZIP file-টা download করে unzip করো (একটা folder পাবে, যার ভেতরে `manifest.json` আছে)।
2. Chrome-এ নতুন tab খুলে লিখো: `chrome://extensions`
3. উপরে ডানদিকে **Developer mode** চালু করো।
4. **Load unpacked** চেপে unzip করা folder-টা select করো।
5. Toolbar-এ joBEE Fill icon আসবে। Pin করে রাখলে সুবিধা হবে।

> Chrome Web Store-এ নেই বলে Developer mode লাগে। Folder-টা মুছে ফেললে বা সরালে extension কাজ করবে না, তাই এক জায়গায় রেখে দাও।

## Use · ব্যবহার

**প্রথমবার (একবারই):**

- Extension icon → **Edit profile** → নিজের তথ্য দিয়ে **Save profile** চাপো। অথবা
- যেকোনো আবেদন ফর্ম নিজে পূরণ করে extension icon → **Save from this form · এই ফর্ম থেকে সেভ করো** চাপো। ফর্মের তথ্য প্রোফাইলে সেভ হয়ে যাবে।

**এরপর প্রতিবার:**

1. আবেদনের ফর্ম পেজটা খোলো (যেমন Teletalk/alljobs-এর application form)।
2. Extension icon → **Fill this form · ফর্মটি পূরণ করো** চাপো।
3. কয়টা field পূরণ হলো, কোনগুলো হলো না, popup-এ দেখাবে। বাকিগুলো নিজে দাও।
4. ছবি, signature, captcha নিজে দাও। পুরো ফর্ম চেক করে **submit নিজে করো**।

**Demo form:** extension popup-এর **Demo form** বোতামে Teletalk-স্টাইল নকল ফর্ম আছে। আসল আবেদনের আগে sample data দিয়ে টেস্ট করে দেখতে পারো।

Fill বা Save চাপলে popup আগে দেখাবে কোন সাইটে কাজটা হচ্ছে (যেমন `bitac.teletalk.com.bd`) — ঠিক সাইট কিনা দেখে **হ্যাঁ** চাপলেই তথ্য যাবে। ভুল বা নকল সাইটে তথ্য যাওয়ার ভয় নেই।

## Privacy · গোপনীয়তা

- তোমার সব তথ্য শুধু এই ব্রাউজারের ভেতরে সেভ থাকে (`chrome.storage.local`)।
- কোনো server নেই, কোনো network call নেই, কোনো analytics/tracking নেই। Code খুলে দেখলেই বোঝা যাবে।
- Permission মাত্র তিনটা: `storage` (প্রোফাইল সেভ), `activeTab` আর `scripting` (তুমি Fill/Save চাপলেই শুধু সেই tab-এ কাজ করা)। কোনো site-এ সবসময় ঢোকার permission (`<all_urls>`) নেই।
- Extension কখনো নিজে submit করে না, password/captcha/photo upload-এর field ছোঁয় না।
- Profile **Export** করে backup রাখতে পারো। Passphrase lock চালু না থাকলে সেই file-এ NID-সহ সব তথ্য খোলা অবস্থায় থাকে, কারো কাছে পাঠিও না। Lock চালু থাকলে backup-ও encrypted হয়।
- Import-এর সময় file যাচাই করা হয়: অচেনা field বা ভুল format থাকলে import হবে না।
- **Clear all data** দিয়ে যেকোনো সময় সব মুছে ফেলা যায়।

## Security · নিরাপত্তা (v1.1.0)

**Passphrase lock (ঐচ্ছিক, default বন্ধ):** Edit profile → **Security** অংশে passphrase দিলে profile-এর তথ্য **AES-GCM 256-bit encryption**-এ সেভ থাকবে (key তৈরি হয় PBKDF2 দিয়ে, 310,000 বার ঘুরিয়ে)। তখন browser-এর storage-এ শুধু encrypted লেখা থাকে, passphrase ছাড়া পড়া যায় না।

- Unlock করলে key শুধু browser session-এ থাকে — browser বন্ধ করলে, **Lock now** চাপলে, বা ৩০ মিনিট ব্যবহার না করলে নিজে lock হয়ে যায়।
- ভুল passphrase বারবার দিলে অপেক্ষা বাড়তে থাকে, যাতে আন্দাজে চেষ্টা করা কঠিন হয়।
- Passphrase বদলানো যায়, lock বন্ধও করা যায় (এখনকার passphrase লাগবে)।
- **Passphrase ভুলে গেলে তথ্য আর ফেরত পাওয়া যাবে না।** Passphrase কোথাও সেভ থাকে না, reset করার উপায় নেই। চালু করার আগে Export করে backup রেখে দাও (lock চালুর পরের backup-ও একই passphrase দিয়ে খুলবে)।
- সৎ সীমা: lock সেভ করা তথ্য রক্ষা করে — কম্পিউটার বা browser profile অন্য কারো হাতে গেলেও passphrase ছাড়া সে পড়তে পারবে না। কিন্তু unlock করা অবস্থায় কেউ এই কম্পিউটার ব্যবহার করতে পারলে সে তথ্য দেখতে পারবে, আর কম্পিউটারেই virus/malware থাকলে কোনো lock-ই পুরো রক্ষা করতে পারে না।
- Extension page-গুলোতে কড়া Content Security Policy আছে (`script-src 'self'`, `connect-src 'none'`), তাই বাইরের script চলতে পারে না, network call-ও অসম্ভব।
- NID, জন্ম নিবন্ধন আর মোবাইল নম্বর profile page-এ লুকানো (masked) থাকে, চোখের বোতাম চাপলে দেখা যায়।

## Update · নতুন version বসানো

আগের version থেকে update করতে profile-এর তথ্য হারাবে না, যদি ঠিকভাবে করো:

1. সাবধানতার জন্য আগে Edit profile → **Export** করে backup রেখে দাও।
2. নতুন ZIP-টা **আগের folder-এর ভেতরেই** unzip করে file-গুলো replace করো (একই folder, একই জায়গা)।
3. Chrome-এ `chrome://extensions` খুলে joBEE Fill-এর **Reload** (ঘূর্ণি) বোতাম চাপো। Version 1.4.2 দেখাবে, profile আগের মতোই থাকবে।
4. Extension remove করে অন্য folder থেকে আবার Load unpacked করলে Chrome নতুন extension ধরে নিতে পারে, তখন সেভ করা profile নাও থাকতে পারে — তাই একই folder-এ replace করাই নিরাপদ।

Your data stays in this browser only. Nothing is sent anywhere.

## What it fills · যা যা বসে

71টি profile field: নাম (English + বাংলা), পিতা-মাতার নাম (English + বাংলা), জন্ম তারিখ, লিঙ্গ, ধর্ম, জাতীয়তা, বৈবাহিক অবস্থা, NID, জন্ম নিবন্ধন, পাসপোর্ট, মোবাইল, ই-মেইল, কোটা, বিভাগীয় অবস্থা, স্বামী/স্ত্রীর নাম, নিজ জেলা, রক্তের গ্রুপ, বর্তমান ও স্থায়ী ঠিকানা (Care of, গ্রাম/রোড/বাসা, ডাকঘর, পোস্ট কোড, উপজেলা, জেলা), আর SSC / HSC / Honours / Masters-এর পরীক্ষা, বোর্ড/বিশ্ববিদ্যালয়, রোল, রেজিস্ট্রেশন, পাসের বছর, ফলাফলের ধরন, ফলাফল, বিষয়/বিভাগ, মেয়াদ।

Field চেনা হয় label, table-এর row/column header (Teletalk-এর টেবিল ফর্মের মতো), field name/id, placeholder আর বাংলা label দেখে। District select করলে Upazila-র option আসতে সময় লাগে বলে Fill কয়েক ধাপে চলে, যাতে dependent dropdown-ও বসে।

## Limits · সীমা

- প্রতিটা ওয়েবসাইটের ফর্ম আলাদা। কোনো field না বসলে popup-এ নাম দেখাবে, সেটা নিজে দিলেই হবে।
- ছবি, signature, captcha, password আর submit সবসময় নিজের কাজ।
- Laptop/desktop Chrome-এর জন্য। মোবাইলে চলবে না।
- Submit-এর আগে ফর্মটা নিজে চেক করা বাধ্যতামূলক। ভুল তথ্যে আবেদন বাতিল হতে পারে, দায়িত্ব তোমার।

## Develop · কোড

Plain HTML/CSS/JS, কোনো build step নেই।

| File | কাজ |
| --- | --- |
| `manifest.json` | Manifest V3, permissions: storage, activeTab, scripting |
| `schema.js` | Profile-এর 71 field, section, alias, import যাচাই |
| `vault.js` | Profile storage + passphrase encryption (AES-GCM, PBKDF2) |
| `content.js` | Fill + capture engine (popup থেকে on-demand inject হয়) |
| `popup.html` / `popup.js` | Fill, Save from form, site confirm, unlock, Edit profile, Demo |
| `options.html` / `options.js` | Profile editor, security settings, import/export, clear |
| `demo.html` / `demo.js` | Teletalk-স্টাইল demo ফর্ম, sample data |
| `ui.css` | দুই রঙ: muted deep forest `#1f4d3a` (header ও লেখার জন্য deep shade `#173b2c`) + soft ivory `#f7f3ea` |

Test (jsdom দিয়ে আসল demo ফর্মে fill/capture চালায়):

```bash
cd tests
npm install
node run-tests.js
```

Made by Sajed Rahman
