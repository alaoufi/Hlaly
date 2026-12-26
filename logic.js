/* حلالي — منطق نقيّ (فلترة/ترتيب/بحث قوائم/مقارنة إصدارات) بلا DOM ولا تخزين،
   ليُختبر آلياً بـ node --test ويُستخدم من app.js/updater.js في المتصفح معاً. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MrahiLogic = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  // أرقام عربية (٠-٩) وفارسية (۰-۹) ← لاتينية
  function asciiDigits(s) {
    return String(s == null ? '' : s).replace(/[٠-٩۰-۹]/g, function (d) { return String(d.charCodeAt(0) & 0xf); });
  }

  // أول رقم في كود/رقم البهيمة (يقبل الأرقام العربية) — null إن لم يوجد رقم
  function codeNumOf(a) {
    var m = asciiDigits(a && a.code).match(/(\d+)/);
    return m ? parseInt(m[1], 10) : null;
  }

  function dateTimeOf(v) {
    if (!v) return null;
    var t = Date.parse(asciiDigits(v).slice(0, 10) + 'T00:00:00');
    return isNaN(t) ? null : t;
  }
  function birthTime(a) { return dateTimeOf(a && a.birth); }
  function offspringCountOf(a, offspringOf) {
    if (typeof offspringOf === 'function') return Number(offspringOf(a)) || 0;
    if (offspringOf && typeof offspringOf === 'object') return Number(offspringOf[a && a.id]) || 0;
    return Number(a && a.offspring_count) || 0;
  }
  function idOf(a) { var n = Number(a && a.id); return isNaN(n) ? 0 : n; }

  // ترتيب ثابت: كاسر التعادل دائماً برقم السجل تصاعدياً (لا يعتمد على ترتيب الإدخال)
  function compareAnimals(x, y, mode, dir, offspringOf) {
    var mul = dir === 'asc' ? 1 : -1;
    if (mode === 'code') {
      var nx = codeNumOf(x), ny = codeNumOf(y);
      if (nx == null && ny == null) return idOf(x) - idOf(y);
      if (nx == null) return 1;    // بلا رقم: آخر القائمة في الاتجاهين
      if (ny == null) return -1;
      if (nx !== ny) return mul * (nx - ny);
      var cx = asciiDigits(x.code), cy = asciiDigits(y.code);
      if (cx !== cy) return mul * (cx < cy ? -1 : 1);   // A12 قبل B12
      return idOf(x) - idOf(y);
    }
    if (mode === 'age') {
      var tx = birthTime(x), ty = birthTime(y);
      if (tx == null && ty == null) return idOf(x) - idOf(y);
      if (tx == null) return 1;    // بلا تاريخ ميلاد: آخر القائمة في الاتجاهين
      if (ty == null) return -1;
      if (tx !== ty) return mul * (ty - tx);   // الأكبر عمراً = الأقدم ميلاداً (بتاريخ فعلي لا أشهر كاملة)
      return idOf(x) - idOf(y);
    }
    if (mode === 'code_date' || mode === 'joined_date') {
      var dx = dateTimeOf(x && x[mode]), dy = dateTimeOf(y && y[mode]);
      if (dx == null && dy == null) return idOf(x) - idOf(y);
      if (dx == null) return 1;    // بلا تاريخ: آخر القائمة في الاتجاهين
      if (dy == null) return -1;
      if (dx !== dy) return mul * (dx - dy);   // تصاعدي = الأقدم أولاً، تنازلي = الأحدث أولاً
      return idOf(x) - idOf(y);
    }
    if (mode === 'offspring') {
      var ox = offspringCountOf(x, offspringOf), oy = offspringCountOf(y, offspringOf);
      if (ox !== oy) return mul * (ox - oy);   // تصاعدي = الأقل إنجاباً، تنازلي = الأكثر
      return idOf(x) - idOf(y);
    }
    return mul * (idOf(x) - idOf(y));   // تاريخ الإدخال: رقم أكبر = دخول أحدث
  }
  function sortAnimals(arr, mode, dir, offspringOf) {
    return (arr || []).slice().sort(function (x, y) { return compareAnimals(x, y, mode, dir, offspringOf); });
  }

  function isForSale(a) { return !!a && (a.designation === 'sale' || a.purpose === 'sale'); }

  /* فلترة قائمة الحلال. opts:
     type, sourceSel[], sexSel[] (فارغة = الكل), noPenOnly, productionOnly,
     onlyRealNewborn, onlyCounted, showUncounted.
     inHerdCount: دالة الاحتساب من التطبيق (تُحقن لتبقى القاعدة في مكان واحد). */
  function animalMatchesFilters(a, opts, inHerdCount) {
    opts = opts || {};
    if (!a || a.status !== 'present') return false;
    if (opts.type && a.type !== opts.type) return false;
    var src = opts.sourceSel || [];
    if (src.length) {
      var forSale = isForSale(a);
      // إلغاء تحديد «للبيع» يُخفي المعدّة للبيع فعلاً حتى لو مصدرها محدّد
      if (forSale && src.indexOf('sale') < 0) return false;
      var bySource = src.indexOf(a.source || 'purchased') >= 0;
      var bySale = forSale && src.indexOf('sale') >= 0;
      if (!bySource && !bySale) return false;
    }
    var sex = opts.sexSel || [];
    if (sex.length && sex.indexOf(a.sex) < 0) return false;
    // ملاحظة: لا إخفاء للذكور هنا — «الكل» (مصفوفة فارغة) يعني الكل فعلاً،
    // وخيارا احتساب الذكور/الفحول يؤثران في العدّ (inHerdCount) لا في الظهور.
    var counted = inHerdCount ? !!inHerdCount(a) : true;
    if (opts.onlyRealNewborn && !(opts.isNewborn ? opts.isNewborn(a) : (a.source === 'born' && !counted))) return false;
    if (opts.onlyCounted && !counted) return false;
    // طلب المواليد من الرئيسية يتجاوز إخفاء غير المحتسَبة، وإلا طلعت القائمة فارغة
    if (!opts.onlyRealNewborn && opts.showUncounted === false && !counted) return false;
    if (opts.noPenOnly && a.pen_id != null) return false;
    if (opts.unnumberedOnly && String(a.code || '').trim()) return false;
    if (opts.codeSearch && asciiDigits(String(a.code || '')).toLowerCase().indexOf(asciiDigits(String(opts.codeSearch)).toLowerCase()) < 0) return false;
    if (opts.penId !== undefined && opts.penId !== null && opts.penId !== '') {
      if (opts.penId === 'none') { if (a.pen_id != null) return false; }
      else if (Number(a.pen_id) !== Number(opts.penId)) return false;
    }
    if (opts.productionOnly && !(a.source === 'born' && (opts.isNewborn ? !opts.isNewborn(a) : counted))) return false;
    return true;
  }
  function filterAnimals(arr, opts, inHerdCount) {
    return (arr || []).filter(function (a) { return animalMatchesFilters(a, opts, inHerdCount); });
  }
  // عدّ كل شريحة من تعريف الفلترة نفسه: نستبدل بُعد الشريحة فقط ونبقي بقية الفلاتر،
  // فيطابق عددها القائمة التي تظهر عند اختيارها مع بقية الشروط الحالية.
  function filterCount(arr, opts, patch, inHerdCount) {
    var next = {};
    Object.keys(opts || {}).forEach(function (k) { next[k] = opts[k]; });
    Object.keys(patch || {}).forEach(function (k) { next[k] = patch[k]; });
    return filterAnimals(arr, next, inHerdCount).length;
  }

  /* طلب لمرة واحدة من بطاقات الرئيسية: يصفّر كل فلتر محفوظ متعارض حتى يطابق
     عدد القائمة رقم البطاقة. req: {kind:'newborn', sex:'male'|'female'|'all'} | {kind:'counted'} */
  function applyPendingAnimalRequest(state, req) {
    var s = {
      type: '', sourceSel: [], sexSel: [], noPenOnly: false, productionOnly: false, penId: '', unnumberedOnly: false, codeSearch: '',
    };
    if (req && req.kind === 'sale') {
      s.sourceSel = ['sale'];
      return { state: s, onlyRealNewborn: false, onlyCounted: false };
    }
    if (req && req.kind === 'newborn') {
      // 'sale' مع 'born' حتى لا تُستبعد مولودة معدّة للبيع من عدد بطاقة المواليد
      s.sourceSel = ['born', 'sale'];
      s.sexSel = (req.sex === 'male' || req.sex === 'female') ? [req.sex] : [];
      return { state: s, onlyRealNewborn: true, onlyCounted: false };
    }
    return { state: s, onlyRealNewborn: false, onlyCounted: true };
  }


  // تجميع لا يتداخل: نوع ثم حظيرة، مع الحفاظ على ترتيب القائمة داخل كل مجموعة
  function groupAnimals(arr, typeOrder, penNameOf) {
    var order = typeOrder || [];
    var groups = [], byKey = {};
    (arr || []).forEach(function (a) {
      var penKey = a.pen_id == null ? 'none' : String(a.pen_id);
      var key = String(a.type || '') + '|' + penKey;
      if (!byKey[key]) {
        byKey[key] = { type: a.type || '', penId: a.pen_id == null ? null : a.pen_id,
          penName: penNameOf ? (penNameOf(a) || '') : '', items: [] };
        groups.push(byKey[key]);
      }
      byKey[key].items.push(a);
    });
    groups.sort(function (x, y) {
      var ix = order.indexOf(x.type), iy = order.indexOf(y.type);
      if (ix < 0) ix = 999; if (iy < 0) iy = 999;
      if (ix !== iy) return ix - iy;
      return String(x.penName).localeCompare(String(y.penName), 'ar');
    });
    return groups;
  }
  // الولادات الجديدة: الأحدث ميلاداً أولاً، بعدّ جنس يطابق القائمة الكاملة
  function recentBirths(arr, isNewbornFn, limit) {
    var all = (arr || []).filter(function (a) { return isNewbornFn ? isNewbornFn(a) : a.source === 'born'; })
      .slice().sort(function (x, y) {
        var bx = x.birth || '', by = y.birth || '';
        if (bx !== by) return by.localeCompare(bx);
        return idOf(y) - idOf(x);
      });
    return { total: all.length,
      male: all.filter(function (a) { return a.sex === 'male'; }).length,
      female: all.filter(function (a) { return a.sex === 'female'; }).length,
      items: limit ? all.slice(0, limit) : all, all: all };
  }
  // الفحل اختياري في ولادة بلا تلقيح مسبق: فارغ مقبول، والنص يُنظّف فقط
  function normalizeFatherName(v) { return String(v == null ? '' : v).trim(); }

  /* ===== النسخ الاحتياطية الخارجية =====
     كل الأنواع ملفات خارج تخزين التطبيق الخاص حتى تبقى بعد حذف التطبيق. */
  var MIRROR_BACKUP_FILE = 'حلالي-موازية.json';
  function backupKindOf(name) {
    var n = String(name || '');
    if (n === MIRROR_BACKUP_FILE) return 'mirror';
    if (n.indexOf('حلالي-تلقائية-') === 0) return 'periodic';
    if (n.indexOf('حلالي-قبل-الاستعادة-') === 0) return 'pre-restore';
    if (n.indexOf('حلالي-مشاركة-') === 0 || n.indexOf('mrahi_backup_') === 0) return 'share';
    if (n.indexOf('حلالي-تبادل-') === 0) return 'exchange';
    if (/\.csv$/i.test(n)) return 'export';
    if (n.indexOf('حلالي-نسخة-') === 0 || n.indexOf('حلالي-نسخة-داخلية-') === 0) return 'manual';
    return 'other';
  }
  function backupKindLabel(kind) {
    return ({ mirror: 'موازية', periodic: 'دورية تلقائية', manual: 'يدوية',
      'pre-restore': 'قبل الاستعادة', share: 'مشاركة/سحابية', exchange: 'تبادل معلومات',
      export: 'تصدير', other: 'نسخة' })[kind] || 'نسخة';
  }
  // منع التكرار: اسم واحد = ملف واحد، الأحدث/الأكبر يبقى عند ورود قائمتين
  function dedupeBackupFiles(files) {
    var byName = {};
    (files || []).forEach(function (f) {
      if (!f || !f.name) return;
      var old = byName[f.name];
      if (!old || (f.mtime || 0) > (old.mtime || 0) ||
          ((f.mtime || 0) === (old.mtime || 0) && (f.size || 0) > (old.size || 0))) byName[f.name] = f;
    });
    return Object.keys(byName).map(function (k) { return byName[k]; })
      .sort(function (a, b) { return (b.mtime || 0) - (a.mtime || 0); });
  }
  var RESTORE_COUNT_KEYS = ['animals','births','matings','pregnancies','vaccinations','treatments','expenses','medstock'];
  function restoreCounts(p) {
    var out = {}, total = 0;
    RESTORE_COUNT_KEYS.forEach(function (k) {
      out[k] = p && Array.isArray(p[k]) ? p[k].length : 0;
      total += out[k];
    });
    out.total = total;
    return out;
  }


  /* فحص نسخة قبل الاستعادة وترقيتها: الحقول القديمة تُرقّى لأسمائها الحالية،
     والناقصة تُضاف فارغة بقيم افتراضية آمنة، فلا تفشل الاستعادة بسبب نقص حقل.
     المجموعات الغائبة كليًا من نسخة قديمة تبقى غائبة (لا تمسح جداولها الحالية). */
  var RESTORE_DEFAULTS = {
    animals: { code:'', name:'', type:'', sex:'', status:'present', source:'purchased',
      birth:null, pen:'', pen_id:null, mother_id:null, father_id:null, mother_name:'',
      father_name:'', color:'', notes:'', designation:'', purpose:'', idkind:'',
      tag_color:'', tag_shape:'', tag_place:'', buy_date:null, buy_price:null, code_date:null, joined_date:null, counted:null,
      created_at:null, updated_at:null, sale_date:null,
      sale_price:null, dead_date:null, gift_date:null, gift_to:'', missing_date:null,
      slaughter_date:null },
    matings: { animal_id:null, date:null, sire_code:'', sire_name:'', notes:'', created_at:null, updated_at:null },
    pregnancies: { animal_id:null, mating_id:null, mating_date:null, gest:null,
      expected:null, status:'monitoring', confirmed:false, sonar_date:null, notes:'', created_at:null, updated_at:null },
    births: { mother_id:null, offspring_id:null, date:null, sex:'', father_name:'',
      sire_name:'', sire_code:'', notes:'', created_at:null, updated_at:null },
    vaccineTypes: { name:'', sort:0, notes:'', created_at:null, updated_at:null },
    vaccinations: { animal_id:null, type_id:null, date:null, next_due:null, notes:'', created_at:null, updated_at:null },
    treatments: { animal_id:null, date:null, name:'', withdrawal_end:null, notes:'', created_at:null, updated_at:null },
    treatmentTypes: { name:'', sort:0, notes:'', created_at:null, updated_at:null },
    expenses: { animal_id:null, date:null, amount:0, title:'', notes:'', created_at:null, updated_at:null },
    medstock: { name:'', qty:0, unit:'', expiry:null, notes:'', created_at:null, updated_at:null },
  };
  var RESTORE_ALIASES = { gender:'sex', species:'type', birth_date:'birth', dob:'birth',
    tag:'code', number:'code', pen_name:'pen', sire:'father_name', dam:'mother_name',
    father:'father_name', mother:'mother_name', price:'buy_price', alive:'status',
    numbering_date:'code_date', tag_date:'code_date', join_date:'joined_date', herd_join_date:'joined_date',
    code_place:'tag_place', tag_location:'tag_place', code_color:'tag_color', code_shape:'tag_shape' };
  function normalizeRestoreRecord(rec, defaults, report) {
    var out = {};
    Object.keys(rec || {}).forEach(function (k) {
      var nk = RESTORE_ALIASES[k] || k;
      if (nk !== k) report.upgraded++;
      if (out[nk] === undefined) out[nk] = rec[k];
    });
    Object.keys(defaults).forEach(function (k) {
      if (out[k] === undefined) { out[k] = defaults[k]; report.addedFields++; }
    });
    if (out.sex === 'ذكر' || out.sex === 'm' || out.sex === 'M') out.sex = 'male';
    if (out.sex === 'أنثى' || out.sex === 'انثى' || out.sex === 'f' || out.sex === 'F') out.sex = 'female';
    if (out.status === true || out.status === 'موجود') out.status = 'present';
    if (out.status === false) out.status = 'dead';
    return out;
  }
  function normalizeRestorePayload(p) {
    var report = { addedFields: 0, upgraded: 0, skipped: 0 };
    if (!p || !Array.isArray(p.animals)) return { payload: null, report: report };
    var out = {};
    Object.keys(p).forEach(function (k) { out[k] = p[k]; });
    Object.keys(RESTORE_DEFAULTS).forEach(function (key) {
      if (!Array.isArray(p[key])) { if (key !== 'animals') delete out[key]; return; }
      out[key] = p[key].filter(function (r) {
        if (!r || typeof r !== 'object') { report.skipped++; return false; }
        return true;
      }).map(function (r) { return normalizeRestoreRecord(r, RESTORE_DEFAULTS[key], report); });
    });
    if (!out.settings || typeof out.settings !== 'object') out.settings = {};
    report.counts = restoreCounts(out);
    return { payload: out, report: report };
  }

  // تطبيع بحث عربي: همزات/تاء مربوطة/ألف مقصورة/تشكيل/تطويل/أرقام عربية لا تمنع الوصول
  function normalizeSearch(s) {
    return asciiDigits(s).toLowerCase()
      .replace(/[ً-ٰٟ]/g, '')
      .replace(/ـ/g, '')
      .replace(/[إأآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ')
      .trim();
  }
  // بحث في بنود قوائم [{title, items:[[label, hash, keywords?]]}] — كل كلمات البحث يجب أن تظهر
  function searchMenuItems(cats, query) {
    var words = normalizeSearch(query).split(' ').filter(Boolean);
    if (!words.length) return [];
    var out = [];
    (cats || []).forEach(function (c) {
      (c.items || []).forEach(function (it) {
        var hay = normalizeSearch(it[0] + ' ' + c.title + ' ' + (it[2] || ''));
        if (words.every(function (w) { return hay.indexOf(w) >= 0; })) out.push([it[0], it[1], c.title]);
      });
    });
    return out;
  }

  // مقارنة إصدارات دلالية بسيطة: 1.1.0 أحدث من 1.0.999، و2.0 أحدث من 1.9.9
  function versionParts(v) {
    return asciiDigits(v).split('.').map(function (p) {
      var n = parseInt(p.replace(/[^\d].*$/, ''), 10);
      return isNaN(n) ? 0 : n;
    });
  }
  function compareVersions(a, b) {
    var pa = versionParts(a), pb = versionParts(b);
    var len = Math.max(pa.length, pb.length);
    for (var i = 0; i < len; i++) {
      var d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }
  function isNewerVersion(latest, current) {
    return !!latest && compareVersions(latest, current || '0') > 0;
  }


  // تفصيل طباعة الفلتر والعرض بقرار المالك: عدد الإنجاب وقائمة إنتاجه نفسها مرقّمًا
  // وغير مرقّم بالجنس والعمر والحالة إن خرج من الحظيرة — لا «التابع صفر» مضلل إن كان
  // الإنتاج مرقّمًا أو مباعًا/نافقًا، فالقسم الفارغ لا يظهر أصلًا (2026-12-27: رقم 22
  // إنجابها 1 والتابع صفر، فأين الإنجاب؟). وغير المرقّمة برقم أمها وعمرها إن وجد.
  function filterPrintDetail(a, animals, mother, age, sexOf, statusOf) {
    var offspring = (animals || []).filter(function(x){ return a && (x.mother_id === a.id || x.father_id === a.id); })
      .slice().sort(function(x, y){ return String(x.birth || '').localeCompare(String(y.birth || '')) || ((x.id || 0) - (y.id || 0)); });
    var describe = function(x){
      var code = String(x.code || '').trim();
      return [code ? 'رقم ' + code : 'غير مرقّمة',
        sexOf ? sexOf(x) : '',
        x._age ? 'العمر ' + x._age : '',
        (statusOf && x.status && x.status !== 'present') ? statusOf(x) : ''].filter(Boolean).join(' • ');
    };
    var numbered = offspring.filter(function(x){ return String(x.code || '').trim(); });
    var unnumbered = offspring.filter(function(x){ return !String(x.code || '').trim(); });
    var fields = [];
    if (String((a && a.code) || '').trim()) fields.push(['رقمها', a.code]);
    else {
      fields.push(['رقم الأم', mother ? (mother.code || mother.name || '') : ((a && a.mother_name) || '')]);
      fields.push(['العمر', age || '']);
    }
    fields.push(['عدد الإنجاب', offspring.length]);
    if (numbered.length) fields.push(['الإنتاج المرقّم (' + numbered.length + ')', numbered.map(describe).join('؛ ')]);
    if (unnumbered.length) fields.push(['الإنتاج غير المرقّم — التابع (' + unnumbered.length + ')', unnumbered.map(describe).join('؛ ')]);
    return fields;
  }

  // طباعة نتائج فلتر: نص عربي مرتب بأعداد تجمع للمجموع، وحقول فارغة تُحذف
  function filterPrintText(title, filterDesc, rows, dateText) {
    rows = rows || [];
    var lines = ['حلالي — ' + (title || 'نتائج الفلتر')];
    if (filterDesc) lines.push('الفلتر: ' + filterDesc);
    lines.push('العدد: ' + rows.length);
    if (dateText) lines.push('التاريخ: ' + dateText);
    var counts = {};
    rows.forEach(function(r){ (r.groups||[]).forEach(function(g){ if(g) counts[g]=(counts[g]||0)+1; }); });
    var groupLines = Object.keys(counts).sort(function(a,b){return a.localeCompare(b,'ar');}).map(function(g){return g + ': ' + counts[g];});
    if (groupLines.length) lines.push('التوزيع: ' + groupLines.join(' • '));
    lines.push('');
    rows.forEach(function(r,i){
      lines.push((i+1) + '. ' + (r.title || '—'));
      (r.fields||[]).forEach(function(f){ if(f && f[1] !== '' && f[1] != null) lines.push('   ' + f[0] + ': ' + f[1]); });
    });
    return lines.join('\n') + '\n';
  }

  // مطابقة نصّ (رقم/اسم) ببهيمة واحدة فقط من جنس/نوع محدّدين — إن تعدّدت المطابقة أو انعدمت ترجع null
  // حتى لا يتحوّل اسم الأم/الفحل النصّي إلى رابط لبهيمة غير مقصودة عند تشابه الأسماء/الأرقام.
  // مرشّحو الأم/الأب: نفس نوع الحلال فقط حتماً (لا أم ماعز لإبل ولا فحل غنم لماعز).
  // type فارغ = لم يُختَر نوع بعد فلا مرشّحين، حتى لا تظهر أرقام أنواع أخرى أصلاً.
  function parentCandidates(animals, type, sex, excludeId) {
    if (!type) return [];
    return (animals || []).filter(function (a) {
      return a && a.type === type && (!sex || a.sex === sex) && Number(a.id) !== Number(excludeId || 0);
    });
  }
  // فحل خارجي: لا يظهر إلا إن سُجّل نوعه وطابق نوع البهيمة؛ مجهول النوع لا يُعرض
  // لأي نوع حتى يُعدَّل ويُحدَّد نوعه، التزاماً بقرار المالك «ما يظهر إلا من نفس النوع».
  function sireMatchesType(sire, type) {
    return !!sire && !!type && sire.type === type;
  }

  function uniqueAnimalByText(animals, text, sex, type) {
    var t = asciiDigits(text).trim();
    if (!t) return null;
    var hits = (animals || []).filter(function (a) {
      return a && (!sex || a.sex === sex) && (!type || a.type === type) &&
        (asciiDigits(a.code).trim() === t || String(a.name || '').trim() === String(text || '').trim());
    });
    return hits.length === 1 ? hits[0] : null;
  }

  // تطبيع الرقم للمقارنة: أرقام عربية/لاتينية واحدة، وبلا أصفار بادئة (٠١٠٠ = 100)
  function normalizeAnimalCode(code) {
    var c = asciiDigits(code).trim().toLowerCase();
    if (/^\d+$/.test(c)) c = c.replace(/^0+(?=\d)/, '');
    return c;
  }
  // مفتاح التعارض: الرقم + شكل الرقم + لون الرقم — نفس الرقم بشكل أو لون مختلف مسموح،
  // وبنفس الثلاثة تعارض. مكان الرقم (طوق رقبة/أذن) وصفٌ يُعرض ولا يدخل المفتاح بقرار المالك.
  function codeColorKey(a) {
    var c = normalizeAnimalCode(a && a.code);
    if (!c) return '';
    return c + '|' + String((a && a.tag_shape) || '').trim() + '|' + String((a && a.tag_color) || '').trim();
  }
  // الموجودات في الحظيرة المتعارضة مع مرشّح (إضافة/تعديل) — تستثني البهيمة نفسها عند التعديل
  function findCodeColorConflicts(animals, candidate, excludeId) {
    var key = codeColorKey(candidate);
    if (!key) return [];
    return (animals || []).filter(function (a) {
      return a && a.status === 'present' && a.id !== excludeId && codeColorKey(a) === key;
    });
  }
  // مجموعات التعارض الحالية في الحظيرة: [{key, code, shape, color, items}] مرتّبة بالرقم
  function codeColorConflictGroups(animals) {
    var map = {};
    (animals || []).filter(function (a) { return a && a.status === 'present' && codeColorKey(a); })
      .forEach(function (a) { var k = codeColorKey(a); (map[k] = map[k] || []).push(a); });
    return Object.keys(map).filter(function (k) { return map[k].length > 1; })
      .map(function (k) { return { key: k, code: map[k][0].code, shape: String(map[k][0].tag_shape || '').trim(), color: String(map[k][0].tag_color || '').trim(), items: map[k] }; })
      .sort(function (x, y) { return normalizeAnimalCode(x.code).localeCompare(normalizeAnimalCode(y.code), 'ar', { numeric: true }); });
  }
  function addMonthsIso(iso, months) {
    var d = new Date(asciiDigits(iso).slice(0, 10) + 'T00:00:00');
    if (isNaN(d.getTime()) || !months) return null;
    d.setMonth(d.getMonth() + months);
    return d.toISOString().slice(0, 10);
  }
  // تواريخ تمييز البهائم المتعارضة من بيانات موجودة فعلاً، بلا اختراع:
  // تاريخ الترقيم الصريح (code_date، يُختم عند الترقيم/تغيير الرقم) وإلا تاريخ إدخالها،
  // وتاريخ انضمامها للحظيرة الصريح (joined_date) وإلا تاريخ الشراء للمشتراة،
  // وللمولودة تاريخ بلوغ عمر الاحتساب/البلوغ (birth + عمر النوع)، وإلا تاريخ إدخالها.
  // kind يوضح مصدر كل تاريخ للواجهة حتى لا يُعرض المشتق كأنه مسجل.
  function conflictDates(a, matureMonths) {
    a = a || {};
    var entry = a.created_at ? asciiDigits(a.created_at).slice(0, 10) : null;
    var codeDate = a.code_date ? asciiDigits(a.code_date).slice(0, 10) : entry;
    var joined = null, joinedKind = '';
    if (a.joined_date) { joined = asciiDigits(a.joined_date).slice(0, 10); joinedKind = 'recorded'; }
    else if ((a.source || 'purchased') === 'purchased' && a.buy_date) { joined = asciiDigits(a.buy_date).slice(0, 10); joinedKind = 'buy'; }
    else if (a.source === 'born' && a.birth && matureMonths) { joined = addMonthsIso(a.birth, matureMonths); joinedKind = 'maturity'; }
    else if (entry) { joined = entry; joinedKind = 'entry'; }
    return { codeDate: codeDate, codeDateIsEntry: !a.code_date && !!entry, joinedDate: joined, joinedKind: joinedKind };
  }
  // معاينة توحيد الترقيم جماعياً بقرار المالك 2026-12-27: أي بهيمة عليها رقم
  // في كل السجلات (حاضرة أو أرشيف) تُجعَل أصفر وسم أذن عريض على الأذن،
  // ولا يشمل الوسم الصورة/الشريحة/الاسم فهي معرّفات مختلفة. أعداد من تعريف
  // واحد تطابق القائمة، والتعارضات الناتجة تُحسب في الحظيرة الحالية قبل التنفيذ.
  function isNumberedAnimal(a) {
    var kind = String((a && a.idkind) || '').trim();
    return !!(a && normalizeAnimalCode(a.code) && (kind === '' || kind === 'number'));
  }
  function bulkTagPreview(animals, target) {
    var t = target || {};
    var numbered = (animals || []).filter(isNumberedAnimal);
    var isTarget = function (a) {
      return String(a.tag_color || '').trim() === String(t.tag_color || '').trim() &&
        String(a.tag_shape || '').trim() === String(t.tag_shape || '').trim() &&
        String(a.tag_place || '').trim() === String(t.tag_place || '').trim();
    };
    var toChange = numbered.filter(function (a) { return !isTarget(a); });
    var transformed = (animals || []).map(function (a) {
      return isNumberedAnimal(a)
        ? Object.assign({}, a, { tag_color: t.tag_color || '', tag_shape: t.tag_shape || '', tag_place: t.tag_place || '' }) : a;
    });
    var groups = codeColorConflictGroups(transformed);
    return {
      numbered: numbered.length,
      numberedPresent: numbered.filter(function (a) { return a.status === 'present'; }).length,
      numberedOther: numbered.filter(function (a) { return a.status !== 'present'; }).length,
      already: numbered.length - toChange.length,
      toChange: toChange,
      conflictGroups: groups,
      conflictAnimals: groups.reduce(function (n, g) { return n + g.items.length; }, 0),
    };
  }
  // تعارضات دفعة مرشّحة: ضد الموجود في الحظيرة وداخل الدفعة نفسها
  function batchCodeColorConflicts(animals, candidates, excludeId) {
    var out = [], seen = {};
    (candidates || []).forEach(function (c) {
      var key = codeColorKey(c);
      if (!key) return;
      var existing = findCodeColorConflicts(animals, c, excludeId);
      if (existing.length) out.push({ candidate: c, existing: existing, withinBatch: false });
      else if (seen[key]) out.push({ candidate: c, existing: [seen[key]], withinBatch: true });
      else seen[key] = c;
    });
    return out;
  }

  // فصل المعرّف بقرار المالك: رقم له مكان ولون وشكل، وسم له شكل صورة ومكان (بلا لون)،
  // اسم وحده، شريحة برقمها فقط، و«لون/علامة» قديم يبقى كما كان حتى لا تنكسر بياناته.
  function idKindFields(kind) {
    switch (kind || 'number') {
      case 'number': return { code: true, color: true, shape: true, place: true, date: true };
      case 'tag': return { code: true, color: false, shape: true, place: true, date: true };
      case 'color': return { code: false, color: true, shape: true, place: true, date: true };
      case 'name': case 'chip': return { code: true, color: false, shape: false, place: false, date: false };
      default: return { code: false, color: false, shape: false, place: false, date: false };
    }
  }

  return {
    idKindFields: idKindFields,
    normalizeAnimalCode: normalizeAnimalCode,
    codeColorKey: codeColorKey,
    findCodeColorConflicts: findCodeColorConflicts,
    codeColorConflictGroups: codeColorConflictGroups,
    batchCodeColorConflicts: batchCodeColorConflicts,
    bulkTagPreview: bulkTagPreview,
    conflictDates: conflictDates,
    uniqueAnimalByText: uniqueAnimalByText,
    parentCandidates: parentCandidates,
    sireMatchesType: sireMatchesType,
    filterPrintText: filterPrintText,
    filterPrintDetail: filterPrintDetail,
    asciiDigits: asciiDigits,
    codeNumOf: codeNumOf,
    compareAnimals: compareAnimals,
    sortAnimals: sortAnimals,
    isForSale: isForSale,
    animalMatchesFilters: animalMatchesFilters,
    filterAnimals: filterAnimals,
    filterCount: filterCount,
    applyPendingAnimalRequest: applyPendingAnimalRequest,
    groupAnimals: groupAnimals,
    recentBirths: recentBirths,
    normalizeFatherName: normalizeFatherName,
    MIRROR_BACKUP_FILE: MIRROR_BACKUP_FILE,
    backupKindOf: backupKindOf,
    backupKindLabel: backupKindLabel,
    dedupeBackupFiles: dedupeBackupFiles,
    restoreCounts: restoreCounts,
    normalizeRestorePayload: normalizeRestorePayload,
    normalizeSearch: normalizeSearch,
    searchMenuItems: searchMenuItems,
    compareVersions: compareVersions,
    isNewerVersion: isNewerVersion,
  };
});
