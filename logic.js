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
    var t = Date.parse(asciiDigits(v).slice(0, 10).replace(/\//g, '-') + 'T00:00:00');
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

  /* تعريف الاحتساب المركزي الوحيد مع سببه: كل بطاقة وفلتر وقائمة وطباعة تستعمل
     countedInfo/inHerdCount منه، فلا يظهر «محتسَبة» بلا سبب يفسّر اختلاف توأمين.
     ctx: {rule:{mode,age,sex}, matureAge, ageMonths, includeMales, includeSires}
     الحقل اليدوي counted=true/false تجاوز صريح يسبق قاعدة العمر، ويُقال ذلك في الوسم. */
  function countedInfo(a, ctx) {
    ctx = ctx || {};
    var rule = ctx.rule || { mode: 'age', age: 0, sex: 'both' };
    var age = (a && a.birth && typeof ctx.ageMonths === 'function') ? ctx.ageMonths(a.birth) : null;
    var done = function (counted, reason, label) {
      // معنى الاحتساب صريح بقرار المالك: المحتسَبة أصبحت من الحظيرة، كل ما ينطبق
      // على أفراد الحظيرة ينطبق عليها بلا ميزة أو انعزال؛ وغير المحتسَبة المولودة
      // عند المالك تتبع أمها ولا تُحسب فرد حظيرة.
      if (a && a.status === 'present') label += counted
        ? ' — أصبحت من الحظيرة: كل ما ينطبق على أفراد الحظيرة ينطبق عليها، بلا ميزة أو انعزال'
        : (a.source === 'born' ? ' — تتبع أمّها ولا تُحسب فرد حظيرة' : ' — لا تُحسب فرد حظيرة');
      // وسم مختصر للقوائم وبطاقة التعارض والتنبيهات: «بالحظيرة» أو «تابع لأمه»
      // مع سبب قصير عند الحاجة؛ الشرح الكامل في label لبطاقة البهيمة وحدها.
      var shortReason = ({ manual_in: 'يدوي', manual_out: 'يدوي', young: 'صغيرة',
        sire: 'فحل', mature: 'بلغت العمر', age_rule: 'بلغت العمر',
        manual_mode_other: 'ليست مولودة بالمراح', no_birth_other: 'ليست مولودة بالمراح',
        manual_mode_born: 'احتساب يدوي', no_birth_born: 'بلا ميلاد',
        sire_setting: 'إعداد الفحول', male_setting: 'إعداد الذكور',
        sex_exempt: 'قاعدة الجنس', no_age_rule: 'لا قاعدة عمر' })[reason] || '';
      var short = !a || a.status !== 'present' ? 'خارج الحظيرة'
        : counted ? 'بالحظيرة'
        : a.source === 'born' ? (a.sex === 'male' ? 'تابع لأمه' : 'تابعة لأمها')
        : 'خارج عدد الحظيرة';
      if (shortReason && a && a.status === 'present') short += ' (' + shortReason + ')';
      return { counted: counted, reason: reason, label: label, short: short, age: age, matureAge: ctx.matureAge || null };
    };
    if (!a || a.status !== 'present') return done(false, 'not_present', 'غير محتسَبة (ليست في الحظيرة)');
    var manualNote = (a.counted_reason ? ' — السبب: ' + a.counted_reason : '') +
      (a.counted_changed_at ? ' — تاريخ التعديل اليدوي: ' + String(a.counted_changed_at).slice(0, 10).replace(/-/g, '/') : '');
    // counted=true/false لا يُكتب إلا بزر احتساب يدوي، فهو تجاوز صريح ولو كان
    // قديماً بلا سبب مسجل؛ إلغاؤه في 1.0.342 نقل 10 صغار عند المالك من
    // «بالحظيرة» إلى «تابع» (ماعز 37 إلى 27) فبدت الإحصائيات مضروبة.
    // السبب الناقص يُنبَّه عليه في جودة البيانات، ولا يُلغى قرار المالك صامتاً.
    var manualOldNote = String(a.counted_reason || '').trim() ? manualNote : ' — احتساب يدوي قديم بلا سبب مسجل';
    if (a.counted === true) return done(true, 'manual_in', 'محتسَبة (أُضيفت يدوياً للعدّ' + (a.joined_date && String(a.joined_date).slice(0,10) <= (ctx.today || '9999-12-31') ? '، انضمامها ' + String(a.joined_date).slice(0, 10).replace(/-/g, '/') : '') + manualOldNote + ')');
    if (a.counted === false) return done(false, 'manual_out', 'غير محتسَبة (أُخرجت يدوياً من العدّ' + manualOldNote + ')');
    var youngThreshold = (rule.mode === 'age' && rule.age) ? rule.age : ctx.matureAge;
    if (a.source === 'born' && a.birth && youngThreshold && age != null && age < youngThreshold)
      return done(false, 'young', 'تتبع أمّها (غير محتسَبة — عمرها ' + age + ' من ' + youngThreshold + ' شهر)');
    if (a.sex === 'male') {
      var stillYoung = a.source === 'born' && a.birth && ctx.matureAge && age != null && age < ctx.matureAge;
      if (a.purpose === 'sire' && !stillYoung) return ctx.includeSires === false
        ? done(false, 'sire_setting', 'غير محتسَبة (إعداد «احتساب الفحول» مطفأ)')
        : done(true, 'sire', 'محتسَبة (فحل بالغ)');
      if (ctx.includeMales === false) return done(false, 'male_setting', 'غير محتسَبة (إعداد «احتساب الذكور» مطفأ)');
    }
    if (rule.sex && rule.sex !== 'both' && a.sex !== rule.sex)
      return done(true, 'sex_exempt', 'محتسَبة (قاعدة عمر الاحتساب لا تنطبق على جنسها)');
    if (a.birth && ctx.matureAge && age != null && age >= ctx.matureAge)
      return done(true, 'mature', 'محتسَبة (بلغت عمر الاحتساب ' + ctx.matureAge + ' شهر)');
    if (rule.mode === 'manual') return a.source !== 'born'
      ? done(true, 'manual_mode_other', 'محتسَبة (ليست مولودة بالمراح)')
      : done(false, 'manual_mode_born', 'تتبع أمّها (غير محتسَبة — الاحتساب يدوي ولم تُضف بعد)');
    if (!rule.age) return done(true, 'no_age_rule', 'محتسَبة (لا عمر احتساب مضبوط لنوعها)');
    if (!a.birth) return a.source !== 'born'
      ? done(true, 'no_birth_other', 'محتسَبة (ليست مولودة بالمراح)')
      : done(false, 'no_birth_born', 'تتبع أمّها (غير محتسَبة — بلا تاريخ ميلاد)');
    if (age >= rule.age) return done(true, 'age_rule', 'محتسَبة (بلغت عمر الاحتساب ' + rule.age + ' شهر)');
    return a.source === 'born'
      ? done(false, 'young', 'تتبع أمّها (غير محتسَبة — عمرها ' + age + ' من ' + rule.age + ' شهر)')
      : done(false, 'young_other', 'صغيرة غير محتسَبة بعد (عمرها ' + age + ' من ' + rule.age + ' شهر — ليست تابعة لأم بالمراح)');
  }

  /* تصنيف المصدر المركزي: إنتاج الحظيرة/مولودة عند المالك، مشترى، إهداء،
     أو مجهول يحتاج تصنيفاً — المجهول لا يُفترض إنتاجاً ولا مشترى أبداً. */
  function sourceKind(a) {
    var src = a && a.source;
    if (src === 'born') return 'production';
    if (src === 'purchased') return 'purchased';
    if (src === 'gift') return 'gift';
    return 'unknown';
  }
  function sourceKindLabel(kind) {
    return ({ production: 'إنتاج الحظيرة (مولودة عند المالك)', purchased: 'مشترى',
      gift: 'إهداء', unknown: 'مجهول المصدر — يحتاج تصنيفاً' })[kind] || 'مجهول المصدر — يحتاج تصنيفاً';
  }
  /* الخارج من الحظيرة سجل تاريخي متوقف بقرار المالك 2026-12-27: نافقة/مباعة/
     إهداء/مفقودة/مذبوحة انتهت وخرجت، فلا عمر جارٍ ولا سن بلوغ ولا احتساب
     ولا حظيرة حالية ولا حمل/تطعيم/علاج قادم. يبقى الهوية والنسب والميلاد
     والمصدر والإنتاج وتاريخ الخروج وسببه والعمر عند الخروج فقط. */
  var EXIT_STATUSES = ['sold', 'dead', 'given', 'missing', 'slaughtered'];
  function isExited(a) { return !!a && EXIT_STATUSES.indexOf(a.status) >= 0; }
  /* فصل الموجود عن الخارج تعريف مركزي واحد (قرار مالك 2026-12-27): قوائم
     الحظيرة والحلال والإناث والفحول والمواليد والبحث وفلاترها للموجود فقط،
     والمباع/النافق وبقية الخارج في تصنيف الأرشيف من النقاط الثلاث فقط.
     لا حذف بيانات: الخارج سجل تاريخي متوقف، وتصحيح رجوعه من بطاقة
     الأرشيف فقط لا من قائمة الحظيرة ولا من نموذج التعديل. */
  function presentAnimals(arr) {
    return (arr || []).filter(function (a) { return a && a.status === 'present'; });
  }
  function exitedAnimals(arr) {
    return (arr || []).filter(function (a) { return isExited(a); });
  }
  /* تفصيل الأرشيف: نوع ثم حالة خروج ثم الحظيرة السابقة (pen_id المحفوظ
     تاريخياً، لا حظيرة حالية). «بدون حظيرة سابقة» عند غيابها، و«حظيرة
     سابقة محذوفة» إن حُذفت الحظيرة من القائمة وبقي معرّفها. */
  function archiveBreakdown(arr, types, pens) {
    var exited = exitedAnimals(arr);
    var typeDefs = (types || []).slice();
    var seen = {};
    typeDefs.forEach(function (t) { seen[t.k] = true; });
    exited.forEach(function (a) {
      var k = a.type || '';
      if (!seen[k]) { seen[k] = true; typeDefs.push({ k: k, ar: k || 'غير محدّد النوع' }); }
    });
    var penById = {};
    (pens || []).forEach(function (p) { if (p && p.id != null) penById[String(p.id)] = p; });
    var sections = [];
    typeDefs.forEach(function (t) {
      var items = exited.filter(function (a) { return (a.type || '') === t.k; });
      if (!items.length) return;
      var statuses = [];
      EXIT_STATUSES.forEach(function (st) {
        var list = items.filter(function (a) { return a.status === st; });
        if (!list.length) return;
        var groups = {}, order = [];
        list.forEach(function (a) {
          var key = a.pen_id == null || a.pen_id === '' || isSalePenDef(penById[String(a.pen_id)]) ? 'none' : String(a.pen_id);
          if (!groups[key]) {
            var def = key === 'none' ? null : penById[key];
            groups[key] = { penId: key === 'none' ? null : a.pen_id,
              penName: key === 'none' ? 'بدون حظيرة سابقة' : (def ? def.name : 'حظيرة سابقة محذوفة'),
              items: [] };
            order.push(key);
          }
          groups[key].items.push(a);
        });
        var penList = order.map(function (k) { return groups[k]; }).sort(function (x, y) {
          if ((x.penId == null) !== (y.penId == null)) return x.penId == null ? 1 : -1;
          return String(x.penName).localeCompare(String(y.penName), 'ar');
        });
        statuses.push({ status: st, total: list.length, items: list, pens: penList });
      });
      sections.push({ type: t.k, label: t.ar || t.k || 'غير محدّد النوع',
        total: items.length, items: items, statuses: statuses });
    });
    return { sections: sections, total: exited.length, items: exited };
  }
  function exitDateOf(a) {
    if (!isExited(a)) return null;
    var d = { sold: a.sale_date, dead: a.dead_date, given: a.gift_date,
      missing: a.missing_date, slaughtered: a.slaughter_date }[a.status];
    return d ? String(d).slice(0, 10) : null;
  }
  function exitAgeLabel(a) {
    return ({ sold: 'العمر عند البيع', dead: 'العمر عند النفوق', given: 'العمر عند الإهداء',
      missing: 'العمر عند الفقد', slaughtered: 'العمر عند الذبح' })[a && a.status] || 'العمر عند الخروج';
  }
  function ageMonthsBetween(birth, end) {
    if (!birth || !end) return null;
    var b = new Date(String(birth).slice(0, 10) + 'T00:00:00');
    var n = new Date(String(end).slice(0, 10) + 'T00:00:00');
    if (isNaN(b) || isNaN(n) || n < b) return null;
    var m = (n.getFullYear() - b.getFullYear()) * 12 + (n.getMonth() - b.getMonth());
    if (n.getDate() < b.getDate()) m--;
    return m < 0 ? 0 : m;
  }
  function exitAgeMonths(a) { return isExited(a) ? ageMonthsBetween(a.birth, exitDateOf(a)) : null; }
  /* حالة البهيمة تعريف مركزي واحد (قرار مالك 2026-12-27): الخارجة لا
     ترجع من نموذج التعديل ولا من بطاقتها؛ خيارات تعديلها حالات الخروج
     فقط لتصحيح نوع الخروج وتاريخه وسببه. تصحيح الرجوع من خطأ من بطاقة
     الأرشيف فقط حتى لا تضيع بيانات إن كان البيع خطأ. الانتقال يمسح كل
     حقول الخروج غير المناسبة للحالة الجديدة ولا يمس الإنتاج أو التاريخ. */
  var ANIMAL_STATUS_OPTIONS = [
    { k: 'present', ar: 'موجودة بالحظيرة' }, { k: 'sold', ar: 'مباعة' },
    { k: 'dead', ar: 'نافقة' }, { k: 'given', ar: 'اهداء' },
    { k: 'missing', ar: 'مفقودة' }, { k: 'slaughtered', ar: 'ذُبحت (استهلاك)' }];
  var ANIMAL_EXIT_OPTIONS = ANIMAL_STATUS_OPTIONS.filter(function (o) {
    return EXIT_STATUSES.indexOf(o.k) >= 0;
  });
  function statusEditOptions(a) { return isExited(a) ? ANIMAL_EXIT_OPTIONS : ANIMAL_STATUS_OPTIONS; }
  function animalStatusLabel(status) {
    var o = ANIMAL_STATUS_OPTIONS.filter(function (x) { return x.k === status; })[0];
    return o ? o.ar : String(status || '');
  }
  function animalStatusPatch(status, values) {
    var v = values || {};
    var st = ANIMAL_STATUS_OPTIONS.some(function (x) { return x.k === status; }) ? status : 'present';
    var out = { status: st, sale_date: null, sale_price: null, dead_date: null,
      gift_date: null, gift_to: null, missing_date: null, slaughter_date: null };
    if (st === 'sold') { out.sale_date = v.sale_date || null; out.sale_price = v.sale_price != null ? v.sale_price : null; }
    else if (st === 'dead') out.dead_date = v.dead_date || null;
    else if (st === 'given') { out.gift_date = v.gift_date || null; out.gift_to = v.gift_to || null; }
    else if (st === 'missing') out.missing_date = v.missing_date || null;
    else if (st === 'slaughtered') out.slaughter_date = v.slaughter_date || null;
    return out;
  }
  /* تنبيهات الجرس مع انتقال الحالة: الخروج يوقف النشط ويعلّمه paused_by_exit،
     والرجوع للحظيرة يعيد المعلّم فقط؛ الموقوف يدوياً قبل الخروج يبقى موقوفاً،
     والمنتهي لا يرجع. التنبيه النشط القديم لخارجة يبقى نشطاً عند رجوعها. */
  function alertsForStatusTransition(list, animalId, fromStatus, toStatus) {
    var fromExited = EXIT_STATUSES.indexOf(fromStatus) >= 0;
    var toExited = EXIT_STATUSES.indexOf(toStatus) >= 0;
    return normalizeAnimalAlerts(list).map(function (x) {
      if (Number(x.animal_id) !== Number(animalId) || x.status === 'done') return x;
      if (!fromExited && toExited && x.status === 'active')
        return Object.assign({}, x, { status: 'paused', paused_by_exit: true });
      if (fromExited && toStatus === 'present' && x.status === 'paused' && x.paused_by_exit)
        return Object.assign({}, x, { status: 'active', paused_by_exit: false });
      return x;
    });
  }

  // عضوية الحظيرة من تعريف واحد: المحتسَبة عضو كامل، وغير المحتسَبة المولودة تتبع أمها
  function isHerdMember(a, countedFn) { return !!a && a.status === 'present' && !!countedFn(a); }
  function isFollowingMother(a, countedFn, infoFn) {
    if (!a || a.status !== 'present' || a.source !== 'born' || countedFn(a)) return false;
    if (!infoFn) return true;
    var info = infoFn(a) || {};
    if (['young', 'manual_mode_born', 'no_birth_born'].indexOf(info.reason) >= 0) return true;
    // إخراج يدوي لصغيرة قبل البلوغ يبقى تابعاً لأمه؛ بالغ مستبعد يدوياً أو
    // بإعداد فحول/ذكور ليس مولوداً تابعاً ولا يظهر في المواليد.
    if (info.reason === 'manual_out') return info.age == null || !info.matureAge || info.age < info.matureAge;
    return false;
  }
  /* وسم المكان المختصر المعتمد من المالك 2026-12-27 للقوائم والطباعة والمشاركة:
     «بالحظيرة» وحدها للمحتسَبة (تدخل عدد الحظيرة)، و«تابعة لأمها/تابع لأمه»
     لغير المحتسَبة المولودة (لا تدخل عدد الحظيرة). غير المحتسَبة لسبب آخر
     «خارج عدد الحظيرة» بصدق، والخارجة من الحظيرة بلا وسم مكان. السبب والتفصيل
     يبقيان في بطاقة البهيمة من countedInfo، لا في القائمة. */
  function herdPlaceLabel(a, countedFn) {
    if (!a || a.status !== 'present') return '';
    if (countedFn(a)) return 'بالحظيرة';
    if (isFollowingMother(a, countedFn, countedFn.infoFn)) return a.sex === 'male' ? 'تابع لأمه' : 'تابعة لأمها';
    return 'خارج عدد الحظيرة';
  }
  /* تقرير الإنتاج بدون المشترى: الموجودة حالياً مصنفة إنتاج/مشترى/إهداء/مجهول،
     وكل مجموعة بعددها وقائمتها ومحتسباتها وتابعات أمها وذكورها وإناثها. */
  function productionReport(arr, countedFn) {
    var kinds = ['production', 'purchased', 'gift', 'unknown'];
    var groups = {};
    kinds.forEach(function (k) { groups[k] = []; });
    (arr || []).filter(function (a) { return a && a.status === 'present'; })
      .forEach(function (a) { groups[sourceKind(a)].push(a); });
    return kinds.map(function (k) {
      var items = groups[k];
      return { kind: k, label: sourceKindLabel(k), items: items, total: items.length,
        counted: items.filter(function (a) { return countedFn(a); }).length,
        following: items.filter(function (a) { return isFollowingMother(a, countedFn); }).length,
        male: items.filter(function (a) { return a.sex === 'male'; }).length,
        female: items.filter(function (a) { return a.sex === 'female'; }).length };
    });
  }

  /* شقيقات متطابقات الأساس: نفس الأم والميلاد/العمر والجنس والنوع والحظيرة والحالة.
     اختلاف الاحتساب بينهن تنبيه صريح للمالك (قراره 2026-12-27): البيانات متطابقة
     لكن تفرق في الاحتساب، وإحداهما خطأ على الأرجح. الكشف لا يغيّر أي سجل؛
     الإصلاح باختيار المالك فقط من countedFixPreview/applyCountedFix. */
  function identicalSiblingGroups(arr) {
    var groups = {}, order = [];
    (arr || []).forEach(function (a) {
      if (!a || !a.birth) return;
      var mother = a.mother_id != null && a.mother_id !== '' ? 'id:' + a.mother_id
        : (String(a.mother_name || '').trim() ? 'name:' + String(a.mother_name).trim() : '');
      if (!mother) return;
      var pen = a.status !== 'present' || a.pen_id == null || a.pen_id === '' ? '' : String(a.pen_id); // حظيرة الخارج تاريخية لا تدخل التطابق
      var key = [mother, a.birth, a.sex || '', a.type || '', pen, a.status || ''].join('|');
      if (!groups[key]) { groups[key] = []; order.push(key); }
      groups[key].push(a);
    });
    return order.map(function (k) { return groups[k]; }).filter(function (items) { return items.length >= 2; });
  }
  function countedAnomalyGroups(arr, countedFn) {
    // الاحتساب لا معنى له بعد الخروج، فلا تنبيه احتساب لنافقة/مباعة ونحوهما
    return identicalSiblingGroups((arr || []).filter(function (a) { return a && a.status === 'present'; })).filter(function (items) {
      var first = !!countedFn(items[0]);
      return items.some(function (a) { return !!countedFn(a) !== first; });
    });
  }
  /* أنماط متطابقة أخرى بحذر: المصدر وحده حقل مؤثر لا سبب ظاهر لاختلافه بين
     شقيقات بنفس الأم والميلاد (لا تكون واحدة مولودة بالمراح وأخرى مشترى).
     الغرض/التعيين/الترقيم/تاريخ الانضمام قد تختلف قصداً فلا إنذار عليها. */
  function identicalSiblingAlerts(arr, countedFn) {
    var out = [];
    identicalSiblingGroups(arr).forEach(function (items) {
      if (countedFn && items[0].status === 'present') {
        var first = !!countedFn(items[0]);
        if (items.some(function (a) { return !!countedFn(a) !== first; }))
          out.push({ kind: 'counted', field: 'counted', label: 'الاحتساب', items: items });
      }
      var sources = {};
      items.forEach(function (a) { sources[sourceKind(a)] = true; });
      if (Object.keys(sources).length > 1)
        out.push({ kind: 'source', field: 'source', label: 'المصدر', items: items });
    });
    return out;
  }
  /* معاينة إصلاح مجموعة باختيار المالك: جعل الكل محتسبات أو غير محتسبات.
     toChange = من سيتغيّر حقلها اليدوي المخزن فعلاً، already = المخزن مطابق أصلاً. */
  function countedFixPreview(items, target) {
    var list = items || [];
    return { target: !!target, total: list.length,
      toChange: list.filter(function (a) { return a.counted !== !!target; }),
      already: list.filter(function (a) { return a.counted === !!target; }) };
  }
  /* تحويل نقي لسجل واحد عند تنفيذ اختيار المالك — سبب وتاريخ التعديل اليدوي
     يُسجلان، والانضمام يُختم عند الاحتساب إن غاب، ولا يُمسح تاريخ انضمام قائم. */
  function applyCountedFix(a, target, date) {
    var out = {};
    Object.keys(a || {}).forEach(function (k) { out[k] = a[k]; });
    out.counted = !!target;
    out.counted_reason = 'إصلاح تنبيه تطابق الشقيقات باختيار المالك: جعل المجموعة ' + (target ? 'محتسبة' : 'غير محتسبة');
    out.counted_changed_at = date || null;
    if (target && !out.joined_date && date) out.joined_date = date;
    return out;
  }

  /* ترتيب غير المرقّمة (قرار مالك 2026-12-27): لا رقم يُرتَّب عليه، فالمحتسَبة أولاً
     ثم غير المحتسَبة، وداخل كل مجموعة العمر (dir: asc الأصغر أولاً، desc الأكبر أولاً)،
     وبلا ميلاد آخر مجموعتها، وكاسر تعادل ثابت برقم السجل. */
  function sortUnnumbered(arr, dir, countedFn) {
    return (arr || []).slice().sort(function (x, y) {
      var cx = countedFn && countedFn(x) ? 0 : 1, cy = countedFn && countedFn(y) ? 0 : 1;
      if (cx !== cy) return cx - cy;
      return compareAnimals(x, y, 'age', dir === 'asc' ? 'asc' : 'desc');
    });
  }


  /* تدقيق جودة بيانات موسّع (بعد درس توأمي أم 34): الفحص العميق السابق اختبر الأعداد
     بحقل _counted جاهز، ففاتته تناقضات الحقول المخزنة مقابل المشتقة وعلاقات قديمة.
     هذا يكشف فئات للمراجعة فقط ولا يعدّل أي سجل. opts: {today, pens:[{id,type}],
     pregnancies, countedInfoOf, matureAgeOf, ageMonths} */
  /* فتح بطاقة البهيمة — تعريف مركزي واحد (قرار مالك 2026-12-27).
     المعرّف قد يصل رقماً أو نصاً أو بأرقام عربية من نسخة قديمة/استعادة،
     والبطاقة قد تكون بلا رقم خارجي؛ الفتح بالمعرّف الداخلي وحده.
     إن كان الهاش نفسه أصلاً (قائمة رُسمت يدوياً فوق هاش بطاقة، أو محاولة
     سابقة أخفق رسمها) فلا يكفي setHash بنفس القيمة لأنه لا يطلق hashchange
     فيبدو الضغط بلا أثر — القرار هنا «render» لإعادة الرسم صراحة. */
  function sameAnimalId(a, b) {
    if (a == null || b == null || a === '' || b === '') return false;
    var x = asciiDigits(a).trim(), y = asciiDigits(b).trim();
    if (!x || !y) return false;
    if (x === y) return true;
    var nx = Number(x), ny = Number(y);
    return isFinite(nx) && isFinite(ny) && nx === ny;
  }
  function findAnimalById(animals, id) {
    return (animals || []).find(function (a) { return a && sameAnimalId(a.id, id); }) || null;
  }
  function animalOpenDecision(animals, id, currentHash) {
    var a = findAnimalById(animals, id);
    if (!a) return { ok: false, action: 'error', id: id == null ? '' : String(id),
      reason: 'البهيمة ظاهرة في القائمة لكن سجلها غير موجود في البيانات المحمّلة الآن — قد حُذفت أو نُقلت لسلة المحذوفات أو القائمة قديمة. حدّث الشاشة ثم حاول؛ إن بقيت ظاهرة ولا تفتح فصوّر هذه الرسالة.' };
    var target = '#/animal/' + encodeURIComponent(String(a.id));
    return { ok: true, animal: a, target: target,
      action: String(currentHash || '') === target ? 'render' : 'hash' };
  }

  function dataQualityIssues(animals, opts) {
    opts = opts || {};
    var arr = animals || [], byId = {};
    arr.forEach(function (a) { if (a) byId[a.id] = a; });
    var pens = {}; (opts.pens || []).forEach(function (x) { pens[x.id] = x; });
    var today = opts.today || '';
    var cats = [
      ['counted_sibling', 'تنبيه: بيانات متطابقة (أم وميلاد وجنس ونوع وحظيرة وحالة) لكن تختلف في الاحتساب — إحداهما خطأ على الأرجح، أصلح بياناتك واجعلها متطابقة متناغمة'],
      ['identical_source', 'تنبيه: بيانات شقيقات متطابقة لكن تختلف في المصدر — إحداهما خطأ على الأرجح، أصلح بياناتك واجعلها متطابقة متناغمة'],
      ['manual_young', 'محتسَبة يدوياً قبل بلوغ عمر الاحتساب (قد يكون فطاماً مقصوداً — راجع السبب)'],
      ['manual_mature_out', 'مُخرجة يدوياً من العدّ رغم بلوغها عمر الاحتساب'],
      ['mother_link', 'رابط أم مفقود/من نوع آخر/ذكر/نفس البهيمة'],
      ['born_no_mother', 'مولودة بالمراح بلا أم مسجلة'],
      ['pen_link', 'حظيرة مفقودة أو من نوع آخر'],
      ['dates', 'تواريخ متناقضة (ميلاد مستقبلي، ترقيم/انضمام قبل الميلاد)'],
      ['status_dates', 'حالة خروج بلا تاريخها، أو موجودة وعليها تاريخ خروج'],
      ['identifier', 'معرّف متناقض (غير مرقّمة وعليها لون/شكل رقم، أو اسم وعليه رقم)'],
      ['sex_purpose', 'غرض ذكر مسجل على أنثى'],
      ['pregnancy_link', 'حمل مرتبط ببهيمة مفقودة أو ذكر، أو حمل تحت المتابعة لبهيمة خرجت من الحظيرة'],
      ['joined_future', 'تاريخ انضمام مستقبلي معروض كانضمام فعلي (المولود تابع حتى البلوغ، وتاريخ البلوغ متوقع لا انضمام)'],
      ['counted_no_reason', 'احتساب يدوي قديم بلا سبب مسجل — يبقى معتمداً كما اختاره المالك، وسجّل سببه عند مراجعته'],
      ['purpose_conflict', 'غرض متناقض في الحقلين القديمين (فحل وبيع معاً) — يُحسم باختيار المالك في التعديل'],
      ['name_duplicate', 'اسم مكرر لبهائم موجودة — الاسم معرّف، والتكرار يلخبط البحث والتمييز'],
      ['mother_name_conflict', 'اسم أم نصي يطابق بهيمة غير الأم المرتبطة — قرار الأم للمالك، لا تغيير صامت'],
    ];
    var found = {}; cats.forEach(function (c) { found[c[0]] = []; });
    identicalSiblingAlerts(arr, opts.countedInfoOf ? function (a) { return opts.countedInfoOf(a).counted; } : null)
      .forEach(function (al) { al.items.forEach(function (a) {
        found[al.kind === 'counted' ? 'counted_sibling' : 'identical_source'].push(a); }); });
    arr.forEach(function (a) {
      if (!a) return;
      var info = opts.countedInfoOf ? opts.countedInfoOf(a) : null;
      var mature = opts.matureAgeOf ? opts.matureAgeOf(a.type) : null;
      var age = a.birth && opts.ageMonths ? opts.ageMonths(a.birth) : null;
      if (info && info.reason === 'manual_in' && mature && age != null && age < mature) found.manual_young.push(a);
      if (info && info.reason === 'manual_out' && mature && age != null && age >= mature) found.manual_mature_out.push(a);
      if (a.mother_id != null && a.mother_id !== '') {
        var m = byId[a.mother_id];
        if (!m || m.type !== a.type || m.sex !== 'female' || Number(m.id) === Number(a.id)) found.mother_link.push(a);
      } else if (a.source === 'born' && !String(a.mother_name || '').trim()) found.born_no_mother.push(a);
      if (a.status === 'present' && a.pen_id != null && a.pen_id !== '' && opts.pens) { // حظيرة الخارج تاريخية
        var pen = pens[a.pen_id];
        if (!pen || (pen.type && pen.type !== a.type)) found.pen_link.push(a);
      }
      if ((a.birth && today && a.birth > today) || (a.birth && a.code_date && a.code_date < a.birth) ||
          (a.birth && a.joined_date && a.joined_date < a.birth)) found.dates.push(a);
      var exitDate = { sold: a.sale_date, dead: a.dead_date, given: a.gift_date, missing: a.missing_date, slaughtered: a.slaughter_date }[a.status];
      if ((a.status && a.status !== 'present' && !exitDate) ||
          (a.status === 'present' && (a.sale_date || a.dead_date || a.gift_date || a.missing_date || a.slaughter_date))) found.status_dates.push(a);
      var hasCode = !!String(a.code || '').trim();
      if ((!hasCode && (a.tag_color || a.tag_shape)) || (hasCode && a.idkind === 'name')) found.identifier.push(a);
      if (a.sex === 'female' && a.purpose) found.sex_purpose.push(a);
      if (a.status === 'present' && a.joined_date && today && String(a.joined_date).slice(0,10) > today) found.joined_future.push(a);
      if ((a.counted === true || a.counted === false) && !String(a.counted_reason || '').trim()) found.counted_no_reason.push(a);
      if (a.sex === 'male' && a.purpose === 'sire' && a.designation === 'sale') found.purpose_conflict.push(a);
      if (a.mother_id != null && a.mother_id !== '' && String(a.mother_name || '').trim()) {
        var named = uniqueAnimalByText(arr.filter(function (x) { return Number(x.id) !== Number(a.id); }), a.mother_name, 'female', a.type);
        if (named && Number(named.id) !== Number(a.mother_id)) found.mother_name_conflict.push(a);
      }
    });
    var byName = {};
    arr.forEach(function (a) {
      if (!a || a.status !== 'present') return;
      var n = normalizeSearch(a.name); if (!n) return;
      (byName[n] = byName[n] || []).push(a);
    });
    Object.keys(byName).forEach(function (n) { if (byName[n].length > 1) byName[n].forEach(function (a) { found.name_duplicate.push(a); }); });
    (opts.pregnancies || []).forEach(function (pr) {
      var a = pr && byId[pr.animal_id];
      if (pr && (!a || a.sex !== 'female' || (pr.status === 'monitoring' && isExited(a)))) found.pregnancy_link.push(a || { id: pr.animal_id, _pregnancy: pr.id });
    });
    return cats.filter(function (c) { return found[c[0]].length; })
      .map(function (c) { return { kind: c[0], label: c[1], items: found[c[0]] }; });
  }
  /* الغرض واحد لا حقلان (قرار مالك 2026-12-27): للذكر «معدّ للبيع» و«للبيع»
     كانا يظهران معاً من purpose وdesignation. التعريف المركزي هنا يقرأ القديم
     ذا الحقلين بلا فقد، ويكتب الحقلين متزامنين للتوافق مع الفلاتر والنسخ القديمة.
     الأولوية عند تعارض قديم: فحل للذكر، ثم بيع من أي حقل، ثم تربية. */
  /* «معدّ للبيع» غرض لا مكان (قرار مالك 2026-12-27): حظيرة النظام القديمة
     بهذا الاسم ليست حظيرة، فلا تظهر مكاناً ولا رابط قائمة ولا فلتر حظيرة.
     بيانات قديمة pen_id عليها تُقرأ غرض بيع (ما لم يكن الغرض الصريح فحلاً
     للذكر فيبقى فحلاً كما في لقطة القعود)، وحظيرتها الحقيقية غير معروفة
     من هذا الحقل فتُعرض «بدون حظيرة» لا تُخترع ولا تضيع بقية بياناتها. */
  function isSalePenDef(pen) {
    if (!pen) return false;
    if (pen.system === 'sale') return true;
    var n = String(pen.name || '').replace(/[💰\s]/g, '');
    return n === 'معدّلبيع' || n === 'معدللبيع' || n === 'معدةلبيع';
  }
  function penDefOf(a, pens) {
    if (!a || a.pen_id == null) return null;
    return (pens || []).filter(function (p) { return p && Number(p.id) === Number(a.pen_id); })[0] || null;
  }
  function placePenOf(a, pens) {
    var p = penDefOf(a, pens);
    return p && !isSalePenDef(p) ? p : null;
  }
  function canonicalPurpose(a, pens) {
    if (!a) return '';
    if (a.sex === 'male' && a.purpose === 'sire') return 'sire';
    if (a.purpose === 'sale' || a.designation === 'sale') return 'sale';
    if (isSalePenDef(penDefOf(a, pens))) return 'sale';
    if (a.designation === 'raise' || a.purpose === 'raise') return 'raise';
    return '';
  }
  function purposeFields(sex, value) {
    var v = ['sire', 'sale', 'raise'].indexOf(value) >= 0 ? value : '';
    if (sex !== 'male' && v === 'sire') v = 'raise';
    return {
      purpose: sex === 'male' && (v === 'sire' || v === 'sale') ? v : '',
      designation: v === 'sale' ? 'sale' : (v === 'raise' || v === 'sire' ? 'raise' : ''),
    };
  }
  function purposeLabel(a, pens) {
    return { sire: '🐏 فحل', sale: '💰 معدّ للبيع', raise: '🌱 تربية' }[canonicalPurpose(a, pens)] || '';
  }
  function isForSale(a, pens) { return canonicalPurpose(a, pens) === 'sale'; }

  /* محرر نصوص التطبيق: سجل مركزي في texts.js بمفاتيح ثابتة، وتعديلات
     المالك في mrahi_text_overrides. التطبيع يقبل المعروف فقط ويرقّي
     القديم/الناقص بلا فشل، ولا يمس بيانات البهائم أو أسماءها. */
  function normalizeTextOverrides(raw, registry, lang) {
    var known = {};
    (registry || []).forEach(function (x) { if (x && x.k) known[x.k] = lang === 'bn' ? (x.b || x.d) : x.d; });
    var src = raw;
    if (typeof src === 'string') { try { src = JSON.parse(src || '{}'); } catch (e) { src = {}; } }
    if (!src || typeof src !== 'object' || Array.isArray(src)) return {};
    var out = {};
    Object.keys(src).forEach(function (k) {
      var v = src[k];
      if (!(k in known) || typeof v !== 'string') return;
      v = v.slice(0, 4000);
      if (v && v !== known[k]) out[k] = v;
    });
    return out;
  }
  // لغات الراعي (قرار مالك 2026-12-28): हिन्दी، አማርኛ، اردو، Soomaali،
  // বাংলা. الإدارة عربي فقط. اردو RTL وغيرها LTR. لا ترجمة أسماء بهائم:
  // الترجمة مطابقة مقاطع واجهة/عبارات كاملة بحدود كلمات فقط.
  var SHEPHERD_LANGS = [
    { k: 'bn', label: 'বাংলা', dir: 'ltr' },
    { k: 'hi', label: 'हिन्दी', dir: 'ltr' },
    { k: 'am', label: 'አማርኛ', dir: 'ltr' },
    { k: 'ur', label: 'اردو', dir: 'rtl' },
    { k: 'so', label: 'Soomaali', dir: 'ltr' },
  ];
  function isShepherdLang(lang) {
    return SHEPHERD_LANGS.some(function (x) { return x.k === lang; });
  }
  function langDir(lang) {
    var found = SHEPHERD_LANGS.filter(function (x) { return x.k === lang; })[0];
    return found ? found.dir : 'rtl'; // العربية والأوردو RTL
  }
  // [عربي, বাংলা, हिन्दी, አማርኛ, اردو, Soomaali]
  var SHEPHERD_PHRASES = [
    ['حلالي','হালালি','हलाली','ሀላሊ','حلالی','Xalaali'],
    ['الحلال','পশু','पशु','ከብት','مویشی','Xoolaha'],
    ['الحظيرة','খামার','बाड़ा','ጋጣ','باڑہ','Xerada'],
    ['موجود كله','সব উপস্থিত','सभी मौजूद','ሁሉም አለ','تمام موجود','Dhammaan way joogaan'],
    ['بالحظيرة','খামারে','बाड़े में','በጋጣ ውስጥ','باڑے میں','Xerada ku jira'],
    ['تابع لأمه','মায়ের সাথে','माँ के साथ','ከእናቱ ጋር','ماں کے ساتھ','Hooyadiis la socda'],
    ['تابعة لأمها','মায়ের সাথে','माँ के साथ','ከእናቷ ጋር','ماں کے ساتھ','Hooyadeed la socda'],
    ['مجموع المواليد','মোট নবজাতক','कुल नवजात','ጠቅላላ አዲስ የተወለዱ','کل نوزائیدہ','Wadarta dhalashada'],
    ['المواليد','নবজাতক','नवजात','አዲስ የተወለዱ','نوزائیدہ','Dhalashada'],
    ['مولود','নবজাতক','नवजात','አዲስ የተወለደ','نوزائیدہ','Dhalasho'],
    ['إضافة مولود','নবজাতক যোগ করুন','नवजात जोड़ें','አዲስ የተወለደ ጨምር','نوزائیدہ شامل کریں','Ku dar dhalasho'],
    ['صلاحياتي','আমার অনুমতি','मेरी अनुमतियाँ','ፈቃዶቼ','میری اجازتیں','Ogolaanshahayga'],
    ['دفتر الملاحظات','নোটের খাতা','नोटबुक','ማስታወሻ ደብተር','نوٹس کی کتاب','Buugga qoraallada'],
    ['ملاحظاتي','আমার নোট','मेरे नोट','ማስታወሻዎቼ','میرے نوٹس','Qoraalladayda'],
    ['ملاحظة','নোট','नोट','ማስታወሻ','نوٹ','Qoraal'],
    ['مراسلة الأعضاء','সদস্যদের বার্তা','सदस्यों को संदेश','አባላትን ማግኘት','ارکان کو پیغام','Farriin xubnaha'],
    ['الرسائل','বার্তা','संदेश','መልእክቶች','پیغامات','Farriimaha'],
    ['رسالة','বার্তা','संदेश','መልእክት','پیغام','Farriin'],
    ['إرسال','পাঠান','भेजें','ላክ','بھیجیں','Dir'],
    ['حفظ','সংরক্ষণ','सहेजें','አስቀምጥ','محفوظ کریں','Kaydi'],
    ['إلغاء','বাতিল','रद्द करें','ሰርዝ','منسوخ','Jooji'],
    ['رجوع','ফিরে যান','वापस','ተመለስ','واپس','Noqo'],
    ['الرجوع للمالك','মালিকের কাছে ফিরুন','मालिक पर वापस','ወደ ባለቤቱ ተመለስ','مالک کی طرف واپس','U noqo milkiilaha'],
    ['المالك','মালিক','मालिक','ባለቤት','مالک','Milkiilaha'],
    ['راعي','রাখাল','चरवाहा','እረኛ','چرواہا','Ari-jir'],
    ['مشرف','তত্ত্বাবধায়ক','पर्यवेक्षक','ተቆጣጣሪ','نگران','Kormeeraha'],
    ['إبل','উট','ऊँट','ግመል','اونٹ','Geel'],
    ['غنم','ভেড়া','भेड़','በግ','بھیڑ','Ido'],
    ['ماعز','ছাগল','बकरी','ፍየል','بکری','Riyo'],
    ['بقر','গরু','गाय','ላም','گائے','Lo'],
    ['أنثى','মাদী','मादा','ሴት','مادہ','Dheddig'],
    ['ذكر','নর','नर','ወንድ','نر','Lab'],
    ['فحل','প্রজনন পুরুষ','प्रजनन नर','ወንድ አራቢ','نسل کش نر','Awr'],
    ['الأم','মা','माँ','እናት','ماں','Hooyada'],
    ['الرقم','নম্বর','नंबर','ቁጥር','نمبر','Lambarka'],
    ['الاسم','নাম','नाम','ስም','نام','Magaca'],
    ['العمر','বয়স','उम्र','እድሜ','عمر','Da’da'],
    ['النوع','ধরন','प्रकार','አይነት','قسم','Nooca'],
    ['الجنس','লিঙ্গ','लिंग','ጾታ','جنس','Jinsiga'],
    ['تاريخ الميلاد','জন্ম তারিখ','जन्म तिथि','የትውልድ ቀን','پیدائش کی تاریخ','Taariikhda dhalashada'],
    ['الحالة','অবস্থা','स्थिति','ሁኔታ','حالت','Xaaladda'],
    ['موجودة','উপস্থিত','मौजूद','አለች','موجود','Way joogtaa'],
    ['مباعة','বিক্রি হয়েছে','बेची गई','ተሽጣለች','فروخت شدہ','Waa la iibiyay'],
    ['نافقة','মারা গেছে','मर गई','ሞታለች','مر گئی','Way dhimatay'],
    ['مريضة','অসুস্থ','बीमार','ታምማለች','بیمار','Way xanuunsan tahay'],
    ['مريض','অসুস্থ','बीमार','ታምሟል','بیمار','Wuu xanuunsan yahay'],
    ['العلاج','চিকিৎসা','इलाज','ሕክምና','علاج','Daawaynta'],
    ['التطعيم','টিকা','टीका','ክትባት','ٹیکہ','Tallaalka'],
    ['الماء','পানি','पानी','ውሃ','پانی','Biyaha'],
    ['العلف','খাদ্য','चारा','ምግብ','چارہ','Cuntada xoolaha'],
    ['التبن','খড়','भूसा','ገለባ','بھوسا','Cawska'],
    ['الحليب','দুধ','दूध','ወተት','دودھ','Caanaha'],
    ['الولادة','প্রসব','प्रसव','ወሊድ','پیدائش','Dhalmada'],
    ['اليوم','আজ','आज','ዛሬ','آج','Maanta'],
    ['غدا','আগামীকাল','कल','ነገ','کل','Berri'],
    ['غداً','আগামীকাল','कल','ነገ','کل','Berri'],
    ['الآن','এখন','अभी','አሁን','ابھی','Hadda'],
    ['السلام عليكم','আসসালামু আলাইকুম','अस्सलामु अलैकुम','ሰላም ለእናንተ ይሁን','السلام علیکم','Asalaamu calaykum'],
    ['صباح الخير','শুভ সকাল','सुप्रभात','ምድረ ሰላም','صبح بخیر','Subax wanaagsan'],
    ['مساء الخير','শুভ সন্ধ্যা','शुभ संध्या','ምሽት ሰላም','شام بخیر','Fiid wanaagsan'],
    ['شكرا','ধন্যবাদ','धन्यवाद','አመሰግናለሁ','شکریہ','Mahadsanid'],
    ['شكراً','ধন্যবাদ','धन्यवाद','አመሰግናለሁ','شکریہ','Mahadsanid'],
    ['من فضلك','দয়া করে','कृपया','እባክዎ','براہ کرم','Fadlan'],
    ['انتبه','সাবধান','ध्यान दें','ተጠንቀቅ','دھیان دیں','Ka digtoonow'],
    ['تم','হয়ে গেছে','हो गया','ተፈጽሟል','ہو گیا','Waa dhammaaday'],
    ['نعم','হ্যাঁ','हाँ','አዎ','ہاں','Haa'],
    ['لا','না','नहीं','አይ','نہیں','Maya'],
    ['جيد','ভালো','अच्छा','ጥሩ','اچھا','Wanaagsan'],
    ['مشكلة','সমস্যা','समस्या','ችግር','مسئلہ','Dhibaato'],
    ['افتح','খুলুন','खोलें','ክፈት','کھولیں','Fur'],
    ['أغلق','বন্ধ করুন','बंद करें','ዝጋ','بند کریں','Xir'],
    ['نظف','পরিষ্কার করুন','साफ करें','አጽዳ','صاف کریں','Nadiifi'],
    ['أطعم','খাওয়ান','खिलाएं','መግብ','کھلائیں','Quudi'],
    ['اسق','পানি দিন','पानी दें','ውሃ ስጥ','پانی دیں','Biyo sii'],
    ['اتصل بي','আমাকে ফোন করুন','मुझे कॉल करें','ደውልልኝ','مجھے کال کریں','I soo wac'],
    ['تعال','আসুন','आइए','ና','آئیں','Kaalay'],
    ['انتظر','অপেক্ষা করুন','प्रतीक्षा करें','ጠብቅ','انتظار کریں','Sug'],
    ['ابحث برقم/وسم/شريحة/اسم البهيمة','নম্বর/ট্যাগ/চিপ/পশুর নামে খুঁজুন','नंबर/टैग/चिप/पशु नाम से खोजें','በቁጥር/መለያ/ቺፕ/የከብት ስም ፈልግ','نمبر/ٹیگ/چپ/جانور کے نام سے تلاش کریں','Ku raadi lambar/cal­amad/chip/magaca xayawaanka'],
    ['اطلاع الحظيرة، إضافة مولود باعتماد المشرف أو المالك، وإرسال ملاحظاتي ورسائلي.','খামার দেখা, তত্ত্বাবধায়ক বা মালিকের অনুমোদনে নবজাতক যোগ করা, এবং আমার নোট ও বার্তা পাঠানো।','बाड़ा देखना, पर्यवेक्षक या मालिक की मंज़ूरी से नवजात जोड़ना, और मेरे नोट व संदेश भेजना।','ጋጣውን ማየት፣ በተቆጣጣሪ ወይም በባለቤት ፈቃድ አዲስ የተወለደ መጨመር፣ እና ማስታወሻዎቼንና መልእክቶቼን መላክ።','باڑہ دیکھنا، نگران یا مالک کی منظوری سے نوزائیدہ شامل کرنا، اور میرے نوٹس اور پیغامات بھیجنا۔','Fiirinta xerada, ku darista dhalasho ogolaanshaha kormeeraha ama milkiilaha, iyo dirista qoraalladayda iyo farriimahayga.'],
    ['اكتب رسالتك','আপনার বার্তা লিখুন','अपना संदेश लिखें','መልእክትዎን ይጻፉ','اپنا پیغام لکھیں','Qor farriintaada'],
    ['إرسال مع الترجمة الفورية','তাৎক্ষণিক অনুবাদসহ পাঠান','तुरंत अनुवाद के साथ भेजें','ከፈጣን ትርጉም ጋር ላክ','فوری ترجمے کے ساتھ بھیجیں','Ku dir turjumaad degdeg ah'],
    ['لا رسائل بعد.','এখনও কোনো বার্তা নেই।','अभी कोई संदेश नहीं।','እስካሁን መልእክት የለም።','ابھی کوئی پیغام نہیں۔','Weli farriimo ma jiraan.'],
    ['اعتُمد طلبك','আপনার অনুরোধ অনুমোদিত হয়েছে','आपका अनुरोध मंज़ूर हुआ','ጥያቄዎ ተቀባይነት አግኝቷል','آپ کی درخواست منظور ہوئی','Codsigaaga waa la oggolaaday'],
    ['رُفض طلبك','আপনার অনুরোধ প্রত্যাখ্যাত হয়েছে','आपका अनुरोध अस्वीकृत हुआ','ጥያቄዎ ውድቅ ተደርጓል','آپ کی درخواست مسترد ہوئی','Codsigaaga waa la diiday'],
    ['طلب إضافة مولود','নবজাতক যোগের অনুরোধ','नवजात जोड़ने का अनुरोध','አዲስ የተወለደ የመጨመር ጥያቄ','نوزائیدہ شامل کرنے کی درخواست','Codsi ku darista dhalasho'],
    ['بانتظار الاعتماد','অনুমোদনের অপেক্ষায়','मंज़ूरी की प्रतीक्षा में','ፈቃድ በመጠባበቅ ላይ','منظوری کے انتظار میں','Sugaya ogolaansho'],
    ['تسجيل الدخول','লগ ইন','लॉग इन','ግባ','لاگ ان','Soo gal'],
    ['البريد','ইমেইল','ईमेल','ኢሜይል','ای میل','Iimayl'],
    ['كلمة المرور','পাসওয়ার্ড','पासवर्ड','የይለፍ ቃል','پاس ورڈ','Furaha sirta'],
    ['إرسال للمالك','মালিকের কাছে পাঠান','मालिक को भेजें','ወደ ባለቤቱ ላክ','مالک کو بھیجیں','U dir milkiilaha'],
    ['إرسال للمالك عبر النت','ইন্টারনেটে মালিকের কাছে পাঠান','इंटरनेट से मालिक को भेजें','በኢንተርኔት ወደ ባለቤቱ ላክ','انٹرنیٹ سے مالک کو بھیجیں','Internetka ugu dir milkiilaha'],
    ['بحث','খুঁজুন','खोजें','ፈልግ','تلاش','Raadi'],
    ['الكل','সব','सभी','ሁሉም','سب','Dhammaan'],
    ['تفاصيل','বিস্তারিত','विवरण','ዝርዝር','تفصیل','Faahfaahin'],
    ['العنوان','শিরোনাম','शीर्षक','ርዕስ','عنوان','Cinwaanka'],
    ['إضافة ملاحظة','নোট যোগ করুন','नोट जोड़ें','ማስታወሻ ጨምር','نوٹ شامل کریں','Ku dar qoraal'],
    ['لا ملاحظات بعد.','এখনও কোনো নোট নেই।','अभी कोई नोट नहीं।','እስካሁን ማስታወሻ የለም።','ابھی کوئی نوٹ نہیں۔','Weli qoraallo ma jiraan.'],
  ];
  var LANG_INDEX = { ar: 0, bn: 1, hi: 2, am: 3, ur: 4, so: 5 };

  function textOverridePairs(registry, overrides, bnOverrides, lang) {
    var ov = normalizeTextOverrides(overrides, registry, 'ar');
    var bov = normalizeTextOverrides(bnOverrides, registry, 'bn');
    if (lang === 'bn') {
      return (registry || []).map(function (x) {
        return { key: x.k, from: x.d, to: bov[x.k] != null ? bov[x.k] : (x.b || x.d) };
      }).filter(function (x) { return x.from && x.to && x.from !== x.to; })
        .sort(function (a, b) { return b.from.length - a.from.length; });
    }
    if (isShepherdLang(lang)) {
      var idx = LANG_INDEX[lang];
      return SHEPHERD_PHRASES.map(function (p) { return { from: p[0], to: p[idx] }; })
        .filter(function (x) { return x.from && x.to && x.from !== x.to; })
        .sort(function (a, b) { return b.from.length - a.from.length; });
    }
    return (registry || []).filter(function (x) { return ov[x.k] != null; })
      .map(function (x) { return { key: x.k, from: x.d, to: ov[x.k] }; })
      .sort(function (a, b) { return b.from.length - a.from.length; });
  }
  function applyTextOverrides(value, pairs) {
    var s = String(value == null ? '' : value);
    if (!s || !(pairs || []).length) return s;
    var map = {};
    pairs.forEach(function (p) { if (!(p.from in map)) map[p.from] = p.to; });
    var trimmed = s.trim();
    if (trimmed in map) return s.replace(trimmed, map[trimmed]);
    // ترجمة مقاطع واجهة كاملة بين فواصل فقط، لا استبدال جزئي داخل كلمة
    // أو اسم بهيمة أو ملاحظة مالك: المقطع كله يجب أن يطابق نص واجهة مسجلاً.
    return s.split(/(\s*[•|:\n()]\s*|\s+—\s+|\s+-\s+|[0-9٠-٩০-৯]+(?:[.,/][0-9٠-٩০-৯]+)*)/).map(function (seg) {
      var t = seg.trim();
      return t in map ? seg.replace(t, map[t]) : seg;
    }).join('');
  }
  // ترجمة فورية بين العربية والبنغالية من سجل النصوص وقاموس عبارات الحظيرة.
  // تعيد translated=false عند تعذرها فيبقى الأصل ويُبيَّن ذلك للمستخدم.
  var FARM_PHRASES = SHEPHERD_PHRASES.map(function (p) { return [p[0], p[1]]; });
  function translateUiText(text, registry, fromLang, toLang, arOverrides, bnOverrides) {
    var s = String(text == null ? '' : text);
    if (!s.trim() || fromLang === toLang) return { text: s, translated: false };
    var pairs = [];
    if (fromLang === 'bn' || toLang === 'bn') {
      (registry || []).forEach(function (x) {
        var ar = (arOverrides && arOverrides[x.k]) || x.d;
        var bn = (bnOverrides && bnOverrides[x.k]) || x.b || '';
        if (ar && bn) pairs.push(fromLang === 'bn' ? { from: bn, to: ar } : { from: ar, to: bn });
      });
    }
    var fi = LANG_INDEX[fromLang], ti = LANG_INDEX[toLang];
    if (fi != null && ti != null) {
      SHEPHERD_PHRASES.forEach(function (p) {
        if (p[fi] && p[ti] && p[fi] !== p[ti]) pairs.push({ from: p[fi], to: p[ti] });
      });
    }
    pairs.sort(function (a, b) { return b.from.length - a.from.length; });
    var out = applyTextOverrides(s, pairs);
    if (out !== s) return { text: out, translated: true };
    // عبارات داخل جملة مراسلة: استبدال عبارة كاملة بحدود كلمات فقط
    var changed = false;
    pairs.forEach(function (p) {
      if (p.from.length < 2) return;
      var idx = out.indexOf(p.from);
      while (idx >= 0) {
        var before = idx ? out[idx - 1] : ' ';
        var after = out[idx + p.from.length] || ' ';
        if (!/[\u0600-\u06FF\u0980-\u09FF\u0900-\u097F\u1200-\u137F]/.test(before) && !/[\u0600-\u06FF\u0980-\u09FF\u0900-\u097F\u1200-\u137F]/.test(after)) {
          out = out.slice(0, idx) + p.to + out.slice(idx + p.from.length); changed = true; break;
        }
        idx = out.indexOf(p.from, idx + 1);
      }
    });
    return { text: out, translated: changed };
  }
  // قرار مالك 2026-12-28: الإدارة عربي فقط، وবাংলা للراعي وحده في
  // اطلاع الحظيرة وإضافة مولود وملاحظاته/رسائله فقط. اللغة مشتقة من
  // الدور لا اختيار جهاز، وصلاحيات الراعي سقف ضيق لا تتجاوزه خانات.
  function memberLang(member) { return member && member.role === 'shepherd' && isShepherdLang(member.lang) ? member.lang : (member && member.role === 'shepherd' ? 'bn' : 'ar'); }
  var SHEPHERD_ROUTES = ['sync']; // أونلاين فقط (قرار مالك 2026-12-29): لوحة النت وحدها، لا قاعدة حلال محلية
  function shepherdRouteAllowed(route) { return SHEPHERD_ROUTES.indexOf(route) >= 0; }
  // أونلاين فقط: مفاتيح بيانات الحلال المحلية التي تُمسح عند دخول الراعي.
  // الجلسة وعضوية الدخول وحالة القوائم ليست بيانات حلال فتبقى.
  var SHEPHERD_WIPE_KEYS = [
    'mrahi_approval_requests', 'mrahi_messages_local', 'mrahi_seen_inbox',
    'mrahi_count_age', 'mrahi_count_males', 'mrahi_count_sires', 'mrahi_care_reminders',
    'mrahi_pens', 'mrahi_pen_id_seq', 'mrahi_terms', 'mrahi_contacts', 'mrahi_festivals',
    'mrahi_external_sires', 'mrahi_fin_cats', 'mrahi_reminders', 'mrahi_animal_alerts',
    'mrahi_show_uncounted', 'mrahi_tag_colors', 'mrahi_tag_shapes', 'mrahi_last_tag',
    'mrahi_text_overrides', 'mrahi_text_overrides_bn', 'mrahi_owner_pin_hash',
    'mrahi_edit_unlock_permanent', 'mrahi_lib_version', 'mrahi_last_open_error',
    'mrahi_ads_settings', 'mrahi_auto_backup_day', 'mrahi_edit_unlock_until',
    'mrahi_f_nopen', 'mrahi_f_pen', 'mrahi_f_prod', 'mrahi_f_sale', 'mrahi_f_sex',
    'mrahi_f_source', 'mrahi_f_unnumbered', 'mrahi_lang', 'mrahi_last_animal',
    'mrahi_last_pen', 'mrahi_last_save_error', 'mrahi_lib_online_ver',
    'mrahi_pens_id_migrated', 'mrahi_sort', 'mrahi_sort_dir', 'mrahi_sync_applied',
    'mrahi_treatment_types_seeded', 'mrahi_types_seeded', 'mrahi_vaccine_types_seeded',
  ];
  var SHEPHERD_WIPE_STORES = [
    'mrahi_animals', 'mrahi_matings', 'mrahi_pregnancies', 'mrahi_births',
    'mrahi_vaccine_types', 'mrahi_vaccinations', 'mrahi_treatments', 'mrahi_treatment_types',
    'mrahi_backups', 'mrahi_trash', 'mrahi_tips', 'mrahi_types', 'mrahi_expenses',
    'mrahi_med_stock', 'mrahi_media', 'mrahi_edit_log', 'mrahi_notes',
    'mrahi_settings', 'mrahi_counters',
  ];
  // نسخة الإنترنت (قرار مالك 2026-12-29): تبويب إخفاء/إظهار، الافتراضي
  // مخفي الآن للتركيز على الجهاز فقط بلا راعٍ ولا لغات ولا صلاحيات.
  // الإخفاء إلغاء تنشيط لا حذف: الجلسة والبيانات تبقى للإظهار السهل.
  function internetVersionVisible(raw) { return raw === true || raw === '1' || raw === 'true'; }
  // تحكم نسخة الإنترنت لا يظهر لأي عميل أُرسلت له النسخة؛ يظهر فقط
  // لمالك النظام اشتراك 101 أو عميل فتحه مالك النظام برقم اشتراكه خادمياً.
  function internetControlAllowed(member) {
    if (!member || typeof member !== 'object') return false;
    var sub = Number(member.subscription_number != null ? member.subscription_number : member.client_number);
    return sub === 101 || member.internet_control_enabled === true;
  }
  var INTERNET_ROUTES = ['sync', 'members', 'messages', 'approvals'];
  function routeLang(member, route) {
    return member && member.role === 'shepherd' && shepherdRouteAllowed(route) ? memberLang(member) : 'ar';
  }
  function isNewbornInsert(key, obj) {
    return key === 'animals' && !!obj && obj.source === 'born' && obj.status === 'present'
      && obj.mother_id != null && obj.mother_id !== '' && !!obj.birth;
  }
  function normalizeMembers(raw) {
    var src = raw;
    if (typeof src === 'string') { try { src = JSON.parse(src || '[]'); } catch (e) { src = []; } }
    if (!Array.isArray(src)) return [];
    return src.filter(function (m) { return m && m.id && String(m.name || '').trim(); }).map(function (m) {
      var role0 = ['supervisor','shepherd'].indexOf(m.role) >= 0 ? m.role : (m.role === 'admin' ? 'supervisor' : 'shepherd');
      var perms = (m.perms && typeof m.perms === 'object') ? m.perms
        : (role0 === 'supervisor' ? { view: true, add: true, edit: true, delete: true, admin: true } : {});
      return {
        id: String(m.id), name: String(m.name).trim().slice(0, 80),
        lang: role0 === 'shepherd' ? (isShepherdLang(m.lang) ? m.lang : 'bn') : 'ar',
        role: role0,
        is_active: m.is_active !== false, pin_hash: String(m.pin_hash || '').slice(0,128),
        perms: role0 === 'shepherd'
          ? { view: true, add_newborn: true, notes: true, message: true, add: false, edit: false, delete: false, admin: false }
          : {
            view: perms.view !== false, add: !!perms.add, edit: !!perms.edit,
            delete: !!perms.delete, admin: !!perms.admin,
            add_newborn: !!perms.add, notes: !!perms.edit, message: true
          }
      };
    });
  }
  function menuVisibility(localRole, liveRole) {
    var manager = localRole === 'owner' || localRole === 'supervisor' || liveRole === 'owner' || liveRole === 'supervisor';
    return { manager: manager, quick: manager, settings: manager, shepherdLimited: !manager };
  }
  function memberCan(member, act) {
    if (!member || member.is_active === false) return false;
    if (member.role === 'owner') return true;
    if (member.role === 'supervisor') return act !== 'owner' && !!(member.perms && member.perms[act]);
    if (member.role === 'shepherd') return act === 'view' || act === 'add_newborn' || act === 'notes' || act === 'message';
    return false;
  }
  function normalizeApprovals(raw) {
    var src = raw;
    if (typeof src === 'string') { try { src = JSON.parse(src || '[]'); } catch (e) { src = []; } }
    if (!Array.isArray(src)) return [];
    return src.filter(function (r) { return r && r.id && r.key && r.action; }).slice(-1000);
  }
  function normalizeMessages(raw) {
    var src = raw;
    if (typeof src === 'string') { try { src = JSON.parse(src || '[]'); } catch (e) { src = []; } }
    if (!Array.isArray(src)) return [];
    return src.filter(function (m) { return m && m.id && m.from_id && m.to_id && String(m.text || '').trim(); }).slice(-1000).map(function (m) {
      return { id: String(m.id), from_id: String(m.from_id), to_id: String(m.to_id),
        text: String(m.text).slice(0, 2000), translated: String(m.translated || '').slice(0, 2000),
        from_lang: isShepherdLang(m.from_lang) ? m.from_lang : 'ar', to_lang: isShepherdLang(m.to_lang) ? m.to_lang : 'ar',
        was_translated: !!m.was_translated, at: String(m.at || '') };
    });
  }

  /* فلترة قائمة الحلال — أبعاد مستقلة لا خلط بينها (قرار مالك 2026-12-27
     بعد لقطتي شرائح المصدر/الجنس): داخل البعد الواحد اختيار متعدد بمعنى
     «أو» (مصدر: إنتاج أو مشترى)، وبين الأبعاد بمعنى «و» (مشترى وذكر).
     المصدر قيمه born/purchased/gift/unknown فقط، و«معدّ للبيع» غرض
     مستقل saleOnly لا قيمة مصدر، فلا يختفي مشترى معدّ للبيع من فلتر
     المشترى ولا تتضخم أعداد المصدر بتداخل الغرض. فارغة = الكل.
     توافق قديم: sourceSel=['sale'] وحدها تعني saleOnly، ووجود sale مع
     قيم أخرى كان إباحة لا قيداً فيُتجاهل. */
  var SOURCE_VALUES = ['born', 'purchased', 'gift', 'unknown'];
  var SEX_VALUES = ['male', 'female'];
  function normalizeFilterSelection(sel, values) {
    var out = (values || []).filter(function (v) { return (sel || []).indexOf(v) >= 0; });
    // اختيار كل القيم هو «الكل» نفسه؛ تمثيل واحد فقط (فارغة) حتى لا
    // تظهر كل الشرائح مختارة و«الكل» غير مختارة في آن واحد.
    return out.length === (values || []).length ? [] : out;
  }
  function animalMatchesFilters(a, opts, inHerdCount) {
    opts = opts || {};
    if (!a || a.status !== 'present') return false;
    if (opts.type && a.type !== opts.type) return false;
    var rawSrc = opts.sourceSel || [];
    var saleOnly = !!opts.saleOnly || (rawSrc.length === 1 && rawSrc[0] === 'sale');
    var src = normalizeFilterSelection(rawSrc, SOURCE_VALUES);
    if (src.length && src.indexOf(a.source === 'born' ? 'born' : a.source === 'purchased' ? 'purchased' : a.source === 'gift' ? 'gift' : 'unknown') < 0) return false;
    if (saleOnly && !isForSale(a, opts.pens)) return false;
    var sex = normalizeFilterSelection(opts.sexSel, SEX_VALUES);
    if (sex.length && sex.indexOf(a.sex) < 0) return false;
    // ملاحظة: لا إخفاء للذكور هنا — «الكل» (مصفوفة فارغة) يعني الكل فعلاً،
    // وخيارا احتساب الذكور/الفحول يؤثران في العدّ (inHerdCount) لا في الظهور.
    var counted = inHerdCount ? !!inHerdCount(a) : true;
    if (opts.onlyRealNewborn && !(opts.isNewborn ? opts.isNewborn(a) : (a.source === 'born' && !counted))) return false;
    if (opts.onlyCounted && !counted) return false;
    // طلب المواليد من الرئيسية يتجاوز إخفاء غير المحتسَبة، وإلا طلعت القائمة فارغة
    if (!opts.onlyRealNewborn && opts.showUncounted === false && !counted) return false;
    var validPen = a.pen_id != null && !isSalePenDef(penDefOf(a, opts.pens)) && (!opts.validPenIds || opts.validPenIds.indexOf(Number(a.pen_id)) >= 0);
    if (opts.noPenOnly && validPen) return false;
    if (opts.unnumberedOnly && String(a.code || '').trim()) return false;
    if (opts.codeSearch && normalizeAnimalCode(a.code).indexOf(normalizeAnimalCode(opts.codeSearch)) < 0 && normalizeSearch(a.name).indexOf(normalizeSearch(opts.codeSearch)) < 0) return false;
    if (opts.penId !== undefined && opts.penId !== null && opts.penId !== '') {
      // فلتر حظيرة مفصول بالنوع: «نوع|حظيرة» أو «نوع|none» فلا تجمع حظيرة إبل مع ماعز
      var penSel = String(opts.penId), penType = '';
      if (penSel.indexOf('|') >= 0) { var pp = penSel.split('|'); penType = pp[0]; penSel = pp.slice(1).join('|'); }
      if (penType && a.type !== penType) return false;
      if (penSel === 'none') { if (validPen) return false; }
      else {
        var penIds = opts.penIds && opts.penIds.length ? opts.penIds.map(Number) : [Number(penSel)];
        if (!validPen || penIds.indexOf(Number(a.pen_id)) < 0) return false;
      }
    }
    // الإنتاج عندي بدون المشترى: كل مولودة عند المالك موجودة، محتسبة عضو حظيرة أو تتبع أمها
    if (opts.productionOnly && sourceKind(a) !== 'production') return false;
    return true;
  }
  function filterAnimals(arr, opts, inHerdCount) {
    return (arr || []).filter(function (a) { return animalMatchesFilters(a, opts, inHerdCount); });
  }
  // عدّ واجهات (facet) من تعريف الفلترة نفسه: عدد الشريحة هو عدد فئتها
  // ضمن بقية الأبعاد، لا نتيجة تبديلها. كان العدد نتيجة التبديل فظهرت
  // الأنثى 19 قبل اختيارها و1 بعده والمشترى 11 ثم 48، وهو مضلّل: الشريحة
  // المختارة كانت تعرض ما يحدث عند إلغائها. الآن أنثى ضمن مشترى = 18
  // قبل الاختيار وبعده، والظاهر وحده يزيد 1 إلى 19 عند إضافتها.
  function filterCount(arr, opts, patch, inHerdCount) {
    var next = {};
    Object.keys(opts || {}).forEach(function (k) { next[k] = opts[k]; });
    Object.keys(patch || {}).forEach(function (k) { next[k] = patch[k]; });
    return filterAnimals(arr, next, inHerdCount).length;
  }
  // عدد شريحة واحدة: قيمة واحدة من بُعدها مع بقية الأبعاد كما هي.
  // dimension: 'source' | 'sex'، وvalue فارغة تعني «الكل» في ذلك البعد.
  function filterFacetCount(arr, opts, dimension, value, inHerdCount) {
    var patch = dimension === 'sex' ? { sexSel: value ? [value] : [] }
      : { sourceSel: value ? [value] : [] };
    return filterCount(arr, opts, patch, inHerdCount);
  }

  /* طلب لمرة واحدة من بطاقات الرئيسية: يصفّر كل فلتر محفوظ متعارض حتى يطابق
     عدد القائمة رقم البطاقة. req: {kind:'newborn', sex:'male'|'female'|'all'} | {kind:'counted'} */
  function applyPendingAnimalRequest(state, req) {
    var s = {
      type: '', sourceSel: [], sexSel: [], saleOnly: false, noPenOnly: false, productionOnly: false, penId: '', unnumberedOnly: false, codeSearch: '',
    };
    if (req && req.kind === 'present') {
      return { state: s, onlyRealNewborn: false, onlyCounted: false };
    }
    if (req && req.kind === 'sale') {
      s.saleOnly = true;
      return { state: s, onlyRealNewborn: false, onlyCounted: false };
    }
    if (req && req.kind === 'newborn') {
      // الغرض بُعد مستقل، فمولودة معدّة للبيع تبقى في المواليد بلا حيلة sale
      s.sourceSel = ['born'];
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
  /* فصل كامل للأنواع والحظائر بقرار المالك 2026-12-27: كل نوع قسم مستقل
     بحظائره وموجوده ومحتسبه وخارجه مفصلاً بالحالة، ولا حظيرة نوع تحت نوع آخر.
     الحظيرة تظهر تحت نوع البهائم الموجودة فيها فعلاً فقط وبعدد ذلك النوع وحده،
     ولو اشترك نوعان في حظيرة واحدة ظهرت في قسم كل نوع بعدده وحده. الإجمالي
     العام وحده يجمع بعد التفصيل. القسم/السطر الفارغ لا يظهر. */
  function speciesBreakdown(arr, types, pens, countedFn, followingFn) {
    var typeDefs = (types || []).slice();
    var seen = {};
    typeDefs.forEach(function (t) { seen[t.k] = true; });
    (arr || []).forEach(function (a) {
      var k = (a && a.type) || '';
      if (!seen[k]) { seen[k] = true; typeDefs.push({ k: k, ar: k || 'غير محدّد النوع' }); }
    });
    var penById = {};
    (pens || []).forEach(function (p) { if (p && p.id != null) penById[String(p.id)] = p; });
    var sections = [];
    typeDefs.forEach(function (t) {
      var items = (arr || []).filter(function (a) { return a && ((a.type || '') === t.k); });
      if (!items.length) return;
      var present = items.filter(function (a) { return a.status === 'present'; });
      var counted = countedFn ? present.filter(function (a) { return countedFn(a); }) : [];
      var following = followingFn ? present.filter(function (a) { return followingFn(a); }) : [];
      var byStatus = {};
      EXIT_STATUSES.forEach(function (s) {
        var list = items.filter(function (a) { return a.status === s; });
        if (list.length) byStatus[s] = list;
      });
      var penGroups = {}, penOrder = [];
      present.forEach(function (a) {
        var key = a.pen_id == null || a.pen_id === '' || isSalePenDef(penById[String(a.pen_id)]) ? 'none' : String(a.pen_id);
        if (!penGroups[key]) {
          var def = key === 'none' ? null : penById[key];
          penGroups[key] = { penId: key === 'none' ? null : a.pen_id,
            penName: key === 'none' ? 'بدون حظيرة' : (def ? def.name : 'حظيرة محذوفة'),
            penType: def ? (def.type || '') : '',
            mismatch: !!(def && def.type && def.type !== t.k), items: [] };
          penOrder.push(key);
        }
        penGroups[key].items.push(a);
      });
      penOrder.forEach(function (k) {
        var pg = penGroups[k];
        pg.counted = countedFn ? pg.items.filter(function (a) { return countedFn(a); }) : [];
        pg.following = followingFn ? pg.items.filter(function (a) { return followingFn(a); }) : [];
        pg.other = pg.items.filter(function (a) { return pg.counted.indexOf(a) < 0 && pg.following.indexOf(a) < 0; });
      });
      var penList = penOrder.map(function (k) { return penGroups[k]; }).sort(function (x, y) {
        if ((x.penId == null) !== (y.penId == null)) return x.penId == null ? 1 : -1;
        return String(x.penName).localeCompare(String(y.penName), 'ar');
      });
      sections.push({ type: t.k, label: t.ar || t.k || 'غير محدّد النوع', items: items,
        total: items.length, present: present, counted: counted,
        uncounted: present.filter(function (a) { return counted.indexOf(a) < 0; }),
        following: following,
        other: present.filter(function (a) { return counted.indexOf(a) < 0 && following.indexOf(a) < 0; }),
        exited: items.filter(function (a) { return EXIT_STATUSES.indexOf(a.status) >= 0; }),
        byStatus: byStatus, pens: penList });
    });
    var all = arr || [];
    var presentAll = all.filter(function (a) { return a && a.status === 'present'; });
    var countedAll = countedFn ? presentAll.filter(function (a) { return countedFn(a); }) : [];
    var followingAll = followingFn ? presentAll.filter(function (a) { return followingFn(a); }) : [];
    var byStatusAll = {};
    EXIT_STATUSES.forEach(function (s) {
      var list = all.filter(function (a) { return a && a.status === s; });
      if (list.length) byStatusAll[s] = list;
    });
    return { sections: sections, total: all.length, items: all, present: presentAll,
      counted: countedAll, following: followingAll,
      other: presentAll.filter(function (a) { return countedAll.indexOf(a) < 0 && followingAll.indexOf(a) < 0; }),
      uncounted: presentAll.filter(function (a) { return countedAll.indexOf(a) < 0; }),
      exited: all.filter(function (a) { return a && EXIT_STATUSES.indexOf(a.status) >= 0; }),
      byStatus: byStatusAll };
  }
  /* إحصائيات الحظيرة من تعريف واحد للرئيسية وتفقد الحلال: موجود كله =
     بالحظيرة (محتسَب) + تابع لأمه + غير محتسَب أخرى إن وجدت، وكل قائمة
     هنا هي نفسها التي يفتحها ضغط بطاقتها وتطبعها طباعة الفلتر. */
  function herdStats(arr, types, pens, countedFn, followingFn) {
    var breakdown = speciesBreakdown(arr, types, pens, countedFn, followingFn);
    var present = breakdown.present;
    var following = breakdown.following || [];
    return {
      breakdown: breakdown, total: breakdown.total, present: present,
      counted: breakdown.counted, following: following, other: breakdown.other || [],
      exited: breakdown.exited, byStatus: breakdown.byStatus,
      forSale: present.filter(function (a) { return isForSale(a, pens); }),
      newborn: following,
      newbornMale: following.filter(function (a) { return a.sex === 'male'; }),
      newbornFemale: following.filter(function (a) { return a.sex === 'female'; }),
      sold: (breakdown.byStatus && breakdown.byStatus.sold) || [],
      dead: (breakdown.byStatus && breakdown.byStatus.dead) || []
    };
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
    animals: { code:'', name:'', type:'', sex:'', status:'present', source:'',
      birth:null, pen:'', pen_id:null, mother_id:null, father_id:null, mother_name:'',
      father_name:'', color:'', notes:'', designation:'', purpose:'', idkind:'',
      tag_color:'', tag_shape:'', tag_place:'', buy_date:null, buy_price:null, code_date:null, joined_date:null, counted:null, counted_reason:'', counted_changed_at:null, client_token:'', birth_interval_override:'',
      created_at:null, updated_at:null, sale_date:null,
      sale_price:null, dead_date:null, gift_date:null, gift_to:'', missing_date:null,
      slaughter_date:null, pen_transfer_skip:null },
    matings: { animal_id:null, date:null, sire_code:'', sire_name:'', notes:'', client_token:'', created_at:null, updated_at:null },
    pregnancies: { animal_id:null, mating_id:null, mating_date:null, gest:null,
      expected:null, status:'monitoring', confirmed:false, sonar_date:null, notes:'', client_token:'', created_at:null, updated_at:null,
      abort_date:null, abort_cause:'', abort_gest_days:null },
    births: { mother_id:null, offspring_id:null, offspring_code:'', date:null, sex:'', father_name:'',
      sire_name:'', sire_code:'', notes:'', client_token:'', birth_interval_override:'', created_at:null, updated_at:null },
    vaccineTypes: { name:'', sort:0, notes:'', created_at:null, updated_at:null, usage:'', dose:'', recommended_age:'', validity_days:null, milk_withdrawal_days:null, meat_withdrawal_days:null, species:null, source:'' },
    vaccinations: { animal_id:null, type_id:null, date:null, next_due:null, withdrawal_end:null, notes:'', client_token:'', created_at:null, updated_at:null },
    treatments: { animal_id:null, date:null, name:'', withdrawal_end:null, notes:'', client_token:'', created_at:null, updated_at:null,
      treatment_type:'', med_name:'', withdrawal_days:null, next_due:null, action:'', form:'', treats:'' },
    treatmentTypes: { name:'', sort:0, notes:'', created_at:null, updated_at:null, form:'', treats:'', dose:'', withdrawal_days:null },
    expenses: { animal_id:null, date:null, amount:0, title:'', notes:'', created_at:null, updated_at:null, kind:'', category:'', note:'', recurring:false },
    medstock: { name:'', qty:0, unit:'', expiry:null, notes:'', created_at:null, updated_at:null, low:null },
    notes: { title:'', detail:'', created_at:null, updated_at:null },
    types: { key:'', ar:'', gest:null, puberty:null, weaning:null, sort:0, created_at:null, updated_at:null },
    tips: { kind:'', title:'', detail:'', created_at:null, updated_at:null },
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
      if ((k === 'mother' || k === 'father') && typeof rec[k] === 'number'
          && Object.prototype.hasOwnProperty.call(defaults, k + '_id')) nk = k + '_id';
      if (nk !== k && !Object.prototype.hasOwnProperty.call(defaults, nk) && Object.prototype.hasOwnProperty.call(defaults, k)) nk = k;   // species في نوع التطعيم ليست type البهيمة
      if (nk !== k) report.upgraded++;
      // حقل مجهول من نسخة أحدث لا يُحذف بصمت — يُحفظ كما هو
      if (nk !== 'id' && !Object.prototype.hasOwnProperty.call(defaults, nk)) report.keptUnknownFields = (report.keptUnknownFields || 0) + 1;
      if (out[nk] === undefined) out[nk] = rec[k];
    });
    Object.keys(defaults).forEach(function (k) {
      if (out[k] === undefined) { out[k] = defaults[k]; report.addedFields++; }
    });
    if (out.sex === 'ذكر' || out.sex === 'm' || out.sex === 'M') out.sex = 'male';
    if (out.sex === 'أنثى' || out.sex === 'انثى' || out.sex === 'f' || out.sex === 'F') out.sex = 'female';
    if (out.status === true || out.status === 'موجود') out.status = 'present';
    if (out.status === false) out.status = 'dead';
    if (Object.prototype.hasOwnProperty.call(defaults, 'sale_date'))
      Object.assign(out, animalStatusPatch(out.status, out));
    return out;
  }
  function normalizeRestorePayload(p) {
    var report = { addedFields: 0, upgraded: 0, skipped: 0, droppedFields: 0, duplicateIds: 0, missingIds: 0 };
    if (!p || !Array.isArray(p.animals)) return { payload: null, report: report };
    var out = {};
    Object.keys(p).forEach(function (k) { out[k] = p[k]; });
    Object.keys(RESTORE_DEFAULTS).forEach(function (key) {
      if (!Array.isArray(p[key])) { if (key !== 'animals') delete out[key]; return; }
      var seenIds = {};
      out[key] = p[key].filter(function (r) {
        if (!r || typeof r !== 'object') { report.skipped++; return false; }
        return true;
      }).map(function (r, idx) {
        var rec = normalizeRestoreRecord(r, RESTORE_DEFAULTS[key], report);
        if (rec.id == null || rec.id === '') { rec.id = -1000000 - idx; report.missingIds++; }
        else if (seenIds[String(rec.id)]) { report.duplicateIds++; rec.id = -2000000 - idx; }
        seenIds[String(rec.id)] = true;
        return rec;
      });
    });
    if (!out.settings || typeof out.settings !== 'object') out.settings = {};
    // حقول إعدادات/نت جديدة غائبة من نسخة قديمة تُضاف بصمت بقيم آمنة:
    // نسخة الإنترنت مخفية وملغاة التنشيط، ولا أعضاء/رسائل/طلبات مفترضة.
    var settingDefaults = {
      mrahi_internet_version_visible: '0',
      mrahi_members_local: '[]', mrahi_current_member: 'owner',
      mrahi_messages_local: '[]', mrahi_approval_requests: '[]',
      mrahi_text_overrides_bn: '{}', mrahi_edit_unlock_permanent: '0'
    };
    Object.keys(settingDefaults).forEach(function (k) {
      if (typeof out.settings[k] !== 'string') { out.settings[k] = settingDefaults[k]; report.addedFields++; }
    });
    report.counts = restoreCounts(out);
    return { payload: out, report: report };
  }

  // ترحيل بيانات جهاز قديمة عند أول فتح فوق نسخة أقدم: إضافة الحقول
  // الناقصة (الرقم وغيره) فارغة/آمنة وترقية الأسماء القديمة، مع حفظ
  // الحقول المجهولة والسجلات كما هي عدداً وهوية؛ لا حذف ولا اختراع قيم.
  var LOCAL_SCHEMA_VERSION = 1;
  function migrateLocalTables(input) {
    var src = (input && typeof input === 'object') ? input : {};
    var report = { addedFields: 0, upgraded: 0, keptUnknownFields: 0, changedRecords: 0,
      countsBefore: {}, countsAfter: {}, totalBefore: 0, totalAfter: 0 };
    var out = {};
    Object.keys(src).forEach(function (k) { out[k] = src[k]; });
    Object.keys(RESTORE_DEFAULTS).forEach(function (key) {
      if (!Array.isArray(src[key])) return;
      report.countsBefore[key] = src[key].length;
      report.totalBefore += src[key].length;
      out[key] = src[key].map(function (r) {
        if (!r || typeof r !== 'object') return r;
        var before = JSON.stringify(r);
        var rec = normalizeRestoreRecord(r, RESTORE_DEFAULTS[key], report);
        if (JSON.stringify(rec) !== before) report.changedRecords++;
        return rec;
      });
      report.countsAfter[key] = out[key].length;
      report.totalAfter += out[key].length;
    });
    report.ok = report.totalBefore === report.totalAfter;
    return { tables: out, report: report };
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
    var out = [], seen = {};
    (cats || []).forEach(function (c) {
      (c.items || []).forEach(function (it) {
        var hay = normalizeSearch(it[0] + ' ' + c.title + ' ' + (it[2] || ''));
        if (words.every(function (w) { return hay.indexOf(w) >= 0; }) && !seen[it[1]]) { seen[it[1]] = 1; out.push([it[0], it[1], c.title, c.key || '']); }
      });
    });
    return out;
  }

  // حالة طيّ أقسام القوائم: المحفوظ صريح يغلب، وإلا الافتراضي (أول قسم مفتوح)
  function menuSectionOpen(state, id, defaultOpen) {
    if (state && typeof state[id] === 'boolean') return state[id];
    return !!defaultOpen;
  }
  function toggleMenuSection(state, id, defaultOpen) {
    var next = {};
    Object.keys(state || {}).forEach(function (k) { next[k] = state[k]; });
    next[id] = !menuSectionOpen(state, id, defaultOpen);
    return next;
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


  /* طباعة الفلتر بقرار المالك 2026-12-27: كل بهيمة سطر واحد مختصر فقط،
     قسمان «مرقّمة (العدد)» و«غير مرقّمة (العدد)» إن وُجدا ولا عنوان فارغ،
     وداخل كل قسم الترتيب حسب العمر ثم الأم. اتجاه العمر من شريط الترتيب:
     asc الأصغر أولاً وdesc الأكبر أولاً، وبلا تاريخ ميلاد آخر القسم في الاتجاهين،
     ثم رقم الأم مطبّعاً عربياً/لاتينياً وبلا أم آخراً. لا مصدر ولا شرح احتساب
     ولا إنجاب في سطر الطباعة؛ التفاصيل في بطاقة البهيمة. */
  function filterPrintRow(a, mother, age, sexOf, statusOf, placeOf, alert, meta) {
    var code = String((a && a.code) || '').trim();
    var motherText = mother ? String(mother.code || mother.name || '').trim() : String((a && a.mother_name) || '').trim();
    var place = a && a.status === 'present' ? (placeOf ? placeOf(a) : '') : (statusOf && a ? statusOf(a) : '');
    // في سطر الطباعة «تابع» وحدها كما مثال المالك، والأم مذكورة قبلها؛ بلا أم تُكتب كاملة
    if (place === 'تابعة لأمها' || place === 'تابع لأمه') place = motherText ? 'تابع' : place;
    return {
      id: a && a.id, numbered: !!code, code: code, name: String((a && a.name) || '').trim(),
      sex: sexOf && a ? sexOf(a) : '', mother: motherText, place: place || '',
      age: age || '', birth: (a && a.birth) || '', alert: alert || '',
      status: (a && a.status) || '', exitDate: exitDateOf(a), exitAgeMonths: exitAgeMonths(a),
      type: (a && a.type) || '', typeLabel: (meta && meta.typeLabel) || '',
      typeOrder: meta && meta.typeOrder != null ? meta.typeOrder : 999,
      penName: (meta && meta.penName) || '', statusLabel: statusOf && a ? statusOf(a) : ''
    };
  }
  function motherPrintKey(text) {
    var t = asciiDigits(text).trim();
    var m = t.match(/(\d+)/);
    return { num: m ? parseInt(m[1], 10) : null, text: t.toLowerCase() };
  }
  function compareFilterPrintRows(x, y, dir) {
    // الخارج يرتب بعمره المتوقف عند الخروج، والحاضر بعمره الجاري من الميلاد
    var ex = x && x.exitAgeMonths, ey = y && y.exitAgeMonths;
    if (ex != null && ey != null && ex !== ey) return dir === 'asc' ? ex - ey : ey - ex;
    if ((ex != null) !== (ey != null)) return ex != null ? -1 : 1;
    var tx = birthTime(x), ty = birthTime(y);
    if (tx != null && ty != null && tx !== ty) return dir === 'asc' ? ty - tx : tx - ty;
    if (tx == null && ty != null) return 1;
    if (tx != null && ty == null) return -1;
    var mx = motherPrintKey(x && x.mother), my = motherPrintKey(y && y.mother);
    if (mx.num != null && my.num != null && mx.num !== my.num) return mx.num - my.num;
    if (mx.num == null && my.num != null) return 1;
    if (mx.num != null && my.num == null) return -1;
    if (mx.text !== my.text) {
      if (!mx.text) return 1;
      if (!my.text) return -1;
      return mx.text.localeCompare(my.text, 'ar', { numeric: true });
    }
    var cx = codeNumOf(x), cy = codeNumOf(y);
    if (cx != null && cy != null && cx !== cy) return cx - cy;
    return idOf(x) - idOf(y);
  }
  function filterPrintSections(rows, dir) {
    /* فصل كامل: نوع ← حظيرة (للموجود) أو حالة خروج (للخارج) ← مرقّمة/غير مرقّمة،
       وداخل كل قسم العمر ثم الأم. بلا بيانات نوع/حظيرة يبقى قسما مرقّمة وحدهما. */
    var cmp = function (x, y) { return compareFilterPrintRows(x, y, dir === 'asc' ? 'asc' : 'desc'); };
    var groups = {}, order = [];
    (rows || []).forEach(function (r) {
      if (!r) return;
      var exited = r.status && r.status !== 'present';
      var sub = exited ? (r.statusLabel || r.status) : (r.penName || '');
      var key = [r.type || '', r.typeLabel || '', exited ? 'x' : 'p', sub].join('|');
      if (!groups[key]) {
        groups[key] = { type: r.type || '', typeLabel: r.typeLabel || '',
          typeOrder: r.typeOrder != null ? r.typeOrder : 999,
          exited: !!exited, sub: sub, numbered: [], unnumbered: [] };
        order.push(key);
      }
      (r.numbered ? groups[key].numbered : groups[key].unnumbered).push(r);
    });
    var list = order.map(function (k) { return groups[k]; }).sort(function (x, y) {
      if (x.typeOrder !== y.typeOrder) return x.typeOrder - y.typeOrder;
      if (x.typeLabel !== y.typeLabel) return String(x.typeLabel).localeCompare(String(y.typeLabel), 'ar');
      if (x.exited !== y.exited) return x.exited ? 1 : -1;
      if (x.exited && y.exited) {
        var labels = { sold: 'مباعة', dead: 'نافقة', given: 'اهداء', missing: 'مفقودة', slaughtered: 'ذُبحت (استهلاك)' };
        var orderOf = function (sub) {
          for (var i = 0; i < EXIT_STATUSES.length; i++)
            if (sub === EXIT_STATUSES[i] || sub === labels[EXIT_STATUSES[i]] || (EXIT_STATUSES[i] === 'slaughtered' && sub === 'مذبوحة')) return i;
          return 99;
        };
        if (orderOf(x.sub) !== orderOf(y.sub)) return orderOf(x.sub) - orderOf(y.sub);
      }
      if (!x.sub !== !y.sub) return x.sub ? -1 : 1;
      return String(x.sub).localeCompare(String(y.sub), 'ar');
    });
    var sections = [];
    list.forEach(function (g) {
      [['مرقّمة', g.numbered], ['غير مرقّمة', g.unnumbered]].forEach(function (pair) {
        if (!pair[1].length) return;
        pair[1].sort(cmp);
        var parts = [];
        if (g.typeLabel) parts.push(g.typeLabel);
        if (g.sub) parts.push(g.exited ? g.sub : '🏠 ' + g.sub);
        parts.push(pair[0]);
        sections.push({ label: parts.join(' • '), type: g.type, sub: g.sub, rows: pair[1] });
      });
    });
    return sections;
  }
  function filterPrintLine(r, index) {
    var parts = [];
    if (r.numbered) parts.push(r.code);
    else if (r.name) parts.push(r.name);
    if (r.sex) parts.push(r.sex);
    if (r.mother) parts.push('الأم: ' + r.mother);
    if (r.place) parts.push(r.place);
    if (r.age) parts.push(r.age);
    return (index + 1) + '. ' + parts.join(' ');
  }
  // توافق خلفي لنداءات قديمة: تفصيل مختصر بلا إنجاب ولا مصدر ولا شرح احتساب
  function filterPrintDetail(a, animals, mother, age, sexOf, statusOf, index, placeOf) {
    var r = filterPrintRow(a, mother, age, sexOf, statusOf, placeOf, '');
    var fields = [];
    if (r.sex) fields.push(['الجنس', r.sex]);
    if (r.mother) fields.push(['الأم', r.mother]);
    if (r.place) fields.push(['الحالة', r.place]);
    if (r.age) fields.push(['العمر', r.age]);
    return fields;
  }

  // طباعة نتائج فلتر TXT/PDF وعرض النص والمشاركة من تعريف واحد
  function filterPrintText(title, filterDesc, rows, dateText, ageDir) {
    rows = rows || [];
    var asc = ageDir === 'asc';
    var lines = ['حلالي — ' + (title || 'نتائج الفلتر')];
    if (filterDesc) lines.push('الفلتر: ' + filterDesc);
    lines.push('العدد: ' + rows.length + (dateText ? ' • التاريخ: ' + dateText : ''));
    lines.push('الترتيب داخل القسم: العمر ' + (asc ? 'تصاعدي (الأصغر أولاً)' : 'تنازلي (الأكبر أولاً)') + ' ثم الأم');
    filterPrintSections(rows, asc ? 'asc' : 'desc').forEach(function (section) {
      lines.push('');
      lines.push(section.label + ' (' + section.rows.length + ')');
      section.rows.forEach(function (r, i) {
        lines.push(filterPrintLine(r, i));
        if (r.alert) lines.push('   ⚠️ ' + r.alert);
      });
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
        ((normalizeAnimalCode(a.code) && normalizeAnimalCode(a.code) === normalizeAnimalCode(t)) ||
         (normalizeSearch(a.name) && normalizeSearch(a.name) === normalizeSearch(text)));
    });
    return hits.length === 1 ? hits[0] : null;
  }

  /* ===== العلاقات المركزية: تعريف واحد للأم/الأب/الإنتاج في كل الشاشات =====
     الربط المباشر mother_id/father_id يقدَّم إن كان من نفس النوع والجنس الصحيح،
     وإلا فمطابقة نصّية فريدة (رقم مطبّع أو اسم) من نفس النوع والجنس فقط.
     التشابه أو اختلاف النوع = لا رابط ولا عدّ، حتى لا يختلط إنتاج فحلين/نوعين. */
  function parentAnimalOf(child, animals, role) {
    if (!child) return null;
    var sex = role === 'mother' ? 'female' : 'male';
    var directId = role === 'mother' ? child.mother_id : child.father_id;
    var list = animals || [];
    if (directId != null && directId !== '') {
      var direct = list.find(function (a) { return a && Number(a.id) === Number(directId); });
      if (direct && Number(direct.id) !== Number(child.id) && (!direct.type || !child.type || direct.type === child.type) && (!direct.sex || direct.sex === sex)) return direct;
    }
    var text = role === 'mother' ? child.mother_name : child.father_name;
    var pool = list.filter(function (a) { return Number(a && a.id) !== Number(child.id); });
    var hit = uniqueAnimalByText(pool, text, sex, child.type);
    if (!hit && text && String(text).indexOf(' - ') >= 0) {
      // صيغة قديمة من اختيار الفحل: «رقم - اسم» — جرّب كل جزء وحده بمطابقة فريدة
      var parts = String(text).split(' - ').map(function (x) { return x.trim(); }).filter(Boolean);
      for (var i = 0; i < parts.length && !hit; i++) hit = uniqueAnimalByText(pool, parts[i], sex, child.type);
    }
    return hit || null;
  }
  function relationIndex(animals) {
    var list = animals || [];
    var motherByChild = {}, fatherByChild = {}, offspringByParent = {}, counts = {};
    list.forEach(function (child) {
      var m = parentAnimalOf(child, list, 'mother');
      var f = parentAnimalOf(child, list, 'father');
      if (m) { motherByChild[child.id] = m; (offspringByParent[m.id] = offspringByParent[m.id] || []).push(child); }
      if (f && (!m || Number(f.id) !== Number(m.id))) { fatherByChild[child.id] = f; (offspringByParent[f.id] = offspringByParent[f.id] || []).push(child); }
    });
    Object.keys(offspringByParent).forEach(function (id) {
      offspringByParent[id].sort(function (x, y) {
        return String(x.birth || '').localeCompare(String(y.birth || '')) || (idOf(x) - idOf(y));
      });
      counts[id] = offspringByParent[id].length;
    });
    return { motherByChild: motherByChild, fatherByChild: fatherByChild,
      offspringByParent: offspringByParent, counts: counts };
  }
  function offspringOf(parent, animals, index) {
    if (!parent) return [];
    var idx = index || relationIndex(animals);
    return (idx.offspringByParent[parent.id] || []).slice();
  }
  /* ملخص إنجاب مركزي واحد: قائمة الإنجاب وكفاءته وعدد الولادات وإجمالي
     المواليد والمشاركة/الطباعة كلها من العلاقات نفسها، فلا عدد بلا قائمة
     ولا قائمة تختلف عن العدد. الترتيب: الأحدث ولادة أولاً، والتوائم
     (نفس تاريخ الولادة) متجاورة بترتيب سجلها، وبلا تاريخ ميلاد آخر القائمة. */
  function offspringSummary(parent, animals, index) {
    var list = offspringOf(parent, animals, index).sort(function (x, y) {
      var bx = String(x.birth || ''), by = String(y.birth || '');
      if (!!bx !== !!by) return bx ? -1 : 1;
      return by.localeCompare(bx) || (idOf(x) - idOf(y));
    });
    var birthDates = [];
    list.forEach(function (o) { if (o.birth && birthDates.indexOf(o.birth) < 0) birthDates.push(o.birth); });
    birthDates.sort();
    return {
      list: list, total: list.length, parities: birthDates.length, birthDates: birthDates,
      lastBirth: birthDates.length ? birthDates[birthDates.length - 1] : null,
      numbered: list.filter(function (o) { return String(o.code || '').trim(); }),
      unnumbered: list.filter(function (o) { return !String(o.code || '').trim(); }),
    };
  }
  function sireTextMatches(text, sire) {
    var t = String(text || '').trim(); if (!t || !sire) return false;
    var parts = [t].concat(t.indexOf(' - ') >= 0 ? t.split(' - ').map(function (x) { return x.trim(); }) : []);
    return parts.some(function (part) {
      return (normalizeAnimalCode(sire.code) && normalizeAnimalCode(sire.code) === normalizeAnimalCode(part)) ||
        (normalizeSearch(sire.name) && normalizeSearch(sire.name) === normalizeSearch(part));
    });
  }
  // نتاج فحل خارجي: نفس نوع المولود فقط، ولا يُنسب له مولود حُسم أبوه داخلياً،
  // ولا عند تشابهه مع فحل داخلي/خارجي آخر من نفس النوع.
  function externalSireOffspring(sire, animals, externalSires) {
    if (!sire || !sire.type) return [];
    var ext = (externalSires || []).filter(function (s) { return s && s.type === sire.type; });
    return (animals || []).filter(function (child) {
      if (!child || child.type !== sire.type || !sireTextMatches(child.father_name, sire)) return false;
      if (parentAnimalOf(child, animals, 'father')) return false;
      var internalHits = (animals || []).filter(function (a) {
        return a && a.sex === 'male' && a.type === child.type && sireTextMatches(child.father_name, a);
      });
      if (internalHits.length) return false;
      var extHits = ext.filter(function (s) { return sireTextMatches(child.father_name, s); });
      return extHits.length === 1 && String(extHits[0].id) === String(sire.id);
    });
  }
  function isUnnumbered(a) { return !String((a && a.code) || '').trim(); }
  function toggleSelection(sel, value) {
    var out = (sel || []).slice(); var i = out.indexOf(value);
    if (i >= 0) out.splice(i, 1); else out.push(value);
    return out;
  }
  function penDescendantIds(pens, penId) {
    var out = [], seen = {}, queue = [Number(penId)];
    while (queue.length) {
      var id = queue.shift();
      if (seen[id]) continue; seen[id] = true; out.push(id);
      (pens || []).forEach(function (p) { if (p && Number(p.parentId) === id) queue.push(Number(p.id)); });
    }
    return out;
  }
  function animalInPen(a, penId, pens) {
    if (!a || a.pen_id == null) return false;
    if (isSalePenDef(penDefOf(a, pens))) return false;
    var valid = (pens || []).some(function (p) { return p && Number(p.id) === Number(a.pen_id); });
    if (!valid) return false;
    return penDescendantIds(pens, penId).indexOf(Number(a.pen_id)) >= 0;
  }
  // أفراد الحظيرة من تعريف واحد: كل موجودة فيها (وفروعها) بلا فلتر مصدر/غرض لاصق،
  // مصنفة بالحظيرة/تابع لأمه/خارج العدد — الراجع من بيع يندمج فوراً ولا يختفي.
  function penMembers(arr, penId, pens, countedFn) {
    var items = (arr || []).filter(function (a) { return a && a.status === 'present' && animalInPen(a, penId, pens); });
    var counted = countedFn ? items.filter(function (a) { return countedFn(a); }) : [];
    var following = countedFn ? items.filter(function (a) { return isFollowingMother(a, countedFn); }) : [];
    var other = items.filter(function (a) { return counted.indexOf(a) < 0 && following.indexOf(a) < 0; });
    return { items: items, counted: counted, following: following, other: other, total: items.length };
  }

  // تطبيع الرقم للمقارنة: أرقام عربية/لاتينية واحدة، وبلا أصفار بادئة (٠١٠٠ = 100)
  function normalizeAnimalCode(code) {
    var c = asciiDigits(code).trim().toLowerCase();
    if (/^\d+$/.test(c)) c = c.replace(/^0+(?=\d)/, '');
    return c;
  }
  // مفتاح التعارض: الرقم + شكل الرقم + لون الرقم — نفس الرقم بشكل أو لون مختلف مسموح،
  // وبنفس الثلاثة تعارض. مكان الرقم (طوق رقبة/أذن) وصفٌ يُعرض ولا يدخل المفتاح بقرار المالك.
  function normalizeIdCandidate(a) {
    var out = Object.assign({}, a || {});
    var kind = String(out.idkind || 'number').trim() || 'number';
    out.idkind = kind;
    if (kind === 'tag') out.tag_color = '';
    if (kind === 'name' || kind === 'chip') { out.tag_color = ''; out.tag_shape = ''; out.tag_place = ''; }
    if (kind === 'none') { out.code = ''; out.tag_color = ''; out.tag_shape = ''; out.tag_place = ''; }
    return out;
  }
  function codeColorKey(a) {
    var n = normalizeIdCandidate(a);
    var c = normalizeAnimalCode(n.code);
    if (!c) return '';
    return n.idkind + '|' + c + '|' + String(n.tag_shape || '').trim() + '|' + String(n.tag_color || '').trim();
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
  // وتاريخ انضمامها للحظيرة الصريح (joined_date) وإلا تاريخ الشراء للمشترى،
  // وللمولودة تاريخ بلوغ عمر الاحتساب/البلوغ (birth + عمر النوع)، وإلا تاريخ إدخالها.
  // kind يوضح مصدر كل تاريخ للواجهة حتى لا يُعرض المشتق كأنه مسجل.
  function conflictDates(a, matureMonths) {
    a = a || {};
    var entry = a.created_at ? asciiDigits(a.created_at).slice(0, 10) : null;
    var codeDate = a.code_date ? asciiDigits(a.code_date).slice(0, 10) : entry;
    var joined = null, joinedKind = '';
    if (a.joined_date) { joined = asciiDigits(a.joined_date).slice(0, 10); joinedKind = 'recorded'; }
    else if (a.source === 'purchased' && a.buy_date) { joined = asciiDigits(a.buy_date).slice(0, 10); joinedKind = 'buy'; }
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

  // مهلة محددة لأي حفظ: لا انتظار بلا نهاية ولا فشل صامت. انتهاء المهلة لا يلغي
  // العملية الأصلية، لذا إعادة المحاولة تعتمد على client_token نفسه لمنع التكرار.
  function withTimeout(promise, ms, label) {
    var limit = Number(ms) > 0 ? Number(ms) : 12000;
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return; done = true;
        var e = new Error((label || 'الحفظ') + ' تأخر أكثر من ' + Math.round(limit / 1000) + ' ثانية ولم يثبت اكتماله');
        e.code = 'save-timeout'; e.timeout = true; reject(e);
      }, limit);
      Promise.resolve(promise).then(function (v) {
        if (done) return; done = true; clearTimeout(timer); resolve(v);
      }, function (e) {
        if (done) return; done = true; clearTimeout(timer); reject(e);
      });
    });
  }
  // أقل فارق معقول بين ولادتين: مدة حمل النوع ناقص سماح 30 يوماً (ماعز/غنم 150-30=120 يوماً ≈ 4 شهور).
  // توائم اليوم نفسه فارقها 0 ولا تنبيه عليها. النتيجة تنبيه قابل للتجاوز، لا منع.
  function birthIntervalCheck(existingDates, newDate, gestDays) {
    var gest = Number(gestDays) > 0 ? Number(gestDays) : 150;
    var limitDays = Math.max(1, gest - 30);
    var nd = dateTimeOf(newDate); if (nd == null) return null;
    var best = null;
    (existingDates || []).forEach(function (d) {
      var t = dateTimeOf(d); if (t == null) return;
      var diff = Math.abs(Math.round((nd - t) / 86400000));
      if (diff === 0) return;
      if (!best || diff < best.diffDays) best = { previousDate: String(d).slice(0,10), diffDays: diff };
    });
    if (!best || best.diffDays >= limitDays) return null;
    return { previousDate: best.previousDate, newDate: String(newDate).slice(0,10),
      diffDays: best.diffDays, diffMonths: Math.round(best.diffDays / 30.4 * 10) / 10,
      limitDays: limitDays, gestDays: gest };
  }
  function saveErrorMessage(e) {
    var msg = String((e && e.message) || e || 'سبب غير معروف');
    if (e && e.timeout) return msg + ' — بيانات النموذج باقية، أعد المحاولة ولن يتكرر ما حُفظ';
    if (/blocked|onblocked/i.test(msg)) return 'قاعدة البيانات المحلية محجوبة بنسخة أخرى من التطبيق — أغلق النسخة الأخرى ثم أعد المحاولة، بيانات النموذج باقية';
    if (/quota|storage.*full|NS_ERROR_DOM_QUOTA/i.test(msg)) return 'مساحة تخزين الجهاز ممتلئة — حرّر مساحة ثم أعد المحاولة، بيانات النموذج باقية';
    return 'تعذّر الحفظ: ' + msg + ' — بيانات النموذج باقية، أعد المحاولة';
  }

  /* ===== تنبيهات بهيمة واحدة (زر الجرس في بطاقتها) — تعريف مركزي واحد =====
     النوع: treatment علاج / repeat_treatment تكرار علاج / other أخرى.
     التكرار: once مرة / daily يومي / weekly أسبوعي / monthly شهري / every كل عدد أيام.
     الحالة: active نشط / paused موقوف / done منتهٍ. date+time = الموعد القادم دائماً؛
     الإنجاز يقدّم الموعد بحسب التكرار أو ينهي التنبيه، فلا حاجة لحساب من تاريخ البدء. */
  var ALERT_KINDS = ['treatment', 'repeat_treatment', 'other'];
  var ALERT_REPEATS = ['once', 'daily', 'weekly', 'monthly', 'every'];
  function alertDateStr(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function normalizeAnimalAlert(r) {
    if (!r || typeof r !== 'object') return null;
    var date = asciiDigits(r.date || r.due_date || '').slice(0, 10).replace(/\//g, '-');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || dateTimeOf(date) == null) return null;
    var time = asciiDigits(r.time || '08:00').slice(0, 5);
    if (!/^\d{2}:\d{2}$/.test(time)) time = '08:00';
    var repeat = ALERT_REPEATS.indexOf(r.repeat) >= 0 ? r.repeat : 'once';
    var every = parseInt(asciiDigits(r.every_days), 10) || 0;
    if (repeat === 'every' && every < 1) every = 1;
    var end = asciiDigits(r.end_date || '').slice(0, 10).replace(/\//g, '-');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) end = '';
    var snooze = asciiDigits(r.snoozed_until || '').slice(0, 16).replace(/\//g, '-').replace(' ', 'T');
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(snooze)) snooze = '';
    return {
      id: r.id != null ? r.id : null,
      animal_id: r.animal_id != null ? Number(r.animal_id) : null,
      kind: ALERT_KINDS.indexOf(r.kind) >= 0 ? r.kind : 'other',
      title: String(r.title || '').trim(),
      note: String(r.note || '').trim(),
      date: date, time: time, repeat: repeat, every_days: repeat === 'every' ? every : null,
      end_date: end,
      status: ['active', 'paused', 'done'].indexOf(r.status) >= 0 ? r.status : (r.on === false ? 'paused' : 'active'),
      paused_by_exit: r.paused_by_exit === true,
      snoozed_until: snooze,
      last_done_at: r.last_done_at || '',
      client_token: r.client_token || '',
      created_at: r.created_at || '', updated_at: r.updated_at || '',
    };
  }
  function normalizeAnimalAlerts(list) {
    var seen = {}, out = [];
    (Array.isArray(list) ? list : []).forEach(function (r) {
      var a = normalizeAnimalAlert(r); if (!a || a.animal_id == null || isNaN(a.animal_id)) return;
      var key = a.client_token ? 't:' + a.client_token : (a.id != null ? 'i:' + a.id : '');
      if (key && seen[key]) return;   // إعادة حفظ/استعادة لا تكرر التنبيه نفسه
      if (key) seen[key] = 1;
      out.push(a);
    });
    return out;
  }
  function alertDueMs(a) {
    var n = normalizeAnimalAlert(a); if (!n) return null;
    var t = Date.parse(n.date + 'T' + n.time + ':00');
    return isNaN(t) ? null : t;
  }
  function alertEffectiveMs(a) {
    var n = normalizeAnimalAlert(a); if (!n) return null;
    if (n.snoozed_until) { var s = Date.parse(n.snoozed_until + ':00'); if (!isNaN(s)) return s; }
    return alertDueMs(n);
  }
  function alertIsDue(a, nowMs) {
    var n = normalizeAnimalAlert(a); if (!n || n.status !== 'active') return false;
    var t = alertEffectiveMs(n); return t != null && t <= (nowMs != null ? nowMs : Date.now());
  }
  function alertStepDate(a, fromDateStr) {
    var n = normalizeAnimalAlert(a); if (!n || n.repeat === 'once') return null;
    var d = new Date((fromDateStr || n.date) + 'T00:00:00'); if (isNaN(d.getTime())) return null;
    if (n.repeat === 'daily') d.setDate(d.getDate() + 1);
    else if (n.repeat === 'weekly') d.setDate(d.getDate() + 7);
    else if (n.repeat === 'every') d.setDate(d.getDate() + Math.max(1, n.every_days || 1));
    else if (n.repeat === 'monthly') {
      var day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1);
      var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, last));
    }
    var out = alertDateStr(d);
    if (n.end_date && out > n.end_date) return null;
    return out;
  }
  // إنجاز: مرة واحدة تنتهي؛ المتكرر يتقدم لموعد لاحق لوقت الإنجاز (لا مواعيد فائتة متراكمة)
  function alertAdvance(a, nowMs) {
    var n = normalizeAnimalAlert(a); if (!n) return null;
    var now = nowMs != null ? nowMs : Date.now();
    n.last_done_at = new Date(now).toISOString(); n.snoozed_until = '';
    if (n.repeat === 'once') { n.status = 'done'; return n; }
    var next = alertStepDate(n, n.date), guard = 0;
    while (next && Date.parse(next + 'T' + n.time + ':00') <= now && guard++ < 10000) next = alertStepDate(n, next);
    if (!next) { n.status = 'done'; return n; }
    n.date = next; n.status = 'active'; return n;
  }
  // مواعيد مستقبلية لجدولة إشعارات الجهاز: أول count موعداً ضمن أفق horizonDays
  function alertOccurrences(a, nowMs, count, horizonDays) {
    var n = normalizeAnimalAlert(a); if (!n || n.status !== 'active') return [];
    var now = nowMs != null ? nowMs : Date.now();
    var limit = now + (horizonDays || 180) * 86400000;
    var out = [], date = n.date, guard = 0;
    var snoozeMs = n.snoozed_until ? Date.parse(n.snoozed_until + ':00') : null;
    if (snoozeMs && !isNaN(snoozeMs) && snoozeMs > now && snoozeMs <= limit) out.push(snoozeMs);
    while (date && out.length < (count || 12) && guard++ < 10000) {
      var t = Date.parse(date + 'T' + n.time + ':00');
      if (t > limit) break;
      if (t > now && !(snoozeMs && t <= snoozeMs)) out.push(t);
      if (n.repeat === 'once') break;
      date = alertStepDate(n, date);
    }
    return out.slice(0, count || 12);
  }
  function alertRepeatLabel(a) {
    var n = normalizeAnimalAlert(a); if (!n) return '';
    if (n.repeat === 'daily') return 'يومي';
    if (n.repeat === 'weekly') return 'أسبوعي';
    if (n.repeat === 'monthly') return 'شهري';
    if (n.repeat === 'every') return 'كل ' + n.every_days + ' يوم';
    return 'مرة واحدة';
  }

  /* ===== تحديث بيانات الإنترنت (دلتا يدوية فقط) — قرار مالك 2026-12-28 =====
     قاعدة الجهاز هي الأصل، والإنترنت ناقل نسخة لا سيد عليها:
     - الخيار مغلق افتراضياً، ولا أي نداء شبكة إلا بزر يدوي صريح.
     - لا مفتاح قاعدة بيانات في التطبيق أبداً؛ العنوان المنشور لاحقاً
       يقدّم واجهة API خاصة به، والإعدادات لا تحمل أي سر.
     - الدلتا: ما تغيّر بعد المؤشر فقط (updated_at/at)، لا نسخة كاملة.
     - الوارد يُرحَّل للمعاينة برسالة عربية بالفرق، ولا يُطبَّق إلا
       باعتماد المالك/المشرف، ومرة واحدة فقط (سجل المطبَّق + هوية ثابتة).
     - تعارض (المحلي أحدث أو مساوٍ) لا يُطمس: يُتخطى ويُبلَّغ بالعربية.
     هوية السجل عبر الأجهزة: client_token إن وجد، وإلا الرقم المحلي
     مع تاريخ الإنشاء — لأن أرقام IndexedDB محلية وتتصادم بين جهازين. */
  var SYNC_ENTITIES = ['animals', 'matings', 'pregnancies', 'births', 'vaccineTypes',
    'vaccinations', 'treatments', 'treatmentTypes', 'expenses', 'medstock', 'types', 'notes', 'tips'];
  var SYNC_ENTITY_AR = { animals: 'بهائم', matings: 'تلقيحات', pregnancies: 'حمل', births: 'ولادات',
    vaccineTypes: 'أنواع تطعيم', vaccinations: 'تطعيمات', treatments: 'علاجات',
    treatmentTypes: 'أنواع علاج', expenses: 'مصروفات/إيرادات', medstock: 'مخزون أدوية',
    types: 'أنواع حلال', notes: 'ملاحظات', tips: 'نصائح', messages: 'رسائل', approvals: 'طلبات اعتماد' };
  function isValidSyncBaseUrl(url) {
    var u = String(url || '').trim();
    if (!u) return false;
    if (/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(u)) return true;
    return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/\S*)?$/i.test(u); // تطوير محلي فقط
  }
  function normalizeSyncSettings(raw) {
    var src = raw;
    if (typeof src === 'string') { try { src = JSON.parse(src || '{}'); } catch (e) { src = {}; } }
    if (!src || typeof src !== 'object' || Array.isArray(src)) src = {};
    var baseUrl = String(src.baseUrl || '').trim().replace(/\/+$/, '');
    if (!isValidSyncBaseUrl(baseUrl)) baseUrl = '';
    return {
      // مغلق افتراضياً: لا يفتح إلا باختيار صريح وعنوان صالح معاً
      enabled: src.enabled === true && !!baseUrl,
      baseUrl: baseUrl,
      deviceId: String(src.deviceId || '').slice(0, 64),
      lastCursor: String(src.lastCursor || ''),
      lastSyncAt: String(src.lastSyncAt || ''),
      // أي حقل سر/مفتاح وارد يُسقَط هنا قصداً: لا مفتاح قاعدة في التطبيق
    };
  }

  // تسجيل سهل: رقم الاشتراك الظاهر عدد بسيط متسلسل من 101 فقط (قرار مالك
  // 2026-12-29). المعرف الداخلي HL-... لا يُعرض للعميل أبداً ولا يُحفظ
  // للعرض؛ يُسقَط هنا حتى لا يتسرب لأي شاشة أو شريط أو رسالة.
  function subscriptionNumberOf(v) {
    var n = Number(v);
    return (Number.isInteger(n) && n >= 101) ? n : null;
  }
  function normalizeLiveMember(data) {
    var d = (data && typeof data === 'object') ? data : {};
    var m = d.member || (d.data && d.data.member) || d.data || d;
    if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
    var sub = subscriptionNumberOf(m.subscription_number != null ? m.subscription_number : d.subscription_number);
    // توافق قديم: client_number رقمي بسيط فقط؛ أي HL-... يُرفض كرقم اشتراك
    if (sub == null && /^[0-9]+$/.test(String(m.client_number || ''))) sub = subscriptionNumberOf(m.client_number);
    var role = m.role || d.role || '';
    if (sub == null && !role) return null;
    var out = {};
    Object.keys(m).forEach(function (k) { if (k !== 'client_number') out[k] = m[k]; });
    out.subscription_number = sub;
    out.client_number = sub == null ? '' : String(sub); // للعرض فقط: الرقم البسيط
    out.role = String(role);
    out.lang = isShepherdLang(m.lang || m.locale || m.language || d.lang || d.locale) ? (m.lang || m.locale || m.language || d.lang || d.locale) : (out.role === 'shepherd' ? 'bn' : 'ar');
    out.username = String(m.username || d.username || m.phone || '');
    out.status = String(m.status || d.status || '');
    return out;
  }
  // افتراض العقد: {invite:{code}} أو {code} أو {invite_code}
  function normalizeInviteCode(data) {
    var d = (data && typeof data === 'object') ? data : {};
    var inv = d.invite || (d.data && d.data.invite) || {};
    return String(inv.code || d.code || d.invite_code || (d.data && d.data.code) || '').trim();
  }
  function liveRoleAr(role) {
    return { owner: 'المالك', supervisor: 'مشرف', shepherd: 'راعي' }[role] || String(role || '');
  }
  // جوال فقط بلا بريد (1.0.365): تطبيع سعودي 05/5/+966 إلى +9665…، ودولي +… كما هو
  function normalizePhone(phone) {
    var v = String(phone || '').replace(/[\s\-()]/g, '');
    if (/^05\d{8}$/.test(v)) return '+966' + v.slice(1);
    if (/^5\d{8}$/.test(v)) return '+966' + v;
    if (/^9665\d{8}$/.test(v)) return '+' + v;
    if (/^00966\d{9}$/.test(v)) return '+' + v.slice(2);
    return v;
  }
  function isValidPhone(phone) {
    return /^\+\d{8,15}$/.test(normalizePhone(phone));
  }
  // كلمة مرور الحساب ٤ أرقام فقط، أيّ أربع خانات (قرار مالك 2026-12-29: لا تضييق)
  function isValidPin4(pin) {
    return /^[0-9]{4}$/.test(String(pin || ''));
  }
  function extractAuthToken(data) {
    var d = (data && typeof data === 'object') ? data : {};
    return String(d.token || d.access_token || d.jwt || (d.data && (d.data.token || d.data.access_token)) || '');
  }
  function extractRefreshToken(data) {
    var d = (data && typeof data === 'object') ? data : {};
    return String(d.refresh_token || (d.data && d.data.refresh_token) || '');
  }
  // جلسة ثابتة بعد أول دخول (قرار مالك 2026-12-29): access قصير وrefresh
  // دوّار ٩٠ يوماً خادمياً؛ التجديد صامت ولا دخول كل فتح إلا خروج صريح
  // أو إيقاف أو انتهاء أمني. الجلسة على الجهاز فقط ولا تدخل النسخ.
  function normalizeLiveSession(raw, nowMs) {
    var s = raw;
    if (typeof s === 'string') { try { s = JSON.parse(s || 'null'); } catch (e) { s = null; } }
    if (!s || typeof s !== 'object') return null;
    var access = String(s.access_token || s.token || '');
    var refresh = String(s.refresh_token || '');
    if (!access && !refresh) return null;
    var exp = Number(s.access_expires_at || 0);
    if (!exp && s.expires_in) exp = (nowMs || Date.now()) + Number(s.expires_in) * 1000;
    return { access_token: access, refresh_token: refresh, access_expires_at: exp || 0,
      member: (s.member && typeof s.member === 'object') ? s.member : null };
  }
  function liveSessionNeedsRefresh(session, nowMs) {
    if (!session || !session.refresh_token) return false;
    if (!session.access_token) return true;
    return !session.access_expires_at || session.access_expires_at - (nowMs || Date.now()) < 5 * 60 * 1000;
  }
  function connectionState(input) {
    var o = input || {};
    if (!o.hasSession) return 'no-session';
    if (!o.enabled || o.online === false) return 'offline-session-kept';
    return o.accessValid ? 'connected' : 'refreshing';
  }
  function extractRecoveryCode(data) {
    var d = (data && typeof data === 'object') ? data : {};
    return String(d.backup_number || d.recovery_code || (d.data && (d.data.backup_number || d.data.recovery_code)) || '').trim();
  }
  // رسائل عربية واضحة لحماية المحاولات: الخادم هو السلطة (429 + retry_after)
  function authErrorAr(status, data, fallback) {
    var d = (data && typeof data === 'object') ? data : {};
    if (status === 429) {
      var secs = Number(d.retry_after || d.retryAfter || 0);
      return 'محاولات كثيرة — توقّف مؤقتاً لحماية حسابك' + (secs > 0 ? '، حاول بعد ' + (secs >= 60 ? Math.ceil(secs / 60) + ' دقيقة' : secs + ' ثانية') : ' وحاول لاحقاً');
    }
    // رسالة الخادم العربية المحددة أولاً: سبب التحديث اليدوي لا يُخفى خلف نص عام
    if (d.message_ar) return d.message_ar;
    // راعٍ معلّق/موقوف: خطأ عربي واضح لا «بيانات غير صحيحة» (2026-12-29)
    var codeText = String(d.code || d.status || d.error || d.state || '').toLowerCase();
    var fbText = String(fallback || '').toLowerCase();
    if (/pending|awaiting|not_approved|unapproved/.test(codeText) || /pending approval|awaiting approval/.test(fbText)) {
      return 'طلبك بانتظار اعتماد المالك أو المشرف — لا يمكنك الدخول بعد، حاول بعد الاعتماد';
    }
    if (/stopped|suspended|disabled|deactivated|blocked/.test(codeText) || /account (is )?(stopped|suspended|disabled)/.test(fbText)) {
      return 'حسابك موقوف — راجع المالك أو المشرف لتفعيله';
    }
    if (/rejected|denied/.test(codeText)) return 'رُفض طلب انضمامك — راجع المالك أو المشرف';
    if (status === 401) return 'رقم الجوال أو كلمة المرور غير صحيحة';
    if (status === 409) return 'هذا الجوال مسجّل من قبل — سجّل الدخول أو استرجع كلمة المرور بالرقم الاحتياطي';
    if (status === 403) return 'غير مصرّح — تأكد من رمز الدعوة أو الرقم الاحتياطي';
    if (status === 413) return 'التغييرات كثيرة دفعة واحدة — ستُقسَّم تلقائياً، حاول مرة أخرى';
    if (d.code === 'internet_disabled') return 'خيار الإنترنت مغلق — فعّله أولاً';
    if (status === 400) return 'تعذّر إتمام الطلب — راجع البيانات وحاول مرة أخرى';
    if (status >= 500) return 'الخدمة مشغولة الآن — حاول بعد قليل، ولم يُطبَّق شيء';
    // لا رسالة إنجليزية للمالك أبداً: أي نص خادم غير عربي يُستبدل بعربي واضح
    if (fallback && /[\u0600-\u06FF]/.test(String(fallback))) return String(fallback);
    return 'تعذّر إتمام الطلب — حاول مرة أخرى، ولم يُطبَّق شيء';
  }

  /* ===== دخول الراعي البسيط (قرار مالك 2026-12-29) =====
     أول مرة فقط: رقم اشتراك المالك (مثل 101) + اسم مستخدم (اسم مثل
     farog أو جوال — لا تحقق جوال مفروض) + كلمة مرور أي ٤ خانات + لغة،
     ويُرسل طلباً ينتظر اعتماد المالك/المشرف. بعدها الدخول باسم
     المستخدم وكلمة المرور فقط بلا رقم اشتراك. لا دعوة ولا بريد ولا تحقق. */
  function normalizeUsername(username) {
    var v = String(username == null ? '' : username).trim();
    // جوال بصيغة معروفة يُطبَّع كما في تسجيل المالك حتى يطابق الدخول
    // التسجيل؛ أي اسم آخر يبقى كما كُتب تماماً.
    return isValidPhone(v) ? normalizePhone(v) : v;
  }
  function isValidUsername(username) {
    var v = String(username == null ? '' : username).trim();
    return v.length >= 2 && v.length <= 40 && !/\s/.test(v);
  }
  function isValidPass4(pass) { return /^[^\s]{4}$/.test(String(pass || '')); }
  function shepherdRegisterPayload(input) {
    var o = input || {};
    var sub = subscriptionNumberOf(o.subscriptionNumber != null ? o.subscriptionNumber : o.subscription_number);
    if (sub == null) return { ok: false, error_ar: 'اكتب رقم اشتراك المالك مثل 101' };
    if (!isValidUsername(o.username)) return { ok: false, error_ar: 'اكتب اسم المستخدم أو الجوال بلا مسافات' };
    if (!isValidPass4(o.password)) return { ok: false, error_ar: 'كلمة المرور ٤ خانات فقط' };
    var lang = isShepherdLang(o.lang) ? o.lang : 'bn';
    return { ok: true, body: { subscription_number: sub, username: normalizeUsername(o.username),
      password: String(o.password), lang: lang } };
  }
  function shepherdLoginPayload(username, password) {
    if (!isValidUsername(username)) return { ok: false, error_ar: 'اكتب اسم المستخدم أو الجوال بلا مسافات' };
    if (!isValidPass4(password)) return { ok: false, error_ar: 'كلمة المرور ٤ خانات فقط' };
    return { ok: true, body: { username: normalizeUsername(username), password: String(password) } };
  }
  // حالة عضو في رد ناجح شكلياً (pending/stopped) خطأ عربي واضح
  function memberStatusErrorAr(data) {
    var d = (data && typeof data === 'object') ? data : {};
    var m = d.member || d.data || d;
    var st = String((m && (m.status || m.state)) || d.status || '').toLowerCase();
    if (/pending|awaiting/.test(st)) return 'طلبك بانتظار اعتماد المالك أو المشرف — لا يمكنك الدخول بعد، حاول بعد الاعتماد';
    if (/stopped|suspended|disabled|deactivated|blocked/.test(st)) return 'حسابك موقوف — راجع المالك أو المشرف لتفعيله';
    if (/rejected|denied/.test(st)) return 'رُفض طلب انضمامك — راجع المالك أو المشرف';
    if (m && m.is_active === false && m.role === 'shepherd') return 'حسابك موقوف — راجع المالك أو المشرف لتفعيله';
    return '';
  }
  var SHEPHERD_PENDING_MSG = {
    ar: 'أُرسل طلبك ✅ انتظر اعتماد المالك أو المشرف، ثم سجّل الدخول باسم المستخدم وكلمة مرورك فقط.',
    bn: 'আপনার অনুরোধ পাঠানো হয়েছে ✅ মালিক বা তত্ত্বাবধায়কের অনুমোদনের জন্য অপেক্ষা করুন, তারপর শুধু ব্যবহারকারীর নাম ও পাসওয়ার্ড দিয়ে লগ ইন করুন।',
    hi: 'आपका अनुरोध भेज दिया गया है ✅ मालिक या पर्यवेक्षक की मंज़ूरी का इंतज़ार करें, फिर केवल उपयोगकर्ता नाम और पासवर्ड से लॉग इन करें।',
    am: 'ጥያቄዎ ተልኳል ✅ የባለቤቱን ወይም የተቆጣጣሪውን ፈቃድ ይጠብቁ፣ ከዚያ በተጠቃሚ ስምዎና በይለፍ ቃልዎ ብቻ ይግቡ።',
    ur: 'آپ کی درخواست بھیج دی گئی ہے ✅ مالک یا نگران کی منظوری کا انتظار کریں، پھر صرف صارف نام اور پاس ورڈ سے لاگ ان کریں۔',
    so: 'Codsigaaga waa la diray ✅ Sug ogolaanshaha milkiilaha ama kormeeraha, ka dibna ku gal magaca isticmaalaha iyo furaha sirta oo keliya.',
  };
  function shepherdPendingMessage(lang) {
    var l = isShepherdLang(lang) ? lang : 'bn';
    return { ar: SHEPHERD_PENDING_MSG.ar, local: SHEPHERD_PENDING_MSG[l], lang: l };
  }
  // نصوص لوحة الراعي بلغته (الإدارة عربي فقط؛ هذه لصلاحيات الراعي وحده)
  var SHEPHERD_UI = {
    ar: { updateApp: '🔄 تحديث التطبيق', updateAvailable: 'توجد نسخة جديدة — اضغط تحديث التطبيق', checkUpdate: 'التحقق من وجود تحديث', dashboard: 'لوحة الراعي — حلال المالك', total: 'مجموع الحلال', pens: 'الحظائر', lastUpdate: 'آخر تحديث', refresh: 'تحديث', newborn: 'إضافة مولود', mother: 'الأم', sex: 'الجنس', male: 'ذكر', female: 'أنثى', type: 'النوع', date: 'التاريخ', send: 'إرسال', note: 'ملاحظة', message: 'رسالة', sent: 'أُرسل ✅ بانتظار اعتماد المالك أو المشرف', sentPlain: 'أُرسل ✅', noAnimals: 'لا حلال ظاهر بعد', writeHere: 'اكتب هنا', camel: 'إبل', sheep: 'غنم', goat: 'ماعز', cattle: 'بقر', offline: 'لا اتصال بالإنترنت — لا بيانات على هذا الجهاز. اتصل بالنت لترى حلال المالك', signOut: 'تسجيل الخروج' },
    bn: { updateApp: '🔄 অ্যাপ হালনাগাদ', updateAvailable: 'নতুন সংস্করণ আছে — অ্যাপ হালনাগাদ চাপুন', checkUpdate: 'হালনাগাদ আছে কিনা দেখুন', dashboard: 'রাখালের পাতা — মালিকের পশু', total: 'মোট পশু', pens: 'খামার', lastUpdate: 'শেষ হালনাগাদ', refresh: 'হালনাগাদ', newborn: 'নবজাতক যোগ করুন', mother: 'মা', sex: 'লিঙ্গ', male: 'নর', female: 'মাদী', type: 'ধরন', date: 'তারিখ', send: 'পাঠান', note: 'নোট', message: 'বার্তা', sent: 'পাঠানো হয়েছে ✅ মালিক বা তত্ত্বাবধায়কের অনুমোদনের অপেক্ষায়', sentPlain: 'পাঠানো হয়েছে ✅', noAnimals: 'এখনও কোনো পশু দেখা যাচ্ছে না', writeHere: 'এখানে লিখুন', camel: 'উট', sheep: 'ভেড়া', goat: 'ছাগল', cattle: 'গরু', offline: 'ইন্টারনেট সংযোগ নেই — এই ডিভাইসে কোনো তথ্য নেই। মালিকের পশু দেখতে ইন্টারনেটে সংযুক্ত হোন', signOut: 'লগ আউট' },
    hi: { updateApp: '🔄 ऐप अद्यतन', updateAvailable: 'नया संस्करण है — ऐप अद्यतन दबाएँ', checkUpdate: 'अद्यतन जाँचें', dashboard: 'चरवाहा पृष्ठ — मालिक के पशु', total: 'कुल पशु', pens: 'बाड़े', lastUpdate: 'अंतिम अद्यतन', refresh: 'ताज़ा करें', newborn: 'नवजात जोड़ें', mother: 'माँ', sex: 'लिंग', male: 'नर', female: 'मादा', type: 'प्रकार', date: 'तारीख', send: 'भेजें', note: 'नोट', message: 'संदेश', sent: 'भेज दिया गया ✅ मालिक या पर्यवेक्षक की मंज़ूरी की प्रतीक्षा में', sentPlain: 'भेज दिया गया ✅', noAnimals: 'अभी कोई पशु नहीं दिख रहा', writeHere: 'यहाँ लिखें', camel: 'ऊँट', sheep: 'भेड़', goat: 'बकरी', cattle: 'गाय', offline: 'इंटरनेट नहीं है — इस डिवाइस पर कोई डेटा नहीं है। मालिक के पशु देखने के लिए इंटरनेट से जुड़ें', signOut: 'लॉग आउट' },
    am: { updateApp: '🔄 መተግበሪያ አዘምን', updateAvailable: 'አዲስ ስሪት አለ — መተግበሪያ አዘምን ይጫኑ', checkUpdate: 'ዝማኔ መኖሩን ፈትሽ', dashboard: 'የእረኛ ገጽ — የባለቤቱ ከብት', total: 'ጠቅላላ ከብት', pens: 'ጋጣዎች', lastUpdate: 'የመጨረሻ ዝማኔ', refresh: 'አድስ', newborn: 'አዲስ የተወለደ ጨምር', mother: 'እናት', sex: 'ጾታ', male: 'ወንድ', female: 'ሴት', type: 'አይነት', date: 'ቀን', send: 'ላክ', note: 'ማስታወሻ', message: 'መልእክት', sent: 'ተልኳል ✅ የባለቤቱን ወይም የተቆጣጣሪውን ፈቃድ በመጠባበቅ ላይ', sentPlain: 'ተልኳል ✅', noAnimals: 'እስካሁን ከብት አይታይም', writeHere: 'እዚህ ይጻፉ', camel: 'ግመል', sheep: 'በግ', goat: 'ፍየል', cattle: 'ላም', offline: 'ኢንተርኔት የለም — በዚህ መሣሪያ ላይ ምንም ውሂብ የለም። የባለቤቱን ከብት ለማየት ከኢንተርኔት ጋር ይገናኙ', signOut: 'ውጣ' },
    ur: { updateApp: '🔄 ایپ اپ ڈیٹ', updateAvailable: 'نیا ورژن ہے — ایپ اپ ڈیٹ دبائیں', checkUpdate: 'اپ ڈیٹ جانچیں', dashboard: 'چرواہے کا صفحہ — مالک کے مویشی', total: 'کل مویشی', pens: 'باڑے', lastUpdate: 'آخری تازہ کاری', refresh: 'تازہ کریں', newborn: 'نوزائیدہ شامل کریں', mother: 'ماں', sex: 'جنس', male: 'نر', female: 'مادہ', type: 'قسم', date: 'تاریخ', send: 'بھیجیں', note: 'نوٹ', message: 'پیغام', sent: 'بھیج دیا گیا ✅ مالک یا نگران کی منظوری کے انتظار میں', sentPlain: 'بھیج دیا گیا ✅', noAnimals: 'ابھی کوئی مویشی نظر نہیں آ رہا', writeHere: 'یہاں لکھیں', camel: 'اونٹ', sheep: 'بھیڑ', goat: 'بکری', cattle: 'گائے', offline: 'انٹرنیٹ نہیں ہے — اس ڈیوائس پر کوئی ڈیٹا نہیں ہے۔ مالک کے مویشی دیکھنے کے لیے انٹرنیٹ سے جڑیں', signOut: 'لاگ آؤٹ' },
    so: { updateApp: '🔄 Cusbooneysii app-ka', updateAvailable: 'Nooc cusub waa jiraa — riix cusbooneysii app-ka', checkUpdate: 'Hubi cusbooneysiin', dashboard: 'Bogga ari-jirka — xoolaha milkiilaha', total: 'Wadarta xoolaha', pens: 'Xerooyinka', lastUpdate: 'Cusbooneysiintii ugu dambeysay', refresh: 'Cusbooneysii', newborn: 'Ku dar dhalasho', mother: 'Hooyada', sex: 'Jinsiga', male: 'Lab', female: 'Dheddig', type: 'Nooca', date: 'Taariikhda', send: 'Dir', note: 'Qoraal', message: 'Farriin', sent: 'Waa la diray ✅ Sugaya ogolaanshaha milkiilaha ama kormeeraha', sentPlain: 'Waa la diray ✅', noAnimals: 'Weli xoolo ma muuqdaan', writeHere: 'Halkan ku qor', camel: 'Geel', sheep: 'Ido', goat: 'Riyo', cattle: 'Lo', offline: 'Internet ma jiro — qalabkan xog kuma jirto. Ku xir internetka si aad u aragto xoolaha milkiilaha', signOut: 'Ka bax' },
  };
  function shepherdText(lang, key) {
    var l = SHEPHERD_UI[lang] ? lang : 'ar';
    return SHEPHERD_UI[l][key] || SHEPHERD_UI.ar[key] || key;
  }
  // رابط تحميل ثابت للأساسية: اسم أصل واحد على وسم apk-latest يُستبدل
  // مع كل بناء، فلا ينتهي كرابط تخزين مؤقت ولا يتغير بتغير رقم الإصدار.
  var SHEPHERD_APP_URL = 'https://github.com/alaoufi/Hlaly/releases/download/apk-latest/hlaly.apk';
  // رسالة جاهزة يرسلها المالك للراعي بلغته: رابط التطبيق + رقم الاشتراك
  // + اسم المستخدم + خطوات أول دخول. كلمة المرور لا تُقبل ولا تُخرج أبداً.
  function shepherdAppShareMessage(input) {
    var o = input || {};
    var lang = isShepherdLang(o.lang) ? o.lang : 'bn';
    var username = String(o.username || '').trim();
    var sub = subscriptionNumberOf(o.subscriptionNumber != null ? o.subscriptionNumber : o.subscription_number);
    var url = String(o.url || SHEPHERD_APP_URL).trim();
    var pending = !!o.pending;
    var T = {
      bn: ['হালালি অ্যাপটি এখান থেকে ডাউনলোড করে ইনস্টল করুন:', 'মালিকের সাবস্ক্রিপশন নম্বর', 'আপনার ব্যবহারকারীর নাম',
        'প্রথমবার: অ্যাপ খুলুন, «রাখাল» বেছে নিন, তারপর ব্যবহারকারীর নাম ও আপনার ৪ অক্ষরের পাসওয়ার্ড দিয়ে লগ ইন করুন।',
        'আপনার অনুরোধ অনুমোদনের অপেক্ষায় আছে; অনুমোদনের পর একই নাম ও পাসওয়ার্ড দিয়ে লগ ইন করুন।',
        'সাবস্ক্রিপশন নম্বরটি শুধু প্রথম নিবন্ধনের জন্য; পরে শুধু ব্যবহারকারীর নাম ও পাসওয়ার্ড লাগবে। পাসওয়ার্ড এই বার্তায় নেই — মালিকের কাছ থেকে নিন।',
        'প্রথমবার লগ ইন পর্দা খুলতে: অ্যাপে ☰ খুলুন, নিচে সংস্করণ নম্বরে ৭ বার চাপুন, তারপর «রাখাল» বেছে লগ ইন করুন।'],
      hi: ['हलाली ऐप यहाँ से डाउनलोड करके इंस्टॉल करें:', 'मालिक का सदस्यता नंबर', 'आपका उपयोगकर्ता नाम',
        'पहली बार: ऐप खोलें, «चरवाहा» चुनें, फिर उपयोगकर्ता नाम और अपने ४ अक्षरों के पासवर्ड से लॉग इन करें।',
        'आपका अनुरोध मंज़ूरी की प्रतीक्षा में है; मंज़ूरी के बाद उसी नाम और पासवर्ड से लॉग इन करें।',
        'सदस्यता नंबर केवल पहले पंजीकरण के लिए है; बाद में केवल उपयोगकर्ता नाम और पासवर्ड चाहिए। पासवर्ड इस संदेश में नहीं है — मालिक से लें।',
        'पहली बार लॉग इन स्क्रीन खोलने के लिए: ऐप में ☰ खोलें, नीचे संस्करण नंबर पर ७ बार दबाएँ, फिर «चरवाहा» चुनकर लॉग इन करें।'],
      am: ['የሀላሊ መተግበሪያውን ከዚህ አውርደው ይጫኑ:', 'የባለቤቱ የደንበኝነት ቁጥር', 'የእርስዎ የተጠቃሚ ስም',
        'ለመጀመሪያ ጊዜ: መተግበሪያውን ይክፈቱ፣ «እረኛ» ይምረጡ፣ ከዚያ በተጠቃሚ ስምዎና በ4 ፊደል የይለፍ ቃልዎ ይግቡ።',
        'ጥያቄዎ ፈቃድ በመጠባበቅ ላይ ነው፤ ከፈቃዱ በኋላ በተመሳሳይ ስምና የይለፍ ቃል ይግቡ።',
        'የደንበኝነት ቁጥሩ ለመጀመሪያ ምዝገባ ብቻ ነው፤ ከዚያ በኋላ የተጠቃሚ ስምና የይለፍ ቃል ብቻ ያስፈልጋሉ። የይለፍ ቃሉ በዚህ መልእክት ውስጥ የለም — ከባለቤቱ ይውሰዱት።',
        'ለመጀመሪያ ጊዜ የመግቢያ ገጹን ለመክፈት: በመተግበሪያው ☰ ይክፈቱ፣ ከታች ባለው የስሪት ቁጥር ላይ 7 ጊዜ ይጫኑ፣ ከዚያ «እረኛ» መርጠው ይግቡ።'],
      ur: ['حلالی ایپ یہاں سے ڈاؤن لوڈ کر کے انسٹال کریں:', 'مالک کا اشتراک نمبر', 'آپ کا صارف نام',
        'پہلی بار: ایپ کھولیں، «چرواہا» منتخب کریں، پھر صارف نام اور اپنے ٤ خانوں والے پاس ورڈ سے لاگ ان کریں۔',
        'آپ کی درخواست منظوری کے انتظار میں ہے؛ منظوری کے بعد اسی نام اور پاس ورڈ سے لاگ ان کریں۔',
        'اشتراک نمبر صرف پہلی رجسٹریشن کے لیے ہے؛ بعد میں صرف صارف نام اور پاس ورڈ چاہیے۔ پاس ورڈ اس پیغام میں نہیں ہے — مالک سے لیں۔',
        'پہلی بار لاگ ان اسکرین کھولنے کے لیے: ایپ میں ☰ کھولیں، نیچے ورژن نمبر پر ٧ بار دبائیں، پھر «چرواہا» منتخب کر کے لاگ ان کریں۔'],
      so: ['Ka soo deji oo ku rakib app-ka Xalaali halkan:', 'Lambarka is-diiwaangelinta milkiilaha', 'Magacaaga isticmaalaha',
        'Marka ugu horreysa: fur app-ka, dooro «ari-jir», ka dibna ku gal magaca isticmaalaha iyo furahaaga sirta ah ee 4 xaraf.',
        'Codsigaagu wuxuu sugayaa ogolaansho; ogolaanshaha ka dib ku gal isla magaca iyo furaha sirta ah.',
        'Lambarka is-diiwaangelintu waa diiwaangelinta ugu horreysa oo keliya; ka dib magaca isticmaalaha iyo furaha sirta ah oo keliya ayaa loo baahan yahay. Furaha sirta ah kuma jiro fariintan — ka qaado milkiilaha.',
        'Si aad markii ugu horreysay u furto shaashadda gelitaanka: app-ka ka fur ☰, lambarka nooca ee hoose 7 jeer riix, ka dibna dooro «ari-jir» oo gal.'],
    }[lang];
    return [T[0], url, T[1] + ': ' + (sub == null ? '' : sub), T[2] + ': ' + username,
      T[3], pending ? T[4] : '', T[5], T[6]].filter(Boolean).join('\n');
  }
  function rowsOf(data, keys) {
    if (Array.isArray(data)) return data;
    var d = (data && typeof data === 'object') ? data : {};
    for (var i = 0; i < keys.length; i++) if (Array.isArray(d[keys[i]])) return d[keys[i]];
    if (d.data && typeof d.data === 'object') return rowsOf(d.data, keys);
    return [];
  }
  // طلبات انضمام راعٍ من GET /member-requests — أشكال رد مرنة
  function normalizeMemberRequests(data) {
    return rowsOf(data, ['member_requests', 'requests', 'items']).filter(function (r) { return r && r.id != null; }).map(function (r) {
      return { id: String(r.id), username: String(r.username || r.phone || r.name || ''),
        lang: isShepherdLang(r.lang || r.locale || r.language) ? (r.lang || r.locale || r.language) : 'bn',
        status: String(r.status || 'pending'), created_at: String(r.created_at || r.requested_at || '') };
    }).filter(function (r) { return !/approved|rejected/.test(r.status); });
  }
  // رعاة حاليون من GET /members (إن وُجد الدور يُقصر على الرعاة)
  function normalizeShepherdMembers(data) {
    return rowsOf(data, ['members', 'shepherds', 'items']).filter(function (m) {
      return m && m.id != null && (!m.role || m.role === 'shepherd');
    }).map(function (m) {
      var st = String(m.status || '').toLowerCase();
      var stopped = /stopped|suspended|disabled|deactivated|blocked/.test(st) || m.is_active === false || m.active === false;
      return { id: String(m.id), username: String(m.username || m.phone || m.name || ''),
        lang: isShepherdLang(m.lang || m.locale || m.language) ? (m.lang || m.locale || m.language) : 'bn',
        stopped: stopped, status: stopped ? 'stopped' : (st || 'active') };
    });
  }
  // مرآة حلال العميل للراعي من GET /animals و/pens: عدد وقائمة مختصرة وآخر تحديث
  function mirrorSummary(animalsData, pensData) {
    var animals = rowsOf(animalsData, ['animals', 'items']);
    var pens = rowsOf(pensData, ['pens', 'items']);
    var ad = (animalsData && typeof animalsData === 'object' && !Array.isArray(animalsData)) ? animalsData : {};
    var total = Number(ad.total != null ? ad.total : ad.count);
    var last = String(ad.last_device_update_at || ad.updated_at || ad.last_updated_at || ad.last_update_at || '');
    animals.forEach(function (a) {
      var t = String((a && (a.updated_at || a.created_at)) || '');
      if (t > last) last = t;
    });
    var penName = {};
    pens.forEach(function (p) { if (p && p.id != null) penName[String(p.id)] = String(p.name || p.title || ''); });
    var list = animals.map(function (a) {
      a = a || {};
      return { id: a.id != null ? String(a.id) : '', code: String(a.code || a.tag_number || a.tag || (a.payload && (a.payload.code || a.payload.tag_number)) || ''),
        name: String(a.name || (a.payload && a.payload.name) || ''), type: String(a.type || a.species || (a.payload && (a.payload.type || a.payload.species)) || ''), sex: String(a.sex || (a.payload && a.payload.sex) || ''),
        status: String(a.status || (a.payload && a.payload.status) || ''), pen: String(a.pen_name || penName[String(a.pen_id || (a.payload && a.payload.pen_id))] || a.pen || ''),
        updated_at: String(a.updated_at || a.created_at || '') };
    });
    return { total: Number.isFinite(total) && total >= list.length ? total : list.length,
      pensCount: pens.length, pens: pens.map(function (p) { return String((p && (p.name || p.title)) || ''); }).filter(Boolean),
      lastUpdated: last, animals: list };
  }
  // نموذج مولود الراعي البسيط: أم/جنس/نوع/تاريخ فقط، بنفس شكل طلب الاعتماد القائم
  function shepherdNewbornFormPayload(input) {
    var o = input || {};
    var mother = o.mother || {};
    var motherTag = String(o.motherTag || mother.code || mother.name || '').trim();
    if (!motherTag && mother.id == null && !o.motherId) return { ok: false, error_ar: 'اختر الأم' };
    if (['male', 'female'].indexOf(o.sex) < 0) return { ok: false, error_ar: 'اختر الجنس' };
    if (!String(o.type || mother.type || '').trim()) return { ok: false, error_ar: 'اختر النوع' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(o.birth || ''))) return { ok: false, error_ar: 'اختر تاريخ الولادة' };
    return { ok: true, payload: { species: String(o.type || mother.type), sex: o.sex,
      mother_tag: motherTag, mother_local_id: mother.id != null ? String(mother.id) : (o.motherId ? String(o.motherId) : null),
      birth_date: String(o.birth), tag_number: '', name: '', father_name: '' } };
  }
  function syncRowTime(row) {
    return String((row && (row.updated_at || row.at || row.created_at)) || '');
  }
  function syncIdentity(entity, row) {
    if (!row) return '';
    if (entity === 'messages' || entity === 'approvals') return entity + ':' + String(row.id || '');
    if (row.client_token) return entity + ':tok:' + String(row.client_token);
    return entity + ':id:' + String(row.id == null ? '' : row.id) + ':' + String(row.created_at || '');
  }
  function buildSyncDelta(collections, cursor, opts) {
    opts = opts || {};
    var since = String(cursor || '');
    var upserts = {}, counts = {}, total = 0, maxTime = since;
    SYNC_ENTITIES.concat(['messages', 'approvals']).forEach(function (entity) {
      var rows = (collections && collections[entity]) || [];
      var changed = rows.filter(function (r) {
        if (!r) return false;
        if (entity === 'approvals' && r.status !== 'pending') return false; // المعلّق فقط يسافر للاعتماد
        var t = syncRowTime(r);
        return t && t > since;
      }).map(function (r) {
        var copy = {};
        Object.keys(r).forEach(function (k) { copy[k] = r[k]; });
        copy._sync_id = syncIdentity(entity, r);
        // طلب مولود الراعي: هوية الأم الثابتة تسافر معه، لأن رقمها المحلي
        // على جهاز الراعي قد يشير لبهيمة أخرى على جهاز المالك
        if (entity === 'approvals' && r.obj && r.obj.mother_id != null) {
          var mother = ((collections && collections.animals) || []).filter(function (a) {
            return String(a.id) === String(r.obj.mother_id);
          })[0];
          if (mother) copy._mother_sync_id = syncIdentity('animals', mother);
        }
        return copy;
      });
      if (changed.length) { upserts[entity] = changed; counts[entity] = changed.length; total += changed.length; }
      changed.forEach(function (r) { var t = syncRowTime(r); if (t > maxTime) maxTime = t; });
    });
    return {
      protocol: 'hlaly-delta/1',
      deviceId: String(opts.deviceId || ''),
      cursor: since,
      nextCursor: maxTime,
      generated_at: String(opts.now || new Date().toISOString()),
      upserts: upserts, counts: counts, total: total,
    };
  }
  // خطة تطبيق الوارد على المحلي — نقية، بلا كتابة. المحلي أصل:
  // جديد يُدرج، مطابق أحدث وارداً يُحدَّث، محلي أحدث/مساوٍ أو مطبَّق
  // سابقاً يُتخطى ويُحصى تعارضاً/مكرراً ليظهر في رسالة الفرق.
  function planSyncApply(local, delta, appliedIds) {
    var applied = {};
    (appliedIds || []).forEach(function (id) { applied[String(id)] = true; });
    var plan = { insert: {}, update: {}, messages: [], approvals: [],
      skippedDuplicate: 0, skippedConflict: 0, counts: {}, total: 0 };
    var upserts = (delta && delta.upserts) || {};
    SYNC_ENTITIES.forEach(function (entity) {
      var localRows = (local && local[entity]) || [];
      var byIdentity = {};
      localRows.forEach(function (r) { byIdentity[syncIdentity(entity, r)] = r; });
      (upserts[entity] || []).forEach(function (row) {
        var sid = String(row._sync_id || syncIdentity(entity, row));
        if (applied[sid]) { plan.skippedDuplicate++; return; }
        var cur = byIdentity[sid];
        if (!cur) {
          (plan.insert[entity] = plan.insert[entity] || []).push(row);
        } else if (syncRowTime(row) > syncRowTime(cur)) {
          (plan.update[entity] = plan.update[entity] || []).push({ id: cur.id, row: row, before: cur });
        } else { plan.skippedConflict++; return; }
        plan.counts[entity] = (plan.counts[entity] || 0) + 1; plan.total++;
      });
    });
    ['messages', 'approvals'].forEach(function (entity) {
      var localIds = {};
      ((local && local[entity]) || []).forEach(function (r) { localIds[String(r.id)] = true; });
      (upserts[entity] || []).forEach(function (row) {
        var sid = String(row._sync_id || syncIdentity(entity, row));
        if (applied[sid] || localIds[String(row.id)]) { plan.skippedDuplicate++; return; }
        if (entity === 'approvals' && row._mother_sync_id && row.obj) {
          var localMother = ((local && local.animals) || []).filter(function (a) {
            return syncIdentity('animals', a) === row._mother_sync_id;
          })[0];
          if (!localMother) { plan.skippedConflict++; return; } // أم غير معروفة هنا: لا اعتماد على رقم غريب
          row = Object.assign({}, row, { obj: Object.assign({}, row.obj, { mother_id: localMother.id }) });
        }
        plan[entity].push(row);
        plan.counts[entity] = (plan.counts[entity] || 0) + 1; plan.total++;
      });
    });
    return plan;
  }

  // رسالة عربية بالفرق لطلب اعتماد مولود الراعي — تظهر قبل الاعتماد
  // وتُرسل له بعده (مترجمة لবাংলা في طبقة الرسائل)، بلا أرقام داخلية
  function approvalDiffAr(req, motherLabel) {
    var o = (req && req.obj) || {};
    var sexAr = o.sex === 'female' ? 'أنثى' : o.sex === 'male' ? 'ذكر' : '—';
    var lines = ['طلب إضافة مولود' + (req && req.member_name ? ' من ' + req.member_name : '') + ':'];
    lines.push('الأم: ' + (motherLabel || '—') + ' • الجنس: ' + sexAr + ' • تاريخ الميلاد: ' + (o.birth || '—'));
    if (String(o.code || '').trim()) lines.push('الرقم/الوسم: ' + o.code);
    if (String(o.name || '').trim()) lines.push('الاسم: ' + o.name);
    if (String(o.father_name || '').trim()) lines.push('الفحل: ' + o.father_name);
    lines.push('قبل الاعتماد لا يدخل الأعداد والفلاتر، وبعده يُطبَّق محلياً مرة واحدة فقط.');
    return lines.join('\n');
  }



  /* ربط API التجريبي الحي (Neon، 53/53 في 2026-12-28): دخول Better
     Auth بجلسة JWT، بلا مفتاح قاعدة في التطبيق. الرفع يدوي دلتا
     عمليات بهائم/حظائر فقط، والتنزيل لا بهائم ولا حظائر — تحديث
     الجهاز فقط بإضافات معتمدة كل واحدة بتأكيدين خادميين ومحليين. */
  function deterministicUuid(seed) {
    var str = String(seed || ''), h1 = 0x811c9dc5, h2 = 0x01000193, out = '';
    for (var round = 0; round < 4; round++) {
      for (var i = 0; i < str.length; i++) {
        h1 = Math.imul(h1 ^ str.charCodeAt(i), 0x01000193) >>> 0;
        h2 = Math.imul(h2 + str.charCodeAt(i) + round, 0x85ebca6b) >>> 0;
      }
      out += ('0000000' + (h1 ^ h2).toString(16)).slice(-8);
    }
    return out.slice(0, 8) + '-' + out.slice(8, 12) + '-4' + out.slice(13, 16)
      + '-a' + out.slice(17, 20) + '-' + out.slice(20, 32);
  }
  function liveAnimalFields(a) {
    a = a || {};
    return { tag_number: String(a.code || ''), name: String(a.name || ''), species: String(a.type || ''),
      sex: String(a.sex || ''), status: String(a.status || ''), source: String(a.source || ''),
      birth_date: a.birth || null, mother_id: a.mother_id != null ? String(a.mother_id) : null,
      father_name: String(a.father_name || ''), pen_id: a.pen_id != null ? String(a.pen_id) : null,
      tag_color: String(a.tag_color || ''), tag_shape: String(a.tag_shape || ''),
      purpose: String(a.purpose || a.designation || ''), notes: String(a.notes || '').slice(0, 4000),
      local_id: a.id != null ? String(a.id) : null, client_token: String(a.client_token || '') };
  }
  function livePenFields(p) {
    p = p || {};
    return { name: String(p.name || ''), species: String(p.type || ''),
      parent_id: p.parentId != null ? String(p.parentId) : null, local_id: p.id != null ? String(p.id) : null };
  }
  function buildLiveOperations(input) {
    input = input || {};
    var since = String(input.cursor || ''), ops = [], maxTime = since;
    var add = function (entityType, row, fields) {
      var t = syncRowTime(row);
      // أول رفع بعد استعادة نسخة حقيقية: سجلات قديمة بلا تواريخ لا تُسقَط
      // بصمت؛ تدخل بإصدار ١ ما دام لا مؤشر سابق. بعد أول نجاح المؤشر يحكم.
      if (!t && !since) t = '1970-01-01T00:00:01Z';
      if (!t || t <= since) return;
      var parsed = Date.parse(t);
      var version = Math.min(2000000000, Math.max(1, Math.floor(parsed / 1000) || 1));
      var entityId = deterministicUuid(entityType + ':' + (row.client_token || row.id) + ':' + (row.created_at || ''));
      ops.push({ op_id: deterministicUuid('op:' + entityId + ':' + version),
        device_seq: ops.length + 1, entity_type: entityType, entity_id: entityId,
        action: since && row.created_at && row.created_at <= since ? 'update' : 'create',
        base_version: Math.max(0, version - 1), new_version: version, changed_fields: fields });
      if (t > maxTime) maxTime = t;
    };
    (input.pens || []).forEach(function (p) {
      // حظيرة بلا تاريخ: أول رفع فقط، لا تُعاد كل ضغطة بتاريخ الآن
      add('pen', p, livePenFields(p));
    });
    (input.animals || []).forEach(function (a) { add('animal', a, liveAnimalFields(a)); });
    ops.forEach(function (op, i) { op.device_seq = i + 1; });
    return { operations: ops, nextCursor: maxTime };
  }
  // تقسيم الدلتا دفعات بعدد وحجم معاً حتى لا يرفض الخادم أول رفع كبير
  function chunkLiveOperations(ops, maxOps, maxBytes) {
    var limitOps = Math.max(1, maxOps || 100), limitBytes = Math.max(1024, maxBytes || 120000);
    var chunks = [], cur = [], curBytes = 2;
    (ops || []).forEach(function (op) {
      var b = JSON.stringify(op).length + 1;
      if (cur.length && (cur.length >= limitOps || curBytes + b > limitBytes)) {
        chunks.push(cur); cur = []; curBytes = 2;
      }
      cur.push(op); curBytes += b;
    });
    if (cur.length) chunks.push(cur);
    return chunks;
  }
  function shepherdNewbornPayload(req, mother) {
    var o = (req && req.obj) || {};
    return { species: String(o.type || (mother && mother.type) || ''), sex: String(o.sex || ''),
      mother_tag: mother ? String(mother.code || mother.name || '') : '',
      mother_local_id: o.mother_id != null ? String(o.mother_id) : null,
      birth_date: o.birth || null, tag_number: String(o.code || ''), name: String(o.name || ''),
      father_name: String(o.father_name || '') };
  }
  function deviceDeltaPlan(delta, animals) {
    delta = delta || {};
    if (delta.species && delta.sex) {
      var mother = (animals || []).filter(function (a) {
        return a.status === 'present' && a.sex === 'female'
          && (String(a.code || '') === String(delta.mother_tag || '')
            || String(a.id) === String(delta.mother_local_id || ''));
      })[0] || null;
      return { action: 'insert_newborn', mother: mother,
        animal: { type: delta.species, sex: delta.sex, source: 'born', status: 'present',
          birth: delta.birth_date || null, code: String(delta.tag_number || ''),
          name: String(delta.name || ''), father_name: String(delta.father_name || ''),
          mother_id: mother ? mother.id : null } };
    }
    if (delta.note_ar) return { action: 'add_note', title: 'ملاحظة راعٍ معتمدة', detail: String(delta.note_ar) };
    if (delta.changed_fields) {
      var target = (animals || []).filter(function (a) {
        return String(a.code || '') === String(delta.animal_tag || '')
          || String(a.id) === String(delta.animal_id || '');
      })[0] || null;
      var patch = {}, cf = delta.changed_fields;
      var val = function (v) { return v && typeof v === 'object' && v.to != null ? v.to : v; };
      if (cf.tag_number != null) patch.code = String(val(cf.tag_number));
      if (cf.name != null) patch.name = String(val(cf.name));
      if (cf.note != null) patch.notes = String(val(cf.note));
      return { action: 'update_animal', target: target, patch: patch };
    }
    return { action: 'unknown' };
  }

  /* هدف مالك 2026-12-28 — إعلانات مستقبلية: تظهر فقط إذا شبك الجهاز
     بالنت، وإن لم يدخل النت لا تظهر ولا يوجد إعلان مخزّن. بالتجريبية
     مواضع/محاكاة واضحة فقط، بلا تفعيل إعلانات حقيقية وبلا حساب وبلا
     أي نداء شبكة إعلاني، والخصوصية والموافقة قبل أي شبكة حقيقية
     لاحقاً بقرار مالك. المواضع لا تعيق الحظيرة ولا الحفظ: أسفل
     الرئيسية والإعدادات فقط، لا قوائم ولا نماذج ولا طبقة فوق المحتوى. */
  var AD_ROUTES = ['home', 'settings'];
  function normalizeAdsSettings(raw) {
    var src = raw;
    if (typeof src === 'string') { try { src = JSON.parse(src || '{}'); } catch (e) { src = {}; } }
    if (!src || typeof src !== 'object' || Array.isArray(src)) src = {};
    return {
      simulation: src.simulation === true,       // محاكاة موضع فقط، افتراضياً مغلقة
      consent: src.consent === true,             // موافقة خصوصية قبل أي شبكة حقيقية لاحقاً
      ownerPaidNoAds: src.ownerPaidNoAds === true, // إيقاف للمالك/المدفوع إن قرر لاحقاً
      // لا محتوى إعلان ولا معرّف حساب ولا مفتاح يُحفظ هنا أبداً
    };
  }
  function adsDecision(opts) {
    opts = opts || {};
    var no = function (reasonAr) { return { show: false, reasonAr: reasonAr }; };
    if (AD_ROUTES.indexOf(opts.route) < 0) return no('لا إعلان في الحظيرة أو الحفظ أو القوائم');
    if (opts.role === 'shepherd') return no('لا إعلان في واجهة الراعي');
    if (opts.ownerPaidNoAds && (opts.role === 'owner' || opts.paid)) return no('الإعلانات موقوفة للمالك/المدفوع');
    if (!opts.simulation) return no('محاكاة مواضع الإعلان مغلقة');
    if (!opts.consent) return no('لا موافقة خصوصية بعد');
    if (!opts.internetEnabled) return no('خيار الإنترنت مغلق');
    if (opts.online !== true) return no('غير متصل بالنت — لا إعلان ولا إعلان مخزّن');
    return { show: true, reasonAr: 'موضع محاكاة ظاهر لاتصال النت والموافقة — ليست إعلاناً حقيقياً' };
  }

  // قيد مالك 2026-12-28: لا تحديث للجهاز من النت إلا إضافة معتمدة
  // وحدها، برسالة عربية بالفرق وتأكيدين: أول لعرض الفرق وثانٍ صريح
  // قبل التطبيق. لا تلقائي ولا جماعي صامت، والرفض/الإلغاء يبقي
  // الجهاز كما هو. لذلك تُفكك الخطة بنوداً منفصلة لا دفعة واحدة.
  var SYNC_FIELD_AR = { code: 'الرقم/الوسم', name: 'الاسم', sex: 'الجنس', birth: 'تاريخ الميلاد',
    mother_id: 'الأم', father_name: 'الفحل', status: 'الحالة', source: 'المصدر', type: 'النوع',
    pen_id: 'الحظيرة', color: 'اللون', purpose: 'الغرض', date: 'التاريخ', amount: 'المبلغ',
    title: 'العنوان', detail: 'التفصيل', notes: 'ملاحظات', qty: 'الكمية', unit: 'الوحدة' };
  function syncItemLabelAr(entity, row) {
    row = row || {};
    var who = String(row.code || row.name || row.title || row.med_name || '').trim();
    return (SYNC_ENTITY_AR[entity] || entity) + (who ? ' — ' + who : '');
  }
  function syncItemDiffAr(item) {
    if (!item) return '';
    if (item.entity === 'approvals') return approvalDiffAr(item.row, item.motherLabel);
    if (item.entity === 'messages') {
      return 'رسالة واردة:\n' + String((item.row && (item.row.translated || item.row.text)) || '').slice(0, 300);
    }
    var row = item.row || {}, before = item.before || null;
    var lines = [(item.kind === 'update' ? 'تحديث ' : 'إضافة ') + syncItemLabelAr(item.entity, row) + ':'];
    var valueAr = function (k, v) {
      if (k === 'sex') return v === 'female' ? 'أنثى' : v === 'male' ? 'ذكر' : v;
      if (k === 'status') return { present: 'موجودة', sold: 'مباعة', dead: 'نافقة' }[v] || v;
      if (k === 'source') return { born: 'إنتاج', purchased: 'مشترى', gift: 'مهداة', unknown: 'مجهول' }[v] || v;
      return v;
    };
    Object.keys(SYNC_FIELD_AR).forEach(function (k) {
      var after = valueAr(k, row[k]);
      if (after == null || after === '') return;
      if (before) {
        if (String(before[k] == null ? '' : before[k]) === String(after)) return;
        lines.push(SYNC_FIELD_AR[k] + ': ' + (before[k] == null || before[k] === '' ? '—' : valueAr(k, before[k])) + ' ← ' + after);
      } else {
        lines.push(SYNC_FIELD_AR[k] + ': ' + after);
      }
    });
    if (lines.length === 1) lines.push('سجل جديد بلا حقول ظاهرة إضافية.');
    return lines.join('\n');
  }
  function syncPlanItems(plan) {
    var items = [];
    SYNC_ENTITIES.forEach(function (entity) {
      ((plan && plan.insert[entity]) || []).forEach(function (row) {
        items.push({ id: String(row._sync_id || syncIdentity(entity, row)), entity: entity,
          kind: 'insert', row: row, labelAr: 'إضافة ' + syncItemLabelAr(entity, row) });
      });
      ((plan && plan.update[entity]) || []).forEach(function (u) {
        items.push({ id: String(u.row._sync_id || syncIdentity(entity, u.row)), entity: entity,
          kind: 'update', row: u.row, before: u.before || null, updateId: u.id,
          labelAr: 'تحديث ' + syncItemLabelAr(entity, u.row) });
      });
    });
    ((plan && plan.messages) || []).forEach(function (row) {
      items.push({ id: String(row._sync_id || ('messages:' + row.id)), entity: 'messages',
        kind: 'message', row: row, labelAr: 'رسالة واردة' });
    });
    ((plan && plan.approvals) || []).forEach(function (row) {
      items.push({ id: String(row._sync_id || ('approvals:' + row.id)), entity: 'approvals',
        kind: 'approval', row: row, labelAr: 'طلب اعتماد مولود' });
    });
    items.forEach(function (it) { it.diffAr = syncItemDiffAr(it); });
    return items;
  }

  // رسالة عربية بالفرق تُعرض قبل الاعتماد — أعداد فقط، بلا بيانات حساسة
  function syncDiffSummaryAr(plan, delta) {
    var parts = [];
    Object.keys((plan && plan.counts) || {}).forEach(function (entity) {
      parts.push((SYNC_ENTITY_AR[entity] || entity) + ' ' + plan.counts[entity]);
    });
    var lines = ['وصل تحديث بيانات من الإنترنت (دلتا فقط، قاعدة جهازك هي الأصل).'];
    lines.push(parts.length ? 'الجديد/المحدَّث الجاهز للتطبيق: ' + parts.join(' • ') + '.'
      : 'لا جديد جاهز للتطبيق في هذا التحديث.');
    if (plan && plan.skippedConflict) lines.push('تُرك ' + plan.skippedConflict + ' سجلاً لأن نسخة جهازك أحدث أو مساوية — لن تُطمس.');
    if (plan && plan.skippedDuplicate) lines.push('تُرك ' + plan.skippedDuplicate + ' مكرراً سبق تطبيقه — التطبيق مرة واحدة فقط.');
    if (plan && plan.approvals && plan.approvals.length) lines.push('فيه ' + plan.approvals.length + ' طلب اعتماد (مولود) يدخل قائمة الاعتماد ولا يدخل الأعداد قبل قبولك.');
    lines.push('كل إضافة وحدها: تأكيد أول لعرض فرقها وتأكيد ثانٍ صريح قبل تطبيقها، لا جماعي ولا تلقائي، والرفض أو الإلغاء يبقي جهازك كما هو.');
    return lines.join('\n');
  }


  return {
    normalizeAnimalAlert: normalizeAnimalAlert,
    normalizeAnimalAlerts: normalizeAnimalAlerts,
    alertDueMs: alertDueMs,
    alertEffectiveMs: alertEffectiveMs,
    alertIsDue: alertIsDue,
    alertAdvance: alertAdvance,
    alertOccurrences: alertOccurrences,
    alertRepeatLabel: alertRepeatLabel,
    withTimeout: withTimeout,
    birthIntervalCheck: birthIntervalCheck,
    saveErrorMessage: saveErrorMessage,
    idKindFields: idKindFields,
    normalizeAnimalCode: normalizeAnimalCode,
    codeColorKey: codeColorKey,
    findCodeColorConflicts: findCodeColorConflicts,
    codeColorConflictGroups: codeColorConflictGroups,
    batchCodeColorConflicts: batchCodeColorConflicts,
    bulkTagPreview: bulkTagPreview,
    conflictDates: conflictDates,
    uniqueAnimalByText: uniqueAnimalByText,
    parentAnimalOf: parentAnimalOf,
    relationIndex: relationIndex,
    offspringOf: offspringOf,
    offspringSummary: offspringSummary,
    sireTextMatches: sireTextMatches,
    externalSireOffspring: externalSireOffspring,
    isUnnumbered: isUnnumbered,
    toggleSelection: toggleSelection,
    penDescendantIds: penDescendantIds,
    animalInPen: animalInPen,
    penMembers: penMembers,
    normalizeIdCandidate: normalizeIdCandidate,
    parentCandidates: parentCandidates,
    sireMatchesType: sireMatchesType,
    filterPrintText: filterPrintText,
    filterPrintDetail: filterPrintDetail,
    filterPrintRow: filterPrintRow,
    filterPrintSections: filterPrintSections,
    filterPrintLine: filterPrintLine,
    asciiDigits: asciiDigits,
    codeNumOf: codeNumOf,
    compareAnimals: compareAnimals,
    sortAnimals: sortAnimals,
    countedInfo: countedInfo,
    sourceKind: sourceKind,
    sourceKindLabel: sourceKindLabel,
    isHerdMember: isHerdMember,
    isFollowingMother: isFollowingMother,
    herdPlaceLabel: herdPlaceLabel,
    EXIT_STATUSES: EXIT_STATUSES,
    isExited: isExited,
    presentAnimals: presentAnimals,
    exitedAnimals: exitedAnimals,
    archiveBreakdown: archiveBreakdown,
    ANIMAL_EXIT_OPTIONS: ANIMAL_EXIT_OPTIONS,
    statusEditOptions: statusEditOptions,
    exitDateOf: exitDateOf,
    exitAgeLabel: exitAgeLabel,
    ageMonthsBetween: ageMonthsBetween,
    exitAgeMonths: exitAgeMonths,
    ANIMAL_STATUS_OPTIONS: ANIMAL_STATUS_OPTIONS,
    animalStatusLabel: animalStatusLabel,
    animalStatusPatch: animalStatusPatch,
    alertsForStatusTransition: alertsForStatusTransition,
    productionReport: productionReport,
    countedAnomalyGroups: countedAnomalyGroups,
    identicalSiblingGroups: identicalSiblingGroups,
    identicalSiblingAlerts: identicalSiblingAlerts,
    countedFixPreview: countedFixPreview,
    applyCountedFix: applyCountedFix,
    sortUnnumbered: sortUnnumbered,
    dataQualityIssues: dataQualityIssues,
    isForSale: isForSale,
    isSalePenDef: isSalePenDef,
    placePenOf: placePenOf,
    canonicalPurpose: canonicalPurpose,
    purposeFields: purposeFields,
    purposeLabel: purposeLabel,
    normalizeTextOverrides: normalizeTextOverrides,
    textOverridePairs: textOverridePairs,
    applyTextOverrides: applyTextOverrides,
    translateUiText: translateUiText,
    normalizeMembers: normalizeMembers,
    memberCan: memberCan,
    menuVisibility: menuVisibility,
    memberLang: memberLang,
    SHEPHERD_LANGS: SHEPHERD_LANGS,
    isShepherdLang: isShepherdLang,
    langDir: langDir,
    SHEPHERD_PHRASES: SHEPHERD_PHRASES,
    SHEPHERD_ROUTES: SHEPHERD_ROUTES,
    shepherdRouteAllowed: shepherdRouteAllowed,
    SHEPHERD_WIPE_KEYS: SHEPHERD_WIPE_KEYS,
    SHEPHERD_WIPE_STORES: SHEPHERD_WIPE_STORES,
    routeLang: routeLang,
    internetVersionVisible: internetVersionVisible,
    internetControlAllowed: internetControlAllowed,
    LOCAL_SCHEMA_VERSION: LOCAL_SCHEMA_VERSION,
    migrateLocalTables: migrateLocalTables,
    INTERNET_ROUTES: INTERNET_ROUTES,
    isNewbornInsert: isNewbornInsert,
    normalizeMessages: normalizeMessages,
    normalizeApprovals: normalizeApprovals,
    animalMatchesFilters: animalMatchesFilters,
    filterAnimals: filterAnimals,
    filterCount: filterCount,
    filterFacetCount: filterFacetCount,
    normalizeFilterSelection: normalizeFilterSelection,
    SOURCE_VALUES: SOURCE_VALUES,
    SEX_VALUES: SEX_VALUES,
    applyPendingAnimalRequest: applyPendingAnimalRequest,
    groupAnimals: groupAnimals,
    speciesBreakdown: speciesBreakdown,
    herdStats: herdStats,
    recentBirths: recentBirths,
    normalizeFatherName: normalizeFatherName,
    MIRROR_BACKUP_FILE: MIRROR_BACKUP_FILE,
    backupKindOf: backupKindOf,
    backupKindLabel: backupKindLabel,
    dedupeBackupFiles: dedupeBackupFiles,
    restoreCounts: restoreCounts,
    normalizeRestorePayload: normalizeRestorePayload,
    sameAnimalId: sameAnimalId,
    findAnimalById: findAnimalById,
    animalOpenDecision: animalOpenDecision,
    normalizeSearch: normalizeSearch,
    searchMenuItems: searchMenuItems,
    menuSectionOpen: menuSectionOpen,
    toggleMenuSection: toggleMenuSection,
    compareVersions: compareVersions,
    isNewerVersion: isNewerVersion,
    SYNC_ENTITIES: SYNC_ENTITIES,
    SYNC_ENTITY_AR: SYNC_ENTITY_AR,
    isValidSyncBaseUrl: isValidSyncBaseUrl,
    normalizeSyncSettings: normalizeSyncSettings,
    normalizeLiveMember: normalizeLiveMember,
    normalizeInviteCode: normalizeInviteCode,
    liveRoleAr: liveRoleAr,
    normalizePhone: normalizePhone,
    isValidPhone: isValidPhone,
    isValidPin4: isValidPin4,
    extractAuthToken: extractAuthToken,
    extractRefreshToken: extractRefreshToken,
    normalizeLiveSession: normalizeLiveSession,
    liveSessionNeedsRefresh: liveSessionNeedsRefresh,
    connectionState: connectionState,
    extractRecoveryCode: extractRecoveryCode,
    authErrorAr: authErrorAr,
    normalizeUsername: normalizeUsername,
    isValidUsername: isValidUsername,
    isValidPass4: isValidPass4,
    shepherdRegisterPayload: shepherdRegisterPayload,
    shepherdLoginPayload: shepherdLoginPayload,
    memberStatusErrorAr: memberStatusErrorAr,
    shepherdPendingMessage: shepherdPendingMessage,
    shepherdText: shepherdText,
    SHEPHERD_APP_URL: SHEPHERD_APP_URL,
    shepherdAppShareMessage: shepherdAppShareMessage,
    normalizeMemberRequests: normalizeMemberRequests,
    normalizeShepherdMembers: normalizeShepherdMembers,
    mirrorSummary: mirrorSummary,
    shepherdNewbornFormPayload: shepherdNewbornFormPayload,
    syncIdentity: syncIdentity,
    buildSyncDelta: buildSyncDelta,
    planSyncApply: planSyncApply,
    syncDiffSummaryAr: syncDiffSummaryAr,
    approvalDiffAr: approvalDiffAr,
    syncPlanItems: syncPlanItems,
    AD_ROUTES: AD_ROUTES,
    normalizeAdsSettings: normalizeAdsSettings,
    adsDecision: adsDecision,
    deterministicUuid: deterministicUuid,
    liveAnimalFields: liveAnimalFields,
    buildLiveOperations: buildLiveOperations,
    chunkLiveOperations: chunkLiveOperations,
    shepherdNewbornPayload: shepherdNewbornPayload,
    deviceDeltaPlan: deviceDeltaPlan,
    syncItemDiffAr: syncItemDiffAr,
  };
});
