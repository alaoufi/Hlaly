/* حلالي — التحقّق من وجود تحديث وتثبيته (اختياري — أُلغي التحديث الإلزامي بقرار المالك).
   • الفحص التلقائي يُنبّه فقط (نقطة حمراء على ☰ وبطاقة في الإعدادات) ولا يحجب التطبيق.
   • شاشة التحديث تُفتح فقط عند الضغط على «تحقق من وجود تحديث» أو بطاقة التحديث، وفيها زر «لاحقاً».
   لا يوجد أي تبديل للحزمة داخل التطبيق نفسه (OTA) — التحديث ملف APK كامل موقَّع بنفس مفتاح
   التوقيع الثابت دائماً، فيُثبَّت فوق النسخة القديمة دون حذف ومع حفظ كل بيانات المستخدم.
   • «⬇️ تحديث الآن»: يُنزَّل APK داخل مساحة التطبيق الخاصة (لا يعتمد على مدير تنزيلات النظام —
     وهذا بالضبط ما كان يُعلِّق سابقاً على بعض الأجهزة)، ثم يُفتَح مثبّت النظام عليه مباشرة عبر
     FileProvider + نيّة تثبيت أصلية (إضافة كابسيتور محلية: mrahi-updater). زرّ احتياطي
     «نسخ رابط التنزيل» يبقى متاحاً دائماً لمن يفضّل التنزيل اليدوي عبر المتصفّح. */
(function () {
  'use strict';
  // التجريبية تحدّث من وسمها وحده apk-trial، والإنتاج من apk-latest؛
  // لا تعبر نسخةٌ وسمَ الأخرى أبداً، والتثبيت فوق الحالي بنفس التوقيع.
  function updateUrls(trial) {
    return trial
      ? { versionJson: 'https://github.com/alaoufi/Hlaly/releases/download/apk-trial/version.json',
          apk: 'https://github.com/alaoufi/Hlaly/releases/download/apk-trial/hlaly-trial.apk' }
      : { versionJson: 'https://github.com/alaoufi/Hlaly/releases/download/apk-latest/version.json',
          apk: 'https://github.com/alaoufi/Hlaly/releases/download/apk-latest/hlaly.apk' };
  }
  function urls() { return updateUrls(typeof window !== 'undefined' && !!window.MRAH_TRIAL); }
  // نصوص شاشة التحديث: الإدارة عربي، والراعي بلغته في لوحته فقط
  var UPD_TEXTS = {
    ar: { title: 'تحديث متاح', newVer: 'صدرت نسخة جديدة من حلالي', curVer: 'نسختك الحالية', now: '⬇️ تحديث الآن', later: 'لاحقاً', copy: '📋 نسخ رابط التنزيل (تحديث يدوي)', downloading: 'جارٍ التنزيل…', done: 'اكتمل التنزيل — يُفتح المثبّت…', finish: 'أكمل التثبيت من الشاشة التي فُتحت، ثم أعد فتح التطبيق. يُثبَّت فوق نسختك بلا حذف وبياناتك محفوظة.', perm: 'فعِّل «السماح بالتثبيت من هذا المصدر» في الشاشة التي فُتحت، ثم اضغط «تحديث الآن» مرّة أخرى.', fail: 'تعذّر التنزيل داخل التطبيق — يُفتح رابط التنزيل في المتصفح، ثبّته فوق نسختك وبياناتك محفوظة.', copied: '✅ نُسخ الرابط — افتح متصفّح جهازك والصقه في شريط العنوان', copyFail: 'تعذّر النسخ — انسخ الرابط الظاهر يدوياً', checking: 'جارٍ البحث عن تحديث…', latest: 'أنت على آخر نسخة ✅', offline: 'لا يوجد اتصال بالإنترنت', err: 'تعذّر الفحص — حاول لاحقاً', mobileOnly: 'التحديث متاح في تطبيق الجوال', optional: 'التحديث اختياري — لن يُقفل التطبيق ولا بياناتك إن أجلّته.' },
    bn: { title: 'হালনাগাদ পাওয়া যাচ্ছে', newVer: 'হালালির নতুন সংস্করণ এসেছে', curVer: 'আপনার বর্তমান সংস্করণ', now: '⬇️ এখনই হালনাগাদ করুন', later: 'পরে', copy: '📋 ডাউনলোড লিংক কপি করুন', downloading: 'ডাউনলোড হচ্ছে…', done: 'ডাউনলোড শেষ — ইনস্টলার খুলছে…', finish: 'খোলা পর্দা থেকে ইনস্টল শেষ করুন, তারপর অ্যাপ আবার খুলুন। আগের সংস্করণের উপরেই বসবে, মুছতে হবে না।', perm: 'খোলা পর্দায় «এই উৎস থেকে ইনস্টল অনুমতি দিন» চালু করে আবার «এখনই হালনাগাদ করুন» চাপুন।', fail: 'অ্যাপের ভিতরে ডাউনলোড হয়নি — ব্রাউজারে লিংক খুলছে, আগের সংস্করণের উপরেই ইনস্টল করুন।', copied: '✅ লিংক কপি হয়েছে — ব্রাউজারে বসান', copyFail: 'কপি হয়নি — লিংকটি হাতে কপি করুন', checking: 'হালনাগাদ খোঁজা হচ্ছে…', latest: 'আপনি সর্বশেষ সংস্করণে আছেন ✅', offline: 'ইন্টারনেট সংযোগ নেই', err: 'যাচাই হয়নি — পরে চেষ্টা করুন', mobileOnly: 'হালনাগাদ মোবাইল অ্যাপে পাওয়া যায়', optional: 'হালনাগাদ ঐচ্ছিক — পরে করলেও অ্যাপ বন্ধ হবে না।' },
    hi: { title: 'अद्यतन उपलब्ध है', newVer: 'हलाली का नया संस्करण आया है', curVer: 'आपका वर्तमान संस्करण', now: '⬇️ अभी अद्यतन करें', later: 'बाद में', copy: '📋 डाउनलोड लिंक कॉपी करें', downloading: 'डाउनलोड हो रहा है…', done: 'डाउनलोड पूरा — इंस्टॉलर खुल रहा है…', finish: 'खुली स्क्रीन से इंस्टॉल पूरा करें, फिर ऐप फिर खोलें। पुराने संस्करण के ऊपर ही लगेगा, हटाना नहीं पड़ेगा।', perm: 'खुली स्क्रीन में «इस स्रोत से इंस्टॉल की अनुमति दें» चालू करके फिर «अभी अद्यतन करें» दबाएँ।', fail: 'ऐप के अंदर डाउनलोड नहीं हुआ — ब्राउज़र में लिंक खुल रहा है, पुराने संस्करण के ऊपर इंस्टॉल करें।', copied: '✅ लिंक कॉपी हो गया — ब्राउज़र में चिपकाएँ', copyFail: 'कॉपी नहीं हुआ — लिंक हाथ से कॉपी करें', checking: 'अद्यतन खोजा जा रहा है…', latest: 'आप नवीनतम संस्करण पर हैं ✅', offline: 'इंटरनेट नहीं है', err: 'जाँच नहीं हुई — बाद में कोशिश करें', mobileOnly: 'अद्यतन मोबाइल ऐप में उपलब्ध है', optional: 'अद्यतन वैकल्पिक है — बाद में करने से ऐप बंद नहीं होगा।' },
    am: { title: 'ዝማኔ አለ', newVer: 'የሀላሊ አዲስ ስሪት ወጥቷል', curVer: 'የእርስዎ አሁን ያለው ስሪት', now: '⬇️ አሁን አዘምን', later: 'በኋላ', copy: '📋 የማውረጃ አገናኙን ቅዳ', downloading: 'በማውረድ ላይ…', done: 'ማውረዱ ተጠናቋል — መጫኛ ይከፈታል…', finish: 'ከተከፈተው ገጽ መጫኑን ጨርሰው መተግበሪያውን እንደገና ይክፈቱ። በድሮው ስሪት ላይ ይጫናል፣ መሰረዝ አያስፈልግም።', perm: 'በተከፈተው ገጽ «ከዚህ ምንጭ መጫን ፍቀድ»ን አብርተው እንደገና «አሁን አዘምን» ይጫኑ።', fail: 'በመተግበሪያው ውስጥ ማውረድ አልተቻለም — አገናኙ በአሳሽ ይከፈታል፣ በድሮው ስሪት ላይ ይጫኑት።', copied: '✅ አገናኙ ተቅድቷል — በአሳሽ ይለጥፉት', copyFail: 'መቅዳት አልተቻለም — አገናኙን በእጅ ይቅዱት', checking: 'ዝማኔ በመፈለግ ላይ…', latest: 'በአዲሱ ስሪት ላይ ነዎት ✅', offline: 'ኢንተርኔት የለም', err: 'መፈተሽ አልተቻለም — በኋላ ይሞክሩ', mobileOnly: 'ዝማኔው በሞባይል መተግበሪያ ይገኛል', optional: 'ዝማኔው አማራጭ ነው — በኋላ ቢያደርጉት መተግበሪያው አይዘጋም።' },
    ur: { title: 'اپ ڈیٹ دستیاب ہے', newVer: 'حلالی کا نیا ورژن آیا ہے', curVer: 'آپ کا موجودہ ورژن', now: '⬇️ ابھی اپ ڈیٹ کریں', later: 'بعد میں', copy: '📋 ڈاؤن لوڈ لنک کاپی کریں', downloading: 'ڈاؤن لوڈ ہو رہا ہے…', done: 'ڈاؤن لوڈ مکمل — انسٹالر کھل رہا ہے…', finish: 'کھلی اسکرین سے انسٹال مکمل کریں، پھر ایپ دوبارہ کھولیں۔ پرانے ورژن کے اوپر ہی لگے گا، حذف نہیں کرنا پڑے گا۔', perm: 'کھلی اسکرین میں «اس ذریعے سے انسٹال کی اجازت دیں» آن کر کے پھر «ابھی اپ ڈیٹ کریں» دبائیں۔', fail: 'ایپ کے اندر ڈاؤن لوڈ نہیں ہوا — براؤزر میں لنک کھل رہا ہے، پرانے ورژن کے اوپر انسٹال کریں۔', copied: '✅ لنک کاپی ہو گیا — براؤزر میں چسپاں کریں', copyFail: 'کاپی نہیں ہوا — لنک ہاتھ سے کاپی کریں', checking: 'اپ ڈیٹ تلاش کیا جا رہا ہے…', latest: 'آپ تازہ ترین ورژن پر ہیں ✅', offline: 'انٹرنیٹ نہیں ہے', err: 'جانچ نہیں ہوئی — بعد میں کوشش کریں', mobileOnly: 'اپ ڈیٹ موبائل ایپ میں دستیاب ہے', optional: 'اپ ڈیٹ اختیاری ہے — بعد میں کرنے سے ایپ بند نہیں ہوگی۔' },
    so: { title: 'Cusbooneysiin waa diyaar', newVer: 'Nooc cusub oo Xalaali ah waa soo baxay', curVer: 'Noocaaga hadda', now: '⬇️ Hadda cusbooneysii', later: 'Mar dambe', copy: '📋 Koobiyee linkiga soo dejinta', downloading: 'Waa la soo dejinayaa…', done: 'Soo dejintu waa dhammaatay — rakibuhu waa furmayaa…', finish: 'Ka dhammaystir rakibidda shaashadda furan, ka dibna app-ka mar kale fur. Wuxuu ku rakibmayaa noocaagii hore, tirtirid looma baahna.', perm: 'Shaashadda furan ka shid «u oggolow rakibidda isha-kan», ka dibna mar kale riix «Hadda cusbooneysii».', fail: 'App-ka gudihiisa lama soo dejin karin — linkigu browser-ka ayuu ku furmayaa, ku rakib noocaagii hore.', copied: '✅ Linkiga waa la koobiyeeyay — browser-ka ku dheji', copyFail: 'Lama koobiyeyn karin — linkiga gacanta ku koobiyee', checking: 'Cusbooneysiin waa la raadinayaa…', latest: 'Waxaad ku jirtaa nooca ugu dambeeya ✅', offline: 'Internet ma jiro', err: 'Lama hubin karin — mar dambe isku day', mobileOnly: 'Cusbooneysiintu waxay ku jirtaa app-ka mobilka', optional: 'Cusbooneysiintu waa ikhtiyaari — haddii aad mar dambe samayso app-ku ma xirmayo.' },
  };
  function updateText(lang, key) { var t = UPD_TEXTS[lang] || UPD_TEXTS.ar; return t[key] || UPD_TEXTS.ar[key] || key; }
  // لغة واجهة التحديث: راعٍ مسجل بلغته، وغيره عربي (الإدارة عربي فقط)
  function uiLang(explicit) {
    if (explicit && UPD_TEXTS[explicit]) return explicit;
    try {
      var sess = JSON.parse(localStorage.getItem('mrahi_live_session') || 'null');
      var m = sess && sess.member;
      if (m && m.role === 'shepherd' && UPD_TEXTS[m.lang]) return m.lang;
      var id = localStorage.getItem('mrahi_current_member') || 'owner';
      var members = JSON.parse(localStorage.getItem('mrahi_members_local') || '[]');
      var cur = (members || []).filter(function (x) { return x && x.id === id; })[0];
      if (cur && cur.role === 'shepherd' && UPD_TEXTS[cur.lang]) return cur.lang;
    } catch (e) {}
    return 'ar';
  }
  var gateOpen = false;

  // مقارنة إصدار كاملة (1.1.0 أحدث من 1.0.999) — كانت تقارن الرقم الأخير فقط فتضيع ترقيات
  // الرقم الأوسط/الأول. المنطق في logic.js ومُختبَر آلياً، مع بديل محلي إن لم يُحمَّل.
  function compareVersions(a, b) {
    if (typeof MrahiLogic !== 'undefined' && MrahiLogic.compareVersions) return MrahiLogic.compareVersions(a, b);
    var pa = String(a || '0').split('.'), pb = String(b || '0').split('.');
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
      var d = (parseInt(pa[i], 10) || 0) - (parseInt(pb[i], 10) || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }
  function isNewerVersion(latest, current) { return !!latest && compareVersions(latest, current || '0') > 0; }
  // للاختبارات الآلية فقط (node) — لا أثر له في التطبيق
  if (typeof module !== 'undefined' && module.exports) { module.exports = { compareVersions: compareVersions, isNewerVersion: isNewerVersion, updateUrls: updateUrls, updateText: updateText }; return; }
  function say(msg) { try { if (typeof toast === 'function') toast(msg); } catch (e) {} }
  function currentVersion() { return window.MRAH_VERSION || '0'; }
  // رقم النسخة الحقيقي من النظام (versionName) — لا من version.js الذي قد يعلّقه كاش WebView
  // على رقم قديم بعد التحديث فيظهر بوّابة تحديث وهمية. يُستدعى قبل أي فحص.
  async function syncNativeVersion() {
    try {
      var P = plugins();
      if (P.App && P.App.getInfo) { var info = await P.App.getInfo(); if (info && info.version) window.MRAH_VERSION = String(info.version); }
    } catch (e) {}
  }
  function isNewer(meta) { return !!(meta && meta.version) && isNewerVersion(meta.version, currentVersion()); }
  function plugins() { return (window.Capacitor && window.Capacitor.Plugins) || {}; }

  // قراءة رقم أحدث نسخة فقط. CapacitorHttp إن توفّر لتفادي CORS، وإلا fetch.
  async function fetchLatest() {
    var P = plugins();
    if (P.CapacitorHttp) {
      var r = await P.CapacitorHttp.get({ url: urls().versionJson, headers: { 'Cache-Control': 'no-cache' } });
      var m = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
      return (m && m.version) ? m : null;
    }
    var resp = await fetch(urls().versionJson, { cache: 'no-store' });
    var j = await resp.json();
    return (j && j.version) ? j : null;
  }

  function copyLinkFallback(u, statusEl) {
    var ta = statusEl;
    (async function () {
      var ok = false;
      try { if (typeof copyText === 'function') ok = await copyText(u); } catch (e) {}
      if (ta) ta.textContent = ok ? updateText(uiLang(), 'copied') : updateText(uiLang(), 'copyFail');
      say(ok ? updateText(uiLang(), 'copied') : updateText(uiLang(), 'copyFail'));
    })();
  }

  // ينزّل APK داخل مساحة التطبيق الخاصة (لا مدير تنزيلات النظام) مع تقدّم إن أمكن، ثم يعيد المسار المحلّي
  async function downloadApk(url, version, onProgress) {
    var P = plugins();
    if (!P.Filesystem || !P.Filesystem.downloadFile) throw new Error('no-native-download');
    var filename = 'hlaly-' + (version || 'update') + '.apk';
    var relPath = 'mrahi-updates/' + filename;
    var sub = null;
    try {
      if (P.Filesystem.addListener && onProgress) {
        sub = await P.Filesystem.addListener('progress', function (ev) {
          try { onProgress(ev && ev.bytes, ev && ev.contentLength); } catch (e) {}
        });
      }
    } catch (e) { sub = null; }
    try { await P.Filesystem.mkdir({ path: 'mrahi-updates', directory: 'CACHE', recursive: true }); } catch (e) {}
    try {
      var res = await P.Filesystem.downloadFile({ url: url, path: relPath, directory: 'CACHE', progress: true });
      var raw = (res && res.path) || '';
      return String(raw).replace(/^file:\/\//, '');
    } finally {
      try { if (sub && sub.remove) await sub.remove(); } catch (e) {}
    }
  }

  // يتحقّق من إذن «تثبيت من مصادر غير معروفة»، يفتح إعداده عند الحاجة، ثم يطلب التثبيت الفعلي
  async function installApk(path, statusEl) {
    var P = plugins();
    if (!P.Updater) throw new Error('no-native-installer');
    var can = true;
    try { var r = await P.Updater.canInstall(); can = !r || r.value !== false; } catch (e) {}
    if (!can) {
      if (statusEl) statusEl.textContent = updateText(uiLang(), 'perm');
      try { await P.Updater.openInstallSettings(); } catch (e) {}
      throw new Error('permission-needed');
    }
    await P.Updater.install({ path: path });
  }

  // ===== شاشة التحديث (اختيارية، تُغلق بزر «لاحقاً») =====
  function renderGate(meta, lang) {
    lang = uiLang(lang); var TX = function (k) { return updateText(lang, k); };
    var root = document.getElementById('mrahiForceGate');
    if (!root) {
      root = document.createElement('div');
      root.id = 'mrahiForceGate';
      root.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0f2a1a;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;overflow:auto;direction:' + ((lang === 'ar' || lang === 'ur') ? 'rtl' : 'ltr') + ';font-family:inherit';
      document.body.appendChild(root);
    }
    var apkUrl = (meta.url && meta.url.indexOf('https://github.com/alaoufi/Hlaly/releases/download/') === 0) ? meta.url : urls().apk;   // لا تنزيل إلا من إصدارات حلالي الرسمية
    root.innerHTML = ''
      + '<div style="font-size:2.6rem;line-height:1;margin-bottom:10px">🔄</div>'
      + '<h2 style="margin:0 0 8px">' + TX('title') + '</h2>'
      + '<div style="opacity:.9;margin-bottom:4px">' + TX('newVer') + ' (' + esc(meta.version) + ')</div>'
      + '<div style="opacity:.75;font-size:.85rem;margin-bottom:18px">' + TX('curVer') + ': ' + esc(currentVersion()) + '</div>'
      + '<button id="fg_go" style="width:100%;max-width:320px;padding:16px;border:none;border-radius:12px;background:#2e8b57;color:#fff;font-size:1.1rem;font-weight:700;cursor:pointer">' + TX('now') + '</button>'
      + '<div id="fg_progress" style="width:100%;max-width:320px;margin-top:10px;display:none">'
      + '  <div style="height:8px;border-radius:4px;background:rgba(255,255,255,.2);overflow:hidden"><div id="fg_bar" style="height:100%;width:0%;background:#7bd389"></div></div>'
      + '</div>'
      + '<div id="fg_status" style="margin-top:12px;font-size:.85rem;min-height:1.2em;opacity:.9"></div>'
      + '<div style="margin-top:22px;padding-top:16px;border-top:1px solid rgba(255,255,255,.2);width:100%;max-width:320px">'
      + '  <button id="fg_copy" style="width:100%;padding:10px;border:1px solid rgba(255,255,255,.4);border-radius:10px;background:transparent;color:#fff;cursor:pointer">' + TX('copy') + '</button>'
      + '  <div id="fg_copy_status" style="margin-top:6px;font-size:.78rem;opacity:.85;word-break:break-all"></div>'
      + '</div>'
      + '<button id="fg_later" style="width:100%;max-width:320px;margin-top:14px;padding:10px;border:none;border-radius:10px;background:rgba(255,255,255,.12);color:#fff;cursor:pointer">' + TX('later') + '</button>'
      + '<div style="margin-top:10px;font-size:.8rem;opacity:.8;max-width:320px">' + TX('optional') + '</div>'
      + '<div style="margin-top:16px;font-size:.75rem;opacity:.65;max-width:320px">إن ظهر تحذير «Play Protect»، اضغط «مزيد من التفاصيل» ثم «التثبيت على أي حال» — التطبيق آمن وموقَّع بمفتاح ثابت.</div>';

    var goBtn = document.getElementById('fg_go');
    var progBox = document.getElementById('fg_progress');
    var bar = document.getElementById('fg_bar');
    var status = document.getElementById('fg_status');
    var copyBtn = document.getElementById('fg_copy');
    var copyStatus = document.getElementById('fg_copy_status');
    copyStatus.textContent = apkUrl;

    copyBtn.addEventListener('click', function () { copyLinkFallback(apkUrl, copyStatus); });
    document.getElementById('fg_later').addEventListener('click', closeGate);

    goBtn.addEventListener('click', async function () {
      goBtn.disabled = true; goBtn.style.opacity = '.6';
      progBox.style.display = '';
      status.textContent = TX('downloading');
      try {
        var path = await downloadApk(apkUrl, meta.version, function (got, total) {
          if (total) { var pct = Math.min(100, Math.round((got / total) * 100)); bar.style.width = pct + '%'; status.textContent = TX('downloading') + ' ' + pct + '%'; }
          else { status.textContent = TX('downloading'); }
        });
        bar.style.width = '100%';
        status.textContent = TX('done');
        await installApk(path, status);
        status.textContent = TX('finish');
      } catch (e) {
        var msg = String((e && e.message) || e || '');
        if (msg === 'permission-needed') {
          // الرسالة عُرضت بالفعل داخل installApk؛ لا نستبدلها
        } else {
          status.textContent = TX('fail');
          try { var a = document.createElement('a'); a.href = apkUrl; a.target = '_blank'; document.body.appendChild(a); a.click(); a.remove(); } catch (e2) {}
        }
        goBtn.disabled = false; goBtn.style.opacity = '';
      }
    });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function closeGate() {
    var root = document.getElementById('mrahiForceGate'); if (root) root.remove();
    gateOpen = false;
  }
  function showGate(meta, lang) {
    gateOpen = true;
    renderGate(meta, lang);
  }

  // زر «تحقق من وجود تحديث» اليدوي (موجود في القوائم) — نفس بوّابة الفحص التلقائي عند وجود تحديث
  async function manualCheck(lang) {
    lang = uiLang(lang); var TX = function (k) { return updateText(lang, k); };
    if (!window.MRAH_APK) { say(TX('mobileOnly')); return; }
    if (navigator.onLine === false) { say(TX('offline')); return; }
    say(TX('checking'));
    await syncNativeVersion();
    try {
      var meta = await fetchLatest();
      if (!meta) { say(TX('err')); return; }
      if (!isNewer(meta)) { window.mrahiUpdateInfo = null; say(TX('latest') + ' (' + currentVersion() + ')'); return; }
      window.mrahiUpdateInfo = { version: meta.version };
      try { window.dispatchEvent(new Event('mrahi-update-available')); } catch (e) {}
      showGate(meta, lang);
    } catch (e) { say(TX('err')); }
  }
  window.mrahiCheckUpdate = manualCheck;

  // فحص صامت: عند الإقلاع وعند عودة التطبيق للواجهة — يُنبّه فقط ولا يحجب التطبيق أبداً
  // نسخة الإنترنت مخفية افتراضياً: لا فحص خلفي لمالك الجهاز فقط.
  // الراعي المسجل يفحص عند الفتح دائماً (قرار مالك 2026-12-29):
  // فحص رقم نسخة فقط بلا أي بيانات، والتنبيه اختياري لا يحجب التطبيق.
  function internetEnabled() {
    try { var s = JSON.parse(localStorage.getItem('mrahi_sync_settings') || '{}'); return s.enabled === true; }
    catch (e) { return false; }
  }
  async function forceCheck() {
    // نسخة الإنترنت مخفية (الافتراضي): لا فحص خلفي لمالك الجهاز فقط،
    // واليدوي بقراره. الراعي المسجل وحده يفحص دائماً ليعرف النسخة الجديدة.
    var shepherd = false;
    try {
      var sess = JSON.parse(localStorage.getItem('mrahi_live_session') || 'null');
      var mem = JSON.parse(localStorage.getItem('mrahi_live_member') || 'null');
      shepherd = !!((sess && sess.member && sess.member.role === 'shepherd') || (mem && mem.role === 'shepherd'));
    } catch (e) {}
    try { if (!shepherd && localStorage.getItem('mrahi_internet_version_visible') !== '1') return; } catch (e) { return; }
    if (!shepherd && !window.MRAH_TRIAL && !internetEnabled()) return;
    if (!window.MRAH_APK || navigator.onLine === false) return;
    await syncNativeVersion();
    try {
      var meta = await fetchLatest();
      if (isNewer(meta)) {
        window.mrahiUpdateInfo = { version: meta.version };
        try { window.dispatchEvent(new Event('mrahi-update-available')); } catch (e) {}
      }
    } catch (e) { /* تجاهل */ }
  }

  function idle(cb) { if (window.requestIdleCallback) window.requestIdleCallback(cb, { timeout: 5000 }); else setTimeout(cb, 600); }
  function scheduleBoot() { setTimeout(function () { idle(forceCheck); }, 3000); }

  if (document.readyState === 'complete') scheduleBoot();
  else window.addEventListener('load', scheduleBoot);

  // إعادة الفحص عند عودة التطبيق من الخلفية للواجهة
  try {
    var P0 = plugins();
    if (P0.App && P0.App.addListener) P0.App.addListener('appStateChange', function (s) { if (s && s.isActive === true) forceCheck(); });
  } catch (e) {}
})();
