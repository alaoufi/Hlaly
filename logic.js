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

  function birthTime(a) {
    if (!a || !a.birth) return null;
    var t = Date.parse(asciiDigits(a.birth).slice(0, 10) + 'T00:00:00');
    return isNaN(t) ? null : t;
  }
  function idOf(a) { var n = Number(a && a.id); return isNaN(n) ? 0 : n; }

  // ترتيب ثابت: كاسر التعادل دائماً برقم السجل تصاعدياً (لا يعتمد على ترتيب الإدخال)
  function compareAnimals(x, y, mode, dir) {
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
    return mul * (idOf(x) - idOf(y));   // تاريخ الإدخال: رقم أكبر = دخول أحدث
  }
  function sortAnimals(arr, mode, dir) {
    return (arr || []).slice().sort(function (x, y) { return compareAnimals(x, y, mode, dir); });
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

  /* طلب لمرة واحدة من بطاقات الرئيسية: يصفّر كل فلتر محفوظ متعارض حتى يطابق
     عدد القائمة رقم البطاقة. req: {kind:'newborn', sex:'male'|'female'|'all'} | {kind:'counted'} */
  function applyPendingAnimalRequest(state, req) {
    var s = {
      type: '', sourceSel: [], sexSel: [], noPenOnly: false, productionOnly: false, penId: '',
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

  return {
    asciiDigits: asciiDigits,
    codeNumOf: codeNumOf,
    compareAnimals: compareAnimals,
    sortAnimals: sortAnimals,
    isForSale: isForSale,
    animalMatchesFilters: animalMatchesFilters,
    filterAnimals: filterAnimals,
    applyPendingAnimalRequest: applyPendingAnimalRequest,
    groupAnimals: groupAnimals,
    recentBirths: recentBirths,
    normalizeFatherName: normalizeFatherName,
    normalizeSearch: normalizeSearch,
    searchMenuItems: searchMenuItems,
    compareVersions: compareVersions,
    isNewerVersion: isNewerVersion,
  };
});
