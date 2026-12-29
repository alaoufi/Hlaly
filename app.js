/* حلالي — تطبيق أندرويد محلّي بالكامل — قاعدة بيانات على الجهاز (IndexedDB)، بلا إنترنت ولا خادم */
'use strict';

/* ===== مسميات ===== */
let TYPES = [
  { k: 'camel', ar: 'إبل', gest: 390, puberty: 36, weaning: 12 }, { k: 'sheep', ar: 'غنم', gest: 150, puberty: 7, weaning: 3 },
  { k: 'goat', ar: 'ماعز', gest: 150, puberty: 7, weaning: 3 }, { k: 'cattle', ar: 'بقر', gest: 283, puberty: 15, weaning: 7 },
];
const SEX = [{ k: 'female', ar: 'أنثى' }, { k: 'male', ar: 'ذكر' }];
const STATUS = MrahiLogic.ANIMAL_STATUS_OPTIONS;   // تعريف مركزي: موجودة بالحظيرة أولاً ثم حالات الخروج
// أيقونة كل حالة (للعرض في القوائم)
const STATUS_ICON = { present: '🟢', sold: '💰', dead: '📉', given: '🎁', missing: '🔎', slaughtered: '🔪' };
// حالات الإضافة (كيف دخلت): ولادة/شراء/اهداء
const SOURCE = [{ k: 'born', ar: 'إنتاج الحظيرة (مولودة عندي)' }, { k: 'purchased', ar: 'مشترى' }, { k: 'gift', ar: 'اهداء' }, { k: 'unknown', ar: 'مجهول المصدر — يحتاج تصنيفاً' }];
// تعديل الخارجة حالات خروج فقط — لا رجوع من التعديل؛ الرجوع تصحيح خطأ من بطاقة الأرشيف فقط
const EXIT = MrahiLogic.ANIMAL_EXIT_OPTIONS;
// الغرض حقل واحد فقط (قرار مالك 2026-12-27): لا «معدّ للبيع» و«للبيع» معاً.
// التعريف المركزي في logic.js: canonicalPurpose/purposeFields/purposeLabel —
// يقرأ القديم ذا الحقلين (purpose+designation) ويكتبهما متزامنين للتوافق.
const PURPOSE = [{ k: 'sire', ar: '🐏 فحل' }, { k: 'sale', ar: '💰 معدّ للبيع' }, { k: 'raise', ar: '🌱 تربية' }];
const purposeOptions = (sex) => sex === 'male' ? PURPOSE : PURPOSE.filter(x => x.k !== 'sire');
const purposeLabelOf = (a) => MrahiLogic.purposeLabel(a, loadPens());   // «معدّ للبيع» غرض لا مكان
// إعادة بناء خيارات الغرض عند تغيير الجنس مع إبقاء المختار إن صلح (فحل لأنثى يصير تربية)
function syncPurposeSelect(id, sex) {
  const el = document.getElementById(id); if (!el) return;
  let cur = el.value || '';
  if (sex !== 'male' && cur === 'sire') cur = 'raise';
  el.innerHTML = '<option value="">— غير محدّد —</option>' + purposeOptions(sex).map(o => `<option value="${o.k}" ${o.k === cur ? 'selected' : ''}>${o.ar}</option>`).join('');
  el.value = cur;
}
const TREAT_FORM = [{ k: 'injection', ar: 'إبر' }, { k: 'oral', ar: 'تجريع' }, { k: 'spray', ar: 'رش' }, { k: 'topical', ar: 'دهن' }];
const IDKIND = [{ k: 'number', ar: 'رقم' }, { k: 'tag', ar: 'وسم' }, { k: 'chip', ar: 'شريحة إلكترونية' }, { k: 'name', ar: 'اسم / مسمى' }, { k: 'color', ar: 'لون / علامة' }, { k: 'none', ar: 'بدون' }];
const KIND_LABEL = { number: 'الرقم', tag: 'الوسم', chip: 'رقم الشريحة', name: 'الاسم/المسمى' };
// بطاقة حقول مولود واحد ضمن تعدّد المواليد (نفس البنية في شاشة الإضافة ونافذة النتاج) — prefix: 'b'|'ob'
function newbornFieldsHtml(prefix, i, defSex, defBirth) {
  const dt = lastTagDefaults();
  // المهم أولاً ثم الرقم والترقيم، حقلان بسطر متقاربان (قرار مالك 2026-12-27)
  return `<div class="card compact-form"><h3>👶 المولود ${i}</h3>`
    + `<div class="form-grid">`
    + fSelect('الجنس', prefix + '_sex_' + i, SEX, defSex)
    + fSelect('الغرض', prefix + '_purpose_' + i, purposeOptions(defSex), '', '— غير محدّد —')
    + fInput('تاريخ الميلاد', prefix + '_birth_' + i, defBirth, 'date')
    + fInput('الاسم / المسمى (اختياري)', prefix + '_name_' + i, '')
    + fInput('لون البهيمة (اختياري)', prefix + '_color_' + i, '')
    + `</div>`
    + `<div class="num-box"><div class="num-title">🏷️ الرقم والترقيم</div><div class="num-grid">`
    + fSelect('نوع المعرّف الخارجي', prefix + '_kind_' + i, IDKIND, 'number')
    + fInput('المعرّف الخارجي / الوسم (اختياري)', prefix + '_code_' + i, '')
    + tagColorField('لون الرقم', prefix + '_tagcolor_' + i, dt.tag_color)
    + tagShapeField('شكل الرقم/الوسم (صورة)', prefix + '_tagshape_' + i, dt.tag_shape, dt.tag_color)
    + fSelect('مكان الرقم', prefix + '_tagplace_' + i, TAG_PLACES, dt.tag_place, '— غير محدّد —')
    + fInput('تاريخ الترقيم', prefix + '_codedate_' + i, todayStr(), 'date')
    + `</div></div>`
    + `</div>`;
}
// ربط منطق إظهار حقول نوع المعرّف والغرض لبطاقة مولود واحدة (بعد إدراجها في DOM)
function bindNewbornFieldSync(prefix, i) {
  const wrapOf = (fid) => { const el = document.getElementById(fid); return el ? el.closest('.field') : null; };
  const syncKind = () => {
    const k = val(prefix + '_kind_' + i);
    const setW = (fid, show) => { const w = wrapOf(fid); if (w) w.style.display = show ? '' : 'none'; };
    const F = MrahiLogic.idKindFields(k);   // رقم: لون+شكل+مكان، وسم: شكل صورة+مكان، اسم وحده
    const showCode = F.code;
    setW(prefix + '_code_' + i, showCode);
    setW(prefix + '_tagcolor_' + i, F.color);
    setW(prefix + '_tagshape_' + i, F.shape);
    setW(prefix + '_tagplace_' + i, F.place);
    setW(prefix + '_codedate_' + i, F.date);
    if (showCode && KIND_LABEL[k]) { const el = document.getElementById(prefix + '_code_' + i); const L = el && el.closest('.field').querySelector('label'); if (L) L.textContent = KIND_LABEL[k] + ' (اختياري — قد يتغيّر أو يسقط)'; }
  };
  const syncPurpose = () => syncPurposeSelect(prefix + '_purpose_' + i, val(prefix + '_sex_' + i));
  const ks = document.getElementById(prefix + '_kind_' + i); if (ks) ks.addEventListener('change', syncKind);
  const ss = document.getElementById(prefix + '_sex_' + i); if (ss) ss.addEventListener('change', syncPurpose);
  syncKind(); syncPurpose();
}
const PREG = [{ k: 'monitoring', ar: 'تحت المتابعة' }, { k: 'born', ar: 'ولدت' }, { k: 'not_confirmed', ar: 'لم يثبت الحمل' }, { k: 'aborted', ar: '🩸 أجهضت' }];
const arOf = (arr, k) => (arr.find(x => x.k === k) || {}).ar || '—';
const gestOf = (t) => (TYPES.find(x => x.k === t) || TYPES[1]).gest;
// عمر الحمل بالأشهر (بخطوة نصف شهر) — أسهل للمربّي من كتابة رقم أيام دقيق عند فحص السونار؛ يبقى إدخال الأيام مباشرة متاحاً للدقّة
const GEST_AGE_MONTHS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
const gestAgeLabel = (m) => {
  if (m === 0.5) return 'نصف شهر';
  const whole = Math.floor(m), half = (m - whole) === 0.5;
  const monthWord = whole === 1 ? 'شهر' : (whole === 2 ? 'شهرين' : whole + ' أشهر');
  return half ? monthWord + ' ونصف' : monthWord;
};
const gestAgeOptionsHtml = () => '<option value="">— اختر تقريباً —</option>'
  + GEST_AGE_MONTHS.map(m => { const d = Math.round(m * 30); return `<option value="${d}">${gestAgeLabel(m)} (${d} يوم)</option>`; }).join('');
const pubertyOf = (t) => (TYPES.find(x => x.k === t) || {}).puberty;   // سن البلوغ (أشهر) أو undefined

/* ===== أدوات ===== */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = () => document.getElementById('view');
// تحويل الأرقام العربية/الفارسية إلى لاتينية (منتقي التاريخ في أندرويد العربي قد يُرجعها عربية)
const asciiDigits = (s) => String(s == null ? '' : s).replace(/[٠-٩۰-۹]/g, d => String(d.charCodeAt(0) & 0xf));
// تاريخ اليوم بالتوقيت المحلّي (لا UTC) ليطابق منتقي التاريخ في الجهاز ومقارنات الفترة
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function addDays(d, n) { if (!d) return null; const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); }
function addMonths(d, n) { if (!d || n == null) return null; const x = new Date(d + 'T00:00:00'); x.setMonth(x.getMonth() + n); return x.toISOString().slice(0, 10); }
function daysUntil(d) { if (!d) return null; return Math.round((new Date(d + 'T00:00:00') - new Date(todayStr() + 'T00:00:00')) / 86400000); }
// عمر تقريبي نصّي من تاريخ الميلاد (سنة/شهر)
function ageMonths(birth, end) { if (!birth) return null; const b = new Date(String(birth).slice(0,10) + 'T00:00:00'), n = new Date((end ? String(end).slice(0,10) : todayStr()) + 'T00:00:00'); if (n < b) return null; let m = (n.getFullYear() - b.getFullYear()) * 12 + (n.getMonth() - b.getMonth()); if (n.getDate() < b.getDate()) m--; return m < 0 ? 0 : m; }
function ageText(birth, end) { const m = ageMonths(birth, end); if (m == null) return null; if (m === 0) { const d = Math.max(0, Math.round((new Date((end ? String(end).slice(0,10) : todayStr()) + 'T00:00:00') - new Date(String(birth).slice(0,10) + 'T00:00:00')) / 86400000)); return d === 0 ? 'اليوم' : d === 1 ? 'يوم واحد' : d + ' يوم'; } const y = Math.floor(m / 12), mo = m % 12; if (y && mo) return `${y} سنة و${mo} شهر`; if (y) return `${y} سنة`; return `${mo} شهر`; }
// عمر حدّ البلوغ (احتساب المولود) في الحظيرة (لكل نوع، بالأشهر): أصغر منه «يتبع أمّه» ولا يُعدّ في «في الحظيرة» (لكن يبقى ظاهراً)
function loadCountAge() { try { const v = JSON.parse(localStorage.getItem('mrahi_count_age')); return (v && typeof v === 'object') ? v : {}; } catch (e) { return {}; } }
function saveCountAge(o) { guardWrite('admin'); try { localStorage.setItem('mrahi_count_age', JSON.stringify(o || {})); } catch (e) {} }
// قاعدة الاحتساب لكل نوع: { age: أشهر, sex: 'both'|'male'|'female', malePenId, femalePenId: حظيرة الوجهة عند بلوغ العمر (اختياري) } (تدعم القيمة القديمة كرقم)
function countRuleFor(type) {
  const v = loadCountAge()[type];
  if (v == null) return { mode: 'age', age: 0, sex: 'both', malePenId: null, femalePenId: null };
  if (typeof v === 'number') return { mode: 'age', age: v > 0 ? v : 0, sex: 'both', malePenId: null, femalePenId: null };
  const age = parseInt(v.age, 10);
  return {
    mode: v.mode === 'manual' ? 'manual' : 'age',
    age: age > 0 ? age : 0,
    sex: (v.sex === 'male' || v.sex === 'female') ? v.sex : 'both',
    malePenId: v.malePenId != null ? v.malePenId : null,
    femalePenId: v.femalePenId != null ? v.femalePenId : null,
  };
}
// عمر «بلغت» الفعلي لنوع مُعيَّن: عمر حدّ البلوغ المُعدّ من المستخدم (mrahi_count_age) إن كان مضبوطاً بوضع
// «عند عمر»، وإلا الثابت البيولوجي pubertyOf كحدّ افتراضي معقول — مصدر واحد يُستخدَم في كل مكان يقرّر
// "هل بلغت هذه البهيمة بعد؟" (احتساب الفحول، أهلية الإناث للتلقيح، بطاقة سجل البهيمة) فلا يتضارب مكانان.
function matureAgeFor(type) {
  const c = countRuleFor(type);
  return (c.mode === 'age' && c.age > 0) ? c.age : pubertyOf(type);
}
// تذكيرات الرعاية (لكل نوع): موعد الفطام (أيام بعد الولادة)، التحقق من الحمل (أيام بعد التلقيح)، التجفيف قبل الولادة (أيام قبلها)
function loadCareReminders() { try { const v = JSON.parse(localStorage.getItem('mrahi_care_reminders')); return (v && typeof v === 'object') ? v : {}; } catch (e) { return {}; } }
function saveCareReminders(o) { guardWrite('admin'); try { localStorage.setItem('mrahi_care_reminders', JSON.stringify(o || {})); } catch (e) {} refreshNotifications().catch(() => { /* أفضل جهد */ }); }
function careReminderFor(type) {
  const v = loadCareReminders()[type] || {};
  const n = (x) => { const p = parseInt(x, 10); return p > 0 ? p : 0; };
  return { weaningDays: n(v.weaningDays), pregCheckDays: n(v.pregCheckDays), dryOffDays: n(v.dryOffDays) };
}
// خيار عام: احتساب الذكور والفحول ضمن عدد الحظيرة (الافتراضي: نعم)
function countIncludeMales() { try { return localStorage.getItem('mrahi_count_males') !== '0'; } catch (e) { return true; } }
function countIncludeSires() { try { return localStorage.getItem('mrahi_count_sires') !== '0'; } catch (e) { return true; } }
// خيار: إظهار المواليد غير المحتسَبة (تتبع أمّها) في قائمة الحلال أيضاً، لا فقط استبعادها من رقم «في الحظيرة». الافتراضي: تظهر.
function showUncountedInList() { try { return localStorage.getItem('mrahi_show_uncounted') !== '0'; } catch (e) { return true; } }
// قفل التعديل/الحذف: حماية إضافية للأمان — مقفول افتراضياً حتى يفتحه المالك دائماً.
// الفتح الدائم يبقى بعد إغلاق التطبيق وفتحه، ولا ينتهي إلا بإيقافه يدوياً من التحكم والإدارة.
// يدخل النسخ والاستعادة ضمن إعدادات النسخة، فتعود الحالة كما كانت عند أخذها.
// لا يمنع «الإضافة» إطلاقاً — فقط تعديل/حذف بيانات موجودة (يُطبَّق مركزياً في dbUpdate/dbDelete).
const EDIT_UNLOCK_KEY = 'mrahi_edit_unlock_permanent';
const EDIT_UNLOCK_LEGACY_KEY = 'mrahi_edit_unlock_until';
function isEditLocked() {
  try { return localStorage.getItem(EDIT_UNLOCK_KEY) !== '1'; }
  catch (e) { return true; }   // أي خطأ ⇒ مقفول (آمن افتراضياً)
}
function unlockEditPermanently() { try { localStorage.setItem(EDIT_UNLOCK_KEY, '1'); localStorage.removeItem(EDIT_UNLOCK_LEGACY_KEY); } catch (e) {} }
function lockEditNow() { try { localStorage.removeItem(EDIT_UNLOCK_KEY); localStorage.removeItem(EDIT_UNLOCK_LEGACY_KEY); } catch (e) {} }
// ترتيب عرض قوائم الحلال ظاهر فوق كل قائمة (لا مخفياً بالإعدادات فقط):
// الرقم/العمر/تاريخ الترقيم/تاريخ الانضمام/عدد الإنجاب/تاريخ الإدخال + اتجاه تصاعدي/تنازلي، ويُحفظ اختيار المستخدم
const SORT_MODES = [{ k: 'code', ar: 'الرقم' }, { k: 'age', ar: 'العمر' }, { k: 'code_date', ar: 'تاريخ الترقيم' }, { k: 'joined_date', ar: 'تاريخ الانضمام للحظيرة' }, { k: 'offspring', ar: 'عدد الإنجاب' }, { k: 'entry', ar: 'تاريخ الإدخال' }];
const SORT_DIRS = [{ k: 'asc', ar: 'تصاعدي ↑' }, { k: 'desc', ar: 'تنازلي ↓' }];
function animalSortMode() { try { const v = localStorage.getItem('mrahi_sort'); return SORT_MODES.some(m => m.k === v) ? v : 'entry'; } catch (e) { return 'entry'; } }
function animalSortDir() { try { const v = localStorage.getItem('mrahi_sort_dir'); return ['asc', 'desc'].includes(v) ? v : 'desc'; } catch (e) { return 'desc'; } }
// شرح الأساس بلغة المربي حتى لا يلتبس معنى الاتجاه لكل أساس
// ترتيب غير المرقّمة ثابت الأساس (قرار مالك): المحتسَبة أولاً ثم غير المحتسَبة، وداخل كل مجموعة العمر
function unnumberedSortLabel() {
  const asc = animalSortDir() === 'asc';
  return 'الترتيب: بالحظيرة ثم تابع لأمه، وداخل كل مجموعة العمر • ' + (asc ? 'تصاعدي (الأصغر عمراً أولاً)' : 'تنازلي (الأكبر عمراً أولاً)');
}
function sortBasisLabel() {
  const mode = animalSortMode(), asc = animalSortDir() === 'asc';
  const mean = {
    code: asc ? 'الأصغر رقماً أولاً' : 'الأكبر رقماً أولاً',
    age: asc ? 'الأصغر عمراً أولاً' : 'الأكبر عمراً أولاً',
    code_date: asc ? 'الأقدم ترقيماً أولاً' : 'الأحدث ترقيماً أولاً',
    joined_date: asc ? 'الأقدم انضماماً أولاً' : 'الأحدث انضماماً أولاً',
    offspring: asc ? 'الأقل إنجاباً أولاً' : 'الأكثر إنجاباً أولاً',
    entry: asc ? 'الأقدم إدخالاً أولاً' : 'الأحدث إدخالاً أولاً',
  }[mode];
  const modeAr = (SORT_MODES.find(m => m.k === mode) || {}).ar || mode;
  return 'الترتيب: ' + modeAr + ' • ' + (asc ? 'تصاعدي' : 'تنازلي') + ' (' + mean + ')';
}
// عدد إنجاب كل بهيمة من تعريف الإنتاج نفسه (أم أو أب) في كل البيانات، لا من القائمة المفلترة
function offspringCounts() { return relIndex().counts; }
// منطق الترتيب النقي في logic.js (مُختبَر آلياً): أرقام عربية، بلا رقم/تاريخ آخر القائمة، كاسر تعادل ثابت
function sortAnimals(arr) { return MrahiLogic.sortAnimals(arr, animalSortMode(), animalSortDir(), offspringCounts()); }
// شريط ترتيب ظاهر فوق القائمة بنفس هوية الشكل الأول؛ يختفي إن فرغت القائمة
function sortBarHtml(list, unnumbered) {
  if (!list || !list.length) return '';
  const opts = (arr, cur) => arr.map(o => `<option value="${o.k}" ${o.k === cur ? 'selected' : ''}>${o.ar}</option>`).join('');
  if (unnumbered) return `<div class="card sort-bar"><span class="li-title" style="margin:0">🔃 الترتيب</span>
    <span class="muted sort-basis">${unnumberedSortLabel()} — لا رقم يُرتَّب عليه</span>
    <select id="sortDir" aria-label="اتجاه العمر داخل كل مجموعة">${opts(SORT_DIRS, animalSortDir())}</select></div>`;
  return `<div class="card sort-bar"><span class="li-title" style="margin:0">🔃 الترتيب</span>
    <select id="sortMode" aria-label="الترتيب حسب">${opts(SORT_MODES, animalSortMode())}</select>
    <select id="sortDir" aria-label="اتجاه الترتيب">${opts(SORT_DIRS, animalSortDir())}</select>
    <span class="muted sort-basis">${sortBasisLabel()} — داخل كل مجموعة نوع/حظيرة</span></div>`;
}
function bindSortBar(rerender) {
  const m = document.getElementById('sortMode'), d = document.getElementById('sortDir');
  if (m) m.addEventListener('change', () => { try { localStorage.setItem('mrahi_sort', m.value); } catch (e) {} rerender(); });
  if (d) d.addEventListener('change', () => { try { localStorage.setItem('mrahi_sort_dir', d.value); } catch (e) {} rerender(); });
}
// الاحتساب من تعريف مركزي واحد في logic.js مع سببه، يطابق البطاقات والفلاتر والقوائم والطباعة.
// الحقل اليدوي counted تجاوز صريح لقاعدة العمر ويظهر سببه، فلا يبدو اختلاف توأمين تناقضاً بلا تفسير.
function countedInfoOf(a) {
  return MrahiLogic.countedInfo(a, { rule: a ? countRuleFor(a.type) : null, matureAge: a ? matureAgeFor(a.type) : null,
    ageMonths, includeMales: countIncludeMales(), includeSires: countIncludeSires(), today: todayStr() });
}
function inHerdCount(a) { return countedInfoOf(a).counted; }
// عضوية الحظيرة بتعريف واحد (قرار مالك 2026-12-27): المحتسَبة أصبحت من الحظيرة
// وكل ما ينطبق على أفرادها ينطبق عليها بلا ميزة أو انعزال بسبب عمرها أو أمها؛
// وغير المحتسَبة المولودة عند المالك تتبع أمها ولا تُحسب فرد حظيرة.
function isHerdMember(a) { return MrahiLogic.isHerdMember(a, inHerdCount); }
function isFollowingMother(a) { return MrahiLogic.isFollowingMother(a, inHerdCount, countedInfoOf); }
function isNewborn(a) { return isFollowingMother(a); }
function sourceKindOf(a) { return MrahiLogic.sourceKind(a); }
function sourceLabelOf(a) { return MrahiLogic.sourceKindLabel(sourceKindOf(a)); }
function countedLabel(a) { return countedInfoOf(a).label; } // شرح كامل لبطاقة البهيمة وحدها
function countedShortLabel(a) { return countedInfoOf(a).short; } // مختصر للقوائم والتعارض والتنبيهات
// وسم المكان المختصر المعتمد: بالحظيرة / تابعة لأمها (تابع لأمه) — القوائم والطباعة والمشاركة
function placeLabel(a) { return MrahiLogic.herdPlaceLabel(a, inHerdCount); }
// فصل كامل للأنواع والحظائر (قرار مالك 2026-12-27): كل نوع قسم مستقل بحظائره
// وموجوده ومحتسبه وخارجه، ولا حظيرة نوع تحت نوع آخر، والإجمالي العام بعد التفصيل.
function speciesBreakdown(list) { return MrahiLogic.speciesBreakdown(list || C.animals, TYPES, allPens(), inHerdCount, isFollowingMother); }
function speciesCountText(list) {
  const secs = speciesBreakdown(list).sections;
  return secs.length > 1 ? secs.map(s => s.label + ' ' + s.total).join(' • ') : '';
}
// الخارج سجل تاريخي متوقف: عمره عند الخروج فقط، لا عمر جارٍ ولا احتساب ولا حظيرة حالية
const isExited = (a) => MrahiLogic.isExited(a);
const exitDateOf = (a) => MrahiLogic.exitDateOf(a);
const exitAgeLabel = (a) => MrahiLogic.exitAgeLabel(a);
const ageTextOf = (a) => a && a.birth ? ageText(a.birth, isExited(a) ? exitDateOf(a) : null) : null;
const ageLabelOf = (a) => isExited(a) ? exitAgeLabel(a) : 'العمر';
const ageLineOf = (a) => { const t = ageTextOf(a); return t ? ageLabelOf(a) + ' ' + t : ''; };
function countedAnomalyShort(a) { return countedAnomalyOf(a) ? '⚠️ متطابقة وتختلف في الاحتساب — أصلحها من بطاقتها' : ''; }
function identicalSourceShort(a) { return identicalSourceNote(a) ? '⚠️ متطابقة وتختلف في المصدر — أصلحها من بطاقتها' : ''; }
// شقيقات بنفس الأم والميلاد والجنس والنوع والحالة واحتساب مختلف: تُكشف ولا تُخفى ولا تُعدَّل صامتاً
function countedAnomalies() { return MrahiLogic.countedAnomalyGroups(C.animals, inHerdCount); }
function countedAnomalyOf(a) {
  if (!a) return null;
  return countedAnomalies().find(g => g.some(x => x.id === a.id)) || null;
}
// تدقيق جودة بيانات موسّع: يكشف فئات تناقض الحقول المخزنة والمشتقة والعلاقات، ولا يعدّل شيئاً
function dataQuality() {
  return MrahiLogic.dataQualityIssues(C.animals, { today: todayStr(), pens: allPens(), pregnancies: C.pregnancies,
    countedInfoOf, matureAgeOf: matureAgeFor, ageMonths });
}
// تنبيه صريح بقرار المالك 2026-12-27: لا يكفي عرض السبب؛ البيانات متطابقة
// (أم وميلاد/عمر وجنس ونوع وحظيرة وحالة) لكن تفرق في الاحتساب، وإحداهما
// خطأ على الأرجح. الإصلاح باختيار المالك فقط، ولا تغيير صامت أبداً.
function countedStoredText(a) {
  return a.counted === true ? 'الحقل اليدوي المخزن: محتسبة (true)'
    : a.counted === false ? 'الحقل اليدوي المخزن: غير محتسبة (false)'
    : 'الحقل اليدوي المخزن: فارغ (يُحسب بقاعدة العمر/الإعدادات)';
}
function identicalAlerts() { return MrahiLogic.identicalSiblingAlerts(C.animals, inHerdCount); }
function identicalSourceNote(a) {
  const al = identicalAlerts().find(x => x.kind === 'source' && x.items.some(y => y.id === a.id));
  if (!al) return '';
  const lines = al.items.map(x => displayText(x) + ': المصدر ' + sourceLabelOf(x)).join('؛ ');
  return 'تنبيه: بيانات متطابقة (نفس الأم والميلاد/العمر والجنس والنوع والحظيرة والحالة) لكن تختلف في المصدر؛ إحداهما خطأ على الأرجح. أصلح بياناتك واجعلها متطابقة متناغمة. الفرق: ' + lines + '. لم تُغيَّر بيانات أيٍّ منهما.';
}
// صندوق تنبيه مجموعة واحدة: الفرق والسبب لكل واحدة، روابط بطاقة/تعديل، وخيارا إصلاح
function countedAlertHtml(group) {
  if (!group || group.length < 2) return '';
  const ids = group.map(x => x.id).join(',');
  const first = group[0];
  const mother = motherAnimalOf(first);
  const base = [arOf(TYPES, first.type), sexTerm(first), first.birth ? 'الميلاد ' + fmtDate(first.birth) + (ageText(first.birth) ? ' (' + ageText(first.birth) + ')' : '') : '',
    animalPenName(first) ? 'الحظيرة ' + animalPenName(first) : 'بدون حظيرة', arOf(STATUS, first.status),
    mother ? 'الأم ' + displayText(mother) : (first.mother_name ? 'الأم ' + first.mother_name : '')].filter(Boolean).join(' • ');
  return `<div class="card" style="background:#fff8e1;border:1px solid #b3261e">
    <div class="li-title" style="color:#b3261e">⚠️ تنبيه: بيانات متطابقة لكن تختلف في الاحتساب</div>
    <div class="li-sub">إحداهما خطأ على الأرجح. أصلح بياناتك واجعلها متطابقة متناغمة. المتطابق: ${esc(base)}.</div>
    ${group.map(x => `<div class="row"><span class="k">${animalLink(x)}</span><span class="v">${esc(countedShortLabel(x))}<br><span class="muted">${esc(countedStoredText(x))}</span></span></div>`).join('')}
    ${can('animals', 'edit') ? `<div class="btn-row" style="margin-top:8px;flex-wrap:wrap">
      <button class="btn sm" data-countedfix="${ids}|1">جعل الكل محتسبات (${group.length})</button>
      <button class="btn sm outline" data-countedfix="${ids}|0">جعل الكل غير محتسبات (${group.length})</button></div>
    <div class="muted" style="font-size:.82rem;margin-top:6px">لا يُنفَّذ إلا بمعاينة وتأكيدك وبعد نسخة احتياطية خارجية متحققة؛ إن تعذّرت النسخة يُمنع التنفيذ الجماعي وتبقى روابط بطاقاتها ومنها التعديل.</div>` : ''}
  </div>`;
}
function countedAlertHtmlFor(a) { const g = countedAnomalyOf(a); return g ? countedAlertHtml(g) : ''; }
function countedAlertsHtmlForList(list) {
  const ids = new Set((list || []).map(a => a.id));
  // في القائمة تنبيه مختصر فقط؛ الفرق والسبب وخيارا الإصلاح في بطاقة البهيمة
  return countedAnomalies().filter(g => g.some(a => ids.has(a.id))).map(g =>
    `<div class="card" style="background:#fff8e1;border:1px solid #b3261e"><span style="color:#b3261e;font-weight:700">⚠️ متطابقة وتختلف في الاحتساب — أصلحها:</span> ${g.map(x => animalLink(x)).join(' • ')}</div>`).join('');
}
// معاينة إصلاح مجموعة ثم تنفيذ اختيار المالك فقط: نسخة خارجية متحققة أولاً،
// وإن فشلت/أُلغيت لا يتغيّر أي سجل. السبب وتاريخ التعديل اليدوي يُسجلان.
function countedFixModal(ids, target) {
  const group = countedAnomalies().find(g => g.length === ids.length && g.every(a => ids.includes(a.id)));
  if (!group) { toast('زال التنبيه أو تغيّرت البيانات — حدّث الشاشة'); render(); return; }
  const prev = MrahiLogic.countedFixPreview(group, target);
  const targetAr = target ? 'محتسبات' : 'غير محتسبات';
  const line = (a) => `<div class="row"><span class="k">${animalLink(a)}</span><span class="v">${esc(countedShortLabel(a))}<br><span class="muted">${esc(countedStoredText(a))} ← ${a.counted === target ? 'تبقى كما هي' : 'ستتغيّر إلى ' + (target ? 'محتسبة' : 'غير محتسبة')}</span></span></div>`;
  openModal('إصلاح تنبيه الاحتساب — معاينة', `
    <div class="li-sub">جعل المجموعة كلها ${targetAr}: العدد ${prev.total}، ستتغيّر ${prev.toChange.length}، ومطابقة أصلاً ${prev.already.length}.</div>
    ${group.map(line).join('')}
    <div class="muted" style="margin:8px 0">عند التأكيد تُؤخذ نسخة احتياطية خارجية متحققة أولاً؛ إن تعذّرت أو ألغيت اختيار مجلدها فلن يُنفَّذ شيء. يُسجَّل سبب وتاريخ التعديل اليدوي عند كل واحدة تغيّرت.</div>
    <div id="countedFixResult"></div>
    <button class="btn" id="countedFixGo" style="margin-top:8px">تأكيد: جعل الكل ${targetAr} (نسخة خارجية أولاً)</button>`,
  () => {
    bindCards(document.getElementById('modalRoot'));
    document.getElementById('countedFixGo').addEventListener('click', async (e) => {
      const btn = e.currentTarget, box = document.getElementById('countedFixResult');
      if (!can('animals', 'edit')) { toast('ليست لديك صلاحية التعديل'); return; }
      if (isEditLocked()) { toast('🔒 التعديل مقفول — افتحه من أيقونة ⋮ أعلى الشاشة ثم أعد المحاولة'); return; }
      // إعادة تحقق لحظية: المجموعة ما زالت متناقضة بنفس الأعضاء قبل أي نسخة أو تعديل
      const fresh = countedAnomalies().find(g => g.length === ids.length && g.every(a => ids.includes(a.id)));
      if (!fresh) { box.innerHTML = '<div class="card" style="background:#ffebee">⛔ تغيّرت البيانات وزال التنبيه — لم يُنفَّذ شيء.</div>'; return; }
      const freshPrev = MrahiLogic.countedFixPreview(fresh, target);
      btn.disabled = true; btn.textContent = '⏳ انتظر لحظات — نسخة احتياطية خارجية أولاً…';
      const bk = await saveManualBackupExternal('قبل إصلاح تنبيه احتساب الشقيقات', true);
      if (!bk.ok) {
        btn.disabled = false; btn.textContent = 'تأكيد: جعل الكل ' + targetAr + ' (نسخة خارجية أولاً)';
        box.innerHTML = `<div class="card" style="background:#ffebee"><div class="li-title">⛔ لم يُنفَّذ الإصلاح الجماعي</div><div class="li-sub">تعذّرت النسخة الاحتياطية الخارجية المتحققة (${esc(bk.reason || 'غير متاحة')}) — اختر مجلد النسخ الخارجي من شاشة النسخ الاحتياطي ثم أعد المحاولة، أو عدّل كل واحدة فردياً من رابط التعديل. بياناتك كما هي.</div></div>`;
        return;
      }
      let done = 0;
      const ok = await guard(async () => {
        for (const a of freshPrev.toChange) {
          const fixed = MrahiLogic.applyCountedFix(a, target, todayStr());
          await dbUpdate('animals', a.id, { counted: fixed.counted, counted_reason: fixed.counted_reason,
            counted_changed_at: fixed.counted_changed_at, joined_date: fixed.joined_date || a.joined_date || null });
          done++; btn.textContent = '⏳ الإصلاح ' + done + ' من ' + freshPrev.toChange.length + '…';
        }
      });
      await loadAll();
      if (ok) {
        closeModal();
        toast('✅ صارت المجموعة ' + targetAr + ' واختفى التنبيه — النسخة قبلها: ' + bk.filename + ' في ' + (bk.folderName || 'المجلد الخارجي'));
        render();
      } else {
        btn.disabled = false; btn.textContent = 'تأكيد: جعل الكل ' + targetAr + ' (نسخة خارجية أولاً)';
        box.innerHTML = '<div class="card" style="background:#ffebee">⛔ تعثّر الحفظ أثناء الإصلاح — النسخة الخارجية قبلها محفوظة: ' + esc(bk.filename) + '. راجع التنبيه بعد تحديث الشاشة.</div>';
      }
    });
  });
}
// أطول مدة تحريم لنوع التطعيم (الحليب أو اللحم، مع توافق عمود withdrawal_days القديم)
const vtWithdrawDays = (t) => Math.max(t.milk_withdrawal_days || 0, t.meat_withdrawal_days || 0, t.withdrawal_days || 0);
const fmtDate = (d) => d ? String(d).slice(0, 10).replace(/-/g, '/') : '—';
function toast(m, ms) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; t.style.animationDuration = (ms || 2800) + 'ms'; document.body.appendChild(t); setTimeout(() => t.remove(), ms || 2800); }


/* ===== اللغة والأعضاء والصلاحيات والمراسلة المحلية =====
   قرار مالك 2026-12-28: الإدارة كلها عربي فقط ونصوصها عربي فقط،
   وবাংলা للراعي وحده في اطلاع الحظيرة وإضافة مولود وملاحظاته/رسائله.
   لا مبدّل لغة للجهاز؛ اللغة مشتقة مركزياً من الدور والشاشة.
   التطبيق محلي بلا خادم، والمراسلة بين أجهزة تحتاج قرار خادم ومزامنة. */
let _routeLang = 'ar';
function appLang() { return MrahiLogic.isShepherdLang(_routeLang) ? _routeLang : 'ar'; }
function setRouteLang(lang) {
  _routeLang = MrahiLogic.isShepherdLang(lang) ? lang : 'ar';
  document.documentElement.lang = _routeLang;
  document.documentElement.dir = MrahiLogic.langDir(_routeLang); // اردو RTL وغيرها LTR
  _textPairs = null;
}
const shepherdLangLabel = (lang) => (MrahiLogic.SHEPHERD_LANGS.find(x => x.k === lang) || {}).label || 'বাংলা';
let _internetLoginEntry = false;
function internetControlAllowed() {
  // لا يظهر التحكم لأي أحد أُرسلت له النسخة؛ فقط مالك النظام 101 أو
  // عميل فتحه مالك النظام برقم اشتراكه (علم خادمي في عضويته المحفوظة).
  try {
    const m = (typeof _liveMe !== 'undefined' && _liveMe) || storedLiveMember();
    return MrahiLogic.internetControlAllowed(m);
  } catch (e) { return false; }
}
function internetVersionVisible() {
  if (!internetControlAllowed()) return false;
  try { return MrahiLogic.internetVersionVisible(localStorage.getItem('mrahi_internet_version_visible')); }
  catch (e) { return false; } // الافتراضي مخفي: جهاز فقط
}
function loadMembers() { try { return MrahiLogic.normalizeMembers(localStorage.getItem('mrahi_members_local') || '[]'); } catch (e) { return []; } }
function saveMembers(list) { guardWrite('admin'); try { localStorage.setItem('mrahi_members_local', JSON.stringify(MrahiLogic.normalizeMembers(list))); } catch (e) {} if (typeof scheduleMirrorBackup === 'function') scheduleMirrorBackup(); }
function loadMessages() { try { return MrahiLogic.normalizeMessages(localStorage.getItem('mrahi_messages_local') || '[]'); } catch (e) { return []; } }
function saveMessages(list) { guardWrite('message'); try { localStorage.setItem('mrahi_messages_local', JSON.stringify(MrahiLogic.normalizeMessages(list))); } catch (e) {} if (typeof scheduleMirrorBackup === 'function') scheduleMirrorBackup(); }
function ownerMember() { return { id: 'owner', name: 'المالك', lang: 'ar', role: 'owner', is_active: true, perms: { view: true, add: true, edit: true, delete: true, admin: true, add_newborn: true, notes: true, message: true } }; }
function currentMember() {
  // نسخة الإنترنت مخفية = جهاز فقط: مالك بلا لغات ولا صلاحيات ولا راعٍ،
  // وبيانات الأعضاء/الجلسة محفوظة كما هي لإعادة التنشيط عند الإظهار.
  if (!internetVersionVisible()) return ownerMember();
  let id = 'owner'; try { id = localStorage.getItem('mrahi_current_member') || 'owner'; } catch (e) {}
  if (id === 'owner') return ownerMember();
  return loadMembers().find(m => m.id === id && m.is_active) || { id, name: 'عضو معطّل', lang: 'bn', role: 'shepherd', is_active: true, perms: { view: true, add_newborn: true, notes: true, message: true } };
}
function applyCurrentMember() {
  const m = currentMember();
  me = { user_id: m.id, full_name: m.name, role: m.role, is_active: m.is_active, is_sysadmin: m.role === 'owner' || m.role === 'admin', perms: m.perms, account_type: m.role === 'owner' ? 'owner' : 'member', lang: m.lang, member: m };
  return m;
}
async function pinHash(pin, salt) {
  salt = salt || Array.from(crypto.getRandomValues(new Uint8Array(8))).map(b => b.toString(16).padStart(2, '0')).join('');
  let text = salt + ':' + String(pin || '');
  for (let i = 0; i < 10000; i++) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    text = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  return salt + '$' + text;
}
async function pinMatches(pin, stored) {
  if (!stored) return false;
  if (stored.includes('$')) return await pinHash(pin, stored.split('$')[0]) === stored;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('hlaly-member:' + String(pin || '')));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('') === stored;
}
function pinPrompt(label) {
  return new Promise(resolve => {
    openModal(label, `<div class="field"><label>الرمز</label><input class="input" id="pin_input" type="password" inputmode="numeric" autocomplete="current-password"></div><button class="btn" id="pin_ok">دخول</button>`, () => {
      document.getElementById('pin_ok').addEventListener('click', () => { const v = document.getElementById('pin_input').value; closeModal(); resolve(v); });
      document.getElementById('pin_input').focus();
    });
  });
}
async function switchMember(id) {
  const target = id === 'owner' ? null : loadMembers().find(m => m.id === id);
  const needHash = id === 'owner' ? (localStorage.getItem('mrahi_owner_pin_hash') || '') : ((target && target.pin_hash) || '');
  if (needHash) {
    const pin = await pinPrompt('رمز ' + (id === 'owner' ? 'المالك' : target.name));
    if (!pin || !await pinMatches(pin, needHash)) { toast('الرمز غير صحيح — لم يتغير العضو الحالي'); return; }
  }
  try { localStorage.setItem('mrahi_current_member', id); } catch (e) {}
  const m = applyCurrentMember();
  setRouteLang(MrahiLogic.routeLang(m, 'home'));
  buildNav(); setHash('#/home'); render(); applyTextOverrides(document.body);
  toast('العضو الحالي: ' + m.name);
}
let _internalWrite = 0;
function guardWrite(act) {
  if (_internalWrite > 0) return;
  const m = (me && me.member) || currentMember();
  if (!MrahiLogic.memberCan(m, act)) throw new Error('ليست لديك صلاحية ' + ({ add: 'الإضافة', add_newborn: 'إضافة مولود', notes: 'الملاحظات', message: 'المراسلة', edit: 'التعديل', delete: 'الحذف', admin: 'الإدارة' }[act] || act) + ' — راجع المالك');
}
function translatePrintText(text) {
  if (appLang() === 'ar') return text;
  return String(text || '').split('\n').map(line => MrahiLogic.applyTextOverrides(line, textPairs())).join('\n');
}

/* ===== محرر نصوص التطبيق الظاهرة =====
   السجل المركزي texts.js (مفتاح ثابت + افتراضي + تصنيف)، وتعديلات المالك
   في localStorage وتدخل النسخ. التطبيق فوري بطبقة عرض واحدة على النصوص
   والخصائص الظاهرة، بلا مساس بقيم الحقول أو بيانات البهائم/أسمائها:
   تُستثنى الأوسمة ومحرر النصوص نفسه وحقول الإدخال. */
const TEXT_REGISTRY = () => Array.isArray(window.MrahiTexts) ? window.MrahiTexts : [];
function loadTextOverrides() {
  try { return MrahiLogic.normalizeTextOverrides(localStorage.getItem('mrahi_text_overrides') || '{}', TEXT_REGISTRY()); }
  catch (e) { return {}; }
}
function loadBnTextOverrides() {
  try { return MrahiLogic.normalizeTextOverrides(localStorage.getItem('mrahi_text_overrides_bn') || '{}', TEXT_REGISTRY(), 'bn'); }
  catch (e) { return {}; }
}
function saveTextOverrides(ov, bnOv) {
  guardWrite('admin');
  const norm = MrahiLogic.normalizeTextOverrides(ov, TEXT_REGISTRY(), 'ar');
  try { localStorage.setItem('mrahi_text_overrides', JSON.stringify(norm)); } catch (e) {}
  if (bnOv != null) {
    const bnorm = MrahiLogic.normalizeTextOverrides(bnOv, TEXT_REGISTRY(), 'bn');
    try { localStorage.setItem('mrahi_text_overrides_bn', JSON.stringify(bnorm)); } catch (e) {}
  }
  _textPairs = null;
  if (typeof scheduleMirrorBackup === 'function') scheduleMirrorBackup();
  return norm;
}
let _textPairs = null, _applyingTexts = false;
function textPairs() {
  if (!_textPairs) _textPairs = MrahiLogic.textOverridePairs(TEXT_REGISTRY(), loadTextOverrides(), loadBnTextOverrides(), appLang());
  return _textPairs;
}
function applyTextOverrides(root) {
  const pairs = textPairs();
  if (!pairs.length || _applyingTexts || !root) return;
  _applyingTexts = true;
  try {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(n => {
      const el = n.parentElement;
      if (!el || el.closest('[data-no-texts], .ear-tag, script, style, textarea, input')) return;
      const next = MrahiLogic.applyTextOverrides(n.nodeValue, pairs);
      if (next !== n.nodeValue) n.nodeValue = next;
    });
    root.querySelectorAll('[placeholder], [title], [aria-label]').forEach(el => {
      if (el.closest('[data-no-texts]')) return;
      ['placeholder', 'title', 'aria-label'].forEach(attr => {
        const v = el.getAttribute(attr); if (!v) return;
        const next = MrahiLogic.applyTextOverrides(v, pairs);
        if (next !== v) el.setAttribute(attr, next);
      });
    });
  } finally { _applyingTexts = false; }
}
let _textObserver = null, _textTimer = null;
function watchTextOverrides() {
  if (_textObserver || !document.body) return;
  _textObserver = new MutationObserver(() => {
    if (_applyingTexts) return;
    clearTimeout(_textTimer);
    _textTimer = setTimeout(() => applyTextOverrides(document.body), 30);
  });
  _textObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
}
function screenTexts() {
  if (!can('animals', 'admin')) { view().innerHTML = noPerm(); return; }
  const reg = TEXT_REGISTRY();
  const cats = [...new Set(reg.map(x => x.c))];
  let shown = 60;
  const renderList = () => {
    const ov = loadTextOverrides(), bov = loadBnTextOverrides();
    const q = MrahiLogic.normalizeSearch((document.getElementById('tx_q') || {}).value || '');
    const cat = (document.getElementById('tx_cat') || {}).value || '';
    const onlyMod = !!(document.getElementById('tx_mod') || {}).checked;
    const list = reg.filter(x => (!cat || x.c === cat) && (!onlyMod || ov[x.k] != null || bov[x.k] != null) &&
      (!q || MrahiLogic.normalizeSearch(x.k + ' ' + x.c + ' ' + x.d + ' ' + (x.b || '') + ' ' + (ov[x.k] || '') + ' ' + (bov[x.k] || '')).includes(q)));
    const box = document.getElementById('tx_list'); if (!box) return;
    box.innerHTML = `<div class="muted" style="margin:8px 0">الظاهر ${Math.min(shown, list.length)} من ${list.length} نصاً • المعدَّل عربي ${Object.keys(ov).length} • বাংলা ${Object.keys(bov).length} من ${reg.length}</div>`
      + list.slice(0, shown).map(x => `<div class="card" style="margin:8px 0">
          <div class="li-sub">${esc(x.c)} • <span dir="ltr">${esc(x.k)}</span>${ov[x.k] != null || bov[x.k] != null ? ' • معدَّل' : ''}</div>
          <label class="muted">العربية</label>
          <textarea class="input" data-txar="${esc(x.k)}" rows="${x.d.length > 90 ? 4 : 2}" style="width:100%">${esc(ov[x.k] != null ? ov[x.k] : x.d)}</textarea>
          <label class="muted">বাংলا — للراعي في صلاحياته فقط</label>
          <textarea class="input" data-txbn="${esc(x.k)}" dir="ltr" rows="${(x.b || '').length > 90 ? 4 : 2}" style="width:100%">${esc(bov[x.k] != null ? bov[x.k] : (x.b || ''))}</textarea>
          <div class="btn-row" style="margin-top:6px">
            <button class="btn sm" data-txsave="${esc(x.k)}">حفظ وتطبيق فوراً</button>
            <button class="btn sm outline" data-txreset="${esc(x.k)}">إعادة الافتراضي</button>
          </div></div>`).join('')
      + (list.length > shown ? '<button class="btn outline" id="tx_more" style="width:100%">عرض المزيد</button>' : '')
      + (!list.length ? '<div class="center-empty">لا نصوص مطابقة.</div>' : '');
    box.querySelectorAll('[data-txsave]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.txsave;
      const entry = reg.find(x => x.k === k);
      const arTa = box.querySelector(`[data-txar="${k}"]`);
      const bnTa = box.querySelector(`[data-txbn="${k}"]`);
      const next = loadTextOverrides(), bnext = loadBnTextOverrides();
      const prevAr = next[k] != null ? next[k] : entry.d;
      const prevBn = bnext[k] != null ? bnext[k] : (entry.b || '');
      let arVal = arTa.value, bnVal = bnTa.value, note = '';
      const arChanged = arVal !== prevAr, bnChanged = bnVal !== prevBn;
      // أي تعديل بلغة يترجم للأخرى تلقائياً عند توفر ترجمة، وإلا يبقى الأصل ويُبيَّن
      if (arChanged && !bnChanged) {
        const tr = MrahiLogic.translateUiText(arVal, reg, 'ar', 'bn', next, bnext);
        if (tr.translated) bnVal = tr.text; else note = ' — تعذّرت الترجمة التلقائية إلى বাংলা، بقي نصها كما هو';
      } else if (bnChanged && !arChanged) {
        const tr = MrahiLogic.translateUiText(bnVal, reg, 'bn', 'ar', next, bnext);
        if (tr.translated) arVal = tr.text; else note = ' — تعذّرت الترجمة التلقائية إلى العربية، بقي نصها كما هو';
      }
      next[k] = arVal; bnext[k] = bnVal;
      saveTextOverrides(next, bnext); buildNav(); applyTextOverrides(document.body); renderList();
      toast('تم حفظ النص وتطبيقه فوراً' + note, note ? 4500 : 2800);
    }));
    box.querySelectorAll('[data-txreset]').forEach(b => b.addEventListener('click', async () => {
      if (!await confirm2('إعادة هذا النص إلى الافتراضي؟')) return;
      const next = loadTextOverrides(), bnext = loadBnTextOverrides();
      delete next[b.dataset.txreset]; delete bnext[b.dataset.txreset];
      saveTextOverrides(next, bnext); buildNav(); render(); toast('أُعيد النص الافتراضي');
    }));
    const more = document.getElementById('tx_more');
    if (more) more.addEventListener('click', () => { shown += 60; renderList(); });
  };
  view().innerHTML = `<div data-no-texts="1">
    <div class="card"><h3>✏️ محرر نصوص التطبيق</h3>
      <div class="muted">الإدارة عربي فقط. النص العربي للإدارة، وحقل বাংলা المقابل لشاشات الراعي في صلاحياته فقط. تعديل لغة يترجم للأخرى تلقائياً عند توفر ترجمة، وإلا يبقى أصلها ويُبيَّن ذلك. الحفظ يطبق فوراً ويدخل النسخ الاحتياطية. لا يشمل بياناتك أو أسماء بهائمك.</div>
      <input class="input" id="tx_q" placeholder="ابحث في النص أو المفتاح أو التصنيف" style="width:100%;margin-top:8px">
      <div class="btn-row" style="margin-top:8px;align-items:center">
        <select class="input" id="tx_cat"><option value="">كل التصنيفات</option>${cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select>
        <label><input type="checkbox" id="tx_mod"> المعدَّلة فقط</label>
        <button class="btn outline" id="tx_reset_all">إعادة كل النصوص للافتراضي</button>
      </div>
    </div><div id="tx_list"></div></div>`;
  ['tx_q', 'tx_cat', 'tx_mod'].forEach(id => document.getElementById(id).addEventListener('input', () => { shown = 60; renderList(); }));
  document.getElementById('tx_reset_all').addEventListener('click', async () => {
    if (!await confirm2('إعادة كل نصوص التطبيق إلى الافتراضي؟ ستُحذف تعديلات النصوص فقط.', { danger: true })) return;
    saveTextOverrides({}, {}); buildNav(); render(); toast('أُعيدت كل النصوص للافتراضي');
  });
  renderList();
}
// نسخ متين للنصّ يعمل في WebView (Clipboard API ثم بديل execCommand). يعيد true عند النجاح.
async function copyText(text) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch (e) { /* تجاهل */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.focus(); ta.select(); try { ta.setSelectionRange(0, text.length); } catch (e) {}
    const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
  } catch (e) { return false; }
}
// val() توحّد الأرقام العربية/الفارسية (asciiDigits أعلاه) في كل قراءة — حتى يعمل البحث والإدخال الرقمي
// بلا فرق بين لوحتَي المفاتيح، بدل الاعتماد على كل استدعاء ليحوّلها بنفسه.
const val = (id) => asciiDigits((document.getElementById(id) || {}).value || '');
const num = (id) => parseInt(val(id), 10) || 0;

function fInput(label, id, v, type = 'text', extra = '', cls = '') { return `<div class="field ${cls}"><label>${label}</label><input id="${id}" type="${type}" value="${esc(v == null ? '' : v)}" ${extra}></div>`; }
function fTextarea(label, id, v) { return `<div class="field"><label>${label}</label><textarea id="${id}">${esc(v || '')}</textarea></div>`; }
function fSelect(label, id, options, selected, blank, extra = '', cls = '') {
  const opts = (blank ? `<option value="">${esc(blank)}</option>` : '') + options.map(o => `<option value="${esc(o.k)}" ${String(o.k) === String(selected) ? 'selected' : ''}>${esc(o.ar)}</option>`).join('');
  return `<div class="field ${cls}"><label>${label}</label><select id="${id}" ${extra}>${opts}</select></div>`;
}
function fAnimalSelect(label, id, selectedId, list, blank = '— اختر —', showType = false) {
  const opts = `<option value="">${blank}</option>` + list.map(a => `<option value="${a.id}" ${MrahiLogic.sameAnimalId(a.id, selectedId) ? 'selected' : ''}>${esc(a.code || '—')}${a.name ? ' • ' + esc(a.name) : ''}${showType && a.type ? ' • ' + esc(arOf(TYPES, a.type)) : ''}</option>`).join('');
  return `<div class="field"><label>${label}</label><select id="${id}">${opts}</select></div>`;
}
// أمهات نفس نوع الحلال فقط (قرار المالك 2026-12-27): اختيار إبل لا تظهر فيه أرقام الماعز أبداً.
const mothersOfType = (type, excludeId) => MrahiLogic.parentCandidates(C.animals, type, 'female', excludeId);
// إعادة بناء قائمة الأم عند تغيير نوع الحلال، مع إبقاء المختارة إن كانت من النوع الجديد ومسحها إن لم تكن
function rebuildMotherSelect(type, excludeId) {
  const el = document.getElementById('f_mother'); if (!el) return;
  const prev = parseInt(el.value, 10) || 0;
  const list = mothersOfType(type, excludeId);
  el.innerHTML = `<option value="">— بدون —</option>` + list.map(a => `<option value="${a.id}">${esc(a.code || '—')}${a.name ? ' • ' + esc(a.name) : ''}</option>`).join('');
  el.value = list.some(a => MrahiLogic.sameAnimalId(a.id, prev)) ? String(prev) : '';
}
// فحول الحظيرة الموجودة حالياً (ملك صاحب الحظيرة) — تُستخدم لملء حقل الفحل تلقائياً في التلقيح/الولادة
const siresList = () => C.animals.filter(a => a.sex === 'male' && MrahiLogic.canonicalPurpose(a) === 'sire' && a.status === 'present');
// ===== فحول خارج المراح — سجل خفيف محلي (اسم/رقم فقط، ليست بهائم كاملة) لفحول تخصّ مربّين آخرين تُلقَّح منها إناثك،
// مع بيانات صاحبها اختيارياً (للتواصل)، وحقل «الأب» نصّ حرّ (بنفس نمط father_name في كل التطبيق) يُطابَق بالاسم/الرقم
// مع فحول الحظيرة أو فحول خارجية أخرى — فيتكوّن تسلسل أب/جدّ عبر أجيال دون حاجة لأي ربط بمعرّفات ثابتة.
function loadExternalSires() { try { return JSON.parse(localStorage.getItem('mrahi_external_sires') || '[]') || []; } catch (e) { return []; } }
function saveExternalSires(a) { guardWrite('admin'); try { localStorage.setItem('mrahi_external_sires', JSON.stringify(a)); } catch (e) {} }
const externalSireText = (s) => (s.code ? String(s.code) + (s.name ? ' • ' + s.name : '') : String(s.name || '—'));
const externalSireLabel = (s) => esc(externalSireText(s));
// يبحث عن فحل (داخل الحظيرة أو خارجها) يطابق نصّاً معيّناً (رقم أو اسم) — نفس أسلوب مطابقة father_name القائم أصلاً
function findSireByText(text) {
  const t = String(text || '').trim(); if (!t) return null;
  const internal = siresList().find(s => String(s.code || '').trim() === t || String(s.name || '').trim() === t);
  if (internal) return { kind: 'internal', s: internal };
  const external = loadExternalSires().find(s => String(s.code || '').trim() === t || String(s.name || '').trim() === t);
  if (external) return { kind: 'external', s: external };
  return null;
}
// سلسلة الأب/الجد عبر الأجيال (بحد أقصى ١٠ لتفادي أي حلقة دائرية في بيانات خاطئة).
// ترجع عناصر {kind, s} لا HTML: الداخلي يُعرض وسماً مرسوماً برابط لبطاقته
// (animalLink/display)، والخارجي نصّاً مهرباً مرة واحدة. تمرير HTML الوسم
// عبر esc ثانية كان يُظهر الكود الخام كنص أخضر مسطّر (لقطة مالك 2026-12-27).
function sireLineageChain(nameOrCode) {
  const chain = []; let cur = nameOrCode; const seen = new Set();
  for (let i = 0; i < 10; i++) {
    const found = findSireByText(cur); if (!found || seen.has(cur)) break;
    seen.add(cur);
    chain.push(found);
    cur = found.kind === 'internal' ? found.s.father_name : found.s.fatherName;
    if (!cur) break;
  }
  return chain;
}
const lineageItemHtml = (it) => it.kind === 'internal' ? animalLink(it.s) : externalSireLabel(it.s) + ' 🌍';
// الفحل لا يمكن أن يكون من نوع حلال غير نوع البهيمة (لا فحل ماعز لأب إبل مثلاً) — type يحصر الخيارات بنوع واحد فقط.
// قرار المالك 2026-12-27: ما يظهر إلا من نفس النوع، فالفحل الخارجي مجهول النوع لا يظهر حتى يُحدَّد نوعه من سجله،
// وبلا نوع مختار بعد لا تظهر قائمة فحول أصلاً حتى لا تختلط أرقام الأنواع.
function sireOptionsInner(type, placeholder) {
  const sires = MrahiLogic.parentCandidates(siresList(), type, 'male', 0);
  const ext = loadExternalSires().filter(s => MrahiLogic.sireMatchesType(s, type));
  if (!sires.length && !ext.length) return '';
  const ph = placeholder || '— اختر فحلاً (من الحظيرة أو خارجها)، أو اترك فارغاً واكتب يدوياً —';
  return `<option value="">${ph}</option>`
    + (sires.length ? '<optgroup label="🏠 داخل المراح">' + sires.map(s => `<option value="a:${s.id}">${esc(displayText(s))}</option>`).join('') + '</optgroup>' : '')
    + (ext.length ? '<optgroup label="🌍 خارج المراح">' + ext.map(s => `<option value="e:${s.id}">${externalSireLabel(s)}</option>`).join('') + '</optgroup>' : '');
}
function sireSelectHtml(id, placeholder, type, label) {
  const inner = sireOptionsInner(type, placeholder);
  return `<div class="field${inner ? '' : ' hidden'}" id="${id}_wrap">${inner ? `${label ? `<label>${label}</label>` : ''}<select id="${id}">${inner}</select>` : ''}</div>`;
}
// يعيد بناء قائمة الفحول عند تغيّر نوع الحلال (مثلاً في نموذج إضافة/تعديل بهيمة) — onRebind تُعاد فيها ربط أحداث التغيير لأن العنصر استُبدل
function rebuildSireSelect(id, type, placeholder, onRebind, label) {
  const wrap = document.getElementById(id + '_wrap'); if (!wrap) return;
  const inner = sireOptionsInner(type, placeholder);
  wrap.classList.toggle('hidden', !inner);
  wrap.innerHTML = inner ? `${label ? `<label>${label}</label>` : ''}<select id="${id}">${inner}</select>` : '';
  if (inner && onRebind) onRebind();
}
// يحلّ قيمة اختيار موحّدة (a:<id> داخلي أو e:<id> خارجي) إلى {code, name} جاهزَين لملء الحقول
function resolveSireOption(value) {
  // معرّف الفحل الخارجي نصّي (مثل 'exs1735...' — نفس تقليد دليل التواصل/المهرجانات) لا رقمي كمعرّفات البهائم، فلا نفرض أرقاماً هنا
  const m = String(value || '').match(/^(a|e):(.+)$/); if (!m) return null;
  if (m[1] === 'a') { const s = animalById(parseInt(m[2], 10)); return s ? { code: s.code || '', name: s.name || '' } : null; }
  const s = loadExternalSires().find(x => String(x.id) === m[2]); return s ? { code: s.code || '', name: s.name || '' } : null;
}
// عند اختيار فحل من القائمة: يملأ حقلي رقم/اسم الفحل تلقائياً (تبقى قابلة للتعديل اليدوي)
function bindSireSelect(selectId, codeId, nameId) {
  const el = document.getElementById(selectId); if (!el) return;
  el.addEventListener('change', () => {
    const r = resolveSireOption(el.value); if (!r) return;
    setVal(codeId, r.code); setVal(nameId, r.name);
  });
}
// نفس الفكرة لحقل «الأب / الفحل» الموحّد (حقل واحد بدل رقم/اسم منفصلين — يُستخدم في تسجيل الولادة)
function bindSireSelectSingle(selectId, targetId) {
  const el = document.getElementById(selectId); if (!el) return;
  el.addEventListener('change', () => {
    const r = resolveSireOption(el.value); if (!r) return;
    setVal(targetId, r.code || r.name || '');
  });
}
// قيمة رقمية/تاريخ/سعر/عمر قصيرة تبقى كتلة واحدة؛ النص الطويل يلتفّ عند المسافات فقط
const row = (k, v) => { const plain = String(v == null ? '' : v).replace(/<[^>]*>/g, '').trim();
  const num = /^[+\-]?[0-9٠-٩۰-۹][0-9٠-٩۰-۹\s.,:%\/\-]*$/.test(plain) || /^[0-9٠-٩۰-۹]+\s*(شهر|أشهر|سنة|سنوات|يوم|أيام|ر\.س|ريال)?$/.test(plain);
  return `<div class="row"><span class="k">${k}</span><span class="v${num ? ' v-num' : ''}">${v}</span></div>`; };
// صفّ سجل قابل للتعديل: عنوان + تفاصيل + زرّ تعديل صغير (للتلقيح/الحمل/التطعيمات/العلاجات)
const editRow = (title, sub, attr, id) => `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:6px 0;border-bottom:1px solid #eee">
  <div style="flex:1;min-width:0"><div class="li-title" style="font-size:.95rem">${title}</div>${sub ? `<div class="li-sub">${sub}</div>` : ''}</div>
  <button class="btn sm outline" data-${attr}="${id}" style="flex:0 0 auto">✎ تعديل</button></div>`;
const noItem = () => '<div class="muted">لا يوجد</div>';

/* ===== مساعدات إدخال متقدّمة: إدخال صوتي + مسح بالكاميرا ===== */
const setVal = (id, v) => { const el = document.getElementById(id); if (el) { el.value = (v == null ? '' : v); const box = document.querySelector('.tag-pick[data-pick-for="' + id + '"]'); if (box) box.querySelectorAll('button[data-v]').forEach(x => x.classList.toggle('sel', x.dataset.v === el.value)); el.dispatchEvent(new Event('change', { bubbles: true })); } };
// موارد الوسائط النشطة (كاميرا/ميكروفون) — تُحرَّر بصرامة عند التنقّل أو الخروج أو الخلفية (منع تسريب الذاكرة/تعليق الجهاز)
const _media = { stream: null, rec: null, scanStop: true, recorder: null };
function releaseMedia() {
  _media.scanStop = true;
  try { if (_media.recorder && _media.recorder.state !== 'inactive') { _media.recorder.onstop = null; _media.recorder.stop(); } } catch (e) {}
  _media.recorder = null;
  try { if (_media.stream) _media.stream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} }); } catch (e) {}
  _media.stream = null;
  try { if (_media.rec) { _media.rec.onresult = _media.rec.onerror = _media.rec.onend = null; _media.rec.abort(); } } catch (e) {}
  _media.rec = null;
  try { const mr = document.getElementById('modalRoot'); if (mr && mr.querySelector('#scanVid')) { const v = mr.querySelector('#scanVid'); try { v.pause(); v.srcObject = null; } catch (e) {} mr.innerHTML = ''; } } catch (e) {}
}
const speechAvail = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);
// يضيف زر 🎤 بجانب حقل ويملؤه بالتعرّف الصوتي العربي (إن توفّر في الجهاز)
function attachMic(inputId, opts = {}) {
  if (!speechAvail()) return;
  const inp = document.getElementById(inputId); if (!inp || inp.dataset.mic) return; inp.dataset.mic = '1';
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'aux-btn mic-btn'; btn.textContent = '🎤'; btn.title = 'إدخال صوتي';
  inp.insertAdjacentElement('afterend', btn);
  btn.addEventListener('click', () => {
    releaseMedia();   // أوقف أي تسجيل/كاميرا سابق
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    let rec; try { rec = new SR(); } catch (e) { toast('التعرّف الصوتي غير متاح'); return; }
    rec.lang = 'ar-SA'; rec.interimResults = false; rec.maxAlternatives = 1;
    _media.rec = rec;
    btn.classList.add('listening'); toast('🎤 تحدّث الآن…');
    const done = () => { btn.classList.remove('listening'); if (_media.rec === rec) _media.rec = null; };
    rec.onresult = (e) => {
      let t = ((e.results[0][0].transcript) || '').trim();
      if (opts.digits) { const dd = asciiDigits(t).replace(/[^\d]/g, ''); if (dd) t = dd; }
      if (opts.append && inp.value.trim()) inp.value = inp.value.trim() + ' ' + t; else inp.value = t;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    };
    rec.onerror = () => { done(); toast('تعذّر التعرّف الصوتي (تحقّق من إذن الميكروفون)'); };
    rec.onend = done;
    try { rec.start(); } catch (e) { done(); }
    setTimeout(() => { try { if (_media.rec === rec) rec.stop(); } catch (e) {} }, 15000);   // أمان: أوقف بعد ١٥ث
  });
}
const scanAvail = () => ('BarcodeDetector' in window) && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
const audioRecAvail = () => (typeof MediaRecorder !== 'undefined') && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
// يضيف زر 📷 بجانب حقل لمسح باركود/QR على الوسم بالكاميرا
function attachScan(inputId) {
  if (!scanAvail()) return;
  const inp = document.getElementById(inputId); if (!inp || inp.dataset.scan) return; inp.dataset.scan = '1';
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'aux-btn scan-btn'; btn.textContent = '📷'; btn.title = 'مسح الوسم بالكاميرا';
  inp.insertAdjacentElement('afterend', btn);
  btn.addEventListener('click', () => openScanner(v => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); toast('تم مسح الوسم: ' + v); }));
}
async function openScanner(onCode) {
  releaseMedia();   // أغلق أي كاميرا/تسجيل سابق
  const root = document.getElementById('modalRoot');
  root.innerHTML = `<div class="modal-bg"><div class="modal"><h3>📷 مسح الوسم</h3>
    <video id="scanVid" playsinline muted style="width:100%;border-radius:10px;background:#000;max-height:60vh"></video>
    <div class="muted" style="margin-top:6px">وجّه الكاميرا نحو الباركود/الرمز على الوسم</div>
    <button class="btn outline" id="scanClose" style="margin-top:10px">إلغاء</button></div></div>`;
  const vid = document.getElementById('scanVid');
  let det = null; _media.scanStop = false;
  document.getElementById('scanClose').addEventListener('click', releaseMedia);
  root.querySelector('.modal-bg').addEventListener('click', e => { if (e.target.classList.contains('modal-bg')) releaseMedia(); });
  try {
    _media.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
    vid.srcObject = _media.stream; await vid.play();
    det = new window.BarcodeDetector();
  } catch (e) { releaseMedia(); toast('تعذّر فتح الكاميرا (تحقّق من الإذن)'); return; }
  const tick = async () => {
    if (_media.scanStop) return;
    try { const codes = await det.detect(vid); if (codes && codes.length) { const v = (codes[0].rawValue || '').trim(); if (v) { releaseMedia(); onCode(v); return; } } } catch (e) { /* تجاهل إطاراً */ }
    if (!_media.scanStop) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ===== الحالة العامة ===== */
let sb = null;        // عميل قاعدة البيانات المحلية (IndexedDB) — واجهة موحّدة from/rpc
let me = null;        // صف العضو الحالي (الصلاحيات)
const C = { animals: [], matings: [], pregnancies: [], births: [], vaccineTypes: [], vaccinations: [], treatments: [], treatmentTypes: [], backups: [], types: [], tips: [], notes: [], expenses: [], medstock: [] };
// جداول الحلال المعزولة بالمالك — تُحفظ نسخة خام في C._<key> ويُعرض في التطبيق حلالي فقط
const HERD_KEYS = ['animals', 'matings', 'pregnancies', 'births', 'vaccinations', 'treatments', 'expenses', 'medstock'];
const TABLES = {
  animals: 'mrahi_animals', matings: 'mrahi_matings', pregnancies: 'mrahi_pregnancies',
  births: 'mrahi_births', vaccineTypes: 'mrahi_vaccine_types', vaccinations: 'mrahi_vaccinations',
  treatments: 'mrahi_treatments', treatmentTypes: 'mrahi_treatment_types', backups: 'mrahi_backups',
  types: 'mrahi_types',
  expenses: 'mrahi_expenses',
  medstock: 'mrahi_med_stock',
};
function can(mod, act) {
  const m = (me && me.member) || currentMember();
  if (m.role === 'shepherd' && act === 'view') return mod === 'animals';
  return MrahiLogic.memberCan(m, act);
}
const isShepherd = () => currentMember().role === 'shepherd';
const isAdmin = () => { const m = (me && me.member) || currentMember(); return m.role === 'owner' || m.role === 'supervisor'; };
// مدير النظام: صلاحية منفصلة عن إدارة الحظيرة، تتحكّم بالمحتوى العام (النصائح والمعلومات)
const isSys = () => { const m = (me && me.member) || currentMember(); return m.role === 'owner'; };
// صف حلال يخصّني؟ (التطبيق يعرض حلالي فقط؛ المدير يرى الكل؛ الحلال المُشارَك يُعرض في شاشة مستقلة)
function mineHerdRow(r) { return true; }
const animalById = (id) => MrahiLogic.findAnimalById(C.animals, id); // رقم/نص/عربي — لا مساواة صارمة تخفي سجلاً موجوداً
// المعرّف الخارجي (الوسم) إن وُجد، وإلا الاسم، وإلا الرقم الداخلي الثابت #id
function displayText(a) { if (!a) return '—'; if (a.code) return String(a.code) + (a.name ? ' • ' + a.name : ''); if (a.name) return String(a.name); return 'غير مرقّمة'; }
// الرقم المعروض كوسم بشكله ولونه المختارين بدل رقم عادي (قرار المالك 2026-12-26)
function display(a) { if (!a) return '—'; if (a.code) return tagHtml(a) + (a.name ? ' <span class="tag-name">• ' + esc(a.name) + '</span>' : ''); if (a.name) return esc(a.name); return 'غير مرقّمة'; }
// رابط لأي بهيمة قابلة للانتقال: الضغط يفتح بطاقتها، ويوقف انتشار الضغط حتى لا يفتح البطاقة الحاوية بدلها
const animalLink = (a, label) => a ? `<span class="alink" data-alink="${a.id}" role="link" tabindex="0">${label != null ? label : display(a)}</span>` : '—';
// الأم: بالربط المباشر أولاً، وإلا مطابقة نصّية فريدة (رقم/اسم) لأنثى من نفس النوع
let _relCache = null;
function relIndex() {
  const arr = C.animals || [];
  if (!_relCache || _relCache.arr !== arr || _relCache.len !== arr.length) {
    _relCache = { arr, len: arr.length, index: MrahiLogic.relationIndex(arr) };
  }
  return _relCache.index;
}
function offspringOfAnimal(a) { return a ? MrahiLogic.offspringOf(a, C.animals, relIndex()) : []; }
function offspringSummaryOf(a) { return a ? MrahiLogic.offspringSummary(a, C.animals, relIndex()) : MrahiLogic.offspringSummary(null, []); }
/* صف مولود واحد في قائمة الإنجاب (قرار مالك 2026-12-27): الرقم/الوسم أو
   الاسم أو غير مرقّم، الجنس والعمر وبالحظيرة/تابع أو خارج بحالته وتاريخ
   الولادة. الضغط على الصف يفتح بطاقته ببروسيجر فتح البطاقة المركزي
   (data-aid + التفويض العام) ومنها التعديل؛ لا زر تعديل في الصف
   (قرار مالك 2026-12-27). يُستخدم في تبويب الإنجاب والنسب والبيانات ونافذة
   مواليد الأم، فلا قائمة إنجاب بصيغة وقائمة بصيغة أخرى. */
function offspringRowHtml(o) {
  const place = o.status === 'present' ? placeLabel(o) : (STATUS_ICON[o.status] || '') + ' ' + arOf(STATUS, o.status) + (exitDateOf(o) ? ' • ' + fmtDate(exitDateOf(o)) : '');
  // سطران متقاربان بعناصر كاملة لا تنكسر حرفاً حرفاً: الجنس والعمر، ثم
  // المكان/الحالة وتاريخ الولادة. الوسم/الاسم عمود مستقل فلا ينافس
  // النص على عرضه (لقطة مالك 2026-12-27).
  const line1 = [String(o.code || '').trim() ? '' : (o.name ? '' : 'غير مرقّمة'), esc(sexTerm(o)),
    ageTextOf(o) ? esc(ageLineOf(o)) : ''].filter(Boolean).map(x => `<span class="animal-part">${x}</span>`).join(' • ');
  const line2 = [esc(place), o.birth ? '🎂 ولادة ' + fmtDate(o.birth) : '']
    .filter(Boolean).map(x => `<span class="animal-part">${x}</span>`).join(' • ');
  return `<div class="card click animal-row offspring-row" data-aid="${o.id}" role="link" tabindex="0" style="margin:6px 0">
    <div class="animal-id li-title">${display(o)}</div>
    <div class="animal-main"><div class="li-sub animal-line">${line1}</div>${line2 ? `<div class="li-sub animal-line">${line2}</div>` : ''}</div>
  </div>`;
}
// ملخص الإنجاب: كل عدد عنصر كامل يلتفّ لسطر جديد عند ضيق العرض أو كبر
// الخط، لا نص واحد طويل يتداخل أو يُقصّ. الأرقام كتلة واحدة.
function offspringStatsHtml(list) {
  if (!list || !list.length) return '';
  const part = (label, n) => `<span class="offspring-stat">${label} <b class="num-block">${n}</b></span>`;
  return `<div class="offspring-stats muted">${[
    part('🟢 موجود', list.filter(o => o.status === 'present').length),
    part('بالحظيرة', list.filter(o => isHerdMember(o)).length),
    part('تابع لأمه', list.filter(o => isFollowingMother(o)).length),
    part('💰 مباعة', list.filter(o => o.status === 'sold').length),
    part('📉 نافقة', list.filter(o => o.status === 'dead').length),
    part('🎁 إهداء', list.filter(o => o.status === 'given').length),
  ].join('')}</div>`;
}
function offspringListHtml(summary) {
  if (!summary || !summary.total) return '';
  // قائمة واحدة بترتيب الولادة (الأحدث أولاً) حتى تبقى التوائم متجاورة،
  // مرقّمة وغير مرقّمة معاً كما وُلدت، لا مجموعتين تفرّقان التوأمين.
  return summary.list.map(offspringRowHtml).join('');
}
const motherAnimalOf = (a) => a ? (relIndex().motherByChild[a.id] || null) : null;
const fatherAnimalOf = (a) => a ? (relIndex().fatherByChild[a.id] || null) : null;
// رابط الحظيرة: ينقل لقائمة الحلال مفلترة بنوع البهيمة وحظيرتها (للموجودة فقط، حتى لا تختفي من القائمة)
// فحص تعارض الرقم والشكل واللون قبل أي إضافة/تعديل رقم: نفس الثلاثة في الحظيرة ممنوع،
 // ولون مختلف مسموح. يرجع true إن وُجد تعارض (ويعرضه بروابط للموجود) فيتوقف الحفظ.
function codeColorBlocked(candidates, excludeId) {
  candidates = (candidates || []).map(c => MrahiLogic.normalizeIdCandidate(c));
  const conflicts = MrahiLogic.batchCodeColorConflicts(C.animals, candidates, excludeId);
  if (!conflicts.length) return false;
  const lines = conflicts.map(c => {
    const col = String(c.candidate.tag_color || '').trim(), shp = String(c.candidate.tag_shape || '').trim(), plc = tagPlaceLabel(c.candidate.tag_place);
    const who = c.withinBatch ? '<div class="li-sub">مكرّر داخل الدفعة نفسها</div>' : '<div class="li-sub">موجود في الحظيرة:</div>' + c.existing.map(conflictCard).join('');
    return `<div class="card" style="margin:6px 0"><div class="li-title">⚠️ الرقم «${esc(c.candidate.code)}»${shp ? ' • الشكل ' + esc(shp) : ' • بلا شكل'}${col ? ' • اللون ' + esc(col) + colorDot(col) : ' • بلا لون'}${plc ? ' • ' + esc(plc) : ''}</div>${who}</div>`;
  }).join('');
  openModal('⛔ تعارض رقم وشكل ولون', `<div class="muted" style="margin-bottom:8px">لا يُحفظ رقم موجود بنفس الرقم والشكل واللون في الحظيرة. غيّر الرقم أو الشكل أو اللون ثم احفظ.</div>${lines}<button class="btn outline" id="cc_close" style="margin-top:8px">فهمت</button>`,
    () => { bindCards(document.getElementById('modalRoot')); const b = document.getElementById('cc_close'); if (b) b.addEventListener('click', () => { closeModal(); clearSaveBusy(); }); });
  return true;
}
const penLink = (a, icon) => { const n = animalPenName(a); const pre = icon === false ? '' : '🏠 '; return n ? (a.status === 'present' && a.pen_id != null ? `<span class="alink" data-penlink="${a.pen_id}" data-pentype="${esc(a.type || '')}" role="link" tabindex="0">${pre}${esc(n)}</span>` : pre + esc(n)) : ''; };   // الرقم الداخلي للنظام لا يُعرض في الواجهة (داخلي فقط)

// بطاقة بهيمة متعارضة بفروقاتها الظاهرة حتى تُميَّز عن صاحبة نفس الرقم واللون:
// تاريخ الترقيم، تاريخ الولادة، تاريخ انضمامها للحظيرة، العمر، الأم، الأب، المصدر، الحظيرة وغيرها.
// الحقول الفارغة محذوفة، والضغط على البطاقة ينقل لبطاقة البهيمة، وروابط الأم/الأب/الحظيرة تعمل داخلها.
function conflictCard(a) {
  const d = MrahiLogic.conflictDates(a, matureAgeFor(a.type));
  const mother = motherAnimalOf(a), father = fatherAnimalOf(a);
  const off = offspringOfAnimal(a).length;
  const joinedNote = d.joinedKind === 'buy' ? ' (تاريخ الشراء)'
    : d.joinedKind === 'maturity' ? (daysUntil(d.joinedDate) > 0 ? ' (متوقّع عند بلوغ عمر الاحتساب)' : ' (بلوغ عمر الاحتساب)')
    : d.joinedKind === 'entry' ? ' (تاريخ إدخالها)' : '';
  const rows = [
    d.codeDate ? row('🏷️ تاريخ الترقيم', fmtDate(d.codeDate) + (d.codeDateIsEntry ? ' <span class="muted">(تاريخ إدخالها)</span>' : '')) : '',
    a.birth ? row('🎂 تاريخ الولادة', fmtDate(a.birth)) : '',
    d.joinedDate && (!isExited(a) || a.joined_date) ? row(d.joinedKind === 'maturity' && daysUntil(d.joinedDate) > 0 ? '🌱 تاريخ بلوغ عمر الاحتساب المتوقع' : '🏠 تاريخ انضمامها للحظيرة', fmtDate(d.joinedDate) + (joinedNote ? ' <span class="muted">' + joinedNote.trim() + '</span>' : '')) : '',
    a.birth && ageTextOf(a) ? row('🎂 ' + ageLabelOf(a), ageTextOf(a)) : '',
    mother || a.mother_name ? row('🤱 الأم', mother ? animalLink(mother) : esc(a.mother_name)) : '',
    father || a.father_name ? row('🐏 الأب / الفحل', father ? animalLink(father, esc(a.father_name) || display(father)) : esc(a.father_name)) : '',
    row('المصدر', sourceLabelOf(a) + (a.source === 'purchased' && a.buy_date && d.joinedKind !== 'buy' ? ' • شراء ' + fmtDate(a.buy_date) : '')),
    !isExited(a) && animalPenName(a) ? row('🏠 الحظيرة', penLink(a, false)) : '',
    a.name ? row('الاسم', esc(a.name)) : '',
    a.color ? row('لون البهيمة', esc(a.color)) : '',
    a.tag_shape ? row('🔷 شكل الرقم/الوسم (صورة)', esc(a.tag_shape)) : '',
    a.tag_color ? row('🎨 لون الرقم/الوسم', esc(a.tag_color) + colorDot(a.tag_color)) : '',
    a.tag_place ? row('📍 مكان الرقم', esc(tagPlaceLabel(a.tag_place))) : '',
    !isExited(a) && purposeLabelOf(a) ? row('الغرض', purposeLabelOf(a)) : '',
    isExited(a) ? row('الحالة', arOf(STATUS, a.status) + (exitDateOf(a) ? ' — ' + fmtDate(exitDateOf(a)) : '')) : row('الاحتساب', countedShortLabel(a)),
    off ? row('👶 عدد إنجابها', String(off)) : '',
    a.notes ? row('ملاحظات', esc(a.notes)) : '',
  ].filter(Boolean).join('');
  return `<div class="card click animal-row" data-aid="${a.id}"><div class="animal-id li-title">${display(a)}</div><div class="animal-main"><div class="li-sub animal-line">${arOf(TYPES, a.type)} • ${esc(sexTerm(a))} • ${isExited(a) ? esc(arOf(STATUS, a.status)) : esc(placeLabel(a))}${!isExited(a) && animalPenName(a) ? ' • ' + penLink(a) : ''}</div>${rows}</div></div>`;
}
// مصطلحات الذكر/الأنثى حسب النوع والعمر (قابلة للتخصيص من الإعدادات؛ العمر غير المعروف = بالغ «أكثر من الحدّ»)
let _terms = null;
function loadTerms() { try { return JSON.parse(localStorage.getItem('mrahi_terms') || '{}') || {}; } catch (e) { return {}; } }
function termsMap() { if (_terms === null) _terms = loadTerms(); return _terms; }
function saveTerms(o) { guardWrite('admin'); try { localStorage.setItem('mrahi_terms', JSON.stringify(o)); } catch (e) {} _terms = null; }
function sexTerm(a) {
  const gen = arOf(SEX, a.sex);
  const T = termsMap()[a.type]; if (!T) return gen;
  const thr = parseInt(T.age, 10) || 0;
  const mo = a.birth ? ageMonths(a.birth, isExited(a) ? exitDateOf(a) : null) : null; // مصطلح الخارج يتوقف عند خروجه
  const young = mo != null && thr > 0 && mo < thr;
  const term = a.sex === 'male' ? (young ? T.ym : T.om) : (young ? T.yf : T.of);
  return (term && String(term).trim()) ? String(term).trim() : gen;
}
// تنبيهات مخصّصة: شرط (عمر بالأشهر و/أو تاريخ) + نطاق (نوع أو بهائم محدّدة) + رسالة
function loadReminders() { try { return JSON.parse(localStorage.getItem('mrahi_reminders') || '[]') || []; } catch (e) { return []; } }
function saveReminders(a) { guardWrite('admin'); try { localStorage.setItem('mrahi_reminders', JSON.stringify(a)); } catch (e) {} refreshNotifications().catch(() => { /* أفضل جهد */ }); }
function reminderMatches(r) {
  let list = C.animals.filter(a => a.status === 'present');
  if (r.type) list = list.filter(a => a.type === r.type);
  if (r.animals && r.animals.length) { const s = new Set(r.animals); list = list.filter(a => s.has(a.id)); }
  if (r.months) list = list.filter(a => { const mo = a.birth ? ageMonths(a.birth) : null; return mo != null && mo >= r.months; });
  if (r.date && todayStr() < r.date) list = [];   // تاريخ لم يحن بعد
  return list;
}
function activeReminders() { return loadReminders().filter(r => r.on !== false); }
/* ===== تنبيهات بهيمة واحدة (تُدار من شاشة التنبيهات العامة) =====
   تعريف مركزي في logic.js (normalizeAnimalAlert/alertAdvance/alertOccurrences)؛
   التخزين هنا localStorage بمفتاح mrahi_animal_alerts ويدخل النسخ والاستعادة
   (BACKUP_SETTING_KEYS + إعادة تعيين animal_id عند الاستعادة). */
const ALERT_KIND_AR = { treatment: '💊 تنبيه علاج', repeat_treatment: '🔁 تكرار علاج', other: '🔔 أخرى' };
function loadAnimalAlerts() {
  try { return window.MrahiLogic.normalizeAnimalAlerts(JSON.parse(localStorage.getItem('mrahi_animal_alerts') || '[]')); }
  catch (e) { return []; }
}
function saveAnimalAlerts(list) {
  if (!_internalWrite) guardWrite('edit');
  const norm = window.MrahiLogic.normalizeAnimalAlerts(list);
  localStorage.setItem('mrahi_animal_alerts', JSON.stringify(norm));
  refreshNotifications().catch(() => { /* أفضل جهد */ });
  return norm;
}
function alertsOfAnimal(id) {
  return loadAnimalAlerts().filter(x => Number(x.animal_id) === Number(id))
    .sort((x, y) => (window.MrahiLogic.alertEffectiveMs(x) || 0) - (window.MrahiLogic.alertEffectiveMs(y) || 0));
}
function alertWhenText(x) {
  const snoozed = x.snoozed_until && window.MrahiLogic.alertEffectiveMs(x) > window.MrahiLogic.alertDueMs(x);
  return fmtDate(x.date) + ' • الساعة ' + x.time + ' • ' + window.MrahiLogic.alertRepeatLabel(x)
    + (x.end_date ? ' • حتى ' + fmtDate(x.end_date) : '')
    + (snoozed ? ' • مؤجّل إلى ' + fmtDate(x.snoozed_until.slice(0, 10)) + ' ' + x.snoozed_until.slice(11, 16) : '');
}
function animalAlertsModal(a, fromAlerts) {
  const exited = isExited(a);
  const all = alertsOfAnimal(a.id);
  const upcoming = all.filter(x => x.status !== 'done');
  const ended = all.filter(x => x.status === 'done');
  const line = (x) => {
    const due = window.MrahiLogic.alertIsDue(x);
    return `<div class="card" style="margin:6px 0;${due ? 'background:#ffebee' : x.status === 'paused' ? 'opacity:.65' : ''}">
      <div class="li-title">${esc(ALERT_KIND_AR[x.kind] || '🔔 تنبيه')} — ${esc(x.title || 'تنبيه')}${due ? ' <span style="color:#c62828">⏰ حان موعده</span>' : ''}${x.status === 'paused' ? ' <span class="muted">(موقوف)</span>' : ''}${x.status === 'done' ? ' <span class="muted">(منتهٍ)</span>' : ''}</div>
      <div class="li-sub">${esc(alertWhenText(x))}${x.note ? ' • ' + esc(x.note) : ''}</div>
      ${can('animals', 'edit') ? `<div class="btn-row" style="margin-top:6px;flex-wrap:wrap">
        ${x.status === 'active' && !exited ? `<button class="btn sm" data-aldone="${x.id}">✅ إنجاز</button><button class="btn sm outline" data-alsnooze="${x.id}">⏰ تأجيل يوم</button><button class="btn sm outline" data-alpause="${x.id}">⏸ إيقاف</button>` : ''}
        ${x.status === 'paused' && !exited ? `<button class="btn sm" data-alresume="${x.id}">▶ تفعيل</button>` : ''}
        ${x.status !== 'done' && !exited ? `<button class="btn sm outline" data-aledit="${x.id}">تعديل</button>` : x.status !== 'done' ? `<button class="btn sm outline" data-alend="${x.id}">إنهاء</button>` : ''}${x.status !== 'done' && !exited ? `<button class="btn sm outline" data-alend="${x.id}">إنهاء</button>` : ''}
        <button class="btn sm danger" data-aldel="${x.id}">حذف</button></div>` : ''}
    </div>`;
  };
  openModal('🔔 تنبيهات ' + displayText(a), `
    ${exited ? '<div class="muted" style="margin-bottom:8px">سجل تاريخي متوقف — لا تنبيهات نشطة جديدة، والقائمة للاطلاع والحذف فقط.</div>' : ''}
    ${upcoming.length ? `<div class="li-title" style="margin:4px 2px">القادمة (${upcoming.length})</div>` + upcoming.map(line).join('') : (exited ? '' : '<div class="muted" style="margin-bottom:8px">لا تنبيهات لهذه البهيمة بعد.</div>')}
    ${ended.length ? `<div class="li-title" style="margin:10px 2px 4px">المنتهية (${ended.length})</div>` + ended.map(line).join('') : ''}
    ${!exited && can('animals', 'edit') ? `<button class="btn" id="al_add" style="margin-top:10px">➕ إضافة تنبيه</button>` : ''}`, () => {
    const upd = (fn) => { saveAnimalAlerts(loadAnimalAlerts().map(x => fn(x) || x)); animalAlertsModal(a, fromAlerts); if (fromAlerts) screenAlerts(); };
    const byId = (id) => loadAnimalAlerts().find(x => String(x.id) === String(id));
    const bind = (attr, fn) => document.querySelectorAll('[data-' + attr + ']').forEach(b => b.addEventListener('click', () => fn(b.dataset[attr])));
    bind('aldone', id => { upd(x => String(x.id) === String(id) ? window.MrahiLogic.alertAdvance(x) : null); toast('✅ أُنجز التنبيه'); });
    bind('alsnooze', id => { const d = new Date(Date.now() + 86400000); const until = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); upd(x => String(x.id) === String(id) ? Object.assign({}, x, { snoozed_until: until }) : null); toast('⏰ أُجّل يوماً'); });
    bind('alpause', id => upd(x => String(x.id) === String(id) ? Object.assign({}, x, { status: 'paused', paused_by_exit: false }) : null));
    bind('alresume', id => upd(x => String(x.id) === String(id) ? Object.assign({}, x, { status: 'active', paused_by_exit: false }) : null));
    bind('alend', id => upd(x => String(x.id) === String(id) ? Object.assign({}, x, { status: 'done', paused_by_exit: false, snoozed_until: '' }) : null));
    bind('aledit', id => { const x = byId(id); if (x) animalAlertFormModal(a, x, fromAlerts); });
    bind('aldel', async id => { guardWrite('delete'); if (!await confirm2('حذف هذا التنبيه؟')) return; saveAnimalAlerts(loadAnimalAlerts().filter(x => String(x.id) !== String(id))); toast('حُذف'); animalAlertsModal(a, fromAlerts); if (fromAlerts) screenAlerts(); });
    const add = document.getElementById('al_add'); if (add) add.addEventListener('click', () => animalAlertFormModal(a, null, fromAlerts));
  });
}
function animalAlertFormModal(a, existing, fromAlerts) {
  const isEdit = !!existing; const x = existing || {};
  const token = x.client_token || ('al-' + Date.now() + '-' + Math.floor(Math.random() * 1e9));
  openModal((isEdit ? 'تعديل تنبيه — ' : 'تنبيه جديد — ') + displayText(a), `
    ${fSelect('نوع التنبيه', 'al_kind', [{ k: 'treatment', ar: '💊 تنبيه علاج' }, { k: 'repeat_treatment', ar: '🔁 تكرار علاج' }, { k: 'other', ar: '🔔 أخرى' }], x.kind || 'treatment')}
    ${fInput('العنوان (مثال: جرعة المضاد، إعادة التطعيم)', 'al_title', x.title || '')}
    ${fInput('ملاحظة (اختياري)', 'al_note', x.note || '')}
    ${fInput('التاريخ', 'al_date', x.date || todayStr(), 'date')}
    ${fInput('الوقت', 'al_time', x.time || '08:00', 'time')}
    ${fSelect('التكرار', 'al_repeat', [{ k: 'once', ar: 'مرة واحدة' }, { k: 'daily', ar: 'يومي' }, { k: 'weekly', ar: 'أسبوعي' }, { k: 'monthly', ar: 'شهري' }, { k: 'every', ar: 'كل عدد أيام' }], x.repeat || 'once')}
    <div id="al_every_box" style="display:${x.repeat === 'every' ? '' : 'none'}">${fInput('كل كم يوم؟', 'al_every', x.every_days || 3, 'number', 'min="1" inputmode="numeric"')}</div>
    ${fInput('ينتهي التكرار بتاريخ (اختياري)', 'al_end', x.end_date || '', 'date')}
    <button class="btn" id="al_save" style="margin-top:8px">💾 حفظ التنبيه</button>`, () => {
    document.getElementById('al_repeat').addEventListener('change', (e) => { document.getElementById('al_every_box').style.display = e.target.value === 'every' ? '' : 'none'; });
    document.getElementById('al_save').addEventListener('click', saveHandler(async () => {
      const title = val('al_title').trim();
      if (!title) { await confirm2('اكتب عنوان التنبيه أولاً — لم يُحفظ شيء.', { title: 'لم يُحفظ', okText: 'فهمت' }); return; }
      const date = asciiDigits(val('al_date')).slice(0, 10);
      if (!date) { await confirm2('حدّد تاريخ التنبيه — لم يُحفظ شيء.', { title: 'لم يُحفظ', okText: 'فهمت' }); return; }
      const repeat = val('al_repeat');
      const obj = window.MrahiLogic.normalizeAnimalAlert({
        id: isEdit ? x.id : Date.now() + Math.floor(Math.random() * 1000),
        animal_id: a.id, kind: val('al_kind'), title, note: val('al_note').trim(),
        date, time: val('al_time') || '08:00', repeat,
        every_days: repeat === 'every' ? (parseInt(asciiDigits(val('al_every')), 10) || 0) : null,
        end_date: asciiDigits(val('al_end')).slice(0, 10),
        status: isEdit && x.status === 'paused' ? 'paused' : 'active', paused_by_exit: isEdit ? !!x.paused_by_exit : false,
        snoozed_until: '', client_token: token,
        created_at: x.created_at || new Date().toISOString(), updated_at: new Date().toISOString(),
      });
      if (!obj) { await confirm2('بيانات التنبيه غير صالحة — لم يُحفظ شيء.', { title: 'لم يُحفظ', okText: 'فهمت' }); return; }
      const list = loadAnimalAlerts();
      const i = list.findIndex(y => y.client_token === token || (isEdit && String(y.id) === String(x.id)));
      if (i >= 0) list[i] = obj; else list.push(obj);   // إعادة الحفظ لا تكرر
      saveAnimalAlerts(list);
      toast('تم الحفظ ✅');
      animalAlertsModal(a, fromAlerts); if (fromAlerts) screenAlerts();
      // إذن إشعارات الجهاز بصلاحية ظاهرة لا صامتة: شرح ثم حوار النظام الرسمي
      if (notifAvail() && !(await notifPermissionGranted())) {
        const ok = await confirm2('حُفظ التنبيه ويظهر داخل التطبيق عند موعده. لوصوله إشعاراً على جهازك حتى والتطبيق مغلق، اسمح بالإشعارات.', { okText: 'السماح بالإشعارات' });
        if (ok) { const granted = await requestNotifPermission(); refreshNotifications().catch(() => {}); if (!granted) toast('لم يُسمح بالإشعارات — التنبيه يعمل داخل التطبيق فقط', 4500); }
      }
    }));
  });
}


// إضافة تنبيه بهيمة من شاشة التنبيهات العامة: اختيار البهيمة أولاً
// (قرار مالك 2026-12-28: أيقونة جرس واضحة بجانب اسم/رقم البهيمة في بطاقتها، لا شريط عنوان)
function bellAddModal() {
  const present = C.animals.filter(x => x.status === 'present')
    .sort((x, y) => (arOf(TYPES, x.type) + displayText(x)).localeCompare(arOf(TYPES, y.type) + displayText(y), 'ar'));
  if (!present.length) { toast('لا بهائم موجودة لإضافة تنبيه لها'); return; }
  openModal('🔔 إضافة تنبيه', `
    ${fSelect('البهيمة', 'bell_animal', present.map(x => ({ k: String(x.id), ar: arOf(TYPES, x.type) + ' — ' + displayText(x) })), String(present[0].id))}
    <button class="btn" id="bell_pick" style="margin-top:8px">متابعة</button>`, () => {
    document.getElementById('bell_pick').addEventListener('click', () => {
      const an = animalById(val('bell_animal'));
      if (an) animalAlertFormModal(an, null, true);
    });
  });
}

/* ===== طبقة البيانات ===== */
// ترحيل آمن عند أول فتح فوق نسخة قديمة (قرار مالك 2026-12-29): الحقول
// الناقصة مثل الرقم تُضاف فارغة/آمنة والأسماء القديمة تُرقّى، بلا حذف
// أو ضياع؛ نسخة قبل الترحيل وعدّادات قبل/بعد وتقرير عربي، وفشل بلا مسح.
async function migrateLocalDataOnce() {
  let done = 0;
  try { done = parseInt(localStorage.getItem('mrahi_local_schema_version') || '0', 10) || 0; } catch (e) {}
  if (done >= MrahiLogic.LOCAL_SCHEMA_VERSION) return null;
  const input = {};
  ['animals','matings','pregnancies','births','vaccineTypes','vaccinations','treatments','treatmentTypes','expenses','medstock','types','notes','tips']
    .forEach(k => { input[k] = C[k] || []; });
  const { tables, report } = MrahiLogic.migrateLocalTables(input);
  if (!report.ok) throw new Error('تعذّر ترحيل البيانات القديمة: اختلفت العدّادات قبل الترحيل وبعده — لم يُحذف شيء');
  if (report.changedRecords > 0) {
    const snap = snapshot('pre-migration');
    const filename = 'حلالي-قبل-الترحيل-' + stamp() + '.json';
    snap.backupFile = filename;
    let backed = false;
    if (await sfGetFolder()) backed = (await saveBackupExternal(filename, JSON.stringify(snap, null, 2), false)).ok;
    if (!backed) {
      const ins = await sb.from('mrahi_backups').insert({ label: 'تلقائية قبل ترحيل البيانات القديمة ' + fmtDateTime(new Date().toISOString()), payload: snap, animals_count: C.animals.length });
      if (ins.error) throw new Error('تعذّرت نسخة قبل الترحيل — لم تُرحَّل البيانات ولم يُحذف شيء');
    }
    const storeOf = k => TABLES[k] || ({ notes: 'mrahi_notes', tips: 'mrahi_tips' })[k];
    for (const key of Object.keys(tables)) {
      if (!Array.isArray(tables[key]) || !storeOf(key)) continue;
      for (let i = 0; i < tables[key].length; i++) {
        if (JSON.stringify(tables[key][i]) === JSON.stringify(input[key][i])) continue;
        const rec = tables[key][i];
        if (rec.id == null) throw new Error('سجل قديم بلا رقم داخلي في ' + key + ' — لم يُحذف شيء');
        const upd = await sb.from(storeOf(key)).update(rec).eq('id', rec.id);
        if (upd.error) throw new Error('تعذّر ترحيل سجل في ' + key + ': ' + (upd.error.message || upd.error) + ' — نسخة قبل الترحيل محفوظة ولم يُحذف شيء');
      }
      const check = await sb.from(storeOf(key)).select('*');
      if (check.error || (check.data || []).length !== report.countsBefore[key])
        throw new Error('اختلف عدد ' + key + ' بعد الترحيل — نسخة قبل الترحيل محفوظة');
    }
  }
  Object.keys(tables).forEach(k => { if (Array.isArray(tables[k])) C[k] = tables[k]; });
  try {
    localStorage.setItem('mrahi_local_schema_version', String(MrahiLogic.LOCAL_SCHEMA_VERSION));
    localStorage.setItem('mrahi_last_migration_report', JSON.stringify({ at: new Date().toISOString(), ...report }));
  } catch (e) {}
  if (report.changedRecords > 0)
    toast('رُحّلت بياناتك القديمة بلا ضياع ✅ ' + report.totalBefore + ' سجل قبل و' + report.totalAfter + ' بعد، أُضيف ' + report.addedFields + ' حقل ناقص ورُقّي ' + report.upgraded + ' اسم قديم', 7000);
  return report;
}
async function loadAll() {
  const keys = Object.keys(TABLES);
  const results = await Promise.all(keys.map(k => sb.from(TABLES[k]).select('*')));
  keys.forEach((k, i) => {
    const data = results[i].error ? [] : (results[i].data || []);
    if (HERD_KEYS.includes(k)) { C['_' + k] = data; C[k] = data.filter(r => mineHerdRow(r)); }
    else C[k] = data;
  });
  // أنواع الحلال القابلة للإدارة (تُحدّث القائمة العامة TYPES)
  try {
    const tr = await sb.from('mrahi_types').select('*');
    C.types = tr.error ? [] : (tr.data || []);
    if (C.types.length) TYPES = C.types.slice().sort((a, b) => (a.sort || 0) - (b.sort || 0)).map(t => ({ k: t.key, ar: t.ar, gest: t.gest, puberty: t.puberty, weaning: t.weaning }));
  } catch (e) { /* تجاهل */ }
  // النصائح والملاحظات تُجلب قبل الترحيل لتدخل نسخة ما قبله وعدّاداته
  try {
    const tp = await sb.from('mrahi_tips').select('*');
    C.tips = tp.error ? [] : (tp.data || []);
  } catch (e) { C.tips = []; }
  try {
    const nt = await sb.from('mrahi_notes').select('*');
    C.notes = nt.error ? [] : (nt.data || []);
  } catch (e) { C.notes = []; }
  await migrateLocalDataOnce();
  await migratePensToIds(); // ترحيل الحظائر من الاعتماد على الاسم إلى رقم داخلي ثابت (مرة واحدة)
  _internalWrite++;
  try {
    if (!isShepherd()) { await autoSeedTypes(); await autoSeedVaccines(); await autoSeedTreatments(); await autoUpgradeLibrary(); }
  } finally { _internalWrite--; }
  try { await sb.rpc('mrahi_purge_trash'); } catch (e) { /* تنظيف أفضل جهد */ }
  maybeRefreshNotifications();   // أفضل جهد، غير مُنتظَرة — تُحدّث إشعارات الجهاز المجدولة إن كان الإذن ممنوحاً
}
// خرائط أنواع البهائم: من المفاتيح الإنجليزية إلى الأسماء العربية في التطبيق
const SMALL_RUM = ['نعيم', 'حري', 'نجد', 'غنم', 'ماعز'];                 // الأغنام بأنواعها والماعز
const ALL_LIVE = ['إبل', 'نعيم', 'حري', 'نجد', 'غنم', 'ماعز', 'بقر'];   // كل الأنواع
const SR_CATTLE = SMALL_RUM.concat(['بقر']);                            // أغنام/ماعز + بقر
const VAC_NOTE = 'استرشادي — راجع نشرة المنتج والطبيب البيطري';
const LIB_VERSION = 3;
const LIB_DATA_VERSION = 1;   // ارفعه عند تحديث مكتبة التطعيمات/الأدوية ليصل الجديد تلقائياً للأجهزة المُحدّثة
const LIB_DISCLAIMER = 'ℹ️ بيانات استرشادية من مصادر عامة (WOAH/FAO/FARAD/نشرات الشركات). نشرة المنتج المُستخدَم هي المرجع القانوني، والاستخدام في الماعز/الإبل غالباً خارج التسمية فتُمدَّد مدة التحريم — راجع الطبيب البيطري.';
// مكتبة التطعيمات المُسندة (WOAH/OIE، FAO، نشرات MSD/Ceva، Merck) — تُبذَر مرة واحدة وتُتاح بزر «استيراد المكتبة».
// كل عنصر: { name, species(عربية), usage(الأمراض), age(العمر/المنشّطة/التكرار), valid(أيام الحماية), milk, meat, route, source }
const VACCINE_LIB = [
  { name: 'التسمّم المعوي/الكلوستريديا (متعدد)', species: SR_CATTLE, usage: 'التسمّم المعوي، الكلوة اللينة، الوذمة الخبيثة، الكزاز', age: 'الأولى من ٢-٣ أسابيع (جرعتان)، منشّطة بعد ٤-٦ أسابيع، ثم سنوياً', valid: 365, milk: 0, meat: 0, route: 'تحت الجلد', source: 'MSD Heptavac-P / Ceva Coglavax' },
  { name: 'التسمّم الدموي (الباستريلا)', species: SR_CATTLE, usage: 'التهاب رئوي باستريلي وتسمّم دموي', age: 'من ٣ أسابيع (جرعتان)، منشّطة بعد ٤-٦ أسابيع، ثم سنوياً', valid: 365, milk: 0, meat: 0, route: 'تحت الجلد', source: 'MSD Ovivac-P / Heptavac-P SPC' },
  { name: 'طاعون المجترات الصغيرة (PPR)', species: SMALL_RUM, usage: 'طاعون المجترات الصغيرة (فيروسي)', age: 'من ٤ أشهر، لقاح حي — كل ٣ سنوات', valid: 1095, milk: 0, meat: 0, route: 'تحت الجلد', source: 'FAO/WOAH؛ سلالة Nigeria 75/1' },
  { name: 'جدري الأغنام والماعز', species: SMALL_RUM, usage: 'الجدري (فيروسي)', age: 'من ٣ أشهر (من ٣ أسابيع وقت التفشي)، سنوياً', valid: 365, milk: 0, meat: 0, route: 'تحت الجلد', source: 'WOAH Terrestrial Manual 3.7.12' },
  { name: 'الحمى القلاعية (FMD)', species: SR_CATTLE, usage: 'الحمى القلاعية (فيروسي متعدد العترات)', age: 'من شهرين-٤ أشهر (جرعتان بفارق ٤ أسابيع)، كل ٦ أشهر', valid: 180, milk: 0, meat: 0, route: 'عضلي/تحت الجلد', source: 'WOAH FMD + MSD Vet Manual' },
  { name: 'البروسيلا Rev-1', species: SMALL_RUM, usage: 'الإجهاض المُعدي (بروسيلا) — لقاح حي', age: '٣-٥ أشهر، جرعة واحدة (الملتحمة مفضّلة)', valid: 0, milk: 0, meat: 0, route: 'ملتحمي/تحت الجلد', source: 'WOAH Rev.1 Manual', notes: 'للإناث فقط وبحذر — خطر على الإنسان عند الوخز' },
  { name: 'مرض اللسان الأزرق', species: SR_CATTLE, usage: 'اللسان الأزرق (فيروسي، حسب العترة)', age: 'من شهر واحد، سنوياً', valid: 365, milk: 0, meat: 0, route: 'تحت الجلد', source: 'WOAH؛ نشرات اللقاح المعطّل' },
  { name: 'الجمرة الخبيثة (الأنثراكس)', species: ALL_LIVE, usage: 'الجمرة الخبيثة (جرثومية)', age: '٣-٦ أشهر، سنوياً (كل ٦ أشهر بالمناطق عالية الخطورة)', valid: 365, milk: 0, meat: 21, route: 'تحت الجلد', source: 'Merck Vet Manual + MSD Anthravax', notes: 'لقاح حي (Sterne 34F2)' },
  { name: 'الكزاز (توكسويد)', species: SR_CATTLE, usage: 'الكزاز (المطثية الكزازية)', age: 'من ٣-٤ أسابيع (ضمن مجموعة الكلوستريديا)، سنوياً', valid: 365, milk: 0, meat: 0, route: 'تحت الجلد', source: 'MSU/UNL CDT guidance' },
  { name: 'جدري الإبل', species: ['إبل'], usage: 'جدري الإبل (فيروسي)', age: 'من ٦-٩ أشهر، لقاح حي — حماية عدة سنوات', valid: 1825, milk: 0, meat: 0, route: 'تحت الجلد', source: 'WOAH Terrestrial Manual 3.5.1' },
  { name: 'التهاب الجلد العقدي (LSD)', species: ['بقر'], usage: 'التهاب الجلد العقدي (فيروسي)', age: 'من ٦ أشهر، لقاح حي — سنوياً', valid: 365, milk: 0, meat: 0, route: 'تحت الجلد', source: 'WOAH؛ دراسات مدة المناعة' },
  { name: 'حمى الوادي المتصدّع (RVF)', species: ALL_LIVE, usage: 'حمى الوادي المتصدّع (فيروسي)', age: 'من ٦ أشهر (Smithburn حي — يُتجنّب في الحوامل)، كل ~٣ سنوات', valid: 1095, milk: 0, meat: 0, route: 'تحت الجلد', source: 'WOAH RVF disease card' },
  { name: 'الالتهاب الرئوي البلوري للماعز (CCPP)', species: ['ماعز'], usage: 'ذات الجنب الرئوي المُعدي للماعز (Mccp)', age: 'من ١٠ أسابيع، جرعة واحدة — سنوياً', valid: 365, milk: 0, meat: 0, route: 'تحت الجلد', source: 'WOAH Terrestrial Manual 3.7.4' },
  { name: 'الإجهاض المُعدي/المتدثّرة (EAE)', species: SMALL_RUM, usage: 'الإجهاض الحُبيبي (متدثّرة)', age: 'من ٥ أشهر، قبل التلقيح بـ٤ أسابيع على الأقل', valid: 365, milk: 0, meat: 0, route: 'تحت الجلد/عضلي', source: 'MSD/Ceva EAE SPC' },
  { name: 'داء الكلب (السعار)', species: ALL_LIVE, usage: 'داء الكلب (فيروسي)', age: 'من ٣ أشهر، منشّطة بعد سنة، ثم سنوياً', valid: 365, milk: 0, meat: 0, route: 'عضلي/تحت الجلد', source: 'Merck/MSD Nobivac Rabies' },
];
// تحويل المكتبة إلى صفوف جدول أنواع التطعيمات (تحليل أسماء الأنواع إلى مفاتيحها)
function vaccineRowsFromLib() {
  return VACCINE_LIB.map(v => ({
    name: v.name, usage: v.usage || '', dose: '', recommended_age: v.age || '',
    validity_days: v.valid || 0, milk_withdrawal_days: v.milk || 0, meat_withdrawal_days: v.meat || 0,
    withdrawal_days: Math.max(v.milk || 0, v.meat || 0),
    species: (v.species || []).map(ar => (TYPES.find(x => x.ar === ar) || {}).k).filter(Boolean),
    notes: [v.notes || VAC_NOTE, v.route ? 'طريق الإعطاء: ' + v.route : ''].filter(Boolean).join(' • '),
    source: v.source || '',
  }));
}
// بذر أنواع الحلال الافتراضية في القاعدة لتصبح قابلة للتعديل (الاسم/مدة الحمل/سن البلوغ/سن الفطام)
async function autoSeedTypes() {
  if (C.types.length) return;                        // توجد أنواع ⇒ لا بذر
  let done = false; try { done = !!localStorage.getItem('mrahi_types_seeded'); } catch (e) { /* تجاهل */ }
  if (done) return;
  let added = 0;
  try {
    let sort = 10;
    for (const t of [
      { key: 'camel', ar: 'إبل', gest: 390, puberty: 36, weaning: 12 },
      { key: 'sheep', ar: 'غنم', gest: 150, puberty: 7, weaning: 3 },
      { key: 'goat', ar: 'ماعز', gest: 150, puberty: 7, weaning: 3 },
      { key: 'cattle', ar: 'بقر', gest: 283, puberty: 15, weaning: 7 },
    ]) { await dbInsert('types', { ...t, sort }); sort += 10; added++; }
  } catch (e) { return; }                            // في حال أي خطأ تبقى الأنواع الافتراضية
  if (added) {
    try { localStorage.setItem('mrahi_types_seeded', '1'); } catch (e) { /* تجاهل */ }
    const r = await sb.from('mrahi_types').select('*');
    C.types = r.error ? C.types : (r.data || []);
    if (C.types.length) TYPES = C.types.slice().sort((a, b) => (a.sort || 0) - (b.sort || 0)).map(t => ({ k: t.key, ar: t.ar, gest: t.gest, puberty: t.puberty, weaning: t.weaning }));
  }
}
async function autoSeedVaccines() {
  if (C.vaccineTypes.length) return;                 // توجد بيانات مسبقاً ⇒ لا تعبئة
  let done = false; try { done = !!localStorage.getItem('mrahi_vaccine_types_seeded'); } catch (e) { /* تجاهل */ }
  if (done) return;
  try {
    const { error } = await sb.from(TABLES.vaccineTypes).insert(vaccineRowsFromLib()); // إدراج دفعة واحدة
    if (error) return;                               // غالباً قبل تشغيل الترقية (عمود species) ⇒ يُعاد لاحقاً
  } catch (e) { return; }
  try { localStorage.setItem('mrahi_vaccine_types_seeded', '1'); } catch (e) { /* تجاهل */ }
  const r = await sb.from(TABLES.vaccineTypes).select('*');
  C.vaccineTypes = r.error ? C.vaccineTypes : (r.data || []);
}
// استيراد يدوي للمكتبة الموصى بها — يضيف الأنواع الناقصة فقط (للمستخدمين الذين بُذِروا سابقاً)
async function importVaccineLib() {
  guardWrite('admin');
  const have = new Set((C.vaccineTypes || []).map(v => (v.name || '').trim()));
  const toAdd = vaccineRowsFromLib().filter(r => !have.has(r.name.trim()));
  if (!toAdd.length) { toast('مكتبة التطعيمات محدّثة — لا جديد'); return; }
  if (!await confirm2(`إضافة ${toAdd.length} نوع تطعيم موصى به للمكتبة؟`)) return;
  const ok = await guard(async () => { const { error } = await sb.from(TABLES.vaccineTypes).insert(toAdd); if (error) throw error; });
  if (ok) { toast(`أُضيف ${toAdd.length} نوع تطعيم`); await loadAll(); screenVaccineTypes(); }
}
// تطبيع اسم المكتبة لكشف التكرار: إزالة ما بين الأقواس واللاتيني والأرقام والتشكيل وتوحيد الحروف
function libNormName(s) {
  return String(s || '')
    .replace(/[\(（][^)）]*[\)）]/g, ' ')        // ما بين الأقواس (مثل FMD/الأنثراكس)
    .replace(/[A-Za-z0-9\-+./]+/g, ' ')           // اللاتيني والأرقام والرموز (Rev-1, LA200)
    .replace(/[ً-ْ]/g, '')              // التشكيل
    .replace(/[إأآا]/g, 'ا').replace(/[ىي]/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ').trim();
}
// درجة اكتمال إدخال (لاختيار الأنسب للإبقاء عند التكرار)
function libScore(r) {
  let n = 0;
  ['source', 'dose', 'usage', 'treats', 'recommended_age', 'notes'].forEach(k => { if (r[k] && String(r[k]).trim()) n++; });
  if (r.meat_withdrawal_days != null) n++;
  if (r.milk_withdrawal_days != null) n++;
  if (Array.isArray(r.species) && r.species.length) n++;
  if (r.validity_days) n++;
  return n;
}
// كشف التكرار وحذف المكرر (يُبقي الأكمل، وينقل الباقي إلى سلة المحذوفات بعد التأكيد)
function dedupeLibrary(kind) {
  const list = ((kind === 'vaccineTypes' ? C.vaccineTypes : C.treatmentTypes) || []).slice();
  const groups = {};
  list.forEach(r => { const k = libNormName(r.name); if (!k) return; (groups[k] = groups[k] || []).push(r); });
  const removals = [];
  Object.values(groups).forEach(g => {
    if (g.length < 2) return;
    const sorted = g.slice().sort((a, b) => libScore(b) - libScore(a) || (b.id || 0) - (a.id || 0));
    removals.push({ keep: sorted[0], drop: sorted.slice(1) });
  });
  const dropCount = removals.reduce((s, r) => s + r.drop.length, 0);
  if (!dropCount) { toast('لا يوجد تكرار'); return; }
  const html = removals.map(r => `<div style="padding:6px 0;border-bottom:1px solid #eee">
      <div class="li-sub" style="color:var(--green)">✅ يبقى: ${esc(r.keep.name)}</div>
      <div class="li-sub" style="color:#c62828">🗑️ يُحذف: ${r.drop.map(d => esc(d.name)).join('، ')}</div></div>`).join('');
  openModal(`كشف التكرار (${dropCount})`, `<div class="muted" style="margin-bottom:6px">سيُبقى الإدخال الأكمل بياناتٍ، ويُنقل المكرر إلى سلة المحذوفات (يمكن استعادته).</div>${html}<button class="btn danger" id="dedup_go" style="margin-top:8px">حذف المكرر (${dropCount})</button>`, () => {
    document.getElementById('dedup_go').addEventListener('click', async () => {
      const ok = await guard(async () => { for (const r of removals) for (const d of r.drop) await dbDelete(kind, d.id); });
      if (ok) { closeModal(); toast(`حُذف ${dropCount} مكرر`); await loadAll(); (kind === 'vaccineTypes' ? screenVaccineTypes : screenTreatmentTypes)(); }
    });
  });
}
async function importTreatmentLib() {
  guardWrite('admin');
  const have = new Set((C.treatmentTypes || []).map(t => (t.name || '').trim()));
  const rows = treatmentRowsFromLib().filter(r => !have.has(r.name.trim()));
  if (!rows.length) { toast('مكتبة العلاجات محدّثة — لا جديد'); return; }
  if (!await confirm2(`إضافة ${rows.length} نوع علاج موصى به للمكتبة؟`)) return;
  const ok = await guard(async () => { const { error } = await sb.from(TABLES.treatmentTypes).insert(rows); if (error) throw error; });
  if (ok) { toast(`أُضيف ${rows.length} نوع علاج`); await loadAll(); screenTreatmentTypes(); }
}
// تحويل صفوف library.json (لقاحات/أدوية) إلى صفوف جداول التطبيق
function vaccineRowFromJson(v) {
  return { name: v.name, usage: v.usage || '', dose: '', recommended_age: v.age || '',
    validity_days: v.valid || 0, milk_withdrawal_days: v.milk || 0, meat_withdrawal_days: v.meat || 0,
    withdrawal_days: Math.max(v.milk || 0, v.meat || 0),
    species: (v.species || []).map(ar => (TYPES.find(x => x.ar === ar) || {}).k).filter(Boolean),
    notes: [v.notes || VAC_NOTE, v.route ? 'طريق الإعطاء: ' + v.route : ''].filter(Boolean).join(' • '), source: v.source || '' };
}
function treatmentRowFromJson(t) {
  const formAr = (t.form || '').split('/')[0];
  return { name: t.name, form: (TREAT_FORM.find(f => f.ar === formAr) || {}).k || null, dose: t.dose || '', duration_days: 0,
    withdrawal_days: t.meat == null ? 0 : t.meat, milk_withdrawal_days: t.milk, meat_withdrawal_days: t.meat,
    species: (t.species || []).map(ar => (TYPES.find(x => x.ar === ar) || {}).k).filter(Boolean),
    treats: t.treats || '', notes: t.notes || '', source: t.source || '' };
}
// تحديث مكتبة الأدوية واللقاحات من الإنترنت (إن توفّر) — يضيف الناقص ويحدّث البيانات المُسندة
const LIBRARY_JSON_URL = 'https://github.com/alaoufi/Hlaly/releases/download/apk-latest/library.json';
async function fetchLibraryJson() {
  try {
    const P = window.Capacitor && window.Capacitor.Plugins;
    if (P && P.CapacitorHttp) { const r = await P.CapacitorHttp.get({ url: LIBRARY_JSON_URL, headers: { 'Cache-Control': 'no-cache' } }); return typeof r.data === 'string' ? JSON.parse(r.data) : r.data; }
    const resp = await fetch(LIBRARY_JSON_URL, { cache: 'no-store' }); return await resp.json();
  } catch (e) { return null; }
}
async function updateLibraryFromInternet(manual) {
  const data = await fetchLibraryJson();
  if (!data || !Array.isArray(data.vaccines) || !Array.isArray(data.treatments)) { if (manual) toast('تعذّر جلب التحديث (تحقّق من الإنترنت)'); return; }
  let stored = 0; try { stored = parseInt(localStorage.getItem('mrahi_lib_online_ver') || '0', 10) || 0; } catch (e) { /* تجاهل */ }
  if (!manual && (data.version || 0) <= stored) return;   // لا جديد (تحديث تلقائي صامت)
  // يُحدَّث الصفّ فقط إن اختلفت بياناته المُسندة (تفادي إعادة كتابة المتطابق وتكدّس الأرشيف)
  const diff = (ex, r, keys) => keys.some(k => String(ex[k] == null ? '' : ex[k]) !== String(r[k] == null ? '' : r[k]));
  const VK = ['usage', 'recommended_age', 'validity_days', 'milk_withdrawal_days', 'meat_withdrawal_days', 'source'];
  const TK = ['form', 'dose', 'withdrawal_days', 'milk_withdrawal_days', 'meat_withdrawal_days', 'treats', 'source'];
  let added = 0, updated = 0;
  const ok = await guard(async () => {
    for (const v of data.vaccines) {
      const r = vaccineRowFromJson(v); const ex = (C.vaccineTypes || []).find(x => (x.name || '').trim() === r.name.trim());
      if (ex) { if (diff(ex, r, VK)) { await dbUpdate('vaccineTypes', ex.id, r, true); updated++; } } else { await dbInsert('vaccineTypes', r); added++; }
    }
    for (const t of data.treatments) {
      const r = treatmentRowFromJson(t); const ex = (C.treatmentTypes || []).find(x => (x.name || '').trim() === r.name.trim());
      if (ex) { if (diff(ex, r, TK)) { await dbUpdate('treatmentTypes', ex.id, r, true); updated++; } } else { await dbInsert('treatmentTypes', r); added++; }
    }
  });
  if (ok) {
    try { localStorage.setItem('mrahi_lib_online_ver', String(data.version || 0)); } catch (e) { /* تجاهل */ }
    await loadAll();
    if (manual) { toast(`تم التحديث من الإنترنت: +${added} جديد، ${updated} مُحدَّث`); if (location.hash.indexOf('vaccine') >= 0) screenVaccineTypes(); else if (location.hash.indexOf('treatment') >= 0) screenTreatmentTypes(); }
  } else if (manual) { toast('تعذّر حفظ التحديث'); }
}
// مكتبة الأدوية المُسندة (FARAD للتحريم، نشرات الشركات/EMA للجرعة، Merck) — تُبذَر مرة واحدة وتُتاح بزر «استيراد المكتبة».
// مدد التحريم تقريبية وللّحم/الحليب؛ الاستخدام في الماعز/الإبل غالباً خارج التسمية فتُمدَّد. نشرة المنتج هي المرجع.
// كل عنصر: { name, form(عربي), species(عربية), dose, treats, meat, milk(null=ممنوع للحليب), source, notes }
const TREATMENT_LIB = [
  { name: 'أوكسي تتراسيكلين (قصير المفعول)', form: 'إبر', species: ALL_LIVE, dose: '٦-١١ ملغم/كغم عضل/وريد كل ٢٤ ساعة', treats: 'التهاب رئوي، عين وردية، عدوى عامة', meat: 22, milk: 4, source: 'FARAD extralabel OTC', notes: 'خارج التسمية بالأغنام/الماعز' },
  { name: 'أوكسي تتراسيكلين طويل المفعول (LA200)', form: 'إبر', species: ALL_LIVE, dose: '٢٠ ملغم/كغم تحت الجلد كل ٤٨-٧٢ ساعة', treats: 'التهاب رئوي، عدوى عامة، كلاميديا', meat: 28, milk: 7, source: 'FARAD/cattle SPC', notes: 'خارج التسمية بالأغنام/الماعز — مدّد الفترة' },
  { name: 'بنسلين بروكايين G', form: 'إبر', species: ALL_LIVE, dose: '٢٠٠٠٠-٤٤٠٠٠ وحدة/كغم عضل كل ٢٤ ساعة', treats: 'عدوى موجبة الغرام، تسمّم معوي، عرج', meat: 9, milk: 2, source: 'FARAD small ruminants', notes: 'الجرعات الأعلى خارج التسمية تُطيل الفترة' },
  { name: 'بنسلين-ستربتومايسين', form: 'إبر', species: ALL_LIVE, dose: '١ مل/٢٥ كغم عضل كل ٢٤ ساعة', treats: 'عدوى عامة مختلطة، تنفسي', meat: 35, milk: 4, source: 'نشرة Norbrook/MSD', notes: 'ستربتومايسين يُطيل فترة اللحم؛ خارج التسمية' },
  { name: 'أموكسيسيلين طويل المفعول', form: 'إبر', species: ALL_LIVE, dose: '١٥ ملغم/كغم عضل كل ٤٨ ساعة', treats: 'تنفسي، التهاب ضرع، عدوى عامة', meat: 28, milk: 4, source: 'MSD Betamox LA؛ EMA MRL', notes: 'خارج التسمية في الماعز عادة' },
  { name: 'سيفتيوفور', form: 'إبر', species: SR_CATTLE, dose: '١-٢ ملغم/كغم تحت الجلد كل ٢٤ ساعة', treats: 'تنفسي، عرج، عدوى حادة', meat: 8, milk: 0, source: 'FARAD؛ Excenel/Naxcel', notes: 'يُمنع رفع الجرعة خارج التسمية' },
  { name: 'إنروفلوكساسين', form: 'إبر', species: ALL_LIVE, dose: '٥ ملغم/كغم تحت الجلد كل ٢٤ ساعة', treats: 'تنفسي، عدوى سالبة الغرام', meat: 14, milk: null, source: 'Baytril SPC؛ EMA', notes: 'الفلوروكينولونات مقيّدة خارج التسمية' },
  { name: 'فلورفينيكول', form: 'إبر', species: SR_CATTLE, dose: '٢٠ ملغم/كغم عضل كل ٤٨ ساعة أو ٤٠ تحت الجلد مرة', treats: 'تنفسي (مانهيميا، باستوريلا)', meat: 30, milk: null, source: 'Nuflor SPC؛ FARAD', notes: 'يُمنع في حيوانات الحليب' },
  { name: 'تايلوسين', form: 'إبر', species: SR_CATTLE, dose: '١٠ ملغم/كغم عضل كل ٢٤ ساعة', treats: 'تنفسي، ميكوبلازما، عرج', meat: 21, milk: 4, source: 'Tylan SPC؛ FARAD', notes: 'خارج التسمية بالأغنام/الماعز' },
  { name: 'تلميكوسين', form: 'إبر', species: ['نعيم', 'حري', 'نجد', 'غنم', 'بقر'], dose: '١٠ ملغم/كغم تحت الجلد مرة واحدة', treats: 'تنفسي (مانهيميا/باستوريلا)', meat: 28, milk: null, source: 'Micotil SPC', notes: 'قاتل للإنسان عند الحقن الخاطئ — تحت الجلد فقط، يُتجنّب بالماعز' },
  { name: 'تولاثرومايسين', form: 'إبر', species: SR_CATTLE, dose: '٢٫٥ ملغم/كغم تحت الجلد مرة واحدة', treats: 'تنفسي، عين وردية، عرج', meat: 35, milk: null, source: 'Draxxin SPC؛ EMA', notes: 'يُمنع في حيوانات الحليب' },
  { name: 'سلفاديازين-ترايميثوبريم', form: 'إبر', species: ALL_LIVE, dose: '١٥ ملغم/كغم عضل/فموي كل ٢٤ ساعة', treats: 'تنفسي، إسهال، عدوى عامة', meat: 14, milk: 3, source: 'Norodine/Tribrissen؛ FARAD', notes: 'خارج التسمية؛ السلفا تُطيل الفترة' },
  { name: 'جنتاميسين', form: 'إبر', species: SR_CATTLE, dose: '٢-٤ ملغم/كغم عضل/وريد كل ٢٤ ساعة', treats: 'عدوى سالبة الغرام حادة، إنتان', meat: 180, milk: null, source: 'FARAD aminoglycosides', notes: 'بقايا كلوية طويلة جداً — يُتجنّب في الغذاء عادة' },
  { name: 'لينكومايسين', form: 'إبر', species: SR_CATTLE, dose: '١٠ ملغم/كغم عضل كل ٢٤ ساعة', treats: 'عرج (تعفّن أظلاف)، عدوى مفاصل', meat: 14, milk: null, source: 'Lincocin SPC', notes: 'سامّ للمجترات إن أُعطي فموياً' },
  { name: 'ألبندازول', form: 'تجريع', species: ALL_LIVE, dose: '٧٫٥-١٠ ملغم/كغم فموي مرة (الماعز ١٥)', treats: 'ديدان معدية معوية ورئوية وكبد', meat: 14, milk: 5, source: 'Valbazen SPC؛ FARAD', notes: 'يُتجنّب أول ٣٠ يوم حمل (مشوّه)' },
  { name: 'فينبندازول', form: 'تجريع', species: ALL_LIVE, dose: '٥-١٠ ملغم/كغم فموي مرة (الماعز أعلى)', treats: 'ديدان معدية معوية ورئوية', meat: 14, milk: 0, source: 'Panacur SPC؛ FARAD', notes: 'آمن نسبياً في الحمل' },
  { name: 'ليفاميزول', form: 'تجريع', species: SR_CATTLE, dose: '٧٫٥ ملغم/كغم فموي مرة', treats: 'ديدان معدية معوية ورئوية', meat: 3, milk: null, source: 'Levacide SPC؛ FARAD', notes: 'هامش أمان ضيّق؛ غالباً ممنوع بالحليب' },
  { name: 'إيفرمكتين', form: 'إبر', species: ALL_LIVE, dose: '٢٠٠ ميكروغم/كغم تحت الجلد/فموي مرة', treats: 'ديدان داخلية وخارجية (جرب، قمل)', meat: 35, milk: null, source: 'Ivomec SPC؛ FARAD', notes: 'يُمنع في حيوانات الحليب' },
  { name: 'دورامكتين', form: 'إبر', species: SR_CATTLE, dose: '٢٠٠ ميكروغم/كغم تحت الجلد/عضل مرة', treats: 'ديدان داخلية وخارجية، جرب', meat: 35, milk: null, source: 'Dectomax SPC', notes: 'يُمنع في حيوانات الحليب' },
  { name: 'موكسيدكتين', form: 'تجريع', species: SR_CATTLE, dose: '٢٠٠ ميكروغم/كغم فموي / ٣٠٠ تحت الجلد', treats: 'ديدان داخلية وخارجية مقاومة', meat: 14, milk: 5, source: 'Cydectin SPC', notes: 'بعض مستحضراته مسموحة بالحليب — تحقّق' },
  { name: 'كلوسانتيل', form: 'تجريع', species: SR_CATTLE, dose: '١٠ ملغم/كغم فموي مرة', treats: 'ديدان كبد (فاشيولا)، هيمونكس، نغف', meat: 28, milk: null, source: 'Flukiver SPC', notes: 'يُمنع في حيوانات الحليب البشري' },
  { name: 'نيتروكسينيل', form: 'إبر', species: SR_CATTLE, dose: '١٠ ملغم/كغم تحت الجلد مرة', treats: 'ديدان كبد بالغة، هيمونكس', meat: 60, milk: null, source: 'Trodax SPC', notes: 'فترة لحم طويلة؛ يُمنع بالحليب' },
  { name: 'تريكلابندازول', form: 'تجريع', species: SR_CATTLE, dose: '١٠ ملغم/كغم فموي مرة', treats: 'ديدان كبد يافعة وبالغة (فاشيولا)', meat: 56, milk: null, source: 'Fasinex SPC', notes: 'يُمنع في حيوانات الحليب' },
  { name: 'برازيكوانتيل', form: 'تجريع', species: ['نعيم', 'حري', 'نجد', 'غنم', 'ماعز', 'إبل'], dose: '٣٫٥-١٥ ملغم/كغم فموي مرة', treats: 'ديدان شريطية (منيزيا)', meat: 28, milk: null, source: 'مركّب درنش (Virbac/Zoetis)', notes: 'غالباً ضمن مركّب — تحقّق المستحضر' },
  { name: 'تولترازوريل', form: 'تجريع', species: SR_CATTLE, dose: '٢٠ ملغم/كغم فموي مرة', treats: 'كوكسيديا (الإيميريا) في الصغار', meat: 42, milk: null, source: 'Baycox SPC', notes: 'يُمنع في حيوانات الحليب' },
  { name: 'ديكلازوريل', form: 'تجريع', species: SR_CATTLE, dose: '١ ملغم/كغم فموي مرة', treats: 'كوكسيديا في الحملان/الجداء', meat: 0, milk: null, source: 'Vecoxan SPC', notes: 'فترة لحم قصيرة/صفر حسب المستحضر' },
  { name: 'أميتراز', form: 'رش', species: ALL_LIVE, dose: 'حسب التخفيف على الجلد', treats: 'قراد، جرب، قمل، طفيليات خارجية', meat: 0, milk: null, source: 'نشرة المنتج', notes: 'للاستخدام الخارجي فقط' },
  { name: 'فلونكسين ميغلومين', form: 'إبر', species: ALL_LIVE, dose: '١٫١-٢٫٢ ملغم/كغم وريد كل ٢٤ ساعة', treats: 'حمى، ألم، التهاب، تسمّم داخلي', meat: 4, milk: 3, source: 'FARAD (وريد ≤٢٫٢ ملغم/كغم)', notes: 'يُفضّل الوريد؛ العضل/تحت الجلد يُطيل الفترة كثيراً' },
  { name: 'ميلوكسيكام', form: 'إبر', species: ALL_LIVE, dose: '٠٫٥ ملغم/كغم تحت الجلد/فموي مرة', treats: 'ألم، التهاب، عرج، بعد الجراحة', meat: 11, milk: 3, source: 'Metacam SPC؛ FARAD', notes: 'خارج التسمية بالأغنام/الماعز' },
  { name: 'كيتوبروفين', form: 'إبر', species: SR_CATTLE, dose: '٣ ملغم/كغم عضل/وريد كل ٢٤ ساعة', treats: 'حمى، ألم، التهاب، عرج', meat: 4, milk: 0, source: 'Ketofen SPC', notes: 'خارج التسمية بالأغنام/الماعز' },
  { name: 'ديكساميثازون', form: 'إبر', species: ALL_LIVE, dose: '٠٫٠٥-٠٫١ ملغم/كغم عضل/وريد مرة', treats: 'التهاب، صدمة، كيتوزس، حساسية', meat: 8, milk: 3, source: 'Dexadreson/Colvasone SPC', notes: 'يُجهض في أواخر الحمل — تجنّب بالحوامل' },
  { name: 'أوكسيتوسين', form: 'إبر', species: ALL_LIVE, dose: '١٠-٢٠ وحدة عضل/وريد حسب الحاجة', treats: 'تحفيز الولادة، احتباس مشيمة، إدرار حليب', meat: 0, milk: 0, source: 'Oxytocin-S SPC', notes: 'لا يُعطى قبل اتساع عنق الرحم' },
  { name: 'فيتامين AD3E', form: 'إبر', species: ALL_LIVE, dose: '١-٢ مل عضل حسب الوزن', treats: 'نقص فيتامينات، خصوبة، مناعة، نمو', meat: 0, milk: 0, source: 'نشرة المنتج', notes: 'تجنّب جرعة A الزائدة' },
  { name: 'مركّب فيتامين ب', form: 'إبر', species: ALL_LIVE, dose: '٢-٥ مل عضل/تحت الجلد حسب الوزن', treats: 'ضعف شهية، نقص ثيامين، داعم عام', meat: 0, milk: 0, source: 'نشرة المنتج', notes: 'صفر فترة غالباً — تحقّق' },
  { name: 'سيلينيوم + فيتامين هـ', form: 'إبر', species: ALL_LIVE, dose: '١ مل/٢٠ كغم عضل/تحت الجلد', treats: 'مرض العضلة البيضاء، خصوبة، نقص سيلينيوم', meat: 0, milk: 0, source: 'Dystosel/Selevit SPC', notes: 'السيلينيوم سامّ بجرعة زائدة — التزم الجرعة' },
  { name: 'كالسيوم (بوروغلوكونات)', form: 'إبر', species: ALL_LIVE, dose: '٥٠-١٠٠ مل وريد بطيء/تحت الجلد', treats: 'حمى الحليب، نقص كالسيوم، تشنّج', meat: 0, milk: 0, source: 'Calcamax/Calciject SPC', notes: 'وريد ببطء مع مراقبة القلب' },
  { name: 'محلول معالجة الجفاف (إلكتروليت)', form: 'تجريع', species: ALL_LIVE, dose: 'حسب الوزن ودرجة الجفاف', treats: 'تعويض السوائل في الإسهال والجفاف', meat: 0, milk: 0, source: 'نشرة المنتج', notes: 'يُعطى مع علاج السبب' },
  { name: 'صبغة اليود (مطهّر)', form: 'دهن', species: ALL_LIVE, dose: 'موضعي على السرّة/الجرح', treats: 'تطهير سرّة المواليد والجروح', meat: 0, milk: 0, source: 'نشرة المنتج', notes: 'للاستخدام الخارجي فقط' },
];
// تحويل مكتبة الأدوية إلى صفوف جدول أنواع العلاج (التحريم المُخزَّن = للّحم، الأهم للبيع/الذبح)
function treatmentRowsFromLib() {
  return TREATMENT_LIB.map(t => {
    const formAr = (t.form || '').split('/')[0];
    return {
      name: t.name, form: (TREAT_FORM.find(f => f.ar === formAr) || {}).k || null,
      dose: t.dose || '', duration_days: 0,
      withdrawal_days: t.meat == null ? 0 : t.meat,
      milk_withdrawal_days: t.milk, meat_withdrawal_days: t.meat,
      species: (t.species || []).map(ar => (TYPES.find(x => x.ar === ar) || {}).k).filter(Boolean),
      treats: t.treats || '', notes: t.notes || '', source: t.source || '',
    };
  });
}
async function autoSeedTreatments() {
  if (C.treatmentTypes.length) return;               // توجد بيانات مسبقاً ⇒ لا تعبئة
  let done = false; try { done = !!localStorage.getItem('mrahi_treatment_types_seeded'); } catch (e) { /* تجاهل */ }
  if (done) return;
  const rows = treatmentRowsFromLib();
  try {
    const { error } = await sb.from(TABLES.treatmentTypes).insert(rows); // إدراج دفعة واحدة (سريع)
    if (error) return;                               // غالباً قبل تشغيل الترقية (جدول/أعمدة) ⇒ يُعاد لاحقاً
  } catch (e) { return; }
  try { localStorage.setItem('mrahi_treatment_types_seeded', '1'); } catch (e) { /* تجاهل */ }
  const r = await sb.from(TABLES.treatmentTypes).select('*');
  C.treatmentTypes = r.error ? C.treatmentTypes : (r.data || []);
}
// ترقية المكتبة تلقائياً: عند رفع LIB_VERSION تُضاف الإدخالات الناقصة فقط (لا تمسّ ما عدّله المستخدم)
async function autoUpgradeLibrary() {
  let cur = 0; try { cur = parseInt(localStorage.getItem('mrahi_lib_version') || '0', 10) || 0; } catch (e) { /* تجاهل */ }
  if (cur >= LIB_VERSION) return;
  try {
    const haveV = new Set((C.vaccineTypes || []).map(v => (v.name || '').trim()));
    const addV = vaccineRowsFromLib().filter(r => !haveV.has(r.name.trim()));
    if (addV.length) { const { error } = await sb.from(TABLES.vaccineTypes).insert(addV); if (error) return; }
    const haveT = new Set((C.treatmentTypes || []).map(t => (t.name || '').trim()));
    const addT = treatmentRowsFromLib().filter(r => !haveT.has(r.name.trim()));
    if (addT.length) { const { error } = await sb.from(TABLES.treatmentTypes).insert(addT); if (error) return; }
  } catch (e) { return; }   // إن فشل (قاعدة غير جاهزة) يُعاد في التحميل التالي
  try { localStorage.setItem('mrahi_lib_version', String(LIB_VERSION)); } catch (e) { /* تجاهل */ }
  try { const rv = await sb.from(TABLES.vaccineTypes).select('*'); if (!rv.error) C.vaccineTypes = rv.data || []; } catch (e) { /* تجاهل */ }
  try { const rt = await sb.from(TABLES.treatmentTypes).select('*'); if (!rt.error) C.treatmentTypes = rt.data || []; } catch (e) { /* تجاهل */ }
}
// تذكير بعد أي تعديل: هل أخذت نسخة احتياطية؟ شريط صغير بزر أخذ نسخة فورية أو تأجيل
let _backupReminderTimer = null, _suppressBackupReminder = false, _mirrorTimer = null;
function scheduleMirrorBackup() {
  if (isShepherd()) return; // أونلاين فقط: لا نسخ على جهاز الراعي
  clearTimeout(_mirrorTimer);
  _mirrorTimer = setTimeout(() => { writeMirrorBackup().catch(() => {}); }, 1500);
}
function markDataChanged() {
  if (isShepherd()) { clearTimeout(_mirrorTimer); return; } // أونلاين فقط: لا نسخة موازية عند الراعي
  if (_suppressBackupReminder) return;
  clearTimeout(_backupReminderTimer);
  _backupReminderTimer = setTimeout(showBackupReminder, 2500);
  // النسخة الموازية: ملف واحد ثابت الاسم خارج التطبيق يُكتب فوق نفسه بعد كل حفظ (مجمّعة بمهلة قصيرة)
  clearTimeout(_mirrorTimer);
  _mirrorTimer = setTimeout(() => { writeMirrorBackup().catch(() => {}); }, 4000);
}
function showBackupReminder() {
  if (isShepherd() || document.getElementById('backupReminder')) return;
  const bar = document.createElement('div');
  bar.id = 'backupReminder';
  bar.style.cssText = 'position:fixed;bottom:76px;right:12px;left:12px;z-index:999;background:var(--card,#fff);border:1px solid var(--border,#ccc);border-radius:12px;padding:10px 12px;box-shadow:0 4px 18px rgba(0,0,0,.18);display:flex;gap:8px;align-items:center;flex-wrap:wrap';
  bar.innerHTML = '<span style="flex:1;min-width:160px">عدّلت بياناتك. هل أخذت نسخة احتياطية؟</span>'
    + '<button class="btn sm" id="br_now">خذ نسخة الآن</button>'
    + '<button class="btn sm outline" id="br_later">لاحقًا</button>';
  document.body.appendChild(bar);
  document.getElementById('br_later').addEventListener('click', () => bar.remove());
  document.getElementById('br_now').addEventListener('click', async () => {
    bar.remove();
    _suppressBackupReminder = true;
    try {
      const r = await saveManualBackupExternal('نسخة ' + fmtDateTime(new Date().toISOString()), true);
      toast(r.ok ? 'تم أخذ نسخة احتياطية خارج التطبيق ✅ في: ' + r.folderName : 'لم تُحفظ النسخة: اختر مجلدًا خارج التطبيق أولًا حتى تبقى بعد حذفه');
    } catch (e) { toast('تعذّر أخذ النسخة: ' + e.message); }
    _suppressBackupReminder = false;
  });
}
// نسخة احتياطية تلقائية دوّارة: مرة باليوم عند فتح التطبيق، يحتفظ بآخر 10 نسخ تلقائية
// ويحذف الأقدم، فترجع الدورة من الأول. النسخ اليدوية لا تُمس.
async function autoRotateBackup() {
  if (isShepherd()) return; // لا نسخ ولا بانر مجلد في واجهة الراعي
  try {
    if (!sfPlugin()) return;
    if (!C.animals.length) return;
    const folder = await sfGetFolder();
    if (!folder) { showExternalFolderBanner(); return; }   // لا نسخة دورية داخل التطبيق أبدًا
    await migratePrivateBackupsToExternal();
    await writeMirrorBackup();
    const today = new Date().toISOString().slice(0, 10);
    let last = ''; try { last = localStorage.getItem('mrahi_auto_backup_day') || ''; } catch (e) {}
    if (last === today) return;
    const ok = await saveBackupFileSmart('حلالي-تلقائية-' + stamp() + '.json', JSON.stringify(snapshot('periodic'), null, 2));
    if (!ok) return;
    try { localStorage.setItem('mrahi_auto_backup_day', today); } catch (e) {}
    const files = (await listBackupFilesSmart()).filter(f => f.name.startsWith('حلالي-تلقائية-'));
    files.sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
    for (const f of files.slice(10)) await deleteBackupFileSmart(f.name);
  } catch (e) { /* أفضل جهد */ }
}
function showLoading(b) { document.getElementById('loading').classList.toggle('hidden', !b); }

// سلة المحذوفات/الأرشيف: نحفظ لقطة قبل أي حذف أو تعديل (أفضل جهد، لا تُعطّل العملية)
function trashLabel(key, rec) {
  const names = { animals: 'بهيمة', matings: 'تلقيح', pregnancies: 'حمل', births: 'ولادة', vaccineTypes: 'نوع تطعيم', vaccinations: 'تطعيم', treatments: 'علاج', treatmentTypes: 'نوع علاج' };
  const base = names[key] || key;
  let extra = '';
  if (key === 'animals') extra = rec.code || rec.name || '';
  else if (rec.animal_id) { const a = animalById(rec.animal_id); extra = a ? (a.code || a.name || '') : ''; }
  else extra = rec.name || rec.code || '';
  return base + (extra ? ' • ' + extra : '');
}
async function trashSnap(key, id, action) {
  const rec = (C[key] || []).find(x => MrahiLogic.sameAnimalId(x.id, id));
  if (!rec) return;
  try { await sb.from('mrahi_trash').insert({ tbl: key, rec_id: id, action, label: trashLabel(key, rec), data: rec, actor_name: (me && me.full_name) || '' }); } catch (e) { /* أفضل جهد */ }
}
// «بلا قيمة» بكل صورها (undefined/null/'') تُعامَل معاملة واحدة — سجلّات قديمة قد ينقصها حقل بالكامل (undefined)
// بينما النموذج الحالي يرسله دائماً فارغاً ('') أو null؛ من دون هذا التوحيد يُسجَّل ذلك «تغييراً» زائفاً في كل حفظ.
function editLogEmpty(v) { return (v === undefined || v === null || v === '') ? null : v; }
// سجل التعديلات: بدل نسخ السجل كاملاً عند كل تعديل، نسجّل فقط الحقول التي تغيّرت فعلياً (قيمة قديمة/جديدة)، مع إمكان التراجع عن حقل واحد بعينه
function prepareFieldChanges(key, id, obj) {
  const rec = (C[key] || []).find(x => MrahiLogic.sameAnimalId(x.id, id));
  if (!rec) return [];
  const actor_name = (me && me.full_name) || '';
  const rows = [];
  for (const field of Object.keys(obj)) {
    const oldV = editLogEmpty(rec[field]);
    const newV = editLogEmpty(obj[field]);
    if (JSON.stringify(oldV) === JSON.stringify(newV)) continue;
    rows.push({ tbl: key, rec_id: id, field, old_value: oldV, new_value: newV, actor_name });
  }
  return rows;
}
async function writeFieldChanges(rows) {
  for (const row of rows || []) {
    try { await sb.from('mrahi_edit_log').insert(row); } catch (e) { /* أفضل جهد */ }
  }
}
async function logFieldChanges(key, id, obj) { await writeFieldChanges(prepareFieldChanges(key, id, obj)); }
// آخر حفظ تم لترقيم (إضافة أو تعديل): افتراضي الإضافة التالية لوناً وشكلاً ومكاناً
function rememberLastTag(a) {
  if (!a || !String(a.code || '').trim() || !(a.tag_color || a.tag_shape || a.tag_place)) return;
  try { localStorage.setItem('mrahi_last_tag', JSON.stringify({ tag_color: a.tag_color || '', tag_shape: a.tag_shape || '', tag_place: a.tag_place || '' })); } catch (e) {}
}
function mergeCacheRow(key, row) {
  if (!row || row.id == null || !Array.isArray(C[key])) return row;
  const i = C[key].findIndex(x => MrahiLogic.sameAnimalId(x.id, row.id));
  if (i >= 0) C[key][i] = Object.assign({}, C[key][i], row); else C[key].push(row);
  if (Array.isArray(C['_' + key])) { const j = C['_' + key].findIndex(x => MrahiLogic.sameAnimalId(x.id, row.id));
    if (j >= 0) C['_' + key][j] = Object.assign({}, C['_' + key][j], row); else C['_' + key].push(row); }
  _relCache = null; return row;
}
// تطبيع كتابة بهيمة مركزي: الاسم معرّف ظاهر إن لا رقم، وتاريخ انضمام مستقبلي
// لمولودة لا يُحفظ انضماماً فعلياً (تابع حتى البلوغ، والبلوغ متوقع موسوم في العرض).
function normalizeAnimalWrite(obj, rec) {
  if (!obj) return obj;
  const merged = Object.assign({}, rec || {}, obj);
  if (String(merged.name || '').trim() && !String(merged.code || '').trim() && ['number','none',''].includes(String(merged.idkind || ''))) obj.idkind = 'name';
  // لا مسح لاحتساب يدوي قديم بلا سبب عند أي حفظ: counted لا يُكتب إلا بزر
  // احتساب يدوي، ومسحه صامتاً غيّر أعداد المالك في 1.0.342.
  if (merged.status === 'present' && merged.source === 'born' && merged.joined_date && String(merged.joined_date).slice(0,10) > todayStr() && !String(merged.counted_reason || '').trim()) obj.joined_date = null;
  return obj;
}
async function dbInsert(key, obj) {
  if (!_internalWrite && currentMember().role === 'shepherd') {
    // أونلاين فقط: لا طلب محلي محفوظ على جهاز الراعي؛ الإضافة من لوحته
    // تُرسل للنت مباشرة ولا تبقى نسخة محلية بعد الإرسال.
    throw new Error('وضع الراعي أونلاين فقط — أضف المولود من لوحة الراعي ليُرسل للنت مباشرة، ولا يُحفظ شيء على هذا الجهاز');
  }
  if (key === 'animals') normalizeAnimalWrite(obj, null);
  // ختم تاريخ الترقيم/الانضمام للحظيرة من الآن فصاعداً لتمييز المتعارضات لاحقاً.
  // الاستعادة تمرّر الحقلين صراحة (ولو فارغين) فلا تُختم بتاريخ الاستعادة.
  if (key === 'animals' && obj && !('code_date' in obj) && String(obj.code || '').trim()) obj.code_date = todayStr();
  if (key === 'animals' && obj && !('joined_date' in obj) && obj.status === 'present') {
    if (obj.source && obj.source !== 'born') obj.joined_date = obj.buy_date || obj.gift_date || todayStr();
    else if (obj.birth && matureAgeFor(obj.type)) { const md = addMonths(obj.birth, matureAgeFor(obj.type)); if (md && md <= todayStr()) obj.joined_date = md; }
  }
  const { data, error } = await sb.from(TABLES[key]).insert(obj).select().single(); if (error) throw error;
  if (!data || data.id == null) throw new Error('لم يثبت الحفظ في قاعدة البيانات — لم تُنشأ نسخة جديدة، أعد المحاولة');
  mergeCacheRow(key, data); markDataChanged();
  if (key === 'animals') rememberLastTag(obj);   // آخر حفظ تم
  return data;
}
function lockedError(msg) { const e = new Error(msg); e.locked = true; return e; }
// bypassLock: تستخدمها فقط تحديثات «إضافة» ضمنية (تسجيل ولادة/سونار/إجهاض/مكتبة تلقائية) — كل تعديل/حذف حقيقي يُقفل افتراضياً
async function dbUpdate(key, id, obj, bypassLock) {
  guardWrite('edit');
  if (!bypassLock && isEditLocked()) throw lockedError('🔒 التعديل مقفول — افتحه من أيقونة ⋮ أعلى الشاشة');
  if (key === 'animals' && obj) {
    const rec = C.animals.find(x => MrahiLogic.sameAnimalId(x.id, id));
    normalizeAnimalWrite(obj, rec);
    // تغيير الرقم/شكله/لونه/مكانه = ترقيم جديد بتاريخ اليوم ما لم يُعدَّل تاريخ الترقيم صراحةً؛
    // وإضافة يدوية لعدد الحظيرة = تاريخ انضمامها إن لم يُسجَّل
    const tagChanged = ['code', 'tag_shape', 'tag_color', 'tag_place'].some(f => f in obj && String(obj[f] || '').trim() !== String((rec && rec[f]) || '').trim());
    const codeDateExplicit = 'code_date' in obj && String(obj.code_date || '') !== String((rec && rec.code_date) || '');
    if (tagChanged && String(obj.code != null ? obj.code : (rec && rec.code) || '').trim() && !codeDateExplicit && !obj._keepCodeDate) obj.code_date = todayStr();
    delete obj._keepCodeDate;   // علم داخلي لتوحيد جماعي لا يغيّر تاريخ الترقيم المسجل
    if (!('joined_date' in obj) && obj.counted === true && !(rec && rec.joined_date)) obj.joined_date = todayStr();
    // أي تعديل يدوي للاحتساب يُسجل سببه وتاريخه حتى لا يظهر اختلاف شقيقات بلا تفسير
    if ('counted' in obj && obj.counted !== (rec && rec.counted)) {
      if (!obj.counted_reason) obj.counted_reason = obj.counted === true ? 'إضافة يدوية لعدد الحظيرة'
        : obj.counted === false ? 'إخراج يدوي من عدد الحظيرة' : 'إلغاء التجاوز اليدوي والرجوع لقاعدة الاحتساب';
      if (!obj.counted_changed_at) obj.counted_changed_at = todayStr();
    }
    // انتقال الحالة من تعريف مركزي واحد في كل المواضع: الرجوع للحظيرة يمسح
    // تاريخ الخروج وسببه، والخروج يمسح حقول الحالات الأخرى، بلا مساس بالإنتاج.
    if ('status' in obj) obj = Object.assign({}, obj, MrahiLogic.animalStatusPatch(obj.status, Object.assign({}, rec || {}, obj)));
  }
  const statusBefore = key === 'animals' ? ((C.animals.find(x => MrahiLogic.sameAnimalId(x.id, id)) || {}).status || '') : '';
  const logRows = prepareFieldChanges(key, id, obj);
  const { error } = await sb.from(TABLES[key]).update(obj).eq('id', id); if (error) throw error;
  mergeCacheRow(key, Object.assign({ id }, obj)); markDataChanged();
  await writeFieldChanges(logRows);   // لا أثر في السجل إن فشل الحفظ نفسه
  if (key === 'animals' && 'status' in obj && statusBefore !== obj.status) {
    try { saveAnimalAlerts(MrahiLogic.alertsForStatusTransition(loadAnimalAlerts(), id, statusBefore, obj.status)); }
    catch (e) { toast('حُفظت الحالة، لكن تعذر تحديث تنبيهاتها تلقائياً — راجعها في شاشة التنبيهات', 4500); }
  }
  // تعديل ترقيم محفوظ يصير افتراضي الإضافة التالية (آخر حفظ تم) — لا تحديثات الحالة وحدها
  if (key === 'animals' && obj && ['code', 'tag_color', 'tag_shape', 'tag_place'].some(f => f in obj)) {
    const rec = C.animals.find(x => MrahiLogic.sameAnimalId(x.id, id)) || {};
    rememberLastTag(Object.assign({}, rec, obj));
  }
}
async function dbDelete(key, id) {
  guardWrite('delete');
  if (isEditLocked()) throw lockedError('🔒 الحذف مقفول — افتحه من أيقونة ⋮ أعلى الشاشة');
  await trashSnap(key, id, 'delete'); const { error } = await sb.from(TABLES[key]).delete().eq('id', id); if (error) throw error;
  if (Array.isArray(C[key])) C[key] = C[key].filter(x => x.id !== id); _relCache = null; markDataChanged();
}
// تسميات وقيم الحقول للعرض داخل سجل التعديلات (عربي مفهوم بدل أسماء الأعمدة التقنية)
const EDIT_LOG_FIELD_LABELS = {
  animals: { type: 'نوع الحلال', pen_id: 'الحظيرة', idkind: 'نوع المعرّف الخارجي', code: 'المعرّف الخارجي/الوسم', name: 'الاسم/المسمى', tag_color: 'لون الرقم', tag_shape: 'شكل الرقم/الوسم', tag_place: 'مكان الرقم/الوسم', counted: 'الاحتساب في الحظيرة', counted_reason: 'سبب تعديل الاحتساب', counted_changed_at: 'تاريخ تعديل الاحتساب', sex: 'الجنس', purpose: 'الغرض', source: 'المصدر', designation: 'الغرض', buy_price: 'سعر الشراء', birth: 'تاريخ الميلاد', color: 'اللون', status: 'الحالة', mother_id: 'الأم', mother_name: 'الأم (نصّ)', father_name: 'الأب/الفحل', notes: 'ملاحظات', sale_date: 'تاريخ البيع', sale_price: 'سعر البيع', dead_date: 'تاريخ النفوق', gift_date: 'تاريخ الإهداء', gift_to: 'أُهديت إلى', missing_date: 'تاريخ الفقد', slaughter_date: 'تاريخ الذبح', code_date: 'تاريخ الترقيم', joined_date: 'تاريخ الانضمام للحظيرة', buy_date: 'تاريخ الشراء' },
};
function editLogFieldLabel(tbl, field) { return (EDIT_LOG_FIELD_LABELS[tbl] && EDIT_LOG_FIELD_LABELS[tbl][field]) || field; }
function editLogValueDisplay(tbl, field, v) {
  if (v == null || v === '') return '—';
  if (tbl === 'animals') {
    if (field === 'pen_id') { const p = penById(v); return p ? p.name : '—'; }
    if (field === 'type') { const t = TYPES.find(x => x.k === v); return t ? t.ar : v; }
    if (field === 'sex') { const s = SEX.find(x => x.k === v); return s ? s.ar : v; }
    if (field === 'source') { const s = SOURCE.find(x => x.k === v); return s ? s.ar : v; }
    if (field === 'status') { const s = STATUS.find(x => x.k === v); return s ? s.ar : v; }
    if (field === 'designation' || field === 'purpose') { const s = PURPOSE.find(x => x.k === v); return s ? s.ar : v; }
    if (field === 'idkind') { const s = IDKIND.find(x => x.k === v); return s ? s.ar : v; }
    if (field === 'tag_place') return tagPlaceLabel(v) || v;
    if (field === 'mother_id') { const m = animalById(v); return m ? displayText(m) : ('#' + v); } // نصّ لا HTML: المستدعي يهرّبه، وdisplay كانت تُظهر كود الوسم خاماً
    if (/_date$/.test(field) || field === 'birth') return fmtDate(v);
    if (/_price$/.test(field)) return String(v);
  }
  return String(v);
}
async function fetchEditLog(tbl, recId) {
  try { const { data } = await sb.from('mrahi_edit_log').select('*').eq('tbl', tbl).order('created_at', { ascending: false });
    return (data || []).filter(l => MrahiLogic.sameAnimalId(l.rec_id, recId)); } catch (e) { return []; }
}
async function fetchAllEditLog() {
  try { const { data } = await sb.from('mrahi_edit_log').select('*').order('created_at', { ascending: false }); return data || []; } catch (e) { return []; }
}
// اسم عربي مفهوم للجدول (يُستخدم في سجل التعديلات الكامل عبر كل الأنواع)
const EDIT_LOG_TBL_LABELS = { animals: '🐑 بهيمة', matings: '🤰 تلقيح', pregnancies: '🤰 حمل', births: '👶 ولادة', vaccineTypes: '💉 نوع تطعيم', vaccinations: '💉 تطعيم', treatments: '💊 علاج', treatmentTypes: '💊 نوع علاج', expenses: '💰 مصروف/إيراد', medstock: '📦 صنف مخزون', types: '🐑 نوع حلال' };
// اسم يوصف السجلّ المُعدَّل نفسه (بهيمته إن كان مرتبطاً، أو اسمه/رمزه) — يتحمّل أن يكون السجل محذوفاً لاحقاً
function editLogEntityLabel(tbl, recId) {
  const base = EDIT_LOG_TBL_LABELS[tbl] || tbl;
  const rec = (C[tbl] || []).find(x => x.id === recId);
  if (!rec) return base + ' #' + recId + ' (محذوف)';
  let extra = '';
  if (tbl === 'animals') extra = rec.code || rec.name || '';
  else if (rec.animal_id) { const a = animalById(rec.animal_id); extra = a ? (a.code || a.name || '') : ''; }
  else extra = rec.name || rec.ar || rec.med_name || '';
  return base + (extra ? ' • ' + extra : '');
}
// رابط فتح السجل المُعدَّل نفسه (بهيمته إن وُجد ربط) — أو null إن لم يوجد مكان مباشر لفتحه
function editLogEntityLink(tbl, recId) {
  if (tbl === 'animals') return animalById(recId) ? recId : null;
  const rec = (C[tbl] || []).find(x => x.id === recId);
  return (rec && rec.animal_id && animalById(rec.animal_id)) ? rec.animal_id : null;
}
// التراجع يعيد الحقل مباشرةً لقيمته القديمة ثم يحذف سطر السجل نفسه (لا يمرّ عبر dbUpdate/logFieldChanges) —
// فلا يُضاف سطر جديد يوثّق التراجع، بل يختفي السطر المُتراجَع عنه كأن التعديل لم يكن.
async function revertEditLogEntry(logId) {
  guardWrite('admin');
  if (isEditLocked()) throw lockedError('🔒 التعديل مقفول — افتحه من أيقونة ⋮ أعلى الشاشة');
  const { data } = await sb.from('mrahi_edit_log').select('*').eq('id', logId);
  const entry = (data && data[0]) || null;
  if (!entry) throw new Error('سجل غير موجود');
  if (entry.tbl === 'animals') {
    const cur = animalById(entry.rec_id);
    if (cur) {
      const candidate = Object.assign({}, cur, { [entry.field]: entry.old_value });
      if (candidate.status === 'present' && codeColorBlocked([candidate], cur.id)) throw new Error('التراجع يخلق تعارض رقم وشكل ولون — غيّر الرقم/الشكل/اللون أولاً');
    }
  }
  let patch = { [entry.field]: entry.old_value };
  const statusBeforeRevert = entry.tbl === 'animals' ? ((animalById(entry.rec_id) || {}).status || '') : '';
  if (entry.tbl === 'animals' && entry.field === 'status') {
    const cur = animalById(entry.rec_id) || {};
    patch = MrahiLogic.animalStatusPatch(entry.old_value, cur);
  }
  if (entry.tbl === 'animals' && (entry.field === 'purpose' || entry.field === 'designation')) {
    const cur = animalById(entry.rec_id);
    if (cur) patch = MrahiLogic.purposeFields(cur.sex, MrahiLogic.canonicalPurpose(Object.assign({}, cur, patch)));
  }
  const { error } = await sb.from(TABLES[entry.tbl]).update(patch).eq('id', entry.rec_id);
  if (error) throw error;
  if (entry.tbl === 'animals' && entry.field === 'status' && statusBeforeRevert !== patch.status) {
    try { saveAnimalAlerts(MrahiLogic.alertsForStatusTransition(loadAnimalAlerts(), entry.rec_id, statusBeforeRevert, patch.status)); } catch (e) {}
  }
  await sb.from('mrahi_edit_log').delete().eq('id', logId);
}
function clearSaveBusy() {
  document.querySelectorAll('[data-busy]').forEach(b => {
    delete b.dataset.busy; delete b.dataset.saving; delete b.dataset.started; b.disabled = false; b.removeAttribute('aria-disabled');
    if (b.dataset.origText) { b.textContent = b.dataset.origText; delete b.dataset.origText; }
  });
}
function newSaveToken(prefix) {
  return (prefix || 'save') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
// رمز ثابت لنفس النموذج: إعادة المحاولة بعد مهلة/فشل ترجع بالسجل نفسه ولا تكرر مولوداً
function formSaveToken(btnId, suffix) {
  const b = document.getElementById(btnId);
  if (b && !b.dataset.saveToken) b.dataset.saveToken = newSaveToken(btnId);
  return ((b && b.dataset.saveToken) || newSaveToken(btnId)) + (suffix ? '-' + suffix : '');
}
let _lastSaveBtn = null, _lastSaveAt = 0;
/* خريطة تأثير بروسيجر الحفظ المشترك (قرار مالك 2026-12-27 — انظر DEVELOPER.md):
   كل زر #saveBtn/#bk_apply/button[id$=_save] يمر هنا أولاً (التقاط)، ثم معالج
   الزر نفسه (تحقق/حوارات)، ثم guard() للحفظ الفعلي، ثم finishSave() للخروج.
   عطل «جارٍ الحفظ ثم يرجع بلا حفظ ولا سبب»: كان الزر يُعطَّل (disabled) في
   مرحلة الالتقاط قبل وصول النقرة لمعالجه، وفي WebView أندرويد قد لا يُسلَّم
   حدث النقر أصلاً لزر صار معطّلاً أثناء إرساله — فيبدو حفظاً وهمياً ثم يعود
   الزر بعد 2.5 ثانية بصمت. الإصلاح: لا تعطيل في الالتقاط إطلاقاً؛ نعلّم
   busy ونغيّر النص فقط، ونعطّل بعد بدء المعالج (tick تالٍ)، ونرصد وصول
   النقرة لما بعد الزر (فقاعة) كدليل بدء. إن لم تبدأ أبداً: حوار ثابت بالسبب
   لا عودة صامتة. وإن بدأت ولم تصل guard (تحقق/حوار/عمل طويل بلا guard
   كنسخة احتياطية) يبقى السلوك القديم: تحرير بعد مهلة بلا حوار مضلّل. */
document.addEventListener('click', (e) => {
  const b = e.target && e.target.closest ? e.target.closest('#saveBtn,#bk_apply,button[id$="_save"]') : null;
  if (!b) return;
  if (b.dataset.busy) { e.preventDefault(); e.stopImmediatePropagation(); toast('انتظر لحظات… الحفظ جارٍ، لن يُكرر'); return; }
  _lastSaveBtn = b; _lastSaveAt = Date.now();
  b.dataset.busy = '1'; b.setAttribute('aria-disabled', 'true');
  if (!b.dataset.origText) b.dataset.origText = b.textContent;
  b.textContent = 'جارٍ الحفظ… انتظر لحظات';
  // التعطيل بعد أن يبدأ معالج الزر فعلاً — لا قبل وصول النقرة إليه
  setTimeout(() => { if (document.body.contains(b) && b.dataset.busy) b.disabled = true; }, 0);
  const recheck = () => {
    if (!document.body.contains(b) || !b.dataset.busy || b.dataset.saving) return;
    if (document.querySelector('#confirmRoot .cf-back')) { setTimeout(recheck, 1000); return; }
    if (!b.dataset.started) {
      // النقرة لم تصل معالج الحفظ أصلاً — فشل صريح بحوار ثابت، لا عودة صامتة
      try { localStorage.setItem('mrahi_last_save_error', new Date().toISOString() + ' لم يبدأ الحفظ: نقرة زر ' + (b.id || '') + ' لم تصل معالجه'); } catch (x) {}
      showSaveError('لم يبدأ الحفظ — نقرة زر الحفظ لم تصل معالجه على هذا الجهاز. بيانات النموذج باقية كما هي، اضغط «إضافة المواليد/حفظ» مرة أخرى.');
      return;
    }
    clearSaveBusy();
  };
  setTimeout(recheck, 2500);
}, true);
// دليل بدء: النقرة تجاوزت الزر (مرحلة الفقاعة) أي أن معالجه بدأ
document.addEventListener('click', (e) => {
  const b = e.target && e.target.closest ? e.target.closest('#saveBtn,#bk_apply,button[id$="_save"]') : null;
  if (b && b.dataset.busy) b.dataset.started = '1';
}, false);
// خطأ قبل guard() (تحقق/قراءة حقول) كان رفض وعد غير معالج يختفي بصمت —
// الآن حوار ثابت بالسبب الحقيقي والنموذج باقٍ، مقصوراً على نافذة حفظ جارية
// غلاف كل معالج حفظ: أي خطأ قبل guard() يصير حوار «لم يُحفظ» بالسبب، لا رفضاً صامتاً
function saveHandler(fn) {
  return async function (e) {
    try { return await fn(e); }
    catch (err) {
      if (document.querySelector('#confirmRoot .cf-back')) { clearSaveBusy(); return; }
      saveFailureDialog(err);
    }
  };
}
function saveFailureDialog(e) {
  const msg = MrahiLogic.saveErrorMessage(e);
  try { localStorage.setItem('mrahi_last_save_error', new Date().toISOString() + ' ' + msg); } catch (x) {}
  showSaveError(msg);
}
window.addEventListener('unhandledrejection', (e) => {
  if (!document.querySelector('[data-busy]')) return;
  if (document.querySelector('#confirmRoot .cf-back')) return;   // حوار قائم (خطأ/تأكيد) لا يُستبدل
  e.preventDefault(); saveFailureDialog(e.reason);
});
window.addEventListener('error', (e) => {
  if (!document.querySelector('[data-busy]')) return;
  if (document.querySelector('#confirmRoot .cf-back')) return;
  saveFailureDialog(e.error || e.message);
});
function showSaveError(msg) {
  const root = document.getElementById('confirmRoot'); if (!root) return;
  root.innerHTML = `<div class="modal-back cf-back"><div class="cf-box">
    <div class="cf-icon danger">⚠️</div><div class="cf-title">لم يُحفظ</div>
    <div class="cf-msg">${esc(msg)}</div>
    <div class="cf-actions"><button class="btn" id="se_ok">فهمت — أعيد المحاولة</button></div>
  </div></div>`;
  const ok = root.querySelector('#se_ok');
  if (ok) ok.addEventListener('click', () => { root.innerHTML = ''; clearSaveBusy(); });
}
async function guard(fn, opts = {}) {
  document.querySelectorAll('[data-busy]').forEach(b => { b.dataset.saving = '1'; });
  if (_lastSaveBtn && document.body.contains(_lastSaveBtn) && !_lastSaveBtn.dataset.busy) {
    _lastSaveBtn.dataset.busy = '1'; _lastSaveBtn.dataset.saving = '1'; _lastSaveBtn.disabled = true;
    if (!_lastSaveBtn.dataset.origText) _lastSaveBtn.dataset.origText = _lastSaveBtn.textContent;
    _lastSaveBtn.textContent = 'جارٍ الحفظ… انتظر لحظات';
  }
  toast('جارٍ الحفظ… انتظر لحظات');
  try {
    const r = opts.timeout === 0 ? await fn() : await MrahiLogic.withTimeout(Promise.resolve().then(fn), opts.timeout || 12000, opts.label || 'الحفظ');   // timeout:0 لعمليات طويلة كالاستعادة: لا فشل وهمي والعمل مستمر
    return r === undefined ? true : r;
  } catch (e) {
    const msg = (e.message || '' + e);
    const shown = e.locked ? msg : (/Could not find the table|schema cache/i.test(msg)
      ? 'هذه الميزة تحتاج تنفيذ سكربت قاعدة البيانات أولاً (راجع التعليمات).'
      : MrahiLogic.saveErrorMessage(e));
    toast(shown, 6500);
    // سبب الفشل الحقيقي في حوار ثابت لا يختفي قبل قراءته — النموذج باقٍ ببياناته
    try { localStorage.setItem('mrahi_last_save_error', new Date().toISOString() + ' ' + shown); } catch (x) {}
    showSaveError(shown);
    return false;
  } finally { clearSaveBusy(); }
}
// إنهاء حفظ ثبت نجاحه: خروج فوري من النموذج أولاً ثم «تم الحفظ» ظاهرة،
// وتحديث العرض بالخلفية. كان الترتيب القديم (رسالة ثم انتظار تحديث ثم خروج)
// يجعل رسالة النجاح تنتهي أثناء الانتظار ويبدو أن الحفظ رجع لنفس الصفحة.
function finishSave(message, exitFn, refreshFn) {
  if (window._pendingApprovalAt && Date.now() - window._pendingApprovalAt < 10000) { message = 'أُرسل طلب المولود لاعتماد المشرف أو المالك — لا يدخل الأعداد قبل الاعتماد'; window._pendingApprovalAt = 0; }
  clearSaveBusy();
  try { if (exitFn) exitFn(); } catch (e) { try { setHash('#/animals'); } catch (x) {} }
  toast(message, 4500);
  if (refreshFn) {
    Promise.resolve().then(refreshFn).then(ok => {
      const formRoutes = ['animal-edit', 'mating', 'vaccinate', 'treat'];
      const modalOpen = !!document.querySelector('#modalRoot .modal-bg');
      if (ok !== false && !modalOpen && !formRoutes.includes(parseHash().name)) render();
    }).catch(() => {});
  }
}
function showOpenAnimalError(msg) {
  const root = document.getElementById('confirmRoot'); if (!root) { toast(msg, 8000); return; }
  root.innerHTML = `<div class="modal-back cf-back"><div class="cf-box">
    <div class="cf-icon danger">⚠️</div><div class="cf-title">لم تُفتح البطاقة</div>
    <div class="cf-msg">${esc(msg)}</div>
    <div class="cf-actions"><button class="btn outline" id="oe_animals">قائمة الحلال</button><button class="btn" id="oe_ok">فهمت</button></div>
  </div></div>`;
  const ok = root.querySelector('#oe_ok'); if (ok) ok.addEventListener('click', () => { root.innerHTML = ''; });
  const go = root.querySelector('#oe_animals'); if (go) go.addEventListener('click', () => { root.innerHTML = ''; closeModal(); setHash('#/animals'); if (location.hash === '#/animals') render(); });
}
/* بروسيجر فتح بطاقة البهيمة المركزي الوحيد — كل قائمة ورابط يمر هنا:
   حلال مرقمة/غير مرقمة، بحث، إناث، فحول، مواليد، أرشيف، إنتاج، تنبيهات
   جرس، تعارضات، أم/أب/إنتاج، سجل تعديلات، مبيعات، حمل.
   طبقاته: تفويض نقر عام (لا اعتماد على ربط كل قائمة) ← تحقق وجود السجل
   بمعرّف مرن ← إغلاق نافذة إن وجدت ← هاش جديد أو إعادة رسم إن الهاش نفسه
   ← رسم البطاقة (render يحرس الخطأ برسالة ثابتة). لا صمت أبداً. */
async function openAnimalCard(id, opts = {}) {
  let d = MrahiLogic.animalOpenDecision(C.animals, id, location.hash);
  if (!d.ok && !opts.noReload) {
    try { await loadAll(); } catch (e) { /* يظهر السبب أدناه */ }
    d = MrahiLogic.animalOpenDecision(C.animals, id, location.hash);
  }
  if (!d.ok) { showOpenAnimalError(d.reason); return false; }
  closeModal();
  if (d.action === 'render') render(); else setHash(d.target);
  return true;
}
function exitToAnimal(id) { openAnimalCard(id, { noReload: true }); }
// تفويض عام بمرحلة الالتقاط: بطاقة في أي قائمة — حتى لو نسيت الشاشة ربطها
// أو أعيد رسمها جزئياً — تفتح، وبلا ازدواج مع معالجات bindCards القديمة.
// الأزرار والروابط الداخلية الخاصة (إنتاج/حظيرة/تعديل/إعادة/حذف) لا تُسرق.
document.addEventListener('click', (e) => {
  const t = e.target;
  if (!t || !t.closest) return;
  const link = t.closest('[data-alink],[data-momopen],[data-goa],[data-newborn],[data-editlogopen]');
  if (link) {
    const id = link.dataset.alink || link.dataset.momopen || link.dataset.goa || link.dataset.newborn || link.dataset.editlogopen;
    e.preventDefault(); e.stopPropagation(); openAnimalCard(id); return;
  }
  const card = t.closest('[data-aid]');
  if (!card || !String(card.dataset.aid || '').trim()) return;
  const inner = t.closest('button,input,select,textarea,a,label,[data-off],[data-penlink],[data-countedfix],[data-count]');
  if (inner && card.contains(inner)) return;
  e.preventDefault(); e.stopPropagation(); openAnimalCard(card.dataset.aid);
}, true);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const t = e.target;
  if (!t || !t.closest || /INPUT|SELECT|TEXTAREA|BUTTON/.test(t.tagName || '')) return;
  const link = t.closest('[data-alink],[data-momopen],[data-goa],[data-newborn],[data-editlogopen],[data-aid]');
  if (!link) return;
  const id = link.dataset.alink || link.dataset.momopen || link.dataset.goa || link.dataset.newborn || link.dataset.editlogopen || link.dataset.aid;
  if (!String(id || '').trim()) return;
  e.preventDefault(); openAnimalCard(id);
});
// تحديث جداول الحفظ فقط بمهلة، بدل loadAll الثقيل بعد كل مولود؛ الفشل لا ينفي حفظاً ثبت
async function refreshKeys(keys) {
  try {
    await MrahiLogic.withTimeout(Promise.all(keys.map(async k => {
      const r = await sb.from(TABLES[k]).select('*'); if (r.error) throw r.error;
      const data = r.data || [];
      if (HERD_KEYS.includes(k)) { C['_' + k] = data; C[k] = data.filter(x => mineHerdRow(x)); } else C[k] = data;
    })), 8000, 'تحديث العرض بعد الحفظ');
    _relCache = null; return true;
  } catch (e) { toast('تم الحفظ ✅ لكن تحديث العرض تأخر — حدّث الشاشة', 5000); return false; }
}
// تنبيه فارق ولادتين: يعرض السابق والفارق والحد، وخيارا تصحيح التاريخ أو الحفظ رغم التنبيه
async function confirmBirthInterval(mother, birthDate) {
  if (!mother || !birthDate) return '';
  const dates = offspringOfAnimal(mother).map(o => o.birth)
    .concat((C.births || []).filter(b => b.mother_id === mother.id).map(b => b.date)).filter(Boolean);
  const chk = MrahiLogic.birthIntervalCheck(dates, birthDate, gestOf(mother.type));
  if (!chk) return '';
  const ok = await confirm2(
    `تنبيه: آخر ولادة مسجلة للأم ${displayText(mother)} بتاريخ ${fmtDate(chk.previousDate)}، ` +
    `والولادة الجديدة ${fmtDate(chk.newDate)} — الفارق ${chk.diffDays} يوم (${chk.diffMonths} شهر)، ` +
    `وهو أقل من الحد ${chk.limitDays} يوم (مدة حمل النوع ${chk.gestDays} يوم ناقص سماح 30 يوماً). ` +
    `قد يكون التاريخ خطأ، أو ولادة سابقة لم تُسجل، أو حالة خاصة. ` +
    `«حفظ رغم التنبيه» يحفظ ويسجل التجاوز، و«إلغاء» يرجعك لتصحيح التاريخ وبيانات النموذج باقية.`,
    { okText: 'حفظ رغم التنبيه', title: 'تنبيه فارق ولادتين' });
  if (!ok) return null;
  return `حُفظ رغم تنبيه فارق ولادتين: سابق ${chk.previousDate}، فارق ${chk.diffDays} يوم، حد ${chk.limitDays} يوم، تأكيد ${todayStr()}`;
}
// حوار تأكيد احترافي داخل التطبيق (بدل نافذة المتصفح)
function uiConfirm(message, opts = {}) {
  return new Promise(resolve => {
    const root = document.getElementById('confirmRoot');
    const danger = !!opts.danger;
    const title = opts.title || (danger ? 'تأكيد العملية' : 'تأكيد');
    const okText = opts.okText || (danger ? 'متابعة' : 'تأكيد');
    root.innerHTML = `<div class="modal-back cf-back">
      <div class="cf-box">
        <div class="cf-icon ${danger ? 'danger' : ''}">${danger ? '⚠️' : '❓'}</div>
        <div class="cf-title">${title}</div>
        <div class="cf-msg">${message}</div>
        <div class="cf-actions">
          <button class="btn outline" id="cf_no">إلغاء</button>
          <button class="btn ${danger ? 'danger' : ''}" id="cf_yes">${okText}</button>
        </div>
      </div></div>`;
    const done = v => { root.innerHTML = ''; if (!v) clearSaveBusy(); resolve(v); };
    root.querySelector('#cf_yes').addEventListener('click', () => done(true));
    root.querySelector('#cf_no').addEventListener('click', () => done(false));
    root.querySelector('.cf-back').addEventListener('click', e => { if (e.target.classList.contains('cf-back')) done(false); });
  });
}
// تأكيد للعمليات المهمة (حذف/تعديل) — يستنتج النبرة من النص
function confirm2(msg, opts = {}) {
  const danger = opts.danger != null ? opts.danger : /حذف|نفوق|نهائي|استبدال|استعادة/.test(msg);
  return uiConfirm(msg, { danger, okText: opts.okText || (/حذف|نهائي/.test(msg) ? 'حذف' : (danger ? 'متابعة' : 'حفظ')), title: opts.title });
}

/* ===== التوجيه ===== */
function setHash(h) { location.hash = h; }
function goBack() { history.length > 1 ? history.back() : setHash('#/home'); }
const ROUTES = {
  home: { t: 'حلالي', back: false, fn: screenHome },
  animals: { t: 'الحلال', back: false, fn: screenAnimals },
  females: { t: 'الإناث', back: false, fn: screenFemales },
  newborns: { t: 'المواليد', back: false, fn: screenNewborns },
  alerts: { t: 'التنبيهات', back: false, fn: screenAlerts },
  quick: { t: 'الخدمات والعمليات', back: true, fn: screenQuickMenu },
  settings: { t: 'الإعدادات والإدارة', back: true, fn: screenSettingsMenu },
  animal: { t: 'سجل البهيمة', back: true, fn: screenAnimalDetail },
  sires: { t: 'فحول المراح', back: false, fn: screenSires },
  control: { t: 'التحكّم والإدارة', back: true, fn: screenControl },
  conflicts: { t: 'اختبار وفحص التعارضات', back: true, fn: screenConflicts },
  'animal-edit': { t: 'بهيمة', back: true, fn: screenAnimalEdit },
  mating: { t: 'تلقيح / حمل', back: true, fn: screenMating },
  pregnancies: { t: 'الحمل والمتابعة', back: true, fn: screenPregnancies },
  'vaccine-types': { t: 'أنواع التطعيمات', back: true, fn: screenVaccineTypes },
  vaccinate: { t: 'إعطاء تطعيم', back: true, fn: screenVaccinate },
  'treatment-types': { t: 'أنواع العلاج', back: true, fn: screenTreatmentTypes },
  'vaccine-plan': { t: 'برنامج التطعيم', back: true, fn: screenVaccinePlan },
  medstock: { t: 'مخزون الأدوية واللقاحات', back: true, fn: screenMedStock },
  treat: { t: 'إعطاء علاج', back: true, fn: screenTreat },
  bulk: { t: 'عمليات بالجملة', back: true, fn: screenBulk },
  backup: { t: 'النسخ الاحتياطي', back: true, fn: screenBackup },
  types: { t: 'أنواع الحلال', back: true, fn: screenTypes },
  inspect: { t: 'تفقد الحلال', back: true, fn: screenInspect },
  finance: { t: 'المصروفات والميزانية', back: false, fn: screenFinance },
  fincats: { t: 'أنواع البنود', back: true, fn: screenFinCats },
  taglists: { t: 'شكل ولون الرقم', back: true, fn: screenTagLists },
  terms: { t: 'مصطلحات الذكر والأنثى', back: true, fn: screenTerms },
  reminders: { t: 'تنبيهات مخصّصة', back: true, fn: screenReminders },
  pens: { t: 'الحظائر', back: true, fn: screenPens },
  countage: { t: 'عمر حدّ البلوغ', back: true, fn: screenCountAge },
  carereminders: { t: 'تذكيرات الرعاية', back: true, fn: screenCareReminders },
  herdsettings: { t: 'إعدادات الحظيرة', back: true, fn: screenHerdSettings },
  contacts: { t: 'دليل التواصل', back: true, fn: screenContacts },
  festivals: { t: 'دليل المهرجانات', back: true, fn: screenFestivals },
  exchange: { t: 'تبادل المعلومات', back: true, fn: screenExchange },
  trash: { t: 'سلة المحذوفات', back: true, fn: screenTrash },
  archive: { t: 'المباع/النافق — الأرشيف', back: true, fn: screenArchive },
  editlog: { t: 'سجل التعديلات', back: true, fn: screenEditLog },
  notes: { t: 'دفتر الملاحظات', back: true, fn: screenNotes },
  tips: { t: 'النصائح والمعلومات', back: true, fn: screenTips },
  guide: { t: 'دليل الاستخدام', back: true, fn: screenGuide },
  texts: { t: 'محرر نصوص التطبيق', back: true, fn: screenTexts },
  members: { t: 'الأعضاء والصلاحيات', back: true, fn: screenMembers },
  messages: { t: 'مراسلة الأعضاء', back: true, fn: screenMessages },
  approvals: { t: 'طلبات الاعتماد', back: true, fn: screenApprovals },
  sync: { t: 'تحديث بيانات الإنترنت', back: true, fn: screenSync },
  internetversion: { t: 'نسخة الإنترنت', back: true, fn: screenInternetVersion },
  sitemap: { t: 'خريطة التطبيق', back: true, fn: screenSiteMap },
};
function parseHash() { const raw = (location.hash || '#/home').replace(/^#\//, ''); const p = raw.split('/'); let arg = p[1]; try { arg = arg == null ? arg : decodeURIComponent(arg); } catch (e) {} return { name: p[0] || 'home', arg }; }

function render() {
  if (!me) return;
  const { name, arg } = parseHash();
  const cur = currentMember();
  refreshHeaderMenus();
  if ((name === 'internetversion' && !internetControlAllowed())
      || (!internetVersionVisible() && MrahiLogic.INTERNET_ROUTES.includes(name)
          && !(name === 'sync' && _internetLoginEntry))) {
    // بلا فتح من مالك النظام لا تحكم ولا طريق ذاتي؛ والمخفية ملغاة التنشيط
    setRouteLang('ar');
    const dest = internetControlAllowed() ? '#/internetversion' : '#/home';
    if (location.hash !== dest) setHash(dest);
    if (name !== 'internetversion' || !internetControlAllowed()) return;
  }
  if (cur.role === 'shepherd' && !menuVisibilityNow().manager && !MrahiLogic.shepherdRouteAllowed(name)) {
    // أونلاين فقط: لوحة النت وحدها؛ لا شاشات قاعدة محلية عند الراعي
    setRouteLang(MrahiLogic.memberLang(cur));
    if (location.hash !== '#/sync') setHash('#/sync');
    if (name !== 'sync') return;
  }
  setRouteLang(MrahiLogic.routeLang(cur, name));
  if (name === 'sync') { _memberAdminStale = true; _shepherdMirrorStale = true; } // تحديث طلبات الرعاة/المرآة عند فتح الشاشة
  const r = ROUTES[name] || ROUTES.home;
  if (name !== 'animals' && name !== 'animal' && name !== 'animal-edit') animalReq = null;   // العرض المؤقت ينتهي بمغادرة الحلال
  document.getElementById('screenTitle').textContent = r.t;
  document.getElementById('backBtn').classList.toggle('hidden', !r.back);
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.route === '#/' + name));
  document.querySelectorAll('.fab').forEach(f => f.remove()); document.body.classList.remove('has-fab');
  releaseMedia();            // حرّر الكاميرا/الميكروفون عند أي تنقّل (منع تسريب الموارد)
  window.scrollTo(0, 0);
  try { r.fn(arg); applyTextOverrides(document.body); } catch (e) {
    // خطأ رسم شاشة لا يبقى صامتاً فوق القائمة السابقة فيبدو الضغط بلا أثر
    const msg = (e && e.message) || String(e);
    try { localStorage.setItem('mrahi_last_open_error', new Date().toISOString() + ' ' + name + '/' + (arg || '') + ' ' + msg); } catch (x) {}
    view().innerHTML = `<div class="card" style="background:#ffebee"><div class="li-title">⚠️ لم تُفتح الشاشة</div><div class="li-sub">السبب: ${esc(msg)}</div><div class="btn-row" style="margin-top:8px"><button class="btn sm" id="renderRetry">إعادة المحاولة</button><button class="btn sm outline" id="renderAnimals">قائمة الحلال</button></div></div>`;
    const rt = document.getElementById('renderRetry'); if (rt) rt.addEventListener('click', render);
    const ra = document.getElementById('renderAnimals'); if (ra) ra.addEventListener('click', () => { setHash('#/animals'); if (location.hash === '#/animals') render(); });
  }
}
function addFab(label, onClick) { document.querySelectorAll('.fab').forEach(f => f.remove()); const f = document.createElement('button'); f.className = 'fab'; f.textContent = label; f.addEventListener('click', onClick); document.body.appendChild(f); document.body.classList.add('has-fab'); }

/* ===== التنبيهات (حسابات) ===== */
const presentAnimal = (id) => { const a = animalById(id); return a && a.status === 'present' ? a : null; };
const upcomingBirths = () => C.pregnancies.filter(p => p.status === 'monitoring' && p.expected && presentAnimal(p.animal_id)).filter(p => { const d = daysUntil(p.expected); return d !== null && d >= 0 && d <= 7; }).sort((a, b) => (a.expected || '').localeCompare(b.expected || ''));
const upcomingVacc = () => C.vaccinations.filter(v => v.next_due && presentAnimal(v.animal_id)).filter(v => { const d = daysUntil(v.next_due); return d !== null && d >= 0 && d <= 30; }).sort((a, b) => (a.next_due || '').localeCompare(b.next_due || ''));
const activeTreatments = () => C.treatments.filter(t => t.withdrawal_end && presentAnimal(t.animal_id) && daysUntil(t.withdrawal_end) >= 0).sort((a, b) => (a.withdrawal_end || '').localeCompare(b.withdrawal_end || ''));
// جرعات علاج قادمة (next_due) خلال ١٤ يوماً — لتذكير المربي بإكمال كورس العلاج
const upcomingTreatDoses = () => C.treatments.filter(t => t.next_due && presentAnimal(t.animal_id)).filter(t => { const d = daysUntil(t.next_due); return d !== null && d >= 0 && d <= 14; }).sort((a, b) => (a.next_due || '').localeCompare(b.next_due || ''));
// أطول تحريم دواء سارٍ لبهيمة في تاريخ معيّن (من العلاجات والتطعيمات) — للتحذير عند البيع/الذبح/الحلب
function withdrawalActiveOn(animalId, dateStr) {
  const d = asciiDigits(dateStr).slice(0, 10) || todayStr();
  let latest = null;
  const consider = (end) => { const e = asciiDigits(end).slice(0, 10); if (e && e >= d && (!latest || e > latest)) latest = e; };
  C.treatments.filter(t => t.animal_id === animalId).forEach(t => consider(t.withdrawal_end));
  C.vaccinations.filter(v => v.animal_id === animalId).forEach(v => consider(v.withdrawal_end));
  return latest;   // تاريخ نصّي أو null
}

/* ===== الرئيسية ===== */
function bindHomeSearch() {
  const q = document.getElementById('q');
  if (q) q.addEventListener('input', () => {
    const term = MrahiLogic.normalizeSearch(q.value); const box = document.getElementById('qr');
    if (!term) { box.innerHTML = ''; return; }
    const codeTerm = MrahiLogic.normalizeAnimalCode(q.value);
    const res = C.animals.filter(a => a.status === 'present' && ((codeTerm && MrahiLogic.normalizeAnimalCode(a.code).includes(codeTerm)) || MrahiLogic.normalizeSearch(a.name).includes(term) || MrahiLogic.normalizeSearch(animalPenName(a)).includes(term))).slice(0, 8);
    box.innerHTML = res.length ? res.map(animalCard).join('') : '<div class="muted" style="padding:8px">لا نتائج</div>';
    bindCards(box); applyTextOverrides(box);
  });
}
function screenHome() {
  if (isShepherd()) {
    const pres = MrahiLogic.presentAnimals(C.animals);
    const born = pres.filter(a => isNewborn(a));
    view().innerHTML = `<div class="title-lg">حلالي</div>
      <div class="muted">أهلاً ${esc(me.full_name || '')} • راعي</div>
      <div class="stats" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        <div class="stat green" data-go="#/animals" style="cursor:pointer"><div class="n">${pres.length}</div><div class="l">موجود كله</div></div>
        <div class="stat lavender" data-go="#/newborns" style="cursor:pointer"><div class="n">${born.length}</div><div class="l">مجموع المواليد</div></div>
      </div>
      <div class="card"><h3>صلاحياتي</h3><div class="muted">اطلاع الحظيرة، إضافة مولود باعتماد المشرف أو المالك، وإرسال ملاحظاتي ورسائلي.</div>
        <div class="btn-row" style="margin-top:8px;flex-wrap:wrap">
          <button class="btn sm" data-go="#/animals">الحلال</button>
          <button class="btn sm outline" data-go="#/notes">دفتر الملاحظات</button>
          <button class="btn sm outline" data-go="#/messages">مراسلة الأعضاء</button>
          <button class="btn sm outline" data-go="#/sync">🌐 لوحة الراعي</button>
          <button class="btn sm outline" id="shepherdBackOwner">الرجوع للمالك</button>
        </div></div>
      ${window.MRAH_TRIAL && loadSyncSettings().enabled ? `<div class="card"><h3>🌐 إرسال للمالك عبر النت</h3>
        <div class="muted">يرسل طلبات المولود المعلقة وملاحظاتك فقط، ولا يغيّر بيانات المالك. المولود ينتظر اعتماد المشرف أو المالك.</div>
        ${_liveMe ? `<div class="muted">مسجّل الدخول: ${esc(_liveMe.client_number || '')}</div>`
          : `<div class="field"><label>رقم الجوال</label><input class="input" id="sh_phone" dir="ltr" type="tel" autocomplete="username"></div>
        <div class="field"><label>কلمة المرور / পাসওয়ার্ড</label><input class="input" id="sh_password" dir="ltr" type="password"></div>
        <button class="btn sm outline" id="sh_signin">تسجيل الدخول</button>`}
        <button class="btn sm" id="sh_send" style="margin-top:8px">إرسال للمالك</button>
        <div class="muted" id="sh_mirror" style="font-size:.82rem;margin-top:6px"></div></div>` : ''}
      <div class="search"><input id="q" placeholder="ابحث برقم/وسم/شريحة/اسم البهيمة"></div><div id="qr"></div>`;
    view().querySelectorAll('[data-go]').forEach(c => c.addEventListener('click', () => setHash(c.dataset.go)));
    document.getElementById('shepherdBackOwner').addEventListener('click', () => switchMember('owner'));
    { const si = document.getElementById('sh_signin');
      if (si) si.addEventListener('click', async () => {
        try { await hlalyApi.login(document.getElementById('sh_phone').value.trim(),
          document.getElementById('sh_password').value); toast('সাইন ইন হয়েছে ✅'); screenHome(); }
        catch (e) { toast('تعذّر تسجيل الدخول: ' + ((e && e.message) || e), 6500); }
      });
      const send = document.getElementById('sh_send');
      if (send) send.addEventListener('click', async () => {
        toast('انتظر لحظات… جارٍ الإرسال للمالك');
        try { const r = await shepherdSendToOwner();
          document.getElementById('sh_mirror').textContent =
            'أُرسل ' + r.sent + ' — مرآة المالك: ' + ((r.mirror.counts || {}).animal || 0)
            + ' بهيمة، آخر تحديث جهاز ' + (r.mirror.last_device_update_at || '—');
          toast('أُرسل للمالك ✅ المولود بانتظار الاعتماد');
        } catch (e) { toast((e && e.message) || 'تعذّر الإرسال', 6500); }
      }); }
    bindHomeSearch();
    return;
  }
  const hs = MrahiLogic.herdStats(C.animals, TYPES, allPens(), inHerdCount, isFollowingMother);
  const pres = hs.present;
  const sold = hs.sold.length;
  const forSale = hs.forSale.length;
  const dead = hs.dead.length;
  const born = hs.newborn;
  const bornM = hs.newbornMale.length, bornF = hs.newbornFemale.length;
  const births = upcomingBirths(), vaccs = upcomingVacc(), treats = activeTreatments();
  const recent = MrahiLogic.recentBirths(pres, isNewborn, 10);
  const hasHerd = can('animals', 'view');
  const roleLabel = 'صاحب حلال';
  // قرار مالك 2026-12-29: البطاقات الثلاث غالباً فارغة (ولادات/تطعيمات/علاجات)
  // تُنقل تحت في الرئيسية، وإن فرغت لا تُعرض فارغة؛ ألوان الشكل الأول كما هي.
  const statRow = (cols, cards) => `<div class="stats" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${cards.join('')}</div>`;
  const stat = (attrs, n, label, cls = '') => `<div class="stat ${cls}" ${attrs} style="cursor:pointer"><div class="n">${n}</div><div class="l">${label}</div></div>`;
  const upcomingCards = [
    births.length ? stat('data-go="#/alerts"', births.length, 'ولادات قادمة', 'amber') : '',
    vaccs.length ? stat('data-go="#/alerts"', vaccs.length, 'تطعيمات قادمة', 'blue') : '',
    treats.length ? stat('data-go="#/alerts"', treats.length, 'علاجات حالية', 'red') : '',
  ].filter(Boolean);
  const upcomingRow = upcomingCards.length ? statRow(upcomingCards.length, upcomingCards) : '';
  view().innerHTML = `
    <div class="title-lg">حلالي</div>
    <div class="muted">أهلاً ${esc(me.full_name || '')} • ${roleLabel}</div>
    ${hasHerd ? `<div class="muted" style="font-size:.8rem;margin:2px 0 4px">اضغط أي بطاقة لعرض محتواها</div>
    ${statRow(1, [
      stat('data-sfilter="present"', pres.length, 'موجود كله' + (speciesCountText(pres) ? '<br><span style="font-size:.72rem">' + speciesCountText(pres) + '</span>' : '') + '<br><span style="font-size:.72rem">بالحظيرة ' + hs.counted.length + ' • تابع لأمه ' + hs.following.length + (hs.other.length ? ' • غير محتسَب أخرى ' + hs.other.length : '') + '</span>', 'green'),
    ])}
    ${(() => { const cards = [
      bornM ? stat('data-born="male"', bornM, '👦 مواليد ذكور' + (speciesCountText(born.filter(a => a.sex === 'male')) ? '<br><span style="font-size:.72rem">' + speciesCountText(born.filter(a => a.sex === 'male')) + '</span>' : ''), 'blue') : '',
      bornF ? stat('data-born="female"', bornF, '👧 مواليد إناث' + (speciesCountText(born.filter(a => a.sex === 'female')) ? '<br><span style="font-size:.72rem">' + speciesCountText(born.filter(a => a.sex === 'female')) + '</span>' : ''), 'pink') : '',
      born.length ? stat('data-born="all"', born.length, '📦 مجموع المواليد' + (speciesCountText(born) ? '<br><span style="font-size:.72rem">' + speciesCountText(born) + '</span>' : ''), 'lavender') : '',
    ].filter(Boolean); return cards.length ? statRow(cards.length, cards) : ''; })()}
    ${(() => { const cards = [
      forSale ? stat('data-sale="1"', forSale, '💰 معدّ للبيع' + (speciesCountText(pres.filter(a => MrahiLogic.isForSale(a, loadPens()))) ? '<br><span style="font-size:.72rem">' + speciesCountText(pres.filter(a => MrahiLogic.isForSale(a, loadPens()))) + '</span>' : ''), 'amber') : '',
      sold ? stat('data-sfilter="sold"', sold, 'مباعة' + (speciesCountText(C.animals.filter(a => a.status === 'sold')) ? '<br><span style="font-size:.72rem">' + speciesCountText(C.animals.filter(a => a.status === 'sold')) + '</span>' : ''), 'mint') : '',
      dead ? stat('data-sfilter="dead"', dead, 'نافقة' + (speciesCountText(C.animals.filter(a => a.status === 'dead')) ? '<br><span style="font-size:.72rem">' + speciesCountText(C.animals.filter(a => a.status === 'dead')) + '</span>' : ''), 'sand') : '',
      stat('data-go="#/inspect"', '📊', 'إحصائيات', 'teal'),
    ].filter(Boolean); return statRow(cards.length, cards); })()}` : ''}
    ${hasHerd && can('animals', 'edit') && C.animals.length === 0 ? `<div class="card click hl" data-go="#/animal-edit/0"><div class="li-title">➕ أضف أول بهيمة</div><div class="li-sub">ابدأ بإضافة حلالك — تختار النوع (إبل/غنم/ماعز/بقر) داخل النموذج</div></div>` : ''}
    ${hasHerd ? `<div class="search"><input id="q" placeholder="ابحث برقم/وسم/شريحة/اسم البهيمة"></div><div id="qr"></div>` : ''}
    ${hasHerd && recent.total ? `<div class="card"><button type="button" class="births-head" id="birthsToggle" aria-expanded="false" aria-controls="birthsBody"><h3>👶 الولادات الجديدة (${recent.total})</h3><span class="births-arrow" id="birthsArrow">▾</span></button><div class="muted" style="margin-bottom:6px">👦 ذكور ${recent.male} • 👧 إناث ${recent.female}${recent.total - recent.male - recent.female > 0 ? ' • غير محدّد الجنس ' + (recent.total - recent.male - recent.female) : ''}</div><div class="births-body" id="birthsBody" hidden>${recent.total > recent.items.length ? `<div class="muted" style="margin-bottom:6px">أحدث ${recent.items.length} ظاهرة</div>` : ''}${recent.items.map(a => { const mom = motherAnimalOf(a); return `<div class="row click" data-newborn="${a.id}"><span class="k">${display(a)} • ${esc(sexTerm(a))}</span><span class="v">${arOf(TYPES, a.type)} • العمر ${esc(ageText(a.birth) || '—')}${mom ? ' • الأم ' + animalLink(mom) : ''}${animalPenName(a) ? ' • 🏠 ' + esc(animalPenName(a)) : ''}</span></div>`; }).join('') + (recent.total > recent.items.length ? '<button class="btn outline" id="allNewborns" style="margin-top:8px">عرض كل الولادات الجديدة</button>' : '')}</div></div>` : ''}
    ${can('breeding', 'view') && births.length ? `<div class="card"><h3>الولادات القادمة (٧ أيام)</h3>${births.map(p => row(animalLink(animalById(p.animal_id)), `${fmtDate(p.expected)} (بعد ${daysUntil(p.expected)} يوم)`)).join('')}</div>` : ''}
    ${can('treatments', 'view') && treats.length ? `<div class="card"><h3>العلاجات الحالية (تحت التحريم)</h3>${treats.map(t => row(animalLink(animalById(t.animal_id)), `${esc(t.med_name)} • ينتهي ${fmtDate(t.withdrawal_end)}`)).join('')}</div>` : ''}
    ${hasHerd ? upcomingRow : ''}
    ${tipsHomeCards()}${adSlotHtml('home')}`;
  view().querySelectorAll('[data-go]').forEach(c => c.addEventListener('click', () => setHash(c.dataset.go)));
  view().querySelectorAll('[data-sfilter]').forEach(c => c.addEventListener('click', () => {
    const s = c.dataset.sfilter;
    if (s === 'present') { pendingPresentAll = true; setHash('#/animals'); return; }
    pendingArchiveStatus = s; setHash('#/archive');
  }));
  view().querySelectorAll('[data-sale]').forEach(c => c.addEventListener('click', () => { pendingSaleOnly = true; setHash('#/animals'); }));
  view().querySelectorAll('[data-born]').forEach(c => c.addEventListener('click', () => { pendingNewbornFilter = c.dataset.born; setHash('#/animals'); }));
  view().querySelectorAll('[data-newborn]').forEach(c => c.addEventListener('click', () => openAnimalCard(c.dataset.newborn)));
  { const an = document.getElementById('allNewborns'); if (an) an.addEventListener('click', () => setHash('#/newborns')); }
  { const bt = document.getElementById('birthsToggle'); if (bt) bt.addEventListener('click', () => { const body = document.getElementById('birthsBody'); const open = body.hidden; body.hidden = !open; bt.setAttribute('aria-expanded', String(open)); const ar = document.getElementById('birthsArrow'); if (ar) ar.classList.toggle('open', open); }); }
  bindHomeSearch();
  bindCards(view());
  bindTipCards();
}

/* ===== النصائح والمعلومات ===== */
// نختار عنصراً عشوائياً من كل نوع عند كل دخول للرئيسية (تبديل عشوائي للاستفادة)
const pickRandom = (arr) => arr.length ? arr[Math.floor(Math.random() * arr.length)] : null;
function tipCard(item) {
  const isTip = item.kind === 'tip';
  return `<div class="card click tip-card ${isTip ? 'tip' : 'info'}" data-tip="${item.id}">
    <div class="tip-head"><span class="tip-ico">${isTip ? '💡' : 'ℹ️'}</span>
      <span class="tip-tag">${isTip ? 'نصيحة' : 'معلومة'}</span></div>
    <div class="li-title">${esc(item.title)}</div>
    <div class="li-sub">${esc(item.brief)}</div>
    <div class="tip-more">اضغط للتفاصيل ›</div>
  </div>`;
}
function tipsHomeCards() {
  const tips = C.tips.filter(t => t.kind === 'tip' && t.is_active !== false);
  const infos = C.tips.filter(t => t.kind === 'info' && t.is_active !== false);
  const chosen = [pickRandom(tips), pickRandom(infos)].filter(Boolean);
  return chosen.length ? chosen.map(tipCard).join('') : '';
}
function bindTipCards() {
  view().querySelectorAll('[data-tip]').forEach(c => c.addEventListener('click', () => {
    const item = C.tips.find(t => String(t.id) === c.dataset.tip);
    if (item) tipDetailModal(item);
  }));
}
function tipDetailModal(item) {
  const isTip = item.kind === 'tip';
  openModal(`${isTip ? '💡 نصيحة' : 'ℹ️ معلومة'}`, `
    <div class="li-title" style="margin-bottom:8px">${esc(item.title)}</div>
    <div class="tip-detail">${esc(item.detail || item.brief)}</div>`);
}

// بهائم بلغت حظيرة الوجهة المُعدَّة لها (سواء ببلوغ عمر حدّ البلوغ، أو بضبط الغرض «معدّ للبيع») ولم تُنقل إليها بعد —
// اقتراح فقط يحتاج تأكيدك (زر «نقل الآن»)؛ لا نقل صامت. «تجاهل» يُسكِت الاقتراح لهذه الوجهة بعينها دون منع اقتراحات لاحقة.
function penTransferCandidates() {
  const out = [];
  (C.animals || []).forEach(a => {
    if (a.status !== 'present' || !a.type) return;
    const r = countRuleFor(a.type);
    const destId = a.sex === 'male' ? r.malePenId : (a.sex === 'female' ? r.femalePenId : null);
    if (destId == null || a.pen_id === destId || MrahiLogic.isSalePenDef(penById(destId))) return;   // وجهة قديمة «معدّ للبيع» غرض لا مكان يُنقل إليه
    const ageReady = r.mode === 'age' && r.age > 0 && a.birth && ageMonths(a.birth) >= r.age;
    const saleReady = a.sex === 'male' && MrahiLogic.isForSale(a, loadPens());
    const countedReady = isHerdMember(a); // المحتسَبة عضو حظيرة كامل ولو صغيرة
    if (!ageReady && !saleReady && !countedReady) return;
    if (a.pen_transfer_skip === destId) return;   // جرى تجاهله لهذه الوجهة بعينها
    out.push({ a, destId, reason: saleReady ? 'sale' : countedReady && !ageReady ? 'counted' : 'age' });
  });
  return out;
}
// تذكيرات الرعاية المستحقّة خلال ٧ أيام القادمة (لكل نوع بإعداده الخاص) — فطام/تحقّق حمل/تجفيف قبل الولادة
function weaningDue() {
  return (C.animals || []).filter(a => a.status === 'present' && a.birth).map(a => {
    const days = careReminderFor(a.type).weaningDays; if (!days) return null;
    const d = daysUntil(addDays(a.birth, days));
    return (d != null && d >= 0 && d <= 7) ? { a, due: addDays(a.birth, days), d } : null;
  }).filter(Boolean).sort((x, y) => x.d - y.d);
}
function pregCheckDue() {
  // آخر تلقيح لكل بهيمة لم تبدأ متابعة حمل بعده بعد (لا سجل حمل بتاريخ تلقيح مساوٍ أو لاحق لهذا التلقيح)
  const lastMating = {};
  (C.matings || []).forEach(m => { const cur = lastMating[m.animal_id]; if (!cur || (m.date || '') > (cur.date || '')) lastMating[m.animal_id] = m; });
  return Object.values(lastMating).map(m => {
    const a = animalById(m.animal_id); if (!a || a.status !== 'present') return null;
    const days = careReminderFor(a.type).pregCheckDays; if (!days) return null;
    const already = (C.pregnancies || []).some(p => p.animal_id === m.animal_id && (!p.mating_date || p.mating_date >= m.date));
    if (already) return null;
    const d = daysUntil(addDays(m.date, days));
    return (d != null && d >= 0 && d <= 7) ? { a, m, due: addDays(m.date, days), d } : null;
  }).filter(Boolean).sort((x, y) => x.d - y.d);
}
function dryOffDue() {
  return (C.pregnancies || []).filter(p => p.status === 'monitoring' && p.expected).map(p => {
    const a = animalById(p.animal_id); if (!a || a.status !== 'present') return null;
    const days = careReminderFor(a.type).dryOffDays; if (!days) return null;
    const target = addDays(p.expected, -days);
    const d = daysUntil(target);
    return (d != null && d >= 0 && d <= 7) ? { a, p, due: target, d } : null;
  }).filter(Boolean).sort((x, y) => x.d - y.d);
}
/* ===== التنبيهات ===== */
function screenAlerts() {
  const births = upcomingBirths(), vaccs = upcomingVacc(), treats = activeTreatments(), doses = upcomingTreatDoses();
  const lowMeds = lowStockMeds(), expMeds = expiringMeds();
  const transfers = can('animals', 'edit') ? penTransferCandidates() : [];
  const weans = weaningDue(), pregChecks = pregCheckDue(), dryOffs = dryOffDue();
  const vtName = (id) => { const t = C.vaccineTypes.find(x => x.id === id); return t ? t.name : 'تطعيم'; };
  const medLine = (m) => { const dl = m.expiry ? daysUntil(m.expiry) : null; const ex = dl !== null && dl < 0; return row('💊 ' + esc(m.name), `${m.qty == null ? '' : esc(String(m.qty)) + ' ' + esc(m.unit || '')}${m.expiry ? ` • ${ex ? '⛔ منتهٍ' : 'ينتهي'} ${fmtDate(m.expiry)}` : ''}`); };
  const showMeds = can('treatments', 'view') && (lowMeds.length || expMeds.length);
  // تنبيهات مخصّصة أنشأها المستخدم (تُعرض أولاً)
  const rems = activeReminders().map(r => ({ r, mt: reminderMatches(r) })).filter(x => x.mt.length);
  const remCards = rems.map(({ r, mt }) => `<div class="card" style="background:#ede7f6"><h3>🔔 ${esc(r.title || 'تنبيه')} <span class="muted" style="font-weight:400">(${mt.length})</span></h3>${mt.map(a => `<div class="row click" data-goa="${a.id}"><span class="k">${display(a)}</span><span class="v">${esc(sexTerm(a))}${a.birth ? ' • ' + (ageText(a.birth) || '') : ''}${animalPenName(a) ? ' • 🏠 ' + esc(animalPenName(a)) : ''}</span></div>`).join('')}</div>`).join('');
  const transferCard = transfers.length ? `<div class="card" style="background:#ede7f6"><h3>🔀 بهائم جاهزة للنقل لحظيرة (${transfers.length})</h3>${transfers.map(({ a, destId, reason }) => {
    const destName = (penById(destId) || {}).name || '';
    return `<div class="row" style="align-items:center;flex-wrap:wrap;gap:6px">
      <span class="k click" data-goa="${a.id}">${display(a)} <span class="muted" style="font-weight:400;font-size:.78rem">${reason === 'sale' ? '💰 معدّ للبيع' : '🌱 بلغ عمر حدّ البلوغ'} → ${esc(destName)}</span></span>
      <span style="display:flex;gap:6px"><button class="btn sm" data-pxgo="${a.id}|${destId}">🔀 نقل الآن</button><button class="btn sm outline" data-pxskip="${a.id}|${destId}">تجاهل</button></span></div>`;
  }).join('')}</div>` : '';
  const bellAlerts = loadAnimalAlerts().filter(x => x.status !== 'done' && presentAnimal(x.animal_id))
    .sort((x, y) => (window.MrahiLogic.alertEffectiveMs(x) || 0) - (window.MrahiLogic.alertEffectiveMs(y) || 0));
  const bellDue = bellAlerts.filter(x => x.status === 'active' && window.MrahiLogic.alertIsDue(x));
  const bellCard = (bellAlerts.length || can('animals', 'edit')) ? `<div class="card" style="background:#ede7f6"><h3>🔔 تنبيهات البهائم${bellDue.length ? ' — حان موعد ' + bellDue.length : ''}</h3>${bellAlerts.length ? bellAlerts.map(x => { const an = presentAnimal(x.animal_id); const due = x.status === 'active' && window.MrahiLogic.alertIsDue(x); return `<div class="row click" data-bellanimal="${an.id}"><span class="k">${display(an)} — ${esc(x.title || 'تنبيه')}</span><span class="v" ${due ? 'style="color:#c62828;font-weight:700"' : ''}>${due ? '⏰ حان موعده • ' : x.status === 'paused' ? 'موقوف • ' : ''}${esc(alertWhenText(x))}</span></div>`; }).join('') : '<div class="muted">لا تنبيهات بهائم بعد.</div>'}${can('animals', 'edit') ? '<button class="btn sm" id="bellAdd" style="margin-top:8px">➕ إضافة تنبيه</button>' : ''}</div>` : '';
  view().innerHTML = bellCard + remCards + transferCard + `
    <div class="card" style="background:#fff8e1"><h3>🤰 ولادة متوقعة خلال ٧ أيام</h3>${births.length ? births.map(p => row(animalLink(animalById(p.animal_id)), `${fmtDate(p.expected)} • ${daysUntil(p.expected)} يوم`)).join('') : noItem()}</div>
    <div class="card" style="background:#ffebee"><h3>🚫 انتهاء مدة التحريم (علاجات جارية)</h3>${treats.length ? treats.map(t => row(animalLink(animalById(t.animal_id)), `${esc(t.med_name || '')} • ينتهي ${fmtDate(t.withdrawal_end)} (بعد ${daysUntil(t.withdrawal_end)} يوم)`)).join('') : noItem()}</div>
    <div class="card" style="background:#e8f5e9"><h3>💊 جرعات علاج قادمة (١٤ يوماً)</h3>${doses.length ? doses.map(t => row(animalLink(animalById(t.animal_id)), `${esc(t.med_name || '')} • ${fmtDate(t.next_due)} (بعد ${daysUntil(t.next_due)} يوم)`)).join('') : noItem()}</div>
    <div class="card" style="background:#e3f2fd"><h3>💉 مواعيد تطعيم قادمة (٣٠ يوماً)</h3>${vaccs.length ? vaccs.map(v => row(animalLink(animalById(v.animal_id)), `${esc(vtName(v.type_id))} • ${fmtDate(v.next_due)} (بعد ${daysUntil(v.next_due)} يوم)`)).join('') : noItem()}</div>
    ${weans.length ? `<div class="card" style="background:#fff8e1"><h3>🍼 موعد الفطام (٧ أيام)</h3>${weans.map(x => row(animalLink(x.a), `${fmtDate(x.due)} (بعد ${x.d} يوم)`)).join('')}</div>` : ''}
    ${pregChecks.length ? `<div class="card" style="background:#f3e5f5"><h3>🔬 وقت التحقق من الحمل (٧ أيام)</h3>${pregChecks.map(x => row(animalLink(x.a), `${fmtDate(x.due)} (بعد ${x.d} يوم)`)).join('')}</div>` : ''}
    ${dryOffs.length ? `<div class="card" style="background:#e0f2f1"><h3>🥛 وقت التجفيف قبل الولادة (٧ أيام)</h3>${dryOffs.map(x => row(animalLink(x.a), `${fmtDate(x.due)} (بعد ${x.d} يوم)`)).join('')}</div>` : ''}
    ${showMeds ? `<div class="card click" style="background:#fff3e0" data-go="#/medstock"><h3>📦 مخزون الأدوية واللقاحات (تنبيه)</h3>${lowMeds.length ? `<div class="li-title" style="color:#c62828">نفد/قارب النفاد (${lowMeds.length})</div>${lowMeds.map(medLine).join('')}` : ''}${expMeds.length ? `<div class="li-title" style="color:#e65100;margin-top:6px">قارب/منتهي الصلاحية (${expMeds.length})</div>${expMeds.map(medLine).join('')}` : ''}</div>` : ''}`;
  view().querySelectorAll('[data-go]').forEach(c => c.addEventListener('click', () => setHash(c.dataset.go)));
  view().querySelectorAll('[data-goa]').forEach(c => c.addEventListener('click', () => openAnimalCard(c.dataset.goa)));
  view().querySelectorAll('[data-bellanimal]').forEach(c => c.addEventListener('click', () => { const an = animalById(c.dataset.bellanimal); if (an) animalAlertsModal(an, true); }));
  const bellAdd = document.getElementById('bellAdd'); if (bellAdd) bellAdd.addEventListener('click', bellAddModal);
  bindCards(view());
  view().querySelectorAll('[data-pxgo]').forEach(b => b.addEventListener('click', async () => {
    const [id, destId] = b.dataset.pxgo.split('|').map(n => parseInt(n, 10));
    const ok = await guard(async () => { await dbUpdate('animals', id, { pen_id: destId, pen_transfer_skip: null }); });
    if (ok) { toast('تم النقل'); await loadAll(); screenAlerts(); }
  }));
  view().querySelectorAll('[data-pxskip]').forEach(b => b.addEventListener('click', async () => {
    const [id, destId] = b.dataset.pxskip.split('|').map(n => parseInt(n, 10));
    const ok = await guard(async () => { await dbUpdate('animals', id, { pen_transfer_skip: destId }, true); });   // تجاهل الاقتراح ليس تعديلاً حقيقياً على بيانات البهيمة — لا يحتاج فتح قفل التعديل
    if (ok) { toast('تم التجاهل'); await loadAll(); screenAlerts(); }
  }));
}

/* ===== إشعارات الجهاز (Local Notifications) — تصل حتى لو كان التطبيق مغلقاً، عبر @capacitor/local-notifications =====
   تُجدوَل محلياً بالكامل (بلا خادم/إنترنت): قرب الولادة، مواعيد التطعيم، جرعات العلاج، انتهاء فترة التحريم، والتنبيهات المخصّصة. */
function notifPlugin() { try { return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications) || null; } catch (e) { return null; } }
function notifAvail() { return !!(window.MRAH_APK && notifPlugin()); }
async function notifPermissionGranted() {
  const P = notifPlugin(); if (!P) return false;
  try { const r = await P.checkPermissions(); return !!(r && r.display === 'granted'); } catch (e) { return false; }
}
// يُستدعى عند أول تشغيل، أو عند إنشاء أول تنبيه مخصّص — يعرض حوار نظام أندرويد الرسمي لطلب الإذن
async function requestNotifPermission() {
  const P = notifPlugin(); if (!P) return false;
  try { const r = await P.requestPermissions(); return !!(r && r.display === 'granted'); } catch (e) { return false; }
}
// موعد الإشعار: يوم محدَّد الساعة (٨ صباحاً افتراضياً) بتوقيت الجهاز — يُرجع null إن كان الموعد قد مضى (لا نُجدوِل إلا المستقبل)
function notifAt(dateStr, hour) {
  if (!dateStr) return null;
  const d = new Date(asciiDigits(dateStr).slice(0, 10) + 'T00:00:00');
  if (isNaN(d.getTime())) return null;
  d.setHours(hour != null ? hour : 8, 0, 0, 0);
  return d.getTime() > Date.now() ? d : null;
}
let _lastNotifRefresh = 0;
// نسخة «أفضل جهد» غير مُنتظَرة (fire-and-forget) — تُستدعى بكثرة (كل loadAll) فتُقيَّد بفاصل زمني كي لا تُثقل الجسر الأصلي
function maybeRefreshNotifications() {
  const now = Date.now();
  if (now - _lastNotifRefresh < 120000) return;   // مرة كل دقيقتين كحدّ أقصى
  _lastNotifRefresh = now;
  refreshNotifications().catch(() => { /* أفضل جهد */ });
}
// إعادة جدولة كل إشعارات التطبيق من الصفر بناءً على البيانات الحالية — تُستدعى عند فتح التطبيق وبعد أي حفظ ذي صلة.
// إعادة الجدولة الكاملة (إلغاء ثم جدولة) في كل مرة تضمن عدم بقاء إشعار قديم بعد حذف/تعديل بياناته (لا حاجة لتتبّع الفروق يدوياً).
async function refreshNotifications() {
  if (!notifAvail() || !(await notifPermissionGranted())) return;
  const P = notifPlugin();
  try {
    const pending = await P.getPending();
    const ours = ((pending && pending.notifications) || []).filter(n => n.id < 900000000).map(n => ({ id: n.id }));
    if (ours.length) await P.cancel({ notifications: ours });
  } catch (e) { /* أفضل جهد */ }

  const notifs = [];
  const vtName = (id) => { const t = C.vaccineTypes.find(x => x.id === id); return t ? t.name : 'تطعيم'; };

  // قرب الولادة: تنبيه مسبق قبل يومين + تنبيه يوم الولادة المتوقّعة نفسه
  (C.pregnancies || []).filter(p => p.status === 'monitoring' && p.expected).forEach(p => {
    const a = animalById(p.animal_id); if (!a || a.status !== 'present') return;
    const soon = notifAt(addDays(p.expected, -2));
    if (soon) notifs.push({ id: 1500000 + p.id, title: '🤰 اقتربت الولادة', body: `${displayText(a)} — الولادة المتوقّعة بعد يومين`, schedule: { at: soon } });
    const today = notifAt(p.expected);
    if (today) notifs.push({ id: 1000000 + p.id, title: '🤰 الولادة المتوقّعة اليوم', body: displayText(a), schedule: { at: today } });
  });
  // مواعيد التطعيم
  (C.vaccinations || []).filter(v => v.next_due).forEach(v => {
    const at = notifAt(v.next_due); if (!at) return;
    const a = animalById(v.animal_id); if (!a || a.status !== 'present') return;
    notifs.push({ id: 2000000 + v.id, title: '💉 موعد تطعيم اليوم', body: `${displayText(a)} — ${vtName(v.type_id)}`, schedule: { at } });
  });
  // جرعات العلاج القادمة
  (C.treatments || []).filter(t => t.next_due).forEach(t => {
    const at = notifAt(t.next_due); if (!at) return;
    const a = animalById(t.animal_id); if (!a || a.status !== 'present') return;
    notifs.push({ id: 3000000 + t.id, title: '💊 جرعة علاج اليوم', body: `${displayText(a)} — ${t.med_name || ''}`, schedule: { at } });
  });
  // انتهاء فترة التحريم (علاجات وتطعيمات كلاهما يحمل withdrawal_end)
  (C.treatments || []).filter(t => t.withdrawal_end).forEach(t => {
    const at = notifAt(t.withdrawal_end); if (!at) return;
    const a = animalById(t.animal_id); if (!a || a.status !== 'present') return;
    notifs.push({ id: 4000000 + t.id, title: '⛔ انتهاء فترة التحريم اليوم', body: `${displayText(a)} — ${t.med_name || ''}`, schedule: { at } });
  });
  (C.vaccinations || []).filter(v => v.withdrawal_end).forEach(v => {
    const at = notifAt(v.withdrawal_end); if (!at) return;
    const a = animalById(v.animal_id); if (!a || a.status !== 'present') return;
    notifs.push({ id: 4500000 + v.id, title: '⛔ انتهاء فترة التحريم اليوم', body: `${displayText(a)} — ${vtName(v.type_id)}`, schedule: { at } });
  });
  // تنبيهات مخصّصة (تذكير مفتوح): شرط تاريخ محدَّد (إشعار واحد)، أو عمر مُحدَّد (إشعار لكل بهيمة ضمن النطاق تبلغه مستقبلاً)
  activeReminders().forEach(r => {
    const title = '🔔 ' + (r.title || 'تنبيه');
    if (r.date) {
      const at = notifAt(r.date);
      if (at) notifs.push({ id: 5000000 + r.id, title, body: title, schedule: { at } });
      return;
    }
    if (r.months) {
      const scope = C.animals.filter(a => a.status === 'present' && (!r.type || a.type === r.type) && (!r.animals || !r.animals.length || r.animals.includes(a.id)));
      scope.forEach(a => {
        if (!a.birth) return;
        const at = notifAt(addMonths(a.birth, r.months));
        if (at) notifs.push({ id: 5000000 + (r.id % 9000) * 100000 + (a.id % 100000), title, body: `${title} — ${displayText(a)}`, schedule: { at } });
      });
    }
  });

  // تنبيهات بهيمة واحدة: أول ١٢ موعداً قادماً لكل تنبيه نشط لبهيمة موجودة
  loadAnimalAlerts().forEach((x, xi) => {
    const a = presentAnimal(x.animal_id); if (!a) return;
    window.MrahiLogic.alertOccurrences(x, Date.now(), 12, 180).forEach((t, ti) => {
      notifs.push({ id: 8000000 + ((Math.abs(Number(x.id) || xi) % 70000) * 12) + ti, title: '🔔 ' + (x.title || 'تنبيه'), body: `${displayText(a)}${x.note ? ' — ' + x.note : ''}`, schedule: { at: new Date(t) }, extra: { animal_id: a.id } });
    });
  });

  // تذكيرات الرعاية (لكل نوع بإعداده الخاص): فطام، تحقّق من حمل، تجفيف قبل الولادة
  (C.animals || []).filter(a => a.status === 'present' && a.birth).forEach(a => {
    const days = careReminderFor(a.type).weaningDays; if (!days) return;
    const at = notifAt(addDays(a.birth, days)); if (!at) return;
    notifs.push({ id: 6000000 + a.id, title: '🍼 موعد الفطام اليوم', body: displayText(a), schedule: { at } });
  });
  { const lastMating = {}; (C.matings || []).forEach(m => { const cur = lastMating[m.animal_id]; if (!cur || (m.date || '') > (cur.date || '')) lastMating[m.animal_id] = m; });
    Object.values(lastMating).forEach(m => {
      const a = animalById(m.animal_id); if (!a || a.status !== 'present') return;
      const days = careReminderFor(a.type).pregCheckDays; if (!days) return;
      const already = (C.pregnancies || []).some(p => p.animal_id === m.animal_id && (!p.mating_date || p.mating_date >= m.date));
      if (already) return;
      const at = notifAt(addDays(m.date, days)); if (!at) return;
      notifs.push({ id: 6500000 + m.id, title: '🔬 وقت التحقق من الحمل اليوم', body: displayText(a), schedule: { at } });
    });
  }
  (C.pregnancies || []).filter(p => p.status === 'monitoring' && p.expected).forEach(p => {
    const a = animalById(p.animal_id); if (!a || a.status !== 'present') return;
    const days = careReminderFor(a.type).dryOffDays; if (!days) return;
    const at = notifAt(addDays(p.expected, -days)); if (!at) return;
    notifs.push({ id: 7000000 + p.id, title: '🥛 وقت التجفيف اليوم', body: displayText(a), schedule: { at } });
  });

  if (!notifs.length) return;
  try { await P.schedule({ notifications: notifs }); } catch (e) { /* أفضل جهد */ }
}
// طلب الإذن أول مرة فقط (عند أول تشغيل) — لا يُعاد تلقائياً بعد ذلك مهما كان قرار المستخدم؛ يبقى بإمكانه طلبه يدوياً لاحقاً (مثلاً عند إنشاء أول تنبيه مخصّص)
async function ensureNotifPermissionOnce() {
  if (!notifAvail()) return;
  let asked = false; try { asked = !!localStorage.getItem('mrahi_notif_asked'); } catch (e) {}
  if (asked) return;
  try { localStorage.setItem('mrahi_notif_asked', '1'); } catch (e) {}
  if (await notifPermissionGranted()) { refreshNotifications().catch(() => {}); return; }
  const ok = await confirm2('يرسل حلالي تذكيرات (قرب الولادة، مواعيد التطعيم، جرعات العلاج، انتهاء فترة التحريم، وتنبيهاتك المخصّصة) حتى عند إغلاق التطبيق — تحتاج السماح بالإشعارات لجهازك.', { okText: 'السماح بالإشعارات' });
  if (ok) { await requestNotifPermission(); refreshNotifications().catch(() => {}); }
}

/* ===== الحلال ===== */
let animalFilter = '';
let animalPenFilter = (() => { try { return localStorage.getItem('mrahi_f_pen') || ''; } catch (e) { return ''; } })(); // ''=كل الحظائر، 'none'=بدون حظيرة، رقم=حظيرة معينة
function loadFilterArr(k, def) { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : def; } catch (e) { return def; } }
function saveAnimalFilters() { try { localStorage.setItem('mrahi_f_source', JSON.stringify(animalSourceSel)); localStorage.setItem('mrahi_f_sex', JSON.stringify(animalSexSel)); localStorage.setItem('mrahi_f_sale', animalSaleOnly ? '1' : '0'); localStorage.setItem('mrahi_f_nopen', noPenOnly ? '1' : '0'); localStorage.setItem('mrahi_f_prod', productionOnly ? '1' : '0'); localStorage.setItem('mrahi_f_unnumbered', unnumberedOnly ? '1' : '0'); } catch (e) {} }
function toggleSel(arr, v) { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); }
// التبويب المختار في شاشة سجل البهيمة (البيانات/النسب/الإنجاب/المرضي/العلاجات/التطعيمات)
let animalRecTab = 'basic';
// مرشّحات العرض: اختيار متعدّد؛ مصفوفة فارغة = «الكل» (لا قيد على هذا الصفّ). تُحفظ آخر اختيار.
// لوحة الفلاتر الإضافية (الحالة/المصدر/الجنس/الحظيرة) قابلة للطيّ لتبسيط الشاشة — تبقى حالتها كما هي بين عمليات إعادة الرسم
let animalFiltersOpen = false;
const ALL_SOURCES = ['born', 'purchased', 'gift', 'unknown'];   // المصدر فقط؛ «معدّ للبيع» غرض مستقل
const ALL_SEXES = ['male', 'female'];
// إصلاح لمرة واحدة: فلاتر علقت من النسخ السابقة (كانت بطاقات الرئيسية تحفظ «مواليد/للبيع» فوق فلاتر المستخدم)
try { if (!localStorage.getItem('mrahi_f_reset_v1')) { ['mrahi_f_source', 'mrahi_f_sex', 'mrahi_f_nopen', 'mrahi_f_prod'].forEach(k => localStorage.removeItem(k)); localStorage.setItem('mrahi_f_reset_v1', '1'); } } catch (e) {}
let animalSourceSel = loadFilterArr('mrahi_f_source', []);
// ترحيل اختيار قديم: ['sale'] وحدها كانت تعني المعدّ للبيع، وsale مع غيرها إباحة لا قيد
let animalSaleOnly = (() => { try { return localStorage.getItem('mrahi_f_sale') === '1'; } catch (e) { return false; } })();
if (animalSourceSel.length === 1 && animalSourceSel[0] === 'sale') animalSaleOnly = true;
animalSourceSel = MrahiLogic.normalizeFilterSelection(animalSourceSel, ALL_SOURCES);
let animalSexSel = MrahiLogic.normalizeFilterSelection(loadFilterArr('mrahi_f_sex', []), ALL_SEXES);
let noPenOnly = (() => { try { return localStorage.getItem('mrahi_f_nopen') === '1'; } catch (e) { return false; } })();
// فلتر سريع: «الإنتاج عندي بدون المشترى» = كل مولودة عند المالك موجودة، محتسبة عضو حظيرة أو تتبع أمها؛ المشترى والمجهول خارجها
let productionOnly = (() => { try { return localStorage.getItem('mrahi_f_prod') === '1'; } catch (e) { return false; } })();
let unnumberedOnly = (() => { try { return localStorage.getItem('mrahi_f_unnumbered') === '1'; } catch (e) { return false; } })();
let animalCodeSearch = '';
let animalShowUncountedOverride = false;
// طلب لمرة واحدة من بطاقات «المواليد» بالرئيسية: يعرض المواليد الحقيقيين فقط (غير المحتسَبين بعد) — يُستهلَك عند أول عرض ثم يُمسح
let pendingNewbornFilter = null;   // 'male'|'female'|'all'|null
// طلب لمرة واحدة من بطاقة «في الحظيرة» بالرئيسية: يعرض المحتسَبين فقط (inHerdCount) فيتطابق العدد مع رقم البطاقة تماماً
let pendingCountedOnly = false;
let pendingPresentAll = false;
let pendingSaleOnly = false;
// العرض المؤقت الحالي من بطاقات الرئيسية (لا يُحفظ) — يزول عند مغادرة الحلال أو لمس أي فلتر
let animalReq = null;
// آخر «رقم حظيرة» مُدخَل — يُثبَّت تلقائياً في إضافة البهيمة التالية حتى يُغيَّر (إدخال أسرع للدفعات)
let lastPen = (() => { try { return localStorage.getItem('mrahi_last_pen') || ''; } catch (e) { return ''; } })();
// آخر بهيمة مُدخَلة (لِزر «نسخ من آخر إدخال» — تسريع الإدخال المتكرّر)
let lastAnimal = (() => { try { return JSON.parse(localStorage.getItem('mrahi_last_animal') || 'null'); } catch (e) { return null; } })();
function animalCard(a, extraHtml) {
  const mother = motherAnimalOf(a);
  const nextVacc = a.status === 'present' ? C.vaccinations.filter(v => v.animal_id === a.id && v.next_due).sort((x, y) => (x.next_due || '').localeCompare(y.next_due || ''))[0] : null;
  const wd = a.status === 'present' ? withdrawalActiveOn(a.id, todayStr()) : null;
  const place = a.status === 'present' ? placeLabel(a) : arOf(STATUS, a.status);
  const off = offspringOfAnimal(a).length;
  // بطاقة قائمة واضحة مختصرة (قرار مالك 2026-12-27): صف قصير متوازن، الوسم
  // كتلة واحدة، وبياناتها بجانبه في سطرين متقاربين بلا فراغ ولا شرح طويل:
  // النوع والجنس وبالحظيرة/تابع، ثم الأم والعمر والإنجاب والحظيرة إن وجدت.
  const line1 = [arOf(TYPES, a.type), esc(sexTerm(a)) + (!isExited(a) && purposeLabelOf(a) ? ' • ' + purposeLabelOf(a) : ''),
    (a.status === 'present' && isFollowingMother(a) ? '👶 ' : '') + esc(place),
    isExited(a) && exitDateOf(a) ? fmtDate(exitDateOf(a)) : ''].filter(Boolean).join(' • ');
  const line2 = [
    mother ? '🤱 الأم: ' + animalLink(mother) : (a.mother_name ? '🤱 الأم: ' + esc(a.mother_name) : ''),
    ageTextOf(a) ? esc(ageLineOf(a)) : '',
    off ? '<span class="alink" data-off="' + a.id + '" role="link" tabindex="0">👶 الإنجاب ' + off + '</span>' : '',
    !isExited(a) && animalPenName(a) ? penLink(a) : '',
  ].filter(Boolean).join(' • ');
  const alerts = [
    nextVacc ? `<span class="badge">💉 ${daysUntil(nextVacc.next_due) < 0 ? 'تطعيم متأخّر منذ' : 'تطعيم قادم'} ${fmtDate(nextVacc.next_due)}</span>` : '',
    wd ? `<span class="badge dead">⛔ تحت التحريم حتى ${fmtDate(wd)}</span>` : '',
    countedAnomalyShort(a) ? `<span style="color:#b3261e;font-weight:700">${countedAnomalyShort(a)}</span>` : '',
    identicalSourceShort(a) ? `<span style="color:#b3261e;font-weight:700">${identicalSourceShort(a)}</span>` : '',
  ].filter(Boolean).join(' ');
  return `<div class="card click animal-row" data-aid="${a.id}">
    <div class="animal-id li-title">${display(a)}</div>
    <div class="animal-main">
      <div class="li-sub animal-line">${line1}</div>
      ${line2 ? `<div class="li-sub animal-line">${line2}</div>` : ''}
      ${alerts ? `<div class="li-sub animal-line animal-alerts">${alerts}</div>` : ''}
      ${extraHtml || ''}
    </div>
  </div>`;
}

function bindCards(root) {
  root.querySelectorAll('[data-alink]').forEach(el => el.addEventListener('click', (e) => { e.stopPropagation(); openAnimalCard(el.dataset.alink); }));
  root.querySelectorAll('[data-penlink]').forEach(el => el.addEventListener('click', (e) => { e.stopPropagation(); resetAnimalSecondaryFilters(); animalFilter = el.dataset.pentype || ''; animalPenFilter = (el.dataset.pentype ? el.dataset.pentype + '|' : '') + el.dataset.penlink; try { localStorage.setItem('mrahi_f_pen', animalPenFilter); } catch (err) {} setHash('#/animals'); }));
  root.querySelectorAll('[data-aid]').forEach(c => c.addEventListener('click', () => openAnimalCard(c.dataset.aid)));
  root.querySelectorAll('[data-off]').forEach(el => el.addEventListener('click', (e) => { e.stopPropagation(); offspringListModal(parseInt(el.dataset.off, 10)); }));
  root.querySelectorAll('[data-momopen]').forEach(el => el.addEventListener('click', (e) => { e.stopPropagation(); openAnimalCard(el.dataset.momopen); }));
  root.querySelectorAll('[data-countedfix]').forEach(el => el.addEventListener('click', (e) => {
    e.stopPropagation();
    const [idsPart, targetPart] = String(el.dataset.countedfix).split('|');
    countedFixModal(idsPart.split(',').map(Number), targetPart === '1');
  }));
  root.querySelectorAll('[data-count]').forEach(el => el.addEventListener('click', async (e) => { e.stopPropagation(); const id = parseInt(el.dataset.count, 10); const ok = await guard(async () => { await dbUpdate('animals', id, { counted: true }); }); if (ok) { toast('أُضيفت لعدد الحظيرة'); await loadAll(); render(); } }));
}
// قائمة مواليد أمّ بعينها (من بطاقة البهيمة)
function offspringListModal(motherId) {
  const mother = animalById(motherId);
  const summary = offspringSummaryOf(mother);
  openModal('مواليد ' + (mother ? displayText(mother) : ''),
    `<div class="muted" style="margin-bottom:6px">${summary.total} مولود</div>`
    + (summary.total ? offspringListHtml(summary) : noItem()),
    () => bindCards(document.getElementById('modalRoot')));
}
// نافذة عامة تعرض قائمة بهائم قابلة للنقر (فتح سجل كل واحدة)
function animalListModal(title, list) {
  openModal(title,
    `<div class="muted" style="margin-bottom:6px">${list.length} بهيمة</div>`
    + (list.length ? list.map(o => animalCard(o)).join('') : noItem()),
    () => { document.querySelectorAll('#modalRoot [data-aid]').forEach(c => c.addEventListener('click', () => openAnimalCard(c.dataset.aid))); });
}
// ربط الفحل بأبنائه/بناته والإناث اللي لقّحها — بمطابقة نصّية (اسم/رقم) مع حقل «الأب» في المواليد وحقلَي الفحل في التلقيح،
// لأن father_id (الربط المباشر) غير مُستخدَم فعلياً في أي شاشة إضافة — يبقى الحقل نصّاً حرّاً دائماً (تلقيح من داخل الحظيرة أو خارجها)
function sireMatchesText(fatherName, sire) { return MrahiLogic.sireTextMatches(fatherName, sire); }
function sireOffspring(sire) {
  if (!sire) return [];
  if (sire._extSire || animalById(sire.id) !== sire) return MrahiLogic.externalSireOffspring(sire, C.animals, loadExternalSires());
  return offspringOfAnimal(sire);
}
function sireMatedFemales(sire) {
  if (!sire || !sire.type) return [];
  const ids = new Set(); const isInternal = animalById(sire.id) === sire;
  C.matings.forEach(m => {
    const female = animalById(m.animal_id);
    if (!female || female.type !== sire.type || female.sex !== 'female') return;
    if (!sireMatchesText(m.sire_code, sire) && !sireMatchesText(m.sire_name, sire)) return;
    const internalHits = C.animals.filter(a => a.sex === 'male' && a.type === sire.type &&
      (sireMatchesText(m.sire_code, a) || sireMatchesText(m.sire_name, a)));
    if (isInternal ? (internalHits.length !== 1 || internalHits[0].id !== sire.id) : internalHits.length) return;
    if (!isInternal) {
      const extHits = loadExternalSires().filter(x => x.type === sire.type &&
        (sireMatchesText(m.sire_code, x) || sireMatchesText(m.sire_name, x)));
      if (extHits.length !== 1 || String(extHits[0].id) !== String(sire.id)) return;
    }
    ids.add(m.animal_id);
  });
  return Array.from(ids).map(animalById).filter(Boolean);
}
// رقاقات نوع الحلال المشتركة (تُستخدم في الحلال/الإناث/الفحول/المواليد) — نفس المتغيّر animalFilter يبقى مشتركاً بينها كلها
function typeChipsHtml(countFn) {
  const chip = (k, label) => {
    const n = countFn ? countFn(k) : null;
    if (n === 0 && animalFilter !== k) return '';   // لا فلتر فارغ: إبل صفر لا تظهر، والقعود يجعلها واحداً
    return `<span class="chip ${animalFilter === k ? 'active' : ''}" data-f="${k}">${label}${n == null ? '' : ' (' + n + ')'}</span>`;
  };
  return `<div class="chips">${chip('', 'الكل')}${TYPES.map(t => chip(t.k, t.ar)).join('')}</div>`;
}
function bindTypeChips(rerender, onPick) {
  view().querySelectorAll('[data-f]').forEach(c => c.addEventListener('click', () => {
    animalFilter = c.dataset.f;
    if (onPick) onPick(animalFilter);
    rerender();
  }));
}
function resetAnimalSecondaryFilters() {
  animalReq = null;
  animalSourceSel = []; animalSexSel = []; animalSaleOnly = false;
  noPenOnly = false; productionOnly = false; unnumberedOnly = false;
  animalCodeSearch = ''; animalPenFilter = ''; animalShowUncountedOverride = true;
  try { localStorage.setItem('mrahi_f_pen', ''); } catch (e) {}
  saveAnimalFilters();
}
function parsePenFilter(v) {
  const t = String(v || '');
  if (!t) return { type: '', pen: '' };
  if (t.includes('|')) { const i = t.indexOf('|'); return { type: t.slice(0, i), pen: t.slice(i + 1) }; }
  return { type: '', pen: t };
}
function penFilterHtml(baseFn) {
  // فصل كامل: خيارات الحظائر مجمّعة تحت نوعها، وكل خيار «نوع|حظيرة» بعدد ذلك النوع وحده
  // ضمن بقية فلاتر الشاشة (baseFn) حتى يطابق عدد الخيار قائمته عند اختياره
  const present = C.animals.filter(a => a.status === 'present' && (!baseFn || baseFn(a)));
  const types = TYPES.filter(t => !animalFilter || t.k === animalFilter);
  const groups = types.map(t => {
    const inType = present.filter(a => a.type === t.k);
    const pens = allPens()
      .filter(p => !MrahiLogic.isSalePenDef(p))
      .map(p => ({ p, n: inType.filter(a => MrahiLogic.animalInPen(a, p.id, allPens())).length }))
      .filter(x => x.n > 0 && (!x.p.type || x.p.type === t.k || x.n > 0))
      .sort((a, b) => a.p.name.localeCompare(b.p.name, 'ar'));
    const noPenN = inType.filter(a => !animalPenName(a)).length;
    const opts = pens.map(x => {
      const v = t.k + '|' + x.p.id;
      return `<option value="${esc(v)}" ${animalPenFilter === v ? 'selected' : ''}>${esc(x.p.name)}${x.p.type && x.p.type !== t.k ? ' ⚠️ حظيرة نوع آخر' : ''} (${x.n})</option>`;
    }).join('') + (noPenN || animalPenFilter === t.k + '|none'
      ? `<option value="${t.k}|none" ${animalPenFilter === t.k + '|none' ? 'selected' : ''}>بدون حظيرة (${noPenN})</option>` : '');
    return opts ? `<optgroup label="${esc(t.ar)}">${opts}</optgroup>` : '';
  }).join('');
  const scoped = animalFilter ? present.filter(a => a.type === animalFilter) : present;
  const known = !animalPenFilter || groups.includes('value="' + esc(animalPenFilter) + '"');
  return `<div class="field"><label>🏠 الحظيرة (مفصولة حسب النوع)</label><select id="penFilterSel">
    <option value="" ${!animalPenFilter ? 'selected' : ''}>${animalFilter ? arOf(TYPES, animalFilter) + ' — كل حظائره' : 'كل الأنواع — كل الحظائر'} (${scoped.length})</option>
    ${groups}
    ${known ? '' : `<option value="${esc(animalPenFilter)}" selected>حظيرة محذوفة/من نوع آخر — غيّرها</option>`}
    </select></div>`;
}
function bindPenFilter(rerender) { const el = document.getElementById('penFilterSel'); if (el) el.addEventListener('change', () => { animalReq = null; animalPenFilter = el.value; try { localStorage.setItem('mrahi_f_pen', animalPenFilter); } catch (e) {} rerender(); }); }
function penMatches(a) {
  if (!animalPenFilter) return true;
  const { type, pen } = parsePenFilter(animalPenFilter);
  if (type && a.type !== type) return false;
  if (pen === 'none') return !animalPenName(a);
  return MrahiLogic.animalInPen(a, pen, allPens());
}
// عرض مجمّع نوع←حظيرة بعناوين وأعداد تجمع للقائمة كلها، بلا تداخل بين المجموعات
function groupedAnimalsHtml(list, cardFn) {
  const groups = MrahiLogic.groupAnimals(list, TYPES.map(t => t.k), animalPenName);
  return groups.map(g => `<div class="li-title" style="margin:12px 2px 6px;color:var(--green)">${esc(arOf(TYPES, g.type) || 'أخرى')} • 🏠 ${esc(g.penName || 'بدون حظيرة')} (${g.items.length})</div>` + g.items.map(cardFn).join('')).join('');
}

/* ===== طباعة نتائج أي فلتر TXT/PDF بنفس الشكل الأول، وإخفاء الأزرار إن فرغت النتيجة ===== */
function filterPrintRows(list) {
  return (list || []).map(a => {
    if (a && a._extSire) return MrahiLogic.filterPrintRow(
      Object.assign({}, a, { sex: 'male', status: 'present' }), null,
      a.birth ? ageText(a.birth) : '', () => 'ذكر', null, () => 'فحل خارجي', '',
      { typeLabel: arOf(TYPES, a.type) || 'غير محدّد النوع', typeOrder: TYPES.findIndex(t => t.k === a.type), penName: 'فحل خارج المراح' });
    const alerts = [countedAnomalyShort(a) ? 'متطابقة وتختلف في الاحتساب — أصلحها' : '',
      identicalSourceShort(a) ? 'متطابقة وتختلف في المصدر — أصلحها' : ''].filter(Boolean).join('؛ ');
    return MrahiLogic.filterPrintRow(a, motherAnimalOf(a), ageTextOf(a) || '',
      sexTerm, x => arOf(STATUS, x.status), placeLabel, alerts,
      { typeLabel: arOf(TYPES, a.type) || 'غير محدّد النوع', typeOrder: TYPES.findIndex(t => t.k === a.type),
        penName: a.status === 'present' ? (animalPenName(a) || 'بدون حظيرة') : '' });
  });
}
function printAgeDirLabel() {
  return animalSortDir() === 'asc' ? 'العمر تصاعدي (الأصغر أولاً) ثم الأم' : 'العمر تنازلي (الأكبر أولاً) ثم الأم';
}
function filterPrintHtml(list) {
  if (isShepherd()) return ''; // الراعي يطّلع فقط — لا طباعة ولا مشاركة ولا تصدير
  if (!list || !list.length) return '';
  return `<div class="btn-row" style="margin:8px 0"><button class="btn sm outline" data-fprint="txt">📄 عرض النص TXT</button><button class="btn sm outline" data-fprint="pdf">🖨️ طباعة PDF</button></div>`;
}

// ===== مشاركة مباشرة أصلية وحفظ بتحديد المكان (قرار مالك 2026-12-27) =====
// WebView على هواوي لا يوفر navigator.share موثوقًا فكانت «مشاركة» تنسخ فقط، والحفظ كان
// يذهب لمجلد النسخ دون اختيار. الآن: قائمة مشاركة أندرويد نفسها (واتساب وغيره) عبر
// إضافة SaveFolder الأصلية، وحفظ بمنتقي «حفظ باسم» يحدد فيه المستخدم المكان والاسم قبل
// الحفظ ويظهر المكان بعده. النسخ/التنزيل احتياط أخير فقط ويُقال صراحة.
async function blobToBase64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function nativeShareText(title, text) {
  const p = sfPlugin(); if (!p || !p.shareText) return false;
  try { await p.shareText({ title, text }); return true; } catch (e) { return false; }
}
async function nativeShareFile(filename, blob, title) {
  const p = sfPlugin(); if (!p || !p.shareFile) return false;
  try { await p.shareFile({ filename, mime: blob.type || 'application/octet-stream', title: title || 'حلالي', dataBase64: await blobToBase64(blob) }); return true; } catch (e) { return false; }
}
// حفظ بتحديد المكان: منتقي أندرويد الرسمي أولًا، ثم منتقي المتصفح، ثم تنزيل مع إعلان مكانه الغالب
async function saveFileWithPicker(filename, blob) {
  const p = sfPlugin();
  if (p && p.saveFileAs) {
    try {
      const r = await p.saveFileAs({ filename, mime: blob.type || 'application/octet-stream', dataBase64: await blobToBase64(blob) });
      return { ok: true, name: (r && r.name) || filename, place: (r && r.place) || 'المكان الذي اخترته' };
    } catch (e) {
      if (e && /cancel/i.test(e.message || '')) return { ok: false, cancelled: true };
      return { ok: false, reason: (e && e.message) || 'save-failed' };
    }
  }
  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({ suggestedName: filename });
      const w = await handle.createWritable(); await w.write(blob); await w.close();
      return { ok: true, name: handle.name || filename, place: 'المكان الذي اخترته' };
    } catch (e) {
      if (e && e.name === 'AbortError') return { ok: false, cancelled: true };
    }
  }
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, name: filename, place: 'مجلد التنزيلات غالبًا (لا منتقي مكان في هذا المتصفح)' };
}
function savePickerHint() {
  return (sfPlugin() && sfPlugin().saveFileAs)
    ? '📂 الحفظ يفتح منتقي ملفات أندرويد: حدّد المكان والاسم بنفسك قبل الحفظ، ويظهر المكان هنا بعده.'
    : '📂 الحفظ ينزّل الملف، ومكانه الغالب مجلد التنزيلات.';
}
async function shareBlobFile(filename, blob) {
  if (await nativeShareFile(filename, blob, 'طباعة فلتر — حلالي')) { toast('فتحت قائمة المشاركة — اختر واتساب أو غيره 📨'); return; }
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'طباعة فلتر — حلالي' }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  const r = await saveFileWithPicker(filename, blob);
  toast(r.ok ? ('حُفظ ' + r.name + ' في: ' + r.place + ' ✅') : r.cancelled ? 'أُلغي الحفظ — لم يُحفظ شيء' : 'تعذّرت المشاركة والحفظ');
}
function pdfFromJpegs(pages) {
  const enc = new TextEncoder(); const chunks = []; let len = 0; const offsets = [];
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); len += b.length; };
  push('%PDF-1.4\n');
  const pageIds = pages.map((_, i) => 3 + i * 3), contentIds = pages.map((_, i) => 4 + i * 3), imageIds = pages.map((_, i) => 5 + i * 3);
  const obj = (id, body) => { offsets[id] = len; push(id + ' 0 obj\n'); if (typeof body === 'function') body(); else push(body); push('\nendobj\n'); };
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [' + pageIds.map(id => id + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>');
  pages.forEach((jpg, i) => {
    obj(pageIds[i], `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im${i} ${imageIds[i]} 0 R >> >> /Contents ${contentIds[i]} 0 R >>`);
    const content = `q 595 0 0 842 0 0 cm /Im${i} Do Q`;
    obj(contentIds[i], () => { push('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream'); });
    obj(imageIds[i], () => { push(`<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); push(jpg); push('\nendstream'); });
  });
  const xref = len, total = 3 + pages.length * 3;
  push('xref\n0 ' + total + '\n0000000000 65535 f \n');
  for (let i = 1; i < total; i++) push(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
  push('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
  return new Blob(chunks, { type: 'application/pdf' });
}
async function makeFilterPdf(title, filterDesc, rows, ageDir) {
  const rawLines = translatePrintText(MrahiLogic.filterPrintText(title, filterDesc, rows, fmtDate(todayStr()), ageDir)).split('\n');
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = '30px sans-serif';
  const wrap = (line) => {
    if (!line || /^\d+\. /.test(line) || /\(\d+\)$/.test(line) || measure.measureText(line).width <= 1120) return [line];
    const indent = (line.match(/^\s*/) || [''])[0];
    const words = line.trim().split(/\s+/); const out = []; let cur = indent;
    words.forEach(w => {
      const next = cur.trim() ? cur + ' ' + w : indent + w;
      if (measure.measureText(next).width > 1120 && cur.trim()) { out.push(cur); cur = indent + '   ' + w; }
      else cur = next;
    });
    if (cur.trim()) out.push(cur);
    return out.length ? out : [line];
  };
  const lines = rawLines.flatMap(wrap);
  const perPage = 42, pages = [];
  for (let start = 0; start < lines.length; start += perPage) {
    const c = document.createElement('canvas'); c.width = 1240; c.height = 1754;
    const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#AFD6AA'; x.fillRect(0, 0, c.width, 110);
    x.direction = MrahiLogic.langDir(appLang()); x.textAlign = MrahiLogic.langDir(appLang()) === 'ltr' ? 'left' : 'right'; x.fillStyle = '#1b3a1b'; x.font = 'bold 44px sans-serif';
    x.fillText((appLang() === 'bn' ? 'Halali — ' : 'حلالي — ') + title, appLang() === 'bn' ? 60 : 1180, 72);
    x.font = '30px sans-serif'; x.fillStyle = '#222';
    lines.slice(start, start + perPage).forEach((line, i) => x.fillText(line, appLang() === 'bn' ? 60 : 1180, 170 + i * 36, 1120));
    x.font = '24px sans-serif'; x.fillStyle = '#666'; x.fillText((appLang() === 'bn' ? 'Page ' : 'صفحة ') + (pages.length + 1), appLang() === 'bn' ? 60 : 1180, 1700);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
    if (!blob) throw new Error('تعذّر توليد صورة PDF');
    pages.push(new Uint8Array(await blob.arrayBuffer()));
  }
  return pdfFromJpegs(pages);
}
function showFilterText(title, filterDesc, rows, ageDir) {
  const text = translatePrintText(MrahiLogic.filterPrintText(title, filterDesc, rows, fmtDate(todayStr()), ageDir));
  const filename = 'حلالي-فلتر-' + title.replace(/[\\/:*?"<>|]/g, '-') + '-' + stamp() + '.txt';
  openModal('نص الفلتر — ' + title, `<pre style="white-space:pre-wrap;overflow-wrap:normal;word-break:normal;background:#fff;border:1px solid var(--line,#ddd);border-radius:10px;padding:12px;max-height:55vh;overflow:auto;font:inherit;line-height:1.9">${esc(text)}</pre>
    <div class="btn-row" style="margin-top:8px"><button class="btn sm" id="fprintCopy">📋 نسخ</button><button class="btn sm outline" id="fprintShare">📨 مشاركة مباشرة</button><button class="btn sm outline" id="fprintSave">💾 حفظ ملف… تحديد المكان</button></div>
    <div class="muted" id="fprintSaveInfo" style="margin-top:8px"></div>`, () => {
    const info = document.getElementById('fprintSaveInfo');
    if (info) info.textContent = savePickerHint();
    document.getElementById('fprintCopy').addEventListener('click', async () => toast(await copyText(text) ? 'تم نسخ النص ✅' : 'تعذّر النسخ'));
    document.getElementById('fprintShare').addEventListener('click', async (ev) => {
      const btn = ev.currentTarget; if (btn.disabled) return; btn.disabled = true;
      // مشاركة مباشرة حقيقية: قائمة أندرويد (واتساب وغيره) أولًا، لا نسخ إلا احتياطًا معلنًا
      if (await nativeShareText('نص فلتر — حلالي', text)) { toast('فتحت قائمة المشاركة — اختر واتساب أو غيره 📨'); btn.disabled = false; return; }
      if (navigator.share) { try { await navigator.share({ title: 'نص فلتر — حلالي', text }); btn.disabled = false; return; } catch (e) { if (e && e.name === 'AbortError') { btn.disabled = false; return; } } }
      toast(await copyText(text) ? 'لا مشاركة مباشرة في هذا المتصفح — نُسخ النص، الصقه حيث تريد ✅' : 'تعذّرت المشاركة');
      btn.disabled = false;
    });
    document.getElementById('fprintSave').addEventListener('click', async (ev) => {
      const btn = ev.currentTarget; if (btn.disabled) return; btn.disabled = true;
      const r = await saveFileWithPicker(filename, new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' }));
      btn.disabled = false;
      if (r.ok) { if (info) info.innerHTML = '✅ حُفظ <b>' + esc(r.name) + '</b> في: <b>' + esc(r.place) + '</b>'; toast('حُفظ في: ' + r.place + ' ✅'); }
      else toast(r.cancelled ? 'أُلغي الحفظ — لم يُحفظ شيء' : 'لم يُحفظ الملف');
    });
  });
}
function showFilterPdf(title, filterDesc, rows, ageDir) {
  const filename = 'حلالي-فلتر-' + title.replace(/[\\/:*?"<>|]/g, '-') + '-' + stamp() + '.pdf';
  let blobCache = null;
  const getBlob = async () => { if (!blobCache) { toast('انتظر لحظات… يُجهَّز PDF'); blobCache = await makeFilterPdf(title, filterDesc, rows, ageDir); } return blobCache; };
  openModal('طباعة PDF — ' + title, `<div class="muted">العدد: ${rows.length} • ${esc(filterDesc || '')} • الترتيب داخل القسم: ${printAgeDirLabel()}</div>
    <div class="btn-row" style="margin-top:8px"><button class="btn sm outline" id="fpdfShare">📨 مشاركة PDF مباشرة</button><button class="btn sm outline" id="fpdfSave">💾 حفظ PDF… تحديد المكان</button></div>
    <div class="muted" id="fpdfSaveInfo" style="margin-top:8px"></div>`, () => {
    const info = document.getElementById('fpdfSaveInfo');
    if (info) info.textContent = savePickerHint();
    document.getElementById('fpdfShare').addEventListener('click', async (ev) => {
      const btn = ev.currentTarget; if (btn.disabled) return; btn.disabled = true;
      try { await shareBlobFile(filename, await getBlob()); }
      catch (e) { toast('تعذّر تجهيز PDF: ' + (e.message || e)); }
      btn.disabled = false;
    });
    document.getElementById('fpdfSave').addEventListener('click', async (ev) => {
      const btn = ev.currentTarget; if (btn.disabled) return; btn.disabled = true;
      let r;
      try { r = await saveFileWithPicker(filename, await getBlob()); }
      catch (e) { btn.disabled = false; toast('تعذّر تجهيز PDF: ' + (e.message || e)); return; }
      btn.disabled = false;
      if (r.ok) { if (info) info.innerHTML = '✅ حُفظ <b>' + esc(r.name) + '</b> في: <b>' + esc(r.place) + '</b>'; toast('حُفظ في: ' + r.place + ' ✅'); }
      else toast(r.cancelled ? 'أُلغي الحفظ — لم يُحفظ شيء' : 'لم يُحفظ الملف');
    });
  });
}
function bindFilterPrint(title, filterDesc, list, grouped, root) {
  (root || view()).querySelectorAll('[data-fprint]').forEach(b => b.addEventListener('click', async () => {
    toast('انتظر لحظات… يُجهَّز النص');
    // طباعة الفلتر دائماً قسما مرقّمة/غير مرقّمة وداخلهما العمر ثم الأم؛
    // اتجاه العمر من شريط الترتيب، ووصف ترتيب القائمة لا يُطبع حتى لا يناقضها
    const desc = String(filterDesc || '').replace(/\s*•\s*الترتيب:.*$/, '');
    const rows = filterPrintRows(list || []);
    if (b.dataset.fprint === 'txt') showFilterText(title, desc, rows, animalSortDir());
    else showFilterPdf(title, desc, rows, animalSortDir());
  }));
}
function currentTypePenDesc() {
  const pf = parsePenFilter(animalPenFilter);
  const pen = pf.pen === 'none' ? 'بدون حظيرة' : pf.pen ? ((penById(pf.pen) || {}).name || 'حظيرة محذوفة') : 'كل الحظائر';
  return ((pf.type || animalFilter) ? arOf(TYPES, pf.type || animalFilter) : 'كل الأنواع') + ' • ' + pen;
}

function screenAnimals() {
  if (!can('animals', 'view')) { view().innerHTML = noPerm(); return; }
  if (pendingNewbornFilter !== null || pendingCountedOnly || pendingSaleOnly || pendingPresentAll) {
    const req = pendingPresentAll ? { kind: 'present' } : pendingSaleOnly ? { kind: 'sale' } : pendingNewbornFilter !== null ? { kind: 'newborn', sex: pendingNewbornFilter } : { kind: 'counted' };
    const applied = MrahiLogic.applyPendingAnimalRequest(null, req);
    const sexAr = req.sex === 'male' ? ' الذكور' : req.sex === 'female' ? ' الإناث' : '';
    animalReq = Object.assign({ label: req.kind === 'present' ? '🏠 موجود كله' : req.kind === 'sale' ? '💰 المعدّ للبيع' : req.kind === 'newborn' ? '👶 المواليد' + sexAr : '🏠 المحتسَب في الحظيرة' }, applied);
    pendingNewbornFilter = null; pendingCountedOnly = false; pendingSaleOnly = false; pendingPresentAll = false;
  }
  const RQ = animalReq;
  const F = RQ ? RQ.state : { type: animalFilter, sourceSel: animalSourceSel, sexSel: animalSexSel, saleOnly: animalSaleOnly, noPenOnly, productionOnly, penId: animalPenFilter, unnumberedOnly, codeSearch: animalCodeSearch };
  const onlyRealNewborn = RQ ? RQ.onlyRealNewborn : false, onlyCounted = RQ ? RQ.onlyCounted : false;
  // لا شريط «عرض» أخضر: القائمة للموجود فقط والمباع/النافق في الأرشيف، والأعداد والفلاتر ظاهرة تحت.
  const pens = allPens();
  const baseOpts = { pens: loadPens(), type: F.type, sourceSel: F.sourceSel, sexSel: F.sexSel, saleOnly: !!F.saleOnly, noPenOnly: F.noPenOnly, productionOnly: F.productionOnly,
    penId: F.penId, penIds: F.penId && parsePenFilter(F.penId).pen !== 'none' ? MrahiLogic.penDescendantIds(pens, parsePenFilter(F.penId).pen) : null,
    validPenIds: pens.map(x => Number(x.id)), unnumberedOnly: F.unnumberedOnly, codeSearch: F.codeSearch,
    onlyRealNewborn, onlyCounted, showUncounted: RQ || animalShowUncountedOverride ? true : showUncountedInList(), isNewborn };
  const chipCount = (patch) => MrahiLogic.filterCount(C.animals, baseOpts, patch, inHerdCount);
  // شريحة النوع عددها الحقيقي في الحظيرة كلها، وضغطها يصفّر الفلاتر الثانوية فيطابق العدد القائمة
  // (القعود لا يختفي خلف فلتر جنس/حظيرة/مصدر لاصق). النوع الفارغ لا يظهر.
  const presentAll = C.animals.filter(a => a.status === 'present');
  const typeCount = (k) => presentAll.filter(a => !k || a.type === k).length;
  const savedFilter = animalFilter; animalFilter = F.type || '';
  const chips = typeChipsHtml(typeCount); animalFilter = savedFilter;
  const cb = (on) => (on ? '☑' : '☐') + ' ';
  // عدد كل شريحة = عدد فئتها ضمن بقية الأبعاد (واجهات)، لا نتيجة تبديلها:
  // المختارة وغير المختارة بعدد واحد مفهوم، والظاهر وحده يتغير عند الضغط.
  const boolChip = (attr, on, label, patchOn, patchOff) => {
    const n = chipCount(patchOn);
    if (!on && n === 0) return '';
    return `<div class="chips"><span class="chip ${on ? 'active' : ''}" data-${attr}="1">${cb(on)}${label} (${n})</span></div>`;
  };
  const prodChip = boolChip('prod', F.productionOnly, '👶 الإنتاج عندي بدون المشترى', { productionOnly: true }, { productionOnly: false });
  const saleChip = boolChip('sale', !!F.saleOnly, '💰 معدّ للبيع فقط', { saleOnly: true }, { saleOnly: false });
  const facet = (dim, v) => MrahiLogic.filterFacetCount(C.animals, baseOpts, dim, v, inHerdCount);
  const srcDefs = [['born', '👶 إنتاج الحظيرة'], ['purchased', '🛒 مشترى'], ['gift', '🎁 اهداء'], ['unknown', '❓ مجهول المصدر']];
  const dimLabel = (t) => `<div class="muted" style="margin:8px 2px 2px;font-size:.85rem">${t}</div>`;
  const srcChips = dimLabel('المصدر — اختيار متعدد (أو)، وعدد كل شريحة ضمن بقية الفلاتر')
    + `<div class="chips"><span class="chip ${!F.sourceSel.length ? 'active' : ''}" data-src="">${cb(!F.sourceSel.length)}الكل (${facet('source', '')})</span>${srcDefs.map(([k, label]) => {
    const on = F.sourceSel.includes(k);
    const n = facet('source', k);
    return (!on && n === 0) ? '' : `<span class="chip ${on ? 'active' : ''}" data-src="${k}">${cb(on)}${label} (${n})</span>`;
  }).join('')}</div>`;
  const sexChips = dimLabel('الجنس — اختيار متعدد (أو)، وعدد كل شريحة ضمن بقية الفلاتر')
    + `<div class="chips"><span class="chip ${!F.sexSel.length ? 'active' : ''}" data-sex="">${cb(!F.sexSel.length)}الكل (${facet('sex', '')})</span>${SEX.map(x => {
    const on = F.sexSel.includes(x.k);
    const n = facet('sex', x.k);
    return (!on && n === 0) ? '' : `<span class="chip ${on ? 'active' : ''}" data-sex="${x.k}">${cb(on)}${x.k === 'male' ? '♂ ' : '♀ '}${x.ar} (${n})</span>`;
  }).join('')}</div>`;
  const penChip = boolChip('nopen', F.noPenOnly, '🏠 بدون حظيرة فقط', { noPenOnly: true, penId: '', penIds: null }, { noPenOnly: false });
  const unnumberedChip = boolChip('unnumbered', F.unnumberedOnly, '🔢 غير مرقّمة فقط', { unnumberedOnly: true }, { unnumberedOnly: false });
  const codeSearchBox = `<div class="search" style="margin:8px 0"><input id="codeSearch" inputmode="search" placeholder="🔍 ابحث في الرقم أو الاسم" value="${esc(F.codeSearch || '')}"></div>`;
  const filtered = MrahiLogic.filterAnimals(C.animals, baseOpts, inHerdCount);
  const list = F.unnumberedOnly ? MrahiLogic.sortUnnumbered(filtered, animalSortDir(), inHerdCount) : sortAnimals(filtered);
  const canEdit = can('animals', 'edit');
  const empty = C.animals.length === 0
    ? `<div class="center-empty">🐑 لا يوجد حلال بعد.${canEdit ? '<br><button class="btn" id="add_first" style="margin-top:14px">➕ أضف أول بهيمة</button><div class="muted" style="margin-top:8px;font-size:.85rem">تختار النوع (إبل/غنم/ماعز/بقر) داخل النموذج — أضِف ما تشاء من كل نوع.</div>' : ''}</div>`
    : '<div class="center-empty">لا توجد بهائم في هذا التصنيف — جرّب «الكل» أو امسح الفلاتر الإضافية.</div>';
  const countedInList = list.filter(inHerdCount).length;
  const followingInList = list.filter(isFollowingMother).length;
  const otherOutInList = list.length - countedInList - followingInList;
  const hiddenByFilters = Math.max(0, presentAll.length - list.length);
  const countRow = `<div style="margin-bottom:6px"><span class="muted">العدد الظاهر: ${list.length} من موجود كله ${presentAll.length}${hiddenByFilters ? ' • مخفي بالفلاتر ' + hiddenByFilters : ''} • بالحظيرة ${countedInList}${followingInList ? ' • تابع لأمه ' + followingInList : ''}${otherOutInList ? ' • خارج عدد الحظيرة ' + otherOutInList : ''}</span></div>`;
  const listHtml = F.unnumberedOnly
    ? speciesBreakdown(list).sections.map(sec => `<div class="li-title" style="margin:14px 2px 6px;color:var(--green)">${esc(sec.label)} (${sec.present.length})</div>` +
        sec.pens.map(pg => `<div class="li-title" style="margin:10px 2px 6px">🏠 ${esc(pg.penName)} (${pg.items.length})</div>` +
          [['بالحظيرة', pg.counted], ['تابع لأمه', pg.following], ['غير محتسَب أخرى', pg.other]]
            .filter(([, items]) => items.length)
            .map(([label, items]) => `<div class="muted" style="margin:6px 2px">${label} (${items.length})</div>` + items.map(animalCard).join('')).join('')).join('')).join('')
    : groupedAnimalsHtml(list, animalCard);
  // الفلتر النشط يُسمّى صريحاً ولو كانت الفلاتر مغلقة: «نشط منها 1» وحدها
  // أخفت سبب نزول قائمة المالك من موجود 48 إلى ظاهر 19 بلا تفسير.
  const activeFilterNames = [];
  if (F.sourceSel.length) activeFilterNames.push('المصدر: ' + F.sourceSel.map(k => arOf(SOURCE, k)).join('، '));
  if (F.saleOnly) activeFilterNames.push('معدّ للبيع فقط');
  if (F.sexSel.length) activeFilterNames.push('الجنس: ' + F.sexSel.map(k => arOf(SEX, k)).join('، '));
  if (F.productionOnly) activeFilterNames.push('الإنتاج عندي بدون المشترى');
  if (F.noPenOnly) activeFilterNames.push('بدون حظيرة فقط');
  if (F.unnumberedOnly) activeFilterNames.push('غير مرقّمة فقط');
  if (F.penId) activeFilterNames.push('حظيرة محددة');
  if (String(F.codeSearch || '').trim()) activeFilterNames.push('بحث: ' + F.codeSearch);
  if (!baseOpts.showUncounted) activeFilterNames.push('غير المحتسَبة مخفية بالإعدادات');
  const activeSecondary = activeFilterNames.length;
  const filtersToggle = `<div class="acc-head card click" id="filtToggle" style="display:flex;align-items:center;justify-content:space-between">
      <span class="li-title" style="margin:0">⚙️ فلاتر إضافية${activeSecondary ? ' — نشط: ' + esc(activeFilterNames.join(' • ')) : ' (المصدر/الإنتاج/الجنس/الحظيرة)'} — ${animalFiltersOpen ? 'مفتوحة' : 'مغلقة'}</span>
      <span class="acc-arrow ${animalFiltersOpen ? 'open' : ''}">▸</span></div>`;
  const clearFiltersBtn = activeSecondary ? '<div class="btn-row" style="margin:8px 0"><button class="btn sm outline" id="clearFilters">✕ مسح الفلاتر النشطة وإظهار موجود كله</button></div>' : '';
  const filtersBody = animalFiltersOpen
    ? srcChips + saleChip + prodChip + sexChips + penChip + unnumberedChip + clearFiltersBtn
    : clearFiltersBtn;
  const savedTypeForPen = animalFilter, savedPenForHtml = animalPenFilter;
  animalFilter = F.type || ''; animalPenFilter = F.penId || '';
  const penHtml = penFilterHtml(a => MrahiLogic.animalMatchesFilters(a, Object.assign({}, baseOpts, { penId: '', penIds: null, noPenOnly: false }), inHerdCount)); animalFilter = savedTypeForPen; animalPenFilter = savedPenForHtml;
  view().innerHTML = chips + codeSearchBox + penHtml + filtersToggle + filtersBody + countRow + countedAlertsHtmlForList(list) + sortBarHtml(list, F.unnumberedOnly) + filterPrintHtml(list) + (list.length ? listHtml : empty);
  bindSortBar(screenAnimals);
  const descParts = [RQ ? RQ.label : (F.type ? arOf(TYPES, F.type) : 'كل الأنواع')];
  if (!RQ) {
    descParts.push(parsePenFilter(F.penId).pen === 'none' ? 'بدون حظيرة' : F.penId ? 'حظيرة ' + ((penById(parsePenFilter(F.penId).pen) || {}).name || 'محذوفة') : 'كل الحظائر');
    if (F.sourceSel.length) descParts.push('المصدر: ' + F.sourceSel.map(k => arOf(SOURCE, k)).join('، '));
    if (F.saleOnly) descParts.push('معدّ للبيع فقط');
    if (F.sexSel.length) descParts.push('الجنس: ' + F.sexSel.map(k => arOf(SEX, k)).join('، '));
    if (F.productionOnly) descParts.push('الإنتاج عندي بدون المشترى');
    if (F.noPenOnly) descParts.push('بدون حظيرة فقط');
    if (F.unnumberedOnly) descParts.push('غير مرقّمة فقط');
    if (String(F.codeSearch || '').trim()) descParts.push('بحث الرقم: ' + F.codeSearch);
    if (!baseOpts.showUncounted) descParts.push('غير المحتسَبة مخفية بالإعدادات');
  }
  bindFilterPrint('الحلال', descParts.join(' • ') + ' • ' + (F.unnumberedOnly ? unnumberedSortLabel() : sortBasisLabel()), list, !F.unnumberedOnly);
  // تفاعل ثانوي أثناء عرض بطاقة رئيسية: تُثبَّت حالة العرض أولاً حتى يطابق عدد الشريحة نتيجة الضغط
  const materializeReq = () => {
    if (!animalReq) return;
    const st = animalReq.state;
    animalFilter = st.type || ''; animalSourceSel = MrahiLogic.normalizeFilterSelection(st.sourceSel, ALL_SOURCES); animalSexSel = MrahiLogic.normalizeFilterSelection(st.sexSel, ALL_SEXES); animalSaleOnly = !!st.saleOnly;
    noPenOnly = !!st.noPenOnly; productionOnly = !!st.productionOnly; unnumberedOnly = !!st.unnumberedOnly;
    animalCodeSearch = st.codeSearch || ''; animalPenFilter = st.penId || '';
    animalShowUncountedOverride = true; animalReq = null;
  };
  view().querySelectorAll('[data-f]').forEach(c => c.addEventListener('click', () => {
    resetAnimalSecondaryFilters(); animalFilter = c.dataset.f; screenAnimals();
  }));
  view().querySelectorAll('[data-prod]').forEach(c => c.addEventListener('click', () => { materializeReq(); productionOnly = !productionOnly; saveAnimalFilters(); screenAnimals(); }));
  view().querySelectorAll('[data-src]').forEach(c => c.addEventListener('click', () => { materializeReq(); const v = c.dataset.src; if (v === '') animalSourceSel = []; else { toggleSel(animalSourceSel, v); animalSourceSel = MrahiLogic.normalizeFilterSelection(animalSourceSel, ALL_SOURCES); } saveAnimalFilters(); screenAnimals(); }));
  view().querySelectorAll('[data-sale]').forEach(c => c.addEventListener('click', () => { materializeReq(); animalSaleOnly = !animalSaleOnly; saveAnimalFilters(); screenAnimals(); }));
  view().querySelectorAll('[data-sex]').forEach(c => c.addEventListener('click', () => { materializeReq(); const v = c.dataset.sex; if (v === '') animalSexSel = []; else { toggleSel(animalSexSel, v); animalSexSel = MrahiLogic.normalizeFilterSelection(animalSexSel, ALL_SEXES); } saveAnimalFilters(); screenAnimals(); }));
  view().querySelectorAll('[data-nopen]').forEach(c => c.addEventListener('click', () => { materializeReq(); noPenOnly = !noPenOnly; if (noPenOnly) { animalPenFilter = ''; try { localStorage.setItem('mrahi_f_pen', ''); } catch (e) {} } saveAnimalFilters(); screenAnimals(); }));
  view().querySelectorAll('[data-unnumbered]').forEach(c => c.addEventListener('click', () => { materializeReq(); unnumberedOnly = !unnumberedOnly; saveAnimalFilters(); screenAnimals(); }));
  { const cf = document.getElementById('clearFilters'); if (cf) cf.addEventListener('click', () => { const t = F.type || ''; resetAnimalSecondaryFilters(); animalFilter = t; screenAnimals(); }); }
  { const penSel = document.getElementById('penFilterSel'); if (penSel) penSel.addEventListener('change', () => { materializeReq(); animalPenFilter = penSel.value; if (animalPenFilter) noPenOnly = false; try { localStorage.setItem('mrahi_f_pen', animalPenFilter); } catch (e) {} saveAnimalFilters(); screenAnimals(); }); }
  { const cs = document.getElementById('codeSearch'); if (cs) cs.addEventListener('input', () => { materializeReq(); animalCodeSearch = cs.value; const pos = cs.selectionStart; screenAnimals(); const n = document.getElementById('codeSearch'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } }); }
  { const ft = document.getElementById('filtToggle'); if (ft) ft.addEventListener('click', () => { animalFiltersOpen = !animalFiltersOpen; screenAnimals(); }); }
  bindCards(view());
  { const af = document.getElementById('add_first'); if (af) af.addEventListener('click', () => setHash('#/animal-edit/0')); }
  { const gs = document.getElementById('goSmart'); if (gs) gs.addEventListener('click', () => { inspectTab = 'smart'; setHash('#/inspect'); }); }
  if (canEdit) addFab('+ إضافة بهيمة', () => setHash('#/animal-edit/0'));
}

/* ===== المباع/النافق — الأرشيف: الحلال الذي خرج من الحظيرة (بيع/نفوق/اهداء/فقد/ذبح) ===== */
// خمس حالات الخروج تنتقل هنا مباشرة (تلقائياً بمجرّد تسجيل الخروج) ولا تظهر إطلاقاً في قوائم الحظيرة
// ولا الحلال ولا الإناث ولا الفحول ولا المواليد ولا بحث الرئيسية ولا فلاترها — مكانها الوحيد هذه
// الشاشة من النقاط الثلاث ⋮، مفصلة بالحالة والنوع والحظيرة السابقة. تصحيح الرجوع من خطأ من
// بطاقة الأرشيف هنا فقط (لا من بطاقة البهيمة ولا من تعديلها) حتى لا تضيع بيانات إن كان البيع خطأ.
const ARCHIVE_STATUSES = MrahiLogic.EXIT_STATUSES;
let archiveStatusFilter = '';   // '' = الكل، أو إحدى ARCHIVE_STATUSES
let pendingArchiveStatus = null;   // طلب لمرة واحدة من بطاقات الرئيسية (مباعة/نافقة)
function screenArchive() {
  if (!can('animals', 'view')) { view().innerHTML = noPerm(); return; }
  if (pendingArchiveStatus !== null) { archiveStatusFilter = pendingArchiveStatus; pendingArchiveStatus = null; animalFilter = ''; }
  const canEdit = can('animals', 'edit');
  const all = C.animals.filter(a => ARCHIVE_STATUSES.includes(a.status) && (!animalFilter || a.type === animalFilter));
  const list = sortAnimals(archiveStatusFilter ? all.filter(a => a.status === archiveStatusFilter) : all);
  const statChip = (k, label) => { const n = all.filter(a => !k || a.status === k).length; return (!n && archiveStatusFilter !== k) ? '' : `<span class="chip ${archiveStatusFilter === k ? 'active' : ''}" data-af="${k}">${label} (${n})</span>`; };
  const card = (a) => animalCard(a, canEdit ? `<div class="btn-row" style="margin-top:6px">
        <button class="btn sm outline" data-arback="${a.id}">↩ إعادة للحظيرة</button>
        <button class="btn sm danger" data-ardel="${a.id}">🗑️ حذف نهائي</button>
      </div>` : '');
  view().innerHTML = typeChipsHtml(k => C.animals.filter(a => ARCHIVE_STATUSES.includes(a.status) && (!k || a.type === k)).length) + `<div class="muted" style="margin:8px 0">المباع/النافق وبقية الخارج من الحظيرة — لا يظهر في قوائم الحظيرة ولا 🐑 الحلال ولا الإناث ولا 🐏 الفحول ولا 👶 المواليد ولا بحث الرئيسية ولا فلاترها. سجله تاريخي متوقف، وتصحيح الرجوع إن كان الخروج بالخطأ من بطاقته هنا في الأرشيف فقط، أو احذفه نهائياً (يُنقل إلى 🗑️ سلة المحذوفات، يمكن استعادته خلال ٣٠ يوماً).</div>
    <div class="chips">${statChip('', 'الكل')}${statChip('sold', '💰 مباعة')}${statChip('dead', '📉 نافقة')}${statChip('given', '🎁 اهداء')}${statChip('missing', '🔎 مفقودة')}${statChip('slaughtered', '🔪 مذبوحة')}</div>
    <div class="muted" style="margin:8px 0">العدد: ${list.length}</div>${sortBarHtml(list)}${filterPrintHtml(list)}
    ${list.length ? MrahiLogic.archiveBreakdown(list, TYPES, loadPens()).sections.map(sec => `<div class="li-title" style="margin:14px 2px 6px;color:var(--green)">${esc(sec.label)} (${sec.total})</div>` +
      sec.statuses.map(st => `<div class="li-title" style="margin:10px 2px 6px">${STATUS_ICON[st.status] || ''} ${esc(arOf(STATUS, st.status))} (${st.total})</div>` +
        st.pens.map(pg => `<div class="muted" style="margin:8px 2px 4px">الحظيرة السابقة: ${esc(pg.penName)} (${pg.items.length})</div>` + pg.items.map(card).join('')).join('')).join('')).join('')
      : '<div class="center-empty">الأرشيف فارغ.</div>'}`;
  bindSortBar(screenArchive);
  bindTypeChips(screenArchive, () => { archiveStatusFilter = ''; });
  bindFilterPrint('الأرشيف', (animalFilter ? arOf(TYPES, animalFilter) : 'كل الأنواع') + ' • ' + (archiveStatusFilter ? arOf(STATUS, archiveStatusFilter) : 'كل الحالات') + ' • ' + sortBasisLabel(), list);
  view().querySelectorAll('[data-af]').forEach(c => c.addEventListener('click', () => { archiveStatusFilter = c.dataset.af; screenArchive(); }));
  view().querySelectorAll('[data-aid]').forEach(el => el.addEventListener('click', () => openAnimalCard(el.dataset.aid)));
  view().querySelectorAll('[data-arback]').forEach(b => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    const a = animalById(parseInt(b.dataset.arback, 10)); if (a) await quickRevert(a, screenArchive);
  }));
  view().querySelectorAll('[data-ardel]').forEach(b => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    const id = parseInt(b.dataset.ardel, 10);
    if (!await confirm2('حذف نهائي لهذه البهيمة؟ تُنقل إلى 🗑️ سلة المحذوفات (يمكن استعادتها خلال ٣٠ يوماً).', { danger: true })) return;
    const ok = await guard(async () => { await dbDelete('animals', id); });
    if (ok) { toast('تم الحذف'); await loadAll(); screenArchive(); }
  }));
}

/* ===== قوائم شكل/لون الوسم (قابلة للتعديل من الإعدادات) ===== */
// ألوان وأشكال ترقيم حقيقية معروفة لأوسمة الأذن وأطواق الرقبة، وقابلة للإضافة من الإعدادات
const TAG_COLORS_DEF = ['أصفر', 'أحمر', 'أزرق', 'أخضر', 'أبيض', 'أسود', 'برتقالي', 'بنفسجي', 'وردي', 'بني', 'رمادي', 'سماوي', 'فيروزي', 'ذهبي', 'فضي', 'كحلي', 'عنابي', 'زيتوني', 'ليموني', 'خوخي', 'مرجاني', 'خزامي', 'بيج', 'كريمي', 'أخضر فاتح', 'أخضر غامق', 'أزرق فاتح', 'أزرق غامق', 'أحمر غامق', 'أصفر فاتح', 'وردي فاتح', 'رمادي غامق'];
// أشكال تباع فعلاً في السوق فقط بقرار المالك — لا أشكال اجتهادية/زخرفية
const TAG_SHAPES_DEF = ['وسم أذن عريض', 'وسم طويل ضيق', 'وسم أذن صغير', 'راية عريضة', 'زر/قرص', 'زر إلكتروني', 'شريط حلقي', 'مشبك معدني', 'سوار رجل', 'بطاقة طوق', 'شريط/طوق', 'طوق عريض', 'سلسلة', 'مدالية'];
const TAG_PLACES = [{ k: 'ear', ar: 'على الأذن' }, { k: 'neck', ar: 'طوق بالرقبة' }, { k: 'leg', ar: 'سوار بالرجل' }, { k: 'body', ar: 'على الجسم' }, { k: 'horn', ar: 'على القرن' }, { k: 'tail', ar: 'على الذيل' }];
const tagPlaceLabel = (v) => ({ ear: 'على الأذن', neck: 'طوق بالرقبة', leg: 'سوار بالرجل', body: 'على الجسم', horn: 'على القرن', tail: 'على الذيل' }[v] || String(v || ''));
 // أشكال الوسم (صورة العلامة نفسها، بلا لون): كي وقص وشق وثقب ووشم ودهان — من طرق تعريف المواشي المعروفة
const WASM_SHAPES_DEF = ['كي بارد', 'كي ناري', 'قص أذن', 'شق أذن', 'ثقب أذن', 'وشم أذن', 'دهان', 'قالب دهان'];
const isWasmShape = (s) => WASM_SHAPES_DEF.includes(String(s || '').trim());
const COLOR_HEX = { 'أحمر': '#e53935', 'أزرق': '#1e88e5', 'أصفر': '#fdd835', 'أخضر': '#43a047', 'أبيض': '#ffffff', 'أسود': '#222222', 'برتقالي': '#fb8c00', 'بنفسجي': '#8e24aa', 'وردي': '#ec407a', 'بني': '#6d4c41', 'رمادي': '#9e9e9e', 'سماوي': '#4fc3f7', 'فيروزي': '#00acc1', 'ذهبي': '#c9a227', 'فضي': '#c0c6cc', 'كحلي': '#1a237e', 'عنابي': '#7b1e3b', 'زيتوني': '#808000', 'ليموني': '#cddc39', 'خوخي': '#ffccbc', 'مرجاني': '#ff7043', 'خزامي': '#b39ddb', 'بيج': '#d7ccc8', 'كريمي': '#fff8e1', 'أخضر فاتح': '#a5d6a7', 'أخضر غامق': '#1b5e20', 'أزرق فاتح': '#90caf9', 'أزرق غامق': '#0d47a1', 'أحمر غامق': '#b71c1c', 'أصفر فاتح': '#fff59d', 'وردي فاتح': '#f8bbd0', 'رمادي غامق': '#616161' };
function loadList(key) { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { return []; } }
function saveList(key, a) { guardWrite('admin'); try { localStorage.setItem(key, JSON.stringify(a)); } catch (e) {} }
const tagColors = () => TAG_COLORS_DEF.concat(loadList('mrahi_tag_colors'));
const tagShapes = () => TAG_SHAPES_DEF.concat(WASM_SHAPES_DEF, loadList('mrahi_tag_shapes'));
// وسم المالك الفعلي في صورته: أذن عريض أصفر على الأذن — افتراضي كل ترقيم جديد ما لم يختر غيره
const OWNER_TAG = { tag_color: 'أصفر', tag_shape: 'وسم أذن عريض', tag_place: 'ear' };
// افتراضي الإضافة: نفس لون وشكل ومكان آخر إضافة، وإلا وسم المالك الأصفر
function lastTagDefaults() {
  try { const v = JSON.parse(localStorage.getItem('mrahi_last_tag') || 'null'); if (v && (v.tag_color || v.tag_shape || v.tag_place)) return { tag_color: v.tag_color || '', tag_shape: v.tag_shape || '', tag_place: v.tag_place || '' }; } catch (e) {}
  if (typeof lastAnimal !== 'undefined' && lastAnimal && (lastAnimal.tag_color || lastAnimal.tag_shape || lastAnimal.tag_place)) return { tag_color: lastAnimal.tag_color || '', tag_shape: lastAnimal.tag_shape || '', tag_place: lastAnimal.tag_place || '' };
  return Object.assign({}, OWNER_TAG);
}
const TAG_DARK_TEXT = ['أصفر', 'أبيض', 'سماوي', 'وردي', 'رمادي', 'ذهبي', 'فضي', 'ليموني', 'خوخي', 'خزامي', 'بيج', 'كريمي', 'أخضر فاتح', 'أزرق فاتح', 'أصفر فاتح', 'وردي فاتح', 'فيروزي'];
function tagShapeClass(shape) {
  const sh = String(shape || '').trim();
  if (['دائري', 'زر/قرص'].includes(sh)) return 'shape-round';
  if (sh === 'مربع') return 'shape-square';
  if (sh === 'مستطيل') return 'shape-rect';
  if (sh === 'بيضاوي') return 'shape-oval';
  if (sh === 'مثلث') return 'shape-triangle';
  if (sh === 'معيّن') return 'shape-diamond';
  if (sh === 'خماسي') return 'shape-pentagon';
  if (sh === 'سداسي') return 'shape-hexagon';
  if (sh === 'ثماني') return 'shape-octagon';
  if (sh === 'شبه منحرف') return 'shape-trapezoid';
  if (sh === 'درع') return 'shape-shield';
  if (sh === 'قطرة') return 'shape-drop';
  if (sh === 'ورقة شجر') return 'shape-leaf';
  if (sh === 'هلال') return 'shape-crescent';
  if (sh === 'سهم') return 'shape-arrow';
  if (sh === 'نجمة') return 'shape-star';
  if (sh === 'قلب') return 'shape-heart';
  if (sh === 'مدالية') return 'shape-medal';
  if (sh === 'وسم أذن صغير') return 'shape-paddle-sm';
  if (sh === 'شريط/طوق') return 'shape-strip';
  if (sh === 'طوق عريض') return 'shape-collar';
  if (sh === 'سلسلة') return 'shape-chain';
  if (sh === 'راية/علم') return 'shape-flag';
  if (sh === 'طويل') return 'shape-long';
  if (sh === 'وسم طويل ضيق') return 'shape-long-narrow';
  if (sh === 'راية عريضة') return 'shape-flag-wide';
  if (sh === 'زر إلكتروني') return 'shape-eid';
  if (sh === 'شريط حلقي') return 'shape-loop';
  if (sh === 'مشبك معدني') return 'shape-metal-clip';
  if (sh === 'سوار رجل') return 'shape-legband';
  if (sh === 'بطاقة طوق') return 'shape-collar-card';
  if (isWasmShape(sh)) return 'shape-wasm';
  return 'shape-paddle';   // وسم أذن عريض/راية/علم/طويل/أذن/علامة/مخصّص: شكل صورة المالك
}
// رسم الرقم كوسم حقيقي: لونه وشكله المختاران، وإن لم يُسجلا فوسم المالك الأصفر العريض على الأذن
// وسم الأذن العريض مرسوم SVG مثل صورة المالك تماماً: عنق علوي ضيّق بزرّ وثقب، كتفان مائلان،
// جسم عريض بزوايا مستديرة ورقم كبير في وسطه — لا مستطيل بثقب صغير.
function paddleTagSvg(code, bg, fg, colorName) {
  const len = String(code).length;
  const fs = len <= 2 ? 27 : len === 3 ? 23 : len === 4 ? 19 : len === 5 ? 16 : 13;
  const stroke = colorName === 'أبيض' ? '#9e9e9e' : 'rgba(0,0,0,.22)';
  return `<svg class="paddle-svg" viewBox="0 0 64 74" aria-hidden="true"><path d="M24 11 Q24 3.5 32 3.5 Q40 3.5 40 11 L41 19 Q41.5 24 47 27 L54.5 30.5 Q60 33 60 40 L60 62 Q60 69.5 52.5 69.5 L11.5 69.5 Q4 69.5 4 62 L4 40 Q4 33 9.5 30.5 L17 27 Q22.5 24 23 19 Z" fill="${bg}" stroke="${stroke}" stroke-width="1.4"/><circle cx="32" cy="12" r="7" fill="${bg}" stroke="${stroke}" stroke-width="1.6"/><circle cx="32" cy="12" r="3.4" fill="rgba(0,0,0,.28)"/><circle cx="32" cy="12" r="1.7" fill="rgba(255,255,255,.75)"/><text x="32" y="59" text-anchor="middle" font-size="${fs}" font-weight="800" fill="${fg}">${esc(code)}</text></svg>`;
}

// أشكال ترقيم حقيقية أخرى مرسومة SVG مثلها: طويل ضيق (صورة المالك الثانية: ثقب علوي ورقم عمودي)،
// راية عريضة، زر إلكتروني دائري، شريط حلقي قطعة واحدة، مشبك معدني، سوار رجل، بطاقة طوق.
function shapeTagSvg(cls, code, bg, fg, colorName) {
  const stroke = colorName === 'أبيض' ? '#9e9e9e' : 'rgba(0,0,0,.25)';
  const t = (x, y, s, extra) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${s}" font-weight="800" fill="${fg}" ${extra || ''}>${esc(code)}</text>`;
  const hole = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(255,255,255,.85)" stroke="${stroke}" stroke-width="1.6"/><circle cx="${cx}" cy="${cy}" r="${r * 0.45}" fill="rgba(0,0,0,.3)"/>`;
  if (cls === 'shape-long-narrow') return `<svg class="shape-svg" viewBox="0 0 36 76" aria-hidden="true"><path d="M6 14 Q6 3 18 3 Q30 3 30 14 L30 68 Q30 73 25 73 L11 73 Q6 73 6 68 Z" fill="${bg}" stroke="${stroke}" stroke-width="1.4"/>${hole(18, 13, 6)}${t(18, 52, String(code).length <= 3 ? 17 : 13, 'transform="rotate(-90 18 48)"')}</svg>`;
  if (cls === 'shape-flag-wide') return `<svg class="shape-svg" viewBox="0 0 76 48" aria-hidden="true"><path d="M14 6 L66 6 Q72 6 72 12 L72 36 Q72 42 66 42 L14 42 Q8 42 8 36 L8 12 Q8 6 14 6 Z" fill="${bg}" stroke="${stroke}" stroke-width="1.4"/>${hole(17, 15, 5)}${t(43, 33, String(code).length <= 3 ? 20 : 15)}</svg>`;
  if (cls === 'shape-eid') return `<svg class="shape-svg" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="25" fill="${bg}" stroke="${stroke}" stroke-width="1.6"/><circle cx="28" cy="28" r="18" fill="none" stroke="${stroke}" stroke-width="2" stroke-dasharray="3 3"/><circle cx="28" cy="28" r="4" fill="rgba(0,0,0,.3)"/>${t(28, 47, 12)}</svg>`;
  if (cls === 'shape-loop') return `<svg class="shape-svg" viewBox="0 0 70 52" aria-hidden="true"><path d="M10 38 Q8 10 30 8 L58 8 Q64 8 64 15 L64 30 Q64 37 57 37 L34 37 Q22 37 20 45 Q19 50 13 48 Q8 46 10 38 Z" fill="${bg}" stroke="${stroke}" stroke-width="1.4"/>${hole(17, 22, 5)}${t(42, 29, String(code).length <= 3 ? 17 : 13)}</svg>`;
  if (cls === 'shape-metal-clip') return `<svg class="shape-svg" viewBox="0 0 72 40" aria-hidden="true"><path d="M6 8 L60 8 L68 14 L60 20 L68 26 L60 32 L6 32 Q3 32 3 28 L3 12 Q3 8 6 8 Z" fill="#c0c6cc" stroke="#78909c" stroke-width="1.6"/><path d="M10 12 L10 28" stroke="#78909c" stroke-width="2"/>${t(36, 27, String(code).length <= 3 ? 17 : 13)}</svg>`;
  if (cls === 'shape-legband') return `<svg class="shape-svg" viewBox="0 0 78 38" aria-hidden="true"><rect x="3" y="10" width="72" height="18" rx="8" fill="${bg}" stroke="${stroke}" stroke-width="1.4"/><rect x="8" y="13" width="12" height="12" rx="3" fill="none" stroke="${stroke}" stroke-width="2"/>${t(47, 25, String(code).length <= 3 ? 15 : 12)}</svg>`;
  if (cls === 'shape-collar-card') return `<svg class="shape-svg" viewBox="0 0 64 62" aria-hidden="true"><path d="M6 8 Q32 -4 58 8" fill="none" stroke="#6d4c41" stroke-width="5" stroke-linecap="round"/><path d="M18 14 L46 14 Q52 14 52 20 L52 48 Q52 55 45 55 L19 55 Q12 55 12 48 L12 20 Q12 14 18 14 Z" fill="${bg}" stroke="${stroke}" stroke-width="1.4"/>${hole(32, 21, 4)}${t(32, 46, String(code).length <= 3 ? 19 : 14)}</svg>`;
  return '';
}
// الوسم: شكل صورة العلامة ومكانها، بلا لون — كي بارد/ناري وقص وشق وثقب ووشم ودهان
function wasmSvg(shape, code) {
  const c = esc(code);
  const ear = (inner) => `<svg class="shape-svg wasm-svg" viewBox="0 0 64 52" aria-hidden="true"><path d="M8 44 Q4 14 30 6 Q56 0 58 20 Q59 38 40 46 Q20 52 8 44 Z" fill="#d7a98a" stroke="#a9744f" stroke-width="1.6"/>${inner}</svg>`;
  if (shape === 'كي بارد') return `<svg class="shape-svg wasm-svg" viewBox="0 0 64 52" aria-hidden="true"><rect x="4" y="6" width="56" height="40" rx="9" fill="#5d4037"/><text x="32" y="37" text-anchor="middle" font-size="21" font-weight="800" fill="#fff">${c}</text></svg>`;
  if (shape === 'كي ناري') return `<svg class="shape-svg wasm-svg" viewBox="0 0 64 52" aria-hidden="true"><rect x="4" y="6" width="56" height="40" rx="9" fill="#8d6e63"/><text x="32" y="37" text-anchor="middle" font-size="21" font-weight="800" fill="#3e2723">${c}</text></svg>`;
  if (shape === 'قص أذن') return ear(`<path d="M44 4 L52 16 L38 14 Z" fill="#fff"/><text x="28" y="38" text-anchor="middle" font-size="15" font-weight="800" fill="#5d4037">${c}</text>`);
  if (shape === 'شق أذن') return ear(`<path d="M50 8 L38 24" stroke="#fff" stroke-width="5" stroke-linecap="round"/><text x="26" y="40" text-anchor="middle" font-size="15" font-weight="800" fill="#5d4037">${c}</text>`);
  if (shape === 'ثقب أذن') return ear(`<circle cx="42" cy="20" r="6" fill="#fff" stroke="#a9744f" stroke-width="1.4"/><text x="24" y="40" text-anchor="middle" font-size="15" font-weight="800" fill="#5d4037">${c}</text>`);
  if (shape === 'وشم أذن') return ear(`<text x="32" y="34" text-anchor="middle" font-size="16" font-weight="800" fill="#263238" letter-spacing="2">${c}</text>`);
  if (shape === 'دهان') return `<svg class="shape-svg wasm-svg" viewBox="0 0 64 52" aria-hidden="true"><path d="M14 10 Q30 2 46 10 Q58 18 52 34 Q44 50 26 46 Q8 42 10 26 Q11 15 14 10 Z" fill="#1e88e5" opacity=".85"/><text x="32" y="36" text-anchor="middle" font-size="18" font-weight="800" fill="#fff">${c}</text></svg>`;
  return `<svg class="shape-svg wasm-svg" viewBox="0 0 64 52" aria-hidden="true"><rect x="6" y="8" width="52" height="36" rx="5" fill="#eceff1" stroke="#90a4ae" stroke-width="1.6"/><text x="32" y="35" text-anchor="middle" font-size="18" font-weight="800" fill="#37474f">${c}</text></svg>`;
}
function tagHtml(a) {
  if (!a || !String(a.code || '').trim()) return '';
  // الفصل: اسم وحده نصّ، شريحة برقمها، وسم بشكل صورته ومكانه بلا لون، ورقم بلونه وشكله ومكانه
  if (a.idkind === 'name') return `<span class="id-name" title="اسم/مسمى">${esc(a.code)}</span>`;
  if (a.idkind === 'chip') return `<span class="id-chip" title="شريحة إلكترونية">📡 ${esc(a.code)}</span>`;
  const shape0 = String(a.tag_shape || '').trim();
  if (a.idkind === 'tag' || isWasmShape(shape0)) {
    const wshape = shape0 || 'كي بارد';
    const wplace = String(a.tag_place || '').trim();
    const wtitle = 'وسم ' + wshape + (wplace ? ' • ' + tagPlaceLabel(wplace) : '');
    return `<span class="ear-tag shape-wasm ear-tag-svg" title="${esc(wtitle)}" aria-label="${esc(wtitle + ' ' + a.code)}">${wasmSvg(wshape, a.code)}</span>`;
  }
  const color = String(a.tag_color || '').trim() || OWNER_TAG.tag_color;
  const shape = shape0 || OWNER_TAG.tag_shape;
  const place = String(a.tag_place || '').trim() || OWNER_TAG.tag_place;
  const bg = COLOR_HEX[color] || '#f5f5f5';
  const fg = TAG_DARK_TEXT.includes(color) || !COLOR_HEX[color] ? '#263238' : '#fff';
  const title = 'وسم ' + color + ' • ' + shape + ' • ' + tagPlaceLabel(place);
  const cls = tagShapeClass(shape);
  const white = color === 'أبيض' ? ' tag-white' : '';
  if (cls === 'shape-paddle' || cls === 'shape-paddle-sm') {
    return `<span class="ear-tag ${cls} ear-tag-svg${white}${place === 'neck' ? ' place-neck' : ''}" style="--tag-bg:${bg};--tag-fg:${fg}" title="${esc(title)}" aria-label="${esc(title + ' رقم ' + a.code)}">${paddleTagSvg(a.code, bg, fg, color)}</span>`;
  }
  const svg = shapeTagSvg(cls, a.code, bg, fg, color);
  if (svg) return `<span class="ear-tag ${cls} ear-tag-svg${white}${place === 'neck' ? ' place-neck' : ''}" style="--tag-bg:${bg};--tag-fg:${fg}" title="${esc(title)}" aria-label="${esc(title + ' رقم ' + a.code)}">${svg}</span>`;
  return `<span class="ear-tag ${cls}${white}${place === 'neck' ? ' place-neck' : ''}" style="--tag-bg:${bg};--tag-fg:${fg}" title="${esc(title)}" aria-label="${esc(title + ' رقم ' + a.code)}"><span class="ear-tag-hole" aria-hidden="true"></span><span class="ear-tag-num">${esc(a.code)}</span></span>`;
}
// منتقي لون/شكل الوسم قائمة منسدلة تنكمش وتتمدد (قرار مالك): منكمشة افتراضياً تعرض المختار
// (افتراضيه آخر حفظ تم في الإضافة)، والضغط يمددها والاختيار يطويها — لا شبكة مفتوحة دائماً.
function tagColorNameHtml(v) {
  if (!v) return '<span class="tag-color-name tag-color-none">— بدون —</span>';
  const hex = COLOR_HEX[v] || '#455a64';
  const light = TAG_DARK_TEXT.includes(v) || !COLOR_HEX[v];
  return `<span class="tag-color-name${light ? ' light' : ''}${v === 'أبيض' ? ' white' : ''}" style="color:${hex}">${esc(v)}</span>`;
}
function tagShapeSummaryHtml(v, color) {
  if (!v) return '<span class="tag-shape-name tag-shape-none">بدون</span>';
  return `<span class="tag-pick-current-tag">${tagHtml({ code: '12', idkind: isWasmShape(v) ? 'tag' : 'number', tag_shape: v, tag_color: color || OWNER_TAG.tag_color, tag_place: 'ear' })}</span><span class="tag-shape-name">${esc(v)}</span>`;
}
function tagPickWrap(label, id, kind, sel, currentHtml, bodyHtml, previewColor) {
  return `<div class="field tag-pick-field"><label>${label}</label><input type="hidden" id="${id}" value="${esc(sel)}">`
    + `<div class="tag-pick-wrap" data-pick-kind="${kind}" data-pick-for="${id}"${previewColor != null ? ` data-preview-color="${esc(previewColor)}"` : ''}>`
    + `<button type="button" class="tag-pick-toggle" aria-expanded="false" aria-haspopup="listbox"><span class="tag-pick-current">${currentHtml}</span><span class="tag-pick-arrow" aria-hidden="true">▾</span></button>`
    + `<div class="tag-pick tag-${kind}-pick" data-pick-for="${id}" role="listbox" hidden>${bodyHtml}</div></div></div>`;
}
// منتقي لون الوسم: اسم اللون مكتوب بلونه (الأصفر أصفر والأحمر أحمر) والأبيض بحدود واضحة
function tagColorField(label, id, selected) {
  const sel = String(selected || '');
  const list = tagColors(); if (sel && !list.includes(sel)) list.push(sel);
  const chip = (v) => `<button type="button" class="tag-color-chip${sel === v ? ' sel' : ''}" data-v="${esc(v)}" role="option" aria-selected="${sel === v}"${v ? ` aria-label="لون ${esc(v)}"` : ''}>${tagColorNameHtml(v)}</button>`;
  return tagPickWrap(label, id, 'color', sel, tagColorNameHtml(sel), chip('') + list.map(chip).join(''));
}
// منتقي شكل الوسم: كل شكل مرسوم برقم نموذجي بلون الوسم المختار واسمه تحته — لا قائمة نصية
function tagShapeField(label, id, selected, previewColor) {
  const sel = String(selected || '');
  const list = tagShapes(); if (sel && !list.includes(sel)) list.push(sel);
  const pc = String(previewColor || '').trim() || OWNER_TAG.tag_color;
  const chip = (v) => {
    if (!v) return `<button type="button" class="tag-shape-chip${sel === '' ? ' sel' : ''}" data-v="" role="option" aria-selected="${sel === ''}"><span class="tag-shape-preview tag-shape-none">—</span><span class="tag-shape-name">بدون</span></button>`;
    return `<button type="button" class="tag-shape-chip${sel === v ? ' sel' : ''}" data-v="${esc(v)}" data-shape="${esc(v)}" role="option" aria-selected="${sel === v}" aria-label="شكل ${esc(v)}"><span class="tag-shape-preview">${tagHtml({ code: '12', idkind: isWasmShape(v) ? 'tag' : 'number', tag_shape: v, tag_color: pc, tag_place: 'ear' })}</span><span class="tag-shape-name">${esc(v)}</span></button>`;
  };
  return tagPickWrap(label, id, 'shape', sel, tagShapeSummaryHtml(sel, pc), chip('') + list.map(chip).join(''), pc);
}
// تمديد/انكماش القائمة، واختيار لون/شكل: يحدّث الحقل المخفي (نفس معرّفه القديم فتقرأه val كما كان)
// ويعلّم المختار ويطوي القائمة، واختيار لون يعيد رسم معاينات الأشكال المجاورة ورأسها بنفس اللون
document.addEventListener('click', (e) => {
  const tg = e.target.closest && e.target.closest('.tag-pick-toggle');
  if (tg) {
    const wrap = tg.closest('.tag-pick-wrap');
    const box = wrap && wrap.querySelector('.tag-pick');
    if (!box) return;
    const open = box.hidden;
    // قائمة واحدة مفتوحة في كل مرة حتى لا تطول الشاشة
    document.querySelectorAll('.tag-pick-wrap .tag-pick:not([hidden])').forEach(x => { if (x !== box) { x.hidden = true; const t = x.closest('.tag-pick-wrap').querySelector('.tag-pick-toggle'); if (t) t.setAttribute('aria-expanded', 'false'); } });
    box.hidden = !open;
    tg.setAttribute('aria-expanded', String(open));
    if (open) { const selBtn = box.querySelector('button.sel'); if (selBtn) selBtn.scrollIntoView({ block: 'nearest' }); }
    return;
  }
  const b = e.target.closest && e.target.closest('.tag-pick button[data-v]');
  if (!b) return;
  const box = b.closest('.tag-pick');
  const wrap = b.closest('.tag-pick-wrap');
  const input = box && document.getElementById(box.dataset.pickFor);
  if (!input) return;
  input.value = b.dataset.v;
  box.querySelectorAll('button[data-v]').forEach(x => { x.classList.toggle('sel', x === b); x.setAttribute('aria-selected', String(x === b)); });
  if (wrap) {
    const cur = wrap.querySelector('.tag-pick-current');
    if (cur) cur.innerHTML = wrap.dataset.pickKind === 'color' ? tagColorNameHtml(b.dataset.v) : tagShapeSummaryHtml(b.dataset.v, wrap.dataset.previewColor || OWNER_TAG.tag_color);
    box.hidden = true;
    const t = wrap.querySelector('.tag-pick-toggle'); if (t) t.setAttribute('aria-expanded', 'false');
  }
  input.dispatchEvent(new Event('change', { bubbles: true }));
  if (box.classList.contains('tag-color-pick')) {
    const scope = box.closest('.num-box') || box.closest('.card') || document;
    const newColor = b.dataset.v || OWNER_TAG.tag_color;
    scope.querySelectorAll('.tag-shape-chip[data-shape] .tag-shape-preview').forEach((p) => {
      const sh = p.closest('.tag-shape-chip').dataset.shape;
      p.innerHTML = tagHtml({ code: '12', idkind: isWasmShape(sh) ? 'tag' : 'number', tag_shape: sh, tag_color: newColor, tag_place: 'ear' });
    });
    scope.querySelectorAll('.tag-pick-wrap[data-pick-kind="shape"]').forEach((w) => {
      w.dataset.previewColor = newColor;
      const inp = document.getElementById(w.dataset.pickFor);
      const cur = w.querySelector('.tag-pick-current');
      if (cur && inp) cur.innerHTML = tagShapeSummaryHtml(inp.value, newColor);
    });
  }
});
const colorDot = (name) => COLOR_HEX[name] ? `<span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:${COLOR_HEX[name]};border:1px solid #bbb;vertical-align:middle;margin-inline-start:4px"></span>` : '';

/* ===== الحظائر: مرتبطة بنوع الحلال، قائمة منسدلة قابلة للإدارة ===== */
// كل حظيرة: { id, name, type, parentId, notes } — id رقم داخلي ثابت لا يتغيّر أبداً، type مفتاح نوع الحلال ('' = لأي نوع)،
// parentId رقم حظيرة رئيسية إن كانت هذه فرعاً منها (null = رئيسية). تُخزَّن في mrahi_pens.
// البهائم تربط بالحظيرة عبر pen_id (رقم) لا بالاسم — لذا أي تعديل على اسم الحظيرة يظهر فوراً في كل مكان دون أي عملية تحديث جماعي.
// التقسيم الهرمي بمستوى واحد فقط (رئيسية ← فروع) — يكفي لتقسيم حظيرة واحدة حسب الرعاية (ذكور/إناث صغار/حمل...) مع بقائها حظيرة واحدة منطقياً.
function loadPens() {
  return loadList('mrahi_pens').filter(p => p && p.id != null).map(p => ({ id: p.id, name: String(p.name == null ? '' : p.name).trim(), type: p.type || '', parentId: p.parentId != null ? p.parentId : null, system: p.system || '', notes: p.notes || '' })).filter(p => p.name);
}
function savePens(arr) { saveList('mrahi_pens', arr); }
function allPens() { return loadPens(); }
function nextPenId() {
  let seq = 0; try { seq = parseInt(localStorage.getItem('mrahi_pen_id_seq') || '0', 10) || 0; } catch (e) { /* تجاهل */ }
  seq += 1;
  try { localStorage.setItem('mrahi_pen_id_seq', String(seq)); } catch (e) { /* تجاهل */ }
  return seq;
}
function addPen(name, type, parentId) {
  name = String(name || '').trim(); if (!name) return null;
  const l = loadPens();
  const existing = l.find(p => p.name === name && (!p.type || !type || p.type === type));
  if (existing) return existing.id;
  const pen = { id: nextPenId(), name, type: type || '', parentId: parentId != null ? parentId : null };
  l.push(pen); savePens(l);
  return pen.id;
}
// لا حظيرة نظام «معدّ للبيع»: الغرض غرض، والمكان اسم الحظيرة فقط (قرار مالك 2026-12-27).
function penById(id) { if (id == null || id === '') return null; const n = typeof id === 'number' ? id : parseInt(id, 10); return allPens().find(p => p.id === n) || null; }
// الحظائر الرئيسية (بلا أب) لنوعٍ معيّن — تُستخدم كخيارات «تنتمي إلى» عند إنشاء فرع
function rootPensForType(typeKey) { return allPens().filter(p => p.parentId == null && (!p.type || p.type === typeKey)); }
function penChildren(id) { return allPens().filter(p => p.parentId === id); }
// اسم حظيرة البهيمة الحالي (يُقرأ دائماً من تعريف الحظيرة عبر رقمها — لا يوجد نص مخزَّن على البهيمة نفسها)
function animalPenName(a) { const p = MrahiLogic.placePenOf(a, loadPens()); return p ? p.name : ''; }   // المكان اسم الحظيرة فقط؛ حظيرة نظام «معدّ للبيع» ليست مكاناً
// خيارات حقل الحظيرة: كل فرع نصّه يذكر اسم رئيسيته صراحةً داخل نص الخيار نفسه (بدل الاعتماد على optgroup فقط) —
// يضمن ظهورها بوضوح مهما اختلف عرض قائمة الاختيار الأصلية على الجهاز. القيمة المخزَّنة في كل <option> هي رقم الحظيرة.
function penOptions(selectedId, typeKey) {
  const sel = selectedId != null && selectedId !== '' ? (typeof selectedId === 'number' ? selectedId : parseInt(selectedId, 10)) : null;
  const defs = allPens().filter(p => !MrahiLogic.isSalePenDef(p) && (!p.type || p.type === typeKey));   // «معدّ للبيع» غرض لا حظيرة تُختار مكاناً
  const roots = defs.filter(p => p.parentId == null).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const seen = new Set();
  let opts = '';
  roots.forEach(r => {
    seen.add(r.id);
    opts += `<option value="${r.id}" ${r.id === sel ? 'selected' : ''}>🏠 ${esc(r.name)}</option>`;
    const kids = defs.filter(c => c.parentId === r.id).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    kids.forEach(k => { seen.add(k.id); opts += `<option value="${k.id}" ${k.id === sel ? 'selected' : ''}>${esc(r.name)} ↳ ${esc(k.name)}</option>`; });
  });
  // فروع أبوها من نوع حلال آخر (نادر) — تُعرض احتياطاً حتى لا تختفي
  defs.filter(p => p.parentId != null && !seen.has(p.id)).forEach(p => { seen.add(p.id); const parentName = (penById(p.parentId) || {}).name || '؟'; opts += `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(parentName)} ↳ ${esc(p.name)}</option>`; });
  if (sel != null && !seen.has(sel)) { const stalePen = penById(sel); if (stalePen && !MrahiLogic.isSalePenDef(stalePen)) opts = `<option value="${sel}" selected>${esc(stalePen.name)}</option>` + opts; }
  return '<option value="">— حدّد الحظيرة —</option>' + opts + '<option value="__new__">➕ حظيرة جديدة…</option>';
}
// حقل الحظيرة بلا عنوان (أول خيار «حدّد الحظيرة» يقوم مقام العنوان)
function penField(id, selectedId, typeKey, label) {
  return `<div class="field">${label ? `<label>${label}</label>` : ''}<select id="${id}">${penOptions(selectedId, typeKey)}</select>
    <input id="${id}_new" type="text" placeholder="اكتب اسم الحظيرة الجديدة" style="display:none;margin-top:6px"></div>`;
}
function bindPenField(id) {
  const s = document.getElementById(id), n = document.getElementById(id + '_new'); if (!s || !n) return;
  const upd = () => { const isNew = s.value === '__new__'; n.style.display = isNew ? '' : 'none'; if (isNew) setTimeout(() => n.focus(), 30); };
  s.addEventListener('change', upd); upd();
}
// إعادة بناء خيارات الحظيرة عند تغيير نوع الحلال
function rebuildPen(penId, typeKey) { const s = document.getElementById(penId); if (!s) return; s.innerHTML = penOptions(null, typeKey); bindPenField(penId); }
// رقم الحظيرة المختارة (أو إنشاء حظيرة جديدة بالاسم المكتوب وإرجاع رقمها الجديد)
function penValue(id, typeKey) {
  const s = val(id);
  if (s === '__new__') { const v = val(id + '_new').trim(); return v ? addPen(v, typeKey || '', null) : null; }
  return s ? parseInt(s, 10) : null;
}
// ترحيل لمرة واحدة: الصيغة القديمة للحظائر كانت تُعرَّف بالاسم (وتُربط بالبهيمة عبر a.pen النصّي)، وأي تعديل للاسم
// يتطلّب تحديث كل بهيمة مرتبطة به — وهذا ما كان يفشل بصمت عند قفل التعديل. الصيغة الجديدة تُسند لكل حظيرة رقماً
// داخلياً ثابتاً (id) لا يتغيّر أبداً، وتربط البهيمة به عبر a.pen_id — فتعديل الاسم يظهر فوراً في كل مكان دون أي تحديث جماعي.
async function migratePensToIds() {
  let done = false; try { done = !!localStorage.getItem('mrahi_pens_id_migrated'); } catch (e) { /* تجاهل */ }
  if (done) return;
  try {
    let raw = []; try { raw = JSON.parse(localStorage.getItem('mrahi_pens') || '[]'); } catch (e) { raw = []; }
    const normalized = raw.map(p => typeof p === 'string' ? { name: p.trim(), type: '', parentName: '' } : { name: String(p.name == null ? '' : p.name).trim(), type: p.type || '', parentName: String(p.parent || '').trim() }).filter(p => p.name);
    (C.animals || []).forEach(a => {
      const nm = String(a.pen == null ? '' : a.pen).trim(); if (!nm) return;
      if (!normalized.some(p => p.name === nm)) normalized.push({ name: nm, type: a.type || '', parentName: '' });
    });
    const uniq = []; const seenNames = new Set();
    normalized.forEach(p => { if (!seenNames.has(p.name)) { seenNames.add(p.name); uniq.push(p); } });
    const withIds = uniq.map((p, i) => ({ id: i + 1, name: p.name, type: p.type, parentName: p.parentName }));
    const byName = {}; withIds.forEach(p => { byName[p.name] = p; });
    const finalPens = withIds.map(p => ({ id: p.id, name: p.name, type: p.type, parentId: (p.parentName && byName[p.parentName]) ? byName[p.parentName].id : null }));
    savePens(finalPens);
    try { localStorage.setItem('mrahi_pen_id_seq', String(finalPens.length)); } catch (e) { /* تجاهل */ }
    const byNameFinal = {}; finalPens.forEach(p => { byNameFinal[p.name] = p.id; });
    for (const a of (C.animals || [])) {
      const nm = String(a.pen == null ? '' : a.pen).trim();
      if (!nm || a.pen_id != null) continue;
      const pid = byNameFinal[nm];
      if (pid != null) { try { await dbUpdate('animals', a.id, { pen_id: pid }, true); a.pen_id = pid; } catch (e) { /* أفضل جهد */ } }
    }
    try { localStorage.setItem('mrahi_pens_id_migrated', '1'); } catch (e) { /* تجاهل */ }
  } catch (e) { /* أفضل جهد — لا نكسر الإقلاع بسبب الترحيل */ }
}

/* ===== إضافة/تعديل بهيمة ===== */
function screenAnimalEdit(arg) {
  if (!can('animals', 'edit')) { view().innerHTML = noPerm(); return; }
  // نداء خاص من "➕ إضافة فحل داخل المراح" (#/animal-edit/sire) — الفحل ذكر دائماً، فتُضبط الافتراضات مباشرة
  // (جنس=ذكر، غرض=فحل) بدل نموذج إضافة بهيمة عام تبدأ افتراضاته أنثى وتحتاج تصحيحاً يدوياً في كل مرّة.
  const forceSire = arg === 'sire';
  const id = forceSire ? 0 : (parseInt(arg, 10) || 0);
  const a = id ? animalById(id) : null;
  const females = mothersOfType(a ? a.type : (animalFilter || 'sheep'), id);   // نفس النوع فقط — لا أرقام ماعز عند اختيار الإبل
  document.getElementById('screenTitle').textContent = id ? 'تعديل بهيمة' : (forceSire ? 'إضافة فحل' : 'إضافة بهيمة');
  // نموذج التعديل بمجموعات موضوعية متقاربة الأسطر وحقلين بسطر حيث يمكن
  // (قرار مالك 2026-12-27): الأساسية ثم الحالة والخروج ثم الرقم والترقيم
  // ثم النسب ثم الملاحظات، ولا حقل مهم مخفي في تفاصيل مطوية.
  view().innerHTML = `<div class="compact-form">
    ${!a && lastAnimal ? '<button class="btn outline" id="cloneLast" style="margin-bottom:8px">📋 نسخ بيانات آخر إدخال</button>' : ''}
    <div class="card"><h3>البيانات الأساسية</h3>
      ${a ? '' : '<div class="muted" style="margin-bottom:8px">المعرّف الخارجي (الوسم) اختياري — يمكنك تركه فارغاً وترقيمها لاحقاً.</div>'}
      <div class="form-grid">
      ${fSelect('نوع الحلال', 'f_type', TYPES, a ? a.type : (animalFilter || 'sheep'))}
      ${forceSire ? '<input type="hidden" id="f_sex" value="male">' : fSelect('الجنس', 'f_sex', SEX, a ? a.sex : 'female')}
      ${penField('f_pen', a ? a.pen_id : null, a ? a.type : (animalFilter || 'sheep'), 'الحظيرة')}
      ${fSelect('المصدر', 'f_source', SOURCE, a ? (SOURCE.some(x => x.k === a.source) ? a.source : 'unknown') : 'purchased')}
      <div id="purposeBox">${fSelect('الغرض', 'f_purpose', purposeOptions(forceSire ? 'male' : (a ? a.sex : 'female')), a ? MrahiLogic.canonicalPurpose(a, loadPens()) : (forceSire ? 'sire' : ''), '— غير محدّد —')}</div>
      ${fInput('تاريخ الميلاد (اختياري للمشترى)', 'f_birth', a && a.birth, 'date')}
      ${fInput('الاسم/المسمى (معرّف ظاهر قابل للبحث)', 'f_name', a && a.name)}
      ${fInput('لون البهيمة', 'f_color', a && a.color)}
      ${!a ? `<div id="bcountBox">${fInput('عدد المواليد', 'f_bcount', '1', 'number', 'min="1" inputmode="numeric"')}</div>` : ''}
      <div id="buypriceBox">${fInput('سعر الشراء (اختياري)', 'f_buyprice', a && a.buy_price, 'number', 'min="0" step="any" inputmode="decimal"')}</div>
      </div>
      ${!a ? `<div id="withOffBox" style="display:none">
        <div class="check"><input type="checkbox" id="f_hasoff"><label for="f_hasoff" style="margin:0">هل معها مواليد؟ (جاءت مصحوبة بمواليد عند الشراء)</label></div>
        <div id="offCountsBox" class="form-grid" style="display:none">${fInput('عدد المواليد ذكور', 'f_offmale', '0', 'number', 'min="0" inputmode="numeric"')}${fInput('عدد المواليد إناث', 'f_offfemale', '0', 'number', 'min="0" inputmode="numeric"')}</div>
      </div>` : ''}
      </div>
    ${a && a.status !== 'present' ? `<div class="card"><h3>الحالة والخروج</h3><div class="form-grid">${fSelect('الحالة', 'f_status', EXIT, a.status)}
      <div id="saleBox" class="form-grid form-span">${fInput('تاريخ البيع', 'f_saledate', a.sale_date, 'date')}${fInput('سعر البيع', 'f_saleprice', a.sale_price, 'number', 'min="0" step="any" inputmode="decimal"')}</div>
      <div id="deadBox">${fInput('تاريخ النفوق', 'f_deaddate', a.dead_date, 'date')}</div>
      <div id="giftBox" class="form-grid form-span">${fInput('تاريخ الإهداء', 'f_giftdate', a.gift_date, 'date')}${fInput('أُهديت إلى (اختياري)', 'f_giftto', a.gift_to)}</div>
      <div id="missingBox">${fInput('تاريخ الفقد', 'f_missdate', a.missing_date, 'date')}</div>
      <div id="slaughterBox">${fInput('تاريخ الذبح', 'f_slaughterdate', a.slaughter_date, 'date')}</div></div></div>` : ''}
    <div class="card" id="numCard"><div class="num-box" style="margin:0"><div class="num-title">🏷️ الرقم والترقيم</div><div class="num-grid">
      ${fSelect('نوع المعرّف الخارجي', 'f_kind', IDKIND, a ? a.idkind : 'number')}
      ${fInput('المعرّف الخارجي / الوسم (اختياري — قد يتغيّر أو يسقط)', 'f_code', a && a.code)}
      ${tagColorField('لون الرقم', 'f_tagcolor', a ? (a.tag_color || '') : lastTagDefaults().tag_color)}
      ${tagShapeField('شكل الرقم/الوسم (صورة)', 'f_tagshape', a ? (a.tag_shape || '') : lastTagDefaults().tag_shape, a ? a.tag_color : lastTagDefaults().tag_color)}
      ${fSelect('مكان الرقم', 'f_tagplace', TAG_PLACES, a ? (a.tag_place || '') : lastTagDefaults().tag_place, '— غير محدّد —')}
      ${fInput('تاريخ الترقيم', 'f_codedate', a ? a.code_date : todayStr(), 'date')}
      ${fInput('تاريخ الانضمام للحظيرة', 'f_joineddate', a ? (a.joined_date && String(a.joined_date).slice(0,10) <= todayStr() ? a.joined_date : '') : todayStr(), 'date', '', 'num-span')}
    </div></div></div>
    <div id="bornRows"></div>
    <div class="card"><h3>النسب</h3><div class="form-grid">
      <div id="motherSelectBox">${fAnimalSelect('الأم', 'f_mother', a && a.mother_id, females, '— بدون —')}</div>
      <div id="motherTextBox" style="display:none">${fInput('الأم (اسم/وصف — اختياري، من خارج الحظيرة)', 'f_mother_name', a && a.mother_name)}</div>
      ${fInput('الأب / الفحل (اسم أو رقم)', 'f_father', a && a.father_name)}
      <div class="form-span">${sireSelectHtml('f_fatherSel', '— يختار الأب من داخل أو خارج الحظيرة، أو اترك فارغاً واكتب يدوياً —', a ? a.type : (animalFilter || 'sheep'), 'اختيار الفحل')}</div>
    </div></div>
    <div class="card"><h3>ملاحظات</h3>${fTextarea('ملاحظات', 'f_notes', a && a.notes)}</div>
    <div class="edit-actions"><button class="btn outline" id="cancelBtn" type="button">إلغاء</button><button class="btn" id="saveBtn">💾 حفظ</button></div>
    ${id ? '<button class="btn danger" id="delBtn">حذف البهيمة</button>' : ''}</div>`;
  const syncExit = () => {
    const s = val('f_status');
    const back = s === 'present';
    ['f_pen', 'f_purpose'].forEach(fid => { const el = document.getElementById(fid); const w = el && el.closest('.field'); if (w) w.style.display = back ? '' : 'none'; });
    const sb = document.getElementById('saleBox'); if (sb) sb.style.display = s === 'sold' ? 'grid' : 'none';
    const db = document.getElementById('deadBox'); if (db) db.style.display = s === 'dead' ? '' : 'none';
    const gb = document.getElementById('giftBox'); if (gb) gb.style.display = s === 'given' ? 'grid' : 'none';
    const mb = document.getElementById('missingBox'); if (mb) mb.style.display = s === 'missing' ? '' : 'none';
    const slb = document.getElementById('slaughterBox'); if (slb) slb.style.display = s === 'slaughtered' ? '' : 'none';
    const dateId = { sold: 'f_saledate', dead: 'f_deaddate', given: 'f_giftdate', missing: 'f_missdate', slaughtered: 'f_slaughterdate' }[s];
    const dateEl = dateId && document.getElementById(dateId);
    if (dateEl && !dateEl.value) dateEl.value = todayStr();   // تاريخ اليوم افتراضياً وقابل للتعديل
  };
  { const fs = document.getElementById('f_status'); if (fs) { fs.addEventListener('change', syncExit); syncExit(); } }
  // الغرض حقل واحد دائماً، خياراته حسب الجنس (فحل للذكر فقط)
  const syncPurpose = () => syncPurposeSelect('f_purpose', val('f_sex'));
  document.getElementById('f_sex').addEventListener('change', () => { syncPurpose(); syncSource(); }); syncPurpose();
  // عدد المواليد يظهر عند الولادة فقط، وسعر الشراء عند المشترى فقط
  // عند «ولادة» وعدد > 1: تُفتح حقول كاملة مستقلّة لكل مولود (جنس/غرض/رقم مختلف لكل واحد)
  const identityFields = ['f_kind', 'f_code', 'f_tagcolor', 'f_tagshape', 'f_tagplace', 'f_codedate', 'f_joineddate', 'f_name', 'f_sex', 'f_color'];
  const fieldWrap = (fid) => { const el = document.getElementById(fid); return el ? el.closest('.field') : null; };
  // حسب نوع المعرّف الخارجي تظهر الحقول المناسبة فقط («بدون» يخفي حقل المعرّف والوسم)
  const syncKind = () => {
    const k = val('f_kind');
    const setW = (fid, show) => { const w = fieldWrap(fid); if (w) w.style.display = show ? '' : 'none'; };
    const F = MrahiLogic.idKindFields(k);   // رقم: لون+شكل+مكان، وسم: شكل صورة+مكان بلا لون، اسم وحده
    const showCode = F.code;
    setW('f_code', showCode);
    setW('f_tagcolor', F.color);
    setW('f_tagshape', F.shape);
    setW('f_tagplace', F.place);
    setW('f_codedate', F.date);
    if (showCode && KIND_LABEL[k]) { const el = document.getElementById('f_code'); const L = el && el.closest('.field').querySelector('label'); if (L) L.textContent = KIND_LABEL[k] + ' (اختياري — قد يتغيّر أو يسقط)'; }
  };
  const renderBornRows = () => {
    const box = document.getElementById('bornRows'); if (!box) return;
    const isBorn = val('f_source') === 'born';
    const n = isBorn ? (parseInt(val('f_bcount'), 10) || 1) : 1;
    const multi = !a && isBorn && n > 1;
    identityFields.forEach(fid => { const w = fieldWrap(fid); if (w) w.style.display = multi ? 'none' : ''; });
    const numCard = document.getElementById('numCard'); if (numCard) numCard.style.display = multi ? 'none' : '';
    const pb = document.getElementById('purposeBox'); if (pb) pb.style.display = multi ? 'none' : '';
    if (!multi) { syncKind(); box.innerHTML = ''; return; }
    // كامل حقول الإضافة مستقلّة لكل مولود (نفس عدد المواليد المُدخل)
    const defSex = val('f_sex') || 'female';
    const defBirth = val('f_birth') || todayStr();   // تاريخ ميلاد افتراضي لكل مولود (لتطبيق عمر الاحتساب)
    let html = '';
    for (let i = 1; i <= n; i++) html += newbornFieldsHtml('b', i, defSex, defBirth);
    box.innerHTML = html;
    // ربط منطق نوع المعرّف والغرض لكل مولود على حدة (نفس منطق الحقول المشتركة)
    for (let i = 1; i <= n; i++) bindNewbornFieldSync('b', i);
  };
  const syncSource = () => {
    const s = val('f_source');
    const bb = document.getElementById('bcountBox'); if (bb) bb.style.display = s === 'born' ? '' : 'none';
    const yb = document.getElementById('buypriceBox'); if (yb) yb.style.display = s === 'purchased' ? '' : 'none';
    // «هل معها مواليد» مفهوم خاصّ بالأنثى (جاءت مصحوبة بنتاجها) — لا معنى له لذكر/فحل
    const wb = document.getElementById('withOffBox'); if (wb) wb.style.display = (s === 'purchased' && val('f_sex') !== 'male') ? '' : 'none';
    // المشترى: أمّها غالباً من خارج الحظيرة — حقل نصّ حرّ بدل اختيار من القائمة
    const msb = document.getElementById('motherSelectBox'); if (msb) msb.style.display = s === 'purchased' ? 'none' : '';
    const mtb = document.getElementById('motherTextBox'); if (mtb) mtb.style.display = s === 'purchased' ? '' : 'none';
    if (!a) {
      const birthEl = document.getElementById('f_birth'), joinedEl = document.getElementById('f_joineddate');
      if (s === 'born') {
        if (birthEl && !birthEl.value) { birthEl.value = todayStr(); birthEl.dataset.auto = '1'; }
        // المولودة تتبع أمها ولا تُحتسب بالحظيرة حتى البلوغ — لا انضمام اليوم ما لم يعدّله المستخدم صراحة
        if (joinedEl && !joinedEl.dataset.manual && joinedEl.value === todayStr()) joinedEl.value = '';
      } else {
        if (birthEl && birthEl.dataset.auto && birthEl.value === todayStr()) { birthEl.value = ''; delete birthEl.dataset.auto; }
        if (joinedEl && !joinedEl.value && !joinedEl.dataset.manual) joinedEl.value = todayStr();
      }
    }
    renderBornRows();
  };
  document.getElementById('f_source').addEventListener('change', syncSource);
  document.getElementById('f_kind').addEventListener('change', syncKind);
  { const bc = document.getElementById('f_bcount'); if (bc) bc.addEventListener('input', renderBornRows); }
  { const ho = document.getElementById('f_hasoff'); if (ho) ho.addEventListener('change', () => { const ocb = document.getElementById('offCountsBox'); if (ocb) ocb.style.display = ho.checked ? 'grid' : 'none'; }); }
  ['f_birth', 'f_codedate', 'f_joineddate'].forEach(fid => { const el = document.getElementById(fid); if (el) el.addEventListener('change', () => { el.dataset.manual = '1'; delete el.dataset.auto; }); });
  { const codeEl = document.getElementById('f_code'); if (codeEl) codeEl.addEventListener('input', () => { const d = document.getElementById('f_codedate'); if (d && codeEl.value.trim() && !d.value) d.value = todayStr(); }); }
  syncSource();
  if (a && isExited(a)) { // تصحيح سجل تاريخي: لا حظيرة/غرض حالي، والمخزن يبقى عند الحفظ
    ['f_pen', 'f_purpose'].forEach(fid => { const w = fieldWrap(fid); if (w) w.style.display = 'none'; });
  }
  bindPenField('f_pen');
  bindSireSelectSingle('f_fatherSel', 'f_father');
  document.getElementById('f_type').addEventListener('change', () => {
    rebuildPen('f_pen', val('f_type'));   // حظائر النوع المحدّد فقط
    rebuildMotherSelect(val('f_type'), id);   // أمهات النوع المحدّد فقط — تُمسح أم من نوع آخر إن كانت مختارة
    // فحول النوع المحدّد فقط — لا يصحّ أب من نوع حلال آخر (ماعز/إبل/غنم...)
    rebuildSireSelect('f_fatherSel', val('f_type'), '— يختار الأب من داخل أو خارج الحظيرة، أو اترك فارغاً واكتب يدوياً —', () => bindSireSelectSingle('f_fatherSel', 'f_father'), 'اختيار الفحل');
  });
  // إدخال صوتي ومسح بالكاميرا للحقول المناسبة (تظهر الأزرار فقط إن دعمها الجهاز)
  attachMic('f_code', { digits: true }); attachScan('f_code');
  attachMic('f_name'); attachMic('f_color'); attachMic('f_father'); attachMic('f_mother_name'); attachMic('f_notes', { append: true });
  // نسخ بيانات آخر إدخال (للبهائم الجديدة فقط)
  { const cl = document.getElementById('cloneLast'); if (cl) cl.addEventListener('click', () => { const L = lastAnimal || {}; setVal('f_type', L.type); setVal('f_kind', L.idkind); setVal('f_sex', L.sex); setVal('f_source', L.source); setVal('f_color', L.color); setVal('f_tagcolor', L.tag_color || ''); setVal('f_tagshape', L.tag_shape || ''); setVal('f_tagplace', L.tag_place || ''); setVal('f_father', L.father_name || ''); rebuildPen('f_pen', L.type || (animalFilter || 'sheep')); setVal('f_pen', L.pen_id != null ? String(L.pen_id) : ''); syncKind(); toast('نُسخت بيانات آخر إدخال'); }); }
  { const cb = document.getElementById('cancelBtn'); if (cb) cb.addEventListener('click', () => goBack()); }
  document.getElementById('saveBtn').addEventListener('click', saveHandler(async () => {
    const code = val('f_code').trim(), name = val('f_name').trim();
    // المعرّف الخارجي اختياري — الرقم الداخلي الثابت يميّز البهيمة دائماً
    const status = a ? (val('f_status') || a.status || 'present') : 'present';   // الإضافة دائماً «موجودة»؛ الخروج (بيع/نفوق/اهداء) من الإجراء
    const isPurchased = val('f_source') === 'purchased';
    const obj = { type: val('f_type'), pen_id: penValue('f_pen', val('f_type')), idkind: val('f_kind'), code, name, tag_color: val('f_tagcolor'), tag_shape: val('f_tagshape'), tag_place: val('f_tagplace'), sex: val('f_sex'), ...MrahiLogic.purposeFields(val('f_sex'), val('f_purpose')), source: val('f_source'), buy_price: isPurchased && val('f_buyprice') !== '' ? parseFloat(val('f_buyprice')) : null, birth: val('f_birth') || null, color: val('f_color').trim(), status,
      // المشترى: أمّها نصّ حرّ (من خارج الحظيرة) بدل ربطها بمعرّف بهيمة موجودة
      mother_id: isPurchased ? null : (parseInt(val('f_mother'), 10) || null),
      mother_name: isPurchased ? val('f_mother_name').trim() : '',
      father_name: val('f_father').trim(), notes: val('f_notes').trim(),
      ...(val('f_codedate') || a ? { code_date: val('f_codedate') || null } : {}),
      ...(val('f_joineddate') || a ? { joined_date: val('f_joineddate') || null } : {}),
      sale_date: status === 'sold' ? (val('f_saledate') || null) : null,
      sale_price: status === 'sold' && val('f_saleprice') !== '' ? parseFloat(val('f_saleprice')) : null,
      dead_date: status === 'dead' ? (val('f_deaddate') || null) : null,
      gift_date: status === 'given' ? (val('f_giftdate') || null) : null,
      gift_to: status === 'given' ? (val('f_giftto').trim() || null) : null,
      missing_date: status === 'missing' ? (val('f_missdate') || null) : null,
      slaughter_date: status === 'slaughtered' ? (val('f_slaughterdate') || null) : null };
    Object.assign(obj, MrahiLogic.animalStatusPatch(status, obj));
    if (a && isExited(a) && status !== 'present') { obj.pen_id = a.pen_id; obj.purpose = a.purpose || ''; obj.designation = a.designation || ''; }
    // نظّف الحقول غير المناسبة لنوع المعرّف («بدون» لا يحفظ رقماً/وسماً)
    if (!['number', 'tag', 'chip', 'name'].includes(obj.idkind)) obj.code = '';
    if (obj.idkind === 'tag') obj.tag_color = ''; if (!['number', 'tag', 'color'].includes(obj.idkind)) { obj.tag_color = ''; obj.tag_shape = ''; obj.tag_place = ''; obj.code_date = null; }
    if (!obj.code) obj.code_date = null;   // تاريخ ترقيم بلا رقم لا يُحفظ
    // الأم من نفس نوع الحلال فقط — حماية أخيرة عند الحفظ حتى لو بقيت قيمة قديمة من نوع آخر
    if (obj.mother_id) { const mom = animalById(obj.mother_id); if (!mom || mom.type !== obj.type || mom.sex !== 'female' || mom.id === id) { showSaveError('الأم يجب أن تكون من نفس نوع الحلال — بيانات النموذج باقية'); return; } }
    { const n0 = !a && obj.source === 'born' ? Math.max(1, parseInt(val('f_bcount'), 10) || 1) : 1;
      const cands = n0 > 1
        ? Array.from({ length: n0 }, (_, i) => { const k = val('b_kind_' + (i + 1)) || 'number'; return { idkind: k, code: ['number', 'tag', 'chip', 'name'].includes(k) ? val('b_code_' + (i + 1)).trim() : '', tag_color: ['number', 'tag', 'color'].includes(k) ? val('b_tagcolor_' + (i + 1)) : '', tag_shape: ['number', 'tag', 'color'].includes(k) ? val('b_tagshape_' + (i + 1)) : '', tag_place: ['number', 'tag', 'color'].includes(k) ? val('b_tagplace_' + (i + 1)) : '' }; })
        : [obj];
      if (codeColorBlocked(cands, id || null)) return; }
    if (status === 'sold') { const wd = withdrawalActiveOn(id, obj.sale_date || todayStr()); if (wd && !await confirm2(`⚠️ هذه البهيمة تحت تحريم دواء حتى ${fmtDate(wd)} — لا يُنصح ببيعها/ذبحها قبله. متابعة الحفظ كمباعة؟`, { danger: true })) return; }
    let birthOverride = '';
    if (!a && obj.source === 'born' && obj.mother_id) {
      const nChk = Math.max(1, parseInt(val('f_bcount'), 10) || 1);
      const dates = nChk > 1 ? Array.from({ length: nChk }, (_, i) => val('b_birth_' + (i + 1)) || obj.birth) : [obj.birth];
      for (const d of [...new Set(dates.filter(Boolean))]) {
        const ov = await confirmBirthInterval(animalById(obj.mother_id), d);
        if (ov === null) { clearSaveBusy(); return; }
        if (ov) birthOverride = ov;
      }
    }
    if (a && isExited(a) && status === 'present') { showSaveError('البهيمة الخارجة لا ترجع من التعديل — تصحيح الرجوع إن كان الخروج بالخطأ من بطاقتها في 🗄️ المباع/النافق — الأرشيف من النقاط الثلاث ⋮ فقط. بيانات النموذج باقية'); return; }
    if (a && !await confirm2('حفظ التعديل؟ تُحدَّث بيانات هذه البهيمة نفسها في مكانها (لا تتكرّر ولا تُنقل إلى أي مكان) — وتُسجَّل كل قيمة قديمة/جديدة في تبويب «📜 سجل التعديلات» داخل صفحتها، يمكنك التراجع عن أي حقل منها بمفرده لاحقاً.')) return;
    const savedRows = [];
    const ok = await guard(async () => {
      if (a) { await dbUpdate('animals', id, obj); return; }
      obj.client_token = formSaveToken('saveBtn', 'main');
      if (birthOverride) obj.birth_interval_override = birthOverride;
      let n = obj.source === 'born' ? (parseInt(val('f_bcount'), 10) || 1) : 1;   // عدد المواليد
      if (n < 1) n = 1;
      if (obj.source === 'born' && n > 1) {
        // لكل مولود كامل حقوله المستقلّة — الحقول المشتركة (النوع/الحظيرة/المصدر/النسب) من الأعلى
        for (let i = 1; i <= n; i++) {
          const o = Object.assign({}, obj);
          o.buy_price = null;
          o.idkind = val('b_kind_' + i) || 'number';
          o.sex = val('b_sex_' + i) || 'female';
          Object.assign(o, MrahiLogic.purposeFields(o.sex, val('b_purpose_' + i)));
          o.code = val('b_code_' + i).trim();
          o.name = val('b_name_' + i).trim();
          o.tag_color = val('b_tagcolor_' + i);
          o.tag_shape = val('b_tagshape_' + i);
          o.tag_place = val('b_tagplace_' + i);
          o.code_date = val('b_codedate_' + i) || todayStr();
          o.birth = val('b_birth_' + i) || null;
          o.color = val('b_color_' + i).trim();
          // نظّف الحقول غير المناسبة لنوع المعرّف («بدون» لا يحفظ رقماً/وسماً)
          if (!['number', 'tag', 'chip', 'name'].includes(o.idkind)) o.code = ''; if (!o.code) o.code_date = null;
          if (o.idkind === 'tag') o.tag_color = ''; if (!['number', 'tag', 'color'].includes(o.idkind)) { o.tag_color = ''; o.tag_shape = ''; o.tag_place = ''; o.code_date = null; }
          o.client_token = formSaveToken('saveBtn', 'nb' + i);
          try { savedRows.push(await dbInsert('animals', o)); }
          catch (e) { throw new Error(`حُفظ ${savedRows.length} من ${n} مولوداً ثم تعذر الباقي: ${e.message || e}`); }
        }
        await closeMotherMonitoringPregnancy(obj.mother_id);
        return;
      }
      const inserted = await dbInsert('animals', obj); savedRows.push(inserted);
      if (obj.source === 'born') await closeMotherMonitoringPregnancy(obj.mother_id);
      // مشترى مصحوبة بمواليد: تُنشأ لها بهائم مواليد مستقلّة مربوطة بها كأمّ (لا تُحتسب ضمن كفاءة إنجاجها داخل الحلال)
      if (obj.source === 'purchased') {
        const ho = document.getElementById('f_hasoff');
        if (ho && ho.checked) {
          const nMale = Math.max(0, parseInt(val('f_offmale'), 10) || 0);
          const nFemale = Math.max(0, parseInt(val('f_offfemale'), 10) || 0);
          const offObj = (sex) => ({ type: obj.type, pen_id: obj.pen_id, idkind: 'number', code: '', name: '', sex, purpose: '', source: 'purchased', designation: '', buy_price: null, birth: null, color: '', status: 'present', mother_id: inserted.id, father_name: '', notes: 'مولود رافق أمّه عند الشراء' });
          for (let i = 0; i < nMale; i++) { const o = offObj('male'); o.client_token = formSaveToken('saveBtn', 'offm' + i); savedRows.push(await dbInsert('animals', o)); }
          for (let i = 0; i < nFemale; i++) { const o = offObj('female'); o.client_token = formSaveToken('saveBtn', 'offf' + i); savedRows.push(await dbInsert('animals', o)); }
        }
      }
    });
    if (ok) {
      // ثبّت آخر حظيرة وآخر بهيمة للإضافة التالية (للبهائم الجديدة) — تسريع الإدخال المتكرّر
      if (!a) {
        lastPen = obj.pen_id; try { localStorage.setItem('mrahi_last_pen', lastPen == null ? '' : String(lastPen)); } catch (e) {}
        lastAnimal = { type: obj.type, pen_id: obj.pen_id, idkind: obj.idkind, sex: obj.sex, source: obj.source, color: obj.color, tag_color: obj.tag_color, tag_shape: obj.tag_shape, tag_place: obj.tag_place, father_name: obj.father_name };
        try { localStorage.setItem('mrahi_last_animal', JSON.stringify(lastAnimal)); } catch (e) {}
      }
      const nSaved = a ? 1 : Math.max(1, savedRows.length);
      finishSave(obj.source === 'born' && !a ? `تم حفظ ${nSaved} مولوداً ✅` : 'تم الحفظ ✅', () => {
        if (!a && obj.source === 'born' && savedRows.length === 1) exitToAnimal(savedRows[0].id);
        else if (!a && obj.source === 'born' && obj.mother_id) exitToAnimal(obj.mother_id);
        else goBack();
      }, () => refreshKeys(['animals', 'births', 'pregnancies']));
    }
  }));
  if (id) document.getElementById('delBtn').addEventListener('click', async () => {
    if (!await confirm2('حذف هذه البهيمة؟ ستنتقل إلى سلة المحذوفات (يمكن استعادتها خلال ٣٠ يوماً).')) return;
    const ok = await guard(async () => { await dbDelete('animals', id); });
    if (ok) { toast('نُقلت إلى سلة المحذوفات'); await loadAll(); setHash('#/animals'); }
  });
}

/* ===== وسائط البهيمة (صور/فيديو/صوت) — Blob محلي في IndexedDB، لا تُرفع لأي خادم ولا تُحمَّل ضمن ذاكرة التطبيق دفعة واحدة (طلب عند الحاجة فقط) ===== */
async function mediaListFor(animalId) {
  try { const { data } = await sb.from('mrahi_media').select().eq('animal_id', animalId).order('created_at', { ascending: false }); return data || []; }
  catch (e) { return []; }
}
// تصغير الصورة قبل الحفظ (أقصى بُعد 1600px، جودة .82) لتقليل حجم التخزين على الجهاز
function compressImage(file) {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const maxDim = 1600;
      let width = img.naturalWidth, height = img.naturalHeight;
      if (width > maxDim || height > maxDim) { const r = Math.min(maxDim / width, maxDim / height); width = Math.round(width * r); height = Math.round(height * r); }
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) { URL.revokeObjectURL(url); resolve(file); return; }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(blob => { URL.revokeObjectURL(url); resolve(blob || file); }, 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}
async function mediaAddFiles(animalId, files, kind) {
  guardWrite('edit');
  for (const file of Array.from(files)) {
    let blob = file;
    if (kind === 'photo') { try { blob = await compressImage(file); } catch (e) { blob = file; } }
    await guard(async () => { await sb.from('mrahi_media').insert({ animal_id: animalId, kind, blob, mime: blob.type || file.type || '', created_at: new Date().toISOString() }); });
  }
}
async function mediaDeleteOne(id) {
  if (isEditLocked()) { toast('🔒 الحذف مقفول — افتحه من أيقونة ⋮ أعلى الشاشة'); return false; }
  guardWrite('delete'); return await guard(async () => { await sb.from('mrahi_media').delete().eq('id', id); });
}
// تسجيل صوتي مباشر داخل التطبيق (بدل فتح تطبيق تسجيل خارجي) — يشارك _media لضمان إيقافه عند أي تنقّل
async function startAudioRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    _media.stream = stream;
    const chunks = [];
    const rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec._chunks = chunks;
    rec.start();
    _media.recorder = rec;
    return true;
  } catch (e) { toast('تعذّر الوصول للميكروفون'); return false; }
}
function stopAudioRecording() {
  return new Promise((resolve) => {
    const rec = _media.recorder;
    if (!rec) { resolve(null); return; }
    rec.onstop = () => {
      const blob = new Blob(rec._chunks, { type: rec.mimeType || 'audio/webm' });
      try { rec.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
      if (_media.recorder === rec) _media.recorder = null;
      if (_media.stream === rec.stream) _media.stream = null;
      resolve(blob);
    };
    try { rec.stop(); } catch (e) { resolve(null); }
  });
}
function mediaThumbHtml(m) {
  const url = URL.createObjectURL(m.blob);
  if (m.kind === 'photo') return `<div class="card click" data-medview="${m.id}" style="padding:0;overflow:hidden;position:relative"><img src="${url}" style="width:100%;height:110px;object-fit:cover;display:block"><button class="btn sm danger" data-meddel="${m.id}" style="position:absolute;top:4px;left:4px;padding:2px 8px;line-height:1">✕</button></div>`;
  if (m.kind === 'video') return `<div class="card" style="padding:6px;position:relative;grid-column:1/-1"><video src="${url}" controls style="width:100%;border-radius:8px;display:block"></video><button class="btn sm danger" data-meddel="${m.id}" style="margin-top:6px">🗑️ حذف الفيديو</button></div>`;
  return `<div class="card" style="padding:6px;grid-column:1/-1"><audio src="${url}" controls style="width:100%"></audio><button class="btn sm danger" data-meddel="${m.id}" style="margin-top:6px">🗑️ حذف التسجيل</button></div>`;
}
function mediaViewModal(m) {
  if (!m) return;
  const url = URL.createObjectURL(m.blob);
  openModal('صورة', `<img src="${url}" style="width:100%;border-radius:10px">`);
}
async function refreshMediaList(animalId) {
  const box = document.getElementById('mediaList'); if (!box) return;
  const items = await mediaListFor(animalId);
  const photos = items.filter(m => m.kind === 'photo'), others = items.filter(m => m.kind !== 'photo');
  box.innerHTML = items.length
    ? (photos.length ? `<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${photos.map(mediaThumbHtml).join('')}</div>` : '') + others.map(mediaThumbHtml).join('')
    : noItem();
  box.querySelectorAll('[data-meddel]').forEach(b => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!await confirm2('حذف هذا الملف نهائياً؟ لا يمكن التراجع.', { danger: true })) return;
    const ok = await mediaDeleteOne(parseInt(b.dataset.meddel, 10));
    if (ok) { toast('تم الحذف'); refreshMediaList(animalId); }
  }));
  box.querySelectorAll('[data-medview]').forEach(el => el.addEventListener('click', () => mediaViewModal(items.find(m => m.id === parseInt(el.dataset.medview, 10)))));
}
// بطاقة سطر واحد في سجل التعديلات — showEntity=true يُظهر اسم السجل المُعدَّل نفسه (للسجل الكامل عبر كل الأنواع)
function editLogCardHtml(l, showEntity) {
  return `<div class="card" data-editlogid="${l.id}">
      ${showEntity ? `<div class="li-title${editLogEntityLink(l.tbl, l.rec_id) != null ? ' click' : ''}" ${editLogEntityLink(l.tbl, l.rec_id) != null ? `data-editlogopen="${editLogEntityLink(l.tbl, l.rec_id)}"` : ''}>${esc(editLogEntityLabel(l.tbl, l.rec_id))}</div>
      <div class="li-sub" style="font-weight:600">${esc(editLogFieldLabel(l.tbl, l.field))}</div>` : `<div class="li-title">${esc(editLogFieldLabel(l.tbl, l.field))}</div>`}
      <div class="li-sub">${esc(editLogValueDisplay(l.tbl, l.field, l.old_value))} ← ${esc(editLogValueDisplay(l.tbl, l.field, l.new_value))}</div>
      <div class="li-sub">${fmtDateTime(l.created_at)}${l.actor_name ? ' • ' + esc(l.actor_name) : ''}</div>
      ${can('animals', 'edit') ? `<button class="btn sm outline" data-editrevert="${l.id}" style="margin-top:6px">↩ تراجع عن هذا التغيير</button>` : ''}
    </div>`;
}
// ربط أزرار التراجع لأي حاوية بطاقات سجل تعديلات (يُستخدم من ملف البهيمة والسجل الكامل معاً)
function bindEditLogRevertButtons(box, afterRevert) {
  box.querySelectorAll('[data-editlogopen]').forEach(el => el.addEventListener('click', () => openAnimalCard(el.dataset.editlogopen)));
  box.querySelectorAll('[data-editrevert]').forEach(b => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (isEditLocked()) { toast('🔒 التعديل مقفول — افتحه من أيقونة ⋮ أعلى الشاشة'); return; }
    if (!await confirm2('التراجع عن هذا التغيير يعيد الحقل إلى قيمته السابقة فقط (لا يمسّ أي حقل آخر)، ويُحذف هذا السطر من السجل. متابعة؟')) return;
    const ok = await guard(async () => { await revertEditLogEntry(parseInt(b.dataset.editrevert, 10)); });
    if (ok) { toast('تم التراجع'); await loadAll(); afterRevert(); }
  }));
}
// سجل التعديلات: قائمة الحقول التي تغيّرت لهذه البهيمة مع إمكان التراجع عن أيّ حقل بمفرده (رجوع للقيمة القديمة فقط)
async function refreshEditLogList(tbl, recId) {
  const box = document.getElementById('editLogList'); if (!box) return;
  const items = await fetchEditLog(tbl, recId);
  box.innerHTML = items.length ? items.map(l => editLogCardHtml(l, false)).join('') : '<div class="center-empty">لا توجد تعديلات مسجّلة بعد.</div>';
  bindEditLogRevertButtons(box, render);
}

/* ===== سجل التعديلات الكامل (كل الأنواع) — «⋮ الخدمات والعمليات ← 🗂️ أدوات أخرى» ===== */
let editLogTblFilter = '';   // '' = كل الأنواع، أو اسم جدول محدَّد
async function screenEditLog() {
  if (!can('animals', 'view')) { view().innerHTML = noPerm(); return; }
  showLoading(true);
  const items = await fetchAllEditLog();
  showLoading(false);
  const tbls = Array.from(new Set(items.map(l => l.tbl)));
  if (editLogTblFilter && !tbls.includes(editLogTblFilter)) editLogTblFilter = '';
  const chip = (k, label) => `<span class="chip ${editLogTblFilter === k ? 'active' : ''}" data-elt="${k}">${label}</span>`;
  const list = editLogTblFilter ? items.filter(l => l.tbl === editLogTblFilter) : items;
  view().innerHTML = `<div class="muted" style="margin-bottom:8px">كل تعديل حقل — في أي بهيمة أو تلقيح أو حمل أو تطعيم أو علاج أو مصروف أو غيره — بقيمته القديمة والجديدة، مع إمكان التراجع عن أي تعديل بمفرده. الحذف الفعلي في 🗑️ سلة المحذوفات، وليس هنا.</div>`
    + (tbls.length > 1 ? `<div class="chips">${chip('', 'الكل')}${tbls.map(t => chip(t, EDIT_LOG_TBL_LABELS[t] || t)).join('')}</div>` : '')
    + `<div class="muted" style="margin:8px 0">العدد: ${list.length}</div>`
    + (list.length ? list.map(l => editLogCardHtml(l, true)).join('') : '<div class="center-empty">لا توجد تعديلات مسجّلة بعد.</div>');
  view().querySelectorAll('[data-elt]').forEach(c => c.addEventListener('click', () => { editLogTblFilter = c.dataset.elt; screenEditLog(); }));
  bindEditLogRevertButtons(view(), screenEditLog);
}

/* ===== سجل البهيمة ===== */
function screenAnimalDetail(arg) {
  if (!can('animals', 'view')) { view().innerHTML = noPerm(); return; }
  const a = animalById(arg);
  if (a && isShepherd() && a.status !== 'present') { view().innerHTML = noPerm(); return; }
  if (!a) { view().innerHTML = `<div class="card" style="background:#ffebee"><div class="li-title">⚠️ لم تُفتح البطاقة</div><div class="li-sub">سجل البهيمة غير موجود في البيانات المحمّلة الآن — قد حُذفت أو نُقلت لسلة المحذوفات. حدّث الشاشة ثم حاول من القائمة.</div><button class="btn sm" id="detailAnimals" style="margin-top:8px">قائمة الحلال</button></div>`; const db = document.getElementById('detailAnimals'); if (db) db.addEventListener('click', () => setHash('#/animals')); return; }
  const id = a.id;
  document.getElementById('screenTitle').textContent = a.code || a.name || 'سجل البهيمة';
  const offSummary = offspringSummaryOf(a);
  const offspring = offSummary.list;
  const matings = C.matings.filter(m => MrahiLogic.sameAnimalId(m.animal_id, id)).sort((x, y) => (y.date || '').localeCompare(x.date || ''));
  const pregs = C.pregnancies.filter(p => MrahiLogic.sameAnimalId(p.animal_id, id));
  const vaccs = C.vaccinations.filter(v => MrahiLogic.sameAnimalId(v.animal_id, id)).sort((x, y) => (y.date || '').localeCompare(x.date || ''));
  const treats = C.treatments.filter(t => MrahiLogic.sameAnimalId(t.animal_id, id)).sort((x, y) => (y.date || '').localeCompare(x.date || ''));
  const mother = motherAnimalOf(a);
  const father = fatherAnimalOf(a);
  const vtName = (tid) => { const v = C.vaccineTypes.find(x => x.id === tid); return v ? esc(v.name) : 'تطعيم'; };
  // ملخّص فوري: العمر • المواليد • حالة الحمل • تحت التحريم
  const offCount = offspring.length;
  const exited = isExited(a);
  const monPreg = exited ? null : pregs.filter(p => p.status === 'monitoring').sort((x, y) => y.id - x.id)[0]; // حمل الخارج سجل تاريخي لا حالة قادمة   // الأحدث دائماً (لا يبقى معلَّقاً على تلقيح قديم)
  // تاريخ الولادة الفعلي المطابق لحمل بعينه (لا التقريبي المحسوب من التلقيح+مدة الحمل) — أقرب مولود بتاريخ لاحق
  // لتلقيح هذا الحمل تحديداً إلى موعده المتوقّع؛ يُستخدَم بدل «الولادة التقريبية» بمجرّد أن يُصبح الحمل «ولدت» فعلياً.
  const birthDateForPregnancy = (p) => {
    const cands = offspring.map(o => o.birth).filter(Boolean).filter(d => !p.mating_date || d >= p.mating_date);
    if (!cands.length) return null;
    if (!p.expected) return cands.sort()[0];
    const expT = new Date(p.expected + 'T00:00:00').getTime();
    return cands.reduce((best, d) => Math.abs(new Date(d + 'T00:00:00').getTime() - expT) < Math.abs(new Date(best + 'T00:00:00').getTime() - expT) ? d : best);
  };
  // سطر حالة إنجابية ثابت لا يختفي أبداً: يعكس آخر نشاط (حمل حالي، أو نتيجة آخر تلقيح مهما كانت)
  // بمجرّد الولادة أو الإجهاض ينتهي دور «تاريخ التلقيح» — لا يُعرض بعدها؛ الولادة تُستبدَل بتاريخها هي (+ الفطام
  // والانضمام للحظيرة إن كانت مُعدَّتين لهذا النوع)، والإجهاض بتاريخ الإجهاض. يُحتسب حسابياً من بيانات موجودة أصلاً،
  // فينطبق تلقائياً على كل الحالات القديمة أيضاً دون أي هجرة بيانات.
  const reproStatusLine = (() => {
    if (exited) return ''; // لا حالة إنجابية حالية بعد الخروج
    if (monPreg) return row('🤰 الحالة الحالية', 'حامل — تلقيح ' + fmtDate(monPreg.mating_date) + ' • ولادة متوقّعة ' + fmtDate(monPreg.expected));
    const latestPreg = pregs.slice().sort((x, y) => y.id - x.id)[0];
    if (latestPreg) {
      if (latestPreg.status === 'aborted') return row('الحالة الحالية', '🩸 آخر حمل انتهى بإجهاض' + (latestPreg.abort_date ? ' — ' + fmtDate(latestPreg.abort_date) : ''));
      if (latestPreg.status === 'born') {
        const lastB = birthDateForPregnancy(latestPreg);
        if (!lastB) return row('الحالة الحالية', '👶 آخر حمل انتهى بولادة');
        const wd = careReminderFor(a.type).weaningDays;
        const cr = countRuleFor(a.type);
        const parts = ['👶 آخر حمل انتهى بولادة ' + fmtDate(lastB)];
        if (wd) parts.push('🍼 فطام متوقّع ' + fmtDate(addDays(lastB, wd)));
        if (cr.mode === 'age' && cr.age > 0) parts.push('📅 فصل المولود عن أمّه/انضمامه للحظيرة متوقّع ' + fmtDate(addMonths(lastB, cr.age)));
        return row('الحالة الحالية', parts.join(' • '));
      }
      return row('الحالة الحالية', '⭕ لم يثبت آخر حمل — تلقيح ' + fmtDate(latestPreg.mating_date));
    }
    const latestMating = matings.slice().sort((x, y) => (y.date || '').localeCompare(x.date || ''))[0];
    if (latestMating) return row('الحالة الحالية', 'آخر تلقيح ' + fmtDate(latestMating.date) + ' — بلا متابعة حمل');
    return row('الحالة الحالية', 'لا يوجد تلقيح مسجّل بعد');
  })();
  const withItems = exited ? [] : [...treats, ...vaccs].filter(r => r.withdrawal_end && daysUntil(r.withdrawal_end) >= 0).sort((x, y) => (y.withdrawal_end || '').localeCompare(x.withdrawal_end || ''));
  const summary = `<div class="card" style="display:flex;flex-wrap:wrap;gap:6px">
      <div style="flex:1 1 100%;display:flex;align-items:center;gap:8px"><div style="flex:1;font-size:1.35rem;font-weight:800">${display(a)}</div>${isShepherd() ? '' : `<button type="button" id="animalBell" aria-label="تنبيهات هذه البهيمة" title="تنبيهات هذه البهيمة" style="flex:0 0 auto;width:48px;height:48px;border-radius:50%;border:1px solid var(--border,#ddd);background:#ede7f6;font-size:1.55rem;line-height:1;cursor:pointer">🔔</button>`}</div>
      ${ageTextOf(a) ? `<span class="badge">🎂 ${esc(ageLineOf(a))}</span>` : ''}
      <span class="badge">${esc(sexTerm(a))}</span>
      ${offCount ? `<span class="badge alink" data-reclink="lineage" role="link" tabindex="0">👶 ${offCount} مولود</span>` : ''}
      ${a.status === 'present' && isHerdMember(a) ? `<span class="badge">✅ عضو حظيرة كامل (محتسَبة)</span>` : ''}
      ${a.status === 'present' && isFollowingMother(a) ? (mother ? `<span class="badge alink" data-alink="${mother.id}" role="link" tabindex="0">👶 تتبع أمّها ${display(mother)} (غير محتسَبة ولا تُحسب فرد حظيرة)</span>` : `<span class="badge">👶 تتبع أمّها (غير محتسَبة ولا تُحسب فرد حظيرة)</span>`) : ''}
      ${monPreg && !isShepherd() ? `<span class="badge alink" data-reclink="repro" role="link" tabindex="0">🤰 حامل • ولادة ${fmtDate(monPreg.expected)}</span>` : ''}
      ${withItems.length && !isShepherd() ? `<span class="badge off">⛔ تحت التحريم حتى ${fmtDate(withItems[0].withdrawal_end)}</span>` : ''}
      ${exited ? `<span class="badge ${a.status === 'sold' ? 'sold' : a.status === 'dead' ? 'dead' : ''}">${arOf(STATUS, a.status)}${exitDateOf(a) ? ' • ' + fmtDate(exitDateOf(a)) : ''} — سجل تاريخي متوقف</span>` : ''}
    </div>`;
  const breedingAge = !exited && (() => { const m = matureAgeFor(a.type); return isHerdMember(a) || !a.birth || !m || ageMonths(a.birth) >= m; })();
  // ===== كفاءة الإنجاب (تُحتسب من النتاج والتلقيح) =====
  const birthDates = offSummary.birthDates;
  const parities = offSummary.parities;                                // عدد الولادات (تواريخ ميلاد مختلفة) من ملخص الإنجاب المركزي
  const abortions = pregs.filter(p => p.status === 'aborted').length;   // عدد الإجهاضات المسجّلة
  // تلقيحات الحمل المُنتهي (بولادة أو إجهاض) تُخفى من العرض — بالمعرّف عند توفّره (دقيق)، أو بالتاريخ كاحتياط للسجلات القديمة/حمل السونار
  const resolvedPregs = pregs.filter(p => p.status === 'aborted' || p.status === 'born');
  const abortedMatingIds = new Set(resolvedPregs.map(p => p.mating_id).filter(Boolean));
  const abortedMatingDates = new Set(resolvedPregs.filter(p => !p.mating_id).map(p => p.mating_date).filter(Boolean));
  const avgLitter = parities ? Math.round((offspring.length / parities) * 10) / 10 : 0;
  let intervalMonths = null;
  if (birthDates.length >= 2) {
    let sum = 0;
    for (let i = 1; i < birthDates.length; i++) { const d1 = new Date(birthDates[i - 1] + 'T00:00:00'), d2 = new Date(birthDates[i] + 'T00:00:00'); sum += (d2 - d1) / 86400000; }
    intervalMonths = Math.round((sum / (birthDates.length - 1)) / 30.4);
  }
  const lastBirth = offSummary.lastBirth;
  const fertilityPct = matings.length ? Math.round((parities / matings.length) * 100) : null;
  const offStats = offspringStatsHtml(offspring);
  const offList = offspring.length ? offspringListHtml(offSummary) : noItem();
  // قائمة الإنجاب تحت كفاءة الإنجاب مباشرة (قرار مالك 2026-12-27): نفس
  // القائمة والعدد، وكل مولود يفتح بطاقته وزر تعديله مباشرة. لا قسم إن لا إنجاب.
  const offReproList = offspring.length
    ? `<div class="card"><h3>👶 قائمة الإنجاب${exited ? ' قبل الخروج' : ''} (${offSummary.total})</h3>${offStats}${offList}</div>` : '';

  // ===== محتوى كل سجل =====
  const REC = {};
  REC.lineage = `<div class="card"><h3>🌳 النسب${exited ? ' (سجل تاريخي)' : ''}</h3>
      ${row('🤱 الأم', mother ? animalLink(mother) : (esc(a.mother_name) || '—'))}
      ${row('🐏 الأب / الفحل', father ? animalLink(father, esc(a.father_name) || display(father)) : (esc(a.father_name) || '—'))}
      ${a.notes ? row('ملاحظات', esc(a.notes)) : ''}</div>
    <div class="card"><h3>👶 النتاج${exited ? ' قبل الخروج' : ''} (${offspring.length})</h3>
      ${offStats}
      ${can('animals', 'add_newborn') && a.sex === 'female' && breedingAge && a.status === 'present' ? `<button class="btn outline" id="addOffspring">➕ إضافة مواليد (نتاج)</button>` : ''}
      ${offList}</div>`;
  REC.repro = `<div class="card"><h3>📊 كفاءة الإنجاب</h3>
      ${row('عدد الولادات', String(parities))}
      ${row('إجمالي المواليد', String(offSummary.total))}
      ${parities ? row('متوسط المواليد لكل ولادة', String(avgLitter)) : ''}
      ${intervalMonths != null ? row('متوسط الفترة بين الولادات', intervalMonths + ' شهر تقريباً') : ''}
      ${fertilityPct != null ? row('معدل الإخصاب', fertilityPct + '% (' + parities + ' ولادة ÷ ' + matings.length + ' تلقيح)') : ''}
      ${lastBirth ? row('آخر ولادة', fmtDate(lastBirth)) : ''}
      ${abortions ? row('🩸 عدد الإجهاضات', String(abortions)) : ''}
      ${monPreg ? row('الحمل الحالي', 'ولادة متوقّعة ' + fmtDate(monPreg.expected)) : ''}
      ${!parities && !matings.length && !abortions ? noItem() : ''}</div>
    ${offReproList}
    ${a.sex === 'female' && breedingAge ? `<div class="card"><h3>🤰 التلقيح والحمل (${matings.length})</h3>
      ${reproStatusLine}
      <!-- المجموعة تتبدّل حسب وجود حمل تحت المتابعة: قبل التلقيح تظهر «إضافة تلقيح» فقط، وبعده تختفي ويظهر بدلاً
           منها «تسجيل ولادة»/«تسجيل إجهاض» — لا معنى لتلقيح جديد وهي حامل أصلاً، ولا لتسجيل ولادة/إجهاض بلا حمل. -->
      ${!monPreg && can('breeding', 'edit') ? `<button class="btn outline" id="addMating">إضافة تلقيح / متابعة حمل</button><button class="btn outline" id="addBirthNoMating" style="margin-top:6px">🍼 تسجيل ولادة (بدون تلقيح مسبق)</button>` : ''}
      ${monPreg && can('breeding', 'edit') ? `<button class="btn outline" id="addBirth">🍼 تسجيل ولادة</button>` : ''}
      ${can('breeding', 'edit') && a.status === 'present' ? `<button class="btn outline" id="addSonar" style="margin-top:6px">🔊 فحص حمل بالسونار</button>` : ''}
      ${monPreg && can('breeding', 'edit') ? `<button class="btn outline danger" id="addAbort" style="margin-top:6px">🩸 تسجيل إجهاض</button>` : ''}
      ${matings.filter(m => !abortedMatingIds.has(m.id) && !abortedMatingDates.has(m.date)).map(m => can('breeding', 'edit')
        ? editRow('تلقيح ' + fmtDate(m.date), 'الفحل: ' + (esc(m.sire_name) || esc(m.sire_code) || '—'), 'medit', m.id)
        : row('تلقيح ' + fmtDate(m.date), 'الفحل: ' + (esc(m.sire_name) || esc(m.sire_code) || '—'))).join('')}
      ${pregs.map(p => {
        let sub;
        if (p.status === 'aborted') sub = (p.abort_gest_days != null ? 'عمر الحمل عند الإجهاض ' + p.abort_gest_days + ' يوم' : 'مسجّل') + (p.abort_cause ? ' • السبب: ' + esc(p.abort_cause) : '');
        // إن كانت تاريخ ولادة هذا الحمل هي نفسها "آخر ولادة" المذكورة أعلى في كفاءة الإنجاب، لا داعي لتكرارها هنا —
        // تُذكر فقط لولادات أقدم (حمل ثانٍ/ثالث...) لا تظهر قيمتها في أي مكان آخر بالصفحة
        else if (p.status === 'born') { const bd = birthDateForPregnancy(p); sub = (bd && bd !== lastBirth) ? 'تمت الولادة بتاريخ ' + fmtDate(bd) : ''; }
        else sub = exited ? 'حمل كان تحت المتابعة عند الخروج — سجل تاريخي، لا ولادة قادمة' : 'الولادة التقريبية ' + fmtDate(p.expected) + ' • مدة الحمل ' + p.gest + ' يوم';
        const title = p.status === 'aborted' ? 'حمل (🩸 أجهضت)' : exited && p.status === 'monitoring' ? 'حمل كان تحت المتابعة عند الخروج' : 'حمل (' + arOf(PREG, p.status) + ')' + (p.confirmed ? ' 🔊' : '');
        return can('breeding', 'edit') ? editRow(title, sub, 'pedit', p.id) : row(title, sub);
      }).join('')}
      ${!matings.length && !pregs.length ? noItem() : ''}</div>` : ''}`;
  REC.medical = `<div class="card"><h3>🩺 السجل المرضي (${treats.length})</h3>
      <div class="muted" style="font-size:.82rem;margin-bottom:6px">الحالات التي أصابت البهيمة (مصدرها سجل العلاجات).</div>
      ${treats.length ? treats.map(t => row((t.treatment_type ? esc(t.treatment_type) : (t.med_name ? esc(t.med_name) : 'حالة')) + ' — ' + fmtDate(t.date), [t.action ? 'الإجراء: ' + esc(t.action) : '', t.notes ? esc(t.notes) : ''].filter(Boolean).join(' • ') || '—')).join('') : noItem()}</div>`;
  REC.treat = `<div class="card"><h3>💊 سجل العلاجات (${treats.length})</h3>
      ${!exited && can('treatments', 'edit') ? `<button class="btn outline" id="addTreat">إعطاء علاج</button>` : ''}
      ${treats.length ? treats.map(t => can('treatments', 'edit')
        ? editRow(esc(t.med_name || '') + ' (' + fmtDate(t.date) + ')', exited ? 'سجل تاريخي' + (t.notes ? ' • ' + esc(t.notes) : '') : 'تحريم حتى ' + fmtDate(t.withdrawal_end) + (t.next_due ? ' • جرعة قادمة ' + fmtDate(t.next_due) : ''), 'tedit', t.id)
        : row(esc(t.med_name || '') + ' (' + fmtDate(t.date) + ')', exited ? 'سجل تاريخي' + (t.notes ? ' • ' + esc(t.notes) : '') : 'تحريم حتى ' + fmtDate(t.withdrawal_end) + (t.next_due ? ' • جرعة قادمة ' + fmtDate(t.next_due) : ''))).join('') : noItem()}</div>`;
  REC.vacc = `<div class="card"><h3>💉 سجل التطعيمات (${vaccs.length})</h3>
      ${!exited && can('vaccines', 'edit') ? `<button class="btn outline" id="addVacc">إعطاء تطعيم</button>` : ''}
      ${vaccs.length ? vaccs.map(v => can('vaccines', 'edit')
        ? editRow(fmtDate(v.date) + ' — ' + vtName(v.type_id), exited ? 'سجل تاريخي' : 'تحريم حتى ' + fmtDate(v.withdrawal_end), 'vedit', v.id)
        : row(fmtDate(v.date) + ' — ' + vtName(v.type_id), exited ? 'سجل تاريخي' : 'تحريم حتى ' + fmtDate(v.withdrawal_end))).join('') : noItem()}</div>`;

  REC.basic = `<div class="card"><h3>📋 البيانات الأساسية</h3>
      ${row('النوع', arOf(TYPES, a.type))}
      ${row('المعرّف الخارجي (الوسم)', a.code ? tagHtml(a) + ' ' + arOf(IDKIND, a.idkind) : '— غير مرقّمة —')}
      ${(a.tag_color || a.tag_shape || a.tag_place) ? row('🏷️ الرقم/الوسم: اللون/الشكل/المكان', [a.tag_color ? esc(a.tag_color) + colorDot(a.tag_color) : '', a.tag_shape ? esc(a.tag_shape) : '', a.tag_place ? esc(tagPlaceLabel(a.tag_place)) : ''].filter(Boolean).join(' • ')) : ''}
      ${a.code_date ? row('🏷️ تاريخ الترقيم', fmtDate(a.code_date)) : ''}
      ${(() => { const d = MrahiLogic.conflictDates(a, matureAgeFor(a.type)); return d.joinedDate && (!exited || a.joined_date) ? row(d.joinedKind === 'maturity' && daysUntil(d.joinedDate) > 0 ? '🌱 تاريخ بلوغ عمر الاحتساب المتوقع' : '🏠 تاريخ الانضمام للحظيرة', fmtDate(d.joinedDate) + (d.joinedKind === 'maturity' ? ' <span class="muted">(بلوغ عمر الاحتساب — ليست عضو حظيرة بعد)</span>' : d.joinedKind === 'buy' ? ' <span class="muted">(تاريخ الشراء)</span>' : d.joinedKind === 'entry' ? ' <span class="muted">(تاريخ إدخالها)</span>' : '')) : ''; })()}
      ${a.name ? row('الاسم', esc(a.name)) : ''}
      ${row('الجنس', (function () { var s = sexTerm(a), g = arOf(SEX, a.sex); return esc(s) + (s !== g ? ' <span class="muted">(' + g + ')</span>' : ''); })())}
      ${!exited && purposeLabelOf(a) ? row('الغرض', purposeLabelOf(a)) : ''}
      ${!exited ? row('🏠 المكان', penLink(a, false) || '—') : row('🏠 الحظيرة السابقة', esc(animalPenName(a) || 'بدون حظيرة سابقة'))}
      ${mother || a.mother_name ? row('🤱 الأم', mother ? animalLink(mother) : esc(a.mother_name)) : ''}
      ${father || a.father_name ? row('🐏 الأب / الفحل', father ? animalLink(father, esc(a.father_name) || display(father)) : esc(a.father_name)) : ''}
      ${row('المصدر', esc(sourceLabelOf(a)))}
      ${(!isShepherd() && a.source === 'purchased' && a.buy_price != null) ? row('💵 سعر الشراء', esc(String(a.buy_price))) : ''}
      ${row('تاريخ الميلاد', fmtDate(a.birth))}
      ${ageTextOf(a) ? row('🎂 ' + ageLabelOf(a), ageTextOf(a)) : ''}
      ${!exited && a.birth && matureAgeFor(a.type) ? row('🌱 سنّ البلوغ (عمر حدّ البلوغ)', fmtDate(addMonths(a.birth, matureAgeFor(a.type))) + ' (' + matureAgeFor(a.type) + ' شهر)') : ''}
      ${row('اللون', esc(a.color) || '—')}
      ${row('الحالة', arOf(STATUS, a.status))}
      ${!exited ? row('الاحتساب في الحظيرة', countedLabel(a)) : ''}
      ${countedAlertHtmlFor(a)}
      ${!isShepherd() && identicalSourceNote(a) ? row('⚠️ تنبيه مصدر', esc(identicalSourceNote(a))) : ''}
      ${a.source === 'purchased' && a.buy_date ? row('تاريخ الشراء', fmtDate(a.buy_date)) : ''}
      ${a.status === 'sold' ? row('تاريخ البيع', fmtDate(a.sale_date)) + row('سعر البيع', a.sale_price != null ? a.sale_price : '—') : ''}
      ${a.status === 'dead' ? row('تاريخ النفوق', fmtDate(a.dead_date)) : ''}
      ${a.status === 'given' ? row('تاريخ الإهداء', fmtDate(a.gift_date)) + (a.gift_to ? row('أُهديت إلى', esc(a.gift_to)) : '') : ''}
      ${a.status === 'missing' ? row('تاريخ الفقد', fmtDate(a.missing_date)) : ''}
      ${a.status === 'slaughtered' ? row('تاريخ الذبح', fmtDate(a.slaughter_date)) : ''}
      <div class="btn-row" style="margin-top:8px">
        ${isShepherd() ? '' : '<button class="btn sm outline" id="qShare">📤 مشاركة البطاقة</button>'}
        <!-- إجراءات الإنجاب هنا أيضاً (بنفس أزرار تبويب 🤰 الإنجاب ونفس معرّفاتها) — كل إجراءات البهيمة
             بمكان واحد بدل التنقّل بين التبويبات. تتبدّل تلقائياً حسب وجود حمل تحت المتابعة أم لا. -->
        ${a.sex === 'female' && breedingAge && a.status === 'present' && can('breeding', 'edit') ? (monPreg
          ? `<button class="btn sm outline" id="addBirth">🍼 تسجيل ولادة</button><button class="btn sm outline" id="addSonar">🔊 سونار</button><button class="btn sm danger" id="addAbort">🩸 تسجيل إجهاض</button>`
          : `<button class="btn sm outline" id="addMating">➕ تسجيل تلقيح</button><button class="btn sm outline" id="addBirthNoMating">🍼 تسجيل ولادة بدون تلقيح</button><button class="btn sm outline" id="addSonar">🔊 سونار</button>`) : ''}
        ${can('animals', 'edit') && a.status === 'present'
          ? `<button class="btn sm" id="qSell">💰 بيع</button><button class="btn sm danger" id="qDead">📉 نفوق</button><button class="btn sm" id="qGift">🎁 إهداء</button><button class="btn sm outline" id="qMissing">🔎 فقد</button><button class="btn sm danger" id="qSlaughter">🔪 ذبح</button>${!inHerdCount(a) ? `<button class="btn sm outline" id="qCount">➕ احتساب</button>` : `<button class="btn sm outline" id="qUncount">➖ إخراج من العدد</button>`}`
          : ''}
      </div>${exited ? '<div class="muted" style="margin-top:8px">خرجت من الحظيرة وسجلها تاريخي متوقف — تصحيح الرجوع إن كان الخروج بالخطأ من بطاقتها في 🗄️ المباع/النافق — الأرشيف من النقاط الثلاث ⋮ فقط.</div>' : ''}</div>`;

  if (offspring.length) REC.basic += `<div class="card"><h3>👶 الإنتاج — إنجابها${exited ? ' قبل الخروج' : ''} (${offspring.length})</h3>${offStats}${offList}</div>`;

  REC.media = `<div class="card"><h3>📷 الوسائط</h3>
      <div class="muted" style="font-size:.82rem;margin-bottom:8px">صور وفيديو وتسجيلات صوتية لهذه البهيمة — محفوظة على جهازك فقط، لا تُرفع لأي خادم.</div>
      ${can('animals', 'edit') ? `<div class="btn-row" style="flex-wrap:wrap">
        <label class="btn sm outline" style="cursor:pointer">📷 إضافة صور<input type="file" id="med_photo" accept="image/*" multiple style="display:none"></label>
        <label class="btn sm outline" style="cursor:pointer">🎥 إضافة فيديو<input type="file" id="med_video" accept="video/*" multiple style="display:none"></label>
        ${audioRecAvail() ? `<button class="btn sm outline" id="med_rec_start">🎙️ تسجيل صوت</button>
        <button class="btn sm danger hidden" id="med_rec_stop">⏹️ إيقاف وحفظ التسجيل</button>` : ''}
      </div>` : ''}
      <div id="mediaList" class="muted" style="margin-top:10px">جارٍ التحميل…</div></div>`;

  REC.history = `<div class="card"><h3>📜 سجل التعديلات</h3>
      <div class="muted" style="font-size:.82rem;margin-bottom:8px">كل حقل عُدِّل في بيانات هذه البهيمة، بقيمته القديمة والجديدة، مع إمكان التراجع عن أي تعديل بمفرده.</div>
      <div id="editLogList" class="muted">جارٍ التحميل…</div></div>`;

  // ===== تبويبات مستقلّة: يختار المستخدم التبويب فيظهر وحده =====
  const recTabs = [{ k: 'basic', ar: '📋 البيانات' }];
  if (can('animals', 'view')) recTabs.push({ k: 'lineage', ar: '🌳 النسب' });
  if (can('breeding', 'view')) recTabs.push({ k: 'repro', ar: '🤰 الإنجاب' });
  if (can('treatments', 'view')) recTabs.push({ k: 'medical', ar: '🩺 المرضي' });
  if (can('treatments', 'view')) recTabs.push({ k: 'treat', ar: '💊 العلاجات' });
  if (can('vaccines', 'view')) recTabs.push({ k: 'vacc', ar: '💉 التطعيمات' });
  if (!isShepherd()) { recTabs.push({ k: 'media', ar: '📷 الوسائط' }); recTabs.push({ k: 'history', ar: '📜 سجل التعديلات' }); }
  if (!recTabs.find(t => t.k === animalRecTab)) animalRecTab = 'basic';
  const recChips = `<div class="chips animal-tabs" style="margin:8px 0">${recTabs.map(t => `<span class="chip ${animalRecTab === t.k ? 'active' : ''}" data-rec="${t.k}">${t.ar}</span>`).join('')}</div>`;

  view().innerHTML = summary + recChips + `<div id="recBody">${REC[animalRecTab] || ''}</div><div style="height:30px"></div>`;
  bindCards(view());
  { const bell = document.getElementById('animalBell'); if (bell) bell.addEventListener('click', () => animalAlertsModal(a)); }
  view().querySelectorAll('[data-rec]').forEach(c => c.addEventListener('click', () => { animalRecTab = c.dataset.rec; screenAnimalDetail(String(id)); }));
  view().querySelectorAll('[data-reclink]').forEach(c => c.addEventListener('click', () => { animalRecTab = c.dataset.reclink; screenAnimalDetail(String(id)); }));
  if (animalRecTab === 'media') {
    refreshMediaList(id);
    const mp = document.getElementById('med_photo'); if (mp) mp.addEventListener('change', async () => { if (!mp.files.length) return; await mediaAddFiles(id, mp.files, 'photo'); mp.value = ''; toast('تمت الإضافة'); refreshMediaList(id); });
    const mv = document.getElementById('med_video'); if (mv) mv.addEventListener('change', async () => { if (!mv.files.length) return; await mediaAddFiles(id, mv.files, 'video'); mv.value = ''; toast('تمت الإضافة'); refreshMediaList(id); });
    const mrStart = document.getElementById('med_rec_start'), mrStop = document.getElementById('med_rec_stop');
    if (mrStart) mrStart.addEventListener('click', async () => {
      const ok = await startAudioRecording(); if (!ok) return;
      mrStart.classList.add('hidden'); mrStop.classList.remove('hidden'); toast('🎙️ جارٍ التسجيل…');
    });
    if (mrStop) mrStop.addEventListener('click', async () => {
      const blob = await stopAudioRecording();
      mrStop.classList.add('hidden'); mrStart.classList.remove('hidden');
      if (!blob || !blob.size) { toast('لم يُسجَّل شيء'); return; }
      guardWrite('edit'); await guard(async () => { await sb.from('mrahi_media').insert({ animal_id: id, kind: 'audio', blob, mime: blob.type || 'audio/webm', created_at: new Date().toISOString() }); });
      toast('تم حفظ التسجيل'); refreshMediaList(id);
    });
  }
  if (animalRecTab === 'history') refreshEditLogList('animals', id);
  const qs = document.getElementById('qSell'); if (qs) qs.addEventListener('click', () => quickSell(a));
  const qd = document.getElementById('qDead'); if (qd) qd.addEventListener('click', () => quickDead(a));
  const qg = document.getElementById('qGift'); if (qg) qg.addEventListener('click', () => quickGift(a));
  const qc = document.getElementById('qCount'); if (qc) qc.addEventListener('click', async () => { const ok = await guard(async () => { await dbUpdate('animals', a.id, { counted: true }); }); if (ok) { toast('أُضيفت لعدد الحظيرة'); await loadAll(); screenAnimalDetail(String(a.id)); } });
  const qu = document.getElementById('qUncount'); if (qu) qu.addEventListener('click', async () => { const ok = await guard(async () => { await dbUpdate('animals', a.id, { counted: false }); }); if (ok) { toast('أُخرجت من عدد الحظيرة'); await loadAll(); screenAnimalDetail(String(a.id)); } });
  const qm = document.getElementById('qMissing'); if (qm) qm.addEventListener('click', () => quickMissing(a));
  const qsl = document.getElementById('qSlaughter'); if (qsl) qsl.addEventListener('click', () => quickSlaughter(a));
  const qsh = document.getElementById('qShare'); if (qsh) qsh.addEventListener('click', () => shareAnimalCard(a));
  const ao = document.getElementById('addOffspring'); if (ao) ao.addEventListener('click', () => addOffspringModal(a));
  const abnm = document.getElementById('addBirthNoMating'); if (abnm) abnm.addEventListener('click', () => addOffspringModal(a));
  const am = document.getElementById('addMating'); if (am) am.addEventListener('click', () => setHash('#/mating/' + id));
  const aso = document.getElementById('addSonar'); if (aso) aso.addEventListener('click', () => animalSonarModal(a));
  const abr = document.getElementById('addBirth'); if (abr && monPreg) abr.addEventListener('click', () => openBirthModal(monPreg));
  const aab = document.getElementById('addAbort'); if (aab && monPreg) aab.addEventListener('click', () => abortModal(monPreg));
  const av = document.getElementById('addVacc'); if (av) av.addEventListener('click', () => setHash('#/vaccinate/' + id));
  const at = document.getElementById('addTreat'); if (at) at.addEventListener('click', () => setHash('#/treat/' + id));
  view().querySelectorAll('[data-medit]').forEach(b => b.addEventListener('click', () => { const m = matings.find(x => x.id === parseInt(b.dataset.medit, 10)); if (m) matingEditModal(m); }));
  view().querySelectorAll('[data-pedit]').forEach(b => b.addEventListener('click', () => { const p = pregs.find(x => x.id === parseInt(b.dataset.pedit, 10)); if (p) pregEditModal(p); }));
  view().querySelectorAll('[data-tedit]').forEach(b => b.addEventListener('click', () => { const t = treats.find(x => x.id === parseInt(b.dataset.tedit, 10)); if (t) treatEditModal(t); }));
  view().querySelectorAll('[data-vedit]').forEach(b => b.addEventListener('click', () => { const v = vaccs.find(x => x.id === parseInt(b.dataset.vedit, 10)); if (v) vaccEditModal(v); }));
  if (can('animals', 'edit')) addFab('✎ تعديل', () => setHash('#/animal-edit/' + id));
}

// أي مولود يُسجَّل مربوطاً بأمّه يعني أن حملها انتهى فعلياً بولادة — يُغلق تلقائياً أي حمل «تحت المتابعة» متبقٍّ
// لها (بصرف النظر عن طريقة إضافة المولود: نموذج الإضافة العام، أو «➕ إضافة مواليد»، أو «تسجيل ولادة» من شاشة الحمل)
// حتى لا يبقى تناقضاً — حمل لا يزال «تحت المتابعة» وولادة الأم مسجَّلة فعلاً في الوقت نفسه.
async function closeMotherMonitoringPregnancy(motherId) {
  if (!motherId || (!_internalWrite && isShepherd())) return; // طلب مولود الراعي لا يغلق الحمل قبل الاعتماد
  const active = (C.pregnancies || []).filter(p => p.animal_id === motherId && p.status === 'monitoring');
  for (const p of active) { try { await MrahiLogic.withTimeout(dbUpdate('pregnancies', p.id, { status: 'born' }, true), 3000, 'إغلاق متابعة الحمل'); } catch (e) { /* أفضل جهد */ } }
}
// إصلاح ذاتي عند كل إقلاع: حمل «تحت المتابعة» يبقى كذلك للأبد لو سُجِّل مولوده قبل إضافة الإغلاق التلقائي أعلاه
// (نسخة تطبيق أقدم) — أي حمل تحت المتابعة له مولود بأمّه بتاريخ ميلاد لاحق لتاريخ تلقيح ذلك الحمل يُغلَق تلقائياً
// كـ«ولدت»، فلا يبقى معروضاً «حامل» و«تحت المتابعة» رغم أن الولادة سُجِّلت فعلاً. يعمل بصمت على كل الحسابات دفعة واحدة.
async function fixStaleMonitoringPregnancies() {
  const stale = (C.pregnancies || []).filter(p => p.status === 'monitoring'
    && (C.animals || []).some(o => o.mother_id === p.animal_id && o.birth && (!p.mating_date || o.birth >= p.mating_date)));
  if (!stale.length) return;
  for (const p of stale) { try { await dbUpdate('pregnancies', p.id, { status: 'born' }, true); } catch (e) { /* أفضل جهد */ } }
  await loadAll();
}
/* ===== إضافة نتاج (مواليد) للأم — عند العدد > 1 تُفتح حقول كاملة مستقلّة لكل مولود، وربط بالأم ===== */
function addOffspringModal(mother) {
  openModal('مواليد ' + displayText(mother), `<div class="compact-form"><div class="form-grid">
    ${fSelect('الجنس', 'of_sex', SEX, 'female')}
    ${fInput('العدد', 'of_count', '1', 'number', 'min="1" inputmode="numeric"')}
    ${fInput('تاريخ الميلاد', 'of_birth', todayStr(), 'date')}
    ${penField('of_pen', mother.pen_id, mother.type, 'الحظيرة')}
    ${fInput('الفحل (اختياري — اسم أو رقم)', 'of_father', '')}
    <div class="form-span">${sireSelectHtml('of_fatherSel', '— الفحل اختياري: اختر أو اترك فارغاً —', mother.type, 'اختيار الفحل')}</div>
    </div>
    <div class="muted" style="font-size:.82rem;margin:6px 0">الفحل اختياري — اتركه فارغاً إن لم يُحدَّد التلقيح مسبقاً.</div>
    <div id="ofSingle"><div class="form-grid">
      ${fSelect('الغرض', 'of_purpose', purposeOptions('female'), '', '— غير محدّد —')}</div>
      <div class="chips"><span class="chip active" data-om="none">⭕ بدون ترقيم</span><span class="chip" data-om="num">🔢 بترقيم</span></div>
      <div id="ofNone" class="muted" style="font-size:.82rem">تُضاف بلا رقم — رقّمها لاحقاً عند الكبر.</div>
      <div id="ofNum" class="hidden"><div class="num-box"><div class="num-title">🏷️ الرقم والترقيم</div><div class="num-grid">
        ${fInput('بداية الترقيم', 'of_start', '', 'number', 'inputmode="numeric"')}
        ${fInput('بادئة قبل الرقم (اختياري)', 'of_prefix', '')}
        ${tagColorField('لون الرقم', 'of_tagcolor', lastTagDefaults().tag_color)}
        ${tagShapeField('شكل الرقم/الوسم (صورة)', 'of_tagshape', lastTagDefaults().tag_shape, lastTagDefaults().tag_color)}
        ${fSelect('مكان الرقم', 'of_tagplace', TAG_PLACES, lastTagDefaults().tag_place, '— غير محدّد —')}
        ${fInput('تاريخ الترقيم', 'of_codedate', todayStr(), 'date')}
        </div><div id="of_hint" class="muted" style="font-size:.82rem;margin-top:4px"></div></div></div>
    </div>
    <div id="ofRows"></div>
    <button class="btn" id="of_save">➕ إضافة المواليد</button></div>`, () => {
    bindPenField('of_pen'); bindSireSelectSingle('of_fatherSel', 'of_father');
    const syncOfPurpose = () => syncPurposeSelect('of_purpose', val('of_sex'));
    { const os = document.getElementById('of_sex'); if (os) os.addEventListener('change', syncOfPurpose); } syncOfPurpose();
    let omode = 'none';   // الافتراضي بدون ترقيم — لا نفرض أرقاماً
    const setHint = () => {
      const h = document.getElementById('of_hint'); if (!h) return;
      const s = suggestStart('');
      h.innerHTML = s !== '' ? `آخر رقم مستخدم: ${s - 1} — <button class="btn sm outline" id="of_usehint" style="padding:4px 10px">ابدأ من ${s}</button>` : 'اكتب البداية التي تريدها.';
      const u = document.getElementById('of_usehint'); if (u) u.addEventListener('click', () => { const el = document.getElementById('of_start'); if (el) el.value = String(s); });
    };
    document.querySelectorAll('[data-om]').forEach(c => c.addEventListener('click', () => {
      omode = c.dataset.om;
      document.querySelectorAll('[data-om]').forEach(x => x.classList.toggle('active', x.dataset.om === omode));
      document.getElementById('ofNum').classList.toggle('hidden', omode !== 'num');
      document.getElementById('ofNone').classList.toggle('hidden', omode !== 'none');
      if (omode === 'num') setHint();
    }));
    // عند العدد > 1: تُفتح بطاقة كاملة مستقلّة لكل مولود (نفس منطق شاشة الإضافة)
    const renderOfRows = () => {
      const box = document.getElementById('ofRows'); if (!box) return;
      const n = parseInt(val('of_count'), 10) || 0;
      const multi = n > 1;
      const single = document.getElementById('ofSingle'); if (single) single.style.display = multi ? 'none' : '';
      if (!multi) { box.innerHTML = ''; return; }
      const defSex = val('of_sex') || 'female';
      const defBirth = val('of_birth') || todayStr();
      let html = '';
      for (let i = 1; i <= n; i++) html += newbornFieldsHtml('ob', i, defSex, defBirth);
      box.innerHTML = html;
      for (let i = 1; i <= n; i++) bindNewbornFieldSync('ob', i);
    };
    { const oc = document.getElementById('of_count'); if (oc) oc.addEventListener('input', renderOfRows); }
    document.getElementById('of_save').addEventListener('click', saveHandler(async () => {
      const n = parseInt(val('of_count'), 10) || 0; if (n <= 0) { showSaveError('أدخل عدد المواليد أولاً — بيانات النموذج باقية'); return; }
      const pen = penValue('of_pen', mother.type);
      const base = { type: mother.type, pen_id: pen, source: 'born', status: 'present', mother_id: mother.id, father_name: MrahiLogic.normalizeFatherName(val('of_father')), notes: '' };
      // العدد > 1: لكل مولود حقوله الكاملة المستقلّة
      if (n > 1) {
        { const cands = Array.from({ length: n }, (_, i) => { const k = val('ob_kind_' + (i + 1)) || 'number'; return { idkind: k, code: ['number', 'tag', 'chip', 'name'].includes(k) ? val('ob_code_' + (i + 1)).trim() : '', tag_color: ['number', 'tag', 'color'].includes(k) ? val('ob_tagcolor_' + (i + 1)) : '', tag_shape: ['number', 'tag', 'color'].includes(k) ? val('ob_tagshape_' + (i + 1)) : '', tag_place: ['number', 'tag', 'color'].includes(k) ? val('ob_tagplace_' + (i + 1)) : '' }; });
          if (codeColorBlocked(cands, null)) return; }
        const ovM = await confirmBirthInterval(mother, val('ob_birth_1') || val('of_birth') || todayStr());
        if (ovM === null) { clearSaveBusy(); return; }
        const savedM = [];
        const ok = await guard(async () => {
          for (let i = 1; i <= n; i++) {
            const o = Object.assign({}, base);
            o.client_token = formSaveToken('of_save', 'nb' + i);
            if (ovM) o.birth_interval_override = ovM;
            o.idkind = val('ob_kind_' + i) || 'number';
            o.sex = val('ob_sex_' + i) || 'female';
            Object.assign(o, MrahiLogic.purposeFields(o.sex, val('ob_purpose_' + i)));
            o.code = val('ob_code_' + i).trim();
            o.name = val('ob_name_' + i).trim();
            o.tag_color = val('ob_tagcolor_' + i);
            o.tag_shape = val('ob_tagshape_' + i);
            o.tag_place = val('ob_tagplace_' + i);
            o.code_date = val('ob_codedate_' + i) || todayStr();
            o.birth = val('ob_birth_' + i) || null;
            o.color = val('ob_color_' + i).trim();
            if (!['number', 'tag', 'chip', 'name'].includes(o.idkind)) o.code = ''; if (!o.code) o.code_date = null;
            if (o.idkind === 'tag') o.tag_color = ''; if (!['number', 'tag', 'color'].includes(o.idkind)) { o.tag_color = ''; o.tag_shape = ''; o.tag_place = ''; o.code_date = null; }
            try { savedM.push(await dbInsert('animals', o)); }
            catch (e) { throw new Error(`حُفظ ${savedM.length} من ${n} مولوداً ثم تعذر الباقي: ${e.message || e}`); }
          }
          await closeMotherMonitoringPregnancy(mother.id);
        });
        if (ok) { lastPen = pen; try { localStorage.setItem('mrahi_last_pen', pen == null ? '' : String(pen)); } catch (e) {} finishSave(`تم حفظ ${savedM.length} مولوداً ✅`, () => { closeModal(); exitToAnimal(mother.id); }, () => refreshKeys(['animals', 'births', 'pregnancies'])); }
        return;
      }
      // مولود واحد: الحقول المشتركة + خيار الترقيم
      let codes;
      if (omode === 'num') {
        const startRaw = val('of_start').trim();
        if (startRaw === '') { toast('اكتب بداية الترقيم، أو اختر «بدون ترقيم»'); clearSaveBusy(); return; }
        codes = genSeq(val('of_prefix'), startRaw, n);
        if (codeColorBlocked(codes.map(code => ({ code, tag_color: val('of_tagcolor'), tag_shape: val('of_tagshape') })), null)) return;
      } else {
        codes = new Array(n).fill('');   // بدون ترقيم
      }
      const ovS = await confirmBirthInterval(mother, val('of_birth') || todayStr());
      if (ovS === null) { clearSaveBusy(); return; }
      const sex = val('of_sex');
      const single = Object.assign({}, base, { sex, ...MrahiLogic.purposeFields(sex, val('of_purpose')), color: '', birth: (val('of_birth') || '').replace(/\//g, '-') || null });
      const savedS = [];
      const ok = await guard(async () => { for (let ci = 0; ci < codes.length; ci++) { const code = codes[ci];
        savedS.push(await dbInsert('animals', { ...single, client_token: formSaveToken('of_save', 'one' + ci), birth_interval_override: ovS || '', idkind: idkindFor(code), code, name: '', tag_color: code ? val('of_tagcolor') : '', tag_shape: code ? val('of_tagshape') : '', tag_place: code ? val('of_tagplace') : '', code_date: code ? (val('of_codedate') || todayStr()) : null })); }
        await closeMotherMonitoringPregnancy(mother.id); });
      if (ok) { lastPen = pen; try { localStorage.setItem('mrahi_last_pen', pen == null ? '' : String(pen)); } catch (e) {} finishSave(`تم حفظ ${savedS.length} مولوداً ✅`, () => { closeModal(); exitToAnimal(savedS.length === 1 ? savedS[0].id : mother.id); }, () => refreshKeys(['animals', 'births', 'pregnancies'])); }
    }));
  });
}

/* ===== التلقيح والحمل ===== */
function screenMating(arg) {
  if (!can('breeding', 'edit')) { view().innerHTML = noPerm(); return; }
  const animalId = parseInt(arg, 10) || 0;
  const females = MrahiLogic.presentAnimals(C.animals).filter(a => a.sex === 'female' && inHerdCount(a));
  const preset = animalId ? animalById(animalId) : null;
  view().innerHTML = `<div class="card"><h3>سجل التلقيح</h3>
    ${preset ? row('البهيمة', display(preset)) : fAnimalSelect('البهيمة (الأم)', 'm_animal', 0, females, '— اختر —', true)}
    ${fInput('تاريخ التلقيح', 'm_date', todayStr(), 'date')}
    ${sireSelectHtml('m_sireSel', null, preset ? preset.type : null)}
    ${fInput('رقم الفحل', 'm_sireCode', '')}
    ${fInput('اسم الفحل', 'm_sireName', '')}
    ${fTextarea('ملاحظات', 'm_notes', '')}
    <div class="check"><input type="checkbox" id="m_preg" checked><label for="m_preg" style="margin:0">بدء متابعة الحمل (يحسب الولادة المتوقعة تلقائياً)</label></div>
    <div class="hint" id="m_hint"></div>
    <button class="btn" id="m_save">حفظ</button></div>`;
  const hint = document.getElementById('m_hint');
  const upd = () => { const a = preset || animalById(parseInt(val('m_animal'), 10)); const d = val('m_date'); hint.textContent = (a && d) ? `مدة الحمل: ${gestOf(a.type)} يوم → الولادة ${fmtDate(addDays(d, gestOf(a.type)))}` : ''; };
  ['m_date', 'm_animal'].forEach(i => { const el = document.getElementById(i); if (el) el.addEventListener('change', upd); });
  upd();
  bindSireSelect('m_sireSel', 'm_sireCode', 'm_sireName');
  // الفحل من نفس نوع الأم المختارة فقط: قبل اختيار الأم لا قائمة، وعند تغييرها تُبنى القائمة بنوعها ويُمسح فحل سابق
  { const ma = document.getElementById('m_animal'); if (ma) ma.addEventListener('change', () => {
      const mom = animalById(parseInt(val('m_animal'), 10));
      setVal('m_sireCode', ''); setVal('m_sireName', '');
      rebuildSireSelect('m_sireSel', mom ? mom.type : null, null, () => bindSireSelect('m_sireSel', 'm_sireCode', 'm_sireName'));
    }); }
  document.getElementById('m_save').addEventListener('click', saveHandler(async () => {
    const a = preset || animalById(parseInt(val('m_animal'), 10)); const d = val('m_date');
    if (!a) { toast('اختر البهيمة'); clearSaveBusy(); return; } if (isExited(a)) { toast('بهيمة خارجة من الحظيرة — سجلها في الأرشيف، لا تلقيح جديد'); clearSaveBusy(); return; } if (a.sex !== 'female' || !inHerdCount(a)) { toast('التلقيح للأنثى البالغة بالحظيرة فقط — هذه غير محتسَبة/تابعة لأمها'); clearSaveBusy(); return; } if (!d) { toast('أدخل التاريخ'); clearSaveBusy(); return; }
    const wantsPreg = document.getElementById('m_preg').checked;
    // إن كان لديها حمل تحت المتابعة من تلقيح سابق ونريد بدء متابعة جديدة: نسأل قبل إنهاء القديم (لا يبقى تلقيحان نشطان معاً)
    const activePreg = wantsPreg ? C.pregnancies.filter(p => p.animal_id === a.id && p.status === 'monitoring').sort((x, y) => y.id - x.id)[0] : null;
    if (activePreg && !await confirm2(`لدى ${displayText(a)} حمل تحت المتابعة من تلقيح ${fmtDate(activePreg.mating_date)} — إنهاؤه (لم يثبت) وبدء متابعة التلقيح الجديد؟`)) return;
    const ok = await guard(async () => {
      if (activePreg) await dbUpdate('pregnancies', activePreg.id, { status: 'not_confirmed' }, true);   // جزء من بدء تلقيح جديد (إضافة) — لا يُقفل
      const matingRow = await dbInsert('matings', { client_token: formSaveToken('m_save', 'mating'), animal_id: a.id, date: d, sire_code: val('m_sireCode').trim(), sire_name: val('m_sireName').trim(), notes: val('m_notes').trim() });
      if (wantsPreg) { const g = gestOf(a.type); await dbInsert('pregnancies', { client_token: formSaveToken('m_save', 'preg'), animal_id: a.id, mating_id: matingRow.id, mating_date: d, gest: g, expected: addDays(d, g), status: 'monitoring', notes: val('m_notes').trim() }); }
    });
    if (ok) finishSave('تم الحفظ ✅', goBack, () => refreshKeys(['matings', 'pregnancies']));
  }));
}
// تعديل سجل تلقيح موجود — إن كان مرتبطاً بحمل تحت المتابعة يُحدَّث موعد ولادته تلقائياً من التاريخ الجديد
function matingEditModal(m) {
  const linkedPreg = C.pregnancies.find(p => p.mating_id === m.id && p.status === 'monitoring');
  const allLinkedPregs = C.pregnancies.filter(p => p.mating_id === m.id);
  const matedAnimal = animalById(m.animal_id);
  openModal('تعديل التلقيح', `
    ${fInput('تاريخ التلقيح', 'me_date', m.date, 'date')}
    ${sireSelectHtml('me_sireSel', null, matedAnimal ? matedAnimal.type : null)}
    ${fInput('رقم الفحل', 'me_sireCode', m.sire_code)}
    ${fInput('اسم الفحل', 'me_sireName', m.sire_name)}
    ${fTextarea('ملاحظات', 'me_notes', m.notes)}
    <button class="btn" id="me_save">حفظ التعديل</button>
    <button class="btn danger" id="me_del" style="margin-top:8px">🗑️ حذف التلقيح نهائياً</button>`, () => {
    bindSireSelect('me_sireSel', 'me_sireCode', 'me_sireName');
    document.getElementById('me_save').addEventListener('click', saveHandler(async () => {
      const d = val('me_date'); if (!d) { toast('أدخل التاريخ'); return; }
      const msg = linkedPreg
        ? `⚠️ هذا التلقيح مرتبط بحمل تحت المتابعة — سيُحدَّث موعد الولادة المتوقّعة تلقائياً حسب التاريخ الجديد. متابعة التعديل؟`
        : `⚠️ تعديل بيانات هذا التلقيح؟ سيتغيّر السجل التاريخي المحفوظ.`;
      if (!await confirm2(msg, { danger: true })) return;
      const ok = await guard(async () => {
        await dbUpdate('matings', m.id, { date: d, sire_code: val('me_sireCode').trim(), sire_name: val('me_sireName').trim(), notes: val('me_notes').trim() });
        if (linkedPreg) await dbUpdate('pregnancies', linkedPreg.id, { mating_date: d, expected: addDays(d, linkedPreg.gest) });
      });
      if (ok) finishSave('تم الحفظ ✅', () => { closeModal(); exitToAnimal(m.animal_id); }, () => refreshKeys(['matings', 'pregnancies']));
    }));
    document.getElementById('me_del').addEventListener('click', async () => {
      const warnPreg = allLinkedPregs.length ? `\n⚠️ سيُحذف معه ${allLinkedPregs.length === 1 ? 'سجل الحمل المرتبط به' : allLinkedPregs.length + ' سجلات الحمل المرتبطة به'} أيضاً.` : '';
      if (!await confirm2(`🗑️ حذف هذا التلقيح نهائياً من هنا؟ سينتقل إلى سلة المحذوفات (يمكن استعادته منها خلال ٣٠ يوماً).${warnPreg}`, { danger: true })) return;
      const ok = await guard(async () => {
        for (const p of allLinkedPregs) await dbDelete('pregnancies', p.id);
        await dbDelete('matings', m.id);
      });
      if (ok) { closeModal(); toast('تم حذف التلقيح نهائياً'); await loadAll(); screenAnimalDetail(String(m.animal_id)); }
    });
  });
}
// تعديل سجل حمل موجود (تصحيح تاريخ/مدة/ملاحظات) — لا يُغيّر الحالة، تلك عبر الأزرار المخصّصة
function pregEditModal(p) {
  openModal('تعديل بيانات الحمل', `
    ${fInput('تاريخ التلقيح', 'pe_date', p.mating_date, 'date')}
    ${fInput('مدة الحمل (يوم)', 'pe_gest', p.gest, 'number', 'min="1" inputmode="numeric"')}
    ${fInput('الولادة المتوقّعة', 'pe_exp', p.expected, 'date')}
    ${fTextarea('ملاحظات', 'pe_notes', p.notes)}
    <button class="btn" id="pe_save">حفظ التعديل</button>
    <button class="btn danger" id="pe_del" style="margin-top:8px">🗑️ حذف سجل الحمل نهائياً</button>`, () => {
    document.getElementById('pe_save').addEventListener('click', saveHandler(async () => {
      const gest = parseInt(val('pe_gest'), 10) || p.gest;
      if (!await confirm2('⚠️ تعديل بيانات هذا الحمل؟ ستتغيّر حسابات موعد الولادة المتعلّقة به.', { danger: true })) return;
      const ok = await guard(async () => { await dbUpdate('pregnancies', p.id, { mating_date: val('pe_date') || null, gest, expected: val('pe_exp') || null, notes: val('pe_notes').trim() }); });
      if (ok) finishSave('تم الحفظ ✅', () => { closeModal(); if (parseHash().name === 'pregnancies') screenPregnancies(); else exitToAnimal(p.animal_id); }, () => refreshKeys(['pregnancies']));
    }));
    document.getElementById('pe_del').addEventListener('click', async () => {
      if (!await confirm2('🗑️ حذف سجل الحمل هذا نهائياً من هنا؟ سينتقل إلى سلة المحذوفات (يمكن استعادته منها خلال ٣٠ يوماً). سجل التلقيح المرتبط به يبقى كما هو.', { danger: true })) return;
      const ok = await guard(async () => { await dbDelete('pregnancies', p.id); });
      if (ok) { closeModal(); toast('تم حذف سجل الحمل نهائياً'); await loadAll(); (parseHash().name === 'pregnancies' ? screenPregnancies() : screenAnimalDetail(String(p.animal_id))); }
    });
  });
}
// جدول الحوامل: الرقم • مدة الحمل (يوم) • الولادة التقريبية • المتبقّي
function pregTable(monitoring) {
  if (!monitoring.length) return '';
  const rows = monitoring.map(p => {
    const a = animalById(p.animal_id);
    const age = p.mating_date ? Math.max(0, -daysUntil(p.mating_date)) : null;   // عمر الحمل الحالي
    const left = daysUntil(p.expected);
    const leftTxt = left == null ? '—' : (left >= 0 ? left + ' يوم' : 'متأخّر ' + (-left));
    return `<tr data-aid="${a ? a.id : ''}" style="cursor:pointer">
      <td>${a ? display(a) : '—'}${p.confirmed ? ' 🔊' : ''}</td>
      <td style="text-align:center">${age != null ? age : p.gest}</td>
      <td style="text-align:center">${fmtDate(p.expected)}</td>
      <td style="text-align:center">${leftTxt}</td></tr>`;
  }).join('');
  return `<div class="card"><h3>📋 جدول الحوامل (${monitoring.length})</h3>
    <div style="overflow-x:auto"><table class="ptable">
      <thead><tr><th>البهيمة</th><th>عمر الحمل (يوم)</th><th>الولادة التقريبية</th><th>المتبقّي</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
    <div class="muted" style="font-size:.8rem;margin-top:6px">🔊 = مؤكّد بالسونار • عمر الحمل يتحدّث يومياً • الولادة = التلقيح/السونار + مدة النوع</div></div>`;
}
function screenPregnancies() {
  if (!can('breeding', 'view')) { view().innerHTML = noPerm(); return; }
  const list = C.pregnancies.slice().sort((a, b) => (a.expected || '').localeCompare(b.expected || ''));
  const monitoring = list.filter(p => p.status === 'monitoring' && presentAnimal(p.animal_id)); // الخارج لا حمل قادم له
  // الحمل المُنتهي بولادة أو إجهاض حالة مُغلقة نهائياً — لا داعي بقاؤه في شاشة المتابعة (سجلّه يبقى في تبويب «🤰 الإنجاب» بملف البهيمة نفسها)
  const active = list.filter(p => p.status !== 'born' && p.status !== 'aborted' && presentAnimal(p.animal_id));
  const cards = active.map(p => {
    const a = animalById(p.animal_id);
    const sonarRow = p.confirmed ? row('🔊 فحص السونار', '✅ حامل — ' + fmtDate(p.sonar_date))
      : (p.sonar_date && p.status === 'not_confirmed' ? row('🔊 فحص السونار', 'فارغة — ' + fmtDate(p.sonar_date)) : '');
    const actions = can('breeding', 'edit') ? `<div class="btn-row" style="margin-top:8px">
        ${p.status === 'monitoring' ? `<button class="btn sm" data-birth="${p.id}">تسجيل ولادة</button>
        <button class="btn sm outline" data-sonar="${p.id}">🔊 فحص بالسونار</button>
        <button class="btn sm danger" data-abort="${p.id}">🩸 إجهاض</button>
        <button class="btn sm outline" data-nope="${p.id}">لم يثبت</button>` : ''}
        <button class="btn sm outline" data-pgedit="${p.id}">✎ تعديل</button></div>` : '';
    const age = p.mating_date ? Math.max(0, -daysUntil(p.mating_date)) : null;
    const abortRow = p.status === 'aborted' ? row('🩸 الإجهاض', (p.abort_gest_days != null ? 'عمر الحمل عند الإجهاض ' + p.abort_gest_days + ' يوم' : 'مسجّل') + (p.abort_cause ? ' • السبب: ' + esc(p.abort_cause) : ' • بلا سبب مسجّل')) : '';
    const infoRows = p.status === 'aborted' ? abortRow : row('عمر الحمل الحالي', (age != null ? age : '—') + ' يوم') + row('مدة حمل النوع', p.gest + ' يوم') + row('الولادة التقريبية', fmtDate(p.expected));
    return `<div class="card"><h3>${display(a)}</h3>${infoRows}${row('الحالة', arOf(PREG, p.status))}${sonarRow}${actions}</div>`;
  }).join('');
  const startBtn = can('breeding', 'edit') ? '<button class="btn" id="startPreg" style="margin:0 0 8px">🔊 متابعة الحمل بالسونار (إدخال/تعديل)</button>' : '';
  const bulkBtn = (monitoring.length && can('breeding', 'edit')) ? '<button class="btn outline" id="bulkSonar" style="margin:0 0 10px">🔊 فحص جماعي بالسونار</button>' : '';
  const bodyHtml = active.length ? (pregTable(monitoring) + cards) : '<div class="center-empty">لا توجد حالات حمل جارية — ابدأ متابعة حمل بالزر أعلاه.</div>';
  view().innerHTML = startBtn + bulkBtn + bodyHtml;
  { const sp = document.getElementById('startPreg'); if (sp) sp.addEventListener('click', startPregBulkModal); }
  { const bs = document.getElementById('bulkSonar'); if (bs) bs.addEventListener('click', bulkSonarModal); }
  view().querySelectorAll('.ptable tr[data-aid]').forEach(tr => { if (tr.dataset.aid) tr.addEventListener('click', () => openAnimalCard(tr.dataset.aid)); });
  view().querySelectorAll('[data-nope]').forEach(b => b.addEventListener('click', async () => {
    const ok = await guard(async () => { await dbUpdate('pregnancies', parseInt(b.dataset.nope, 10), { status: 'not_confirmed' }, true); });   // تسجيل نتيجة (إضافة) — لا يُقفل
    if (ok) { await loadAll(); screenPregnancies(); }
  }));
  view().querySelectorAll('[data-sonar]').forEach(b => b.addEventListener('click', () => sonarModal(C.pregnancies.find(x => x.id === parseInt(b.dataset.sonar, 10)))));
  view().querySelectorAll('[data-pgedit]').forEach(b => b.addEventListener('click', () => { const p = C.pregnancies.find(x => x.id === parseInt(b.dataset.pgedit, 10)); if (p) pregEditModal(p); }));
  view().querySelectorAll('[data-abort]').forEach(b => b.addEventListener('click', () => abortModal(C.pregnancies.find(x => x.id === parseInt(b.dataset.abort, 10)))));
  view().querySelectorAll('[data-birth]').forEach(b => b.addEventListener('click', () => openBirthModal(C.pregnancies.find(x => x.id === parseInt(b.dataset.birth, 10)))));
}
// بدء/تعديل متابعة حمل بالسونار — حفظ تلقائي فور كتابة عمر الحمل.
// مرشّحات: النوع والحظيرة. الأرقام تصاعدياً. كل صف: الرقم + عمر الحمل + الولادة المتوقّعة.
function startPregBulkModal() {
  const all = C.animals.filter(a => a.status === 'present' && a.sex === 'female' && (inHerdCount(a) || C.pregnancies.some(p => p.animal_id === a.id && p.status === 'monitoring')));
  if (!all.length) { toast('لا توجد إناث في الحظيرة'); return; }
  const pens = [...new Set(all.map(a => a.pen_id).filter(id => id != null))].map(id => penById(id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const typesUsed = TYPES.filter(t => all.some(a => a.type === t.k));
  let typeF = '', penF = '';
  const cnum = (a) => { const n = codeNumOf(a); return n == null ? 1e15 : n; };
  const monOf = (id) => C.pregnancies.find(p => p.animal_id === id && p.status === 'monitoring');
  const curAge = (p) => (p && p.mating_date) ? Math.max(0, -daysUntil(p.mating_date)) : null;
  const examinedCount = () => all.filter(a => monOf(a.id)).length;
  const updCount = () => { const el = document.getElementById('pp_done_count'); if (el) el.textContent = `فُحِص: ${examinedCount()} من ${all.length}`; };
  const markSaved = (a, exp) => {
    const row = document.querySelector(`#pp_list .bulk-row[data-id="${a.id}"]`); if (row) { row.style.background = 'color-mix(in srgb, var(--green) 12%, transparent)'; row.style.borderRadius = '8px'; }
    const e = document.querySelector(`[data-exp="${a.id}"]`); if (e) e.textContent = '✅ 📅 ' + fmtDate(exp);
  };
  const rowHtml = (a) => {
    const p = monOf(a.id); const age = curAge(p);
    return `<div class="bulk-row" data-id="${a.id}" data-pen="${a.pen_id != null ? a.pen_id : ''}" data-type="${a.type}" style="gap:10px${p ? ';background:color-mix(in srgb, var(--green) 12%, transparent);border-radius:8px' : ''}">
      <span style="flex:1;font-weight:700">${display(a)}</span>
      <input data-age="${a.id}" type="number" inputmode="numeric" min="1" placeholder="العمر" value="${age != null ? age : ''}" style="width:92px;padding:12px 6px;border:2px solid var(--green);border-radius:8px;text-align:center;font-size:1.05rem;font-weight:700">
      <span class="muted" data-exp="${a.id}" style="font-size:.76rem;min-width:88px;text-align:left">${p ? '✅ 📅 ' + fmtDate(p.expected) : ''}</span></div>`;
  };
  const applyFilter = () => { const t = asciiDigits(document.getElementById('pp_search').value || '').trim().toLowerCase(); document.querySelectorAll('#pp_list .bulk-row').forEach(r => { const ok = (!typeF || r.dataset.type === typeF) && (!penF || r.dataset.pen === penF) && (!t || r.textContent.toLowerCase().includes(t)); r.style.display = ok ? '' : 'none'; }); };
  const saveAge = async (a, raw) => {
    const age = parseInt(raw, 10) || 0; if (age <= 0) return;     // فارغ ⇒ لا تغيير
    const date = val('pp_date') || todayStr(); const g = gestOf(a.type);
    const conception = addDays(date, -age); const exp = addDays(conception, g);
    const p = monOf(a.id);
    const ok = await guard(async () => {
      if (p) { await dbUpdate('pregnancies', p.id, { mating_date: conception, gest: g, expected: exp, sonar_date: date, confirmed: true, notes: 'سونار — عمر الحمل ' + age + ' يوم' }, true); if (currentMember().role !== 'shepherd') Object.assign(p, { mating_date: conception, gest: g, expected: exp, sonar_date: date, confirmed: true }); }   // تسجيل فحص سونار (إضافة) — لا يُقفل
      else { const rec = await dbInsert('pregnancies', { animal_id: a.id, mating_date: conception, gest: g, expected: exp, status: 'monitoring', confirmed: true, sonar_date: date, notes: 'سونار — عمر الحمل ' + age + ' يوم' }); if (rec && !rec._pending) C.pregnancies.push(rec); }
    });
    if (ok && currentMember().role !== 'shepherd') { markSaved(a, exp); updCount(); } else if (ok) toast('أُرسل فحص السونار لاعتماد المشرف أو المالك');
  };
  const renderList = () => {
    const list = document.getElementById('pp_list'); if (!list) return;
    list.innerHTML = all.slice().sort((a, b) => cnum(a) - cnum(b) || a.id - b.id).map(rowHtml).join('');   // تصاعدي
    list.querySelectorAll('[data-age]').forEach(el => {
      const a = animalById(parseInt(el.dataset.age, 10));
      el.addEventListener('change', () => saveAge(a, asciiDigits(el.value)));
      el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const vis = [...list.querySelectorAll('[data-age]')].filter(x => x.offsetParent !== null); const i = vis.indexOf(el); if (vis[i + 1]) vis[i + 1].focus(); else el.blur(); } });
    });
    applyFilter(); updCount();
  };
  const typeChips = typesUsed.length > 1 ? `النوع: <div class="chips"><span class="chip active" data-typef="">الكل</span>${typesUsed.map(t => `<span class="chip" data-typef="${t.k}">${t.ar}</span>`).join('')}</div>` : '';
  const penChips = pens.length > 1 ? `🏠 <div class="chips"><span class="chip active" data-penf="">الكل</span>${pens.map(p => `<span class="chip" data-penf="${p.id}">${esc(p.name)}</span>`).join('')}</div>` : '';
  openModal('🔊 متابعة الحمل بالسونار', `
    ${fInput('تاريخ السونار', 'pp_date', todayStr(), 'date')}
    ${typeChips}
    ${penChips}
    ${fInput('🔍 بحث (رقم)', 'pp_search', '')}
    <div style="display:flex;justify-content:space-between;align-items:center;margin:2px 0">
      <span class="muted" style="font-size:.78rem">اكتب «عمر الحمل» بالأيام أمام الرقم — يُحفظ تلقائياً.</span>
      <span class="badge" id="pp_done_count">فُحِص: 0</span></div>
    <div class="muted" style="font-size:.76rem;margin-bottom:6px">💡 بالأشهر: ${GEST_AGE_MONTHS.map(m => gestAgeLabel(m) + '=' + Math.round(m * 30)).join(' • ')}</div>
    <div style="max-height:44vh;overflow:auto" id="pp_list"></div>
    <button class="btn" id="pp_done" style="margin-top:8px">✓ تم — عرض الجدول</button>`, () => {
    document.querySelectorAll('[data-typef]').forEach(c => c.addEventListener('click', () => { typeF = c.dataset.typef; document.querySelectorAll('[data-typef]').forEach(x => x.classList.toggle('active', x.dataset.typef === typeF)); applyFilter(); }));
    document.querySelectorAll('[data-penf]').forEach(c => c.addEventListener('click', () => { penF = c.dataset.penf; document.querySelectorAll('[data-penf]').forEach(x => x.classList.toggle('active', x.dataset.penf === penF)); applyFilter(); }));
    document.getElementById('pp_search').addEventListener('input', applyFilter);
    document.getElementById('pp_done').addEventListener('click', () => { closeModal(); screenPregnancies(); });
    renderList();
  });
}
// فحص حمل بالسونار من سجل البهيمة: يبدأ حملاً جديداً (مؤكّداً) أو يؤكّد/ينفي القائم
function animalSonarModal(a) {
  const existing = C.pregnancies.find(p => p.animal_id === a.id && p.status === 'monitoring');
  const g = gestOf(a.type);
  const defExp = existing && existing.expected ? existing.expected : addDays(todayStr(), g);
  const existingAgeDays = existing && existing.mating_date ? Math.max(0, -daysUntil(existing.mating_date)) : '';
  openModal('🔊 فحص حمل بالسونار — ' + displayText(a), `
    ${fSelect('النتيجة', 'as_res', [{ k: 'pregnant', ar: 'حامل ✅' }, { k: 'empty', ar: 'فارغة' }], 'pregnant')}
    ${fInput('تاريخ الفحص', 'as_date', todayStr(), 'date')}
    <div id="as_ageBox">
      <div class="field"><label>عمر الحمل الآن (يملأ الولادة المتوقّعة تلقائياً)</label><select id="as_ageSel" class="field-lg">${gestAgeOptionsHtml()}</select></div>
      ${fInput('أو بالأيام بالضبط (اختياري)', 'as_ageDays', existingAgeDays, 'number', 'min="1" inputmode="numeric" class="field-lg"')}
      ${fInput('الولادة المتوقّعة', 'as_exp', defExp, 'date')}
    </div>
    <button class="btn" id="as_save" style="margin-top:6px">حفظ الفحص</button>`, () => {
    const fillFromAge = (days) => {
      if (!days || days <= 0) return;
      const date = val('as_date') || todayStr();
      setVal('as_exp', addDays(addDays(date, -days), g));
    };
    { const s = document.getElementById('as_ageSel'); if (s) s.addEventListener('change', () => { const d = parseInt(val('as_ageSel'), 10); if (d) { setVal('as_ageDays', String(d)); fillFromAge(d); } }); }
    { const d1 = document.getElementById('as_ageDays'); if (d1) d1.addEventListener('input', () => { const d = parseInt(val('as_ageDays'), 10); if (d) fillFromAge(d); }); }
    { const d2 = document.getElementById('as_date'); if (d2) d2.addEventListener('change', () => { const d = parseInt(val('as_ageDays'), 10); if (d) fillFromAge(d); }); }
    // «فارغة» لا تحتاج عمر حمل ولا ولادة متوقّعة
    const syncResult = () => { const box = document.getElementById('as_ageBox'); if (box) box.style.display = val('as_res') === 'pregnant' ? '' : 'none'; };
    { const r = document.getElementById('as_res'); if (r) { r.addEventListener('change', syncResult); syncResult(); } }
    document.getElementById('as_save').addEventListener('click', saveHandler(async () => {
      const res = val('as_res'), date = val('as_date') || todayStr(), exp = val('as_exp') || null;
      const ok = await guard(async () => {
        if (res === 'pregnant') {
          if (existing) await dbUpdate('pregnancies', existing.id, { confirmed: true, sonar_date: date, expected: exp || existing.expected, status: 'monitoring' }, true);   // تسجيل فحص سونار (إضافة) — لا يُقفل
          else await dbInsert('pregnancies', { animal_id: a.id, mating_date: null, gest: g, expected: exp || addDays(date, g), status: 'monitoring', confirmed: true, sonar_date: date, notes: 'فحص سونار' });
        } else if (existing) {
          await dbUpdate('pregnancies', existing.id, { confirmed: false, sonar_date: date, status: 'not_confirmed' }, true);   // تسجيل فحص سونار (إضافة) — لا يُقفل
        }
      });
      if (ok) { closeModal(); toast(res === 'pregnant' ? 'تم تأكيد الحمل بالسونار ✅' : 'سُجّل: فارغة'); await loadAll(); screenAnimalDetail(String(a.id)); }
    }));
  });
}
// فحص الحمل بالسونار: حامل ⇒ تأكيد ومتابعة، فارغة ⇒ لم يثبت
function sonarModal(preg) {
  if (!preg) return;
  const mother = animalById(preg.animal_id);
  openModal('🔊 فحص الحمل بالسونار — ' + displayText(mother), `
    ${fInput('تاريخ الفحص', 's_date', todayStr(), 'date')}
    ${fSelect('النتيجة', 's_res', [{ k: 'pregnant', ar: 'حامل ✅' }, { k: 'empty', ar: 'فارغة (لم يثبت)' }], 'pregnant')}
    <button class="btn" id="s_save" style="margin-top:6px">حفظ الفحص</button>`, () => {
    document.getElementById('s_save').addEventListener('click', saveHandler(async () => {
      const date = val('s_date') || todayStr(), res = val('s_res');
      const patch = res === 'pregnant' ? { confirmed: true, sonar_date: date, status: 'monitoring' } : { confirmed: false, sonar_date: date, status: 'not_confirmed' };
      const ok = await guard(async () => { await dbUpdate('pregnancies', preg.id, patch, true); });   // تسجيل فحص سونار (إضافة) — لا يُقفل
      if (ok) { closeModal(); toast(res === 'pregnant' ? 'تم تأكيد الحمل بالسونار ✅' : 'سُجّل: لم يثبت الحمل'); await loadAll(); screenPregnancies(); }
    }));
  });
}
// فحص سونار جماعي: علّم «الفارغة» فقط، والبقية حامل مؤكّد — بتاريخ واحد
function bulkSonarModal() {
  const mon = C.pregnancies.filter(p => p.status === 'monitoring' && presentAnimal(p.animal_id));
  if (!mon.length) { toast('لا توجد حالات تحت المتابعة'); return; }
  const rows = mon.map(p => { const a = animalById(p.animal_id); return `<label class="bulk-row"><input type="checkbox" data-empty="${p.id}"><span>${a ? display(a) : '—'} <span class="muted">${p.expected ? 'متوقّع ' + fmtDate(p.expected) : ''}</span></span></label>`; }).join('');
  openModal('🔊 فحص جماعي بالسونار', `
    ${fInput('تاريخ الفحص', 'bs_date', todayStr(), 'date')}
    <div class="muted" style="font-size:.85rem;margin:6px 0">علّم «الفارغة» فقط — والبقية تُعتبر حاملاً مؤكّداً.</div>
    <div style="max-height:46vh;overflow:auto">${rows}</div>
    <button class="btn" id="bs_save" style="margin-top:8px">حفظ الفحص للكل</button>`, () => {
    document.getElementById('bs_save').addEventListener('click', saveHandler(async () => {
      const date = val('bs_date') || todayStr();
      const empties = new Set([...document.querySelectorAll('[data-empty]:checked')].map(c => parseInt(c.dataset.empty, 10)));
      if (!await confirm2(`تأكيد فحص ${mon.length} حالة؟ (${empties.size} فارغة، ${mon.length - empties.size} حامل)`)) return;
      const ok = await guard(async () => {
        for (const p of mon) {
          if (empties.has(p.id)) await dbUpdate('pregnancies', p.id, { confirmed: false, sonar_date: date, status: 'not_confirmed' }, true);   // فحص سونار (إضافة) — لا يُقفل
          else await dbUpdate('pregnancies', p.id, { confirmed: true, sonar_date: date, status: 'monitoring' }, true);
        }
      });
      if (ok) { closeModal(); toast('تم حفظ الفحص الجماعي'); await loadAll(); screenPregnancies(); }
    }));
  });
}
// تسجيل ولادة أسرع: عدّة مواليد (توائم) بترقيم اختياري، مربوطة بالأم
function openBirthModal(preg) {
  const mother = animalById(preg.animal_id);
  // الفحل مسجَّل مسبقاً مع التلقيح المرتبط بهذا الحمل — لا داعٍ لتكرار اختياره هنا؛ يُؤخَذ تلقائياً منه.
  // فقط إن لم يكن هذا الحمل مرتبطاً بتلقيح مسجَّل (نادر — مثلاً حمل بدأ بالسونار مباشرة) تظهر قائمة الاختيار كبديل.
  const linkedMating = preg.mating_id ? C.matings.find(m => m.id === preg.mating_id) : null;
  const knownFather = linkedMating ? (linkedMating.sire_name || linkedMating.sire_code || '') : '';
  openModal('تسجيل ولادة — ' + displayText(mother), `
    ${fInput('عدد المواليد', 'b_count', '1', 'number', 'min="1" inputmode="numeric"')}
    ${fInput('تاريخ الولادة', 'b_date', todayStr(), 'date')}
    ${knownFather
      ? row('الأب / الفحل', esc(knownFather) + ' <span class="muted">(من سجل التلقيح — لتصحيحه عدّل التلقيح نفسه)</span>') + `<input type="hidden" id="b_father" value="${esc(knownFather)}">`
      : `${sireSelectHtml('b_sireSel', '— يختار الأب من داخل أو خارج الحظيرة، أو اترك فارغاً واكتب يدوياً —', mother ? mother.type : null)}
         ${fInput('الأب / الفحل (اسم أو رقم)', 'b_father', '')}`}
    <div id="bSingle"><div class="form-grid">
      ${fSelect('الجنس', 'b_sex', SEX, 'female')}
      ${fSelect('الغرض', 'b_purpose', purposeOptions('female'), '', '— غير محدّد —')}</div>
      <div class="chips"><span class="chip active" data-bom="none">⭕ بدون ترقيم</span><span class="chip" data-bom="num">🔢 بترقيم</span></div>
      <div id="bomNum" class="hidden"><div class="num-box"><div class="num-title">🏷️ الرقم والترقيم</div><div class="num-grid">
        ${fInput('بداية الترقيم', 'b_start', '', 'number', 'inputmode="numeric"')}
        ${fInput('بادئة (اختياري)', 'b_prefix', '')}
        ${tagColorField('لون الرقم', 'b_tagcolor', lastTagDefaults().tag_color)}
        ${tagShapeField('شكل الرقم/الوسم (صورة)', 'b_tagshape', lastTagDefaults().tag_shape, lastTagDefaults().tag_color)}
        ${fSelect('مكان الرقم', 'b_tagplace', TAG_PLACES, lastTagDefaults().tag_place, '— غير محدّد —')}
        ${fInput('تاريخ الترقيم', 'b_codedate', todayStr(), 'date')}
        </div><div id="b_hint" class="muted" style="font-size:.82rem"></div></div></div>
    </div>
    <div id="bRows"></div>
    <div class="check"><input type="checkbox" id="b_create" checked><label for="b_create" style="margin:0">إضافة المواليد كبهائم جديدة (مربوطة بالأم)</label></div>
    ${fTextarea('ملاحظات', 'b_notes', '')}
    <button class="btn" id="b_save">حفظ الولادة</button>`, () => {
    let bom = 'none';
    bindSireSelectSingle('b_sireSel', 'b_father');
    const syncBPurpose = () => syncPurposeSelect('b_purpose', val('b_sex'));
    { const bs = document.getElementById('b_sex'); if (bs) bs.addEventListener('change', syncBPurpose); } syncBPurpose();
    document.querySelectorAll('[data-bom]').forEach(c => c.addEventListener('click', () => {
      bom = c.dataset.bom;
      document.querySelectorAll('[data-bom]').forEach(x => x.classList.toggle('active', x.dataset.bom === bom));
      document.getElementById('bomNum').classList.toggle('hidden', bom !== 'num');
      if (bom === 'num') { const s = suggestStart(''); const el = document.getElementById('b_start'); if (el && el.value.trim() === '' && s !== '') el.value = String(s); const h = document.getElementById('b_hint'); if (h) h.textContent = s !== '' ? `اقتراح يبدأ من ${s} (قابل للتعديل)` : 'اكتب البداية التي تريدها'; }
    }));
    // عند العدد > 1: تُفتح بطاقة كاملة مستقلّة لكل مولود (جنس/غرض/معرّف مختلف لكل واحد)
    const renderBRows = () => {
      const box = document.getElementById('bRows'); if (!box) return;
      const n = parseInt(val('b_count'), 10) || 0;
      const multi = n > 1;
      const single = document.getElementById('bSingle'); if (single) single.style.display = multi ? 'none' : '';
      if (!multi) { box.innerHTML = ''; return; }
      const defBirth = val('b_date') || todayStr();
      let html = '';
      for (let i = 1; i <= n; i++) html += newbornFieldsHtml('nb', i, 'female', defBirth);
      box.innerHTML = html;
      for (let i = 1; i <= n; i++) bindNewbornFieldSync('nb', i);
    };
    { const bc = document.getElementById('b_count'); if (bc) bc.addEventListener('input', renderBRows); }
    document.getElementById('b_save').addEventListener('click', saveHandler(async () => {
      const n = parseInt(val('b_count'), 10) || 0; if (n <= 0) { showSaveError('أدخل عدد المواليد أولاً — بيانات النموذج باقية'); return; }
      const date = val('b_date') || todayStr(), father = val('b_father').trim(), notes = val('b_notes').trim(), create = document.getElementById('b_create').checked;
      const base = { type: mother.type, pen_id: mother.pen_id != null ? mother.pen_id : null, source: 'born', status: 'present', mother_id: mother.id, father_name: father, notes };
      // العدد > 1: لكل مولود حقوله الكاملة المستقلّة (جنس/غرض/معرّف)
      if (n > 1) {
        if (create) { const cands = Array.from({ length: n }, (_, i) => { const k = val('nb_kind_' + (i + 1)) || 'number'; return { idkind: k, code: ['number', 'tag', 'chip', 'name'].includes(k) ? val('nb_code_' + (i + 1)).trim() : '', tag_color: ['number', 'tag', 'color'].includes(k) ? val('nb_tagcolor_' + (i + 1)) : '', tag_shape: ['number', 'tag', 'color'].includes(k) ? val('nb_tagshape_' + (i + 1)) : '', tag_place: ['number', 'tag', 'color'].includes(k) ? val('nb_tagplace_' + (i + 1)) : '' }; });
          if (codeColorBlocked(cands, null)) return; }
        const ovB = await confirmBirthInterval(mother, date);
        if (ovB === null) { clearSaveBusy(); return; }
        const savedB = [];
        const ok = await guard(async () => {
          for (let i = 1; i <= n; i++) {
            const sex = val('nb_sex_' + i) || 'female';
            const idkind = val('nb_kind_' + i) || 'number';
            const code = val('nb_code_' + i).trim();
            let offId = null;
            if (create) {
              const o = Object.assign({}, base, { idkind, code, name: val('nb_name_' + i).trim(), sex, ...MrahiLogic.purposeFields(sex, val('nb_purpose_' + i)), tag_color: val('nb_tagcolor_' + i), tag_shape: val('nb_tagshape_' + i), tag_place: val('nb_tagplace_' + i), code_date: val('nb_codedate_' + i) || todayStr(), birth: val('nb_birth_' + i) || date, color: val('nb_color_' + i).trim() });
              if (!['number', 'tag', 'chip', 'name'].includes(o.idkind)) o.code = ''; if (!o.code) o.code_date = null;
              if (o.idkind === 'tag') o.tag_color = ''; if (!['number', 'tag', 'color'].includes(o.idkind)) { o.tag_color = ''; o.tag_shape = ''; o.tag_place = ''; o.code_date = null; }
              o.client_token = formSaveToken('b_save', 'nb' + i); if (ovB) o.birth_interval_override = ovB;
              const created = await dbInsert('animals', o); offId = created.id; savedB.push(created);
            }
            await dbInsert('births', { mother_id: mother.id, offspring_id: offId, offspring_code: code, date, sex, father_name: father, notes, client_token: formSaveToken('b_save', 'birth' + i), birth_interval_override: ovB || '' });
          }
          await dbUpdate('pregnancies', preg.id, { status: 'born' }, true);   // تسجيل ولادة (إضافة) — لا يُقفل
        });
        if (ok) finishSave(`تم حفظ الولادة (${create ? savedB.length : n}) ✅`, () => { closeModal(); if (parseHash().name === 'pregnancies') screenPregnancies(); else exitToAnimal(preg.animal_id); }, () => refreshKeys(['animals', 'births', 'pregnancies']));
        return;
      }
      // مولود واحد: الحقول المشتركة (جنس/غرض) + خيار الترقيم
      const sex = val('b_sex');
      let codes;
      if (bom === 'num') { const sr = val('b_start').trim(); if (sr === '') { toast('اكتب بداية الترقيم أو اختر «بدون ترقيم»'); clearSaveBusy(); return; } codes = genSeq(val('b_prefix'), sr, n); }
      else codes = new Array(n).fill('');
      if (create && codeColorBlocked(codes.map(code => ({ code, tag_color: val('b_tagcolor'), tag_shape: val('b_tagshape') })), null)) return;
      const ovB1 = await confirmBirthInterval(mother, date);
      if (ovB1 === null) { clearSaveBusy(); return; }
      const savedB1 = [];
      const ok = await guard(async () => {
        for (let ci = 0; ci < codes.length; ci++) { const code = codes[ci];
          let offId = null;
          if (create) { const created = await dbInsert('animals', Object.assign({}, base, { client_token: formSaveToken('b_save', 'one' + ci), birth_interval_override: ovB1 || '', idkind: idkindFor(code), code, name: '', sex, ...MrahiLogic.purposeFields(sex, val('b_purpose')), color: '', birth: date, tag_color: code ? val('b_tagcolor') : '', tag_shape: code ? val('b_tagshape') : '', tag_place: code ? val('b_tagplace') : '', code_date: code ? (val('b_codedate') || todayStr()) : null })); offId = created.id; savedB1.push(created); }
          await dbInsert('births', { mother_id: mother.id, offspring_id: offId, offspring_code: code, date, sex, father_name: father, notes, client_token: formSaveToken('b_save', 'birthone' + ci), birth_interval_override: ovB1 || '' });
        }
        await dbUpdate('pregnancies', preg.id, { status: 'born' }, true);   // تسجيل ولادة (إضافة) — لا يُقفل
      });
      if (ok) finishSave(`تم حفظ الولادة (${create ? savedB1.length : n}) ✅`, () => { closeModal();
        if (create && savedB1.length === 1) exitToAnimal(savedB1[0].id);
        else if (parseHash().name === 'pregnancies') screenPregnancies(); else exitToAnimal(preg.animal_id); }, () => refreshKeys(['animals', 'births', 'pregnancies']));
    }));
  });
}
// تسجيل إجهاض — أرشيف فقط (لا يُحتسب مواليد)؛ يُحسب منه عمر الحمل عند الإجهاض
function abortModal(preg) {
  const mother = animalById(preg.animal_id);
  openModal('تسجيل إجهاض — ' + displayText(mother), `
    <div class="muted" style="font-size:.82rem;margin-bottom:6px">يُسجَّل للأرشيف فقط (لا يُحتسب مواليد) — لمعرفة عدد الإجهاضات وأسبابها. ويُحسب منه عمر الحمل عند الإجهاض.</div>
    ${fInput('سبب الإجهاض (اختياري)', 'ab_cause', '')}
    ${fInput('تاريخ الإجهاض', 'ab_date', todayStr(), 'date')}
    <button class="btn danger" id="ab_save">🩸 حفظ الإجهاض</button>`, () => {
    document.getElementById('ab_save').addEventListener('click', saveHandler(async () => {
      const date = val('ab_date') || todayStr();
      const gestDays = preg.mating_date ? Math.max(0, Math.round((new Date(date + 'T00:00:00') - new Date(preg.mating_date + 'T00:00:00')) / 86400000)) : null;
      const ok = await guard(async () => { await dbUpdate('pregnancies', preg.id, { status: 'aborted', abort_date: date, abort_cause: val('ab_cause').trim() || null, abort_gest_days: gestDays }, true); });   // تسجيل إجهاض (إضافة) — لا يُقفل
      if (ok) { closeModal(); toast('سُجّل الإجهاض'); await loadAll(); (parseHash().name === 'pregnancies' ? screenPregnancies() : screenAnimalDetail(String(preg.animal_id))); }
    }));
  });
}

/* ===== اختيار متعدد لأنواع البهائم (يُستخدم في أنواع التطعيم/العلاج) ===== */
function fSpecies(selected) {
  const sel = Array.isArray(selected) ? selected : [];
  return `<div class="field"><label>نوع البهيمة (اختيار متعدد — اتركه فارغاً = كل الأنواع)</label>
    <div class="chips" id="sp_box">${TYPES.map(t => `<span class="chip ${sel.includes(t.k) ? 'active' : ''}" data-sp="${t.k}">${t.ar}</span>`).join('')}</div></div>`;
}
function bindSpecies() { document.querySelectorAll('#sp_box [data-sp]').forEach(c => c.addEventListener('click', () => c.classList.toggle('active'))); }
function getSpecies() { return [...document.querySelectorAll('#sp_box [data-sp].active')].map(c => c.dataset.sp); }
function speciesLabel(arr) { return (Array.isArray(arr) && arr.length) ? arr.map(k => arOf(TYPES, k)).join('، ') : 'كل الأنواع'; }

/* ===== أنواع التطعيمات ===== */
function screenVaccineTypes() {
  if (!can('vaccines', 'view')) { view().innerHTML = noPerm(); return; }
  const list = C.vaccineTypes.slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const bar = `<div class="card" style="background:#fff8e1"><div class="li-sub">${LIB_DISCLAIMER}</div></div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px"><button class="btn sm outline" id="vt_plan">🗓️ برنامج التطعيم الموصى به</button>${can('vaccines', 'edit') ? '<button class="btn sm outline" id="vt_import">📚 استيراد المكتبة الموصى بها</button><button class="btn sm outline" id="vt_dedup">🧹 كشف وحذف المكرر</button><button class="btn sm outline" id="vt_libupd">⬇️ تحديث من الإنترنت</button>' : ''}</div>`;
  view().innerHTML = bar + (list.length ? list.map(v => `<div class="card">
      <div class="li-title">${esc(v.name)}</div>
      <div class="li-sub">نوع البهيمة: ${esc(speciesLabel(v.species))}</div>
      ${v.usage ? `<div class="li-sub">الاستخدام: ${esc(v.usage)}</div>` : ''}
      ${v.dose ? `<div class="li-sub">الجرعة: ${esc(v.dose)}</div>` : ''}
      ${v.recommended_age ? `<div class="li-sub">العمر الموصى به: ${esc(v.recommended_age)}</div>` : ''}
      ${v.validity_days ? `<div class="li-sub">مدة الفاعلية: ${v.validity_days} يوم</div>` : ''}
      <div class="li-sub">مدة التحريم للحليب: ${v.milk_withdrawal_days || 0} يوم • للحوم: ${v.meat_withdrawal_days || 0} يوم</div>
      ${v.notes ? `<div class="li-sub">${esc(v.notes)}</div>` : ''}
      ${v.source ? `<div class="li-sub" style="opacity:.7">📚 المصدر: ${esc(v.source)}</div>` : ''}
      ${can('vaccines', 'edit') ? `<div class="btn-row" style="margin-top:6px"><button class="btn sm outline" data-edit="${v.id}">تعديل</button><button class="btn sm danger" data-del="${v.id}">حذف</button></div>` : ''}
    </div>`).join('') : '<div class="center-empty">عرّف أنواع التطعيمات مرة واحدة.</div>');
  { const p = document.getElementById('vt_plan'); if (p) p.addEventListener('click', () => setHash('#/vaccine-plan')); }
  { const im = document.getElementById('vt_import'); if (im) im.addEventListener('click', importVaccineLib); }
  { const lu = document.getElementById('vt_libupd'); if (lu) lu.addEventListener('click', () => updateLibraryFromInternet(true)); }
  { const dd = document.getElementById('vt_dedup'); if (dd) dd.addEventListener('click', () => dedupeLibrary('vaccineTypes')); }
  view().querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => vaccineTypeModal(C.vaccineTypes.find(v => String(v.id) === b.dataset.edit))));
  view().querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirm2('حذف نوع التطعيم؟ سينتقل إلى سلة المحذوفات.')) return;
    const ok = await guard(async () => { await dbDelete('vaccineTypes', parseInt(b.dataset.del, 10)); });
    if (ok) { toast('نُقل إلى سلة المحذوفات'); await loadAll(); screenVaccineTypes(); }
  }));
  if (can('vaccines', 'edit')) addFab('+ نوع تطعيم', () => vaccineTypeModal(null));
}
function vaccineTypeModal(v) {
  openModal(v ? 'تعديل نوع تطعيم' : 'نوع تطعيم جديد', `
    ${fInput('اسم التطعيم', 'vt_name', v && v.name)}
    ${fSpecies(v && v.species)}
    ${fInput('الاستخدام', 'vt_usage', v && v.usage)}
    ${fInput('الجرعة', 'vt_dose', v && v.dose)}
    ${fInput('العمر الموصى به', 'vt_age', v && v.recommended_age)}
    ${fInput('مدة الفاعلية (أيام)', 'vt_valid', v ? v.validity_days : '', 'number', 'min="0"')}
    ${fInput('مدة التحريم للحليب (أيام)', 'vt_milk', v ? v.milk_withdrawal_days : '', 'number', 'min="0"')}
    ${fInput('مدة التحريم للحوم (أيام)', 'vt_meat', v ? v.meat_withdrawal_days : '', 'number', 'min="0"')}
    ${fInput('المصدر (اختياري)', 'vt_source', v && v.source)}
    ${fTextarea('ملاحظات', 'vt_notes', v && v.notes)}
    <button class="btn" id="vt_save">حفظ</button>`, () => {
    bindSpecies();
    document.getElementById('vt_save').addEventListener('click', saveHandler(async () => {
      const name = val('vt_name').trim(); if (!name) { toast('أدخل اسم التطعيم'); return; }
      if (v && !await confirm2('حفظ تعديل نوع التطعيم؟')) return;
      const milk = num('vt_milk'), meat = num('vt_meat');
      const obj = { name, usage: val('vt_usage').trim(), dose: val('vt_dose').trim(), recommended_age: val('vt_age').trim(), validity_days: num('vt_valid'), milk_withdrawal_days: milk, meat_withdrawal_days: meat, withdrawal_days: Math.max(milk, meat), species: getSpecies(), source: val('vt_source').trim(), notes: val('vt_notes').trim() };
      const ok = await guard(async () => { if (v) await dbUpdate('vaccineTypes', v.id, obj); else await dbInsert('vaccineTypes', obj); });
      if (ok) { closeModal(); toast('تم الحفظ'); await loadAll(); screenVaccineTypes(); }
    }));
  });
}

/* ===== أنواع العلاج (كتالوج) ===== */
function screenTreatmentTypes() {
  if (!can('treatments', 'view')) { view().innerHTML = noPerm(); return; }
  const list = C.treatmentTypes.slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const milkLabel = (t) => t.meat_withdrawal_days != null || t.milk_withdrawal_days !== undefined
    ? `لحم ${t.meat_withdrawal_days != null ? t.meat_withdrawal_days + ' يوم' : (t.withdrawal_days || 0) + ' يوم'} • حليب ${t.milk_withdrawal_days == null ? 'يُمنع/غير محدّد' : t.milk_withdrawal_days + ' يوم'}`
    : `${t.withdrawal_days || 0} يوم`;
  view().innerHTML = `<div class="card" style="background:#fff8e1"><div class="li-sub">${LIB_DISCLAIMER}</div></div>`
    + `<div class="muted" style="margin-bottom:8px">عرّف العلاجات المتكررة مرة واحدة لاستخدامها بسرعة عند تسجيل علاج.</div>`
    + `${can('treatments', 'edit') ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px"><button class="btn sm outline" id="tt_import">📚 استيراد المكتبة الموصى بها</button><button class="btn sm outline" id="tt_dedup">🧹 كشف وحذف المكرر</button><button class="btn sm outline" id="tt_libupd">⬇️ تحديث من الإنترنت</button></div>' : ''}`
    + (list.length ? list.map(t => `<div class="card">
      <div class="li-title">${esc(t.name)} <span class="muted" style="font-weight:400">${t.form ? '• ' + arOf(TREAT_FORM, t.form) : ''}</span></div>
      ${t.dose ? `<div class="li-sub">الجرعة: ${esc(t.dose)}</div>` : ''}
      ${t.duration_days ? `<div class="li-sub">مدة استخدام العلاج: ${t.duration_days} يوم</div>` : ''}
      <div class="li-sub">مدة التحريم: ${milkLabel(t)}</div>
      <div class="li-sub">البهيمة: ${esc(speciesLabel(t.species))}</div>
      ${t.treats ? `<div class="li-sub">يعالج الأمراض: ${esc(t.treats)}</div>` : ''}
      ${t.notes ? `<div class="li-sub">${esc(t.notes)}</div>` : ''}
      ${t.source ? `<div class="li-sub" style="opacity:.7">📚 المصدر: ${esc(t.source)}</div>` : ''}
      ${can('treatments', 'edit') ? `<div class="btn-row" style="margin-top:6px"><button class="btn sm outline" data-edit="${t.id}">تعديل</button><button class="btn sm danger" data-del="${t.id}">حذف</button></div>` : ''}
    </div>`).join('') : '<div class="center-empty">لا توجد أنواع علاج — أضِف نوعاً.</div>');
  { const im = document.getElementById('tt_import'); if (im) im.addEventListener('click', importTreatmentLib); }
  { const lu = document.getElementById('tt_libupd'); if (lu) lu.addEventListener('click', () => updateLibraryFromInternet(true)); }
  { const dd = document.getElementById('tt_dedup'); if (dd) dd.addEventListener('click', () => dedupeLibrary('treatmentTypes')); }
  view().querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => treatmentTypeModal(C.treatmentTypes.find(t => String(t.id) === b.dataset.edit))));
  view().querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirm2('حذف نوع العلاج؟ سينتقل إلى سلة المحذوفات.')) return;
    const ok = await guard(async () => { await dbDelete('treatmentTypes', parseInt(b.dataset.del, 10)); });
    if (ok) { toast('نُقل إلى سلة المحذوفات'); await loadAll(); screenTreatmentTypes(); }
  }));
  if (can('treatments', 'edit')) addFab('+ نوع علاج', () => treatmentTypeModal(null));
}
function treatmentTypeModal(t) {
  openModal(t ? 'تعديل نوع علاج' : 'نوع علاج جديد', `
    ${fInput('اسم العلاج', 'tt_name', t && t.name)}
    ${fSelect('نوع العلاج', 'tt_form', TREAT_FORM, t ? t.form : '', '— اختر —')}
    ${fInput('الجرعة', 'tt_dose', t && t.dose)}
    ${fInput('مدة استخدام العلاج (أيام)', 'tt_dur', t ? t.duration_days : '', 'number', 'min="0"')}
    ${fInput('مدة التحريم للحوم (أيام)', 'tt_meat', t ? (t.meat_withdrawal_days != null ? t.meat_withdrawal_days : t.withdrawal_days) : '', 'number', 'min="0"')}
    ${fInput('مدة التحريم للحليب (أيام — اتركه فارغاً = يُمنع/غير محدّد)', 'tt_milk', t ? t.milk_withdrawal_days : '', 'number', 'min="0"')}
    ${fSpecies(t && t.species)}
    ${fInput('يعالج الأمراض', 'tt_treats', t && t.treats)}
    ${fInput('المصدر (اختياري)', 'tt_source', t && t.source)}
    ${fTextarea('ملاحظات', 'tt_notes', t && t.notes)}
    <button class="btn" id="tt_save">حفظ</button>`, () => {
    bindSpecies();
    document.getElementById('tt_save').addEventListener('click', saveHandler(async () => {
      const name = val('tt_name').trim(); if (!name) { toast('أدخل اسم العلاج'); return; }
      if (t && !await confirm2('حفظ تعديل نوع العلاج؟')) return;
      const meat = num('tt_meat'); const milk = val('tt_milk') !== '' ? num('tt_milk') : null;
      const obj = { name, form: val('tt_form') || null, dose: val('tt_dose').trim(), duration_days: num('tt_dur'), withdrawal_days: meat, meat_withdrawal_days: meat, milk_withdrawal_days: milk, species: getSpecies(), treats: val('tt_treats').trim(), source: val('tt_source').trim(), notes: val('tt_notes').trim() };
      const ok = await guard(async () => { if (t) await dbUpdate('treatmentTypes', t.id, obj); else await dbInsert('treatmentTypes', obj); });
      if (ok) { closeModal(); toast('تم الحفظ'); await loadAll(); screenTreatmentTypes(); }
    }));
  });
}

/* ===== إعطاء تطعيم ===== */
function screenVaccinate(arg) {
  if (!can('vaccines', 'edit')) { view().innerHTML = noPerm(); return; }
  const animalId = parseInt(arg, 10) || 0; const preset = animalId ? animalById(animalId) : null;
  if (!C.vaccineTypes.length) { view().innerHTML = `<div class="center-empty">لا توجد أنواع تطعيمات.</div><button class="btn" id="g">الذهاب لأنواع التطعيمات</button>`; document.getElementById('g').addEventListener('click', () => setHash('#/vaccine-types')); return; }
  const vtMilk = (t) => t.milk_withdrawal_days || 0, vtMeat = (t) => t.meat_withdrawal_days || 0;
  const vtWithdraw = vtWithdrawDays; // أطول مدة تحريم (حليب/لحم)
  const typeOpts = C.vaccineTypes.map(v => ({ k: String(v.id), ar: `${v.name} (${vtWithdraw(v)}ي)` }));
  view().innerHTML = `<div class="card"><h3>بيانات التطعيم</h3>
    ${preset ? row('البهيمة', display(preset)) : fAnimalSelect('البهيمة', 'v_animal', 0, MrahiLogic.presentAnimals(C.animals))}
    ${fSelect('التطعيم', 'v_type', typeOpts, '', '— اختر —')}
    ${fInput('تاريخ التطعيم', 'v_date', todayStr(), 'date')}
    <div class="hint" id="v_hint"></div>
    ${fInput('موعد الجرعة القادمة (اختياري)', 'v_next', '', 'date')}
    ${fTextarea('ملاحظات', 'v_notes', '')}
    <button class="btn" id="v_save">حفظ</button></div>`;
  const hint = document.getElementById('v_hint');
  attachMic('v_notes', { append: true });
  const upd = () => {
    const t = C.vaccineTypes.find(x => x.id === parseInt(val('v_type'), 10)); const d = val('v_date');
    if (!t || !d) { hint.textContent = ''; return; }
    const parts = [];
    if (vtMilk(t)) parts.push(`تحريم الحليب ينتهي: ${fmtDate(addDays(d, vtMilk(t)))}`);
    if (vtMeat(t)) parts.push(`تحريم اللحم ينتهي: ${fmtDate(addDays(d, vtMeat(t)))}`);
    if (!parts.length && vtWithdraw(t)) parts.push(`انتهاء التحريم: ${fmtDate(addDays(d, vtWithdraw(t)))}`);
    if (t.dose) parts.push(`الجرعة: ${t.dose}`);
    hint.textContent = parts.join(' • ');
    if (t.validity_days && !val('v_next')) document.getElementById('v_next').value = addDays(d, t.validity_days); // اقتراح موعد الجرعة القادمة
  };
  document.getElementById('v_type').addEventListener('change', upd); document.getElementById('v_date').addEventListener('change', upd);
  document.getElementById('v_save').addEventListener('click', saveHandler(async () => {
    const a = preset || animalById(parseInt(val('v_animal'), 10)); const t = C.vaccineTypes.find(x => x.id === parseInt(val('v_type'), 10)); const d = val('v_date');
    if (!a) { toast('اختر البهيمة'); clearSaveBusy(); return; } if (isExited(a)) { toast('بهيمة خارجة من الحظيرة — سجلها في الأرشيف، لا تطعيم جديد'); clearSaveBusy(); return; } if (!t) { toast('اختر التطعيم'); clearSaveBusy(); return; }
    const ok = await guard(async () => { await dbInsert('vaccinations', { client_token: formSaveToken('v_save', 'vacc'), animal_id: a.id, type_id: t.id, date: d, withdrawal_end: addDays(d, vtWithdraw(t)), next_due: val('v_next') || null, notes: val('v_notes').trim() }); });
    if (ok) finishSave('تم الحفظ ✅', goBack, () => refreshKeys(['vaccinations']));
  }));
}
// تعديل تطعيم مُعطى سابقاً — يُعاد احتساب تاريخ انتهاء التحريم من النوع/التاريخ الجديدين
function vaccEditModal(v) {
  const typeOpts = C.vaccineTypes.map(x => ({ k: String(x.id), ar: x.name }));
  openModal('تعديل التطعيم', `
    ${fSelect('التطعيم', 've_type', typeOpts, String(v.type_id), '— اختر —')}
    ${fInput('تاريخ التطعيم', 've_date', v.date, 'date')}
    ${fInput('موعد الجرعة القادمة (اختياري)', 've_next', v.next_due, 'date')}
    ${fTextarea('ملاحظات', 've_notes', v.notes)}
    <button class="btn" id="ve_save">حفظ التعديل</button>`, () => {
    document.getElementById('ve_save').addEventListener('click', saveHandler(async () => {
      const t = C.vaccineTypes.find(x => x.id === parseInt(val('ve_type'), 10)); const d = val('ve_date');
      if (!t) { toast('اختر التطعيم'); return; } if (!d) { toast('أدخل التاريخ'); return; }
      if (!await confirm2('⚠️ تعديل بيانات هذا التطعيم؟ سيُعاد احتساب تاريخ انتهاء التحريم من التاريخ والنوع الجديدين — تحقّق من مدد التحريم قبل أي بيع أو حلب.', { danger: true })) return;
      const ok = await guard(async () => { await dbUpdate('vaccinations', v.id, { type_id: t.id, date: d, withdrawal_end: addDays(d, vtWithdrawDays(t)), next_due: val('ve_next') || null, notes: val('ve_notes').trim() }); });
      if (ok) finishSave('تم الحفظ ✅', () => { closeModal(); exitToAnimal(v.animal_id); }, () => refreshKeys(['vaccinations']));
    }));
  });
}

/* ===== العلاجات ===== */
function screenTreat(arg) {
  if (!can('treatments', 'edit')) { view().innerHTML = noPerm(); return; }
  const animalId = parseInt(arg, 10) || 0; const preset = animalId ? animalById(animalId) : null;
  view().innerHTML = `<div class="card"><h3>بيانات العلاج</h3>
    ${preset ? row('البهيمة', display(preset)) : fAnimalSelect('البهيمة', 't_animal', 0, MrahiLogic.presentAnimals(C.animals))}
    ${C.treatmentTypes.length ? fSelect('اختر من أنواع العلاج (اختياري)', 't_pick', C.treatmentTypes.map(x => ({ k: String(x.id), ar: x.name })), '', '— للتعبئة التلقائية —') : ''}
    ${fInput('نوع العلاج (مثال: مضاد حيوي)', 't_type', '')}
    ${fInput('اسم العلاج (مثال: أوكسي تترا)', 't_med', '')}
    ${fInput('مدة التحريم (أيام)', 't_days', '', 'number', 'min="0"')}
    ${fInput('تاريخ العلاج', 't_date', todayStr(), 'date')}
    ${fInput('كرّر الجرعة بعد (أيام) — اختياري', 't_every', '', 'number', 'min="0"')}
    ${fInput('موعد الجرعة القادمة (اختياري)', 't_next', '', 'date')}
    <div class="hint" id="t_hint"></div>
    ${fInput('الإجراء', 't_action', '')}${fTextarea('ملاحظات', 't_notes', '')}
    <button class="btn" id="t_save">حفظ</button></div>`;
  const hint = document.getElementById('t_hint');
  attachMic('t_med'); attachMic('t_action'); attachMic('t_notes', { append: true });
  const upd = () => {
    const days = num('t_days'), d = val('t_date'); const every = num('t_every');
    if (every > 0 && d && !val('t_next')) document.getElementById('t_next').value = addDays(d, every); // اقتراح موعد الجرعة القادمة
    const parts = [];
    if (days > 0 && d) parts.push(`انتهاء التحريم: ${fmtDate(addDays(d, days))}`);
    if (val('t_next')) parts.push(`الجرعة القادمة: ${fmtDate(val('t_next'))}`);
    hint.textContent = parts.join(' • ');
  };
  document.getElementById('t_days').addEventListener('input', upd); document.getElementById('t_date').addEventListener('change', upd);
  document.getElementById('t_every').addEventListener('input', upd); document.getElementById('t_next').addEventListener('change', upd);
  const pick = document.getElementById('t_pick'); if (pick) pick.addEventListener('change', () => {
    const tt = C.treatmentTypes.find(x => String(x.id) === val('t_pick')); if (!tt) return;
    document.getElementById('t_type').value = tt.form ? arOf(TREAT_FORM, tt.form) : (tt.treats || '');
    document.getElementById('t_med').value = tt.name || '';
    document.getElementById('t_days').value = tt.withdrawal_days || '';
    document.getElementById('t_notes').value = [tt.dose ? 'الجرعة: ' + tt.dose : '', tt.treats ? 'يعالج: ' + tt.treats : '', tt.notes || ''].filter(Boolean).join(' — ');
    upd();
  });
  document.getElementById('t_save').addEventListener('click', saveHandler(async () => {
    const a = preset || animalById(parseInt(val('t_animal'), 10)); const d = val('t_date'), days = num('t_days');
    if (!a) { toast('اختر البهيمة'); clearSaveBusy(); return; } if (isExited(a)) { toast('بهيمة خارجة من الحظيرة — سجلها في الأرشيف، لا علاج جديد'); clearSaveBusy(); return; }
    const ok = await guard(async () => { await dbInsert('treatments', { client_token: formSaveToken('t_save', 'treat'), animal_id: a.id, treatment_type: val('t_type').trim(), med_name: val('t_med').trim(), withdrawal_days: days, date: d, withdrawal_end: addDays(d, days), next_due: val('t_next') || null, action: val('t_action').trim(), notes: val('t_notes').trim() }); });
    if (ok) finishSave('تم الحفظ ✅', goBack, () => refreshKeys(['treatments']));
  }));
}
// تعديل علاج مُعطى سابقاً — يُعاد احتساب تاريخ انتهاء التحريم من المدة/التاريخ الجديدين
function treatEditModal(t) {
  openModal('تعديل العلاج', `
    ${fInput('نوع العلاج', 'te_type', t.treatment_type)}
    ${fInput('اسم العلاج', 'te_med', t.med_name)}
    ${fInput('مدة التحريم (أيام)', 'te_days', t.withdrawal_days, 'number', 'min="0"')}
    ${fInput('تاريخ العلاج', 'te_date', t.date, 'date')}
    ${fInput('موعد الجرعة القادمة (اختياري)', 'te_next', t.next_due, 'date')}
    ${fInput('الإجراء', 'te_action', t.action)}${fTextarea('ملاحظات', 'te_notes', t.notes)}
    <button class="btn" id="te_save">حفظ التعديل</button>`, () => {
    document.getElementById('te_save').addEventListener('click', saveHandler(async () => {
      const d = val('te_date'), days = num('te_days');
      if (!d) { toast('أدخل التاريخ'); return; }
      if (!await confirm2('⚠️ تعديل بيانات هذا العلاج؟ سيُعاد احتساب تاريخ انتهاء التحريم من المدة والتاريخ الجديدين — تحقّق من مدد التحريم قبل أي بيع أو حلب.', { danger: true })) return;
      const ok = await guard(async () => { await dbUpdate('treatments', t.id, { treatment_type: val('te_type').trim(), med_name: val('te_med').trim(), withdrawal_days: days, date: d, withdrawal_end: addDays(d, days), next_due: val('te_next') || null, action: val('te_action').trim(), notes: val('te_notes').trim() }); });
      if (ok) finishSave('تم الحفظ ✅', () => { closeModal(); exitToAnimal(t.animal_id); }, () => refreshKeys(['treatments']));
    }));
  });
}

/* ===== برنامج التطعيم الموصى به (استرشادي) ===== */
function screenVaccinePlan() {
  const groups = [['🐑 الأغنام والماعز', SMALL_RUM], ['🐪 الإبل', ['إبل']], ['🐄 البقر', ['بقر']]];
  const inGroup = (v, arr) => (v.species || []).some(s => arr.includes(s));
  let html = '<div class="card" style="background:#fff8e1"><div class="li-sub">⚠️ برنامج استرشادي عام — اضبط المواعيد حسب توصية الطبيب البيطري والوضع الوبائي في منطقتك. مدد التحريم والجرعات تُحدَّد من نشرة المنتج.</div></div>';
  groups.forEach(([title, arr]) => {
    const items = VACCINE_LIB.filter(v => inGroup(v, arr));
    if (!items.length) return;
    html += `<div class="card" style="background:#e3f2fd"><h3>${title}</h3>` + items.map(v =>
      `<div style="padding:7px 0;border-bottom:1px solid #d0e3f0"><div class="li-title">💉 ${esc(v.name)}</div>${v.usage ? `<div class="li-sub">${esc(v.usage)}</div>` : ''}<div class="li-sub">🗓️ ${esc(v.age || 'حسب الإرشاد')}</div>${v.route ? `<div class="li-sub">💉 ${esc(v.route)}</div>` : ''}${v.source ? `<div class="li-sub" style="opacity:.7">📚 ${esc(v.source)}</div>` : ''}</div>`
    ).join('') + '</div>';
  });
  view().innerHTML = html;
}

/* ===== مخزون الأدوية واللقاحات ===== */
const lowStockMeds = () => (C.medstock || []).filter(m => m.low != null && m.low !== '' && (+m.qty || 0) <= (+m.low || 0));
const expiringMeds = () => (C.medstock || []).filter(m => m.expiry && daysUntil(m.expiry) !== null && daysUntil(m.expiry) <= 30);
function screenMedStock() {
  if (!can('treatments', 'view')) { view().innerHTML = noPerm(); return; }
  const list = (C.medstock || []).slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  view().innerHTML = `<div class="muted" style="margin-bottom:8px">سجّل أدويتك ولقاحاتك: الكمية، الصلاحية، وحدّ التنبيه عند النفاد. يُنبّهك التطبيق عند النقص أو قرب الانتهاء.</div>`
    + (list.length ? list.map(m => {
      const low = m.low != null && m.low !== '' && (+m.qty || 0) <= (+m.low || 0);
      const dleft = m.expiry ? daysUntil(m.expiry) : null;
      const expired = dleft !== null && dleft < 0, near = dleft !== null && dleft >= 0 && dleft <= 30;
      const bg = expired ? '#ffebee' : (low || near ? '#fff8e1' : 'var(--card)');
      return `<div class="card" style="background:${bg}">
        <div class="li-title">💊 ${esc(m.name)} ${low ? '<span style="color:#c62828;font-weight:400">• نفد/قارب النفاد</span>' : ''}</div>
        <div class="li-sub">الكمية: ${esc(String(m.qty == null ? '—' : m.qty))} ${esc(m.unit || '')}${m.low != null && m.low !== '' ? ` • حدّ التنبيه: ${esc(String(m.low))}` : ''}</div>
        ${m.expiry ? `<div class="li-sub">${expired ? '⛔ منتهي الصلاحية' : (near ? '⚠️ قارب الانتهاء' : 'الصلاحية')}: ${fmtDate(m.expiry)}${dleft !== null ? ` (${expired ? 'منذ ' + (-dleft) : 'بعد ' + dleft} يوم)` : ''}</div>` : ''}
        ${m.notes ? `<div class="li-sub">${esc(m.notes)}</div>` : ''}
        ${can('treatments', 'edit') ? `<div class="btn-row" style="margin-top:6px"><button class="btn sm outline" data-edit="${m.id}">تعديل</button><button class="btn sm danger" data-del="${m.id}">حذف</button></div>` : ''}
      </div>`;
    }).join('') : '<div class="center-empty">لا توجد أدوية مسجّلة بعد — أضِف دواءً.</div>');
  view().querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => medStockModal((C.medstock || []).find(m => String(m.id) === b.dataset.edit))));
  view().querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirm2('حذف هذا الدواء من المخزون؟')) return;
    const ok = await guard(async () => { await dbDelete('medstock', parseInt(b.dataset.del, 10)); });
    if (ok) { toast('حُذف'); await loadAll(); screenMedStock(); }
  }));
  if (can('treatments', 'edit')) addFab('+ دواء/لقاح', () => medStockModal(null));
}
function medStockModal(m) {
  openModal(m ? 'تعديل دواء/لقاح' : 'دواء/لقاح جديد', `
    ${fInput('اسم الدواء/اللقاح', 'ms_name', m && m.name)}
    ${fInput('الكمية', 'ms_qty', m ? m.qty : '', 'number', 'min="0" step="any" inputmode="decimal"')}
    ${fInput('الوحدة (علبة/مل/جرعة)', 'ms_unit', m && m.unit)}
    ${fInput('حدّ التنبيه عند النفاد (اختياري)', 'ms_low', m ? m.low : '', 'number', 'min="0"')}
    ${fInput('تاريخ انتهاء الصلاحية (اختياري)', 'ms_exp', m && m.expiry, 'date')}
    ${fTextarea('ملاحظات', 'ms_notes', m && m.notes)}
    <button class="btn" id="ms_save">حفظ</button>`, () => {
    attachMic('ms_name'); attachMic('ms_notes', { append: true });
    document.getElementById('ms_save').addEventListener('click', saveHandler(async () => {
      const name = val('ms_name').trim(); if (!name) { toast('أدخل اسم الدواء'); return; }
      const obj = { name, qty: val('ms_qty') !== '' ? parseFloat(asciiDigits(val('ms_qty'))) : 0, unit: val('ms_unit').trim(), low: val('ms_low') !== '' ? parseFloat(asciiDigits(val('ms_low'))) : null, expiry: asciiDigits(val('ms_exp')).slice(0, 10) || null, notes: val('ms_notes').trim() };
      const ok = await guard(async () => { if (m) await dbUpdate('medstock', m.id, obj); else await dbInsert('medstock', obj); });
      if (ok) { closeModal(); toast('تم الحفظ'); await loadAll(); screenMedStock(); }
    }));
  });
}

/* ===== إجراءات سريعة من ملف البهيمة (بيع/نفوق/إعادة) ===== */
function quickSell(a) {
  openModal('تسجيل بيع', `
    ${fInput('تاريخ البيع', 'qs_date', todayStr(), 'date')}
    ${fInput('سعر البيع (اختياري)', 'qs_price', '', 'number', 'min="0" step="any" inputmode="decimal"')}
    <button class="btn" id="qs_save">حفظ البيع</button>`, () => {
    document.getElementById('qs_save').addEventListener('click', saveHandler(async () => {
      const wd = withdrawalActiveOn(a.id, val('qs_date') || todayStr());
      const msg = wd ? `⚠️ هذه البهيمة تحت تحريم دواء حتى ${fmtDate(wd)} (لا يُنصح ببيعها/ذبحها قبله). تسجيل البيع وإخراجها من الحظيرة؟` : 'تسجيل بيع هذه البهيمة وإخراجها من الحظيرة؟';
      if (!await confirm2(msg, wd ? { danger: true } : {})) return;
      const price = val('qs_price') !== '' ? parseFloat(val('qs_price')) : null;
      const ok = await guard(async () => { await dbUpdate('animals', a.id, MrahiLogic.animalStatusPatch('sold', { sale_date: val('qs_date') || null, sale_price: price })); });
      if (ok) { closeModal(); toast('تم تسجيل البيع'); await loadAll(); screenAnimalDetail(String(a.id)); }
    }));
  });
}
function quickDead(a) {
  openModal('تسجيل نفوق', `
    ${fInput('تاريخ النفوق', 'qd_date', todayStr(), 'date')}
    <button class="btn danger" id="qd_save">حفظ النفوق</button>`, () => {
    document.getElementById('qd_save').addEventListener('click', saveHandler(async () => {
      if (!await confirm2('تسجيل نفوق هذه البهيمة وإخراجها من الحظيرة؟')) return;
      const ok = await guard(async () => { await dbUpdate('animals', a.id, MrahiLogic.animalStatusPatch('dead', { dead_date: val('qd_date') || null })); });
      if (ok) { closeModal(); toast('تم تسجيل النفوق'); await loadAll(); screenAnimalDetail(String(a.id)); }
    }));
  });
}
function quickGift(a) {
  openModal('تسجيل إهداء', `
    ${fInput('تاريخ الإهداء', 'qg_date', todayStr(), 'date')}
    ${fInput('أُهديت إلى (اختياري)', 'qg_to', '')}
    <button class="btn" id="qg_save">حفظ الإهداء</button>`, () => {
    document.getElementById('qg_save').addEventListener('click', saveHandler(async () => {
      if (!await confirm2('تسجيل إهداء هذه البهيمة وإخراجها من الحظيرة؟')) return;
      const ok = await guard(async () => { await dbUpdate('animals', a.id, MrahiLogic.animalStatusPatch('given', { gift_date: val('qg_date') || null, gift_to: val('qg_to').trim() || null })); });
      if (ok) { closeModal(); toast('تم تسجيل الإهداء'); await loadAll(); screenAnimalDetail(String(a.id)); }
    }));
  });
}
function quickMissing(a) {
  openModal('تسجيل فقد', `
    ${fInput('تاريخ الفقد', 'qm_date', todayStr(), 'date')}
    <div class="muted" style="font-size:.82rem">تُخرَج من عدد الحظيرة وتبقى في السجل — إذا وُجدت أعِدها للحظيرة.</div>
    <button class="btn" id="qm_save">حفظ كمفقودة</button>`, () => {
    document.getElementById('qm_save').addEventListener('click', saveHandler(async () => {
      if (!await confirm2('تسجيل هذه البهيمة كمفقودة وإخراجها من عدد الحظيرة؟')) return;
      const ok = await guard(async () => { await dbUpdate('animals', a.id, MrahiLogic.animalStatusPatch('missing', { missing_date: val('qm_date') || null })); });
      if (ok) { closeModal(); toast('سُجّلت كمفقودة'); await loadAll(); screenAnimalDetail(String(a.id)); }
    }));
  });
}
function quickSlaughter(a) {
  openModal('استهلاك ذاتي (ذبح)', `
    ${fInput('تاريخ الذبح', 'qsl_date', todayStr(), 'date')}
    <button class="btn danger" id="qsl_save">حفظ كذبح شخصي</button>`, () => {
    document.getElementById('qsl_save').addEventListener('click', saveHandler(async () => {
      const wd = withdrawalActiveOn(a.id, val('qsl_date') || todayStr());
      const msg = wd ? `⚠️ هذه البهيمة تحت تحريم دواء حتى ${fmtDate(wd)} — لا يُنصح بذبحها/أكلها قبله. تسجيل الذبح؟` : 'تسجيل ذبح هذه البهيمة للاستهلاك الذاتي وإخراجها من الحظيرة؟';
      if (!await confirm2(msg, wd ? { danger: true } : {})) return;
      const ok = await guard(async () => { await dbUpdate('animals', a.id, MrahiLogic.animalStatusPatch('slaughtered', { slaughter_date: val('qsl_date') || null })); });
      if (ok) { closeModal(); toast('سُجّل الذبح'); await loadAll(); screenAnimalDetail(String(a.id)); }
    }));
  });
}
async function quickRevert(a, after) {
  if (codeColorBlocked([a], a.id)) return;
  const hard = a.status === 'dead' || a.status === 'slaughtered';
  if (!await confirm2(hard ? `هذه البهيمة مسجلة ${arOf(STATUS, a.status)} — إرجاعها إلى «موجودة بالحظيرة» تصحيح خطأ فقط، وسيُمسح تاريخ الخروج وسببه من سجلها الحالي ويبقى التصحيح في سجل التعديلات.` : 'إعادة هذه البهيمة إلى الحظيرة؟ ستُلغى بيانات البيع/النفوق/الإهداء/الفقد/الذبح من سجلها الحالي ويبقى التصحيح في سجل التعديلات.', hard ? { danger: true } : {})) return;
  const ok = await guard(async () => { await dbUpdate('animals', a.id, MrahiLogic.animalStatusPatch('present')); });
  if (ok) { toast('أُعيدت للحظيرة'); await loadAll(); (after || (() => screenAnimalDetail(String(a.id))))(); }
}
// مشاركة بطاقة البهيمة كنص جاهز (واتساب/رسائل…)
async function shareAnimalCard(a) {
  const mother = motherAnimalOf(a), father = fatherAnimalOf(a);
  const offSummary = offspringSummaryOf(a); const offList = offSummary.list; const off = offSummary.total;
  const L = [];
  L.push('🐑 بطاقة بهيمة — حلالي');
  L.push('———————————');
  L.push('النوع: ' + arOf(TYPES, a.type));
  L.push('المعرّف: ' + (a.code ? a.code + ' (' + arOf(IDKIND, a.idkind) + ')' : 'غير مرقّمة'));
  if (a.name) L.push('الاسم: ' + a.name);
  L.push('الجنس: ' + sexTerm(a));
  if (a.tag_color || a.tag_shape || a.tag_place) L.push('الرقم: ' + [a.tag_color, a.tag_shape, tagPlaceLabel(a.tag_place)].filter(Boolean).join(' / '));
  if (a.code_date) L.push('تاريخ الترقيم: ' + fmtDate(a.code_date));
  if (a.joined_date) L.push((String(a.joined_date).slice(0,10) > todayStr() ? 'تاريخ بلوغ عمر الاحتساب المتوقع: ' : 'تاريخ الانضمام للحظيرة: ') + fmtDate(a.joined_date));
  if (a.color) L.push('اللون: ' + a.color);
  if (a.birth) L.push('الميلاد: ' + fmtDate(a.birth) + (ageTextOf(a) ? ' (' + ageLineOf(a) + ')' : ''));
  L.push('المصدر: ' + sourceLabelOf(a));
  L.push('النسب: الأم ' + (mother ? displayText(mother) : (a.mother_name || '—')) + ' • الأب ' + (father ? displayText(father) : (a.father_name || '—')));
  if (!isExited(a) && animalPenName(a)) L.push('الحظيرة: ' + animalPenName(a));
  if (a.status === 'present') L.push('الحالة: ' + placeLabel(a));
  if (countedAnomalyShort(a)) L.push(countedAnomalyShort(a));
  if (identicalSourceShort(a)) L.push(identicalSourceShort(a));
  if (!isExited(a) && purposeLabelOf(a)) L.push('الغرض: ' + purposeLabelOf(a));
  if (off) {
    L.push('النتاج: ' + off + ' مولود');
    const numbered = offSummary.numbered;
    const unnumbered = offSummary.unnumbered;
    const describe = x => displayText(x) + ' • ' + sexTerm(x) + (ageTextOf(x) ? ' • ' + ageLineOf(x) : '') + ' • ' + (x.status === 'present' ? placeLabel(x) : arOf(STATUS, x.status)) + (x.birth ? ' • ولادة ' + fmtDate(x.birth) : '');
    if (numbered.length) L.push('الإنتاج المرقّم (' + numbered.length + '): ' + numbered.map(describe).join('؛ '));
    if (unnumbered.length) L.push('الإنتاج غير المرقّم — التابع (' + unnumbered.length + '): ' + unnumbered.map(describe).join('؛ '));
  }
  if (isExited(a)) {
    L.push('الحالة: ' + arOf(STATUS, a.status) + (exitDateOf(a) ? ' — ' + fmtDate(exitDateOf(a)) : '') + ' (سجل تاريخي متوقف)');
    if (a.status === 'sold' && a.sale_price != null) L.push('سعر البيع: ' + a.sale_price);
    if (a.status === 'given' && a.gift_to) L.push('أُهديت إلى: ' + a.gift_to);
  }
  if (a.notes) L.push('ملاحظات: ' + a.notes);
  const text = translatePrintText(L.join('\n'));
  try {
    if (await nativeShareText('بطاقة ' + displayText(a), text)) return;
    if (navigator.share) { await navigator.share({ title: 'بطاقة ' + displayText(a), text }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const ok = await copyText(text);
  toast(ok ? 'نُسخت البطاقة — الصقها في أي تطبيق ✅' : 'تعذّرت المشاركة على هذا الجهاز');
}

/* ===== دليل التواصل (زبائن/بيطري/شعبي/موردون…) — محلي على الجهاز ===== */
const CONTACT_CATS = [
  { k: 'buyer', ar: '🛒 زبون/مشتري' }, { k: 'vet', ar: '🩺 طبيب بيطري' },
  { k: 'folk', ar: '🌿 معالج شعبي' }, { k: 'supplier', ar: '📦 مورّد (علف/أدوية)' },
  { k: 'transport', ar: '🚚 نقل/شحن' }, { k: 'other', ar: '👤 أخرى' },
];
function loadContacts() { try { return JSON.parse(localStorage.getItem('mrahi_contacts') || '[]') || []; } catch (e) { return []; } }
function saveContacts(a) { guardWrite('admin'); try { localStorage.setItem('mrahi_contacts', JSON.stringify(a)); } catch (e) {} }
const digitsOnly = (s) => String(s || '').replace(/[^\d+]/g, '');
// رقم واتساب دولي: يحوّل 05XXXXXXXX السعودي إلى 9665XXXXXXXX (أفضل جهد)
function waNumber(phone) { let d = String(phone || '').replace(/\D/g, ''); if (d.length === 10 && d.indexOf('05') === 0) d = '966' + d.slice(1); else if (d.length === 9 && d.indexOf('5') === 0) d = '966' + d; return d; }
function screenContacts() {
  if (!can('animals', 'view')) { view().innerHTML = noPerm(); return; }
  const canEdit = can('animals', 'admin');
  const contacts = loadContacts().slice().sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));
  const catAr = (k) => (CONTACT_CATS.find(c => c.k === k) || { ar: '👤 أخرى' }).ar;
  const groups = {}; contacts.forEach(c => { (groups[c.category || 'other'] = groups[c.category || 'other'] || []).push(c); });
  let body = '';
  CONTACT_CATS.forEach(cat => {
    const arr = groups[cat.k]; if (!arr || !arr.length) return;
    body += `<div class="card"><h3>${cat.ar} (${arr.length})</h3>` + arr.map(c => {
      const tel = digitsOnly(c.phone), wa = waNumber(c.phone);
      return `<div style="padding:8px 0;border-bottom:1px solid #eee">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <span class="li-title" style="font-weight:600">${esc(c.name)}</span>
          ${canEdit ? `<span style="display:flex;gap:6px"><button class="btn sm outline" data-cedit="${c.id}">تعديل</button><button class="btn sm danger" data-cdel="${c.id}">حذف</button></span>` : ''}
        </div>
        ${c.phone ? `<div class="li-sub">📞 ${esc(c.phone)}</div>
          <div class="btn-row" style="margin-top:4px"><a class="btn sm" href="tel:${esc(tel)}">📞 اتصال</a>${wa ? `<a class="btn sm outline" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">💬 واتساب</a>` : ''}</div>` : ''}
        ${c.notes ? `<div class="li-sub">📝 ${esc(c.notes)}</div>` : ''}
      </div>`;
    }).join('') + '</div>';
  });
  view().innerHTML = `<div class="muted" style="margin-bottom:8px">أرقام تواصلك المهمّة محفوظة على جهازك: زبائن، بيطري، معالج شعبي، موردون…</div>
    ${canEdit ? `<button class="btn" id="c_add">➕ إضافة جهة تواصل</button>` : ''}
    ${body || '<div class="muted" style="margin-top:10px">لا يوجد جهات تواصل بعد — أضِف أول جهة.</div>'}`;
  const ca = document.getElementById('c_add'); if (ca) ca.addEventListener('click', () => contactModal(null));
  view().querySelectorAll('[data-cedit]').forEach(b => b.addEventListener('click', () => { const c = loadContacts().find(x => String(x.id) === b.dataset.cedit); if (c) contactModal(c); }));
  view().querySelectorAll('[data-cdel]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirm2('حذف جهة التواصل هذه؟')) return;
    saveContacts(loadContacts().filter(x => String(x.id) !== b.dataset.cdel));
    toast('حُذفت'); screenContacts();
  }));
}
function contactModal(c) {
  openModal(c ? 'تعديل جهة تواصل' : 'إضافة جهة تواصل', `
    ${fInput('الاسم', 'ct_name', c && c.name)}
    ${fSelect('التصنيف', 'ct_cat', CONTACT_CATS, c ? c.category : 'buyer')}
    ${fInput('رقم الجوال', 'ct_phone', c && c.phone, 'tel', 'inputmode="tel"')}
    ${fTextarea('ملاحظات (اختياري)', 'ct_notes', c && c.notes)}
    <button class="btn" id="ct_save">حفظ</button>`, () => {
    document.getElementById('ct_save').addEventListener('click', saveHandler(() => {
      const name = val('ct_name').trim(); if (!name) { toast('اكتب الاسم'); return; }
      const list = loadContacts();
      const obj = { name, category: val('ct_cat'), phone: val('ct_phone').trim(), notes: val('ct_notes').trim() };
      if (c) { const i = list.findIndex(x => String(x.id) === String(c.id)); if (i >= 0) list[i] = Object.assign({}, list[i], obj); }
      else { obj.id = 'c' + new Date().getTime(); list.push(obj); }
      saveContacts(list); closeModal(); toast('تم الحفظ'); screenContacts();
    }));
  });
}

/* ===== دليل المهرجانات — مهرجانات وفعاليات الحلال (سباقات/مزايدات/معارض) بتاريخها ومكانها — محلي على الجهاز ===== */
function loadFestivals() { try { return JSON.parse(localStorage.getItem('mrahi_festivals') || '[]') || []; } catch (e) { return []; } }
function saveFestivals(a) { guardWrite('admin'); try { localStorage.setItem('mrahi_festivals', JSON.stringify(a)); } catch (e) {} }
function screenFestivals() {
  if (!can('animals', 'view')) { view().innerHTML = noPerm(); return; }
  const canEdit = can('animals', 'admin');
  const list = loadFestivals();
  const today = todayStr();
  const upcoming = list.filter(f => !f.date || f.date >= today).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const past = list.filter(f => f.date && f.date < today).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const card = (f, isPast) => `<div class="card"${isPast ? ' style="opacity:.7"' : ''}>
      <div class="li-title">🎪 ${esc(f.name)}</div>
      <div class="li-sub">${f.date ? '📅 ' + fmtDate(f.date) : '📅 بلا تاريخ'}${f.location ? ' • 📍 ' + esc(f.location) : ''}</div>
      ${f.notes ? `<div class="li-sub">📝 ${esc(f.notes)}</div>` : ''}
      ${canEdit ? `<div class="btn-row" style="margin-top:6px"><button class="btn sm outline" data-fedit="${f.id}">تعديل</button><button class="btn sm danger" data-fdel="${f.id}">حذف</button></div>` : ''}
    </div>`;
  view().innerHTML = `<div class="muted" style="margin-bottom:8px">مهرجانات وفعاليات الحلال (سباقات/مزايدات/معارض) بتاريخها ومكانها — محفوظة على جهازك، منفصلة عن دليل التواصل.</div>`
    + (canEdit ? `<button class="btn" id="fx_add">➕ إضافة مهرجان/فعالية</button>` : '')
    + (upcoming.length ? `<div class="li-title" style="margin:12px 2px 6px;color:var(--green)">🟢 قادمة (${upcoming.length})</div>` + upcoming.map(f => card(f, false)).join('') : '')
    + (past.length ? `<div class="li-title" style="margin:12px 2px 6px">سابقة (${past.length})</div>` + past.map(f => card(f, true)).join('') : '')
    + (!list.length ? '<div class="center-empty">لا توجد مهرجانات مسجّلة بعد — أضِف أول مهرجان أو فعالية.</div>' : '');
  const fa = document.getElementById('fx_add'); if (fa) fa.addEventListener('click', () => festivalModal(null));
  view().querySelectorAll('[data-fedit]').forEach(b => b.addEventListener('click', () => { const f = loadFestivals().find(x => String(x.id) === b.dataset.fedit); if (f) festivalModal(f); }));
  view().querySelectorAll('[data-fdel]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirm2('حذف هذا المهرجان/الفعالية؟')) return;
    saveFestivals(loadFestivals().filter(x => String(x.id) !== b.dataset.fdel));
    toast('حُذف'); screenFestivals();
  }));
}
function festivalModal(f) {
  openModal(f ? 'تعديل مهرجان/فعالية' : 'إضافة مهرجان/فعالية', `
    ${fInput('اسم المهرجان/الفعالية', 'fx_name', f && f.name)}
    ${fInput('التاريخ', 'fx_date', f && f.date, 'date')}
    ${fInput('المكان', 'fx_loc', f && f.location)}
    ${fTextarea('ملاحظات (اختياري)', 'fx_notes', f && f.notes)}
    <button class="btn" id="fx_save">حفظ</button>`, () => {
    document.getElementById('fx_save').addEventListener('click', saveHandler(() => {
      const name = val('fx_name').trim(); if (!name) { toast('اكتب اسم المهرجان/الفعالية'); return; }
      const list = loadFestivals();
      const obj = { name, date: val('fx_date') || '', location: val('fx_loc').trim(), notes: val('fx_notes').trim() };
      if (f) { const i = list.findIndex(x => String(x.id) === String(f.id)); if (i >= 0) list[i] = Object.assign({}, list[i], obj); }
      else { obj.id = 'fx' + new Date().getTime(); list.push(obj); }
      saveFestivals(list); closeModal(); toast('تم الحفظ'); screenFestivals();
    }));
  });
}

/* ===== فحول المراح — كل ذكر غرضه «فحل» (شراءً أو مولوداً أو تحويلاً) ===== */
function screenSires() {
  if (!can('animals', 'view')) { view().innerHTML = noPerm(); return; }
  // فحل خرج من الحظيرة (بيع/نفوق/اهداء/فقد/ذبح) ينتقل إلى 🗄️ الأرشيف ولا يظهر هنا إطلاقاً
  const present = sortAnimals(C.animals.filter(a => a.sex === 'male' && MrahiLogic.canonicalPurpose(a) === 'sire' && a.status === 'present' && (!animalFilter || a.type === animalFilter) && penMatches(a)));
  // فحل خارجي مجهول النوع يظهر في «الكل» فقط موسوماً، لا داخل كل نوع حتى يطابق عدد الشريحة قائمتها
  const extSires = animalPenFilter ? [] : loadExternalSires().filter(s => !animalFilter || s.type === animalFilter);
  const canEdit = can('animals', 'edit');
  const chainRow = (fatherText) => { const chain = fatherText ? sireLineageChain(fatherText) : []; return chain.length ? `<div class="li-sub lineage-row">🔗 النسب: ${chain.map(lineageItemHtml).join(' ← ')}</div>` : ''; };
  const card = (s) => {
    const kids = sireOffspring(s);
    const sons = kids.filter(k => k.sex === 'male').length, daughters = kids.filter(k => k.sex === 'female').length;
    const dams = sireMatedFemales(s);
    const extra = chainRow(s.father_name)
      + (kids.length ? `<div class="li-sub animal-line link" data-kids="${s.id}">👶 نتاجه: ${kids.length} (${sons} ذكور، ${daughters} إناث) — عرض</div>` : '')
      + (dams.length ? `<div class="li-sub animal-line link" data-dams="${s.id}">🐑 لقّح: ${dams.length} أنثى — عرض</div>` : '');
    return animalCard(s, extra);
  };
  const extCard = (s) => `<div class="card animal-row" style="margin:6px 0"><div class="animal-main">
      <div class="li-title">🌍 🐏 ${externalSireLabel(s)}</div>
      <div class="li-sub">${s.type ? arOf(TYPES, s.type) : 'نوع غير محدَّد — عدِّله لحصره بقائمة اختيار الأب الصحيحة'}</div>
      ${s.ownerName || s.ownerPhone ? `<div class="li-sub">👤 صاحبه: ${esc(s.ownerName) || '—'}${s.ownerPhone ? ' • 📞 ' + esc(s.ownerPhone) : ''}</div>` : ''}
      ${(() => { const kids = sireOffspring(s); const dams = sireMatedFemales(s); return (kids.length ? `<div class="li-sub link" data-extkids="${esc(s.id)}">👶 نتاجه: ${kids.length} — عرض</div>` : '') + (dams.length ? `<div class="li-sub link" data-extdams="${esc(s.id)}">🐑 لقّح: ${dams.length} أنثى — عرض</div>` : ''); })()}
      ${chainRow(s.fatherName)}
      ${s.notes ? `<div class="li-sub">📝 ${esc(s.notes)}</div>` : ''}
      ${canEdit ? `<div class="btn-row" style="margin-top:6px">
        ${s.ownerPhone ? `<a class="btn sm outline" href="tel:${esc(digitsOnly(s.ownerPhone))}">📞 اتصال</a>` : ''}
        <button class="btn sm outline" data-exedit="${s.id}">تعديل</button><button class="btn sm danger" data-exdel="${s.id}">حذف</button></div>` : ''}
    </div></div>`;
  view().innerHTML = typeChipsHtml(k => C.animals.filter(a => a.sex === 'male' && MrahiLogic.canonicalPurpose(a) === 'sire' && a.status === 'present' && (!k || a.type === k)).length + loadExternalSires().filter(s => !k || s.type === k).length) + penFilterHtml(a => a.sex === 'male' && MrahiLogic.canonicalPurpose(a) === 'sire') + `
    <div class="stats" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="stat green"><div class="n">${present.length}</div><div class="l">فحول في الحظيرة</div></div><div class="stat"><div class="n">${extSires.length}</div><div class="l">فحول خارج المراح</div></div></div>
    ${filterPrintHtml(present.concat(extSires))}
    <div class="btn-row" style="margin:8px 0">
      ${can('animals', 'add') ? `<button class="btn" id="s_addbuy">➕ إضافة فحل داخل المراح (شراء)</button>` : ''}
      ${canEdit ? `<button class="btn outline" id="s_addext">➕ إضافة فحل خارج المراح</button>` : ''}
    </div>
    ${sortBarHtml(present)}
    ${present.length ? `<div class="card"><h3>🏠 فحول في الحظيرة (${present.length})</h3>${groupedAnimalsHtml(present, card)}</div>` : ''}
    ${extSires.length ? `<div class="card"><h3>🌍 فحول خارج المراح (${extSires.length})</h3>${extSires.map(extCard).join('')}</div>` : ''}
`;
  bindCards(view());
  bindSortBar(screenSires);
  bindTypeChips(screenSires, () => { animalPenFilter = ''; try { localStorage.setItem('mrahi_f_pen', ''); } catch (e) {} }); bindPenFilter(screenSires);
  bindFilterPrint('الفحول', currentTypePenDesc() + (animalPenFilter ? ' • الخارجية خارج الحظيرة لا تظهر مع فلتر حظيرة' : '') + ' • ' + sortBasisLabel(), present.concat(extSires.map(s => Object.assign({ _extSire: true }, s))), true);
  view().querySelectorAll('[data-kids]').forEach(el => el.addEventListener('click', (e) => { e.stopPropagation(); const s = animalById(parseInt(el.dataset.kids, 10)); if (s) animalListModal('أبناء وبنات 🐏 ' + displayText(s), sireOffspring(s)); }));
  view().querySelectorAll('[data-dams]').forEach(el => el.addEventListener('click', (e) => { e.stopPropagation(); const s = animalById(parseInt(el.dataset.dams, 10)); if (s) animalListModal('الإناث التي لقّحها 🐏 ' + displayText(s), sireMatedFemales(s)); }));
  view().querySelectorAll('[data-extkids]').forEach(el => el.addEventListener('click', (e) => { e.stopPropagation(); const s = loadExternalSires().find(x => String(x.id) === el.dataset.extkids); if (s) animalListModal('نتاج الفحل الخارجي ' + externalSireText(s), sireOffspring(s)); }));
  view().querySelectorAll('[data-extdams]').forEach(el => el.addEventListener('click', (e) => { e.stopPropagation(); const s = loadExternalSires().find(x => String(x.id) === el.dataset.extdams); if (s) animalListModal('الإناث التي لقّحها ' + externalSireText(s), sireMatedFemales(s)); }));
  const ab = document.getElementById('s_addbuy'); if (ab) ab.addEventListener('click', () => { setHash('#/animal-edit/sire'); });
  const ae = document.getElementById('s_addext'); if (ae) ae.addEventListener('click', () => externalSireModal(null, animalFilter));
  view().querySelectorAll('[data-exedit]').forEach(b => b.addEventListener('click', () => { const s = loadExternalSires().find(x => String(x.id) === b.dataset.exedit); if (s) externalSireModal(s); }));
  view().querySelectorAll('[data-exdel]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirm2('حذف هذا الفحل الخارجي من السجل؟ (لا يمسّ أي تلقيح مسجَّل باسمه سابقاً)')) return;
    saveExternalSires(loadExternalSires().filter(x => String(x.id) !== b.dataset.exdel));
    toast('حُذف'); screenSires();
  }));
}
function externalSireModal(s, defaultType) {
  openModal(s ? 'تعديل فحل خارج المراح' : 'إضافة فحل خارج المراح', `
    ${fSelect('نوع الحلال', 'exs_type', TYPES, s ? (s.type || '') : (defaultType || (TYPES[0] && TYPES[0].k) || ''))}
    ${fInput('رقم/معرّف الفحل (اختياري)', 'exs_code', s && s.code)}
    ${fInput('اسم الفحل', 'exs_name', s && s.name)}
    ${fInput('اسم صاحبه (اختياري)', 'exs_owner', s && s.ownerName)}
    ${fInput('جوال صاحبه (اختياري)', 'exs_phone', s && s.ownerPhone, 'tel', 'inputmode="tel"')}
    ${fInput('الأب (اختياري — رقم/اسم فحل آخر داخل أو خارج المراح)', 'exs_father', s && s.fatherName)}
    ${fTextarea('ملاحظات (اختياري)', 'exs_notes', s && s.notes)}
    <button class="btn" id="exs_save">حفظ</button>`, () => {
    document.getElementById('exs_save').addEventListener('click', saveHandler(() => {
      const code = val('exs_code').trim(), name = val('exs_name').trim();
      if (!code && !name) { toast('اكتب رقم الفحل أو اسمه على الأقل'); return; }
      const list = loadExternalSires();
      const obj = { type: val('exs_type'), code, name, ownerName: val('exs_owner').trim(), ownerPhone: val('exs_phone').trim(), fatherName: val('exs_father').trim(), notes: val('exs_notes').trim() };
      if (s) { const i = list.findIndex(x => String(x.id) === String(s.id)); if (i >= 0) list[i] = Object.assign({}, list[i], obj); }
      else { obj.id = 'exs' + new Date().getTime(); list.push(obj); }
      saveExternalSires(list); closeModal(); toast('تم الحفظ'); screenSires();
    }));
  });
}

/* ===== الإناث — البالغات القابلات للتلقيح (منفصلات عن أمّهاتهن) ===== */
let femaleFilter = 'all';   // 'all' | 'mated' | 'produced' | 'notmated'
function screenFemales() {
  if (!can('animals', 'view')) { view().innerHTML = noPerm(); return; }
  // بلغت سن النضج حسب نوعها (نفس عمر حدّ البلوغ المُعتمَد في كل مكان — matureAgeFor) — أو بلا تاريخ ميلاد معروف = تُحسب بالغة احتياطاً
  const eligibleBase = (type) => (a) => { const m = matureAgeFor(a.type); return a.sex === 'female' && a.status === 'present' && (!type || a.type === type) && (isHerdMember(a) || !a.birth || !m || ageMonths(a.birth) >= m); };
  const eligibleFor = (type) => (a) => eligibleBase(type)(a) && penMatches(a);
  const all = C.animals.filter(eligibleFor(animalFilter));
  const matedIds = new Set(C.matings.map(m => m.animal_id));
  const producedIds = new Set(all.filter(a => offspringOfAnimal(a).length).map(a => a.id));
  const mated = all.filter(a => matedIds.has(a.id));
  const produced = all.filter(a => producedIds.has(a.id));
  const notMated = all.filter(a => !matedIds.has(a.id));
  const groups = { all, mated, produced, notmated: notMated };
  const list = sortAnimals(groups[femaleFilter] || all);
  const card = (a) => {
    const offs = offspringOfAnimal(a);
    const lastMating = C.matings.filter(m => m.animal_id === a.id).sort((x, y) => (y.date || '').localeCompare(x.date || ''))[0];
    const lastBirthOff = offs.slice().sort((x, y) => (y.birth || '').localeCompare(x.birth || ''))[0];
    const sireInfo = lastMating ? (lastMating.sire_name || lastMating.sire_code) : (lastBirthOff ? lastBirthOff.father_name : '');
    const sireAnimal = sireInfo ? MrahiLogic.uniqueAnimalByText(C.animals, sireInfo, 'male', a.type) : null;
    const extra = sireInfo ? `<div class="li-sub animal-line">🐏 ${offs.length ? 'آخر فحل' : 'آخر تلقيح'}: ${sireAnimal ? animalLink(sireAnimal, esc(sireInfo)) : esc(sireInfo)}</div>` : '';
    return animalCard(a, extra);
  };
  const chip = (k, label, n) => (!n && femaleFilter !== k && k !== 'all') ? '' : `<span class="chip ${femaleFilter === k ? 'active' : ''}" data-ff="${k}">${label} (${n})</span>`;
  view().innerHTML = typeChipsHtml(k => C.animals.filter(eligibleBase(k)).length) + penFilterHtml(eligibleBase('')) + `<div class="muted" style="margin:8px 0">الإناث بالحظيرة والبالغات سنّ النضج</div>
    <div class="stats" style="grid-template-columns:repeat(3,minmax(0,1fr))">
      <div class="stat green"><div class="n">${mated.length}</div><div class="l">ملقّحة</div></div>
      <div class="stat blue"><div class="n">${produced.length}</div><div class="l">معها مواليد</div></div>
      <div class="stat amber"><div class="n">${notMated.length}</div><div class="l">لم تُلقّح بعد</div></div>
    </div>
    <div class="chips">${chip('all', 'الكل', all.length)}${chip('mated', 'ملقّحة', mated.length)}${chip('produced', 'معها مواليد', produced.length)}${chip('notmated', 'لم تُلقّح', notMated.length)}</div>
    <div class="muted" style="margin:8px 0">العدد: ${list.length}</div>${sortBarHtml(list)}${filterPrintHtml(list)}
    ${list.length ? groupedAnimalsHtml(list, card) : noItem()}`;
  bindSortBar(screenFemales);
  bindPenFilter(screenFemales);
  bindFilterPrint('الإناث', currentTypePenDesc() + ' • ' + ({all:'الكل',mated:'ملقّحة',produced:'معها مواليد',notmated:'لم تُلقّح'}[femaleFilter] || '') + ' • ' + sortBasisLabel(), list, true);
  view().querySelectorAll('[data-ff]').forEach(c => c.addEventListener('click', () => { femaleFilter = c.dataset.ff; screenFemales(); }));
  bindTypeChips(screenFemales, () => { femaleFilter = 'all'; animalPenFilter = ''; try { localStorage.setItem('mrahi_f_pen', ''); } catch (e) {} });
  bindCards(view());
  view().querySelectorAll('[data-off]').forEach(el => el.addEventListener('click', (e) => { e.stopPropagation(); offspringListModal(parseInt(el.dataset.off, 10)); }));
}

/* ===== المواليد — لسّه يتبعون أمّهم (غير محتسَبين في «في الحظيرة») ===== */
let newbornSexFilter = 'all';   // 'all' | 'male' | 'female'
let newbornAgeFilter = 'all';   // 'all' | 'lt1' | '1to3' | '3to6' | 'gt6'
function screenNewborns() {
  if (!can('animals', 'view')) { view().innerHTML = noPerm(); return; }
  // فحل مُعيَّن (purpose='sire') بالغ فعلاً لكنه غير محتسَب بسبب إيقاف «احتساب الفحول» من الإعدادات لا يظهر هنا —
  // هذا استبعاد سياسة إعداد، لا صغيراً حقيقياً "لسّه يتبع أمّه"؛ مكانه الوحيد 🐏 الفحول. الفحل الصغير فعلاً (لم يبلغ بعد) يبقى يظهر كالمعتاد.
  const newbornBase = (type) => (a) => isNewborn(a) && (!type || a.type === type);
  const newbornFor = (type) => (a) => newbornBase(type)(a) && penMatches(a);
  const all = C.animals.filter(newbornFor(animalFilter));
  const males = all.filter(a => a.sex === 'male');
  const females = all.filter(a => a.sex === 'female');
  // العتبة الأخيرة تتبع «عمر حدّ البلوغ» المُعدّ فعلياً (للنوع المحدَّد، أو أكبر عتبة معدّة بين الأنواع الظاهرة عند اختيار «الكل») —
  // بدل رقم ثابت (٦ أشهر) قد لا يطابق إعداد المستخدم أصلاً، فيبدو المولود «غادر» عند عمر مختلف عمّا تُظهره الشريحة.
  const cfgAges = TYPES.filter(t => !animalFilter || t.k === animalFilter).map(t => countRuleFor(t.k)).filter(r => r.mode === 'age' && r.age > 0).map(r => r.age);
  const lastCut = cfgAges.length ? Math.max(...cfgAges) : 6;
  const ageBucket = (a) => { if (!a.birth) return 'unknown'; const m = ageMonths(a.birth); if (m < 1) return 'lt1'; if (m < 3) return '1to3'; if (m < lastCut) return '3to6'; return 'gt6'; };
  const byAge = { all, lt1: [], '1to3': [], '3to6': [], gt6: [] };
  all.forEach(a => { const b = ageBucket(a); if (byAge[b]) byAge[b].push(a); });
  let list = filterBySex(all, newbornSexFilter);
  if (newbornAgeFilter !== 'all') list = list.filter(a => ageBucket(a) === newbornAgeFilter);
  list = sortAnimals(list);
  const card = (a) => animalCard(a);
  const sexCount = (k) => all.filter(a => (k === 'all' || a.sex === k) && (newbornAgeFilter === 'all' || ageBucket(a) === newbornAgeFilter)).length;
  const ageCount = (k) => all.filter(a => (newbornSexFilter === 'all' || a.sex === newbornSexFilter) && (k === 'all' || ageBucket(a) === k)).length;
  const sexChip = (k, label) => { const n = sexCount(k); return (!n && newbornSexFilter !== k && k !== 'all') ? '' : `<span class="chip ${newbornSexFilter === k ? 'active' : ''}" data-nsex="${k}">${label} (${n})</span>`; };
  const ageChip = (k, label) => { const n = ageCount(k); return (!n && newbornAgeFilter !== k && k !== 'all') ? '' : `<span class="chip ${newbornAgeFilter === k ? 'active' : ''}" data-nage="${k}">${label} (${n})</span>`; };
  view().innerHTML = typeChipsHtml(k => C.animals.filter(newbornBase(k)).length) + penFilterHtml(newbornBase('')) + `<div class="muted" style="margin:8px 0">تابع لأمه فقط — لا يدخل عدد الحظيرة</div>
    <div class="stats" style="grid-template-columns:repeat(3,minmax(0,1fr))">
      <div class="stat"><div class="n">${males.length}</div><div class="l">👦 ذكور</div></div>
      <div class="stat"><div class="n">${females.length}</div><div class="l">👧 إناث</div></div>
      <div class="stat green"><div class="n">${all.length}</div><div class="l">المجموع</div></div>
    </div>
    <div class="chips">${sexChip('all', 'الكل')}${sexChip('male', '♂ ذكور')}${sexChip('female', '♀ إناث')}</div>
    <div class="chips" style="margin-top:6px">${ageChip('all', 'كل الأعمار')}${ageChip('lt1', 'أقل من شهر')}${ageChip('1to3', '١-٣ أشهر')}${ageChip('3to6', `٣-${lastCut} أشهر`)}${ageChip('gt6', `أكبر من ${lastCut} أشهر`)}</div>
    <div class="muted" style="margin:8px 0">العدد: ${list.length}</div>${sortBarHtml(list)}${filterPrintHtml(list)}
    ${list.length ? groupedAnimalsHtml(list, card) : noItem()}`;
  bindSortBar(screenNewborns);
  bindTypeChips(screenNewborns, () => { newbornSexFilter = 'all'; newbornAgeFilter = 'all'; animalPenFilter = ''; try { localStorage.setItem('mrahi_f_pen', ''); } catch (e) {} }); bindPenFilter(screenNewborns);
  bindFilterPrint('المواليد', currentTypePenDesc() + ' • ' + ({all:'كل الجنسين',male:'ذكور',female:'إناث'}[newbornSexFilter] || '') + ' • عمر ' + ({all:'كل الأعمار',lt1:'أقل من شهر','1to3':'١-٣ أشهر','3to6':'٣-' + lastCut + ' أشهر',gt6:'أكبر من ' + lastCut + ' أشهر'}[newbornAgeFilter] || newbornAgeFilter) + ' • ' + sortBasisLabel(), list, true);
  view().querySelectorAll('[data-nsex]').forEach(c => c.addEventListener('click', () => { newbornSexFilter = c.dataset.nsex; screenNewborns(); }));
  view().querySelectorAll('[data-nage]').forEach(c => c.addEventListener('click', () => { newbornAgeFilter = c.dataset.nage; screenNewborns(); }));
  bindCards(view());
}
function filterBySex(arr, sex) { return sex === 'all' ? arr : arr.filter(a => a.sex === sex); }
let bulkOp = 'vaccinate';
let bulkRows = [];          // قائمة الرؤوس المُجهَّزة للإضافة الجماعية: {sex, code}
const bulkSel = new Set();
const BULK_PERM = { vaccinate: ['vaccines', 'edit'], mate: ['breeding', 'edit'], treat: ['treatments', 'edit'], sell: ['animals', 'edit'], buy: ['animals', 'add'] };
// توليد معرّفات تسلسلية: بادئة + (start, start+1, …). بلا بداية ⇒ 1..count
function genSeq(prefix, start, count) { const out = []; const s = parseInt(start, 10); for (let i = 0; i < count; i++) { const num = isNaN(s) ? (i + 1) : (s + i); out.push((String(prefix || '') + num).trim()); } return out; }
const idkindFor = (code) => /^\d+$/.test(String(code)) ? 'number' : 'tag';
// اقتراح بداية الترقيم: أكبر رقم مستخدم (ضمن نفس البادئة) + 1. فارغ إن لا يوجد.
function suggestStart(prefix) {
  const p = String(prefix || '');
  let max = 0, found = false;
  for (const a of C.animals) {
    const code = String(a.code || '');
    if (p && code.indexOf(p) !== 0) continue;
    const tail = code.slice(p.length);
    if (/^\d+$/.test(tail)) { const n = parseInt(tail, 10); if (n >= max) { max = n; found = true; } }
  }
  return found ? max + 1 : '';
}
function screenBulk(arg) {
  const ops = [
    { k: 'vaccinate', ar: '💉 تطعيم' }, { k: 'mate', ar: '❤ تلقيح' }, { k: 'treat', ar: '💊 علاج' },
    { k: 'sell', ar: '💰 بيع' }, { k: 'buy', ar: '🛒 إضافة' },
  ].filter(o => can(BULK_PERM[o.k][0], BULK_PERM[o.k][1]));
  if (!ops.length) { view().innerHTML = noPerm(); return; }
  if (arg && ops.find(o => o.k === arg)) bulkOp = arg;          // فتح مباشر على عملية محدّدة (#/bulk/buy)
  else if (!ops.find(o => o.k === bulkOp)) bulkOp = ops[0].k;
  view().innerHTML = `<div class="chips">${ops.map(o => `<span class="chip ${bulkOp === o.k ? 'active' : ''}" data-op="${o.k}">${o.ar}</span>`).join('')}</div><div id="bulkBody"></div>`;
  view().querySelectorAll('[data-op]').forEach(c => c.addEventListener('click', () => { bulkOp = c.dataset.op; bulkSel.clear(); bulkRows = []; screenBulk(); }));
  renderBulkBody();
}
function renderBulkBody() {
  const body = document.getElementById('bulkBody');
  if (bulkOp === 'buy') {
    body.innerHTML = `<div class="card compact-form"><h3>حقول مشتركة لكل الرؤوس</h3><div class="form-grid">
      ${fSelect('نوع الحلال', 'bk_type', TYPES, animalFilter || 'sheep')}
      ${penField('bk_pen', '', animalFilter || 'sheep', 'الحظيرة')}
      ${fSelect('المصدر', 'bk_source', SOURCE, 'born')}
      ${fInput('التاريخ (شراء/ميلاد)', 'bk_date', todayStr(), 'date')}
      ${fInput('اللون (اختياري)', 'bk_color', '')}
      ${fInput('سعر الرأس (اختياري)', 'bk_price', '', 'number', 'min="0" step="any" inputmode="decimal"')}</div></div>
     <div class="card compact-form"><h3>أضِف دفعة</h3><div class="form-grid">
      ${fSelect('الجنس', 'bk_sex', SEX, 'female')}
      ${fInput('العدد', 'bk_count', '', 'number', 'min="1" inputmode="numeric"')}</div>
      <div class="chips"><span class="chip active" data-bm="none">⭕ بدون ترقيم</span><span class="chip" data-bm="num">🔢 بترقيم</span></div>
      <div id="bmNone" class="muted" style="font-size:.82rem">تُضاف بلا رقم — رقّمها لاحقاً متى شئت (الصغار/الذكور غالباً لا تُرقَّم).</div>
      <div id="bmNum" class="hidden"><div class="num-box"><div class="num-title">🏷️ الرقم والترقيم</div><div class="num-grid">
        ${fInput('بداية الترقيم', 'bk_start', '', 'number', 'inputmode="numeric"')}
        ${fInput('بادئة قبل الرقم (اختياري)', 'bk_prefix', '')}
        ${tagColorField('لون الرقم', 'bk_tagcolor', lastTagDefaults().tag_color)}
        ${tagShapeField('شكل الرقم/الوسم (صورة)', 'bk_tagshape', lastTagDefaults().tag_shape, lastTagDefaults().tag_color)}
        ${fSelect('مكان الرقم', 'bk_tagplace', TAG_PLACES, lastTagDefaults().tag_place, '— غير محدّد —')}
        ${fInput('تاريخ الترقيم', 'bk_codedate', todayStr(), 'date')}
        ${fInput('تاريخ الانضمام للحظيرة', 'bk_joineddate', todayStr(), 'date', '', 'num-span')}
        </div><div id="bk_hint" class="muted" style="font-size:.82rem;margin-top:4px"></div></div></div>
      <button class="btn outline" id="bk_addrows" style="margin-top:8px">➕ أضِف للقائمة</button></div>
     <div class="card"><h3>القائمة (<span id="bk_rowcount">0</span>)</h3>
      <div id="bk_rows"></div>
      <div id="bk_renumbar" style="display:none;gap:8px;align-items:center;margin-top:8px">
        ${fInput('رقّم الكل من', 'bk_renum', '', 'number', 'inputmode="numeric"')}
        <button class="btn sm outline" id="bk_renumbtn" style="white-space:nowrap;margin-top:22px">♻ رقّم الكل</button></div>
      <button class="btn" id="bk_save" style="margin-top:8px">💾 حفظ الكل</button></div>`;
    let bmode = 'none';   // الافتراضي: بدون ترقيم — لا نفرض أرقاماً
    const setHint = () => {
      const h = document.getElementById('bk_hint'); if (!h) return;
      const s = suggestStart('');
      const startEl = document.getElementById('bk_start');
      if (startEl && startEl.value.trim() === '' && s !== '') startEl.value = String(s);   // اقتراح أوّلي قابل للتعديل
      h.innerHTML = s !== '' ? `اقتراح يبدأ من ${s} — عدّله، أو عدّل رقم أي سطر في القائمة.` : 'اكتب البداية التي تريدها، ويمكنك تعديل رقم أي سطر لاحقاً.';
    };
    body.querySelectorAll('[data-bm]').forEach(c => c.addEventListener('click', () => {
      bmode = c.dataset.bm;
      body.querySelectorAll('[data-bm]').forEach(x => x.classList.toggle('active', x.dataset.bm === bmode));
      document.getElementById('bmNum').classList.toggle('hidden', bmode !== 'num');
      document.getElementById('bmNone').classList.toggle('hidden', bmode !== 'none');
      if (bmode === 'num') setHint();
    }));
    const renderRows = () => {
      document.getElementById('bk_rowcount').textContent = bulkRows.length;
      document.getElementById('bk_save').textContent = `💾 حفظ الكل (${bulkRows.length})`;
      const box = document.getElementById('bk_rows');
      box.innerHTML = bulkRows.length
        ? bulkRows.map((r, i) => `<div style="display:flex;align-items:center;gap:8px;padding:6px 2px;border-bottom:1px solid #eee">
            <span class="muted" style="min-width:42px">${arOf(SEX, r.sex)}</span>
            <input data-rowcode="${i}" value="${esc(r.code)}" placeholder="بدون رقم — اكتبه إن شئت" inputmode="text" style="flex:1;padding:8px;border:1px solid #ddd;border-radius:8px;font:inherit">
            <button class="btn sm danger" data-rmrow="${i}">✕</button></div>`).join('')
        : '<div class="muted">لم تُضف رؤوس بعد. اختر الجنس والعدد ثم «أضِف للقائمة».</div>';
      // تعديل رقم أي سطر مباشرةً (بلا إعادة رسم كي لا يفقد التركيز)
      box.querySelectorAll('[data-rowcode]').forEach(el => el.addEventListener('input', () => { const i = parseInt(el.dataset.rowcode, 10); if (bulkRows[i]) bulkRows[i].code = asciiDigits(el.value).trim(); }));
      box.querySelectorAll('[data-rmrow]').forEach(b => b.addEventListener('click', () => { bulkRows.splice(parseInt(b.dataset.rmrow, 10), 1); renderRows(); }));
      const bar = document.getElementById('bk_renumbar'); if (bar) bar.style.display = bulkRows.length ? 'flex' : 'none';
    };
    bindPenField('bk_pen');
    { const bt = document.getElementById('bk_type'); if (bt) bt.addEventListener('change', () => rebuildPen('bk_pen', val('bk_type'))); }
    // ♻ رقّم الكل من رقم واحد بضغطة (يغيّر أرقام جميع الرؤوس دفعة واحدة)
    document.getElementById('bk_renumbtn').addEventListener('click', () => {
      if (!bulkRows.length) return;
      const startRaw = val('bk_renum').trim();
      if (startRaw === '') { toast('اكتب رقم البداية'); return; }
      const codes = genSeq(val('bk_prefix'), startRaw, bulkRows.length);
      bulkRows.forEach((r, i) => { r.code = codes[i]; });
      renderRows();
      toast('أُعيد ترقيم الكل');
    });
    document.getElementById('bk_addrows').addEventListener('click', () => {
      const sex = val('bk_sex');
      const n = parseInt(val('bk_count'), 10) || 0; if (n <= 0) { toast('أدخل العدد'); return; }
      if (bmode === 'num') {
        const startRaw = val('bk_start').trim();
        if (startRaw === '') { toast('اكتب بداية الترقيم، أو اختر «بدون ترقيم»'); clearSaveBusy(); return; }   // لا نفرض رقماً
        genSeq(val('bk_prefix'), startRaw, n).forEach(code => bulkRows.push({ sex, code }));
        const last = parseInt(startRaw, 10); if (!isNaN(last)) { const el = document.getElementById('bk_start'); if (el) el.value = String(last + n); }  // قدّم البداية للدفعة التالية
      } else {
        for (let i = 0; i < n; i++) bulkRows.push({ sex, code: '' });   // بدون ترقيم
      }
      document.getElementById('bk_count').value = '';
      renderRows();
    });
    document.getElementById('bk_save').addEventListener('click', saveHandler(async () => {
      if (!bulkRows.length) { toast('أضِف رؤوساً للقائمة أولاً'); return; }
      document.querySelectorAll('[data-rowcode]').forEach(el => { const i = parseInt(el.dataset.rowcode, 10); if (bulkRows[i]) bulkRows[i].code = asciiDigits(el.value).trim(); });   // التقط أي تعديل
      if (codeColorBlocked(bulkRows.map(r => ({ code: r.code, tag_color: r.code ? val('bk_tagcolor') : '', tag_shape: r.code ? val('bk_tagshape') : '' })), null)) return;
      if (!await confirm2(`حفظ ${bulkRows.length} رأساً؟`)) return;
      const pen = penValue('bk_pen', val('bk_type')), src = val('bk_source'), datev = val('bk_date') || null;
      const base = { type: val('bk_type'), pen_id: pen, source: src, status: 'present', color: val('bk_color').trim(),
        birth: src === 'born' ? datev : null, buy_date: src === 'purchased' ? datev : null,
        buy_price: val('bk_price') !== '' ? parseFloat(val('bk_price')) : null };
      const rows = bulkRows.slice();
      const ok = await guard(async () => { for (let ri = 0; ri < rows.length; ri++) { const r = rows[ri]; await dbInsert('animals', { client_token: formSaveToken('bk_save', 'row' + ri), ...base, sex: r.sex, idkind: idkindFor(r.code), code: r.code, name: '', mother_id: null, father_name: '', notes: '', tag_color: r.code ? val('bk_tagcolor') : '', tag_shape: r.code ? val('bk_tagshape') : '', tag_place: r.code ? val('bk_tagplace') : '', code_date: r.code ? (val('bk_codedate') || todayStr()) : null, joined_date: src === 'born' ? null : (val('bk_joineddate') || datev || todayStr()) }); } });
      if (ok) { bulkRows.length = 0; lastPen = pen; try { localStorage.setItem('mrahi_last_pen', pen == null ? '' : String(pen)); } catch (e) {} bulkSel.clear(); finishSave(`تم حفظ ${rows.length} رأساً ✅`, () => setHash('#/animals'), () => refreshKeys(['animals'])); }
    }));
    renderRows();
    return;
  }
  let form = '';
  if (bulkOp === 'vaccinate') {
    if (!C.vaccineTypes.length) { body.innerHTML = '<div class="center-empty">عرّف أنواع التطعيمات أولاً من «أنواع التطعيمات».</div>'; return; }
    const typeOpts = C.vaccineTypes.map(v => ({ k: String(v.id), ar: `${v.name} (${vtWithdrawDays(v)}ي)` }));
    form = `${fSelect('التطعيم', 'bk_type', typeOpts, '', '— اختر —')}${fInput('تاريخ التطعيم', 'bk_date', todayStr(), 'date')}${fInput('موعد الجرعة القادمة (اختياري)', 'bk_next', '', 'date')}${fTextarea('ملاحظات', 'bk_notes', '')}`;
  } else if (bulkOp === 'mate') {
    form = `${fInput('رقم الفحل', 'bk_sirecode', '')}${fInput('اسم الفحل', 'bk_sirename', '')}${fInput('تاريخ التلقيح', 'bk_date', todayStr(), 'date')}<div class="check"><input type="checkbox" id="bk_preg" checked><label for="bk_preg" style="margin:0">بدء متابعة الحمل لكل بهيمة</label></div>${fTextarea('ملاحظات', 'bk_notes', '')}`;
  } else if (bulkOp === 'treat') {
    form = `${fInput('نوع العلاج', 'bk_ttype', '')}${fInput('اسم العلاج', 'bk_med', '')}${fInput('مدة التحريم (أيام)', 'bk_days', '', 'number', 'min="0"')}${fInput('تاريخ العلاج', 'bk_date', todayStr(), 'date')}${fInput('موعد الجرعة القادمة (اختياري)', 'bk_tnext', '', 'date')}${fInput('الإجراء', 'bk_action', '')}${fTextarea('ملاحظات', 'bk_notes', '')}`;
  } else if (bulkOp === 'sell') {
    form = `${fInput('تاريخ البيع', 'bk_date', todayStr(), 'date')}${fInput('سعر البيع للرأس (اختياري)', 'bk_price', '', 'number', 'min="0" step="any" inputmode="decimal"')}`;
  }
  let cands = C.animals.filter(a => a.status === 'present');
  if (bulkOp === 'mate') cands = cands.filter(a => a.sex === 'female' && inHerdCount(a) && !C.pregnancies.some(p => p.animal_id === a.id && p.status === 'monitoring'));
  cands.sort((a, b) => b.id - a.id);
  const listHtml = cands.length ? cands.map(a => `<label class="bulk-row"><input type="checkbox" data-sel="${a.id}" ${bulkSel.has(a.id) ? 'checked' : ''}><span>${display(a)} <span class="muted">${arOf(TYPES, a.type)}${animalPenName(a) ? ' • ' + esc(animalPenName(a)) : ''}</span></span></label>`).join('') : '<div class="muted">لا توجد بهائم مطابقة.</div>';
  body.innerHTML = `<div class="card"><h3>بيانات العملية</h3>${form}</div>
    <div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">اختر البهائم</h3>${cands.length ? '<button class="btn sm outline" id="bk_all">تحديد/إلغاء الكل</button>' : ''}</div>
      ${cands.length ? `${fInput('🔍 بحث (رقم/حظيرة)', 'bk_search', '')}` : ''}
      <div class="muted" id="bk_count" style="margin:4px 0">المحدد: ${bulkSel.size}</div><div id="bk_list">${listHtml}</div></div>
    <button class="btn" id="bk_apply">تطبيق على المحدد (${bulkSel.size})</button>`;
  const refresh = () => { document.getElementById('bk_count').textContent = 'المحدد: ' + bulkSel.size; document.getElementById('bk_apply').textContent = 'تطبيق على المحدد (' + bulkSel.size + ')'; };
  { const se = document.getElementById('bk_search'); if (se) se.addEventListener('input', () => { const t = asciiDigits(se.value).trim().toLowerCase(); body.querySelectorAll('#bk_list .bulk-row').forEach(r => { r.style.display = (!t || r.textContent.toLowerCase().includes(t)) ? '' : 'none'; }); }); }
  body.querySelectorAll('[data-sel]').forEach(cb => cb.addEventListener('change', () => { const id = parseInt(cb.dataset.sel, 10); cb.checked ? bulkSel.add(id) : bulkSel.delete(id); refresh(); }));
  const allBtn = document.getElementById('bk_all'); if (allBtn) allBtn.addEventListener('click', () => { const all = cands.every(a => bulkSel.has(a.id)); cands.forEach(a => all ? bulkSel.delete(a.id) : bulkSel.add(a.id)); renderBulkBody(); });
  document.getElementById('bk_apply').addEventListener('click', saveHandler(bulkApply));
}
async function bulkApply() {
  const ids = [...bulkSel];
  if (!ids.length) { toast('اختر بهيمة واحدة على الأقل'); clearSaveBusy(); return; }
  // تلقيح جماعي بفحل واحد: المحدد من نوع حلال واحد فقط، حتى لا يلقّح فحل نوعاً آخر
  if (bulkOp === 'mate') { const bad = ids.map(id => animalById(id)).filter(a => !a || a.sex !== 'female' || !inHerdCount(a) || C.pregnancies.some(p => p.animal_id === a.id && p.status === 'monitoring')); if (bad.length) { toast('في المحدد ' + bad.length + ' غير مؤهلة للتلقيح (صغيرة/غير محتسَبة أو لديها حمل تحت المتابعة) — أعد الاختيار'); clearSaveBusy(); return; } const types = [...new Set(ids.map(id => (animalById(id) || {}).type).filter(Boolean))]; if (types.length > 1) { toast('اختر إناثاً من نوع حلال واحد للتلقيح الجماعي بفحل واحد'); return; } }
  const d = val('bk_date');
  if (!d) { toast('أدخل التاريخ'); clearSaveBusy(); return; }
  let vt = null;
  if (bulkOp === 'vaccinate') { vt = C.vaccineTypes.find(x => x.id === parseInt(val('bk_type'), 10)); if (!vt) { toast('اختر التطعيم'); return; } }
  // تحذير التحريم عند البيع الجماعي: إن كان بين المحدد بهائم تحت تحريم دواء
  if (bulkOp === 'sell') { const under = ids.filter(id => withdrawalActiveOn(id, d)); if (under.length && !await confirm2(`⚠️ ${under.length} من ${ids.length} بهيمة تحت تحريم دواء في هذا التاريخ (لا يُنصح ببيعها/ذبحها قبل انتهائه). متابعة البيع؟`, { danger: true })) return; }
  if (!await confirm2(`تطبيق العملية على ${ids.length} بهيمة؟`)) return;
  const notes = document.getElementById('bk_notes') ? val('bk_notes').trim() : '';
  const ok = await guard(async () => {
    for (const id of ids) {
      const a = animalById(id); if (!a) continue;
      if (bulkOp === 'vaccinate') await dbInsert('vaccinations', { client_token: formSaveToken('bk_apply', 'vacc' + id), animal_id: id, type_id: vt.id, date: d, withdrawal_end: addDays(d, vtWithdrawDays(vt)), next_due: val('bk_next') || null, notes });
      else if (bulkOp === 'mate') { await dbInsert('matings', { client_token: formSaveToken('bk_apply', 'mate' + id), animal_id: id, date: d, sire_code: val('bk_sirecode').trim(), sire_name: val('bk_sirename').trim(), notes }); if (document.getElementById('bk_preg').checked) { const g = gestOf(a.type); await dbInsert('pregnancies', { client_token: formSaveToken('bk_apply', 'preg' + id), animal_id: id, mating_date: d, gest: g, expected: addDays(d, g), status: 'monitoring', notes }); } }
      else if (bulkOp === 'treat') { const days = num('bk_days'); await dbInsert('treatments', { client_token: formSaveToken('bk_apply', 'treat' + id), animal_id: id, treatment_type: val('bk_ttype').trim(), med_name: val('bk_med').trim(), withdrawal_days: days, date: d, withdrawal_end: addDays(d, days), next_due: val('bk_tnext') || null, action: val('bk_action').trim(), notes }); }
      else if (bulkOp === 'sell') { const price = val('bk_price') !== '' ? parseFloat(val('bk_price')) : null; await dbUpdate('animals', id, MrahiLogic.animalStatusPatch('sold', { sale_date: d, sale_price: price })); }
    }
  });
  if (ok) { bulkSel.clear(); finishSave(`تم الحفظ ✅ طُبّقت العملية على ${ids.length} بهيمة`, () => setHash('#/animals'), () => refreshKeys(['animals', 'matings', 'pregnancies', 'vaccinations', 'treatments'])); }
}

/* ===== قائمتا الهيدر: ⋮ إدارة الحلال · ☰ الإدارة البحتة ===== */
const menuSearch = { quick: '', settings: '' };   // نص البحث الحالي لكل قائمة (يُمسح عند مغادرة الشاشة)
const MENU_BG = { breeding: '#e8f5e9', health: '#e3f2fd', tools: '#fff8e1', herd: '#e8f5e9', security: '#ffebee', data: '#f3e5f5', app: '#eceff1' };
// وجهات القوائم الخاصة (__checkupdate/__feedback) — مصدر وحيد يستخدمه ⋮/☰ وشاشة خريطة التطبيق معاً
function menuGoHandler(h) {
  if (h === '__checkupdate') return (typeof window.mrahiCheckUpdate === 'function') ? window.mrahiCheckUpdate() : toast('التحديث متاح في تطبيق الجوال');
  if (h === '__feedback') { const v = window.MRAH_VERSION || ''; const subj = encodeURIComponent('ملاحظات حلالي' + (v ? ' — نسخة ' + v : '')); const body = encodeURIComponent('اكتب ملاحظتك أو اقتراحك هنا:\n\n\n——————\nنسخة التطبيق: ' + v); location.href = 'mailto:alaoufi@gmail.com?subject=' + subj + '&body=' + body; return; }
  setHash(h);
}
// حالة طيّ أقسام القائمتين محفوظة محلياً على الجهاز (قرار مالك 2026-12-29:
// كل قسم يتمدد وينكمش بالضغط على عنوانه)
function loadMenuSections() { try { const v = JSON.parse(localStorage.getItem('mrahi_menu_sections')); return (v && typeof v === 'object') ? v : {}; } catch (e) { return {}; } }
function saveMenuSections(state) { try { localStorage.setItem('mrahi_menu_sections', JSON.stringify(state || {})); } catch (e) {} }
// عارض عام لقائمتي ⋮ و☰: عنوان كل قسم زر بسهم يتمدد وينكمش، مع بحث نصّي فوري
function renderMenuScreen(menuKey, cats, extraHtml, searchCats) {
  extraHtml = extraHtml || '';
  // قرار مالك 2026-12-29: معلومات الحساب وحالة الاتصال أعلى ☰ الإدارية فقط،
  // لا في الرئيسية ولا في ⋮ إدارة الحلال.
  view().innerHTML = (menuKey === 'settings' && internetVersionVisible() ? subscriptionBannerHtml() : '') + extraHtml
    + `<div class="field" style="margin-bottom:10px"><input id="menuSearchInput" placeholder="🔍 ابحث عن أي خدمة في التطبيق..." value="${esc(menuSearch[menuKey] || '')}"></div>`
    + `<div id="menuBody"></div>`;
  const renderBody = () => {
    const body = document.getElementById('menuBody'); if (!body) return;
    const q = (menuSearch[menuKey] || '').trim();
    if (q) {
      // بحث واحد يغطي كل خدمات التطبيق (القائمتين + بنود إعدادات الحظيرة الفرعية)
      // مهما كانت القائمة المفتوحة — فلا يحتاج المستخدم معرفة مكان الخدمة مسبقاً.
      // القسم المطابق يُفتح ويُحفظ مفتوحاً، ونتيجته مبرزة.
      const matches = MrahiLogic.searchMenuItems(searchCats || cats, q);
      if (matches.length) {
        const state = loadMenuSections();
        let changed = false;
        cats.forEach(c => {
          if (matches.some(m => m[2] === c.title) && state[menuKey + ':' + c.key] !== true) { state[menuKey + ':' + c.key] = true; changed = true; }
        });
        if (changed) saveMenuSections(state);
        const groups = [];
        matches.forEach(m => {
          let g = groups.find(x => x.title === m[2]);
          if (!g) { g = { title: m[2], key: m[3], items: [] }; groups.push(g); }
          g.items.push(m);
        });
        body.innerHTML = groups.map(g => {
          const bg = MENU_BG[g.key] || 'var(--card)';
          return `<div class="menu-section" style="background:${bg}"><span>${g.title}</span><span class="menu-count">${g.items.length} بند</span><span class="menu-chevron">▾</span></div>`
            + g.items.map(([l, h]) => `<div class="card click menu-row menu-hit" data-go="${h}"><div class="li-title">${l}</div><span class="menu-arrow">‹</span></div>`).join('');
        }).join('');
      } else {
        body.innerHTML = '<div class="muted" style="padding:12px 4px">لا توجد نتائج مطابقة.</div>';
      }
    } else {
      // عنوان كل قسم زر بسهم: يتمدد وينكمش بالضغط، وحالته محفوظة محلياً.
      // الافتراضي أول قسم مفتوح وبقيتها منكمشة حتى يغيّرها المستخدم.
      const visible = cats.filter(c => c.items.length);
      const state = loadMenuSections();
      body.innerHTML = visible.map((c, idx) => {
        const bg = MENU_BG[c.key] || 'var(--card)';
        const id = menuKey + ':' + c.key;
        const open = MrahiLogic.menuSectionOpen(state, id, idx === 0);
        return `<button type="button" class="menu-section menu-toggle" style="background:${bg}" data-section="${id}" data-default-open="${idx === 0 ? '1' : '0'}" aria-expanded="${open ? 'true' : 'false'}"><span>${c.title}</span><span class="menu-count">${c.items.length} بند</span><span class="menu-chevron">▾</span></button>`
          + (open ? c.items.map(([l, h]) => `<div class="card click menu-row" data-go="${h}"><div class="li-title">${l}</div><span class="menu-arrow">‹</span></div>`).join('') : '');
      }).join('');
      body.querySelectorAll('[data-section]').forEach(b => b.addEventListener('click', () => {
        saveMenuSections(MrahiLogic.toggleMenuSection(loadMenuSections(), b.dataset.section, b.dataset.defaultOpen === '1'));
        renderBody();
      }));
    }
    body.querySelectorAll('[data-go]').forEach(c => c.addEventListener('click', () => menuGoHandler(c.dataset.go)));
  };
  { const si = document.getElementById('menuSearchInput'); if (si) si.addEventListener('input', () => { menuSearch[menuKey] = si.value; renderBody(); }); }
  // عناصر extraHtml (مثل بطاقة التحديث) ثابتة ولا تُعاد رسمتها — تُربط مرّة واحدة فقط هنا لتفادي تكرار المستمعين
  view().querySelectorAll('[data-go]').forEach(c => { if (!c.closest('#menuBody')) c.addEventListener('click', () => menuGoHandler(c.dataset.go)); });
  renderBody();
}
// ⋮ إدارة الحلال — حظائر وحلال ومواليد وفحول وإناث وأرشيف وخدمات وعمليات الحلال فقط
// (قرار مالك 2026-12-29: ☰ إدارية بحتة، و⋮ إدارة الحلال؛ لا تكرار ولا خلط)
function quickMenuCats() {
  const I = (cond, label, hash, kw) => cond ? [label, hash, kw || ''] : null;
  const anyView = can('animals', 'view') || can('breeding', 'view') || can('vaccines', 'view') || can('treatments', 'view');
  return [
    { key: 'breeding', title: '🐑 إدارة الحلال', items: [
      I(can('animals', 'view'), '🐑 الحلال', '#/animals', 'حلال موجود حظيرة قائمة'),
      I(can('animals', 'view'), '♀️ الإناث', '#/females', 'اناث بالغات'),
      I(can('animals', 'view'), '🐏 الفحول', '#/sires', 'فحول ذكور نسب'),
      I(can('animals', 'view'), '👶 المواليد', '#/newborns', 'مواليد صغار تابع'),
      I(can('animals', 'admin'), '🏠 الحظائر', '#/pens', 'حظيرة فرعية نقل'),
      I(can('animals', 'admin'), '⚙️ إعدادات الحظيرة', '#/herdsettings', 'انواع الحلال حظائر ترقيم تنبيهات ضبط اعداد'),
      I(can('animals', 'view'), '🔍 تفقد الحلال وإحصائيات', '#/inspect', 'احصائيات اعداد فهرس تكرار ارقام انتاج انساب نواقص'),
      I(can('breeding', 'view'), '🤰 الحمل والمتابعة', '#/pregnancies', 'تلقيح ولادة متوقعة'),
      I(can('animals', 'add') || can('animals', 'edit') || can('vaccines', 'edit') || can('treatments', 'edit') || can('breeding', 'edit'), '⚙️ عمليات جماعية (تطعيم/علاج/بيع…)', '#/bulk', 'جماعي دفعة بيع تلقيح'),
      I(can('animals', 'view'), '🗄️ المباع/النافق — الأرشيف (مُهداة/مفقودة/مذبوحة)', '#/archive', 'مباع نافق خرج بيع نفوق اهداء فقد ذبح أرشيف'),
      I(isAdmin(), '🗑️ سلة المحذوفات', '#/trash', 'استعادة محذوف حلال'),
      I(can('animals', 'view'), '🧪 اختبار وفحص التعارضات (رقم + شكل + لون)', '#/conflicts', 'تعارض تكرار رقم شكل لون طوق أذن فحص اختبار'),
    ].filter(Boolean) },
    { key: 'health', title: '💉 الصحة (تطعيم وعلاج)', items: [
      I(can('vaccines', 'edit'), '💉 إعطاء تطعيم', '#/vaccinate/0', 'لقاح تحصين'),
      I(can('vaccines', 'view'), '💉 أنواع التطعيمات', '#/vaccine-types', 'لقاحات كتالوج جرعة تحريم'),
      I(can('vaccines', 'view'), '🗓️ برنامج التطعيم الموصى به', '#/vaccine-plan', 'جدول لقاحات مواعيد'),
      I(can('treatments', 'edit'), '💊 إعطاء علاج', '#/treat/0', 'دواء'),
      I(can('treatments', 'view'), '💊 أنواع العلاج', '#/treatment-types', 'ادوية كتالوج'),
      I(can('treatments', 'view'), '📦 مخزون الأدوية واللقاحات', '#/medstock', 'كمية صلاحية مخزون'),
    ].filter(Boolean) },
    { key: 'daily', title: '🔔 المتابعة اليومية', items: [
      I(anyView, '🔔 التنبيهات', '#/alerts', 'مواعيد ولادة تطعيم تحريم نقل حظيرة'),
      I(can('animals', 'view'), '📜 سجل التعديلات (كل الأنواع)', '#/editlog', 'تاريخ تغييرات'),
      I(can('animals', 'view'), '📓 دفتر الملاحظات', '#/notes', 'ملاحظة'),
    ].filter(Boolean) },
    { key: 'money', title: '💰 المال', items: [
      I(can('animals', 'view'), '💰 الميزانية (مصروفات وإيرادات)', '#/finance', 'مصروف دخل علف بيع شراء حساب'),
    ].filter(Boolean) },
    { key: 'tools', title: '🗂️ خدمات وعمليات الحلال', items: [
      I(can('animals', 'view'), '🔄 تبادل المعلومات (تصدير/استيراد مع مربّين آخرين)', '#/exchange', 'مشاركة ارسال استقبال'),
      I(can('animals', 'view'), '📇 دليل التواصل (زبائن/بيطري…)', '#/contacts', 'ارقام جوال زبون بيطري'),
      I(can('animals', 'view'), '🎪 دليل المهرجانات (سباقات/مزايدات/معارض)', '#/festivals', 'سباق مزاد معرض'),
    ].filter(Boolean) },
  ];
}
function screenQuickMenu() { renderMenuScreen('quick', quickMenuCats(), '', allMenuCats()); }
// ☰ إدارية بحتة — حساب/أعضاء/صلاحيات/نسخ/نصوص/إعدادات تطبيق/دليل فقط
function settingsMenuCats() {
  const I = (cond, label, hash, kw) => cond ? [label, hash, kw || ''] : null;
  const net = internetVersionVisible();
  return [
    ...(internetControlAllowed() ? [{ key: 'internetversion', title: '🌐 نسخة الإنترنت', items: [
      I(true, net ? '🙈 إخفاء نسخة الإنترنت (ظاهرة الآن)' : '👁️ إظهار نسخة الإنترنت (مخفية الآن)', '#/internetversion', 'نسخة الانترنت اخفاء اظهار راعي نت تفعيل الغاء تنشيط'),
    ].filter(Boolean) }] : []),
    { key: 'security', title: net ? '👤 الحساب والأعضاء والصلاحيات' : '👤 الحساب والتحكم', items: [
      I(net, '🌐 حساب الإنترنت والتسجيل وتحديث البيانات', '#/sync', 'انترنت تسجيل حساب عميل تحديث حلال مزامنة دلتا'),
      I(net && can('animals', 'admin'), '👥 الأعضاء والصلاحيات', '#/members', 'عضو راعي مشرف صلاحيات'),
      I(net, '💬 مراسلة الأعضاء', '#/messages', 'رسائل ملاحظات ترجمة'),
      I(net && isAdmin(), '✅ طلبات الاعتماد', '#/approvals', 'اعتماد راعي قبول رفض'),
      I(true, '🔐 التحكّم والإدارة (قفل التعديل)', '#/control', 'قفل حماية حذف'),
    ].filter(Boolean) },
    { key: 'data', title: '💾 النسخ والنصوص', items: [
      I(can('backup', 'admin'), '💾 النسخ الاحتياطي (تصدير/استيراد)', '#/backup', 'حفظ استعادة نقل جهاز json'),
      I(can('animals', 'admin'), '✏️ محرر نصوص التطبيق', '#/texts', 'نصوص عناوين ازرار بطاقات فلاتر رسائل تعديل'),
      I(isSys(), '💡 النصائح والمعلومات', '#/tips', 'نصيحة'),
    ].filter(Boolean) },
    { key: 'app', title: '📱 إعدادات التطبيق والدليل', items: [
      I(true, '📘 دليل الاستخدام', '#/guide', 'شرح مساعدة كيف'),
      I(window.MRAH_APK, '🔄 تحقق من وجود تحديث', '__checkupdate', 'اصدار نسخة جديدة تنزيل'),
      I(true, '📧 ملاحظات ومقترحات', '__feedback', 'تواصل اقتراح مشكلة'),
    ].filter(Boolean) },
  ];
}
// بنود إعدادات الحظيرة الفرعية — مصدر وحيد لشاشة الإعدادات وبحث القوائم وخريطة التطبيق
function herdSettingsCats() {
  if (!can('animals', 'admin')) return [];
  return [
    { key: 'herd', title: '⚙️ إعدادات الحظيرة — عرض القوائم', items: [
      ['🔃 ترتيب عرض القوائم (الرقم/العمر/الترقيم/الانضمام/الإنجاب)', '#/herdsettings', 'فرز تصاعدي تنازلي ترتيب قوائم فلاتر'],
    ] },
    { key: 'herd', title: '⚙️ إعدادات الحظيرة — متابعة الولادات', items: [
      ['📅 عمر حدّ البلوغ (احتساب المولود)، والذكور/الفحول، ونقل الحظيرة عند البلوغ', '#/countage', 'احتساب مولود يتبع امه فطام عدد الحظيرة'],
    ] },
    { key: 'herd', title: '⚙️ إعدادات الحظيرة — التصنيف والحظائر', items: [
      ['🐑 أنواع الحلال (إبل/بقر/ماعز/نجدي/حري…) — إضافة/تعديل/حذف', '#/types', 'نوع سلالة'],
      ['🏠 الحظائر (إضافة/تعديل)', '#/pens', 'حظيرة فرعية نقل'],
      ['🏷️ شكل ولون الرقم', '#/taglists', 'وسم ترقيم لون شكل'],
      ['🔤 مصطلحات الذكر والأنثى', '#/terms', 'اسماء اعمار جذع ثني رباع'],
      ['📋 إضافة جماعية (دفعة) — عدّة رؤوس دفعة واحدة', '#/bulk/buy', 'شراء دفعة ادخال سريع'],
    ] },
    { key: 'herd', title: '⚙️ إعدادات الحظيرة — التنبيهات', items: [
      ['🔔 تنبيهات مخصّصة (للبيع/التطعيم…)', '#/reminders', 'تذكير شرط عمر تاريخ'],
      ['🍼 تذكيرات الرعاية (الفطام، التحقق من الحمل، التجفيف قبل الولادة)', '#/carereminders', 'فطام سونار تجفيف'],
    ] },
  ];
}
// كل خدمات التطبيق في قائمة بحث واحدة (⋮ الخدمات + ☰ الإعدادات + بنود الحظيرة الفرعية)
function allMenuCats() { return quickMenuCats().concat(settingsMenuCats(), herdSettingsCats()); }
// ☰ الإدارة البحتة — حساب وأعضاء ونسخ ونصوص وإعدادات تطبيق ودليل فقط
function screenSettingsMenu() {
  const cats = settingsMenuCats();
  // خريطة التطبيق: بطاقة بارزة أول شيء يظهر — دليل مرئي لكل شيء، لا تختبئ داخل قسم فرعي
  const mapCard = `<div class="card click hl" data-go="#/sitemap" style="background:#e8f5e9;border:1px solid var(--green)"><div class="li-title">🗺️ خريطة التطبيق</div><div class="li-sub">دليل مرئي لكل شيء — الشريط السفلي وكل قوائم ☰/⋮ في صفحة واحدة</div></div>`;
  // عند توفّر تحديث: بطاقة بارزة دائمة أعلى الصفحة (تسهيل)
  const upd = window.mrahiUpdateInfo;
  const topUpdate = (window.MRAH_APK && upd)
    ? `<div class="card click hl" data-go="__checkupdate"><div class="li-title">🔄 يوجد تحديث جديد (${esc(upd.version)}) — نزّله الآن</div><div class="li-sub">يفتح صفحة التنزيل لتثبيت النسخة الجديدة (بياناتك محفوظة)</div></div>`
    : '';
  const ver = window.MRAH_VERSION ? ` • نسخة ${window.MRAH_VERSION}` : '';
  const footer = `<div class="muted" style="text-align:center;margin-top:18px;font-size:.85rem">
    <div style="font-weight:700;color:var(--green)">✨ التسهيل · الحفظ · التخطيط</div>
    حلالي — تطبيق محلّي • بياناتك على جهازك<span id="versionEntry" title="نسخة التطبيق">${ver}</span></div>`;
  const trialCard = window.MRAH_TRIAL ? `<div class="card" data-no-texts="1" style="background:#fff8e1;border:1px solid #e0a800"><div class="li-title">🧪 نسخة تجريبية بجانب الحالية</div><div class="li-sub">معرّف مستقل وبيانات مستقلة — لا تمس التطبيق الحالي. استورد نسختك الاحتياطية الحقيقية من «النسخ الاحتياطي»، وخيار الإنترنت مغلق افتراضياً.</div></div>` : '';
  const langCard = `<div class="card" data-no-texts="1"><div class="li-title">👤 العضو الحالي: ${esc(currentMember().name)}</div>
    <div class="li-sub">الإدارة عربي فقط. لغة الراعي (हिन्दी/አማርኛ/اردو/Soomaali/বাংলا) له وحده في اطلاع الحظيرة وإضافة مولود وملاحظاته ورسائله.</div>
    ${currentMember().id !== 'owner' ? '<div class="btn-row" style="margin-top:8px"><button class="btn sm outline" id="backOwner">الرجوع للمالك</button></div>' : ''}
    </div>`;
  renderMenuScreen('settings', cats, trialCard + (internetVersionVisible() ? langCard : '') + mapCard + topUpdate, allMenuCats());
  { const bo = document.getElementById('backOwner'); if (bo) bo.addEventListener('click', () => switchMember('owner')); }
  view().insertAdjacentHTML('beforeend', footer + adSlotHtml('settings'));
  // مدخل دخول غير ظاهر: التحكم لا يظهر لأي عميل أُرسلت له النسخة،
  // لكن مالك النظام 101 والعميل الذي فتحه له والراعي يحتاجون تسجيل
  // دخول أول مرة على الأساسية. الضغط ٧ مرات على رقم النسخة يفتح
  // شاشة الحساب فقط؛ الخادم وحده يقرر ظهور التحكم برقم الاشتراك.
  const ve = document.getElementById('versionEntry');
  if (ve) {
    let taps = 0, tapTimer = null;
    ve.addEventListener('click', async () => {
      taps++; clearTimeout(tapTimer); tapTimer = setTimeout(() => { taps = 0; }, 2500);
      if (taps < 7) return;
      taps = 0; _internetLoginEntry = true;
      restoreLiveSession();
      if (_liveRefresh) { try { await refreshLiveSession(); } catch (e) {} }
      if (internetControlAllowed()) { setHash('#/internetversion'); }
      else setHash('#/sync');
      render();
    });
  }
}

/* ===== خريطة التطبيق — دليل مرئي لكل شيء، مبنية من نفس تعريفات القوائم الفعلية فلا تنحرف عنها ===== */
function screenSiteMap() {
  const navStep = (ic, title, desc, hash) => `<div class="card click" data-go="${hash}" style="display:flex;gap:10px;align-items:flex-start;margin:6px 0;padding:10px 12px">
      <div style="font-size:1.5rem;flex:0 0 auto;line-height:1">${ic}</div>
      <div style="min-width:0"><div class="li-title" style="font-size:.92rem">${esc(title)}</div><div class="li-sub">${esc(desc)}</div></div>
    </div>`;
  const itemRow = (label, hash, bg) => `<div class="card click" data-go="${hash}" style="margin:5px 0;padding:9px 12px;background:${bg}"><div class="li-title" style="font-size:.87rem;font-weight:500">${label}</div></div>`;
  const catBlock = (cats, bg) => cats.map(c => `<div style="margin:14px 0 4px"><div class="li-title" style="font-size:.9rem;font-weight:700;color:var(--green-d,#1B5E20)">${c.title}</div>${c.items.map(([l, h]) => itemRow(l, h, bg)).join('')}</div>`).join('');

  view().innerHTML = `<div class="muted" style="margin-bottom:10px">دليل مرئي لكل شيء في حلالي — اضغط أي بند للانتقال إليه مباشرة.</div>
    <div class="card"><h3>📱 الشريط السفلي</h3>
      <div class="muted" style="font-size:.82rem;margin-bottom:6px">من اليمين لليسار:</div>
      ${navStep('🏠', 'الرئيسية', 'لوحة الحالة — ملخّص، بحث سريع، إحصاءات قابلة للنقر', '#/home')}
      ${navStep('🐑', 'الحلال', 'الحلال الموجود حالياً في الحظيرة فقط، بمرشّحات (نوع/مصدر/جنس) — الخارج (بيع/نفوق/اهداء/فقد/ذبح) في 🗄️ الأرشيف', '#/animals')}
      ${navStep('♀️', 'الإناث', 'البالغات سنّ النضج فقط — إحصائيات وفلتر (ملقّحة/معها مواليد/لم تُلقّح)', '#/females')}
      ${navStep('🐏', 'الفحول', 'الفحول باسمها — أبناؤهم وبناتهم والإناث الملقَّحة. وفيها أيضاً قسم «🌍 فحول خارج المراح» وسلسلة النسب', '#/sires')}
      ${navStep('👶', 'المواليد', 'الصغار غير المحتسَبين بعد — إحصائيات وفلتر جنس/عمر', '#/newborns')}
      <div class="muted" style="font-size:.8rem;margin-top:8px">📷 كل بهيمة لها تبويب «الوسائط» في سجلّها (صور/فيديو/صوت). شارتا 💉 التطعيم و⛔ التحريم تظهران على كل بطاقة بهيمة.</div>
    </div>
    <div class="card"><h3>⋮ إدارة الحلال</h3>${catBlock(quickMenuCats().concat(herdSettingsCats()), '#e3f2fd')}</div>
    <div class="card"><h3>☰ الإدارة</h3>${catBlock(settingsMenuCats(), '#e8f5e9')}</div>
    <div class="muted" style="text-align:center;margin-top:14px;font-size:.82rem">🔍 البحث أعلى أيٍّ من القائمتين ☰/⋮ يغطي كل هذه الخدمات، بما فيها بنود إعدادات الحظيرة الفرعية.</div>`;
  view().querySelectorAll('[data-go]').forEach(c => c.addEventListener('click', () => menuGoHandler(c.dataset.go)));
}

/* ===== دليل الاستخدام (كتاب ثلاثي الأبعاد) ===== */
function guideBooks() {
  // الكتب المتاحة حسب الصلاحيات: الجميع يرى دليل الاستخدام العام،
  // وأصحاب الحلال يرون دليلهم، والمدير يرى دليل الإدارة أيضاً.
  const books = ['visitor'];
  if (can('animals', 'view') || (me && me.account_type === 'owner')) books.push('owner');
  if (isAdmin()) books.push('admin');
  return books;
}
function screenGuide(arg) {
  if (!window.MrahiGuide) { view().innerHTML = '<div class="center-empty">تعذّر تحميل الدليل.</div>'; return; }
  const books = guideBooks();
  // شعار التطبيق بالهيدر يعرض الأيقونة فقط؛ مدخل «☰ الإعدادات ← دليل الاستخدام» يفتح كتاب الدور
  const wanted = (arg && books.includes(arg)) ? arg : 'visitor';
  window.MrahiGuide.render(view(), wanted, {
    isAdmin: isAdmin(),
    accountType: (me && me.account_type) || 'owner',
    books: books,
  });
}

/* ===== النسخ الاحتياطي (تصدير) ===== */
const BACKUP_SETTING_KEYS = ['mrahi_count_age', 'mrahi_count_males', 'mrahi_count_sires', 'mrahi_care_reminders', 'mrahi_pens', 'mrahi_pen_id_seq', 'mrahi_terms', 'mrahi_contacts', 'mrahi_festivals', 'mrahi_external_sires', 'mrahi_fin_cats', 'mrahi_reminders', 'mrahi_animal_alerts', 'mrahi_show_uncounted', 'mrahi_tag_colors', 'mrahi_tag_shapes', 'mrahi_last_tag', 'mrahi_text_overrides', 'mrahi_text_overrides_bn', 'mrahi_members_local', 'mrahi_current_member', 'mrahi_messages_local', 'mrahi_approval_requests', 'mrahi_owner_pin_hash', 'mrahi_edit_unlock_permanent'];
function snapshot(kind) {
  const settings = {};
  BACKUP_SETTING_KEYS.forEach(k => { try { const v = localStorage.getItem(k); if (v != null) settings[k] = v; } catch (e) {} });
  return {
    app: 'حلالي', backupKind: kind || 'manual',
    exportedAt: new Date().toISOString(),
    animals: C.animals, matings: C.matings, pregnancies: C.pregnancies, births: C.births,
    vaccineTypes: C.vaccineTypes, vaccinations: C.vaccinations, treatments: C.treatments,
    treatmentTypes: C.treatmentTypes, expenses: C.expenses, medstock: C.medstock, types: C.types, notes: C.notes || [], tips: C.tips || [], settings,
  };
}
// المجلد الخاص القديم داخل التطبيق: للقراءة والترحيل فقط، لا يُكتب فيه أي نسخة جديدة
const BACKUP_DIR = 'mrahi-backups';
function fsPlugin() { try { return (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem) || null; } catch (e) { return null; } }
async function listBackupFiles() {
  const fs = fsPlugin(); if (!fs) return [];
  try {
    const res = await fs.readdir({ path: BACKUP_DIR, directory: 'DOCUMENTS' });
    const entries = (res && res.files) || [];
    const out = [];
    for (const e of entries) {
      const name = typeof e === 'string' ? e : e.name;
      if (!name || !name.toLowerCase().endsWith('.json')) continue;
      let mtime = (typeof e === 'object' && e.mtime) || null;
      if (!mtime) { try { const st = await fs.stat({ path: BACKUP_DIR + '/' + name, directory: 'DOCUMENTS' }); mtime = st.mtime; } catch (e2) { /* تجاهل */ } }
      out.push({ name, mtime });
    }
    out.sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
    return out;
  } catch (e) { return []; }
}
async function readBackupFile(name) {
  const fs = fsPlugin(); if (!fs) return null;
  try { const r = await fs.readFile({ path: BACKUP_DIR + '/' + name, directory: 'DOCUMENTS', encoding: 'utf8' }); return typeof r.data === 'string' ? r.data : null; }
  catch (e) { return null; }
}
// مجلد خارجي دائم (SAF) يُختار مرة واحدة — إضافة mrahi-save-folder؛ ملفاته تبقى بعد حذف التطبيق
function sfPlugin() { try { return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SaveFolder) || null; } catch (e) { return null; } }
async function sfGetFolder() { const p = sfPlugin(); if (!p) return null; try { const r = await p.getFolder(); return (r && r.uri) ? r : null; } catch (e) { return null; } }
// يفتح المجلد الخارجي المختار في تطبيق ملفات
async function sfOpenFolder() { const p = sfPlugin(); if (!p) return false; try { await p.openFolder(); return true; } catch (e) { return false; } }
// ===== قاعدة ثابتة: كل النسخ بجميع أنواعها خارج تخزين التطبيق الخاص =====
// موازية ودورية ويدوية وقبل الاستعادة ومشاركة/سحابية وتبادل وتصدير: كلها في مجلد خارجي
// يختاره المستخدم مرة واحدة (SAF) فتبقى بعد حذف التطبيق. لا حفظ صامت داخل التطبيق أبدًا.
const MIRROR_BACKUP_FILE = (window.MrahiLogic && window.MrahiLogic.MIRROR_BACKUP_FILE) || 'حلالي-موازية.json';
async function sfEnsureFolder(interactive) {
  const cur = await sfGetFolder();
  if (cur) return cur;
  if (!interactive || !sfPlugin()) return null;
  try {
    const r = await sfPlugin().pickFolder();
    if (!r || !r.uri) return null;
    const folder = await sfGetFolder();
    if (folder) await migratePrivateBackupsToExternal();
    return folder;
  } catch (e) { return null; }
}
async function saveBackupExternal(filename, text, interactive) {
  const folder = await sfEnsureFolder(!!interactive);
  if (!folder) return { ok: false, reason: 'no-external-folder', folderName: '' };
  try {
    const r = await sfPlugin().writeFile({ filename, data: text });
    // تحقق فعلي: الملف موجود في المجلد الخارجي بحجم غير صفري، لا اكتفاء بنجاح الكتابة
    const files = await listBackupFilesSmart();
    const f = files.find(x => x.name === filename);
    const ok = !!f && (f.size == null || f.size > 0);
    return { ok, reason: ok ? '' : 'verify-failed', folderName: folder.name || 'مجلد خارجي', size: f ? f.size : (r && r.size) };
  } catch (e) { return { ok: false, reason: (e && e.message) || 'write-failed', folderName: folder.name || '' }; }
}
async function saveBackupFileSmart(filename, jsonText, interactive) {
  return (await saveBackupExternal(filename, jsonText, interactive)).ok;
}
async function listBackupFilesSmart() {
  const sf = await sfGetFolder();
  if (!sf) return [];
  try {
    const r = await sfPlugin().listFiles();
    const arr = ((r && r.files) || []).map(f => ({ name: f.name, mtime: f.mtime, size: f.size }));
    return window.MrahiLogic ? window.MrahiLogic.dedupeBackupFiles(arr) : arr;
  } catch (e) { return []; }
}
async function readBackupFileSmart(name) {
  const sf = await sfGetFolder();
  if (!sf) return null;
  try { const r = await sfPlugin().readFile({ filename: name }); return (r && typeof r.data === 'string') ? r.data : null; } catch (e) { return null; }
}
async function deleteBackupFileSmart(name) {
  const sf = await sfGetFolder();
  if (!sf) return false;
  try { await sfPlugin().deleteFile({ filename: name }); return true; } catch (e) { return false; }
}
// نسخة يدوية: خارجية أولًا، ثم سجل داخلي يشير لملفها (السجل وحده ليس نسخة)
async function saveManualBackupExternal(label, interactive) {
  const filename = 'حلالي-نسخة-' + stamp() + '.json';
  const snap = snapshot('manual');
  snap.backupFile = filename;
  const r = await saveBackupExternal(filename, JSON.stringify(snap, null, 2), interactive);
  if (!r.ok) return r;
  try { await sb.from('mrahi_backups').insert({ label: label || ('نسخة ' + fmtDateTime(new Date().toISOString())), payload: snap, animals_count: C.animals.length }); } catch (e) { /* الملف الخارجي هو النسخة */ }
  return Object.assign({ filename, counts: window.MrahiLogic ? window.MrahiLogic.restoreCounts(snap) : null }, r);
}
// الموازية: ملف واحد ثابت يُكتب فوق نفسه، لا تراكم ولا تكرار
let _mirrorBusy = false;
let _mirrorDirty = false;
async function writeMirrorBackup() {
  if (isShepherd()) return false; // أونلاين فقط: لا نسخ على جهاز الراعي
  if (_mirrorBusy) { _mirrorDirty = true; return false; }   // آخر حالة لا تضيع: إعادة بعد انتهاء الجارية
  if (!sfPlugin() || !C.animals.length) return false;
  if (!(await sfGetFolder())) return false;
  _mirrorBusy = true;
  try {
    const snap = snapshot('mirror'); snap.backupFile = MIRROR_BACKUP_FILE;
    return await saveBackupFileSmart(MIRROR_BACKUP_FILE, JSON.stringify(snap, null, 2), false);
  } finally { _mirrorBusy = false; if (_mirrorDirty) { _mirrorDirty = false; scheduleMirrorBackup(); } }
}
// ترحيل ما حُفظ سابقًا داخل التطبيق (ملفات خاصة + نسخ داخلية) إلى المجلد الخارجي،
// بلا تكرار (الاسم نفسه يُتخطى)، ولا يُحذف الخاص إلا بعد تحقق الخارجي بقراءته ومقارنة طوله.
let _migratingBackups = false;
async function migratePrivateBackupsToExternal() {
  if (_migratingBackups || !(await sfGetFolder())) return { moved: 0, skipped: 0 };
  _migratingBackups = true;
  let moved = 0, skipped = 0;
  try {
    const external = new Set((await listBackupFilesSmart()).map(f => f.name));
    for (const dir of [BACKUP_DIR, 'mrahi-exchange']) {
      let priv = [];
      try { priv = dir === BACKUP_DIR ? await listBackupFiles() : await listPrivateDirFiles(dir); } catch (e) {}
      for (const f of priv) {
        if (external.has(f.name)) { skipped++; continue; }
        const txt = dir === BACKUP_DIR ? await readBackupFile(f.name) : await readPrivateDirFile(dir, f.name);
        if (!txt) { skipped++; continue; }
        const r = await saveBackupExternal(f.name, txt, false);
        if (!r.ok) { skipped++; continue; }
        const back = await readBackupFileSmart(f.name);
        if (back && back.length === txt.length) { await deletePrivateDirFile(dir, f.name); moved++; external.add(f.name); }
        else skipped++;
      }
    }
    // النسخ الداخلية القديمة (داخل قاعدة التطبيق): لكل واحدة ملف خارجي ثابت الاسم برقمها
    for (const b of (C.backups || [])) {
      if (!b || !b.payload) continue;
      const name = (b.payload && b.payload.backupFile) || ('حلالي-نسخة-داخلية-' + b.id + '.json');
      if (external.has(name)) { skipped++; continue; }
      const payload = Object.assign({}, b.payload, { backupFile: name, backupKind: (b.payload && b.payload.backupKind) || 'manual' });
      const r = await saveBackupExternal(name, JSON.stringify(payload, null, 2), false);
      if (r.ok) { moved++; external.add(name); } else skipped++;
    }
  } catch (e) { /* أفضل جهد، يُعاد في الفتح التالي */ }
  _migratingBackups = false;
  return { moved, skipped };
}
async function listPrivateDirFiles(dir) {
  const fs = fsPlugin(); if (!fs) return [];
  try {
    const res = await fs.readdir({ path: dir, directory: 'DOCUMENTS' });
    return ((res && res.files) || []).map(e => ({ name: typeof e === 'string' ? e : e.name, mtime: (typeof e === 'object' && e.mtime) || null }))
      .filter(f => f.name && /\.(json|csv)$/i.test(f.name));
  } catch (e) { return []; }
}
async function readPrivateDirFile(dir, name) {
  const fs = fsPlugin(); if (!fs) return null;
  try { const r = await fs.readFile({ path: dir + '/' + name, directory: 'DOCUMENTS', encoding: 'utf8' }); return typeof r.data === 'string' ? r.data : null; } catch (e) { return null; }
}
async function deletePrivateDirFile(dir, name) {
  const fs = fsPlugin(); if (!fs) return false;
  try { await fs.deleteFile({ path: dir + '/' + name, directory: 'DOCUMENTS' }); return true; } catch (e) { return false; }
}
// شريط اختيار المجلد الخارجي مرة واحدة — يظهر حتى يُختار، ولا يُخفي أن النسخ غير آمنة بدونه
function showExternalFolderBanner() {
  if (isShepherd()) return;
  if (!sfPlugin() || document.getElementById('extFolderBanner')) return;
  const bar = document.createElement('div');
  bar.id = 'extFolderBanner';
  bar.style.cssText = 'position:fixed;bottom:76px;right:12px;left:12px;z-index:999;background:#fff8e1;border:1px solid #e0a800;border-radius:12px;padding:10px 12px;box-shadow:0 4px 18px rgba(0,0,0,.18);display:flex;gap:8px;align-items:center;flex-wrap:wrap';
  bar.innerHTML = '<span style="flex:1;min-width:180px">⚠️ اختر مجلد نسخ خارج التطبيق مرة واحدة، حتى تبقى كل نسخك بعد حذف التطبيق.</span>'
    + '<button class="btn sm" id="ext_pick">اختيار المجلد</button>'
    + '<button class="btn sm outline" id="ext_later">لاحقًا</button>';
  document.body.appendChild(bar);
  document.getElementById('ext_later').addEventListener('click', () => bar.remove());
  document.getElementById('ext_pick').addEventListener('click', async () => {
    const folder = await sfEnsureFolder(true);
    if (folder) {
      bar.remove();
      await writeMirrorBackup();
      toast('تم اختيار مجلد النسخ الخارجي: ' + (folder.name || '') + ' ✅ تبقى نسخك بعد حذف التطبيق');
      autoRotateBackup();
    } else toast('لم يُختر مجلد — النسخ لن تُحفظ داخل التطبيق');
  });
}
function screenBackup() {
  if (!can('backup', 'admin')) { view().innerHTML = noPerm(); return; }
  const counts = `${C.animals.length} بهيمة • ${C.births.length} ولادة • ${C.vaccinations.length} تطعيم • ${C.treatments.length} علاج`;
  const mine = C.backups.slice().sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  const hasFs = !!fsPlugin();
  const hasSf = !!sfPlugin();
  view().innerHTML = `
    <div class="card"><h3>📥 استعادة من ملف</h3>
      <div class="muted">اختر ملف نسخة احتياطية (JSON) من أي مكان على جهازك — مجلد نسخك الخارجي، تنزيلات، واتساب — وستُستعاد بياناته. بعد إعادة تثبيت التطبيق اختر مجلد النسخ الخارجي نفسه مرة واحدة فتظهر كل ملفاته أسفل.</div>
      <label class="btn" style="cursor:pointer;display:block;text-align:center;margin-top:8px">📂 اختيار ملف النسخة واستعادته<input type="file" id="bk_import_file" accept="application/json,.json" style="display:none"></label>
    </div>
    <div class="card"><h3>سجل نسخي الاحتياطية</h3>
      <div class="muted">${counts}</div>
      <button class="btn" id="bk_save">➕ حفظ نسخة الآن</button>
      <div class="muted" style="font-size:.82rem;margin-top:6px">📍 كل النسخ بجميع أنواعها — موازية ودورية ويدوية وقبل الاستعادة ومشاركة/سحابية — تُحفظ ملفاتٍ في مجلد خارج التطبيق تختاره مرة واحدة، فلا تتأثر بحذف التطبيق. لا تُحفظ أي نسخة داخل التطبيق وحده.</div>
    </div>
    ${hasFs ? `<div class="card"><h3>📁 ملفات النسخ الخارجية (تبقى بعد حذف التطبيق)</h3>
      ${hasSf ? `<div id="sfPathInfo" class="muted" style="font-size:.82rem;margin-bottom:6px">جارٍ التحميل…</div>
      <div class="btn-row" style="margin-bottom:10px">
        <button class="btn sm outline" id="sf_pick">📂 اختيار/تغيير المجلد الخارجي...</button>
        <button class="btn sm outline" id="sf_open" style="display:none">📂 فتح المجلد</button>
      </div>` : `<div class="muted" style="font-size:.82rem;margin-bottom:6px">المجلد الخارجي غير متاح في هذه النسخة.</div>`}
      <div id="fsBackupList" class="muted">جارٍ التحميل…</div>
    </div>` : ''}
    <div class="card"><h3>نسخي المحفوظة (${mine.length})</h3>
      ${mine.length ? mine.map(b => `<div class="card" style="margin:6px 0">
          <div class="li-title">${esc(b.label || 'نسخة')}</div>
          <div class="li-sub">${fmtDateTime(b.created_at)} • ${b.animals_count || 0} بهيمة</div>
          <div class="btn-row" style="margin-top:6px">
            <button class="btn sm" data-restore="${b.id}">استعادة</button>
            <button class="btn sm outline" data-dl="${b.id}">📤 مشاركة / تنزيل</button>
            <button class="btn sm danger" data-bdel="${b.id}">حذف</button>
          </div></div>`).join('') : '<div class="muted">لا توجد نسخ بعد.</div>'}
    </div>
    <div class="card"><h3>تصدير خارجي</h3>
      <div class="muted">تُحفظ أولًا في مجلدك الخارجي، ثم تُشارك عبر واتساب أو سحابة أو أي تطبيق آخر.</div>
      <button class="btn outline" id="bk_json">📤 مشاركة / تنزيل JSON</button>
      <button class="btn outline" id="bk_csv">📊 مشاركة / تصدير Excel (CSV)</button>
    </div>`;

  document.getElementById('bk_import_file').addEventListener('change', async (ev) => {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    if (currentMember().role !== 'owner') { toast('الاستعادة للمالك فقط (تستبدل بيانات المزرعة)'); return; }
    if (isEditLocked()) { toast('🔒 الاستعادة مقفولة — افتحها من أيقونة ⋮ أعلى الشاشة'); return; }
    let p; try { p = JSON.parse(await f.text()); } catch (e) { toast('ملف تالف أو غير صالح'); return; }
    if (!p || !Array.isArray(p.animals)) { toast('هذا الملف ليس نسخة احتياطية من حلالي'); return; }
    if (!await confirm2(`استعادة هذا الملف (${p.animals.length} بهيمة) ستستبدل بيانات المزرعة الحالية بالكامل. متابعة؟`, { danger: true })) return;
    const ok = await applyRestorePayload(p);
    if (ok) { toast(restoreSuccessText()); setHash('#/home'); render(); }
  });
  document.getElementById('bk_save').addEventListener('click', saveHandler(async () => {
    const label = prompt('اسم النسخة (اختياري):', 'نسخة ' + fmtDateTime(new Date().toISOString())) ?? '';
    toast('انتظر لحظات… جارٍ حفظ النسخة خارج التطبيق');
    const r = await saveManualBackupExternal(label.trim(), true);
    if (r.ok) { toast('تم حفظ النسخة خارج التطبيق ✅ ' + r.filename + ' في: ' + r.folderName + ' • ' + C.animals.length + ' بهيمة'); await loadAll(); screenBackup(); }
    else toast('لم تُحفظ النسخة: اختر مجلدًا خارج التطبيق أولًا حتى تبقى بعد حذفه');
  }));
  view().querySelectorAll('[data-restore]').forEach(b => b.addEventListener('click', () => restoreBackup(parseInt(b.dataset.restore, 10))));
  view().querySelectorAll('[data-dl]').forEach(b => b.addEventListener('click', async () => {
    const bk = C.backups.find(x => x.id === parseInt(b.dataset.dl, 10));
    if (!bk) return;
    const filename = 'حلالي-مشاركة-' + stamp() + '.json';
    const text = JSON.stringify(Object.assign({}, bk.payload, { backupKind: 'share', backupFile: filename }), null, 2);
    const r = await saveBackupExternal(filename, text, true);
    if (!r.ok) { toast('لم تُشارك: اختر مجلدًا خارج التطبيق أولًا'); return; }
    await shareOrDownload(filename, text, 'application/json');
    refreshFsBackupList();
  }));
  view().querySelectorAll('[data-bdel]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirm2('حذف هذه النسخة الاحتياطية وملفها الخارجي؟')) return;
    const bk = C.backups.find(x => x.id === parseInt(b.dataset.bdel, 10));
    const ok = await guard(async () => { await sb.from('mrahi_backups').delete().eq('id', parseInt(b.dataset.bdel, 10)); });
    if (ok && bk && bk.payload && bk.payload.backupFile) await deleteBackupFileSmart(bk.payload.backupFile);
    if (ok) { toast('تم الحذف'); await loadAll(); screenBackup(); }
  }));
  if (hasFs) { refreshFsPathInfo(); refreshFsBackupList(); }
  if (hasSf) {
    document.getElementById('sf_pick').addEventListener('click', async () => {
      // تغيير المجلد: اختيار جديد ثم ترحيل القديم الخاص والداخلي إليه بلا تكرار
      try { const r = await sfPlugin().pickFolder(); if (!r || !r.uri) return; } catch (e) { return; }
      const m = await migratePrivateBackupsToExternal();
      await writeMirrorBackup();
      const folder = await sfGetFolder();
      toast('مجلد النسخ الخارجي: ' + ((folder && folder.name) || '') + ' ✅' + (m.moved ? ' رُحّلت ' + m.moved + ' نسخة قديمة إليه' : ''));
      await refreshFsPathInfo(); await refreshFsBackupList();
    });
    document.getElementById('sf_open').addEventListener('click', async () => {
      const ok = await sfOpenFolder();
      if (!ok) toast('تعذّر فتح المجلد — لا يوجد تطبيق ملفات مناسب على جهازك، جرّب تطبيق "الملفات" أو مدير ملفات آخر');
    });
  }
  document.getElementById('bk_json').addEventListener('click', exportJson);
  document.getElementById('bk_csv').addEventListener('click', exportCsv);
}
// يعرض مكان الحفظ الخارجي الحالي — لا مسار افتراضي داخل التطبيق بعد اليوم
async function refreshFsPathInfo() {
  const box = document.getElementById('sfPathInfo'); if (!box) return;
  const sf = await sfGetFolder();
  const openBtn = document.getElementById('sf_open');
  if (sf) {
    box.innerHTML = '📂 مكان النسخ الخارجي: <b>' + esc(sf.name || 'مجلد خارجي') + '</b> — كل الأنواع هنا وتبقى بعد حذف التطبيق. بعد إعادة التثبيت اختر المجلد نفسه مرة واحدة.';
    if (openBtn) openBtn.style.display = '';
  } else {
    box.innerHTML = '⚠️ لم يُختر مجلد خارجي بعد. اختره مرة واحدة (مثل التنزيلات أو مجلد سحابي) حتى تُحفظ كل النسخ خارج التطبيق وتبقى بعد حذفه. لن تُحفظ أي نسخة داخل التطبيق وحده.';
    if (openBtn) openBtn.style.display = 'none';
  }
}
function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('ar', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}
// جوهر الاستعادة: يستبدل بيانات المزرعة بالكامل من p، بعدّاد تقدم ومنع تكرار ونجاح بالأعداد.
// إعادة طلب الاستعادة نفسها لا تكرر المحتويات: الاستبدال كامل، وطلب ثانٍ أثناء العمل يُرفض.
let _restoreBusy = false, _lastRestoreCounts = null;
function restoreSuccessText() {
  const c = _lastRestoreCounts;
  return c ? ('تمت الاستعادة ✅ ' + c.animals + ' بهيمة • ' + c.births + ' ولادة • ' + c.vaccinations + ' تطعيم • ' + c.treatments + ' علاج') : 'تمت الاستعادة ✅';
}
function showRestoreProgress(done, total, label) {
  let box = document.getElementById('restoreProgress');
  if (!box) {
    box = document.createElement('div');
    box.id = 'restoreProgress';
    box.style.cssText = 'position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:20px';
    box.innerHTML = '<div style="background:var(--card,#fff);border-radius:14px;padding:18px;max-width:360px;width:100%;text-align:center">'
      + '<div style="font-weight:700;margin-bottom:8px">انتظر لحظات… جارٍ الاستعادة</div>'
      + '<div id="rp_label" class="muted"></div>'
      + '<div style="height:10px;background:#eee;border-radius:99px;overflow:hidden;margin:10px 0"><div id="rp_bar" style="height:100%;width:0;background:#2e7d32"></div></div>'
      + '<div id="rp_count"></div></div>';
    document.body.appendChild(box);
  }
  const pct = total ? Math.min(100, Math.round(done * 100 / total)) : 100;
  box.querySelector('#rp_label').textContent = label || '';
  box.querySelector('#rp_bar').style.width = pct + '%';
  box.querySelector('#rp_count').textContent = done + ' / ' + total + ' (' + pct + '%)';
}
function hideRestoreProgress() { const b = document.getElementById('restoreProgress'); if (b) b.remove(); }
async function applyRestorePayload(p) {
  if (_restoreBusy) { toast('الاستعادة جارية الآن — انتظر لحظات، لن تُكرر المحتويات'); return false; }
  if (!p || !Array.isArray(p.animals)) { toast('هذا الملف ليس نسخة احتياطية من حلالي'); return false; }
  // فحص وترقية قبل أي مسح: حقول قديمة تُرقّى وناقصة تُضاف فارغة بقيم آمنة
  const norm = window.MrahiLogic ? window.MrahiLogic.normalizeRestorePayload(p) : { payload: p, report: null };
  if (!norm.payload) { toast('هذا الملف ليس نسخة احتياطية من حلالي'); return false; }
  p = norm.payload;
  _restoreBusy = true;
  _suppressBackupReminder = true;
  const counts = window.MrahiLogic ? window.MrahiLogic.restoreCounts(p) : { total: p.animals.length, animals: p.animals.length, births: 0, vaccinations: 0, treatments: 0 };
  let done = 0;
  const tick = label => { done++; showRestoreProgress(done, counts.total, label); };
  showRestoreProgress(0, counts.total, 'فحص النسخة وترقية حقولها ثم حفظ نسخة قبل الاستعادة خارج التطبيق');
  try {
    const ok = await guard(async () => {
      // شبكة أمان إلزامية خارج التطبيق قبل أي مسح: بلا مجلد خارجي لا استعادة فوق بيانات حالية
      if (C.animals.length) {
        const filename = 'حلالي-قبل-الاستعادة-' + stamp() + '.json';
        const cur = snapshot('pre-restore'); cur.backupFile = filename;
        const r = await saveBackupExternal(filename, JSON.stringify(cur, null, 2), true);
        if (!r.ok) throw new Error('اختر مجلد نسخ خارج التطبيق أولًا حتى تُحفظ نسخة قبل الاستعادة وتبقى بعد حذف التطبيق');
        try { await sb.from('mrahi_backups').insert({ label: 'تلقائية قبل الاستعادة ' + fmtDateTime(new Date().toISOString()), payload: cur, animals_count: C.animals.length }); } catch (e) {}
      }
      // وسائط الجهاز الحالي تُحفظ روابطها لإعادة تعيينها لأرقام البهائم الجديدة
      let mediaRows = [];
      try { const mr = await sb.from('mrahi_media').select('*'); mediaRows = mr.data || []; } catch (e) {}
      const delChecked = async (t) => {
        const { error } = await sb.from(t).delete().neq('id', -1);
        if (error) throw new Error('تعذّر مسح ' + t + ' قبل الاستعادة: ' + (error.message || error));
      };
      // مجموعة غائبة من نسخة قديمة لا تمسح جدولها الحالي
      if (Array.isArray(p.treatments)) await delChecked('mrahi_treatments');
      if (Array.isArray(p.vaccinations)) await delChecked('mrahi_vaccinations');
      if (Array.isArray(p.births)) await delChecked('mrahi_births');
      if (Array.isArray(p.pregnancies)) await delChecked('mrahi_pregnancies');
      if (Array.isArray(p.matings)) await delChecked('mrahi_matings');
      if (Array.isArray(p.vaccineTypes)) await delChecked('mrahi_vaccine_types');
      if (Array.isArray(p.treatmentTypes)) await delChecked('mrahi_treatment_types');
      if (Array.isArray(p.expenses)) await delChecked('mrahi_expenses');
      if (Array.isArray(p.medstock)) await delChecked('mrahi_med_stock');
      if (Array.isArray(p.types) && p.types.length) await delChecked('mrahi_types');
      await delChecked('mrahi_animals');
      await delChecked('mrahi_trash');   // لقطات سلة بأرقام قديمة قد تعيد بهيمة لغير مكانها
      if (Array.isArray(p.types)) {
        for (const t of p.types) await dbInsert('types', stripIds(t, ['id']));
      }
      const idMap = {};
      // منع تكرار داخل الملف نفسه: رقم واحد = بهيمة واحدة
      const seen = new Set();
      const ordered = (p.animals || []).slice().sort((a, b) => a.id - b.id).filter(a => {
        if (a.id != null && seen.has(a.id)) return false;
        if (a.id != null) seen.add(a.id);
        return true;
      });
      // حظيرة يتيمة أو اسم حظيرة قديم: تُربط بحظيرة النسخة بالاسم إن وُجدت وإلا بلا حظيرة صراحة
      let restorePens = null;
      try { restorePens = p.settings && p.settings.mrahi_pens ? JSON.parse(p.settings.mrahi_pens) : null; } catch (e) {}
      if (Array.isArray(restorePens)) {
        ordered.forEach(a => {
          if (a.pen_id != null && restorePens.some(x => Number(x.id) === Number(a.pen_id))) return;
          const byName = a.pen ? restorePens.find(x => x.name === a.pen) : null;
          a.pen_id = byName ? byName.id : null;
        });
      }
      for (const a of ordered) {
        const ins = await dbInsert('animals', stripIds(a, ['id', 'mother_id', 'father_id']));
        idMap[a.id] = ins.id;
        tick('البهائم');
      }
      for (const a of ordered) {
        const patch = {};
        if (a.mother_id && idMap[a.mother_id]) patch.mother_id = idMap[a.mother_id];
        if (a.father_id && idMap[a.father_id]) patch.father_id = idMap[a.father_id];
        if (Object.keys(patch).length) await dbUpdate('animals', idMap[a.id], patch);
      }
      const vtMap = {};
      for (const v of (p.vaccineTypes || [])) { const ins = await dbInsert('vaccineTypes', stripIds(v, ['id'])); vtMap[v.id] = ins.id; }
      const matingMap = {};
      for (const m of (p.matings || [])) { const ins = await dbInsert('matings', remap(stripIds(m, ['id']), { animal_id: idMap })); matingMap[m.id] = ins.id; tick('التلقيح'); }
      for (const pr of (p.pregnancies || [])) { await dbInsert('pregnancies', remap(stripIds(pr, ['id']), { animal_id: idMap, mating_id: matingMap })); tick('الحمل'); }
      for (const bt of (p.births || [])) { await dbInsert('births', remap(stripIds(bt, ['id']), { mother_id: idMap, offspring_id: idMap })); tick('الولادات'); }
      for (const vc of (p.vaccinations || [])) { await dbInsert('vaccinations', remap(stripIds(vc, ['id']), { animal_id: idMap, type_id: vtMap })); tick('التطعيمات'); }
      for (const tr of (p.treatments || [])) { await dbInsert('treatments', remap(stripIds(tr, ['id']), { animal_id: idMap })); tick('العلاجات'); }
      for (const tt of (p.treatmentTypes || [])) await dbInsert('treatmentTypes', stripIds(tt, ['id']));
      for (const ex of (p.expenses || [])) { await dbInsert('expenses', remap(stripIds(ex, ['id']), { animal_id: idMap })); tick('المصروفات'); }
      for (const ms of (p.medstock || [])) { await dbInsert('medstock', stripIds(ms, ['id'])); tick('مخزون الأدوية'); }
      if (Array.isArray(p.notes)) { await delChecked('mrahi_notes'); for (const n of p.notes) { const { error } = await sb.from('mrahi_notes').insert(stripIds(n, ['id'])); if (error) throw new Error('تعذّرت استعادة ملاحظة: ' + (error.message || error)); } }
      if (Array.isArray(p.tips)) { await delChecked('mrahi_tips'); for (const n of p.tips) { const { error } = await sb.from('mrahi_tips').insert(stripIds(n, ['id'])); if (error) throw new Error('تعذّرت استعادة نصيحة: ' + (error.message || error)); } }
      if (p.settings && typeof p.settings === 'object') {
        BACKUP_SETTING_KEYS.forEach(k => { if (typeof p.settings[k] === 'string') { try { localStorage.setItem(k, p.settings[k]); } catch (e) {} } });
        // نسخة قديمة بلا أعضاء: مالك فقط وإدارة عربية، ولا لغة جهاز باقية من قبل الاستعادة
        try { localStorage.removeItem('mrahi_lang'); } catch (e) {}
        // حقول النت الجديدة غائبة/قديمة: الاستعادة بصمت وطبيعياً، ونسخة
        // الإنترنت ترجع مخفية ملغاة التنشيط بلا حذف جلسة أو حساب محفوظ.
        try {
          localStorage.setItem('mrahi_internet_version_visible', '0');
          const ss = loadSyncSettings();
          saveSyncSettings(Object.assign({}, ss, { enabled: false }));
          stopInboxWatch();
        } catch (e) {}
        ['mrahi_text_overrides_bn','mrahi_members_local','mrahi_current_member','mrahi_messages_local','mrahi_approval_requests','mrahi_owner_pin_hash'].forEach(k => { if (typeof p.settings[k] !== 'string') { try { localStorage.removeItem(k); } catch (e) {} } });
        // حالة قفل التعديل من النسخة نفسها: فتح دائم إن وُجد، ونسخة قديمة بلا المفتاح تعود مقفولة
        try { if (p.settings.mrahi_edit_unlock_permanent !== '1') localStorage.removeItem('mrahi_edit_unlock_permanent'); localStorage.removeItem('mrahi_edit_unlock_until'); } catch (e) {}
        _terms = null;
        try { localStorage.setItem('mrahi_text_overrides', JSON.stringify(MrahiLogic.normalizeTextOverrides(localStorage.getItem('mrahi_text_overrides') || '{}', TEXT_REGISTRY(), 'ar'))); localStorage.setItem('mrahi_text_overrides_bn', JSON.stringify(MrahiLogic.normalizeTextOverrides(localStorage.getItem('mrahi_text_overrides_bn') || '{}', TEXT_REGISTRY(), 'bn'))); _textPairs = null; } catch (e) {}
        try { const _rm = applyCurrentMember(); setRouteLang(MrahiLogic.routeLang(_rm, parseHash().name)); } catch (e) {}
        // تنبيهات لبهائم محددة: أعد تعيين أرقامها، وما لا يوجد في النسخة يُحذف من النطاق
        try {
          const rems = JSON.parse(localStorage.getItem('mrahi_reminders') || '[]');
          if (Array.isArray(rems)) {
            rems.forEach(r => { if (Array.isArray(r.animals)) r.animals = r.animals.map(id => idMap[id]).filter(Boolean); });
            localStorage.setItem('mrahi_reminders', JSON.stringify(rems));
          }
        } catch (e) {}
        // تنبيهات البهائم: أعد تعيين animal_id، وما لا بهيمة له في النسخة يُحذف، والقديمة الناقصة تُرقّى بلا فشل
        try {
          let alerts = window.MrahiLogic.normalizeAnimalAlerts(JSON.parse(localStorage.getItem('mrahi_animal_alerts') || '[]'))
            .map(x => Object.assign({}, x, { animal_id: idMap[x.animal_id] }))
            .filter(x => x.animal_id);
          ordered.forEach(a => {
            const to = a.status || 'present';
            alerts = window.MrahiLogic.alertsForStatusTransition(alerts, idMap[a.id], to === 'present' ? 'sold' : 'present', to);
          });
          localStorage.setItem('mrahi_animal_alerts', JSON.stringify(alerts));
        } catch (e) {}
        // تسلسل الحظائر لا يصطدم بحظيرة مستعادة
        try {
          const pensNow = JSON.parse(localStorage.getItem('mrahi_pens') || '[]');
          const maxPen = pensNow.reduce((mx, x) => Math.max(mx, Number(x.id) || 0), 0);
          const seq = parseInt(localStorage.getItem('mrahi_pen_id_seq') || '0', 10) || 0;
          if (seq <= maxPen) localStorage.setItem('mrahi_pen_id_seq', String(maxPen + 1));
        } catch (e) {}
      }
      try {
        const aps = loadApprovals().map(r => {
          if (r.status !== 'pending') return r;
          if (r.rec_id != null && Number(r.rec_id) > 0) { if (idMap[r.rec_id] == null) return Object.assign({}, r, { status: 'rejected', decided_by: 'الاستعادة', decided_at: new Date().toISOString() }); r = Object.assign({}, r, { rec_id: idMap[r.rec_id] }); }
          const o = Object.assign({}, r.obj || {});
          ['animal_id','mother_id','offspring_id','father_id','mating_id'].forEach(k => { if (o[k] != null && Number(o[k]) > 0 && idMap[o[k]] != null) o[k] = idMap[o[k]]; });
          return Object.assign({}, r, { obj: o });
        });
        saveApprovals(aps);
      } catch (e) {}
      // إعادة ربط وسائط الجهاز وسجل التعديلات بأرقام البهائم الجديدة، وحذف ما لا بهيمة له في النسخة
      for (const mr of mediaRows) {
        if (idMap[mr.animal_id]) await sb.from('mrahi_media').update({ animal_id: idMap[mr.animal_id] }).eq('id', mr.id);
        else await sb.from('mrahi_media').delete().eq('id', mr.id);
      }
      try {
        const el = await sb.from('mrahi_edit_log').select('*');
        for (const e of (el.data || [])) {
          if (e.tbl === 'animals' && idMap[e.rec_id]) await sb.from('mrahi_edit_log').update({ rec_id: idMap[e.rec_id] }).eq('id', e.id);
          else if (e.tbl === 'animals') await sb.from('mrahi_edit_log').delete().eq('id', e.id);
        }
      } catch (e) {}
    }, { timeout: 0, label: 'الاستعادة' });
    if (ok) {
      _lastRestoreCounts = counts;
      showRestoreProgress(counts.total, counts.total, 'اكتملت الاستعادة');
      await loadAll();
      await writeMirrorBackup();   // الموازية تعكس المستعاد فورًا في المجلد الخارجي
    }
    return ok;
  } finally {
    hideRestoreProgress();
    _suppressBackupReminder = false;
    _restoreBusy = false;
  }
}
/* استعادة نسخة داخلية: تتطلب صلاحيات تعديل على الأقسام لإعادة الكتابة */
async function restoreBackup(id) {
  const bk = C.backups.find(x => x.id === id);
  if (!bk || !bk.payload) { toast('النسخة غير موجودة'); return; }
  if (currentMember().role !== 'owner') { toast('الاستعادة للمالك فقط (تستبدل بيانات المزرعة)'); return; }
  if (isEditLocked()) { toast('🔒 الاستعادة مقفولة — افتحها من أيقونة ⋮ أعلى الشاشة'); return; }
  if (!await confirm2('استعادة هذه النسخة ستستبدل بيانات المزرعة الحالية بالكامل. متابعة؟')) return;
  const ok = await applyRestorePayload(bk.payload);
  if (ok) { toast(restoreSuccessText()); setHash('#/home'); render(); }
}
// عرض/تحديث قائمة الملفات المحفوظة على الجهاز (تحت شاشة النسخ الاحتياطي)
async function refreshFsBackupList() {
  const box = document.getElementById('fsBackupList'); if (!box) return;
  const files = await listBackupFilesSmart();
  const kindOf = n => window.MrahiLogic ? window.MrahiLogic.backupKindLabel(window.MrahiLogic.backupKindOf(n)) : 'نسخة';
  const byKind = {};
  files.forEach(f => { const k = kindOf(f.name); byKind[k] = (byKind[k] || 0) + 1; });
  const summary = files.length ? '<div class="muted" style="margin-bottom:6px">' + Object.keys(byKind).map(k => k + ': ' + byKind[k]).join(' • ') + '</div>' : '';
  box.innerHTML = summary + (files.length ? files.map(f => `<div class="card" style="margin:6px 0">
      <div class="li-title">${esc(f.name)}</div>
      <div class="li-sub">${kindOf(f.name)} • ${f.mtime ? fmtDateTime(new Date(f.mtime).toISOString()) : '—'}${f.size ? ' • ' + Math.max(1, Math.round(f.size / 1024)) + ' KB' : ''}</div>
      <div class="btn-row" style="margin-top:6px">
        ${/\.csv$/i.test(f.name) ? '' : `<button class="btn sm" data-fsrestore="${esc(f.name)}">استعادة</button>`}
        <button class="btn sm outline" data-fsshare="${esc(f.name)}">📤 مشاركة</button>
        <button class="btn sm danger" data-fsdel="${esc(f.name)}">حذف</button>
      </div></div>`).join('') : '<div class="muted">لا توجد ملفات خارجية بعد — اختر المجلد الخارجي أولًا.</div>');
  box.querySelectorAll('[data-fsrestore]').forEach(b => b.addEventListener('click', () => restoreFromFsFile(b.dataset.fsrestore)));
  box.querySelectorAll('[data-fsshare]').forEach(b => b.addEventListener('click', async () => {
    const txt = await readBackupFileSmart(b.dataset.fsshare);
    if (txt) shareOrDownload(b.dataset.fsshare, txt, 'application/json'); else toast('تعذّرت قراءة الملف');
  }));
  box.querySelectorAll('[data-fsdel]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirm2('حذف هذا الملف نهائياً من الجهاز؟ لا يمكن التراجع عن هذا الإجراء.', { danger: true })) return;
    const ok = await deleteBackupFileSmart(b.dataset.fsdel);
    if (ok) { toast('تم حذف الملف'); refreshFsBackupList(); } else toast('تعذّر الحذف');
  }));
}
// استعادة من ملف محفوظ على الجهاز
async function restoreFromFsFile(name) {
  if (currentMember().role !== 'owner') { toast('الاستعادة للمالك فقط (تستبدل بيانات المزرعة)'); return; }
  if (isEditLocked()) { toast('🔒 الاستعادة مقفولة — افتحها من أيقونة ⋮ أعلى الشاشة'); return; }
  const txt = await readBackupFileSmart(name);
  if (!txt) { toast('تعذّرت قراءة الملف'); return; }
  let p; try { p = JSON.parse(txt); } catch (e) { toast('ملف تالف أو غير صالح'); return; }
  if (!await confirm2('استعادة هذا الملف ستستبدل بيانات المزرعة الحالية بالكامل. متابعة؟', { danger: true })) return;
  const ok = await applyRestorePayload(p);
  if (ok) { toast(restoreSuccessText()); setHash('#/home'); render(); }
}
function stripIds(obj, keys) {
  const o = Object.assign({}, obj);
  keys.forEach(k => delete o[k]);
  delete o.created_by;   // created_at يبقى: تاريخ الإدخال الأصلي لا تاريخ الاستعادة
  return o;
}
function remap(obj, maps) {
  const o = Object.assign({}, obj);
  for (const key in maps) {
    if (o[key] != null) o[key] = maps[key][o[key]] || null; // أعِد التعيين أو صفّر المرجع المفقود
  }
  return o;
}
function stamp() { return new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'); }
// silent: يمنع توست "تم تنزيل الملف" الافتراضي — يستخدمها استدعاء يعرض توستاً خاصاً به بعد حفظ نسخة حقيقية على الجهاز (تبادل المعلومات)
async function shareOrDownload(filename, text, mime, silent) {
  const blob = new Blob([text], { type: mime });
  if (await nativeShareFile(filename, blob, 'حلالي')) { if (!silent) toast('فتحت قائمة المشاركة — اختر واتساب أو غيره 📨'); return; }
  const file = new File([blob], filename, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'نسخة احتياطية — حلالي' }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  const r = await saveFileWithPicker(filename, blob);
  if (!silent) toast(r.ok ? ('حُفظ ' + r.name + ' في: ' + r.place + ' ✅') : r.cancelled ? 'أُلغي الحفظ — لم يُحفظ شيء' : 'تعذّرت المشاركة والحفظ');
}
async function exportJson() {
  const filename = 'حلالي-مشاركة-' + stamp() + '.json';
  const data = snapshot('share'); data.backupFile = filename;
  const text = JSON.stringify(data, null, 2);
  const r = await saveBackupExternal(filename, text, true);   // خارجية أولًا فتبقى بعد حذف التطبيق
  if (!r.ok) { toast('لم تُشارك النسخة: اختر مجلدًا خارج التطبيق أولًا'); return; }
  await shareOrDownload(filename, text, 'application/json');
}
async function exportCsv() {
  const cell = s => { s = String(s == null ? '' : s); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const head = ['النوع', 'الحظيرة الحالية', 'المعرف', 'نوع المعرف', 'الاسم', 'الجنس', 'المصدر', 'تاريخ الميلاد', 'العمر/العمر عند الخروج', 'اللون', 'الحالة', 'تاريخ الخروج', 'تاريخ البيع', 'سعر البيع', 'تاريخ النفوق', 'تاريخ الإهداء', 'أهديت إلى', 'تاريخ الفقد', 'تاريخ الذبح', 'رقم الأم', 'اسم الأب', 'ملاحظات'];
  const rows = C.animals.map(a => [arOf(TYPES, a.type), isExited(a) ? '' : animalPenName(a), a.code, arOf(IDKIND, a.idkind), a.name, arOf(SEX, a.sex), sourceLabelOf(a), a.birth, ageLineOf(a), a.color, arOf(STATUS, a.status), exitDateOf(a) || '', a.sale_date || '', a.sale_price != null ? a.sale_price : '', a.dead_date || '', a.gift_date || '', a.gift_to || '', a.missing_date || '', a.slaughter_date || '', (motherAnimalOf(a) ? displayText(motherAnimalOf(a)) : (a.mother_name || '')), (fatherAnimalOf(a) ? displayText(fatherAnimalOf(a)) : (a.father_name || '')), a.notes].map(cell).join(','));
  const filename = 'حلالي-بهائم-' + stamp() + '.csv';
  const text = '﻿' + head.join(',') + '\n' + rows.join('\n');
  const r = await saveBackupExternal(filename, text, true);
  if (!r.ok) { toast('لم يُصدَّر: اختر مجلدًا خارج التطبيق أولًا'); return; }
  await shareOrDownload(filename, text, 'text/csv');
}

/* ===== تبادل المعلومات — تصدير/استيراد دليل التواصل والمهرجانات والملاحظات وفحول خارج المراح بين مستخدمي التطبيق =====
   عمداً مقتصر على معلومات لا تخصّ حلالك الخاص (لا بهائم ولا سجلات صحية) — قابلة للمشاركة بأمان مع مربٍّ آخر.
   الاستيراد يُضيف لبياناتك الحالية ولا يستبدلها، ويتجاهل أي عنصر مطابق (نفس الاسم/الرقم) لعنصر لديك أصلاً. */
// ملف التبادل في المجلد الخارجي نفسه (يُختار مرة واحدة) فيبقى بعد حذف التطبيق، لا داخل مساحته
async function saveExchangeFileSmart(filename, text) {
  return (await saveBackupExternal(filename, text, true)).ok;
}
async function refreshExchangePathInfo() {
  const box = document.getElementById('ex_pathInfo'); if (!box) return;
  const sf = await sfGetFolder();
  const openBtn = document.getElementById('ex_open');
  if (sf) {
    box.innerHTML = '📂 يُحفظ في مجلد النسخ الخارجي: <b>' + esc(sf.name || 'مجلد خارجي') + '</b> — يبقى بعد حذف التطبيق';
    if (openBtn) openBtn.style.display = '';
  } else {
    box.innerHTML = '⚠️ اختر مجلد النسخ الخارجي مرة واحدة حتى يبقى الملف بعد حذف التطبيق.';
    if (openBtn) openBtn.style.display = 'none';
  }
}
function screenExchange() {
  if (!can('animals', 'admin')) { view().innerHTML = noPerm(); return; }
  const contacts = loadContacts(), festivals = loadFestivals(), extSires = loadExternalSires();
  const hasFs = !!fsPlugin();
  const hasSf = !!sfPlugin();
  view().innerHTML = `<div class="muted" style="margin-bottom:8px">صدّر بعض معلوماتك العامة (لا تخصّ حلالك الخاص) وشاركها مع مربٍّ آخر يستخدم حلالي — عبر واتساب أو أي وسيلة أخرى — ليستوردها في تطبيقه، أو استورد ملفاً وصلك منه.</div>
    <div class="card"><h3>📤 تصدير</h3>
      <label class="check" style="display:flex;align-items:center;gap:8px;margin:6px 0"><input type="checkbox" id="ex_contacts" checked> 📇 دليل التواصل (${contacts.length})</label>
      <label class="check" style="display:flex;align-items:center;gap:8px;margin:6px 0"><input type="checkbox" id="ex_festivals" checked> 🎪 دليل المهرجانات (${festivals.length})</label>
      <label class="check" style="display:flex;align-items:center;gap:8px;margin:6px 0"><input type="checkbox" id="ex_notes" checked> 📓 دفتر الملاحظات (<span id="ex_notes_count">…</span>)</label>
      <label class="check" style="display:flex;align-items:center;gap:8px;margin:6px 0"><input type="checkbox" id="ex_sires" checked> 🐏 فحول خارج المراح (${extSires.length})</label>
      <div class="btn-row" style="margin-top:8px">
        ${hasFs ? `<button class="btn" id="ex_save">💾 حفظ الملف على الجهاز</button>` : ''}
        <button class="btn ${hasFs ? 'outline' : ''}" id="ex_send">📨 إرسال (واتساب أو أي تطبيق)</button>
      </div>
      ${hasFs ? `<div class="muted" style="font-size:.82rem;margin-top:8px" id="ex_pathInfo">📍 جارٍ التحميل…</div>
      ${hasSf ? `<div class="btn-row" style="margin-top:6px">
        <button class="btn sm outline" id="ex_pick">📂 اختيار/تغيير مجلد الحفظ...</button>
        <button class="btn sm outline" id="ex_open" style="display:none">📂 فتح المجلد</button>
      </div>` : ''}
      <div class="muted" style="font-size:.82rem;margin-top:4px">«💾 حفظ» يحفظ الملف على جهازك فقط (المكان أعلاه). «📨 إرسال» يحاول أيضاً فتح قائمة "مشاركة" النظام لإرسال الملف مباشرة عبر واتساب أو أي تطبيق آخر — وفي كل الأحوال يبقى محفوظاً على جهازك.</div>` : `<div class="muted" style="font-size:.82rem;margin-top:4px">«📨 إرسال» يحاول فتح قائمة "مشاركة" المتصفّح؛ إن لم تظهر يُنزَّل الملف مباشرة (غالباً في مجلد التنزيلات).</div>`}
    </div>
    <div class="card"><h3>📥 استيراد</h3>
      <div class="muted" style="font-size:.82rem;margin-bottom:8px">اختر ملف «تبادل معلومات» وصلك من مربٍّ آخر (نفس نوع الملف الذي يصدّره هذا القسم) — يُضاف لبياناتك الحالية، لا يستبدلها.</div>
      <label class="btn outline" style="cursor:pointer">📂 اختيار ملف واستيراد<input type="file" id="ex_file" accept="application/json,.json" style="display:none"></label>
    </div>`;
  (async () => { try { const { data } = await sb.from('mrahi_notes').select('*'); const el = document.getElementById('ex_notes_count'); if (el) el.textContent = String((data || []).length); } catch (e) {} })();
  if (hasFs) refreshExchangePathInfo();

  const buildExchangePackage = async () => {
    const pkg = { exportedAt: new Date().toISOString(), app: 'حلالي' };
    let any = false;
    if (document.getElementById('ex_contacts').checked) { pkg.contacts = loadContacts(); any = true; }
    if (document.getElementById('ex_festivals').checked) { pkg.festivals = loadFestivals(); any = true; }
    if (document.getElementById('ex_sires').checked) { pkg.externalSires = loadExternalSires(); any = true; }
    if (document.getElementById('ex_notes').checked) { try { const { data } = await sb.from('mrahi_notes').select('*'); pkg.notes = data || []; any = true; } catch (e) {} }
    return any ? pkg : null;
  };
  if (hasFs) document.getElementById('ex_save').addEventListener('click', saveHandler(async () => {
    const pkg = await buildExchangePackage();
    if (!pkg) { toast('اختر عنصراً واحداً على الأقل'); return; }
    const filename = 'حلالي-تبادل-معلومات-' + stamp() + '.json';
    const saved = await saveExchangeFileSmart(filename, JSON.stringify(pkg, null, 2));
    toast(saved ? 'تم حفظ الملف في مجلدك الخارجي — يبقى بعد حذف التطبيق' : 'لم يُحفظ: اختر مجلدًا خارج التطبيق أولًا');
  }));
  document.getElementById('ex_send').addEventListener('click', async () => {
    const pkg = await buildExchangePackage();
    if (!pkg) { toast('اختر عنصراً واحداً على الأقل'); return; }
    const filename = 'حلالي-تبادل-معلومات-' + stamp() + '.json';
    const text = JSON.stringify(pkg, null, 2);
    const saved = hasFs ? await saveExchangeFileSmart(filename, text) : false;
    if (!saved) { toast('لم يُرسل: اختر مجلدًا خارج التطبيق أولًا'); return; }
    await shareOrDownload(filename, text, 'application/json', true);
    toast('حاول التطبيق فتح قائمة المشاركة — والملف محفوظ في مجلدك الخارجي');
  });
  if (hasFs && hasSf) {
    document.getElementById('ex_pick').addEventListener('click', async () => {
      try {
        const r = await sfPlugin().pickFolder();
        if (r && r.uri) { toast('تم اختيار مجلد الحفظ: ' + (r.name || '')); await refreshExchangePathInfo(); }
      } catch (e) { /* ألغى المستخدم الاختيار أو حدث خطأ */ }
    });
    document.getElementById('ex_open').addEventListener('click', async () => {
      const ok = await sfOpenFolder();
      if (!ok) toast('تعذّر فتح المجلد — لا يوجد تطبيق ملفات مناسب على جهازك، جرّب تطبيق "الملفات" أو مدير ملفات آخر');
    });
  }

  document.getElementById('ex_file').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    let pkg;
    try { pkg = JSON.parse(await file.text()); } catch (err) { toast('الملف غير صالح — تأكّد أنه ملف تبادل معلومات من حلالي'); return; }
    const counts = { contacts: (pkg.contacts || []).length, festivals: (pkg.festivals || []).length, notes: (pkg.notes || []).length, externalSires: (pkg.externalSires || []).length };
    if (!counts.contacts && !counts.festivals && !counts.notes && !counts.externalSires) { toast('لا توجد بيانات قابلة للاستيراد في هذا الملف'); return; }
    const summary = [
      counts.contacts ? `📇 ${counts.contacts} جهة تواصل` : '',
      counts.festivals ? `🎪 ${counts.festivals} مهرجان/فعالية` : '',
      counts.notes ? `📓 ${counts.notes} ملاحظة` : '',
      counts.externalSires ? `🐏 ${counts.externalSires} فحل خارجي` : '',
    ].filter(Boolean).join(' • ');
    if (!await confirm2(`استيراد: ${summary}؟ تُضاف إلى بياناتك الحالية (لا تستبدلها)، وتُتجاهَل أي عناصر مطابقة لعناصر لديك أصلاً.`)) return;
    const ok = await guard(async () => { await importExchangePackage(pkg); });
    if (ok) { toast('تم الاستيراد'); await loadAll(); screenExchange(); }
  });
}
// يولّد معرّفاً محلياً فريداً جديداً للعنصر المستورَد (بنفس تقليد id النصّي لهذه القوائم) — لا يُعاد استخدام معرّف المُصدِّر أبداً
const newLocalId = (prefix) => prefix + Date.now() + Math.random().toString(36).slice(2, 7);
async function importExchangePackage(pkg) {
  guardWrite('admin');
  if (Array.isArray(pkg.contacts)) {
    const cur = loadContacts();
    const key = (c) => (c.name || '') + '|' + (c.phone || '');
    const existing = new Set(cur.map(key));
    const toAdd = pkg.contacts.filter(c => c && c.name && !existing.has(key(c))).map(c => Object.assign({}, c, { id: newLocalId('c') }));
    if (toAdd.length) saveContacts(cur.concat(toAdd));
  }
  if (Array.isArray(pkg.festivals)) {
    const cur = loadFestivals();
    const key = (f) => (f.name || '') + '|' + (f.date || '');
    const existing = new Set(cur.map(key));
    const toAdd = pkg.festivals.filter(f => f && f.name && !existing.has(key(f))).map(f => Object.assign({}, f, { id: newLocalId('fx') }));
    if (toAdd.length) saveFestivals(cur.concat(toAdd));
  }
  if (Array.isArray(pkg.externalSires)) {
    const cur = loadExternalSires();
    const key = (s) => (s.code || '') + '|' + (s.name || '');
    const existing = new Set(cur.map(key));
    const toAdd = pkg.externalSires.filter(s => s && (s.code || s.name) && !existing.has(key(s))).map(s => Object.assign({}, s, { id: newLocalId('exs') }));
    if (toAdd.length) saveExternalSires(cur.concat(toAdd));
  }
  if (Array.isArray(pkg.notes)) {
    let curNotes = [];
    try { const { data } = await sb.from('mrahi_notes').select('*'); curNotes = data || []; } catch (e) {}
    const key = (n) => (n.title || '') + '|' + (n.detail || '');
    const existing = new Set(curNotes.map(key));
    for (const n of pkg.notes) {
      if (!n || !n.title || existing.has(key(n))) continue;
      try { await sb.from('mrahi_notes').insert({ title: n.title, detail: n.detail || '' }); } catch (e) { /* أفضل جهد */ }
    }
  }
}

/* ===== تفقد الحلال وإحصائيات ===== */
let inspectTab = 'smart';
let inspType = '';   // نوع الحلال المعروض في الإحصائيات (كل نوع مستقلّ)
let entryLogType = '';   // نوع الحلال المعروض في سجل الدخول ('' = كل الأنواع معاً)
let lineageMode = 'flat';   // عرض الأنساب: قائمة (الأم ← مواليدها) أو شجرة متعدّدة الأجيال
let afSex = 'male', afSrc = 'born', afCmp = 'gt', afMonths = 3;   // كشف بالعمر (الجنس/المصدر/المقارنة/الأشهر)
const codeNumOf = (a) => MrahiLogic.codeNumOf(a);   // يقبل الأرقام العربية في الكود
const aMini = (a) => `<div class="card click" data-aid="${a.id}" style="margin:6px 0"><div class="li-title">${display(a)}</div><div class="li-sub">${arOf(TYPES, a.type)} • ${esc(sexTerm(a))}${!isExited(a) && animalPenName(a) ? ' • ' + esc(animalPenName(a)) : ''}${a.status !== 'present' ? ' • ' + arOf(STATUS, a.status) + (exitDateOf(a) ? ' ' + fmtDate(exitDateOf(a)) : '') + (ageTextOf(a) ? ' • ' + esc(ageLineOf(a)) : '') : ''}</div></div>`;
function screenInspect() {
  if (!can('animals', 'view')) { view().innerHTML = noPerm(); return; }
  const tabs = [
    { k: 'smart', ar: '🧠 تحليل ذكي' }, { k: 'entrylog', ar: '📜 سجل الدخول' }, { k: 'stats', ar: '📊 إحصائيات' }, { k: 'index', ar: '🔢 فهرس' }, { k: 'dups', ar: '♻ تكرار الأرقام' },
    { k: 'production', ar: '👶 الإنتاج عندي بدون المشترى' }, { k: 'offspring', ar: '👶 المنتِجون' }, { k: 'agefilter', ar: '🔎 كشف بالعمر' }, { k: 'lineage', ar: '👪 الأنساب' }, { k: 'twins', ar: '👯 التوائم' }, { k: 'gaps', ar: '⚠️ نواقص' },
  ];
  view().innerHTML = `<div class="chips">${tabs.map(t => `<span class="chip ${inspectTab === t.k ? 'active' : ''}" data-it="${t.k}">${t.ar}</span>`).join('')}</div><div id="inspBody"></div>`;
  view().querySelectorAll('[data-it]').forEach(c => c.addEventListener('click', () => { inspectTab = c.dataset.it; screenInspect(); }));
  renderInspect();
}
function renderInspect() {
  const body = document.getElementById('inspBody');
  const A = C.animals;
  const present = A.filter(a => a.status === 'present');
  if (inspectTab === 'smart') {
    // تحليل ذكي: يفكّك رقم «في الحظيرة» بالرئيسية ويوضّح سبب اختلافه عن عدد قائمة «الحلال»
    const counted = present.filter(inHerdCount);
    const notCounted = present.filter(a => !inHerdCount(a));
    const reasonOf = (a) => ({ manual_out: 'manual', sire_setting: 'sire', male_setting: 'male' }[countedInfoOf(a).reason] || 'young');
    const anomalies = countedAnomalies();
    const reasonLists = { manual: [], sire: [], male: [], young: [] };
    notCounted.forEach(a => { reasonLists[reasonOf(a)].push(a); });
    const soldL = A.filter(a => a.status === 'sold'), deadL = A.filter(a => a.status === 'dead');
    const givenL = A.filter(a => a.status === 'given'), missingL = A.filter(a => a.status === 'missing'), slaughteredL = A.filter(a => a.status === 'slaughtered');
    const byType = TYPES.map(t => {
      const pt = present.filter(a => a.type === t.k);
      if (!pt.length) return null;
      const ct = pt.filter(inHerdCount);
      return { t, all: pt, counted: ct };
    }).filter(Boolean);
    // كل رقم هنا قابل للضغط — يفتح قائمة البهائم فعلياً، وكل بهيمة في القائمة رابط مباشر لسجلّها (بدل رقم صامت فقط)
    const inspRowLists = {};
    let rk = 0;
    const clickRow = (label, list, title) => { const key = 'r' + (rk++); inspRowLists[key] = { list, title: title || label }; return `<div class="row click" data-rowlist="${key}"><span class="k">${label}</span><span class="v v-num">${list.length}</span></div>`; };
    const breakdown = speciesBreakdown(A);
    const speciesHtml = breakdown.sections.map(sec => {
      const otherUncounted = sec.uncounted.filter(a => !isFollowingMother(a));
      return `<div class="card"><h3>${esc(sec.label)} — موجود (${sec.present.length})</h3>
        ${sec.present.length ? clickRow('موجود حالياً', sec.present, sec.label + ' — موجود حالياً') : ''}
        ${sec.counted.length ? clickRow('🟢 بالحظيرة (محتسَب)', sec.counted, sec.label + ' — بالحظيرة') : ''}
        ${sec.following.length ? clickRow('👶 تابع لأمه — لا يدخل عدد الحظيرة', sec.following, sec.label + ' — تابع لأمه') : ''}
        ${otherUncounted.length ? clickRow('غير محتسَب أخرى (يدوي/إعداد)', otherUncounted, sec.label + ' — غير محتسَب أخرى') : ''}
        ${sec.pens.map(pg => clickRow('🏠 ' + esc(pg.penName) + (pg.mismatch ? ' ⚠️ حظيرة نوع آخر' : '') + ' — موجود', pg.items, sec.label + ' • ' + pg.penName)).join('')}
      </div>`;
    }).join('');
    const grandHtml = `<div class="card"><h3>الإجمالي العام — بعد التفصيل حسب النوع</h3>
      ${breakdown.present.length ? clickRow('موجود حالياً — ' + speciesCountText(breakdown.present), breakdown.present, 'كل الموجود') : ''}
      ${breakdown.counted.length ? clickRow('🟢 بالحظيرة — ' + speciesCountText(breakdown.counted), breakdown.counted, 'كل المحتسَب بالحظيرة') : ''}
      ${breakdown.following && breakdown.following.length ? clickRow('👶 تابع لأمه — ' + speciesCountText(breakdown.following), breakdown.following, 'كل التابع لأمه') : ''}
      ${breakdown.other && breakdown.other.length ? clickRow('غير محتسَب أخرى — ' + speciesCountText(breakdown.other), breakdown.other, 'غير محتسَب أخرى') : ''}
      ${breakdown.exited.length ? `<div class="row click" data-goarchive="1"><span class="k">🗄️ المباع/النافق وبقية الخارج — في الأرشيف من النقاط الثلاث ⋮</span><span class="v v-num">${breakdown.exited.length}</span></div>` : ''}
    </div>`;
    const reasonHtml = notCounted.length ? `<div class="card"><h3>❓ لماذا لا تُحتسب؟ — مفصلة حسب النوع</h3>` +
      breakdown.sections.map(sec => {
        const rows = [['👶 تابع لأمه', reasonLists.young.filter(a => a.type === sec.type && isFollowingMother(a))],
          ['♂ ذكور مستبعدة بالإعداد', reasonLists.male.filter(a => a.type === sec.type)],
          ['🐏 فحول مستبعدة بالإعداد', reasonLists.sire.filter(a => a.type === sec.type)],
          ['✋ استُبعدت يدوياً', reasonLists.manual.filter(a => a.type === sec.type)],
          ['🐣 صغيرة مشترى/إهداء لم تبلغ عمر الاحتساب', notCounted.filter(a => a.type === sec.type && countedInfoOf(a).reason === 'young_other')]]
          .filter(([, list]) => list.length)
          .map(([label, list]) => clickRow(esc(sec.label) + ' — ' + label, list)).join('');
        return rows;
      }).join('') + `</div>` : '';
    body.innerHTML = `
      <div class="muted" style="margin:4px 0 8px">كل نوع قسم مستقل بحظائره وموجوده ومحتسبه فقط — الخارج لا يدخل أعداد الحظيرة ومكانه الأرشيف. اضغط أي رقم لعرض بهائمه.</div>
      ${speciesHtml}
      ${grandHtml}
      ${reasonHtml}
      ${anomalies.length ? `<h3>⚠️ تنبيهات تطابق البيانات واختلاف الاحتساب (${anomalies.length} مجموعة)</h3>` + anomalies.map(countedAlertHtml).join('') : ''}
      <div class="card"><h3>📋 لماذا يختلف «العدد» أعلى قائمة الحلال؟</h3>
        <div class="muted" style="font-size:.85rem">قائمة الحلال تعرض حسب المرشّحات المحدَّدة فيها فقط (نوع/حظيرة/مصدر/جنس)، وكل نوع وحظيرة مفصولان بعنوانهما وعددهما.</div></div>`;
    inspRowLists.cAll = { list: counted, title: 'البهائم المحتسَبة الآن' };
    inspRowLists.ncAll = { list: notCounted, title: 'البهائم الموجودة غير المحتسَبة' };
    body.querySelectorAll('[data-rowlist]').forEach(el => el.addEventListener('click', () => { const d = inspRowLists[el.dataset.rowlist]; if (d) animalListModal(d.title, d.list); }));
    body.querySelectorAll('[data-goarchive]').forEach(el => el.addEventListener('click', () => setHash('#/archive')));
    bindCards(body);
    return;
  }
  if (inspectTab === 'entrylog') {
    // سجل دخول الحلال: تسلسل دخول كل بهيمة (الأقدم أولاً) مع مصدرها (ولادة/شراء/اهداء) — الصورة الكاملة لأصل الحلال
    const typeChips = `<div class="chips"><span class="chip ${!entryLogType ? 'active' : ''}" data-etype="">الكل</span>${TYPES.map(t => `<span class="chip ${entryLogType === t.k ? 'active' : ''}" data-etype="${t.k}">${t.ar}</span>`).join('')}</div>`;
    const scoped = entryLogType ? A.filter(a => a.type === entryLogType) : A.slice();
    const arr = scoped.slice().sort((x, y) => (x.created_at || '').localeCompare(y.created_at || '') || x.id - y.id);
    const srcIcon = { born: '👶 إنتاج الحظيرة', purchased: '🛒 مشترى', gift: '🎁 اهداء', unknown: '❓ مجهول المصدر — يحتاج تصنيفاً' };
    body.innerHTML = typeChips
      + `<div class="muted" style="margin:4px 0 8px">تسلسل دخول ${arr.length} بهيمة للحلال — من الأقدم للأحدث دخولاً، مع مصدر كل واحدة، لتعرف أصل حلالك كاملاً.</div>`
      + (arr.length ? speciesBreakdown(arr).sections.map(sec => `<div class="li-title" style="margin:14px 2px 6px;color:var(--green)">${esc(sec.label)} (${sec.total})</div>` +
          sec.items.slice().sort((x, y) => (x.created_at || '').localeCompare(y.created_at || '') || x.id - y.id)
            .map((a, i) => `<div class="card click" data-aid="${a.id}"><div class="li-title">${i + 1}. ${display(a)}</div><div class="li-sub">${srcIcon[sourceKindOf(a) === 'production' ? 'born' : sourceKindOf(a)] || '❓ مجهول المصدر — يحتاج تصنيفاً'} • ${esc(sexTerm(a))}${a.birth ? ' • ' + fmtDate(a.birth) : ''}${a.status !== 'present' ? ' • ' + arOf(STATUS, a.status) : ''}</div></div>`).join('')).join('') : noItem());
    body.querySelectorAll('[data-etype]').forEach(c => c.addEventListener('click', () => { entryLogType = c.dataset.etype; renderInspect(); }));
    bindCards(body);
    return;
  }
  if (inspectTab === 'stats') {
    const TK = inspType || (TYPES[0] && TYPES[0].k) || '';
    const typeChips = `<div class="chips">${TYPES.filter(t => TK === t.k || C.animals.some(a => a.type === t.k)).map(t => `<span class="chip ${TK === t.k ? 'active' : ''}" data-itype="${t.k}">${t.ar} (${C.animals.filter(a => a.type === t.k && a.status === 'present').length})</span>`).join('')}</div>`;
    const At = C.animals.filter(a => a.type === TK);          // النوع المحدّد فقط (كل نوع مستقلّ)
    const presentT = At.filter(a => a.status === 'present');
    const inHerdT = presentT.filter(inHerdCount).length;   // العدد المحتسَب (يستثني الصغار أصغر من عمر الاحتساب)
    const f = presentT.filter(a => a.sex === 'female').length, m = presentT.filter(a => a.sex === 'male').length;
    const sold = At.filter(a => a.status === 'sold').length, dead = At.filter(a => a.status === 'dead').length;
    const bornAll = presentT.filter(a => a.source === 'born');
    const boughtAll = presentT.filter(a => sourceKindOf(a) === 'purchased');
    const unknownAll = presentT.filter(a => sourceKindOf(a) === 'unknown');
    const bM = bornAll.filter(a => a.sex === 'male').length, bF = bornAll.filter(a => a.sex === 'female').length;
    const pM = boughtAll.filter(a => a.sex === 'male').length, pF = boughtAll.filter(a => a.sex === 'female').length;
    const sire = presentT.filter(a => a.sex === 'male' && MrahiLogic.canonicalPurpose(a) === 'sire').length;
    const forSale = presentT.filter(a => MrahiLogic.isForSale(a, loadPens())).length;
    const pens = {}; presentT.forEach(a => { const key = a.pen_id != null && animalPenName(a) ? animalPenName(a) + ' (#' + a.pen_id + ')' : '— بلا حظيرة'; pens[key] = (pens[key] || 0) + 1; });
    const penList = Object.entries(pens).sort((x, y) => y[1] - x[1]);
    // حظائر رئيسية مقسّمة لفروع (مثلاً حظيرة واحدة مقسّمة حسب الرعاية: ذكور/إناث صغار/حمل) — تُعرض كمربعات بإجمالي كل رئيسية مع فروعها
    const pensById = {}; presentT.forEach(a => { if (a.pen_id != null) pensById[a.pen_id] = (pensById[a.pen_id] || 0) + 1; });
    const penDefsT = allPens().filter(p => p.type === TK || presentT.some(a => MrahiLogic.animalInPen(a, p.id, allPens())));
    const rootsWithKids = penDefsT.filter(p => p.parentId == null && penDefsT.some(c => c.parentId === p.id) && presentT.some(a => MrahiLogic.animalInPen(a, p.id, allPens())));
    const penTotal = (id) => MrahiLogic.penDescendantIds(allPens(), id).reduce((s, pid) => s + (pensById[pid] || 0), 0);
    const hierBoxesHtml = rootsWithKids.length ? `<div class="card"><h3>🏠 حسب الحظيرة (رئيسية وفروعها)</h3>
        <div class="stats" style="grid-template-columns:repeat(${Math.min(rootsWithKids.length, 3)},minmax(0,1fr))">${rootsWithKids.map(r => `<div class="stat"><div class="n">${penTotal(r.id)}</div><div class="l">${esc(r.name)}</div></div>`).join('')}</div>
        ${rootsWithKids.map(r => `<div style="margin-top:10px">${row('🏠 ' + esc(r.name), penTotal(r.id) + ' (إجمالي)')}${penDefsT.filter(c => c.parentId === r.id).sort((a, b) => a.name.localeCompare(b.name, 'ar')).map(c => row('↳ ' + esc(c.name), String(pensById[c.id] || 0))).join('')}</div>`).join('')}
      </div>` : '';
    const withBirth = presentT.filter(a => a.birth);
    const noBirth = presentT.length - withBirth.length;
    const young = withBirth.filter(a => ageMonths(a.birth) < 6).length;
    const sub = withBirth.filter(a => { const mo = ageMonths(a.birth); return mo >= 6 && mo < 12; }).length;
    const adult = withBirth.filter(a => ageMonths(a.birth) >= 12).length;
    const groups = {}; At.forEach(a => { const mom = motherAnimalOf(a); if (mom && a.birth) { const k = mom.id + '|' + a.birth; groups[k] = (groups[k] || 0) + 1; } });
    const gv = Object.values(groups); const multiG = gv.filter(n => n >= 2).length;
    const twinRate = gv.length ? Math.round((multiG / gv.length) * 100) : 0;
    const dams = {}; At.forEach(a => { const mom = motherAnimalOf(a); if (mom && mom.type === TK) dams[mom.id] = (dams[mom.id] || 0) + 1; });
    const damCount = Object.keys(dams).length;
    const avgOff = damCount ? (Object.values(dams).reduce((s, n) => s + n, 0) / damCount).toFixed(1) : '0';
    const underSet = new Set();
    [...C.treatments, ...C.vaccinations].forEach(r => { if (r.withdrawal_end && daysUntil(r.withdrawal_end) >= 0) underSet.add(r.animal_id); });
    const underNow = presentT.filter(a => underSet.has(a.id)).length;
    const statLists = {}; let sk = 0;
    const crow = (label, list, title) => { if (!list.length) return ''; const key = 's' + (sk++); statLists[key] = { list, title: title || label };
      return `<div class="row click" data-statlist="${key}"><span class="k">${label}</span><span class="v v-num">${list.length}</span></div>`; };
    const secT = speciesBreakdown(At).sections[0];
    body.innerHTML = typeChips
      + `<div class="muted" style="margin:4px 0 8px">إحصائيات <b>${esc(arOf(TYPES, TK))}</b> — كل نوع مستقلّ</div>
      <div class="stats">
        <div class="stat green"><div class="n">${presentT.length}</div><div class="l">موجود كله<br><span style="font-size:.72rem">بالحظيرة ${inHerdT} • تابع لأمه ${presentT.filter(isFollowingMother).length}${presentT.filter(a => !inHerdCount(a) && !isFollowingMother(a)).length ? ' • أخرى ' + presentT.filter(a => !inHerdCount(a) && !isFollowingMother(a)).length : ''}</span></div></div>
        <div class="stat blue"><div class="n">${f}</div><div class="l">إناث (من كل الموجود ${presentT.length})</div></div>
        <div class="stat amber"><div class="n">${m}</div><div class="l">ذكور (من كل الموجود ${presentT.length})</div></div>
      </div>
      ${(sire || forSale) ? `<div class="card"><h3>♂ الذكور حسب الغرض — ${esc(arOf(TYPES, TK))}</h3>${crow('🐏 فحول للقطيع', presentT.filter(a => a.sex === 'male' && MrahiLogic.canonicalPurpose(a) === 'sire'))}${crow('💰 معدّ للبيع', presentT.filter(a => MrahiLogic.isForSale(a, loadPens())))}</div>` : ''}
      ${bornAll.length ? `<div class="card"><h3>👶 الإنتاج عندي بدون المشترى — ${esc(arOf(TYPES, TK))} الموجودة</h3>${crow('ذكور', bornAll.filter(a => a.sex === 'male'))}${crow('إناث', bornAll.filter(a => a.sex === 'female'))}${crow('غير محدّد الجنس', bornAll.filter(a => a.sex !== 'male' && a.sex !== 'female'))}${crow('المجموع', bornAll)}</div>` : ''}
      ${boughtAll.length ? `<div class="card"><h3>🛒 المشترى — ${esc(arOf(TYPES, TK))} منفصلة عن الإنتاج</h3>${crow('ذكور', boughtAll.filter(a => a.sex === 'male'))}${crow('إناث', boughtAll.filter(a => a.sex === 'female'))}${crow('غير محدّد الجنس', boughtAll.filter(a => a.sex !== 'male' && a.sex !== 'female'))}${crow('المجموع', boughtAll)}</div>` : ''}${presentT.filter(a => a.source === 'gift').length ? `<div class="card"><h3>🎁 اهداء — ${esc(arOf(TYPES, TK))} الموجودة</h3>${crow('المجموع', presentT.filter(a => a.source === 'gift'))}</div>` : ''}${unknownAll.length ? `<div class="card"><h3>❓ مجهول المصدر — ${esc(arOf(TYPES, TK))} يحتاج تصنيفاً</h3>${crow('المجموع', unknownAll)}</div>` : ''}
      <div class="card"><h3>🎂 توزيع الأعمار — ${esc(arOf(TYPES, TK))} الموجودة</h3>${crow('صغار (أقل من ٦ أشهر)', withBirth.filter(a => ageMonths(a.birth) < 6))}${crow('من ٦ لـ ١٢ شهر', withBirth.filter(a => { const mo = ageMonths(a.birth); return mo >= 6 && mo < 12; }))}${crow('بالغة (سنة فأكثر)', withBirth.filter(a => ageMonths(a.birth) >= 12))}${crow('بلا تاريخ ميلاد', presentT.filter(a => !a.birth))}</div>
      <div class="card"><h3>📈 مؤشّرات الإنتاج — ${esc(arOf(TYPES, TK))}</h3>${row('معدّل التوائم', twinRate + '%')}${row('متوسط المواليد لكل أم', avgOff)}${row('عدد الأمهات المنتِجة', damCount)}</div>
      ${underNow ? `<div class="card"><h3>⛔ تحت التحريم الآن — ${esc(arOf(TYPES, TK))}</h3>${crow('عدد البهائم', presentT.filter(a => underSet.has(a.id)))}</div>` : ''}
      <div class="card"><h3>الحالة (${esc(arOf(TYPES, TK))})</h3>${crow('موجود حالياً', presentT)}${crow('بالحظيرة (محتسَب)', presentT.filter(inHerdCount))}${crow('تابع لأمه — لا يدخل عدد الحظيرة', presentT.filter(isFollowingMother))}${crow('غير محتسَب أخرى (يدوي/إعداد)', presentT.filter(a => !inHerdCount(a) && !isFollowingMother(a)))}${At.some(isExited) ? `<div class="row click" data-goarchive="1"><span class="k">🗄️ المباع/النافق وبقية الخارج — في الأرشيف من النقاط الثلاث ⋮</span><span class="v v-num">${At.filter(isExited).length}</span></div>` : ''}</div>
      ${secT && secT.pens.length ? `<div class="card"><h3>🏠 حظائر ${esc(arOf(TYPES, TK))} — موجود</h3>${secT.pens.map(pg => crow('🏠 ' + esc(pg.penName) + (pg.mismatch ? ' ⚠️ حظيرة نوع آخر' : ''), pg.items, arOf(TYPES, TK) + ' • ' + pg.penName)).join('')}</div>` : ''}`;
    body.querySelectorAll('[data-statlist]').forEach(el => el.addEventListener('click', () => { const d = statLists[el.dataset.statlist]; if (d) animalListModal(d.title, d.list); }));
    body.querySelectorAll('[data-goarchive]').forEach(el => el.addEventListener('click', () => { animalFilter = TK; archiveStatusFilter = ''; setHash('#/archive'); }));
    body.querySelectorAll('[data-itype]').forEach(c => c.addEventListener('click', () => { inspType = c.dataset.itype; renderInspect(); }));
    return;
  }
  if (inspectTab === 'index') {
    const arr = present.slice().sort((a, b) => { const x = codeNumOf(a), y = codeNumOf(b); if (x == null && y == null) return a.id - b.id; if (x == null) return 1; if (y == null) return -1; return x - y; });
    body.innerHTML = `<div class="muted" style="margin:4px 0 8px">فهرس مفصول حسب النوع والحظيرة — ${speciesCountText(arr) || arr.length + ' رأس موجود'}</div>`
      + (arr.length ? groupedAnimalsHtml(arr, a => animalCard(a)) : noItem());
    bindCards(body); return;
  }
  if (inspectTab === 'dups') {
    const dups = MrahiLogic.codeColorConflictGroups(C.animals);
    body.innerHTML = dups.length
      ? `<div class="muted" style="margin:4px 0 8px">تعارضات الرقم والشكل واللون في الحظيرة (${dups.length} مجموعة) — نفس الرقم بشكل أو لون مختلف مسموح.</div>` + dups.map(g => `<div class="card"><div class="li-title">⚠️ ${tagHtml({ code: g.code, tag_shape: g.shape, tag_color: g.color })}${g.shape ? ' • الشكل ' + esc(g.shape) : ' • بلا شكل'}${g.color ? ' • اللون ' + esc(g.color) + colorDot(g.color) : ' • بلا لون'} مكرّر (${g.items.length})</div>${g.items.map(conflictCard).join('')}</div>`).join('')
      : '<div class="center-empty">لا يوجد تعارض رقم وشكل ولون في الحظيرة ✅</div>';
    bindCards(body); return;
  }
  if (inspectTab === 'production') {
    const report = MrahiLogic.productionReport(A, inHerdCount);
    const prod = report[0], bought = report[1], gift = report[2], unknown = report[3];
    const card = (a) => {
      const father = fatherAnimalOf(a);
      const extra = father || a.father_name ? `<div class="li-sub animal-line">🐏 الأب: ${father ? animalLink(father, esc(a.father_name) || display(father)) : esc(a.father_name)}</div>` : '';
      return animalCard(a, extra);
    };
    const section = (g, icon) => `<div id="prod_${g.kind}"><div class="card"><h3>${icon} ${esc(g.label)} (${g.total})</h3>
      <div class="muted">${speciesCountText(g.items) ? speciesCountText(g.items) + ' • ' : ''}ذكور ${g.male} • إناث ${g.female}${g.total - g.male - g.female ? ' • غير محدّد الجنس ' + (g.total - g.male - g.female) : ''} • أعضاء حظيرة محتسبات ${g.counted} • تتبع أمها ${g.following}</div>
      ${filterPrintHtml(g.items)}</div>${g.items.length ? groupedAnimalsHtml(sortAnimals(g.items), card) : '<div class="muted" style="margin:6px 0">لا شيء في هذا التصنيف.</div>'}</div>`;
    body.innerHTML = `<div class="muted" style="margin:4px 0 8px">الإنتاج عندي بدون المشترى: <b>${prod.total}</b> (محتسبات أعضاء حظيرة ${prod.counted} + تتبع أمها ${prod.following}) • المشترى منفصلة: <b>${bought.total}</b> • إهداء: <b>${gift.total}</b> • مجهول المصدر يحتاج تصنيفاً: <b>${unknown.total}</b>. المجموع الموجود ${present.length} = ${prod.total} + ${bought.total} + ${gift.total} + ${unknown.total}.</div>`
      + section(prod, '👶') + section(bought, '🛒') + (gift.total ? section(gift, '🎁') : '') + (unknown.total ? section(unknown, '❓') : '');
    report.forEach(g => {
      const root = document.getElementById('prod_' + g.kind);
      if (root) bindFilterPrint('تقرير ' + g.label,
        'الإنتاج عندي بدون المشترى: ' + prod.total + ' • المشترى منفصلة: ' + bought.total + ' • إهداء: ' + gift.total + ' • مجهول المصدر: ' + unknown.total + ' • هذا القسم: ' + g.label + ' (' + g.total + ')',
        sortAnimals(g.items), false, root);
    });
    bindCards(body); return;
  }
  if (inspectTab === 'offspring') {
    const cnt = relIndex().counts;
    const moms = Object.entries(cnt).map(([id, n]) => ({ a: animalById(parseInt(id, 10)), n })).filter(x => x.a).sort((x, y) => y.n - x.n);
    body.innerHTML = `<div class="muted" style="margin:4px 0 8px">المنتِجون (أمهات وفحول) حسب عدد المواليد المسجّلة (${moms.length} منتِج)</div>`
      + (moms.length ? speciesBreakdown(moms.map(x => x.a)).sections.map(sec => `<div class="li-title" style="margin:14px 2px 6px;color:var(--green)">${esc(sec.label)} (${sec.total})</div>` +
          moms.filter(x => x.a.type === sec.type).map(({ a }) => animalCard(a)).join('')).join('') : noItem());
    bindCards(body); return;
  }
  if (inspectTab === 'agefilter') {
    const sexChips = `<div class="chips"><span class="chip ${afSex === 'all' ? 'active' : ''}" data-afs="all">الكل</span><span class="chip ${afSex === 'male' ? 'active' : ''}" data-afs="male">♂ ذكور</span><span class="chip ${afSex === 'female' ? 'active' : ''}" data-afs="female">♀ إناث</span></div>`;
    const srcChips = `<div class="chips"><span class="chip ${afSrc === 'all' ? 'active' : ''}" data-afsrc="all">كل المصادر</span><span class="chip ${afSrc === 'born' ? 'active' : ''}" data-afsrc="born">👶 مواليد</span><span class="chip ${afSrc === 'purchased' ? 'active' : ''}" data-afsrc="purchased">🛒 مشترى</span><span class="chip ${afSrc === 'unknown' ? 'active' : ''}" data-afsrc="unknown">❓ مجهول المصدر</span></div>`;
    const cmpChips = `<div class="chips" style="margin:0"><span class="chip ${afCmp === 'gt' ? 'active' : ''}" data-afc="gt">أكبر من</span><span class="chip ${afCmp === 'lt' ? 'active' : ''}" data-afc="lt">أصغر من</span></div>`;
    body.innerHTML = `<div class="card">
        <div class="muted" style="font-size:.82rem">الجنس:</div>${sexChips}
        <div class="muted" style="font-size:.82rem;margin-top:4px">المصدر:</div>${srcChips}
        <div class="muted" style="font-size:.82rem;margin-top:4px">العمر:</div>
        <div style="display:flex;gap:8px;align-items:center;margin-top:4px">${cmpChips}<input id="af_m" type="number" inputmode="numeric" min="0" value="${afMonths}" style="width:66px;padding:8px;border:1px solid #ddd;border-radius:8px;text-align:center"><span class="muted">شهر</span></div>
      </div><div id="af_result"></div>`;
    const compute = () => {
      afMonths = parseInt(asciiDigits(document.getElementById('af_m').value), 10) || 0;
      let arr = present.filter(a => a.birth);
      if (afSex !== 'all') arr = arr.filter(a => a.sex === afSex);
      if (afSrc !== 'all') arr = arr.filter(a => (afSrc === 'born' ? sourceKindOf(a) === 'production' : sourceKindOf(a) === afSrc));
      arr = arr.filter(a => { const mo = ageMonths(a.birth); return afCmp === 'gt' ? mo > afMonths : mo < afMonths; }).sort((a, b) => ageMonths(b.birth) - ageMonths(a.birth));
      const noB = present.filter(a => !a.birth && (afSex === 'all' || a.sex === afSex) && (afSrc === 'all' || (afSrc === 'born' ? sourceKindOf(a) === 'production' : sourceKindOf(a) === afSrc))).length;
      const res = document.getElementById('af_result');
      res.innerHTML = `<div class="card hl"><div class="li-title">النتيجة: ${arr.length} رأس</div><div class="li-sub">${afSex === 'male' ? 'ذكور' : afSex === 'female' ? 'إناث' : 'الكل'} • ${afSrc === 'born' ? 'إنتاج الحظيرة بدون المشترى' : afSrc === 'purchased' ? 'مشترى' : afSrc === 'unknown' ? 'مجهول المصدر' : 'كل المصادر'} • ${afCmp === 'gt' ? 'أكبر من' : 'أصغر من'} ${afMonths} شهر${noB ? ` • (${noB} بلا ميلاد غير محسوبة)` : ''}</div></div>`
        + (arr.length ? arr.map(a => animalCard(a)).join('') : noItem());
      bindCards(res);
    };
    body.querySelectorAll('[data-afs]').forEach(c => c.addEventListener('click', () => { afSex = c.dataset.afs; body.querySelectorAll('[data-afs]').forEach(x => x.classList.toggle('active', x.dataset.afs === afSex)); compute(); }));
    body.querySelectorAll('[data-afsrc]').forEach(c => c.addEventListener('click', () => { afSrc = c.dataset.afsrc; body.querySelectorAll('[data-afsrc]').forEach(x => x.classList.toggle('active', x.dataset.afsrc === afSrc)); compute(); }));
    body.querySelectorAll('[data-afc]').forEach(c => c.addEventListener('click', () => { afCmp = c.dataset.afc; body.querySelectorAll('[data-afc]').forEach(x => x.classList.toggle('active', x.dataset.afc === afCmp)); compute(); }));
    document.getElementById('af_m').addEventListener('input', compute);
    compute(); return;
  }
  if (inspectTab === 'lineage') {
    const cn = (a) => { const n = codeNumOf(a); return n == null ? 1e15 : n; };
    const offBy = {}; A.forEach(a => { const mom = motherAnimalOf(a); if (mom) (offBy[mom.id] = offBy[mom.id] || []).push(a); });
    const hasKids = (id) => offBy[id] && offBy[id].length;
    const label = (a) => esc(a.code || 'غير مرقّمة');
    const clsOf = (a) => a.sex === 'male' ? 'male' : (hasKids(a.id) ? 'mother' : 'female');
    const chip = (a, cls) => `<span class="lin-chip ${cls}" data-aid="${a.id}">${label(a)}</span>`;
    const toggle = `<div class="chips" style="margin-bottom:6px"><span class="chip ${lineageMode === 'flat' ? 'active' : ''}" data-lm="flat">📋 قائمة</span><span class="chip ${lineageMode === 'tree' ? 'active' : ''}" data-lm="tree">🌳 شجرة</span></div>`;
    const legend = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px;align-items:center"><span class="muted" style="font-size:.8rem">الألوان:</span><span class="lin-chip mother">أم</span><span class="lin-chip female">أنثى</span><span class="lin-chip male">ذكر</span></div>`;
    let inner;
    if (lineageMode === 'tree') {
      const sortKids = (arr) => arr.slice().sort((a, b) => cn(a) - cn(b) || a.id - b.id);
      const node = (a, depth, seen) => {
        if (seen.has(a.id)) return ''; seen.add(a.id);
        const kids = sortKids(offBy[a.id] || []);
        return `<div style="margin-inline-start:${depth * 18}px;padding:3px 0;display:flex;align-items:center;gap:6px">${depth ? '<span style="color:var(--muted)">↳</span>' : ''}${chip(a, clsOf(a))}${kids.length ? `<span class="muted" style="font-size:.72rem">(${kids.length})</span>` : ''}</div>`
          + kids.map(k => node(k, depth + 1, seen)).join('');
      };
      const roots = A.filter(a => hasKids(a.id) && !motherAnimalOf(a)).sort((a, b) => cn(a) - cn(b) || a.id - b.id);
      inner = roots.length ? roots.map(r => `<div class="card" style="padding:10px">${node(r, 0, new Set())}</div>`).join('') : '<div class="center-empty">لا توجد أنساب لعرضها بعد.</div>';
    } else {
      const mothers = Object.keys(offBy).map(id => animalById(parseInt(id, 10))).filter(Boolean).sort((a, b) => cn(a) - cn(b) || a.id - b.id);
      inner = mothers.length ? mothers.map(m => {
        const offs = offBy[m.id].slice().sort((a, b) => cn(a) - cn(b) || a.id - b.id);
        return `<div class="card" style="padding:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center">${chip(m, 'mother')}<span style="color:var(--muted);font-weight:700">←</span>${offs.map(o => chip(o, o.sex === 'male' ? 'male' : 'female')).join('')}<span class="muted" style="margin-inline-start:auto;font-size:.78rem">${offs.length} مولود</span></div>`;
      }).join('') : '<div class="center-empty">لا توجد أمهات مرتبطة بمواليد بعد.</div>';
    }
    body.innerHTML = toggle + legend + inner;
    body.querySelectorAll('[data-lm]').forEach(c => c.addEventListener('click', () => { lineageMode = c.dataset.lm; renderInspect(); }));
    bindCards(body); return;
  }
  if (inspectTab === 'twins') {
    const groups = {}; A.forEach(a => { const mom = motherAnimalOf(a); if (mom && a.birth) { const k = mom.id + '|' + a.birth; (groups[k] = groups[k] || []).push(a); } });
    const multi = Object.values(groups).filter(g => g.length >= 2).sort((x, y) => y.length - x.length || (y[0].birth || '').localeCompare(x[0].birth || ''));
    const label = (n) => n === 2 ? 'توأم' : n === 3 ? 'ثلاثة توائم' : n === 4 ? 'أربعة توائم' : `${n} توائم`;
    body.innerHTML = multi.length
      ? `<div class="muted" style="margin:4px 0 8px">مواليد مشتركة في الأم وتاريخ الميلاد (${multi.length} حالة)</div>` + multi.map(g => { const mom = motherAnimalOf(g[0]); return `<div class="card"><div class="li-title">👯 ${label(g.length)} — ${mom ? display(mom) : 'أم'}</div><div class="li-sub">ميلاد ${fmtDate(g[0].birth)}</div>${g.map(aMini).join('')}</div>`; }).join('')
      : '<div class="center-empty">لا توجد توائم مسجّلة (تحتاج تاريخ ميلاد وأمّاً للمواليد).</div>';
    bindCards(body); return;
  }
  if (inspectTab === 'gaps') {
    const noNum = present.filter(a => MrahiLogic.isUnnumbered(a));
    const noBirth = present.filter(a => !a.birth);
    const noMother = present.filter(a => a.source === 'born' && !motherAnimalOf(a));
    const sec = (title, arr) => `<div class="card"><h3>${title} (${arr.length})</h3>${arr.length ? arr.slice(0, 60).map(aMini).join('') + (arr.length > 60 ? '<div class="muted">…والمزيد</div>' : '') : '<div class="muted">لا شيء ✅</div>'}</div>`;
    body.innerHTML = sec('🐑 بلا رقم خارجي', noNum) + sec('📅 بلا تاريخ ميلاد', noBirth) + sec('👩 مواليد بلا أم', noMother);
    bindCards(body); return;
  }
}

/* ===== المصروفات والميزانية ===== */
const EXP_CATS = [
  { k: 'salary', ar: '👷 رواتب العمال' }, { k: 'hay', ar: '🌾 أعلاف حشائش' }, { k: 'grain', ar: '🌽 أعلاف حبوب' },
  { k: 'treatment', ar: '💊 علاجات' }, { k: 'prevention', ar: '🛡️ وقاية' }, { k: 'lump', ar: '🧾 مصروفات مقطوعة' }, { k: 'other', ar: '➕ أخرى' },
];
const INC_CATS = [
  { k: 'sale_big', ar: '🐑 بيع كبار' }, { k: 'sale_male', ar: '♂ بيع ذكور' }, { k: 'milk', ar: '🥛 حليب/ألبان' }, { k: 'wool', ar: '🧶 صوف/جزّ' }, { k: 'other_in', ar: '➕ إيراد آخر' },
];
// أنواع مخصّصة يضيفها المستخدم من الإعدادات (تُخزَّن محلياً)
function loadFinCats() { try { return JSON.parse(localStorage.getItem('mrahi_fin_cats') || '[]'); } catch (e) { return []; } }
function saveFinCats(a) { guardWrite('admin'); try { localStorage.setItem('mrahi_fin_cats', JSON.stringify(a)); } catch (e) {} }
function catsFor(kind) { const def = kind === 'income' ? INC_CATS : EXP_CATS; const cu = loadFinCats().filter(c => c.kind === kind).map(c => ({ k: 'c_' + c.name, ar: c.name })); return def.concat(cu); }
function finCatAr(k) { const f = EXP_CATS.concat(INC_CATS).find(c => c.k === k); if (f) return f.ar; if (String(k).indexOf('c_') === 0) return String(k).slice(2); return k; }
const money = (n) => (Math.round((+n || 0) * 100) / 100).toLocaleString('ar-EG');
let financePeriod = 'month';
// تفكيك تاريخ نصّي «YYYY-MM-DD» مباشرةً (دون كائن Date) — مناعة تامّة من فروق التوقيت
function ymd(date) { const m = /(\d{4})-(\d{2})-(\d{2})/.exec(asciiDigits(date)); return m ? { y: +m[1], mo: +m[2], d: +m[3] } : null; }
function curMonthIdx() { const p = ymd(todayStr()); return p ? p.y * 12 + (p.mo - 1) : 0; }
function monthIdxOf(d) { const p = ymd(d); return p ? p.y * 12 + (p.mo - 1) : null; }
function inPeriod(date, period) {
  const p = ymd(date);
  if (!p) return false;
  if (period === 'all') return true;
  const t = ymd(todayStr());
  if (period === 'year') return p.y === t.y;
  return p.y === t.y && p.mo === t.mo;   // month — مقارنة نصّية للسنة والشهر
}
// عدد الأشهر التي يُحتسب فيها مصروف شهري متكرّر بدأ من startDate ضمن الفترة
function recurMonths(startDate, period) {
  const s = monthIdxOf(startDate); if (s == null) return 0;
  const now = curMonthIdx();
  if (s > now) return 0;
  if (period === 'month') return 1;
  if (period === 'year') { const yStart = new Date(todayStr() + 'T00:00:00').getFullYear() * 12; return Math.max(0, now - Math.max(s, yStart) + 1); }
  return now - s + 1;   // all
}
function monthLabelShort(m) { const y = Math.floor(m / 12), mo = m % 12; return (mo + 1) + '/' + (y % 100); }
// إجماليات الإيراد/المصروف لكل شهر خلال آخر n أشهر
function monthlyTotals(n) {
  const now = curMonthIdx(); const arr = []; const idx = {};
  for (let i = n - 1; i >= 0; i--) { const m = now - i; idx[m] = arr.length; arr.push({ m, short: monthLabelShort(m), inc: 0, exp: 0 }); }
  C.animals.forEach(a => { if (a.status === 'sold' && a.sale_price != null && a.sale_date) { const mi = monthIdxOf(a.sale_date); if (idx[mi] != null) arr[idx[mi]].inc += +a.sale_price || 0; } });
  C.animals.forEach(a => { if (a.buy_price != null && a.buy_date) { const mi = monthIdxOf(a.buy_date); if (idx[mi] != null) arr[idx[mi]].exp += +a.buy_price || 0; } });
  (C.expenses || []).forEach(e => { const amt = +e.amount || 0; const s = monthIdxOf(e.date); if (s == null) return;
    if (e.recurring === 'monthly') { arr.forEach(o => { if (o.m >= s) { if (e.kind === 'income') o.inc += amt; else o.exp += amt; } }); }
    else if (idx[s] != null) { if (e.kind === 'income') arr[idx[s]].inc += amt; else arr[idx[s]].exp += amt; } });
  return arr;
}
async function financeExportCSV() {
  const P = financePeriod;
  const cell = (s) => { s = String(s == null ? '' : s); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [['النوع', 'البند', 'التاريخ', 'المبلغ', 'ملاحظة']];
  let rev = 0, exp = 0;
  C.animals.filter(a => a.status === 'sold' && a.sale_price != null && inPeriod(a.sale_date, P)).forEach(a => { rows.push(['إيراد', 'بيع حلال ' + displayText(a), a.sale_date, +a.sale_price || 0, '']); rev += +a.sale_price || 0; });
  (C.expenses || []).filter(e => e.kind === 'income').forEach(e => { const c = e.recurring === 'monthly' ? recurMonths(e.date, P) : (inPeriod(e.date, P) ? 1 : 0); if (!c) return; const t = (+e.amount || 0) * c; rows.push(['إيراد', finCatAr(e.category) + (c > 1 ? ` ×${c}` : ''), e.date, t, e.note || '']); rev += t; });
  (C.expenses || []).filter(e => e.kind !== 'income').forEach(e => { const c = e.recurring === 'monthly' ? recurMonths(e.date, P) : (inPeriod(e.date, P) ? 1 : 0); if (!c) return; const t = (+e.amount || 0) * c; rows.push(['مصروف', finCatAr(e.category) + (c > 1 ? ` ×${c}` : ''), e.date, t, e.note || '']); exp += t; });
  C.animals.filter(a => a.buy_price != null && inPeriod(a.buy_date, P)).forEach(a => { rows.push(['مصروف', 'مشتريات حلال ' + displayText(a), a.buy_date, +a.buy_price || 0, '']); exp += +a.buy_price || 0; });
  rows.push([]); rows.push(['—', 'إجمالي الإيرادات', '', rev, '']); rows.push(['—', 'إجمالي المصروفات', '', exp, '']); rows.push(['—', 'الصافي', '', rev - exp, '']);
  const csv = '﻿' + rows.map(r => r.map(cell).join(',')).join('\n');
  const filename = 'حلالي-مالية-' + stamp() + '.csv';
  const r = await saveBackupExternal(filename, csv, true);
  if (!r.ok) { toast('لم يُصدَّر: اختر مجلدًا خارج التطبيق أولًا'); return; }
  await shareOrDownload(filename, csv, 'text/csv');
}
function screenFinance() {
  if (!can('animals', 'admin')) { view().innerHTML = noPerm(); return; }
  const P = financePeriod;
  const periodAr = P === 'month' ? 'هذا الشهر' : P === 'year' ? 'هذه السنة' : 'الإجمالي';
  const entries = C.expenses || [];
  const counted = (e) => e.recurring === 'monthly' ? recurMonths(e.date, P) : (inPeriod(e.date, P) ? 1 : 0);
  // إيرادات تلقائية: بيع الحلال من السجل
  const sales = C.animals.filter(a => a.status === 'sold' && a.sale_price != null && inPeriod(a.sale_date, P));
  const revAuto = sales.reduce((s, a) => s + (+a.sale_price || 0), 0);
  // تكلفة تلقائية: شراء الحلال
  const buyCost = C.animals.filter(a => a.buy_price != null && inPeriod(a.buy_date, P)).reduce((s, a) => s + (+a.buy_price || 0), 0);
  // حركات مُدخلة (إيراد/مصروف)
  const incBy = {}, expBy = {};
  entries.forEach(e => { const c = counted(e); if (!c) return; const t = (+e.amount || 0) * c; if (e.kind === 'income') incBy[e.category] = (incBy[e.category] || 0) + t; else expBy[e.category] = (expBy[e.category] || 0) + t; });
  const revManual = Object.values(incBy).reduce((s, n) => s + n, 0);
  const expManual = Object.values(expBy).reduce((s, n) => s + n, 0);
  const revenue = revAuto + revManual, expTotal = expManual + buyCost, net = revenue - expTotal;
  const chips = `<div class="chips">${[['month', 'هذا الشهر'], ['year', 'هذه السنة'], ['all', 'الإجمالي']].map(([k, ar]) => `<span class="chip ${P === k ? 'active' : ''}" data-fp="${k}">${ar}</span>`).join('')}</div>`;
  const incRows = (revAuto > 0 ? row('🐑 بيع حلال (من السجل)', money(revAuto) + ' ريال') : '') + Object.keys(incBy).filter(k => incBy[k] > 0).map(k => row(finCatAr(k), money(incBy[k]) + ' ريال')).join('');
  const expRows = Object.keys(expBy).filter(k => expBy[k] > 0).map(k => row(finCatAr(k), money(expBy[k]) + ' ريال')).join('') + (buyCost > 0 ? row('🛒 مشتريات حلال (من السجل)', money(buyCost) + ' ريال') : '');
  const incomeEntries = entries.filter(e => e.kind === 'income' && counted(e));
  const expenseEntries = entries.filter(e => e.kind !== 'income' && counted(e));
  const entryCard = (title, arr, bg) => `<div class="card" style="background:${bg}"><h3>${title} (${arr.length})</h3>${arr.length ? arr.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(e => `<div class="card click" data-exp="${e.id}" style="margin:6px 0"><div class="li-title">${finCatAr(e.category)} — ${money(e.amount)} ريال${e.recurring === 'monthly' ? ' /شهرياً' : ''}</div><div class="li-sub">${fmtDate(e.date)}${e.note ? ' • ' + esc(e.note) : ''}</div></div>`).join('') : noItem()}</div>`;
  const mt = monthlyTotals(12); const cmax = Math.max(1, ...mt.map(d => Math.max(d.inc, d.exp)));
  const chartCard = `<div class="card"><h3>📈 الإيراد/المصروف الشهري</h3><div style="display:flex;gap:6px;overflow-x:auto;align-items:flex-end;padding-top:6px">${mt.map(d => `<div style="display:flex;flex-direction:column;align-items:center;min-width:40px"><div style="display:flex;gap:2px;align-items:flex-end;height:110px"><div style="width:11px;background:var(--green);height:${Math.round(d.inc / cmax * 110)}px;border-radius:3px 3px 0 0"></div><div style="width:11px;background:#e53935;height:${Math.round(d.exp / cmax * 110)}px;border-radius:3px 3px 0 0"></div></div><div class="muted" style="font-size:.64rem;margin-top:4px;white-space:nowrap">${d.short}</div></div>`).join('')}</div><div class="muted" style="font-size:.72rem;margin-top:6px"><span style="color:var(--green)">▮</span> إيراد &nbsp;&nbsp; <span style="color:#e53935">▮</span> مصروف</div></div>`;
  view().innerHTML = chips
    + `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin:2px 0 8px;flex-wrap:wrap"><span class="muted" style="font-size:.82rem">الفترة: ${periodAr} • بالريال</span><span style="display:flex;gap:6px"><button class="btn sm outline" id="fin_export">🖨️ تصدير</button>${can('animals', 'edit') ? '<button class="btn sm outline" id="fin_cats">⚙️ أنواع البنود</button>' : ''}</span></div>
      <div class="stats" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="stat green"><div class="n" style="font-size:1.15rem">${money(revenue)}</div><div class="l">💵 إيرادات</div></div>
        <div class="stat red"><div class="n" style="font-size:1.15rem">${money(expTotal)}</div><div class="l">💸 مصروفات</div></div>
        <div class="stat ${net >= 0 ? 'green' : 'red'}"><div class="n" style="font-size:1.15rem">${money(net)}</div><div class="l">${net >= 0 ? '📈 صافي ربح' : '📉 صافي خسارة'}</div></div>
      </div>
      ${can('animals', 'edit') ? `<div style="display:flex;gap:8px;margin:8px 0"><button class="btn" id="add_inc" style="flex:1;background:var(--green)">➕ إيراد</button><button class="btn" id="add_exp" style="flex:1;background:#c62828">➖ مصروف</button></div>` : ''}
      <div class="card" style="background:#fff8e1"><h3>📊 الموازنة (${periodAr})</h3>
        <div class="li-title" style="color:var(--green)">➕ الإيرادات</div>${incRows || noItem()}${row('إجمالي الإيرادات', money(revenue) + ' ريال')}
        <div class="li-title" style="color:#c62828;margin-top:8px">➖ المصروفات</div>${expRows || noItem()}${row('إجمالي المصروفات', money(expTotal) + ' ريال')}
        <div style="border-top:2px solid #e0d8b8;margin-top:8px;padding-top:6px">${row(net >= 0 ? '✅ صافي الربح' : '⚠️ صافي الخسارة', money(net) + ' ريال')}</div></div>
      ${entryCard('💵 كشف الإيرادات المُدخلة', incomeEntries, '#e8f5e9')}
      <div class="card" style="background:#e3f2fd"><h3>🐑 كشف مبيعات الحلال (${sales.length})</h3>${sales.length ? sales.slice().sort((a, b) => (b.sale_date || '').localeCompare(a.sale_date || '')).map(a => `<div class="card click" data-aid="${a.id}" style="margin:6px 0"><div class="li-title">${display(a)} — ${money(a.sale_price)} ريال</div><div class="li-sub">${fmtDate(a.sale_date)} • ${esc(sexTerm(a))}</div></div>`).join('') : noItem()}</div>
      ${entryCard('💸 كشف المصروفات', expenseEntries, '#ffebee')}
      <div class="card" style="background:#f5f5f5"><h3>📈 الإيراد/المصروف الشهري</h3><div style="display:flex;gap:6px;overflow-x:auto;align-items:flex-end;padding-top:6px">${mt.map(d => `<div style="display:flex;flex-direction:column;align-items:center;min-width:40px"><div style="display:flex;gap:2px;align-items:flex-end;height:110px"><div style="width:11px;background:var(--green);height:${Math.round(d.inc / cmax * 110)}px;border-radius:3px 3px 0 0"></div><div style="width:11px;background:#e53935;height:${Math.round(d.exp / cmax * 110)}px;border-radius:3px 3px 0 0"></div></div><div class="muted" style="font-size:.64rem;margin-top:4px;white-space:nowrap">${d.short}</div></div>`).join('')}</div><div class="muted" style="font-size:.72rem;margin-top:6px"><span style="color:var(--green)">▮</span> إيراد &nbsp;&nbsp; <span style="color:#e53935">▮</span> مصروف</div></div>`;
  view().querySelectorAll('[data-fp]').forEach(c => c.addEventListener('click', () => { financePeriod = c.dataset.fp; screenFinance(); }));
  view().querySelectorAll('[data-exp]').forEach(c => c.addEventListener('click', () => financeEntryModal(entries.find(x => String(x.id) === c.dataset.exp))));
  bindCards(view());
  { const fc = document.getElementById('fin_cats'); if (fc) fc.addEventListener('click', () => setHash('#/fincats')); }
  { const fx = document.getElementById('fin_export'); if (fx) fx.addEventListener('click', financeExportCSV); }
  { const ai = document.getElementById('add_inc'); if (ai) ai.addEventListener('click', () => financeEntryModal(null, 'income')); }
  { const ae = document.getElementById('add_exp'); if (ae) ae.addEventListener('click', () => financeEntryModal(null, 'expense')); }
}
function financeEntryModal(e, preset) {
  let kind = e ? (e.kind === 'income' ? 'income' : 'expense') : (preset === 'income' ? 'income' : 'expense');
  openModal(e ? 'تعديل حركة' : 'إضافة حركة مالية', `
    <div class="chips"><span class="chip ${kind === 'expense' ? 'active' : ''}" data-kind="expense">💸 مصروف</span><span class="chip ${kind === 'income' ? 'active' : ''}" data-kind="income">💵 إيراد</span></div>
    <div id="ex_catwrap">${fSelect('البند', 'ex_cat', catsFor(kind), e ? e.category : catsFor(kind)[0].k)}</div>
    ${fInput('المبلغ (ريال)', 'ex_amt', e ? e.amount : '', 'number', 'min="0" step="any" inputmode="decimal"')}
    ${fInput('التاريخ', 'ex_date', e ? e.date : todayStr(), 'date')}
    ${fInput('ملاحظة (اختياري)', 'ex_note', e && e.note)}
    <div class="check"><input type="checkbox" id="ex_rec" ${e && e.recurring === 'monthly' ? 'checked' : ''}><label for="ex_rec" style="margin:0">متكرّر شهرياً (يُحتسب كل شهر من تاريخه)</label></div>
    <button class="btn" id="ex_save" style="margin-top:6px">حفظ</button>
    ${e ? '<button class="btn danger" id="ex_del" style="margin-top:6px">حذف</button>' : ''}`, () => {
    document.querySelectorAll('[data-kind]').forEach(c => c.addEventListener('click', () => { kind = c.dataset.kind; document.querySelectorAll('[data-kind]').forEach(x => x.classList.toggle('active', x.dataset.kind === kind)); document.getElementById('ex_catwrap').innerHTML = fSelect('البند', 'ex_cat', catsFor(kind), catsFor(kind)[0].k); }));
    document.getElementById('ex_save').addEventListener('click', saveHandler(async () => {
      const amt = val('ex_amt') !== '' ? parseFloat(asciiDigits(val('ex_amt'))) : 0;
      if (!(amt > 0)) { toast('أدخل مبلغاً صحيحاً'); return; }
      const obj = { kind: kind === 'income' ? 'income' : 'expense', category: val('ex_cat'), amount: amt, date: asciiDigits(val('ex_date')).slice(0, 10) || todayStr(), note: val('ex_note').trim(), recurring: document.getElementById('ex_rec').checked ? 'monthly' : '' };
      const ok = await guard(async () => { if (e) await dbUpdate('expenses', e.id, obj); else await dbInsert('expenses', obj); });
      if (ok) { closeModal(); toast('تم الحفظ'); await loadAll(); screenFinance(); }
    }));
    const del = document.getElementById('ex_del');
    if (del) del.addEventListener('click', async () => { if (!await confirm2('حذف هذه الحركة؟')) return; const ok = await guard(async () => { await dbDelete('expenses', e.id); }); if (ok) { closeModal(); toast('حُذف'); await loadAll(); screenFinance(); } });
  });
}
// إعدادات أنواع المبيعات والمصروفات (مخصّصة)
function screenFinCats() {
  if (!can('animals', 'view')) { view().innerHTML = noPerm(); return; }
  const custom = loadFinCats();
  const section = (kind, title, def) => `<div class="card"><h3>${title}</h3>
      ${def.map(c => `<div class="li-sub">• ${c.ar} <span class="muted">(افتراضي)</span></div>`).join('')}
      ${custom.filter(c => c.kind === kind).map(c => `<div class="li-sub" style="display:flex;justify-content:space-between;align-items:center;gap:8px">• ${esc(c.name)} <button class="btn sm danger" data-delcat="${kind}|${esc(c.name)}">حذف</button></div>`).join('')}
      <div style="display:flex;gap:6px;margin-top:8px"><input id="nc_${kind}" placeholder="نوع جديد (مثل: بيع كبار)" style="flex:1"><button class="btn sm" data-addcat="${kind}">➕ إضافة</button></div></div>`;
  view().innerHTML = `<div class="muted" style="margin-bottom:6px">أضِف أنواعاً مخصّصة للمبيعات والمصروفات. الأنواع الافتراضية ثابتة.</div>`
    + section('income', '💵 أنواع المبيعات/الإيرادات', INC_CATS)
    + section('expense', '💸 أنواع المصروفات', EXP_CATS);
  view().querySelectorAll('[data-addcat]').forEach(b => b.addEventListener('click', () => { const kind = b.dataset.addcat; const name = val('nc_' + kind).trim(); if (!name) { toast('اكتب الاسم'); return; } const arr = loadFinCats(); if (arr.some(c => c.kind === kind && c.name === name)) { toast('موجود مسبقاً'); return; } arr.push({ kind, name }); saveFinCats(arr); toast('أُضيف'); screenFinCats(); }));
  view().querySelectorAll('[data-delcat]').forEach(b => b.addEventListener('click', async () => { const i = b.dataset.delcat.indexOf('|'); const kind = b.dataset.delcat.slice(0, i), name = b.dataset.delcat.slice(i + 1); if (!await confirm2('حذف هذا النوع؟ (الحركات المسجّلة به لا تتأثّر)')) return; saveFinCats(loadFinCats().filter(c => !(c.kind === kind && c.name === name))); screenFinCats(); }));
}

// إعدادات قوائم شكل ولون الوسم (إضافة/حذف مخصّصة)
function screenTagLists() {
  if (!can('animals', 'admin')) { view().innerHTML = noPerm(); return; }
  const section = (key, title, def) => {
    const custom = loadList(key);
    return `<div class="card"><h3>${title}</h3>
      ${def.map(s => `<div class="li-sub">• ${esc(s)}${colorDot(s)} <span class="muted">(افتراضي)</span></div>`).join('')}
      ${custom.map(s => `<div class="li-sub" style="display:flex;justify-content:space-between;align-items:center;gap:8px">• ${esc(s)}${colorDot(s)} <button class="btn sm danger" data-dell="${key}|${esc(s)}">حذف</button></div>`).join('')}
      <div style="display:flex;gap:6px;margin-top:8px"><input id="nl_${key}" placeholder="إضافة جديد" style="flex:1"><button class="btn sm" data-addl="${key}">➕ إضافة</button></div></div>`;
  };
  view().innerHTML = `<div class="muted" style="margin-bottom:6px">أضِف ألواناً وأشكالاً جديدة للترقيم تظهر كقائمة عند إضافة البهيمة أو تعديلها. الافتراضية ثابتة، والمخصّصة تُحذف من هنا دون أن تتأثر البهائم المسجّلة بها.</div>`
    + section('mrahi_tag_colors', '🎨 ألوان الترقيم', TAG_COLORS_DEF)
    + section('mrahi_tag_shapes', '🔷 أشكال الرقم والوسم (صورة)', TAG_SHAPES_DEF.concat(WASM_SHAPES_DEF));
  view().querySelectorAll('[data-addl]').forEach(b => b.addEventListener('click', () => { const key = b.dataset.addl; const name = val('nl_' + key).trim(); if (!name) { toast('اكتب الاسم'); return; } const arr = loadList(key); const def = key === 'mrahi_tag_colors' ? TAG_COLORS_DEF : TAG_SHAPES_DEF; if (def.includes(name) || arr.includes(name)) { toast('موجود مسبقاً'); return; } arr.push(name); saveList(key, arr); toast('أُضيف'); screenTagLists(); }));
  view().querySelectorAll('[data-dell]').forEach(b => b.addEventListener('click', async () => { const i = b.dataset.dell.indexOf('|'); const key = b.dataset.dell.slice(0, i), name = b.dataset.dell.slice(i + 1); if (!await confirm2('حذف هذا الخيار؟ (البهائم المسجّلة به لا تتأثّر)')) return; saveList(key, loadList(key).filter(s => s !== name)); screenTagLists(); }));
}

/* ===== اختبار وفحص التعارضات (الإدارة): الرقم + الشكل + اللون ===== */
function screenConflicts() {
  if (!can('animals', 'view')) { view().innerHTML = noPerm(); return; }
  const present = C.animals.filter(a => a.status === 'present');
  const numbered = present.filter(a => MrahiLogic.codeColorKey(a));
  const groups = MrahiLogic.codeColorConflictGroups(C.animals);
  const conflictAnimals = groups.reduce((n, g) => n + g.items.length, 0);
  // توحيد جماعي لوسم المالك الأصفر العريض على الأذن — معاينة قبل أي تنفيذ
  const bulk = MrahiLogic.bulkTagPreview(C.animals, OWNER_TAG);
  view().innerHTML = `
    <div class="card"><h3>🏷️ توحيد الترقيم: وسم أذن عريض أصفر</h3>
      <div style="display:flex;align-items:center;gap:10px;margin:6px 0">${tagHtml({ code: '012', tag_color: OWNER_TAG.tag_color, tag_shape: OWNER_TAG.tag_shape, tag_place: OWNER_TAG.tag_place })}<span class="muted">أي بهيمة عليها رقم في كل السجلات تُجعَل نفس شكل ولون وسمك في الصورة، على الأذن (${bulk.numberedPresent} حاضرة${bulk.numberedOther ? ' و' + bulk.numberedOther + ' في الأرشيف' : ''}). الوسم الصورة والشريحة والاسم لا تُمسّ.</span></div>
      <div class="stats" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="stat"><div class="n">${bulk.numbered}</div><div class="l">مرقّمة في كل السجلات</div></div>
        <div class="stat ${bulk.toChange.length ? 'amber' : 'green'}"><div class="n">${bulk.toChange.length}</div><div class="l">ستتغيّر</div></div>
        <div class="stat green"><div class="n">${bulk.already}</div><div class="l">أصفر عريض أصلاً</div></div>
      </div>
      ${bulk.conflictGroups.length ? `<div class="card" style="margin:8px 0;background:#fff8e1"><div class="li-title">⚠️ بعد التوحيد: ${bulk.conflictGroups.length} مجموعة تعارض (${bulk.conflictAnimals} بهيمة) بنفس الرقم والشكل واللون</div><div class="li-sub">${bulk.conflictGroups.map(g => 'الرقم «' + esc(g.code) + '» (' + g.items.length + ')').join(' • ')}</div></div>` : '<div class="muted" style="margin:6px 0">بعد التوحيد لا تعارض رقم وشكل ولون ✅</div>'}
      ${bulk.toChange.length
        ? '<button class="btn" id="cf_bulk">🏷️ وحّد كل مرقّمة أصفر عريضاً (نسخة خارجية أولاً)</button><div class="muted" style="font-size:.82rem;margin-top:6px">لا يُنفَّذ إلا بعد نسخة احتياطية خارجية متحققة وتأكيدك، ولا يتغيّر تاريخ الترقيم المسجل.</div>'
        : '<div class="center-empty">كل الترقيم أصفر عريض على الأذن ✅</div>'}
      <div id="cf_bulk_result" style="margin-top:8px"></div>
    </div>
    ${(() => { const an = countedAnomalies(); return an.length ? `<h3>⚠️ تنبيهات تطابق البيانات واختلاف الاحتساب (${an.length} مجموعة)</h3>` + an.map(countedAlertHtml).join('') : '<div class="card"><h3>✅ احتساب الشقيقات</h3><div class="muted">لا بيانات متطابقة تختلف في الاحتساب.</div></div>'; })()}
    ${(() => { const dq = dataQuality(); const total = dq.reduce((n, g) => n + g.items.length, 0);
      return `<div class="card"><h3>🔎 تدقيق علاقات وحقول متناقضة (${total})</h3>
      <div class="muted" style="margin-bottom:6px">كشف للمراجعة فقط في كل الأنواع والحالات — لا تعديل صامتاً لبياناتك. اضغط أي بهيمة لفتح بطاقتها وسببها.</div>
      ${dq.length ? dq.map(g => `<div class="li-title" style="margin-top:10px">⚠️ ${g.label} (${g.items.length})</div>` +
        g.items.map(a => a && a._pregnancy ? `<div class="li-sub">حمل #${a._pregnancy} لبهيمة مفقودة #${a.id}</div>`
          : `<div class="row click" data-aid="${a.id}"><span class="k">${display(a)} • ${arOf(TYPES, a.type)} • ${esc(sexTerm(a))}</span><span class="v">${esc(placeLabel(a) || arOf(STATUS, a.status))}</span></div>`).join('')).join('')
        : '<div class="center-empty">لا تناقضات مكتشفة في الفئات المفحوصة ✅</div>'}</div>`; })()}
    <div class="card"><h3>🧪 اختبار رقم وشكل ولون قبل الإضافة</h3>
      <div class="muted" style="margin-bottom:8px">اكتب الرقم واختر الشكل واللون والمكان، واختبر هل هو موجود في الحظيرة بنفس الرقم والشكل واللون. نفس الرقم بشكل أو لون مختلف مسموح.</div>
      ${fInput('الرقم', 'cf_code', '')}
      ${tagShapeField('شكل الرقم/الوسم (صورة)', 'cf_shape', lastTagDefaults().tag_shape, lastTagDefaults().tag_color)}
      ${tagColorField('لون الرقم', 'cf_color', lastTagDefaults().tag_color)}
      ${fSelect('مكان الرقم', 'cf_place', TAG_PLACES, lastTagDefaults().tag_place, '— غير محدّد —')}
      <button class="btn" id="cf_test">🧪 اختبار</button>
      <div id="cf_result" style="margin-top:8px"></div>
    </div>
    <div class="card"><h3>🔍 فحص تعارضات الحظيرة الحالية</h3>
      <div class="stats" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="stat"><div class="n">${numbered.length}</div><div class="l">مرقّمة في الحظيرة</div></div>
        <div class="stat ${groups.length ? 'amber' : 'green'}"><div class="n">${groups.length}</div><div class="l">مجموعات تعارض</div></div>
        <div class="stat ${conflictAnimals ? 'amber' : 'green'}"><div class="n">${conflictAnimals}</div><div class="l">بهائم متعارضة</div></div>
      </div>
      <button class="btn outline" id="cf_run" style="margin-top:8px">🔍 إعادة الفحص</button>
      ${groups.length
        ? groups.map(g => `<div class="card" style="margin:8px 0"><div class="li-title">⚠️ ${tagHtml({ code: g.code, tag_shape: g.shape, tag_color: g.color })}${g.shape ? ' • الشكل ' + esc(g.shape) : ' • بلا شكل'}${g.color ? ' • اللون ' + esc(g.color) + colorDot(g.color) : ' • بلا لون'} (${g.items.length})</div>${g.items.map(conflictCard).join('')}</div>`).join('')
        : '<div class="center-empty">لا يوجد تعارض رقم وشكل ولون في الحظيرة ✅</div>'}
    </div>`;
  bindCards(view());
  document.getElementById('cf_run').addEventListener('click', screenConflicts);
  { const bb = document.getElementById('cf_bulk'); if (bb) bb.addEventListener('click', async () => {
    const box = document.getElementById('cf_bulk_result');
    if (!can('animals', 'edit')) { toast('ليست لديك صلاحية التعديل'); return; }
    if (isEditLocked()) { toast('🔒 التعديل مقفول — افتحه من أيقونة ⋮ أعلى الشاشة ثم أعد المحاولة'); return; }
    const prev = MrahiLogic.bulkTagPreview(C.animals, OWNER_TAG);
    if (!prev.toChange.length) { toast('كل الترقيم أصفر عريض أصلاً'); screenConflicts(); return; }
    const warn = prev.conflictGroups.length ? `\nبعد التوحيد ${prev.conflictGroups.length} مجموعة تعارض (${prev.conflictAnimals} بهيمة) بنفس الرقم والشكل واللون — راجعها بعد التنفيذ في فحص التعارضات.` : '';
    if (!await confirm2(`توحيد ${prev.toChange.length} من ${prev.numbered} مرقّمة في كل السجلات إلى وسم أذن عريض أصفر على الأذن؟\nتُؤخذ نسخة احتياطية خارجية أولاً، ولا يتغيّر تاريخ الترقيم المسجل.${warn}`)) return;
    bb.disabled = true; bb.textContent = '⏳ انتظر لحظات — نسخة احتياطية خارجية أولاً…';
    const bk = await saveManualBackupExternal('قبل توحيد الوسم الأصفر العريض', true);
    if (!bk.ok) {
      bb.disabled = false; bb.textContent = '🏷️ وحّد كل مرقّمة أصفر عريضاً (نسخة خارجية أولاً)';
      box.innerHTML = `<div class="card" style="margin:0;background:#ffebee"><div class="li-title">⛔ لم يُنفَّذ التوحيد</div><div class="li-sub">تعذّرت النسخة الاحتياطية الخارجية (${esc(bk.reason || 'غير متاحة')}) — اختر مجلد النسخ الخارجي من شاشة النسخ الاحتياطي ثم أعد المحاولة. بياناتك كما هي.</div></div>`;
      return;
    }
    let done = 0;
    const ok = await guard(async () => {
      for (const a of prev.toChange) {
        await dbUpdate('animals', a.id, { tag_color: OWNER_TAG.tag_color, tag_shape: OWNER_TAG.tag_shape, tag_place: OWNER_TAG.tag_place, _keepCodeDate: true });
        done++; bb.textContent = `⏳ التوحيد ${done} من ${prev.toChange.length}…`;
      }
    });
    try { localStorage.setItem('mrahi_last_tag', JSON.stringify(OWNER_TAG)); } catch (e) {}
    await loadAll();
    if (ok) toast(`✅ وُحّد ${done} ترقيماً أصفر عريضاً — النسخة قبلها: ${bk.filename} في ${bk.folderName || 'المجلد الخارجي'}`);
    screenConflicts();
  }); }
  document.getElementById('cf_test').addEventListener('click', () => {
    const code = val('cf_code').trim(), color = val('cf_color'), shape = val('cf_shape'), place = val('cf_place');
    const box = document.getElementById('cf_result');
    if (!code) { box.innerHTML = '<div class="muted">اكتب الرقم أولاً.</div>'; return; }
    const hits = MrahiLogic.findCodeColorConflicts(C.animals, { code, tag_color: color, tag_shape: shape, tag_place: place }, null);
    box.innerHTML = hits.length
      ? `<div class="card" style="margin:0;background:#fff8e1"><div class="li-title">⛔ موجود — الرقم «${esc(code)}»${shape ? ' بالشكل ' + esc(shape) : ' بلا شكل'}${color ? ' واللون ' + esc(color) : ' وبلا لون'}${place ? ' • ' + esc(tagPlaceLabel(place)) : ''} (${hits.length})</div><div class="li-sub">في الحظيرة:</div>${hits.map(conflictCard).join('')}</div>`
      : `<div class="card" style="margin:0;background:#e8f5e9"><div class="li-title">✅ متاح — الرقم «${esc(code)}»${shape ? ' بالشكل ' + esc(shape) : ' بلا شكل'}${color ? ' واللون ' + esc(color) : ' وبلا لون'}${place ? ' • ' + esc(tagPlaceLabel(place)) : ''} غير موجود في الحظيرة</div></div>`;
    bindCards(box);
  });
}

/* ===== التحكّم والإدارة — قفل التعديل/الحذف للأمان ===== */
function screenControl() {
  if (!can('animals', 'admin')) { view().innerHTML = noPerm(); return; }
  const locked = isEditLocked();
  view().innerHTML = `
    <div class="card" style="text-align:center">
      <div style="font-size:2.6rem">${locked ? '🔒' : '🔓'}</div>
      <h3 style="margin:4px 0">${locked ? 'التعديل والحذف مقفولان الآن' : 'التعديل والحذف مفتوحان دائماً'}</h3>
      <div class="muted">${locked
        ? 'الإضافة (بهيمة/تطعيم/علاج/تلقيح جديد…) تبقى مسموحة دائماً — القفل يشمل التعديل والحذف فقط.'
        : 'يبقى مفتوحاً بعد إغلاق التطبيق وفتحه، ولا يُقفل إلا إذا أوقفته بنفسك بالزر أدناه.'}</div>
    </div>
    ${locked ? `
    <div class="card"><h3>🔓 فتح التعديل دائماً</h3>
      <div class="muted" style="font-size:.85rem;margin-bottom:8px">يبقى التعديل والحذف مفتوحين دائماً حتى توقفه يدوياً، بلا مؤقت.</div>
      <button class="btn" id="unlockPermanentBtn" style="width:100%">🔓 فتح دائم</button></div>`
      : `<button class="btn danger" id="lockNowBtn" style="margin-top:4px;width:100%">🔒 إيقاف الفتح الدائم وقفل الآن</button>`}
    <div class="muted" style="font-size:.8rem;margin-top:14px;text-align:center">🔐 حماية إضافية على جهازك — لا علاقة لها بحسابات أو إنترنت.</div>`;
  const ub = document.getElementById('unlockPermanentBtn');
  if (ub) ub.addEventListener('click', () => { unlockEditPermanently(); toast('🔓 فُتح التعديل دائماً حتى توقفه'); screenControl(); scheduleMirrorBackup(); });
  const lb = document.getElementById('lockNowBtn');
  if (lb) lb.addEventListener('click', () => { lockEditNow(); toast('🔒 أُوقف الفتح الدائم وقُفل التعديل'); screenControl(); scheduleMirrorBackup(); });
}

/* ===== إعدادات الحظيرة — نقطة دخول واحدة موحّدة، مبوّبة حسب الموضوع ===== */
function screenHerdSettings() {
  if (!can('animals', 'admin')) { view().innerHTML = noPerm(); return; }
  // نفس تعريف بنود البحث/الخريطة (herdSettingsCats) — فلا تنحرف الشاشة عن القوائم
  const cats = herdSettingsCats();
  const sec = (title, bodyHtml) => `<div class="muted" style="font-weight:700;margin:14px 2px 6px;font-size:.9rem">${title}</div>${bodyHtml}`;
  view().innerHTML = `<div class="muted" style="margin-bottom:8px">كل إعدادات الحظيرة في مكان واحد، مرتّبة حسب الموضوع. وتجد أي بند منها أيضاً ببحث القوائم ☰/⋮.</div>`
    + sec(cats[0].title, `<div class="card"><h3>🔃 ترتيب عرض القوائم</h3>
      ${fSelect('الترتيب حسب', 'hs_sort', SORT_MODES, animalSortMode())}
      ${fSelect('الاتجاه', 'hs_sortdir', SORT_DIRS, animalSortDir())}
      <div class="muted" style="font-size:.8rem">الاتجاه مستقل ويُطبَّق مع أي أساس (الرقم/العمر/تاريخ الترقيم/تاريخ الانضمام/عدد الإنجاب/تاريخ الإدخال) — ويظهر شريط الترتيب نفسه فوق قوائم الحلال والأرشيف والفحول والإناث والمواليد.</div></div>`)
    + cats.slice(1).map(c => sec(c.title, c.items.map(([label, hash]) => `<div class="card click" data-h="${hash}"><div class="li-title">${label}</div></div>`).join(''))).join('');
  { const ss = document.getElementById('hs_sort'); if (ss) ss.addEventListener('change', () => { try { localStorage.setItem('mrahi_sort', ss.value); } catch (e) {} toast('تم تغيير الترتيب'); }); }
  { const sd = document.getElementById('hs_sortdir'); if (sd) sd.addEventListener('change', () => { try { localStorage.setItem('mrahi_sort_dir', sd.value); } catch (e) {} toast('تم تغيير الاتجاه'); }); }
  view().querySelectorAll('[data-h]').forEach(c => c.addEventListener('click', () => setHash(c.dataset.h)));
}
// عمر حدّ البلوغ (احتساب المولود) في الحظيرة (لكل نوع + لأي جنس تنطبق القاعدة) + حظيرة الوجهة عند بلوغه
function screenCountAge() {
  if (!can('animals', 'admin')) { view().innerHTML = noPerm(); return; }
  const SEXSCOPE = [{ k: 'both', ar: 'كلاهما' }, { k: 'female', ar: 'الإناث' }, { k: 'male', ar: 'الذكور' }];
  const MODES = [{ k: 'age', ar: 'يظهر مع المجموع عند عمر معيّن' }, { k: 'manual', ar: 'لا يظهر — يُضاف يدوياً' }];
  const chk = (v) => v ? 'checked' : '';
  view().innerHTML = `
    <div class="card"><h3>احتساب الذكور والفحول في الحظيرة</h3>
      <div class="muted" style="font-size:.82rem;margin-bottom:8px">اختر إن كانت الذكور والفحول تُحتسب ضمن عدد «في الحظيرة» مع بقية حلالك.</div>
      <label class="check"><input type="checkbox" id="cnt_males" ${chk(countIncludeMales())}> احتساب الذكور مع حلالي في الحظيرة</label>
      <label class="check"><input type="checkbox" id="cnt_sires" ${chk(countIncludeSires())}> احتساب الفحول مع حلالي في الحظيرة</label></div>
    <div class="card"><h3>ظهور المواليد غير المحتسَبة</h3>
      <div class="muted" style="font-size:.82rem;margin-bottom:8px">المولود الأصغر من عمر حدّ البلوغ أدناه «يتبع أمّه» ولا يُحتسب في «في الحظيرة». هذا الخيار يتحكّم هل يظهر في قائمة «الحلال» أيضاً أثناء ذلك.</div>
      <label class="check"><input type="checkbox" id="cnt_showunc" ${chk(showUncountedInList())}> إظهاره في قائمة الحلال (بشارة «تتبع أمّها»)</label></div>
    <div class="muted" style="margin-bottom:8px">لكل نوع: <b>عمر حدّ البلوغ</b> — متى يُحتسب المولود ضمن «في الحظيرة» (<b>عند عمر</b>: تلقائياً عند بلوغه، <b>يدوي</b>: لا يُحتسب حتى تضيفه بنفسك). أصغر من ذلك «يتبع أمّه». المشترى/الاهداء يُحتسب دائماً. <b>حظيرة الوجهة</b> (اختياري) — إن حُدّدت، ستظهر لك البهيمة في 🔔 التنبيهات مقترَحاً نقلها إليها فور بلوغها هذا العمر (أو فور ضبط الغرض «معدّ للبيع»)، وتنقلها بنفسك بضغطة تأكيد — لا نقل صامت.</div>
    ${TYPES.map(t => {
      const r = countRuleFor(t.k);
      return `<div class="card"><h3>${esc(t.ar)}</h3>${fSelect('طريقة الاحتساب', 'cm_' + t.k, MODES, r.mode)}<div id="cab_${t.k}">${fInput('العمر (أشهر) — صفر = يُحتسب الجميع', 'ca_' + t.k, r.age || '', 'number', 'min="0" inputmode="numeric"')}</div>${fSelect('تنطبق على', 'cas_' + t.k, SEXSCOPE, r.sex)}
        <div class="field"><label>🐏 حظيرة وجهة الذكور (عند بلوغ العمر، أو عند ضبط غرضهم «معدّ للبيع»)</label>${penField('pm_' + t.k, r.malePenId, t.k)}</div>
        <div id="pf_box_${t.k}"><div class="field"><label>♀️ حظيرة وجهة الإناث (عند بلوغ العمر)</label>${penField('pf_' + t.k, r.femalePenId, t.k)}</div></div>
      </div>`;
    }).join('')}
    <button class="btn" id="ca_save">حفظ</button>`;
  // حقل العمر (وحظيرة وجهة الإناث المرتبطة به) يظهران فقط في وضع «عند عمر» — وجهة الذكور تبقى متاحة دائماً (تنطبق أيضاً عبر غرض «معدّ للبيع» بصرف النظر عن وضع الاحتساب)
  TYPES.forEach(t => {
    const sel = document.getElementById('cm_' + t.k); const box = document.getElementById('cab_' + t.k); const pfBox = document.getElementById('pf_box_' + t.k);
    if (!sel) return;
    const sync = () => { const isAge = sel.value === 'age'; if (box) box.style.display = isAge ? '' : 'none'; if (pfBox) pfBox.style.display = isAge ? '' : 'none'; };
    sel.addEventListener('change', sync); sync();
    bindPenField('pm_' + t.k); bindPenField('pf_' + t.k);
  });
  document.getElementById('ca_save').addEventListener('click', saveHandler(() => {
    const o = {};
    TYPES.forEach(t => {
      const mode = val('cm_' + t.k) === 'manual' ? 'manual' : 'age';
      const n = parseInt(val('ca_' + t.k), 10) || 0;
      const sex = val('cas_' + t.k) || 'both';
      const malePenId = penValue('pm_' + t.k, t.k);
      const femalePenId = mode === 'age' ? penValue('pf_' + t.k, t.k) : null;
      const base = { sex, malePenId, femalePenId };
      if (mode === 'manual') o[t.k] = Object.assign({ mode: 'manual', age: 0 }, base);
      else o[t.k] = Object.assign({ mode: 'age', age: n }, base);   // صفر محفوظ صراحة: يُحتسب الجميع وتبقى وجهات الحظائر
    });
    saveCountAge(o);
    try {
      localStorage.setItem('mrahi_count_males', document.getElementById('cnt_males').checked ? '1' : '0');
      localStorage.setItem('mrahi_count_sires', document.getElementById('cnt_sires').checked ? '1' : '0');
      localStorage.setItem('mrahi_show_uncounted', document.getElementById('cnt_showunc').checked ? '1' : '0');
    } catch (e) {}
    toast('تم الحفظ'); goBack();
  }));
}
// تذكيرات الرعاية لكل نوع: موعد الفطام، التحقق من الحمل بالسونار، والتجفيف قبل الولادة — تظهر في 🔔 التنبيهات
// وكإشعار جهاز فعلي (إن مُنح الإذن)، بحساب مبنيّ على أيام محدَّدة يضبطها المستخدم لكل نوع.
function screenCareReminders() {
  if (!can('animals', 'admin')) { view().innerHTML = noPerm(); return; }
  view().innerHTML = `<div class="muted" style="margin-bottom:8px">لكل نوع: اترك الحقل فارغاً أو صفراً لإيقاف ذلك التذكير لهذا النوع. تظهر التذكيرات في 🔔 التنبيهات، وكإشعار فعلي على جهازك إن مُنح الإذن.</div>`
    + TYPES.map(t => { const r = careReminderFor(t.k); return `<div class="card"><h3>${esc(t.ar)}</h3>
      ${fInput('🍼 تذكير الفطام — كم يوماً بعد الولادة', 'cr_wean_' + t.k, r.weaningDays || '', 'number', 'min="0" inputmode="numeric"')}
      ${fInput('🔬 تذكير التحقق من الحمل — كم يوماً بعد التلقيح', 'cr_preg_' + t.k, r.pregCheckDays || '', 'number', 'min="0" inputmode="numeric"')}
      ${fInput('🥛 تذكير التجفيف — كم يوماً قبل الولادة المتوقّعة', 'cr_dry_' + t.k, r.dryOffDays || '', 'number', 'min="0" inputmode="numeric"')}
      </div>`; }).join('')
    + `<button class="btn" id="cr_save">حفظ</button>`;
  document.getElementById('cr_save').addEventListener('click', saveHandler(() => {
    const o = {};
    TYPES.forEach(t => {
      const weaningDays = parseInt(val('cr_wean_' + t.k), 10) || 0;
      const pregCheckDays = parseInt(val('cr_preg_' + t.k), 10) || 0;
      const dryOffDays = parseInt(val('cr_dry_' + t.k), 10) || 0;
      if (weaningDays || pregCheckDays || dryOffDays) o[t.k] = { weaningDays, pregCheckDays, dryOffDays };
    });
    saveCareReminders(o);
    toast('تم الحفظ'); goBack();
  }));
}
function screenPens() {
  if (!can('animals', 'admin')) { view().innerHTML = noPerm(); return; }
  // بهائم موجودة حالياً فقط (لا مباعة/نافقة/إلخ بقي pen_id قديم عليها) — عدّاد الحظيرة يعكس ما هو فيها فعلياً الآن
  const countFor = (id) => MrahiLogic.penMembers(C.animals, id, allPens(), inHerdCount).items.filter(a => Number(a.pen_id) === Number(id)).length;
  const totalFor = (id) => MrahiLogic.penDescendantIds(allPens(), id).reduce((s, pid) => s + countFor(pid), 0);
  // حظائر النظام (مثل «💰 معدّ للبيع») تظهر في هذه القائمة فقط أثناء وجود بهائم عليها فعلياً — لا داعي لعرضها فارغة دائماً
  const pens = allPens().filter(p => !p.system || countFor(p.id) > 0);
  const typeAr = (tk) => tk ? arOf(TYPES, tk) : 'أي نوع';
  const groups = {}; pens.forEach(p => { (groups[p.type || ''] = groups[p.type || ''] || []).push(p); });
  // «أي نوع» هو الخيار الافتراضي المُحدَّد صراحةً (لا أوّل نوع في القائمة بالمصادفة) — لتفادي إنشاء حظيرة بنوع خاطئ
  // بصمت إن نسي المستخدم تغيير القائمة (فتختفي لاحقاً من قوائم اختيار نوعها الفعلي دون أن يظهر أي خطأ).
  const typeSel = `<select id="np_type"><option value="" selected>أي نوع</option>${TYPES.map(t => `<option value="${t.k}">${t.ar}</option>`).join('')}</select>`;
  const penRow = (p, isChild, total) => `<div ${isChild ? '' : `class="click" data-penroot="${p.id}"`} style="padding:8px 0;border-bottom:1px solid #eee${isChild ? ';padding-inline-start:22px' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <span class="li-title" style="font-weight:600">${isChild ? '↳ ' : '🏠 '}${esc(p.name)} <span class="muted" style="font-weight:400;font-size:.8rem">(${total} بهيمة${speciesCountText((C.animals || []).filter(a => a.status === 'present' && MrahiLogic.animalInPen(a, p.id, allPens()))) ? ' — ' + speciesCountText((C.animals || []).filter(a => a.status === 'present' && MrahiLogic.animalInPen(a, p.id, allPens()))) : ''}${total !== countFor(p.id) ? ' — إجمالي مع الفروع' : ''})</span></span>
        <span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
          <button class="btn sm" data-penadd="${p.id}">➕ إضافة بهائم</button>
          ${countFor(p.id) ? `<button class="btn sm outline" data-penmove="${p.id}">🔀 نقل</button>` : ''}
          <button class="btn sm outline" data-penedit="${p.id}">تعديل</button><button class="btn sm danger" data-pendel="${p.id}">حذف</button></span></div>
      ${p.notes ? `<div class="li-sub" style="margin-top:2px">📝 ${esc(p.notes)}</div>` : ''}</div>`;
  let body = '';
  TYPES.map(t => t.k).concat(['']).forEach(tk => {
    const arr = groups[tk]; if (!arr || !arr.length) return;
    const roots = arr.filter(p => p.parentId == null).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    const orphanBranches = arr.filter(p => p.parentId != null && !arr.some(q => q.id === p.parentId));   // أب من مجموعة أخرى أو محذوف — تُعرض مستقلة احتياطاً
    let html = '';
    roots.forEach(p => {
      html += penRow(p, false, totalFor(p.id));
      penChildren(p.id).filter(c => arr.some(q => q.id === c.id)).sort((a, b) => a.name.localeCompare(b.name, 'ar')).forEach(c => { html += penRow(c, true, countFor(c.id)); });
    });
    orphanBranches.forEach(p => { html += penRow(p, false, countFor(p.id)); });
    body += `<div class="card"><h3>🐑 ${esc(typeAr(tk))}</h3>${html}</div>`;
  });
  view().innerHTML = `<div class="card" style="background:#fff8e1">
      <h3>🏠 كيف أفتح حظيرة فرعية؟</h3>
      <div class="muted" style="font-size:.85rem;line-height:1.9">
        <b>١)</b> أضِف حظيرة رئيسية من البطاقة تحت (اسم + نوع الحلال).<br>
        <b>٢)</b> بعد إضافتها ستظهر في القائمة أسفل — <b>اضغط عليها هي نفسها</b> (على السطر، ليس على زر تعديل/حذف).<br>
        <b>٣)</b> تفتح نافذة فروعها — اكتب اسم الفرع الجديد واضغط «➕ إضافة حظيرة فرعية».
      </div>
      <div class="muted" style="font-size:.8rem;margin-top:8px">➕ «إضافة بهائم» يضيف بهائم موجودة (من أي حظيرة أخرى أو بلا حظيرة) لهذه الحظيرة. 🔀 «نقل» ينقل بهائمها المحدَّدة لحظيرة أخرى نقلاً كاملاً — لا تبقى أي علاقة بالحظيرة السابقة.</div>
      <div class="muted" style="font-size:.8rem;margin-top:4px">الحظيرة مجرّد تصنيف مكاني — لا تُخفي البهيمة عن تبويباتها الأخرى: الأنثى تبقى تظهر في ♀️ الإناث، المولود في 👶 المواليد، الفحل في 🐏 الفحول، وتُحتسب في «في الحظيرة» بالرئيسية كالمعتاد. البهيمة مرتبطة برقم الحظيرة الداخلي الثابت لا باسمها — فتعديل الاسم يظهر فوراً في كل مكان.</div>
    </div>
    <div class="card"><h3>➕ إضافة حظيرة رئيسية جديدة</h3>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${typeSel}<input id="np_name" placeholder="اسم الحظيرة" style="flex:1;min-width:140px"><button class="btn sm" id="np_add">إضافة</button></div></div>`
    + (body || '<div class="muted">لا توجد حظائر بعد — أضِف أول حظيرة.</div>');
  document.getElementById('np_add').addEventListener('click', async () => {
    const n = val('np_name').trim(); if (!n) { toast('اكتب اسم الحظيرة'); return; }
    if (allPens().some(p => p.name === n)) { await confirm2(`الاسم «${n}» مستخدَم مسبقاً لحظيرة أخرى — اختر اسماً مختلفاً.`, { title: 'الاسم موجود مسبقاً', okText: 'حسناً' }); return; }
    addPen(n, val('np_type'), null);
    toast('أُضيفت'); screenPens();
  });
  view().querySelectorAll('[data-penroot]').forEach(el => el.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;   // لا تفتح الحظيرة عند الضغط على تعديل/حذف/نقل
    penRootModal(parseInt(el.dataset.penroot, 10));
  }));
  view().querySelectorAll('[data-penedit]').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); penRenameModal(parseInt(b.dataset.penedit, 10)); }));
  view().querySelectorAll('[data-pendel]').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); penDelete(parseInt(b.dataset.pendel, 10)); }));
  view().querySelectorAll('[data-penmove]').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); penMoveModal(parseInt(b.dataset.penmove, 10)); }));
  view().querySelectorAll('[data-penadd]').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); penAssignModal(parseInt(b.dataset.penadd, 10)); }));
}
// إضافة بهائم موجودة (من أي حظيرة أخرى أو بلا حظيرة) إلى هذه الحظيرة — يعمل حتى لو كانت الحظيرة فارغة (بعكس «نقل» الذي يحتاج مصدراً فيه بهائم أصلاً)
function penAssignModal(penId) {
  const pen = penById(penId); if (!pen) return;
  const candidates = (C.animals || []).filter(a => a.status === 'present' && Number(a.pen_id) !== Number(penId) && (!pen.type || a.type === pen.type)).sort((a, b) => animalPenName(a).localeCompare(animalPenName(b), 'ar'));
  if (!candidates.length) { toast('لا توجد بهائم أخرى (من نفس النوع) يمكن إضافتها'); return; }
  const rows = candidates.map(a => `<label class="bulk-row"><input type="checkbox" data-pa="${a.id}"><span>${display(a)} <span class="muted">${arOf(TYPES, a.type)} • ${animalPenName(a) ? esc(animalPenName(a)) : 'بلا حظيرة'}</span></span></label>`).join('');
  openModal('➕ إضافة بهائم إلى 🏠 ' + pen.name, `
    <div class="muted" style="margin-bottom:8px">اختر البهائم المطلوب إضافتها لهذه الحظيرة (${candidates.length} بهيمة متاحة).</div>
    <input id="pa_search" placeholder="🔍 بحث بالاسم/الرقم...">
    <div id="pa_list" style="margin-top:8px">${rows}</div>
    <button class="btn" id="pa_go" style="margin-top:10px">➕ إضافة المحدَّد</button>`, () => {
    const search = document.getElementById('pa_search');
    if (search) search.addEventListener('input', () => {
      const q = asciiDigits(search.value).trim().toLowerCase();
      document.querySelectorAll('#pa_list .bulk-row').forEach(r => { r.style.display = !q || r.textContent.toLowerCase().includes(q) ? '' : 'none'; });
    });
    document.getElementById('pa_go').addEventListener('click', async () => {
      const ids = [...document.querySelectorAll('[data-pa]:checked')].map(c => parseInt(c.dataset.pa, 10));
      if (!ids.length) { toast('اختر بهيمة واحدة على الأقل'); clearSaveBusy(); return; }
      if (!await confirm2(`إضافة ${ids.length} بهيمة إلى «${pen.name}»؟`)) return;
      const ok = await guard(async () => { for (const id of ids) await dbUpdate('animals', id, { pen_id: penId }); });
      if (ok) { closeModal(); toast('تمت الإضافة'); await loadAll(); screenPens(); }
    });
  });
}
// فتح حظيرة رئيسية: عرض فروعها الحالية + إضافة فرع جديد منها مباشرة (الطريقة الأوضح لإضافة فرع)
function penRootModal(id) {
  const cur = penById(id); if (!cur) return;
  const kids = penChildren(id);
  const members = MrahiLogic.penMembers(C.animals, id, allPens(), inHerdCount);
  const memberGroup = (label, items) => items.length ? `<div class="li-title" style="margin:10px 2px 4px">${label} (${items.length})</div>` + items.map(x => animalCard(x)).join('') : '';
  openModal('🏠 ' + cur.name, `
    <div class="muted" style="margin-bottom:8px">${kids.length ? kids.length + ' فرع حالياً' : 'لا توجد فروع بعد'} • أفراد الحظيرة ${members.total} (بالحظيرة ${members.counted.length} • تابع لأمه ${members.following.length}${members.other.length ? ' • خارج العدد ' + members.other.length : ''})</div>
    ${members.total ? memberGroup('🏠 بالحظيرة', members.counted) + memberGroup('👶 تابع لأمه', members.following) + memberGroup('خارج عدد الحظيرة', members.other) : '<div class="muted">لا أفراد في هذه الحظيرة بعد.</div>'}
    ${kids.length ? kids.map(k => `<div class="card" style="margin:6px 0"><div class="li-title">↳ ${esc(k.name)}</div></div>`).join('') : ''}
    <div class="field" style="margin-top:10px"><label>اسم الفرع الجديد</label><input id="pb_name" placeholder="مثلاً: ذكور / إناث صغار / حمل"></div>
    <button class="btn" id="pb_add">➕ إضافة حظيرة فرعية</button>`, () => { bindCards(document.getElementById('modalRoot'));
    document.getElementById('pb_add').addEventListener('click', async () => {
      const n = val('pb_name').trim(); if (!n) { toast('اكتب اسم الفرع'); return; }
      if (allPens().some(p => p.name === n)) { await confirm2(`الاسم «${n}» مستخدَم مسبقاً لحظيرة أخرى (رئيسية أو فرعية) — اختر اسماً مختلفاً.`, { title: 'الاسم موجود مسبقاً', okText: 'حسناً' }); return; }
      addPen(n, cur.type, id);
      toast('أُضيف الفرع'); closeModal(); screenPens();
    });
  });
}
// نقل كل بهائم حظيرة (أو المحدَّد منها) إلى حظيرة أخرى — نقل كامل: pen_id يُستبدَل بالكامل، لا تبقى أي علاقة بالحظيرة السابقة
function penMoveModal(fromId) {
  const fromPen = penById(fromId); if (!fromPen) return;
  const animals = MrahiLogic.penMembers(C.animals, fromId, allPens(), inHerdCount).items.filter(a => Number(a.pen_id) === Number(fromId));
  if (!animals.length) { toast('لا توجد بهائم في هذه الحظيرة'); return; }
  const destOpts = allPens().filter(p => p.id !== fromId && !MrahiLogic.isSalePenDef(p) && (!p.type || animals.every(a => a.type === p.type))).map(p => `<option value="${p.id}">${p.parentId != null ? esc((penById(p.parentId) || {}).name || '؟') + ' ↳ ' + esc(p.name) : '🏠 ' + esc(p.name)}</option>`).join('');
  const rows = animals.map(a => `<label class="bulk-row"><input type="checkbox" data-mv="${a.id}" checked><span>${display(a)} <span class="muted">${arOf(TYPES, a.type)}</span></span></label>`).join('');
  openModal('نقل من 🏠 ' + fromPen.name, `
    <div class="muted" style="margin-bottom:8px">${animals.length} بهيمة — اختر من تريد نقله والحظيرة الجديدة.</div>
    <div class="field"><label>إلى حظيرة</label><select id="pm_dest"><option value="">— اختر —</option>${destOpts}</select></div>
    <div style="margin-top:8px">${rows}</div>
    <button class="btn" id="pm_go" style="margin-top:10px">🔀 نقل المحدَّد</button>`, () => {
    document.getElementById('pm_go').addEventListener('click', async () => {
      const destRaw = val('pm_dest'); if (!destRaw) { toast('اختر الحظيرة الجديدة'); return; }
      const destId = parseInt(destRaw, 10);
      const destPen = penById(destId);
      const ids = [...document.querySelectorAll('[data-mv]:checked')].map(c => parseInt(c.dataset.mv, 10));
      if (!ids.length) { toast('اختر بهيمة واحدة على الأقل'); clearSaveBusy(); return; }
      if (!await confirm2(`نقل ${ids.length} بهيمة من «${fromPen.name}» إلى «${destPen ? destPen.name : ''}»؟ نقل كامل — لن تبقى في «${fromPen.name}».`, { danger: true })) return;
      const ok = await guard(async () => { for (const id of ids) await dbUpdate('animals', id, { pen_id: destId }); });
      if (ok) { closeModal(); toast('تم النقل'); await loadAll(); screenPens(); }
    });
  });
}
// تعديل حظيرة — لا حاجة لأي تحديث للبهائم عند تغيير الاسم: كلّها مرتبطة برقم الحظيرة الثابت (pen_id) لا باسمها،
// فالاسم الجديد يظهر فوراً في كل مكان (بطاقات البهائم، الإحصائيات، البحث...) بمجرّد قراءته من تعريف الحظيرة.
function penRenameModal(id) {
  const cur = penById(id) || { id, name: '', type: '', parentId: null, notes: '' };
  const parentOptsHtml = (typeKey) => '<option value="">— حظيرة رئيسية (بلا أب) —</option>' + rootPensForType(typeKey).filter(r => r.id !== id).map(r => `<option value="${r.id}" ${r.id === cur.parentId ? 'selected' : ''}>فرع من: ${esc(r.name)}</option>`).join('');
  openModal('تعديل الحظيرة', `${fInput('الاسم', 'pe_name', cur.name)}${fSelect('نوع الحلال', 'pe_type', TYPES, cur.type, 'أي نوع')}
    <div class="field"><label>تنتمي إلى (اختياري)</label><select id="pe_parent">${parentOptsHtml(cur.type)}</select></div>
    ${fTextarea('ملاحظات', 'pe_notes', cur.notes)}
    <button class="btn" id="pe_save">حفظ</button>`, () => {
    { const pt = document.getElementById('pe_type'); if (pt) pt.addEventListener('change', () => { const ps = document.getElementById('pe_parent'); if (ps) ps.innerHTML = parentOptsHtml(val('pe_type')); }); }
    document.getElementById('pe_save').addEventListener('click', saveHandler(async () => {
      const nn = val('pe_name').trim(); if (!nn) { toast('اكتب الاسم'); return; }
      const nt = val('pe_type');
      const npRaw = val('pe_parent');
      const np = npRaw ? parseInt(npRaw, 10) : null;
      const notes = val('pe_notes').trim();
      if (np === id) { toast('لا يمكن أن تكون الحظيرة فرعاً من نفسها'); return; }
      if (loadPens().some(p => p.id !== id && p.name === nn && (!p.type || !nt || p.type === nt))) { toast('اسم الحظيرة مستخدم لحظيرة أخرى من نفس النوع'); return; }
      const occupants = (C.animals || []).filter(a => a.pen_id === id && a.status === 'present');
      if (nt && occupants.some(a => a.type !== nt)) { toast('في الحظيرة بهائم من نوع آخر — انقلها قبل تغيير نوع الحظيرة'); return; }
      if (np != null && penChildren(id).length) { toast('لا يمكن جعلها فرعاً وهي نفسها تحوي فروعاً — أزل فروعها أولاً'); return; }
      const l = loadPens().map(p => p.id === id ? { id, name: nn, type: nt, parentId: np, notes, system: cur.system || '' } : p);
      savePens(l);
      closeModal(); toast('تم الحفظ'); screenPens();
    }));
  });
}
async function penDelete(id) {
  const pen = penById(id); if (!pen) return;
  const kids0 = penChildren(id);
  if (kids0.length) { await confirm2(`لا يمكن حذف «${pen.name}» — لديها ${kids0.length} فرع (${kids0.map(k => k.name).join('، ')}). احذف الفروع أولاً أو انقلها لحظيرة رئيسية أخرى.`, { title: 'تعذّر الحذف', okText: 'حسناً' }); return; }
  const used = (C.animals || []).filter(a => a.pen_id === id && a.status === 'present').length;
  if (used) { await confirm2(`لا يمكن حذف «${pen.name}» — عليها ${used} بهيمة. انقل البهائم لحظيرة أخرى أو أخرِجها أولاً.`, { title: 'تعذّر الحذف', okText: 'حسناً' }); return; }
  const archived = (C.animals || []).filter(a => a.pen_id === id && a.status !== 'present').length;
  const rules = loadCountAge(); const isDest = Object.values(rules).some(r => r && typeof r === 'object' && (Number(r.malePenId) === id || Number(r.femalePenId) === id));
  if (archived || isDest || (String(animalPenFilter) === String(id) || String(animalPenFilter).endsWith('|' + id))) {
    if (!await confirm2(`حذف «${pen.name}»؟ ${archived ? 'عليها ' + archived + ' سجل أرشيف سيصبح بلا حظيرة. ' : ''}${isDest ? 'وهي حظيرة وجهة في إعداد الاحتساب وستُلغى وجهتها. ' : ''}`, { danger: true })) return;
    for (const a of (C.animals || []).filter(x => x.pen_id === id && x.status !== 'present')) {
      try { await dbUpdate('animals', a.id, { pen_id: null }, true); } catch (e) {}
    }
    Object.values(rules).forEach(r => { if (r && typeof r === 'object') { if (Number(r.malePenId) === id) r.malePenId = null; if (Number(r.femalePenId) === id) r.femalePenId = null; } });
    saveCountAge(rules);
    if ((String(animalPenFilter) === String(id) || String(animalPenFilter).endsWith('|' + id))) { animalPenFilter = ''; try { localStorage.setItem('mrahi_f_pen', ''); } catch (e) {} }
    savePens(loadPens().filter(p => p.id !== id));
    toast('حُذفت'); await loadAll(); screenPens(); return;
  }
  const kids = penChildren(id);
  if (kids.length) { await confirm2(`لا يمكن حذف «${pen.name}» — لديها ${kids.length} فرع (${kids.map(k => k.name).join('، ')}). احذف الفروع أولاً أو انقلها لحظيرة رئيسية أخرى.`, { title: 'تعذّر الحذف', okText: 'حسناً' }); return; }
  if (!await confirm2(`حذف «${pen.name}» من القائمة؟`)) return;
  savePens(loadPens().filter(p => p.id !== id));
  toast('حُذفت'); screenPens();
}

/* ===== تنبيهات مخصّصة (تذكيرات حسب شرط) ===== */
function condText(r) {
  const parts = [];
  if (r.months) parts.push('عند بلوغ ' + r.months + ' شهر');
  if (r.date) parts.push('من تاريخ ' + fmtDate(r.date));
  return parts.join(' + ') || 'دائماً';
}
function scopeText(r) {
  if (r.animals && r.animals.length) return r.animals.length + ' بهيمة محدّدة';
  return r.type ? arOf(TYPES, r.type) : 'كل الأنواع';
}
function screenReminders() {
  if (!can('animals', 'view')) { view().innerHTML = noPerm(); return; }
  const rs = loadReminders();
  view().innerHTML = `<div class="muted" style="margin-bottom:8px">أنشئ تنبيهات مخصّصة: حدّد الرسالة (للبيع/للتطعيم/الفطام…)، والنطاق (نوع كامل أو بهائم تختارها بأرقامها)، والشرط (عند بلوغ عمر معيّن أو من تاريخ). تظهر البهائم المعنيّة في «🔔 التنبيهات».</div>`
    + (rs.length ? rs.map(r => {
      const n = reminderMatches(r).length;
      return `<div class="card"><div class="li-title">🔔 ${esc(r.title || 'تنبيه')} ${r.on === false ? '<span class="muted" style="font-weight:400">(موقوف)</span>' : ''}</div>
        <div class="li-sub">النطاق: ${esc(scopeText(r))}</div>
        <div class="li-sub">الشرط: ${esc(condText(r))}</div>
        <div class="li-sub" style="color:${n ? '#c62828' : 'var(--muted)'}">مطابق الآن: ${n} بهيمة</div>
        ${can('animals', 'edit') ? `<div class="btn-row" style="margin-top:6px"><button class="btn sm outline" data-redit="${r.id}">تعديل</button><button class="btn sm outline" data-rtog="${r.id}">${r.on === false ? 'تفعيل' : 'إيقاف'}</button><button class="btn sm danger" data-rdel="${r.id}">حذف</button></div>` : ''}
      </div>`;
    }).join('') : '<div class="center-empty">لا توجد تنبيهات مخصّصة بعد.</div>');
  view().querySelectorAll('[data-redit]').forEach(b => b.addEventListener('click', () => reminderModal(loadReminders().find(x => String(x.id) === b.dataset.redit))));
  view().querySelectorAll('[data-rtog]').forEach(b => b.addEventListener('click', () => { const l = loadReminders(); const r = l.find(x => String(x.id) === b.dataset.rtog); if (r) { r.on = r.on === false; saveReminders(l); screenReminders(); } }));
  view().querySelectorAll('[data-rdel]').forEach(b => b.addEventListener('click', async () => { if (!await confirm2('حذف هذا التنبيه؟')) return; saveReminders(loadReminders().filter(x => String(x.id) !== b.dataset.rdel)); toast('حُذف'); screenReminders(); }));
  if (can('animals', 'edit')) addFab('+ تنبيه', () => reminderModal(null));
}
function remAnimalRows(typeKey, selected) {
  const sel = selected || [];
  const list = C.animals.filter(a => a.status === 'present' && (!typeKey || a.type === typeKey)).sort((a, b) => (b.birth || '').localeCompare(a.birth || ''));
  return list.length ? list.map(a => {
    const mom = a.mother_id ? animalById(a.mother_id) : null;
    const extra = [esc(sexTerm(a)), a.birth ? 'مواليد ' + fmtDate(a.birth) : '', mom ? '🤱 أم: ' + display(mom) : '', animalPenName(a) ? '🏠 ' + esc(animalPenName(a)) : ''].filter(Boolean).join(' • ');
    return `<label class="bulk-row"><input type="checkbox" data-rid="${a.id}" ${sel.includes(a.id) ? 'checked' : ''}><span>${display(a)} <span class="muted" style="font-size:.85rem">${extra}</span></span></label>`;
  }).join('') : '<div class="muted" style="padding:6px">لا بهائم مطابقة.</div>';
}
function reminderModal(r) {
  const isEdit = !!r; r = r || {};
  openModal(isEdit ? 'تعديل تنبيه' : 'تنبيه جديد', `
    ${fInput('الرسالة (مثال: للبيع، للتطعيم، الفطام)', 'rem_title', r.title || '')}
    ${fSelect('النوع', 'rem_type', TYPES, r.type || '', '— كل الأنواع —')}
    ${fInput('عند بلوغ العمر (أشهر) — اختياري', 'rem_months', r.months || '', 'number', 'min="0" inputmode="numeric"')}
    ${fInput('أو من تاريخ (اختياري)', 'rem_date', r.date || '', 'date')}
    <div class="check" style="margin:4px 0"><input type="checkbox" id="rem_specific" ${(r.animals && r.animals.length) ? 'checked' : ''}><label for="rem_specific" style="margin:0">تحديد بهائم بعينها (بدل كل النوع)</label></div>
    <div id="rem_box" style="display:${(r.animals && r.animals.length) ? '' : 'none'}"><div class="muted" style="font-size:.82rem;margin-bottom:4px">اختر البهائم (المواليد غير المرقّمة تُعرَّف بأمّها):</div><input id="rem_search" placeholder="🔍 بحث (رقم/أم/حظيرة)" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:8px;font:inherit;margin-bottom:6px"><div id="rem_list" style="max-height:240px;overflow:auto">${remAnimalRows(r.type || '', r.animals || [])}</div></div>
    <button class="btn" id="rem_save" style="margin-top:8px">💾 حفظ التنبيه</button>`, () => {
    const box = document.getElementById('rem_box');
    const rebuild = () => { document.getElementById('rem_list').innerHTML = remAnimalRows(val('rem_type'), collectRem()); };
    const collectRem = () => [...document.querySelectorAll('#rem_list [data-rid]:checked')].map(c => parseInt(c.dataset.rid, 10));
    document.getElementById('rem_specific').addEventListener('change', (e) => { box.style.display = e.target.checked ? '' : 'none'; });
    document.getElementById('rem_type').addEventListener('change', rebuild);
    { const se = document.getElementById('rem_search'); if (se) se.addEventListener('input', () => { const t = asciiDigits(se.value).trim().toLowerCase(); document.querySelectorAll('#rem_list .bulk-row').forEach(rw => { rw.style.display = (!t || rw.textContent.toLowerCase().includes(t)) ? '' : 'none'; }); }); }
    document.getElementById('rem_save').addEventListener('click', saveHandler(async () => {
      const title = val('rem_title').trim(); if (!title) { toast('اكتب الرسالة'); return; }
      const months = parseInt(asciiDigits(val('rem_months')), 10) || 0;
      const date = asciiDigits(val('rem_date')).slice(0, 10) || '';
      const specific = document.getElementById('rem_specific').checked;
      const animals = specific ? collectRem() : [];
      if (!months && !date && !specific) { toast('حدّد شرطاً (عمر/تاريخ) أو بهائم بعينها'); return; }
      const list = loadReminders();
      const obj = { id: r.id || (Date.now() + Math.floor(Math.random() * 1000)), title, type: val('rem_type'), months, date, animals, on: r.on !== false };
      if (isEdit) { const i = list.findIndex(x => x.id === r.id); if (i >= 0) list[i] = obj; else list.push(obj); } else list.push(obj);
      saveReminders(list); closeModal(); toast('تم الحفظ'); screenReminders();
      // طلب إذن الإشعارات عند إنشاء/تعديل تنبيه — إن لم يكن ممنوحاً بعد (يهمّ خاصة أول تنبيه مخصّص ينشئه المستخدم)
      if (notifAvail() && !(await notifPermissionGranted())) await requestNotifPermission();
    }));
  });
}

/* ===== مصطلحات الذكر/الأنثى حسب النوع والعمر ===== */
function screenTerms() {
  if (!can('animals', 'admin')) { view().innerHTML = noPerm(); return; }
  const T = loadTerms();
  view().innerHTML = `<div class="muted" style="margin-bottom:8px">حدّد مصطلح الذكر والأنثى لكل نوع حسب العمر (مثل ماعز: تيس/عنز، وأقل من الحدّ: جدي/جفرة). اترك الحقل فارغاً لاستخدام «ذكر/أنثى». والعمر غير المعروف يُعامَل «أكثر من الحدّ» (بالغ) في جميع الأنواع.</div>`
    + TYPES.map((t, i) => { const c = T[t.k] || {}; return `<div class="card"><h3>🐑 ${esc(t.ar)}</h3>
        ${fInput('الحدّ العمري (بالأشهر)', 'tm_age_' + i, c.age || '', 'number', 'min="0" inputmode="numeric"')}
        <div class="muted" style="margin:6px 0 2px">أقل من الحدّ (صغار):</div>
        ${fInput('الذكر', 'tm_ym_' + i, c.ym || '')}
        ${fInput('الأنثى', 'tm_yf_' + i, c.yf || '')}
        <div class="muted" style="margin:6px 0 2px">أكثر من الحدّ (بالغ / عمر غير معروف):</div>
        ${fInput('الذكر', 'tm_om_' + i, c.om || '')}
        ${fInput('الأنثى', 'tm_of_' + i, c.of || '')}
      </div>`; }).join('')
    + `<button class="btn" id="tm_save">💾 حفظ المصطلحات</button>`;
  document.getElementById('tm_save').addEventListener('click', saveHandler(() => {
    const o = {};
    TYPES.forEach((t, i) => {
      const age = asciiDigits(val('tm_age_' + i)).replace(/\D/g, ''), ym = val('tm_ym_' + i).trim(), yf = val('tm_yf_' + i).trim(), om = val('tm_om_' + i).trim(), of = val('tm_of_' + i).trim();
      if (age || ym || yf || om || of) o[t.k] = { age: age, ym: ym, yf: yf, om: om, of: of };
    });
    saveTerms(o); toast('تم حفظ المصطلحات'); goBack();
  }));
}

/* ===== أنواع الحلال (للمدير) ===== */
function screenTypes() {
  if (!can('animals', 'admin')) { view().innerHTML = noPerm(); return; }
  const list = (C.types || []).slice().sort((a, b) => (a.sort || 0) - (b.sort || 0));
  view().innerHTML = `<div class="muted" style="margin-bottom:8px">أنواع الحلال المستخدمة عند تسجيل البهائم. مدة الحمل (بالأيام) تُستخدم لحساب موعد الولادة المتوقّع، وسن البلوغ/الفطام (بالأشهر) للمتابعة.</div>`
    + (list.length ? list.map(t => `<div class="card">
        <div class="li-title">${esc(t.ar)}</div>
        <div class="li-sub">🤰 مدة الحمل: ${t.gest} يوم${t.puberty ? ` • 🌱 سن البلوغ: ${t.puberty} شهر` : ''}${t.weaning ? ` • 🍼 سن الفطام: ${t.weaning} شهر` : ''}</div>
        ${t.notes ? `<div class="li-sub">📝 ${esc(t.notes)}</div>` : ''}
        <div class="btn-row" style="margin-top:6px">
          <button class="btn sm outline" data-edit="${t.id}">تعديل</button>
          <button class="btn sm danger" data-del="${t.id}">حذف</button>
        </div></div>`).join('') : '<div class="muted">لا توجد أنواع — أضِف نوعاً.</div>')
    + `<button class="btn" id="addType" style="margin-top:10px">➕ إضافة نوع</button>`;
  view().querySelector('#addType').addEventListener('click', () => typeModal(null));
  view().querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => typeModal((C.types || []).find(t => String(t.id) === b.dataset.edit))));
  view().querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
    const t = (C.types || []).find(x => String(x.id) === b.dataset.del);   // المعرّف الحقيقي (رقم في المحلي)
    if (!t) { toast('النوع غير موجود'); return; }
    const cnt = (C.animals || []).filter(a => a.type === t.key).length;
    if (cnt) { await confirm2(`لا يمكن حذف «${t.ar}» — عليه ${cnt} بهيمة. غيّر نوعها أو أخرِجها أولاً.`, { title: 'تعذّر الحذف', okText: 'حسناً' }); return; }
    if (!await confirm2('حذف هذا النوع؟')) return;
    const ok = await guard(async () => { const { error } = await sb.from('mrahi_types').delete().eq('id', t.id); if (error) throw error; });
    if (ok) { toast('تم الحذف'); await loadAll(); screenTypes(); }
  }));
}
function typeModal(t) {
  const optNum = (id) => { const v = val(id).trim(); return v === '' ? null : (parseInt(v, 10) || null); };
  openModal(t ? 'تعديل نوع' : 'إضافة نوع', `
    ${fInput('الاسم (مثل: خيل)', 'ty_ar', t && t.ar)}
    ${fInput('مدة الحمل (يوم)', 'ty_gest', t ? t.gest : 150, 'number', 'min="0" inputmode="numeric"')}
    ${fInput('سن البلوغ (شهر) — اختياري', 'ty_puberty', t ? t.puberty : '', 'number', 'min="0" inputmode="numeric"')}
    ${fInput('سن الفطام (شهر) — اختياري', 'ty_weaning', t ? t.weaning : '', 'number', 'min="0" inputmode="numeric"')}
    ${fTextarea('ملاحظات', 'ty_notes', t && t.notes)}
    <button class="btn" id="ty_save" style="margin-top:6px">حفظ</button>`, () => {
    document.getElementById('ty_save').addEventListener('click', saveHandler(async () => {
      const ar = val('ty_ar').trim(); const gest = num('ty_gest') || 150;
      const puberty = optNum('ty_puberty'), weaning = optNum('ty_weaning');
      const notes = val('ty_notes').trim();
      if (!ar) { toast('أدخل الاسم'); return; }
      const ok = await guard(async () => {
        if (t) { const { error } = await sb.from('mrahi_types').update({ ar, gest, puberty, weaning, notes }).eq('id', t.id); if (error) throw error; }
        else {
          const key = 't_' + Date.now().toString(36);
          const sort = (C.types || []).reduce((m, x) => Math.max(m, x.sort || 0), 0) + 10;
          const { error } = await sb.from('mrahi_types').insert({ key, ar, gest, puberty, weaning, notes, sort }); if (error) throw error;
        }
      });
      if (ok) { closeModal(); toast('تم الحفظ'); await loadAll(); screenTypes(); }
    }));
  });
}

/* ===== إدارة النصائح والمعلومات (لمدير النظام) ===== */
function screenTips() {
  if (!isSys()) { view().innerHTML = noPerm(); return; }
  const list = (C.tips || []).slice().sort((a, b) => (a.kind || '').localeCompare(b.kind || '') || (b.id || 0) - (a.id || 0));
  const card = (t) => {
    const isTip = t.kind === 'tip';
    return `<div class="card">
      <div class="li-title">${isTip ? '💡' : 'ℹ️'} ${esc(t.title)}
        <span class="badge ${isTip ? '' : 'role'}">${isTip ? 'نصيحة' : 'معلومة'}</span>
        ${t.is_active === false ? '<span class="badge off">موقوفة</span>' : ''}</div>
      <div class="li-sub">${esc(t.brief)}</div>
      <div class="btn-row" style="margin-top:6px">
        <button class="btn sm outline" data-edit="${t.id}">تعديل</button>
        <button class="btn sm danger" data-del="${t.id}">حذف</button>
      </div></div>`;
  };
  view().innerHTML = `<div class="muted" style="margin-bottom:8px">النصيحة يظهر مختصرها في الرئيسية لكل مستخدم بتبديل عشوائي عند كل دخول، والنقر عليها يفتح التفصيل. المعلومة تُعرض بالطريقة نفسها.</div>`
    + (list.length ? list.map(card).join('') : '<div class="muted">لا توجد عناصر — أضِف نصيحة أو معلومة.</div>')
    + `<button class="btn" id="addTip" style="margin-top:10px">➕ إضافة نصيحة / معلومة</button>`;
  view().querySelector('#addTip').addEventListener('click', () => tipModal(null));
  view().querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => tipModal((C.tips || []).find(t => String(t.id) === b.dataset.edit))));
  view().querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirm2('حذف هذا العنصر نهائياً؟')) return;
    const ok = await guard(async () => { const { error } = await sb.from('mrahi_tips').delete().eq('id', parseInt(b.dataset.del, 10)); if (error) throw error; });
    if (ok) { toast('تم الحذف'); await loadAll(); screenTips(); }
  }));
}
function tipModal(t) {
  openModal(t ? 'تعديل' : 'إضافة نصيحة / معلومة', `
    ${fSelect('النوع', 'tp_kind', [{ k: 'tip', ar: '💡 نصيحة' }, { k: 'info', ar: 'ℹ️ معلومة' }], t ? t.kind : 'tip')}
    ${fInput('العنوان', 'tp_title', t && t.title)}
    ${fInput('المختصر (يظهر في الرئيسية)', 'tp_brief', t && t.brief)}
    ${fTextarea('التفصيل (يظهر عند النقر)', 'tp_detail', t && t.detail)}
    <label class="chk" style="display:flex;align-items:center;gap:8px;margin:8px 0">
      <input type="checkbox" id="tp_active" ${!t || t.is_active !== false ? 'checked' : ''}> مُفعّلة (تظهر للمستخدمين)</label>
    <button class="btn" id="tp_save" style="margin-top:6px">حفظ</button>`, () => {
    document.getElementById('tp_save').addEventListener('click', saveHandler(async () => {
      const kind = val('tp_kind') || 'tip';
      const title = val('tp_title').trim();
      const brief = val('tp_brief').trim();
      const detail = val('tp_detail').trim();
      const is_active = document.getElementById('tp_active').checked;
      if (!title) { toast('أدخل العنوان'); return; }
      if (!brief) { toast('أدخل المختصر'); return; }
      if (t && !await confirm2('حفظ التعديل على هذا العنصر؟')) return;
      const ok = await guard(async () => {
        if (t) { const { error } = await sb.from('mrahi_tips').update({ kind, title, brief, detail, is_active }).eq('id', t.id); if (error) throw error; }
        else { const { error } = await sb.from('mrahi_tips').insert({ kind, title, brief, detail, is_active }); if (error) throw error; }
      });
      if (ok) { closeModal(); toast('تم الحفظ'); await loadAll(); screenTips(); }
    }));
  });
}

/* ===== دفتر الملاحظات العامة (عنوان وتفاصيل، غير مرتبطة ببهيمة أو حظيرة معيّنة) ===== */
async function screenNotes() {
  if (!can('animals', 'notes') && !can('animals', 'edit')) { view().innerHTML = noPerm(); return; }
  showLoading(true);
  let list = [];
  try { const { data } = await sb.from('mrahi_notes').select('*').order('created_at', { ascending: false }); list = data || []; } catch (e) { toast('خطأ تحميل الملاحظات'); }
  showLoading(false);
  const canEdit = !isShepherd() && can('animals', 'edit');
  const card = (n) => `<div class="card">
      <div class="li-title" data-no-texts="1">📝 ${esc(!isShepherd() && n.translated_title ? n.translated_title : n.title)}</div>
      ${n.detail ? `<div class="li-sub" data-no-texts="1">${esc(!isShepherd() && n.translated_detail ? n.translated_detail : n.detail)}</div>` : ''}
      ${!isShepherd() && n.author_name ? `<div class="li-sub">من: ${esc(n.author_name)}${n.translated_title || n.translated_detail ? ' • الأصل: ' + esc(n.title) + (n.detail ? ' — ' + esc(n.detail) : '') : ''}</div>` : ''}
      <div class="li-sub">${fmtDateTime(n.created_at)}</div>
      ${canEdit ? `<div class="btn-row" style="margin-top:6px">
        <button class="btn sm outline" data-nedit="${n.id}">تعديل</button>
        <button class="btn sm danger" data-ndel="${n.id}">حذف</button>
      </div>` : ''}
    </div>`;
  view().innerHTML = `<div class="muted" style="margin-bottom:8px">ملاحظات عامة حرّة — عنوان وتفاصيل، لأي شيء تريد تذكّره ولا يتبع بهيمة أو حظيرة أو سجلّاً محدَّداً بعينه.</div>`
    + (can('animals', 'notes') ? `<button class="btn" id="n_add">➕ إضافة ملاحظة</button>` : '')
    + (list.length ? list.map(card).join('') : '<div class="center-empty">لا توجد ملاحظات بعد.</div>');
  const na = document.getElementById('n_add'); if (na) na.addEventListener('click', () => noteModal(null));
  view().querySelectorAll('[data-nedit]').forEach(b => b.addEventListener('click', () => noteModal(list.find(x => String(x.id) === b.dataset.nedit))));
  view().querySelectorAll('[data-ndel]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirm2('حذف هذه الملاحظة نهائياً؟')) return;
    guardWrite('delete'); const ok = await guard(async () => { const { error } = await sb.from('mrahi_notes').delete().eq('id', parseInt(b.dataset.ndel, 10)); if (error) throw error; });
    if (ok) { C.notes = (C.notes || []).filter(x => String(x.id) !== b.dataset.ndel); toast('تم الحذف'); screenNotes(); }
  }));
}
function noteModal(n) {
  if (n && isShepherd()) { toast('الراعي يضيف ملاحظة جديدة فقط — لا تعديل ولا حذف'); return; }
  openModal(n ? 'تعديل ملاحظة' : 'إضافة ملاحظة', `
    ${fInput('العنوان', 'nt_title', n && n.title)}
    ${fTextarea('التفاصيل', 'nt_detail', n && n.detail)}
    <button class="btn" id="nt_save" style="margin-top:6px">حفظ</button>`, () => {
    attachMic('nt_title'); attachMic('nt_detail', { append: true });
    document.getElementById('nt_save').addEventListener('click', saveHandler(async () => {
      const title = val('nt_title').trim();
      const detail = val('nt_detail').trim();
      if (!title) { toast('أدخل العنوان'); return; }
      if (n && !await confirm2('حفظ التعديل على هذه الملاحظة؟')) return;
      guardWrite(n ? 'edit' : 'notes'); const ok = await guard(async () => {
        if (n) { const { error } = await sb.from('mrahi_notes').update({ title, detail }).eq('id', n.id); if (error) throw error; }
        else {
          const cur = currentMember();
          const tt = cur.role === 'shepherd' ? MrahiLogic.translateUiText(title, TEXT_REGISTRY(), MrahiLogic.memberLang(cur), 'ar', loadTextOverrides(), loadBnTextOverrides()) : { text: '', translated: false };
          const td = cur.role === 'shepherd' && detail ? MrahiLogic.translateUiText(detail, TEXT_REGISTRY(), MrahiLogic.memberLang(cur), 'ar', loadTextOverrides(), loadBnTextOverrides()) : { text: '', translated: false };
          const { error } = await sb.from('mrahi_notes').insert({ title, detail, author_id: cur.id, author_name: cur.name, lang: cur.lang, translated_title: tt.translated ? tt.text : '', translated_detail: td.translated ? td.text : '' });
          if (error) throw error;
        }
      });
      if (ok) { closeModal(); toast('تم الحفظ'); screenNotes(); }
    }));
  });
}

/* ===== سلة المحذوفات / الأرشيف (للمدير) ===== */
async function screenTrash() {
  if (!isAdmin()) { view().innerHTML = noPerm(); return; }
  showLoading(true);
  let list = [];
  try { const { data } = await sb.from('mrahi_trash').select('*').order('created_at', { ascending: false }); list = data || []; } catch (e) { toast('خطأ تحميل السلة'); }
  showLoading(false);
  const actionAr = { delete: 'محذوف', edit: 'نسخة قبل تعديل' };
  const whoOf = (t) => t.actor_name || '—';
  view().innerHTML = `<div class="muted" style="margin-bottom:8px">العناصر المحذوفة فعلياً فقط — قابلة للاستعادة هنا، وتُحذف نهائياً تلقائياً بعد ٣٠ يوماً أو احذفها يدوياً بعد التأكّد. أمّا تعديلات الحقول (مثل بهيمة) فسجلّها الآن في تبويب «📜 سجل التعديلات» داخل صفحة العنصر نفسه، وليس هنا.</div>`
    + (list.length ? list.map(t => `<div class="card">
        <div class="li-title">${esc(t.label || t.tbl)}</div>
        <div class="li-sub"><span class="badge ${t.action === 'delete' ? 'off' : ''}">${actionAr[t.action] || t.action}</span> ${fmtDateTime(t.created_at)}</div>
        <div class="li-sub">بواسطة: ${esc(whoOf(t))}</div>
        <div class="btn-row" style="margin-top:6px">
          <button class="btn sm" data-rest="${t.id}">استعادة</button>
          <button class="btn sm danger" data-perm="${t.id}">حذف نهائي</button>
        </div></div>`).join('') : '<div class="center-empty">السلة فارغة.</div>');
  view().querySelectorAll('[data-rest]').forEach(b => b.addEventListener('click', () => restoreTrash(list.find(x => String(x.id) === b.dataset.rest))));
  view().querySelectorAll('[data-perm]').forEach(b => b.addEventListener('click', async () => {
    if (isEditLocked()) { toast('🔒 الحذف مقفول — افتحه من أيقونة ⋮ أعلى الشاشة'); return; }
    if (!await confirm2('حذف نهائي لا يمكن التراجع عنه إطلاقاً. متأكّد؟')) return;
    const ok = await guard(async () => { const { error } = await sb.from('mrahi_trash').delete().eq('id', parseInt(b.dataset.perm, 10)); if (error) throw error; });
    if (ok) { toast('تم الحذف النهائي'); screenTrash(); }
  }));
}
async function restoreTrash(t) {
  if (!t) return;
  if (isEditLocked()) { toast('🔒 الاستعادة مقفولة — افتحها من أيقونة ⋮ أعلى الشاشة'); return; }
  const data = Object.assign({}, t.data); delete data.id; delete data.created_at;
  if (t.tbl === 'animals' && data.status === 'present' && codeColorBlocked([data], t.action === 'edit' ? t.rec_id : null)) return;
  const ok = await guard(async () => {
    if (t.action === 'edit') { const { error } = await sb.from(TABLES[t.tbl]).update(data).eq('id', t.rec_id); if (error) throw error; }
    else { const { error } = await sb.from(TABLES[t.tbl]).insert(data); if (error) throw error; }
    const { error: de } = await sb.from('mrahi_trash').delete().eq('id', t.id); if (de) throw de;
  });
  if (ok) { toast('تمت الاستعادة'); await loadAll(); screenTrash(); }
}

/* ===== إدارة الأعضاء والصلاحيات والمراسلة بين الأعضاء (على هذا الجهاز) =====
   حلالي محلي بالكامل بلا خادم ولا حسابات سحابية: الأعضاء هنا ملفات على
   الجهاز بصلاحيات مطبقة فعلياً في الحفظ، والمراسلة بينهم على الجهاز نفسه
   بترجمة فورية عربي/বাংলا. مراسلة بين أجهزة تحتاج خادم حسابات ومزامنة. */
function screenMembers() {
  if (!can('animals', 'admin')) { view().innerHTML = noPerm(); return; }
  const list = loadMembers();
  const cur = currentMember();
  const roleAr = { owner: 'المالك', supervisor: 'مشرف', shepherd: 'راعي' };
  const permAr = { view: 'اطلاع الحظيرة', add_newborn: 'إضافة مولود باعتماد', notes: 'ملاحظات', message: 'مراسلة', add: 'إضافة بهائم', edit: 'تعديل', delete: 'حذف', admin: 'إدارة' };
  const card = (m) => `<div class="card" style="margin:8px 0">
      <div class="li-title">${esc(m.name)} ${cur.id === m.id ? '• العضو الحالي' : ''}</div>
      <div class="li-sub">${m.role === 'shepherd' ? shepherdLangLabel(m.lang) : 'العربية'} • ${roleAr[m.role] || m.role} • ${m.is_active ? 'مفعّل' : 'معطّل'}</div>
      <div class="li-sub">الصلاحيات: ${Object.keys(permAr).filter(k => m.perms[k]).map(k => permAr[k]).join('، ') || 'لا شيء'}</div>
      <div class="btn-row" style="margin-top:6px">
        ${m.is_active ? `<button class="btn sm outline" data-mswitch="${esc(m.id)}">الدخول بهذا العضو</button>` : ''}
        <button class="btn sm outline" data-medit="${esc(m.id)}">تعديل</button>
        <button class="btn sm outline" data-mtoggle="${esc(m.id)}">${m.is_active ? 'تعطيل' : 'تفعيل'}</button>
        <button class="btn sm danger" data-mdel="${esc(m.id)}">حذف</button>
      </div></div>`;
  view().innerHTML = `<div class="card"><h3>👥 الأعضاء والصلاحيات</h3>
      <div class="muted">الإدارة عربي فقط. الراعي وحده بلغته (हिन्दी/አማርኛ/اردو/Soomaali/বাংলا) في صلاحياته فقط: يطّلع على الحظيرة، يضيف المواليد طلبًا معلّقًا باعتماد المشرف أو المالك قبل دخول الأعداد والفلاتر، ويرسل ملاحظاته ورسائله. لا تعديل بهائم ولا حذف ولا إدارة ولا مالية ولا نسخ للراعي. الأعضاء على هذا الجهاز؛ المراسلة بين أجهزة تحتاج خادم حسابات ومزامنة.</div>
      <div class="li-sub" style="margin-top:6px">العضو الحالي: ${esc(cur.name)} (الإدارة بالعربية)</div>
      <div class="btn-row" style="margin-top:8px">
        <button class="btn sm" id="m_add">➕ إضافة عضو</button>
        ${cur.id !== 'owner' ? '<button class="btn sm outline" id="m_owner">الرجوع للمالك</button>' : ''}
        <button class="btn sm outline" data-go="#/messages">💬 مراسلة الأعضاء</button>
        ${cur.id === 'owner' ? '<button class="btn sm outline" id="m_owner_pin">🔐 رمز المالك</button>' : ''}
      </div></div>`
    + (list.length ? list.map(card).join('') : '<div class="center-empty">لا أعضاء بعد. أضف راعيًا أو مشرفًا؛ اللغة والصلاحيات الضيقة للراعي ثابتة.</div>');
  document.getElementById('m_add').addEventListener('click', () => {
    if (!localStorage.getItem('mrahi_owner_pin_hash')) { toast('ضع رمز المالك أولًا حتى لا يرجع الراعي مالكًا ويعتمد نفسه'); return; }
    memberModal(null);
  });
  const op = document.getElementById('m_owner_pin');
  if (op) op.addEventListener('click', async () => {
    const pin = await pinPrompt('رمز المالك الجديد (6 أرقام أو أكثر)');
    if (!pin) return;
    if (pin.trim().length < 6) { toast('رمز المالك 6 أرقام أو أكثر'); return; }
    localStorage.setItem('mrahi_owner_pin_hash', await pinHash(pin.trim()));
    if (typeof scheduleMirrorBackup === 'function') scheduleMirrorBackup();
    toast('تم حفظ رمز المالك');
  });
  const ow = document.getElementById('m_owner'); if (ow) ow.addEventListener('click', () => switchMember('owner'));
  view().querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => setHash(b.dataset.go)));
  view().querySelectorAll('[data-mswitch]').forEach(b => b.addEventListener('click', () => switchMember(b.dataset.mswitch)));
  view().querySelectorAll('[data-medit]').forEach(b => b.addEventListener('click', () => memberModal(list.find(x => x.id === b.dataset.medit))));
  view().querySelectorAll('[data-mtoggle]').forEach(b => b.addEventListener('click', () => {
    const tgt = loadMembers().find(x => x.id === b.dataset.mtoggle);
    if (cur.role !== 'owner' && tgt && tgt.role === 'supervisor') { toast('تعطيل المشرف للمالك فقط'); return; }
    const next = loadMembers().map(m => m.id === b.dataset.mtoggle ? Object.assign({}, m, { is_active: !m.is_active }) : m);
    saveMembers(next);
    if (currentMember().id === b.dataset.mtoggle && !next.find(m => m.id === b.dataset.mtoggle).is_active) switchMember('owner');
    else screenMembers();
  }));
  view().querySelectorAll('[data-mdel]').forEach(b => b.addEventListener('click', async () => {
    const tgt = loadMembers().find(x => x.id === b.dataset.mdel);
    if (cur.role !== 'owner' && tgt && tgt.role === 'supervisor') { toast('حذف المشرف للمالك فقط'); return; }
    if (!await confirm2('حذف هذا العضو نهائياً؟')) return;
    saveMembers(loadMembers().filter(m => m.id !== b.dataset.mdel));
    if (currentMember().id === b.dataset.mdel) switchMember('owner'); else screenMembers();
  }));
}
function memberModal(m) {
  const perms = (m && m.perms) || { view: true, add: false, edit: false, delete: false, admin: false };
  const chk = (k, label) => `<label style="display:block;margin:6px 0"><input type="checkbox" id="mb_p_${k}" ${perms[k] ? 'checked' : ''}> ${label}</label>`;
  openModal(m ? 'تعديل عضو' : 'إضافة عضو', `
    ${fInput('اسم العضو', 'mb_name', m && m.name)}
    <div class="field"><label>رمز الدخول بهذا العضو ${m && m.pin_hash ? '(اتركه فارغًا للإبقاء على الحالي)' : '(6 أرقام أو أكثر)'}</label><input class="input" id="mb_pin" type="password" inputmode="numeric" autocomplete="new-password"></div>
    <div class="muted" style="margin:6px 0">اللغة بحسب الدور: المشرف والإدارة بالعربية فقط، والراعي بلغته المختارة في اطلاع الحظيرة وإضافة مولود وملاحظاته ورسائله فقط. اردو من اليمين لليسار وغيرها من اليسار لليمين، وأسماء البهائم لا تُترجم.</div>
    <div class="field"><label>الدور</label><select id="mb_role">
      <option value="shepherd" ${!m || m.role === 'shepherd' ? 'selected' : ''}>راعي</option>
      <option value="supervisor" ${m && m.role === 'supervisor' ? 'selected' : ''}>مشرف</option></select></div>
    <div class="field"><label>لغة الراعي</label><select id="mb_lang">
      ${MrahiLogic.SHEPHERD_LANGS.map(x => `<option value="${x.k}" ${((m && m.lang) || 'bn') === x.k ? 'selected' : ''}>${x.label}</option>`).join('')}
    </select></div>
    <div class="li-sub">صلاحيات المشرف (الراعي ثابت: اطلاع الحظيرة + إضافة مولود باعتماد + ملاحظات ورسائل فقط)</div>
    ${chk('view', 'عرض')}${chk('add', 'إضافة')}${chk('edit', 'تعديل')}${chk('delete', 'حذف')}${chk('admin', 'إدارة')}
    <button class="btn" id="mb_save" style="margin-top:8px">حفظ العضو</button>`, () => {
    document.getElementById('mb_save').addEventListener('click', async () => {
      const name = val('mb_name').trim();
      if (!name) { toast('أدخل اسم العضو'); return; }
      let role = document.getElementById('mb_role').value;
      if (currentMember().role !== 'owner') {
        if (m && m.role === 'supervisor') { toast('تعديل المشرف للمالك فقط'); return; }
        role = 'shepherd';
      }
      const nextPerms = {};
      ['view', 'add', 'edit', 'delete', 'admin'].forEach(k => { nextPerms[k] = document.getElementById('mb_p_' + k).checked; });
      if (role === 'shepherd') { Object.assign(nextPerms, { view: true, add_newborn: true, notes: true, message: true, add: false, edit: false, delete: false, admin: false }); }
      if (role === 'supervisor') { nextPerms.add_newborn = !!nextPerms.add; nextPerms.notes = !!nextPerms.edit; nextPerms.message = true; }
      const pin = document.getElementById('mb_pin').value.trim();
      if (pin && m && currentMember().role !== 'owner') { toast('تغيير رمز عضو موجود للمالك فقط'); return; }
      if ((!m || !m.pin_hash) && pin.length < 6) { toast('ضع رمز دخول للعضو 6 أرقام أو أكثر حتى لا يدخل غيره باسمه'); return; }
      if (pin && pin.length < 6) { toast('رمز العضو 6 أرقام أو أكثر'); return; }
      const member = { id: m ? m.id : ('m' + Date.now().toString(36)), name, lang: role === 'shepherd' ? document.getElementById('mb_lang').value : 'ar', role, is_active: m ? m.is_active : true, perms: nextPerms, pin_hash: pin ? await pinHash(pin) : ((m && m.pin_hash) || '') };
      const list = loadMembers();
      saveMembers(m ? list.map(x => x.id === m.id ? member : x) : list.concat([member]));
      closeModal(); applyCurrentMember(); toast('تم حفظ العضو'); screenMembers();
    });
  });
}
function screenMessages() {
  const cur = currentMember();
  const others = [ownerMember()].concat(loadMembers().filter(m => m.is_active)).filter(m => m.id !== cur.id && (cur.role !== 'shepherd' || m.role === 'owner' || m.role === 'supervisor'));
  const nameOf = (id) => id === 'owner' ? 'المالك' : ((loadMembers().find(m => m.id === id) || {}).name || 'عضو محذوف');
  const msgs = loadMessages().filter(m => m.from_id === cur.id || m.to_id === cur.id);
  const bubble = (m) => `<div class="card" style="margin:8px 0;${m.from_id === cur.id ? 'background:#e8f5e9' : ''}">
      <div class="li-sub">${esc(nameOf(m.from_id))} ← ${esc(nameOf(m.to_id))} • ${esc(String(m.at || '').slice(0, 16).replace('T', ' '))}</div>
      <div data-no-texts="1">${esc(m.text)}</div>
      ${m.translated && m.translated !== m.text ? `<div class="li-sub" data-no-texts="1" style="margin-top:4px">🌐 ${esc(m.translated)}</div>` : ''}
      ${!m.was_translated && m.from_lang !== m.to_lang ? '<div class="li-sub">تعذّرت الترجمة الفورية، يظهر الأصل كما هو.</div>' : ''}
    </div>`;
  view().innerHTML = `<div class="card"><h3>💬 مراسلة الأعضاء</h3>
      <div class="muted">ترجمة فورية بين العربية ولغة الراعي (हिन्दी/አማርኛ/اردو/Soomaali/বাংলا) مع إظهار الأصل والترجمة دائماً، وأسماء البهائم لا تُترجم، وتُحفظ الرسائل وتدخل النسخ الاحتياطية. المراسلة على هذا الجهاز؛ بين أجهزة تحتاج خادم حسابات ومزامنة.</div>
      ${others.length ? `<div class="field" style="margin-top:8px"><label>إلى العضو</label><select id="msg_to">${others.map(m => `<option value="${esc(m.id)}">${esc(m.name)} (${m.role === 'shepherd' ? 'راعي' : m.role === 'supervisor' ? 'مشرف' : 'المالك'})</option>`).join('')}</select></div>
      <textarea class="input" id="msg_text" rows="3" style="width:100%" placeholder="اكتب رسالتك"></textarea>
      <button class="btn" id="msg_send" style="margin-top:8px">إرسال مع الترجمة الفورية</button>`
      : '<div class="center-empty">لا أعضاء آخرون مفعّلون. أضف عضواً من إدارة الأعضاء أولاً.</div>'}
    </div>` + (msgs.length ? msgs.slice().reverse().map(bubble).join('') : '<div class="center-empty">لا رسائل بعد.</div>');
  const send = document.getElementById('msg_send');
  if (send) send.addEventListener('click', () => {
    const toId = document.getElementById('msg_to').value;
    const text = document.getElementById('msg_text').value.trim();
    if (!text) { toast('اكتب الرسالة أولاً'); return; }
    const to = others.find(m => m.id === toId) || ownerMember();
    const fromLang = MrahiLogic.memberLang(cur), toLang = MrahiLogic.memberLang(to);
    const tr = MrahiLogic.translateUiText(text, TEXT_REGISTRY(), fromLang, toLang, loadTextOverrides(), loadBnTextOverrides());
    saveMessages(loadMessages().concat([{
      id: 'msg' + Date.now().toString(36), from_id: cur.id, to_id: to.id, text,
      translated: tr.translated ? tr.text : '', from_lang: fromLang, to_lang: toLang,
      was_translated: tr.translated, at: new Date().toISOString()
    }]));
    toast(tr.translated || fromLang === toLang ? 'أُرسلت الرسالة مع ترجمتها' : 'أُرسلت، وتعذّرت ترجمتها فبقي الأصل');
    screenMessages();
  });
}

function loadApprovals() { try { return MrahiLogic.normalizeApprovals(localStorage.getItem('mrahi_approval_requests') || '[]'); } catch (e) { return []; } }
function saveApprovals(list, act) { guardWrite(act || 'admin'); try { localStorage.setItem('mrahi_approval_requests', JSON.stringify(MrahiLogic.normalizeApprovals(list))); } catch (e) {} if (typeof scheduleMirrorBackup === 'function') scheduleMirrorBackup(); }
function screenApprovals() {
  const cur = currentMember();
  if (cur.role !== 'owner' && cur.role !== 'supervisor') { view().innerHTML = noPerm(); return; }
  const list = loadApprovals().filter(r => r.status === 'pending');
  const fieldAr = { type:'النوع', sex:'الجنس', birth:'تاريخ الميلاد', mother_id:'الأم', father_name:'الفحل', pen_id:'الحظيرة', code:'الرقم/الوسم', name:'الاسم', color:'اللون', purpose:'الغرض', tag_color:'لون الرقم', tag_shape:'شكل الرقم', tag_place:'مكان الرقم', code_date:'تاريخ الترقيم', source:'المصدر', status:'الحالة', idkind:'نوع المعرّف' };
  const diff = (r) => Object.keys(r.obj || {}).filter(k => !['client_token'].includes(k)).map(k => {
    const before = r.before && r.before[k] != null && r.before[k] !== '' ? r.before[k] : '—';
    const after = r.obj[k] != null && r.obj[k] !== '' ? r.obj[k] : '—';
    return String(before) === String(after) ? '' : `<div class="li-sub">${esc(fieldAr[k] || k)}: ${esc(String(before))} ← ${esc(String(after))}</div>`;
  }).filter(Boolean).join('') || '<div class="li-sub">لا فروق ظاهرة</div>';
  view().innerHTML = `<div class="card"><h3>✅ طلبات الاعتماد</h3>
      <div class="muted">طلبات الراعي مواليد فقط، ولا تدخل الأعداد والفلاتر قبل اعتماد المشرف أو المالك. أي طلب قديم ليس مولودًا لا يُعتمد.</div></div>`
    + (list.length ? list.map(r => `<div class="card" style="margin:8px 0">
        <div class="li-title">${MrahiLogic.isNewbornInsert(r.key, r.obj) && r.action === 'insert' ? 'إضافة مولود' : 'طلب قديم غير مسموح — ارفضه'} • من ${esc(r.member_name || '')}</div>
        <div class="li-sub">${esc(String(r.at || '').slice(0, 16).replace('T', ' '))}</div>
        <div style="white-space:pre-wrap;margin:6px 0">${esc(MrahiLogic.approvalDiffAr(r, (() => { const m = (C.animals || []).find(x => MrahiLogic.sameAnimalId(x.id, r.obj && r.obj.mother_id)); return m ? displayText(m) : '—'; })()))}</div>${diff(r)}
        <div class="btn-row" style="margin-top:6px">
          ${MrahiLogic.isNewbornInsert(r.key, r.obj) && r.action === 'insert' ? `<button class="btn sm" data-approve="${esc(r.id)}">قبول واعتماد</button>` : ''}
          <button class="btn sm danger" data-reject="${esc(r.id)}">رفض</button>
        </div></div>`).join('') : '<div class="center-empty">لا طلبات اعتماد معلقة.</div>');
  view().querySelectorAll('[data-approve]').forEach(b => b.addEventListener('click', async () => {
    // قيد مالك: تأكيد أول لعرض الفرق وتأكيد ثانٍ صريح قبل التطبيق، والإلغاء يبقي الجهاز كما هو
    const req = loadApprovals().find(r => r.id === b.dataset.approve && r.status === 'pending');
    if (!req) return;
    const mother = (C.animals || []).find(x => MrahiLogic.sameAnimalId(x.id, req.obj && req.obj.mother_id));
    const diffAr = MrahiLogic.approvalDiffAr(req, mother ? displayText(mother) : '—');
    if (!await confirm2(diffAr + '\n\nهذا تأكيد أول لعرض الفرق فقط — لم يُطبَّق شيء بعد. هل تتابع لاعتماد هذا المولود وحده؟',
      { title: 'التأكيد الأول — فرق الإضافة', okText: 'متابعة للاعتماد', danger: false })) {
      toast('أُلغي — بقي جهازك كما هو، ولم يُطبَّق شيء'); return;
    }
    if (!await confirm2('تأكيد ثانٍ صريح:\n' + diffAr + '\nسيُطبَّق هذا المولود وحده الآن على جهازك ويدخل الأعداد. الإلغاء يبقي جهازك كما هو.',
      { title: 'التأكيد الثاني — تطبيق هذه الإضافة فقط', okText: 'تطبيق هذه الإضافة فقط', danger: false })) {
      toast('أُلغي قبل التطبيق — بقي جهازك كما هو'); return;
    }
    const ok = await guard(async () => { await approveRequest(b.dataset.approve); });
    if (ok) { toast('تم الاعتماد والتطبيق بعد تأكيدين ✅'); await loadAll(); screenApprovals(); }
  }));
  view().querySelectorAll('[data-reject]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirm2('رفض هذا الطلب؟')) return;
    rejectRequest(b.dataset.reject); toast('رُفض الطلب'); screenApprovals();
  }));
}
function remapApprovalObj(obj, idMap) {
  const out = Object.assign({}, obj);
  Object.keys(out).forEach(k => { if (idMap[out[k]] != null) out[k] = idMap[out[k]]; });
  return out;
}
async function approveRequest(id) {
  const list = loadApprovals();
  const req = list.find(r => r.id === id && r.status === 'pending');
  if (!req) throw new Error('طلب الاعتماد غير موجود');
  if (req.action !== 'insert' || !MrahiLogic.isNewbornInsert(req.key, req.obj)) throw new Error('طلب قديم ليس مولودًا — الراعي يضيف المواليد فقط، ارفض هذا الطلب');
  const reqMother = (C.animals || []).find(a => MrahiLogic.sameAnimalId(a.id, req.obj.mother_id));
  if (!reqMother || reqMother.status !== 'present' || reqMother.sex !== 'female') throw new Error('أم المولود لم تعد موجودة في الحظيرة — راجع الطلب قبل الاعتماد');
  const idMap = {};
  list.filter(r => r.status === 'approved' && r.fake_id != null && r.applied_id != null).forEach(r => { idMap[r.fake_id] = r.applied_id; });
  const pendingFakes = new Set(list.filter(r => r.status === 'pending' && r.id !== id && r.fake_id != null).map(r => r.fake_id));
  if (pendingFakes.has(req.rec_id) || Object.values(req.obj || {}).some(v => pendingFakes.has(v))) throw new Error('اعتمد الطلب الأصلي أولًا (بهيمة/سجل لم يُعتمد بعد) ثم هذا الطلب التابع له');
  if (req.action === 'update' && req.before) {
    const cur = (C[req.key] || []).find(x => MrahiLogic.sameAnimalId(x.id, idMap[req.rec_id] != null ? idMap[req.rec_id] : req.rec_id));
    if (cur && Object.keys(req.obj || {}).some(k => String(cur[k] == null ? '' : cur[k]) !== String(req.before[k] == null ? '' : req.before[k]))) throw new Error('تغيّر السجل بعد طلب الراعي — راجع الفرق واطلب تعديلًا جديدًا حتى لا يطمس الاعتماد تعديلًا لاحقًا');
  }
  if (req.key === 'animals' && req.obj && String(req.obj.code || '').trim()) {
    const cand = Object.assign({}, req.action === 'update' ? ((C.animals || []).find(x => MrahiLogic.sameAnimalId(x.id, req.rec_id)) || {}) : {}, req.obj);
    if (codeColorBlocked([cand], req.action === 'update' ? req.rec_id : null)) throw new Error('تعارض رقم وشكل ولون عند الاعتماد — صحّح الترقيم أولًا');
  }
  _internalWrite++;
  try {
    let appliedId = req.rec_id;
    const reqObj = remapApprovalObj(req.obj, idMap);
    if (req.key === 'animals' && req.action === 'insert') {
      if (!('code_date' in reqObj) && String(reqObj.code || '').trim()) reqObj.code_date = String(req.at || '').slice(0, 10) || todayStr();
      if (!('joined_date' in reqObj) && reqObj.status === 'present' && reqObj.source && reqObj.source !== 'born') reqObj.joined_date = reqObj.buy_date || reqObj.gift_date || String(req.at || '').slice(0, 10) || todayStr();
    }
    const row = await dbInsert(req.key, reqObj); appliedId = row.id;
    await closeMotherMonitoringPregnancy(reqObj.mother_id);
    req.status = 'approved'; req.applied_id = appliedId; req.decided_by = currentMember().name; req.decided_at = new Date().toISOString();
    saveApprovals(list);
    notifyApprovalDecision(req, true); // رسالة عربية بالفرق للراعي، والتطبيق مرة واحدة (الحالة approved تمنع الإعادة)
  } finally { _internalWrite--; }
}
function notifyApprovalDecision(req, approved) {
  if (!req || !req.member_id || req.member_id === currentMember().id) return;
  const mother = (C.animals || []).find(x => MrahiLogic.sameAnimalId(x.id, req.obj && req.obj.mother_id));
  const text = (approved ? '✅ اعتُمد طلبك وطُبّق محلياً مرة واحدة.\n' : '❌ رُفض طلبك ولم يُطبَّق.\n')
    + MrahiLogic.approvalDiffAr(req, mother ? displayText(mother) : '—');
  const to = loadMembers().find(m => m.id === req.member_id);
  const toLang = to ? MrahiLogic.memberLang(to) : 'bn';
  const tr = MrahiLogic.translateUiText(text, TEXT_REGISTRY(), 'ar', toLang, loadTextOverrides(), loadBnTextOverrides());
  _internalWrite++;
  try {
    saveMessages(loadMessages().concat([{
      id: 'msg' + Date.now().toString(36) + Math.floor(Math.random() * 999), from_id: currentMember().id, to_id: req.member_id,
      text, translated: tr.translated ? tr.text : '', from_lang: 'ar', to_lang: toLang,
      was_translated: tr.translated, at: new Date().toISOString()
    }]));
  } finally { _internalWrite--; }
}

function rejectRequest(id) {
  const list = loadApprovals();
  const req = list.find(r => r.id === id);
  const fake = req && req.fake_id;
  list.forEach(r => {
    if (r.status !== 'pending') return;
    const refsFake = fake != null && (r.rec_id === fake || Object.values(r.obj || {}).includes(fake));
    if (r.id === id || refsFake) { r.status = 'rejected'; r.decided_by = currentMember().name; r.decided_at = new Date().toISOString(); }
  });
  saveApprovals(list);
  if (req) notifyApprovalDecision(req, false);
}

/* ===== تحديث بيانات الإنترنت — دلتا يدوية فقط (قرار مالك 2026-12-28) =====
   قاعدة الجهاز هي الأصل. الخيار مغلق افتراضياً، ولا نداء شبكة إلا
   بضغط «تحديث بيانات الإنترنت» يدوياً. لا مفتاح قاعدة بيانات في
   التطبيق مربوط بخدمة نسخة الإنترنت المنشورة على Neon:
   دخول Better Auth بجلسة JWT في الذاكرة فقط، رفع يدوي دلتا
   /sync/manual-update، اعتماد طلبات راعٍ، وتحديث جهاز فقط بإضافات
   معتمدة كل واحدة بتأكيدين. لا مفتاح قاعدة مخزناً هنا. إعدادات النت والمؤشر وسجل المطبَّق خاصة بالجهاز،
   لا تدخل النسخ الاحتياطية حتى لا يرجع المؤشر للخلف عند الاستعادة
   فيتكرر التطبيق؛ استعادة نسخة حقيقية تبقي النت مغلقاً كما هو. */
const SYNC_TABLES = Object.assign({}, TABLES, { notes: 'mrahi_notes', tips: 'mrahi_tips' });
function loadSyncSettings() {
  let norm;
  try { norm = MrahiLogic.normalizeSyncSettings(localStorage.getItem('mrahi_sync_settings') || '{}'); }
  catch (e) { norm = MrahiLogic.normalizeSyncSettings(null); }
  // العنوان مضمّن في البناء: لا حقل يدوي، وأي عنوان مخزن قديم يُتجاهل
  if (window.MRAH_API_BASE) norm.baseUrl = window.MRAH_API_BASE;
  return norm;
}
function saveSyncSettings(next) {
  guardWrite('admin');
  const norm = MrahiLogic.normalizeSyncSettings(next);
  if (!norm.deviceId) norm.deviceId = 'dev-' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  try { localStorage.setItem('mrahi_sync_settings', JSON.stringify(norm)); } catch (e) {}
  return norm;
}
function loadSyncApplied() {
  try { const a = JSON.parse(localStorage.getItem('mrahi_sync_applied') || '[]'); return Array.isArray(a) ? a.slice(-5000) : []; }
  catch (e) { return []; }
}
function saveSyncApplied(list) {
  try { localStorage.setItem('mrahi_sync_applied', JSON.stringify(list.slice(-5000))); } catch (e) {}
}
function syncCollections() {
  const cols = {};
  MrahiLogic.SYNC_ENTITIES.forEach(k => { cols[k] = C[k] || []; });
  cols.messages = loadMessages();
  cols.approvals = loadApprovals();
  return cols;
}
// خدمة نسخة الإنترنت المنشورة (Neon Function + Better Auth):
// دخول بريد/كلمة مرور ← جلسة ← JWT في الذاكرة فقط، بلا مفتاح قاعدة.
let _liveJwt = '';
let _liveRefresh = '';
let _liveAccessExpiresAt = 0;
let _liveMe = null;
let _sessionRefreshPromise = null;
let _liveInbox = null;
let _liveApprovals = [];
let _liveDeviceUpdates = [];
let _liveAdsConfig = null;
function liveDeviceUuid() {
  const s = loadSyncSettings();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s.deviceId)) return s.deviceId;
  const id = MrahiLogic.deterministicUuid('device:' + (s.deviceId || 'hlaly') + ':' + Date.now());
  saveSyncSettings(Object.assign({}, s, { deviceId: id }));
  return id;
}
function randomUuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return MrahiLogic.deterministicUuid('rand:' + Date.now() + ':' + Math.random());
}
async function httpJson(method, url, body, headers) {
  const P = window.Capacitor && window.Capacitor.Plugins;
  const hdrs = Object.assign({ 'Content-Type': 'application/json' }, headers || {});
  if (P && P.CapacitorHttp) {
    // جسم JSON نصي صريح: لا تحويل كائنات متداخلة في الجسر الأصلي يغيّر
    // الأنواع (بوليان/مصفوفات العمليات) فيرفض الخادم أول تحديث يدوي
    const payload = body ? JSON.stringify(body) : undefined;
    const r = method === 'GET' ? await P.CapacitorHttp.get({ url, headers: hdrs })
      : method === 'PATCH' ? await P.CapacitorHttp.patch({ url, headers: hdrs, data: payload, dataType: 'json' })
      : await P.CapacitorHttp.post({ url, headers: hdrs, data: payload, dataType: 'json' });
    const data = typeof r.data === 'string' ? JSON.parse(r.data || '{}') : (r.data || {});
    if (r.status >= 400) { const e = new Error(data.message || data.error || ('رد الخادم ' + r.status)); e.status = r.status; e.data = data; throw e; }
    return { data, headers: r.headers || {} };
  }
  const resp = await fetch(url, { method, headers: hdrs, credentials: 'include',
    body: body ? JSON.stringify(body) : undefined });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) { const e = new Error(data.message || data.error || ('رد الخادم ' + resp.status)); e.status = resp.status; e.data = data; throw e; }
  return { data, headers: {} };
}
/* تسجيل سهل بجوال وكلمة مرور فقط — بلا بريد وبلا رمز بريد (1.0.365).
   افتراضات العقود المتوقعة من API (موثقة في DEVELOPER.md، لا live-api هنا):
   POST /register/owner {phone,password,name?}
     -> {token, member:{client_number:'101…',role:'owner'}, recovery_code}
   POST /auth/login {phone,password} -> {token, member}
   POST /auth/recover {phone,recovery_code,new_password}
     -> {token, member, recovery_code:<جديد يُعرض مرة واحدة>}
   POST /auth/register-shepherd {subscription_number,username,password,lang}
     -> طلب راعٍ معلّق بانتظار اعتماد المالك/المشرف (لا دعوة ولا بريد)
   دخول الراعي بعد الاعتماد: POST /auth/login {username,password} فقط
   GET /member-requests (Bearer مالك/مشرف) -> {member_requests:[...]}
   POST /member-requests/:id/approve|reject (Bearer مالك/مشرف)
   GET /members -> {members:[...]}؛ POST /members/:id/stop|reactivate
   للراعي المعتمد: GET /animals و/pens (مرآة عميله فقط)،
   POST /approvals/newborn و/notes و/messages — بلا تعديل/حذف/إدارة.
   GET /me (Bearer) -> {member}
   حماية المحاولات خادمية: 429 مع retry_after؛ والواجهة تعرضها عربياً
   وتضيف تهدئة محلية بعد تكرار الفشل. التوكن ورمز الاسترجاع بالذاكرة
   فقط؛ يُحفظ محلياً رقم الاشتراك والدور والجوال للعرض أعلى الشاشة. */
let _recoveryCodeOnce = '';
let _acctMode = 'owner'; // اختيار واضح في شاشة التسجيل: مالك / راعٍ
let _acctModeTouched = false;
let _shepherdPendingMsg = null; // رسالة انتظار الاعتماد بعد إرسال طلب الراعي
let _liveMemberRequests = [];
let _liveShepherdMembers = [];
let _memberAdminLoaded = false;
let _memberAdminStale = true; // يُحدَّث عند فتح الشاشة (render يعلّمه)
let _shepherdMirror = null;
let _shepherdMirrorStale = true;
let _memberAdminError = '';
let _shepherdMirrorError = '';
let _shepherdUsername = '';
let _shepherdMotherPool = [];
function storedLiveMember() {
  try { const m = JSON.parse(localStorage.getItem('mrahi_live_member') || 'null');
    if (!m) return null;
    // ترحيل 1.0.371: نسخ سابقة حفظت المعرف الداخلي HL-... كرقم اشتراك.
    // يُحذف من العرض فوراً ويبقى الجوال لتسجيل دخول واحد يعرض الرقم
    // البسيط (101 للمالك الأول) من الخادم؛ الحساب والبيانات لا يُمسان.
    // الراعي قد لا يملك رقم اشتراك خاصاً (رقم المالك لعميله)؛ يكفي دوره واسمه
    if ((m.role === 'shepherd' || m.role === 'supervisor') && (m.username || m.phone)) return m;
    if (!/^[0-9]+$/.test(String(m.client_number || '')) || Number(m.client_number) < 101) {
      try { localStorage.setItem('mrahi_live_member', JSON.stringify({ phone: m.phone || '', role: m.role || '' })); } catch (e) {}
      return null;
    }
    return m; } catch (e) { return null; }
}
function storedLivePhone() {
  try { return (JSON.parse(localStorage.getItem('mrahi_live_member') || 'null') || {}).phone || ''; } catch (e) { return ''; }
}
function storeLiveMember(member, phone) {
  if (!member || (!member.client_number && !member.role)) return;
  try { localStorage.setItem('mrahi_live_member', JSON.stringify({
    client_number: String(member.client_number || ''), role: String(member.role || ''),
    lang: String(member.lang || ''), username: String(member.username || phone || ''),
    internet_control_enabled: member.internet_control_enabled === true,
    phone: phone || (storedLiveMember() || {}).phone || '' })); } catch (e) {}
}
// وضع الراعي أونلاين فقط (قرار مالك 2026-12-29): لا قاعدة حلال محلية
// ولا مرآة محفوظة ولا نسخ ولا كاش بيانات على جهازه؛ يقرأ من النت كل
// مرة، والجلسة فقط محفوظة للدخول. عند دخوله تُمسح أي بيانات حلال
// محلية سابقة (جداول IndexedDB ومفاتيح localStorage وكاش الذاكرة)،
// ولا يُمس ملف النسخة الاحتياطية الخارجي الذي اختاره المالك.
async function wipeShepherdLocalData() {
  clearTimeout(_mirrorTimer); clearTimeout(_backupReminderTimer);
  _shepherdMirror = null; _shepherdMotherPool = [];
  Object.keys(C).forEach(k => { if (Array.isArray(C[k])) C[k] = []; });
  _relCache = null;
  MrahiLogic.SHEPHERD_WIPE_KEYS.forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
  try {
    const s = loadSyncSettings();
    saveSyncSettings(Object.assign({}, s, { enabled: true, lastCursor: '', lastSyncAt: '' }));
  } catch (e) {}
  if (sb) {
    for (const store of MrahiLogic.SHEPHERD_WIPE_STORES) {
      try { await sb.from(store).delete(); } catch (e) {}
    }
  }
}
function pendingSyncCount() {
  try {
    const settings = loadSyncSettings();
    return MrahiLogic.buildLiveOperations({ animals: C.animals || [], pens: allPens(),
      pensUpdatedAt: settings.lastCursor || new Date().toISOString(), cursor: settings.lastCursor }).operations.length;
  } catch (e) { return 0; }
}
function inboxCount() {
  const notes = (_liveInbox && _liveInbox.notes || []).length;
  const msgs = (_liveInbox && _liveInbox.messages || []).length;
  return _liveApprovals.length + _liveDeviceUpdates.length + _liveMemberRequests.length + notes + msgs;
}
// مؤشر حالة النت (قرار مالك 2026-12-29): يعرف من نظرة واحدة أنه مربوط،
// ورقم اشتراكه، وآخر تحديث يدوي، والمعلّق، ووارد الراعي بعدده.
function subscriptionBannerHtml() {
  const m = _liveMe && _liveMe.client_number ? _liveMe : storedLiveMember();
  const settings = loadSyncSettings();
  if (!m && !settings.enabled) return '';
  const online = navigator.onLine !== false;
  const hasSession = !!(_liveJwt || _liveRefresh);
  const linked = !!(settings.enabled && hasSession && online);
  const last = settings.lastSyncAt ? settings.lastSyncAt.slice(0, 16).replace('T', ' ') : 'لا يوجد بعد';
  const inbox = inboxCount();
  return `<div class="card click" data-go="#/sync" data-no-texts="1" style="background:${linked ? '#e8f5e9' : '#fff8e1'};border:1px solid ${linked ? 'var(--green)' : '#e0a800'};padding:10px 14px">
    <div class="li-title">${linked ? '🟢 أنت الآن متصل بالإنترنت' : hasSession ? '🟡 غير متصل الآن — جلستك محفوظة' : '🟡 غير متصل الآن'}${m ? (m.client_number ? ` • رقم الاشتراك: <span dir="ltr">${esc(m.client_number)}</span>` : ` • <span dir="auto">${esc(m.username || '')}</span>`) + ` • ${esc(MrahiLogic.liveRoleAr(m.role))}` : ' • سجّل الدخول مرة واحدة وستبقى جلستك'}</div>
    <div class="li-sub">آخر تحديث يدوي: ${esc(last)} • تغييرات معلّقة: ${pendingSyncCount()} • وارد الراعي: ${inbox}${inbox ? ' 🔔' : ''}</div></div>`;
}
// إشعار صوتي لوارد الراعي: فحص كل دقيقة والتطبيق مفتوح ومربوط، بلا تكرار
// (معرّفات مرئية محفوظة)، وصوت داخل التطبيق + إشعار جهاز. إشعار والتطبيق
// مغلق تماماً يحتاج خدمة دفع (FCM) لم تُفعَّل بعد — لا ادعاء بغير ذلك.
let _inboxTimer = null;
function beepAlert() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = beepAlert._ctx || (beepAlert._ctx = new AC());
    if (ctx.state === 'suspended') ctx.resume();
    [880, 1174].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.type = 'sine';
      g.gain.setValueAtTime(0.18, ctx.currentTime + i * 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.22 + 0.2);
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.22); o.stop(ctx.currentTime + i * 0.22 + 0.22);
    });
    if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
  } catch (e) {}
}
async function deviceNotify(title, body) {
  try {
    const P = notifPlugin(); if (!P || !(await notifPermissionGranted())) return;
    await P.schedule({ notifications: [{ id: 900000001 + Math.floor(Math.random() * 900000),
      title, body, schedule: { at: new Date(Date.now() + 1000) } }] });
  } catch (e) {}
}
async function checkInboxAlerts() {
  if (!internetVersionVisible()) return; // مخفية: لا فحص وارد ولا إشعارات خلفية
  if (_liveMe && _liveMe.role === 'shepherd') return; // وارد المالك لا يُجلب ولا يُحفظ عند الراعي
  const settings = loadSyncSettings();
  if (!settings.enabled) return;
  await ensureLiveSession();
  if (!_liveJwt) return;
  try {
    const [approvals, updates, inbox, memberReqs] = await Promise.all([
      hlalyApi.request(settings, 'GET', '/approvals').catch(() => null),
      hlalyApi.request(settings, 'GET', '/device-updates').catch(() => null),
      hlalyApi.request(settings, 'GET', '/inbox').catch(() => null),
      hlalyApi.request(settings, 'GET', '/member-requests').catch(() => null),
    ]);
    const items = [];
    if (approvals) { _liveApprovals = (approvals.approvals || []).filter(a => a.status === 'pending');
      _liveApprovals.forEach(a => items.push(['approval:' + a.id, 'طلب إضافة من الراعي بانتظار اعتمادك'])); }
    if (updates) { _liveDeviceUpdates = updates.device_updates || [];
      _liveDeviceUpdates.forEach(u => items.push(['update:' + u.id, 'إضافة معتمدة بانتظار تأكيدك'])); }
    if (memberReqs) { _liveMemberRequests = MrahiLogic.normalizeMemberRequests(memberReqs);
      _liveMemberRequests.forEach(r => items.push(['member_request:' + r.id, 'طلب انضمام راعٍ بانتظار اعتمادك'])); }
    if (inbox) { _liveInbox = inbox;
      (inbox.notes || []).forEach(n => items.push(['note:' + n.id, 'ملاحظة جديدة من الراعي']));
      (inbox.messages || []).forEach(m => items.push(['msg:' + m.id, 'رسالة جديدة من الراعي'])); }
    let seen = [];
    try { seen = JSON.parse(localStorage.getItem('mrahi_seen_inbox') || '[]'); } catch (e) {}
    const fresh = items.filter(([id]) => !seen.includes(id));
    if (fresh.length) {
      beepAlert();
      toast('🔔 ' + fresh[0][1] + (fresh.length > 1 ? ' (+' + (fresh.length - 1) + ' أخرى)' : ''), 7000);
      deviceNotify('حلالي — وارد الراعي', fresh[0][1]);
      try { localStorage.setItem('mrahi_seen_inbox', JSON.stringify(seen.concat(fresh.map(f => f[0])).slice(-500))); } catch (e) {}
      const route = parseHash().name;
      if (route === 'home' || route === 'sync') render();
    }
  } catch (e) { /* فحص خلفي صامت؛ الخطأ يظهر عند ضغط التحديث اليدوي */ }
}
function stopInboxWatch() {
  if (_inboxTimer) { clearInterval(_inboxTimer); _inboxTimer = null; }
}
function startInboxWatch() {
  if (!internetVersionVisible()) return;
  if (_inboxTimer) return;
  _inboxTimer = setInterval(checkInboxAlerts, 60000);
  checkInboxAlerts();
}
function enableInternetForAccount() {
  // ضغط زر حساب صريح = تفعيل محلي للاتصال بالخدمة المضمّنة فقط؛
  // لا يرفع أي بيانات حلال — الرفع يبقى بزر التحديث اليدوي وحده.
  const cur = loadSyncSettings();
  _internalWrite++;
  try { return saveSyncSettings(Object.assign({}, cur, { enabled: true, baseUrl: window.MRAH_API_BASE || cur.baseUrl })); }
  finally { _internalWrite--; }
}
// تهدئة محلية بعد فشل متكرر (الخادم يبقى السلطة بـ429)
function authGuardCheck() {
  try {
    const g = JSON.parse(localStorage.getItem('mrahi_auth_guard') || '{}');
    if (g.until && Date.now() < g.until) {
      throw new Error('محاولات فاشلة متكررة — انتظر ' + Math.ceil((g.until - Date.now()) / 1000) + ' ثانية ثم حاول');
    }
  } catch (e) { if (e && /انتظر/.test(e.message)) throw e; }
}
function authGuardFail() {
  try {
    const g = JSON.parse(localStorage.getItem('mrahi_auth_guard') || '{}');
    const count = (g.count || 0) + 1;
    const until = count >= 5 ? Date.now() + 60000 : 0;
    localStorage.setItem('mrahi_auth_guard', JSON.stringify({ count: until ? 0 : count, until }));
  } catch (e) {}
}
function authGuardOk() { try { localStorage.removeItem('mrahi_auth_guard'); } catch (e) {} }
function authFailAr(e) {
  return MrahiLogic.authErrorAr(e && e.status, e && e.data, e && e.message);
}
// جلسة ثابتة: تُحفظ على الجهاز فقط (لا نسخ احتياطية) وتُستعاد عند كل
// فتح؛ access ساعة وrefresh دوّار ٩٠ يوماً يُجدَّد صامتاً، فلا طلب دخول
// كل مرة إلا خروج صريح أو إيقاف أو انتهاء أمني. انقطاع النت لا يفقدها.
function persistLiveSession() {
  try {
    if (!_liveJwt && !_liveRefresh) { localStorage.removeItem('mrahi_live_session'); return; }
    localStorage.setItem('mrahi_live_session', JSON.stringify({
      access_token: _liveJwt, refresh_token: _liveRefresh,
      access_expires_at: _liveAccessExpiresAt,
      member: _liveMe ? { client_number: _liveMe.client_number || '', role: _liveMe.role || '',
        username: _liveMe.username || '', lang: _liveMe.lang || '',
        internet_control_enabled: _liveMe.internet_control_enabled === true } : null }));
  } catch (e) {}
}
function clearLiveSession() {
  _liveJwt = ''; _liveRefresh = ''; _liveAccessExpiresAt = 0; _liveMe = null;
  try { localStorage.removeItem('mrahi_live_session'); } catch (e) {}
}
function restoreLiveSession() {
  try {
    const sess = MrahiLogic.normalizeLiveSession(localStorage.getItem('mrahi_live_session'));
    if (!sess) return false;
    _liveJwt = sess.access_token; _liveRefresh = sess.refresh_token;
    _liveAccessExpiresAt = sess.access_expires_at;
    const stored = storedLiveMember();
    _liveMe = (sess.member && (sess.member.client_number || sess.member.role)) ? sess.member : stored;
    if (_liveMe) { syncLocalMemberFromLive(_liveMe); refreshHeaderMenus(); }
    return true;
  } catch (e) { return false; }
}
async function refreshLiveSession() {
  // جلسة محفوظة تُفحص مرة لمعرفة هل فتح مالك النظام التحكم برقم الاشتراك؛
  // بلا جلسة لا فحص ولا تحكم، والمخفية بلا وارد أو مزامنة خلفية.
  if (_sessionRefreshPromise) return _sessionRefreshPromise;
  if (!_liveRefresh) return false;
  _sessionRefreshPromise = (async () => {
    const settings = loadSyncSettings();
    const base = hlalyApi.base(settings);
    if (!base) return false;
    try {
      const r = await httpJson('POST', base + '/auth/refresh', { refresh_token: _liveRefresh }, {});
      const token = MrahiLogic.extractAuthToken(r.data);
      const refresh = MrahiLogic.extractRefreshToken(r.data);
      if (!token) return false;
      _liveJwt = token; if (refresh) _liveRefresh = refresh;
      _liveAccessExpiresAt = Date.now() + (Number(r.data.expires_in) || 3600) * 1000;
      const member = MrahiLogic.normalizeLiveMember(r.data);
      if (member && (member.client_number || member.role)) { _liveMe = member; storeLiveMember(member); }
      persistLiveSession();
      if (!internetControlAllowed()) {
        try { localStorage.setItem('mrahi_internet_version_visible', '0'); } catch (e) {}
        stopInboxWatch(); applyCurrentMember(); buildNav(); refreshHeaderMenus();
        return true;
      }
      if (_liveMe && internetVersionVisible()) { syncLocalMemberFromLive(_liveMe); refreshHeaderMenus(); startInboxWatch(); }
      else { applyCurrentMember(); buildNav(); refreshHeaderMenus(); }
      return true;
    } catch (e) {
      // إيقاف/انتهاء أمني فقط ينهي الجلسة؛ انقطاع النت يبقيها محفوظة
      if (e && (e.status === 401 || e.status === 403)) {
        clearLiveSession();
        try { localStorage.removeItem('mrahi_live_member'); } catch (x) {}
      }
      return false;
    } finally { _sessionRefreshPromise = null; }
  })();
  return _sessionRefreshPromise;
}
async function ensureLiveSession() {
  const sess = { access_token: _liveJwt, refresh_token: _liveRefresh, access_expires_at: _liveAccessExpiresAt };
  if (MrahiLogic.liveSessionNeedsRefresh(sess)) await refreshLiveSession();
  return !!_liveJwt;
}
let _connListenersBound = false;
function bindConnectionListeners() {
  if (_connListenersBound) return; _connListenersBound = true;
  window.addEventListener('online', async () => { if (internetVersionVisible()) await ensureLiveSession(); render(); });
  window.addEventListener('offline', () => render());
}
const hlalyApi = {
  base(settings) { return window.MRAH_API_BASE || (settings && settings.baseUrl) || ''; },
  async accountCall(path, body) {
    authGuardCheck();
    enableInternetForAccount();
    const base = this.base(loadSyncSettings());
    if (!base) throw new Error('خدمة الإنترنت غير مضمّنة في هذه النسخة');
    try {
      const r = await httpJson('POST', base + path, body, {});
      authGuardOk();
      return r.data;
    } catch (e) { authGuardFail(); throw new Error(authFailAr(e)); }
  },
  adoptAccount(data, phone) {
    const token = MrahiLogic.extractAuthToken(data);
    if (token) _liveJwt = token;
    const refresh = MrahiLogic.extractRefreshToken(data);
    if (refresh) _liveRefresh = refresh;
    _liveAccessExpiresAt = Date.now() + (Number(data && data.expires_in) || 3600) * 1000;
    const statusErr = MrahiLogic.memberStatusErrorAr(data);
    if (statusErr) throw new Error(statusErr);
    _liveMe = MrahiLogic.normalizeLiveMember(data);
    if (!_liveMe || (!_liveMe.client_number && !_liveMe.role)) throw new Error('تم الطلب لكن لم يصل رقم الاشتراك — سجّل الدخول بجوالك');
    storeLiveMember(_liveMe, MrahiLogic.normalizePhone(phone));
    persistLiveSession();
    if (typeof syncLocalMemberFromLive === 'function') syncLocalMemberFromLive(_liveMe);
    if (typeof refreshHeaderMenus === 'function') refreshHeaderMenus();
    startInboxWatch();
    const rc = MrahiLogic.extractRecoveryCode(data);
    if (rc) _recoveryCodeOnce = rc; // يُعرض مرة واحدة ولا يُحفظ
    return _liveMe;
  },
  async registerOwner(name, phone, password) {
    const data = await this.accountCall('/register/owner',
      { phone: MrahiLogic.normalizePhone(phone), password, name: name || undefined });
    return this.adoptAccount(data, phone);
  },
  async login(phone, password) {
    const data = await this.accountCall('/auth/login',
      { phone: MrahiLogic.normalizePhone(phone), password });
    return this.adoptAccount(data, phone);
  },
  async recover(phone, recoveryCode, newPassword) {
    const data = await this.accountCall('/auth/recover',
      { phone: MrahiLogic.normalizePhone(phone), recovery_code: String(recoveryCode).trim(), new_password: newPassword });
    return this.adoptAccount(data, phone);
  },
  // أول مرة فقط: رقم اشتراك المالك + اسم مستخدم (اسم أو جوال) + كلمة
  // مرور ٤ خانات + لغة؛ يُرسل طلباً معلّقاً ولا يُسجَّل دخولاً تلقائياً.
  async registerShepherd(subscriptionNumber, username, password, lang) {
    const built = MrahiLogic.shepherdRegisterPayload({ subscriptionNumber, username, password, lang });
    if (!built.ok) throw new Error(built.error_ar);
    return this.accountCall('/auth/register-shepherd', built.body);
  },
  // الدخول بعد الاعتماد باسم المستخدم وكلمة المرور فقط، بلا رقم اشتراك
  async loginShepherd(username, password) {
    const built = MrahiLogic.shepherdLoginPayload(username, password);
    if (!built.ok) throw new Error(built.error_ar);
    const data = await this.accountCall('/auth/login', built.body);
    const member = this.adoptAccount(data, built.body.username);
    // أونلاين فقط: عند دخول الراعي تُمسح أي بيانات حلال محلية سابقة،
    // وتبقى جلسته فقط للدخول، ويقرأ من النت كل مرة.
    if (member.role === 'shepherd') await wipeShepherdLocalData();
    return member;
  },
  async signOut() {
    const refresh = _liveRefresh;
    clearLiveSession();
    _recoveryCodeOnce = ''; _shepherdMirror = null; _liveMemberRequests = []; _liveShepherdMembers = []; _memberAdminLoaded = false;
    try { localStorage.removeItem('mrahi_live_member'); } catch (e) {}
    if (refresh) {
      try { await httpJson('POST', this.base(loadSyncSettings()) + '/auth/logout', { refresh_token: refresh }, {}); } catch (e) {}
    }
  },
  async request(settings, method, path, body) {
    if (!settings.enabled) throw new Error('خيار الإنترنت مغلق — فعّله أولاً، ولن يُرسل شيء قبل ذلك');
    await ensureLiveSession();
    if (!_liveJwt) throw new Error('سجّل الدخول مرة واحدة وستبقى جلستك محفوظة');
    const base = this.base(settings);
    if (!base) throw new Error('خدمة الإنترنت غير مضمّنة في هذه النسخة');
    try {
      const r = await httpJson(method, base + path, body, { Authorization: 'Bearer ' + _liveJwt });
      return r.data;
    } catch (e) {
      // انتهاء access أثناء العمل: تجديد صامت مرة وإعادة الطلب نفسه
      if (e && e.status === 401 && _liveRefresh && await refreshLiveSession()) {
        try {
          const r2 = await httpJson(method, base + path, body, { Authorization: 'Bearer ' + _liveJwt });
          return r2.data;
        } catch (e2) { throw new Error(authFailAr(e2)); }
      }
      throw new Error(authFailAr(e));
    }
  },
  // للمالك/المشرف: طلبات انضمام الرعاة والرعاة الحاليون (إدارة عربي فقط)
  async refreshMemberAdmin() {
    const settings = loadSyncSettings();
    const [reqs, members] = await Promise.all([
      this.request(settings, 'GET', '/member-requests'),
      this.request(settings, 'GET', '/members').catch(() => null),
    ]);
    _liveMemberRequests = MrahiLogic.normalizeMemberRequests(reqs);
    _liveShepherdMembers = MrahiLogic.normalizeShepherdMembers(members || reqs);
    _memberAdminLoaded = true;
    return { requests: _liveMemberRequests, members: _liveShepherdMembers };
  },
  async reviewMemberRequest(id, approve) {
    const settings = loadSyncSettings();
    await this.request(settings, 'POST',
      '/member-requests/' + encodeURIComponent(id) + (approve ? '/approve' : '/reject'), {});
    _liveMemberRequests = _liveMemberRequests.filter(r => r.id !== String(id));
    await this.refreshMemberAdmin().catch(() => {});
  },
  async setShepherdStopped(id, stop) {
    const settings = loadSyncSettings();
    await this.request(settings, 'POST',
      '/members/' + encodeURIComponent(id) + (stop ? '/stop' : '/reactivate'), {});
    await this.refreshMemberAdmin().catch(() => {});
  },
  // للراعي المعتمد: مرآة حلال عميله فقط + نماذج بسيطة، بلا تعديل/حذف/إدارة
  async refreshShepherdMirror() {
    // أونلاين فقط: بلا نت لا مرآة ولا بيانات، ولا يُعرض كاش سابق
    if (navigator.onLine === false) { _shepherdMirror = null; throw new Error('offline'); }
    const settings = loadSyncSettings();
    const [animals, pens] = await Promise.all([
      this.request(settings, 'GET', '/animals'),
      this.request(settings, 'GET', '/pens').catch(() => ({ pens: [] })),
    ]);
    _shepherdMirror = MrahiLogic.mirrorSummary(animals, pens);
    return _shepherdMirror;
  },
  async shepherdNewborn(payload) {
    return this.request(loadSyncSettings(), 'POST', '/approvals/newborn',
      { payload, client_mutation_id: 'nb-' + randomUuid() });
  },
  async shepherdNote(text) {
    return this.request(loadSyncSettings(), 'POST', '/notes',
      { text: String(text), client_mutation_id: 'note-' + randomUuid() });
  },
  async shepherdMessage(text) {
    return this.request(loadSyncSettings(), 'POST', '/messages',
      { text: String(text), client_mutation_id: 'msg-' + randomUuid() });
  },
};
let _stagedSync = null;
async function runManualSync() {
  const settings = loadSyncSettings();
  if (!settings.enabled) throw new Error('خيار الإنترنت مغلق افتراضياً — فعّله أولاً، ولن يُرسل شيء قبل ذلك');
  await ensureLiveSession();
  if (!_liveJwt) throw new Error('سجّل الدخول مرة واحدة وستبقى جلستك محفوظة');
  // المالك وحده يشغّل خيار النت خادمياً؛ التشغيل وحده لا يرفع شيئاً
  const me = await hlalyApi.request(settings, 'GET', '/me');
  _liveMe = MrahiLogic.normalizeLiveMember(me) || me.member; storeLiveMember(_liveMe);
  if (_liveMe.role === 'owner' && !_liveMe.internet_enabled) {
    await hlalyApi.request(settings, 'PATCH', '/settings/internet', { internet_enabled: true });
  }
  let uploaded = 0, duplicates = 0;
  if (_liveMe.role === 'owner' || _liveMe.role === 'supervisor') {
    // رفع يدوي دلتا عمليات بهائم/حظائر متغيرة فقط — لا snapshot ولا تنزيل
    const built = MrahiLogic.buildLiveOperations({
      animals: C.animals || [], pens: allPens(),
      pensUpdatedAt: settings.lastCursor || new Date().toISOString(),
      cursor: settings.lastCursor,
    });
    const ops = built.operations;
    // دفعات بعدد وحجم معاً وتقدم ظاهر ١/عدد؛ إعادة محاولة بنفس batch_id
    // والعمليات نفسها فلا تكرار، والمؤشر لا يتقدم إلا بعد نجاح الكل
    const chunks = ops.length ? MrahiLogic.chunkLiveOperations(ops, 100, 120000) : [[]];
    for (let ci = 0; ci < chunks.length; ci++) {
      toast('انتظر لحظات… جارٍ رفع التغييرات ' + (ci + 1) + '/' + chunks.length
        + ' (' + ops.length + ' تغييراً)');
      const batchId = randomUuid();
      let lastErr = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const r = await hlalyApi.request(settings, 'POST', '/sync/manual-update', {
            manual: true, batch_id: batchId, device_id: liveDeviceUuid(), operations: chunks[ci],
            device_update_ids: ci === chunks.length - 1
              ? loadSyncApplied().filter(id => id.startsWith('uploaded:')).map(id => id.slice(9)) : [],
          });
          uploaded += r.uploaded || 0; duplicates += r.duplicates || 0;
          lastErr = null; break;
        } catch (e) {
          lastErr = e;
          // خطأ بيانات ٤٠٠ لا يُعاد؛ انقطاع/خدمة مشغولة يُعاد بنفس الدفعة
          if (/غير صالحة|ممنوع|مغلق|سجّل الدخول/.test(String(e && e.message || ''))) break;
          if (attempt < 2) await new Promise(res => setTimeout(res, 1500));
        }
      }
      if (lastErr) {
        throw new Error('توقف التحديث عند الدفعة ' + (ci + 1) + '/' + chunks.length
          + ' — رُفع قبلها ' + uploaded + ' تغييراً، والمؤشر لم يتقدم فإعادة الضغط آمنة بلا تكرار. السبب: '
          + ((lastErr && lastErr.message) || lastErr));
      }
    }
    settings.lastCursor = built.nextCursor;
    settings.lastSyncAt = new Date().toISOString();
    saveSyncSettings(settings);
    const approvals = await hlalyApi.request(settings, 'GET', '/approvals');
    _liveApprovals = (approvals.approvals || []).filter(a => a.status === 'pending');
    const updates = await hlalyApi.request(settings, 'GET', '/device-updates');
    _liveDeviceUpdates = updates.device_updates || [];
  }
  const inbox = await hlalyApi.request(settings, 'GET', '/inbox');
  _liveInbox = inbox;
  _liveAdsConfig = await hlalyApi.request(settings, 'GET', '/ads/config').catch(() => null);
  _stagedSync = { uploaded, duplicates };
  return _stagedSync;
}
// إرسال الراعي يدوياً: طلبات مولود معلقة وملاحظات ورسائل — لا بهائم
async function shepherdSendToOwner() {
  const settings = loadSyncSettings();
  if (!settings.enabled) throw new Error('خيار الإنترنت مغلق — فعّله المالك أولاً');
  await ensureLiveSession();
  if (!_liveJwt) throw new Error('سجّل الدخول مرة واحدة وستبقى جلستك محفوظة');
  const me = await hlalyApi.request(settings, 'GET', '/me');
  _liveMe = MrahiLogic.normalizeLiveMember(me) || me.member; storeLiveMember(_liveMe);
  let sent = 0;
  for (const req of loadApprovals().filter(r => r.status === 'pending')) {
    const mother = (C.animals || []).find(a => MrahiLogic.sameAnimalId(a.id, req.obj && req.obj.mother_id));
    await hlalyApi.request(settings, 'POST', '/approvals/newborn', {
      payload: MrahiLogic.shepherdNewbornPayload(req, mother),
      client_mutation_id: 'local-' + req.id,
    });
    sent++;
  }
  for (const n of (C.notes || [])) {
    await hlalyApi.request(settings, 'POST', '/notes', {
      text: [n.title, n.detail].filter(Boolean).join(' — '),
      client_mutation_id: 'note-' + n.id,
    });
    sent++;
  }
  const mirror = await hlalyApi.request(settings, 'GET', '/mirror/status');
  return { sent, mirror };
}
/* قيد مالك 2026-12-28: لا تحديث للجهاز من النت إلا إضافة معتمدة
   وحدها وبأكثر من رسالة تأكيدية: تأكيد أول لعرض الفرق بالعربية
   (خادمياً review) وتأكيد ثانٍ صريح قبل تطبيقها وحدها محلياً ثم
   إبلاغ الخادم applied. لا تلقائي ولا جماعي صامت، والرفض/الإلغاء
   في أي خطوة يبقي الجهاز كما هو. */
async function applyDeviceDeltaLocally(update, delta) {
  const decided = loadSyncApplied();
  if (decided.includes('device:' + update.id)) return { already: true };
  const plan = MrahiLogic.deviceDeltaPlan(delta, C.animals || []);
  _internalWrite++;
  try {
    if (plan.action === 'insert_newborn') {
      if (!plan.mother) throw new Error('أم المولود غير معروفة على جهازك — لم يُطبَّق شيء');
      const row = await dbInsert('animals', Object.assign({}, plan.animal,
        { client_token: 'live-' + update.id }));
      await closeMotherMonitoringPregnancy(plan.mother.id);
      decided.push('device:' + update.id); saveSyncApplied(decided);
      return { animal_id: row.id };
    }
    if (plan.action === 'add_note') {
      const { error } = await sb.from('mrahi_notes').insert(
        { title: plan.title, detail: plan.detail, author_name: 'راعٍ' });
      if (error) throw error;
      decided.push('device:' + update.id); saveSyncApplied(decided);
      return { note: true };
    }
    if (plan.action === 'update_animal') {
      if (!plan.target) throw new Error('البهيمة غير معروفة على جهازك — لم يُطبَّق شيء');
      const { error } = await sb.from(TABLES.animals).update(plan.patch).eq('id', plan.target.id);
      if (error) throw error;
      decided.push('device:' + update.id); saveSyncApplied(decided);
      return { animal_id: plan.target.id };
    }
    throw new Error('إضافة غير مفهومة — لم يُطبَّق شيء');
  } finally { _internalWrite--; }
}
async function confirmAndApplyDeviceUpdate(update) {
  const settings = loadSyncSettings();
  // تأكيد أول: عرض الفرق — الخادم يخفيه حتى هذا التأكيد
  if (!await confirm2('تأكيد أول لعرض فرق هذه الإضافة وحدها بالعربية؟\nلم يُطبَّق شيء بعد، والإلغاء يبقي جهازك كما هو.',
    { title: 'التأكيد الأول — عرض الفرق', okText: 'عرض الفرق', danger: false })) {
    toast('أُلغي — بقي جهازك كما هو، ولم يُطبَّق شيء'); return false;
  }
  const reviewed = await hlalyApi.request(settings, 'POST',
    '/device-updates/' + update.id + '/review', { confirm_view: true });
  const du = reviewed.device_update || {};
  // تأكيد ثانٍ صريح قبل التطبيق، والفرق العربي ظاهر فيه
  if (!await confirm2((du.body_ar || du.title_ar || 'إضافة معتمدة')
    + '\n\nتأكيد ثانٍ صريح: سيُطبَّق هذا البند وحده الآن على جهازك، لا غيره. الإلغاء يبقي جهازك كما هو.',
    { title: 'التأكيد الثاني — تطبيق هذه الإضافة فقط', okText: 'تطبيق هذه الإضافة فقط', danger: false })) {
    toast('أُلغي قبل التطبيق — بقي جهازك كما هو'); return false;
  }
  const localResult = await applyDeviceDeltaLocally(update, du.delta || {});
  await hlalyApi.request(settings, 'POST', '/device-updates/' + update.id + '/applied', {
    confirm_apply: true, review_token: reviewed.review_token,
    device_id: liveDeviceUuid(), local_result: localResult,
  });
  const decided = loadSyncApplied();
  decided.push('uploaded:' + update.id); saveSyncApplied(decided);
  _liveDeviceUpdates = _liveDeviceUpdates.filter(x => x.id !== update.id);
  markDataChanged();
  return true;
}
async function cancelDeviceUpdate(update) {
  const settings = loadSyncSettings();
  if (!await confirm2('رفض/إلغاء هذه الإضافة وحدها؟\nلن تُطبَّق، ويبقى جهازك كما هو.',
    { title: 'إلغاء إضافة', okText: 'إلغاؤها' })) {
    toast('أُلغي الرفض — بقي جهازك كما هو'); return false;
  }
  await hlalyApi.request(settings, 'POST', '/device-updates/' + update.id + '/cancel',
    { confirm_cancel: true });
  _liveDeviceUpdates = _liveDeviceUpdates.filter(x => x.id !== update.id);
  return true;
}
async function reviewServerApproval(approval, approve) {
  const settings = loadSyncSettings();
  const p = approval.payload || {};
  const diffAr = 'طلب راعٍ (' + approval.kind + '): ' + JSON.stringify(p);
  if (approve) {
    if (!await confirm2(diffAr + '\n\nتأكيد أول لعرض الفرق — الاعتماد ينشئ رسالة تحديث لجهاز المالك ولا يغيّر الجهاز بعد.',
      { title: 'التأكيد الأول — فرق الطلب', okText: 'متابعة للاعتماد', danger: false })) {
      toast('أُلغي — بقي جهازك كما هو'); return false;
    }
    if (!await confirm2('تأكيد ثانٍ صريح لاعتماد هذا الطلب وحده؟\nستصلك رسالة عربية بالفرق لتطبيقها على الجهاز بتأكيدين منفصلين.',
      { title: 'التأكيد الثاني — اعتماد هذا الطلب فقط', okText: 'اعتماد هذا الطلب فقط', danger: false })) {
      toast('أُلغي قبل الاعتماد — بقي جهازك كما هو'); return false;
    }
  } else if (!await confirm2('رفض هذا الطلب وحده؟\n' + diffAr, { title: 'رفض طلب', okText: 'رفضه' })) {
    toast('أُلغي الرفض — بقي جهازك كما هو'); return false;
  }
  await hlalyApi.request(settings, 'POST',
    '/approvals/' + approval.id + (approve ? '/approve' : '/reject'), {});
  _liveApprovals = _liveApprovals.filter(x => x.id !== approval.id);
  const updates = await hlalyApi.request(settings, 'GET', '/device-updates');
  _liveDeviceUpdates = updates.device_updates || [];
  return true;
}

/* مواضع إعلان محاكاة فقط (هدف مالك 2026-12-28): تظهر إذا شبك الجهاز
   بالنت فقط، وإن لم يدخل النت لا تظهر ولا يوجد إعلان مخزّن — المحتوى
   يُبنى في الذاكرة لحظة العرض ويُزال عند الانقطاع. لا إعلانات حقيقية
   ولا حساب ولا أي نداء شبكة إعلاني بنسخة الإنترنت؛ أي شبكة حقيقية لاحقاً
   بقرار مالك وحساب وموافقة خصوصية قبلها. المواضع أسفل الرئيسية
   والإعدادات فقط فلا تعيق الحظيرة ولا الحفظ ولا القوائم والنماذج.
   إعداداتها خاصة بالجهاز ولا تدخل النسخ، ولا يُحفظ فيها محتوى إعلان. */
function loadAdsSettings() {
  try { return MrahiLogic.normalizeAdsSettings(localStorage.getItem('mrahi_ads_settings') || '{}'); }
  catch (e) { return MrahiLogic.normalizeAdsSettings(null); }
}
function saveAdsSettings(next) {
  guardWrite('admin');
  const norm = MrahiLogic.normalizeAdsSettings(next);
  try { localStorage.setItem('mrahi_ads_settings', JSON.stringify(norm)); } catch (e) {}
  return norm;
}
function adSlotHtml(route) {
  if (!internetVersionVisible()) return ''; // مخفية: لا إعلانات ولا أي مظهر نت
  const ads = loadAdsSettings();
  const decision = MrahiLogic.adsDecision({
    route, role: currentMember().role, online: navigator.onLine === true,
    internetEnabled: loadSyncSettings().enabled,
    simulation: ads.simulation, consent: ads.consent, ownerPaidNoAds: ads.ownerPaidNoAds,
  });
  if (!decision.show) return '';
  return `<div class="card" data-ad-slot="simulation" style="border:1px dashed #999;text-align:center">
    <div class="li-title">📣 موضع إعلان — محاكاة فقط</div>
    <div class="li-sub">ليست إعلاناً حقيقياً، ولا تُحمَّل من شبكة إعلانات. تظهر لأن الجهاز متصل بالنت وبموافقتك، وتختفي فور انقطاعه بلا إعلان مخزّن.</div>
  </div>`;
}
let _adsListenersBound = false;
function bindAdsConnectionListeners() {
  if (_adsListenersBound) return;
  _adsListenersBound = true;
  const refresh = () => {
    const route = parseHash().name;
    if (route === 'home' || route === 'settings') render();
    else document.querySelectorAll('[data-ad-slot]').forEach(el => el.remove());
  };
  window.addEventListener('online', refresh);   // التحميل/الظهور عند الاتصال فقط
  window.addEventListener('offline', refresh);  // الانقطاع يزيله فوراً، لا مخزّن
}

/* ===== نسخة الإنترنت: إخفاء/إظهار (قرار مالك 2026-12-29) =====
   الآن التركيز على الجهاز فقط وبدون لغات وبدون صلاحيات. الافتراضي
   مخفي؛ الإخفاء إلغاء تنشيط كامل بلا حذف بيانات جهاز أو سحابة،
   والإظهار تنشيط سهل يعيد كلها كما كانت بجلسة محفوظة إن وجدت. */
async function setInternetVersionVisible(show) {
  try { localStorage.setItem('mrahi_internet_version_visible', show ? '1' : '0'); } catch (e) {}
  if (!show) {
    stopInboxWatch();
    // إلغاء تنشيط في الذاكرة فقط: الجلسة والحساب والإعدادات محفوظة
    _liveJwt = ''; _liveRefresh = ''; _liveAccessExpiresAt = 0; _liveMe = null;
    _liveInbox = null; _liveApprovals = []; _liveDeviceUpdates = [];
    _liveMemberRequests = []; _liveShepherdMembers = []; _shepherdMirror = null;
    _recoveryCodeOnce = ''; _shepherdPendingMsg = null;
    setRouteLang('ar');
    applyCurrentMember(); // مالك جهاز فقط، بلا صلاحيات/لغات
    buildNav(); refreshHeaderMenus();
    toast('أُخفيت نسخة الإنترنت وأُلغي تنشيطها — الجهاز فقط، وبياناتك محفوظة');
    setHash('#/home'); render();
    return;
  }
  // إظهار = تنشيط سهل: الجلسة المحفوظة ترجع كما كانت إن وجدت
  const restored = restoreLiveSession();
  const stored = storedLiveMember();
  if (stored) syncLocalMemberFromLive(stored); else applyCurrentMember();
  buildNav(); refreshHeaderMenus();
  toast('أُظهرت نسخة الإنترنت ونُشّطت — حسابك وراعيك كما كانا');
  setHash('#/sync'); render();
  if (restored && loadSyncSettings().enabled) {
    ensureLiveSession().then(ok => { if (ok) { startInboxWatch(); render(); } }).catch(() => {});
  } else if (_liveJwt && loadSyncSettings().enabled) startInboxWatch();
}
function screenInternetVersion() {
  const net = internetVersionVisible();
  view().innerHTML = `<div class="card" data-no-texts="1" style="background:${net ? '#e8f5e9' : '#fff8e1'};border:1px solid ${net ? 'var(--green)' : '#e0a800'}">
    <div class="li-title">🌐 نسخة الإنترنت — ${net ? 'ظاهرة ومُنشَّطة' : 'مخفية وملغاة التنشيط'}</div>
    <div class="li-sub">${net
      ? 'حساب النت والراعي ولغاته والصلاحيات والمراسلة وتحديث بيانات الإنترنت وإشعارات الوارد ظاهرة وتعمل كما كانت.'
      : 'التركيز الآن على الجهاز فقط: لا حساب نت ولا راعٍ ولا لغات ولا صلاحيات ولا مراسلة ولا تحديث بيانات إنترنت ولا إشعارات وارد، ولا فحص أو مزامنة خلفية. بيانات جهازك الأصل كاملة وتعمل دون نت.'}</div>
    <div class="li-sub" style="margin-top:6px">الإخفاء لا يحذف بيانات الجهاز ولا السحابة ولا الجلسة؛ والإظهار يعيد كلها كما كانت بجلسة محفوظة إن وجدت.</div>
    <div class="btn-row" style="margin-top:12px">
      ${net
        ? '<button class="btn" id="netHide">🙈 إخفاء نسخة الإنترنت وإلغاء تنشيطها</button>'
        : '<button class="btn" id="netShow">👁️ إظهار نسخة الإنترنت وتنشيطها</button>'}
    </div></div>`;
  if (Number((storedLiveMember() || {}).client_number) === 101) {
    view().insertAdjacentHTML('beforeend', `<div class="card" data-no-texts="1">
      <div class="li-title">🔑 فتح نسخة الإنترنت لعميل برقم الاشتراك</div>
      <div class="li-sub">التحكم لا يظهر لأي عميل أُرسلت له النسخة حتى تفتحه أنت برقم اشتراكه؛ وإغلاقك يخفيه ويلغي تنشيطه عنده بلا حذف بياناته.</div>
      <div class="field"><label>رقم اشتراك العميل</label><input class="input" id="netClientSub" dir="ltr" inputmode="numeric" placeholder="102"></div>
      <div class="btn-row"><button class="btn" id="netClientOpen">فتح له</button><button class="btn outline" id="netClientClose">إغلاق عنه</button></div>
    </div>`);
    const setClient = async (enabled) => {
      const sub = parseInt(asciiDigits(val('netClientSub')), 10);
      if (!sub || sub < 102) { toast('اكتب رقم اشتراك العميل (102 فأعلى)'); return; }
      try {
        await ensureLiveSession();
        await hlalyApi.request(loadSyncSettings(), 'PATCH', '/admin/internet-control', { subscription_number: sub, enabled });
        toast(enabled ? 'فُتحت نسخة الإنترنت للعميل ' + sub + ' ✅' : 'أُغلقت نسخة الإنترنت عن العميل ' + sub + ' وأُلغي تنشيطها عنده');
      } catch (e) { toast(authFailAr(e)); }
    };
    document.getElementById('netClientOpen').addEventListener('click', () => setClient(true));
    document.getElementById('netClientClose').addEventListener('click', () => setClient(false));
  }
  const hide = document.getElementById('netHide');
  if (hide) hide.addEventListener('click', () => setInternetVersionVisible(false));
  const show = document.getElementById('netShow');
  if (show) show.addEventListener('click', () => setInternetVersionVisible(true));
}
function screenSync() {
  const cur = currentMember();
  const liveRole = _liveMe ? _liveMe.role : '';
  const isShepherdLive = liveRole === 'shepherd';
  const isMgr = !isShepherdLive && (cur.role === 'owner' || cur.role === 'supervisor'
    || liveRole === 'owner' || liveRole === 'supervisor');
  if (!_acctModeTouched && !_liveMe && cur.role === 'shepherd') _acctMode = 'shepherd';
  const s = loadSyncSettings();
  const roleAr = r => MrahiLogic.liveRoleAr(r);
  const shLang = (_liveMe && _liveMe.lang) || cur.lang || 'bn';
  const T = k => MrahiLogic.shepherdText(shLang, k);
  const passField = (id, label, numeric) => `<div class="field"><label>${label}</label><div style="display:flex;gap:6px"><input class="input" id="${id}" dir="ltr" type="password" ${numeric ? 'inputmode="numeric" pattern="[0-9]{4}"' : ''} maxlength="4" autocomplete="current-password" placeholder="••••" style="flex:1;text-align:center;letter-spacing:6px"><button type="button" class="btn sm outline" data-toggle-pass="${id}">إظهار</button></div></div>`;
  const accountCard = _liveMe ? (isShepherdLive ? `
      <div style="text-align:center;margin:10px 0" dir="${MrahiLogic.langDir(shLang)}">
        <div class="li-title">🧑‍🌾 ${esc(_liveMe.username || '')}</div>
        <div class="li-sub">${esc(T('dashboard'))}</div>
        <button class="btn sm outline" id="live_signout" style="margin-top:6px">${esc(T('signOut'))}</button>
      </div>` : `
      <div style="text-align:center;margin:10px 0">
        <div class="muted">رقم الاشتراك</div>
        <div dir="ltr" style="font-size:1.9rem;font-weight:800;letter-spacing:1px">${esc(_liveMe.client_number || '')}</div>
        <div class="li-sub">الدور: ${esc(roleAr(_liveMe.role))} — حسابك جاهز ✅</div>
        <button class="btn sm outline" id="live_signout" style="margin-top:6px">تسجيل الخروج</button>
      </div>
      ${_recoveryCodeOnce ? `<div style="border:1px solid #e0a800;background:#fff8e1;border-radius:8px;padding:8px 10px;text-align:center;margin:8px 0">
        <div class="li-sub">🔑 رقمك الاحتياطي لاسترجاع كلمة المرور — احفظه، يظهر مرة واحدة فقط</div>
        <div dir="ltr" style="font-size:1.6rem;font-weight:800;letter-spacing:2px;margin:4px 0">${esc(_recoveryCodeOnce)}</div>
        <div class="muted" style="font-size:.8rem">هو رقم اشتراكك + رقمين. احفظه خارج الجوال؛ به تسترجع كلمة مرورك إن نسيتها، وبدونه لا استرجاع.</div>
        <div class="btn-row" style="justify-content:center;margin-top:8px;flex-wrap:wrap">
          <button class="btn sm outline" id="recovery_copy">نسخ الرقم الاحتياطي</button>
          <button class="btn sm" id="recovery_saved">حفظته — إخفاؤه</button>
        </div></div>` : ''}`)
    : `
      <div class="muted">اختر نوع حسابك أولاً:</div>
      <div class="btn-row" style="margin:8px 0;flex-wrap:wrap">
        <button type="button" class="btn sm ${_acctMode === 'owner' ? '' : 'outline'}" id="acct_mode_owner">👤 مالك</button>
        <button type="button" class="btn sm ${_acctMode === 'shepherd' ? '' : 'outline'}" id="acct_mode_shepherd">🧑‍🌾 راعٍ</button>
      </div>
      ${_acctMode === 'owner' ? `
      <div class="muted">رقم جوالك وكلمة مرور ٤ أرقام فقط — أيّ أربع خانات تقبلها. بلا بريد وبلا رقم تحقق وبلا أي حقل آخر. ينشأ رقم اشتراكك تلقائياً ويظهر أعلى قائمة الثلاث شرطات ☰.</div>
      <div class="field"><label>رقم الجوال</label><input class="input" id="live_phone" dir="ltr" type="tel" autocomplete="username" placeholder="05xxxxxxxx" value="${esc(storedLivePhone())}"></div>
      <div class="field"><label>كلمة المرور (٤ أرقام فقط)</label><div style="display:flex;gap:6px"><input class="input" id="live_password" dir="ltr" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="current-password" placeholder="••••" style="flex:1;text-align:center;letter-spacing:6px"><button type="button" class="btn sm outline" data-toggle-pass="live_password">إظهار</button></div></div>
      <div class="btn-row" style="flex-wrap:wrap">
        <button class="btn sm" id="live_register">إنشاء حساب مالك جديد</button>
        <button class="btn sm outline" id="live_login">عندي حساب — تسجيل الدخول</button>
      </div>
      <div style="margin-top:12px">
        <button type="button" class="btn sm outline" id="live_show_recover">نسيت كلمة المرور؟</button>
      </div>
      <div id="live_recover_box" hidden style="border-top:1px solid #ddd;padding-top:10px;margin-top:12px">
        <div class="li-title">نسيت كلمة المرور؟</div>
        <div class="muted">بالرقم الاحتياطي الذي حفظته (رقم اشتراكك + رقمين، مثل 10141). اكتب جوالك فوق، ثم:</div>
        <div class="field"><label>الرقم الاحتياطي</label><input class="input" id="live_recovery_code" dir="ltr" inputmode="numeric" autocomplete="off" placeholder="10141"></div>
        ${passField('live_new_password', 'كلمة مرور جديدة (٤ أرقام فقط)', true)}
        <button class="btn sm outline" id="live_recover">استرجاع كلمة المرور</button>
      </div>` : `
      <div style="border-top:1px solid #ddd;padding-top:10px">
        <div class="li-title">🧑‍🌾 راعٍ جديد — أول مرة فقط</div>
        <div class="muted">اكتب رقم اشتراك المالك الذي تعمل عنده (مثل 101)، واسم مستخدم تختاره (اسم مثل farog أو جوالك)، وكلمة مرور أي ٤ خانات، ولغتك. يُرسل طلبك للمالك أو المشرف لاعتماده — بلا دعوة وبلا بريد وبلا رقم تحقق.</div>
        <div class="field"><label>رقم اشتراك المالك</label><input class="input" id="live_owner_sub" dir="ltr" type="tel" inputmode="numeric" autocomplete="off" placeholder="101"></div>
        <div class="field"><label>اسم المستخدم أو الجوال</label><input class="input" id="live_sh_username" dir="ltr" autocomplete="username" placeholder="farog" value="${esc(_shepherdUsername)}"></div>
        ${passField('live_sh_password', 'كلمة المرور (أي ٤ خانات)', false)}
        <div class="field"><label>لغة الراعي</label><select class="input" id="live_sh_lang">
          ${MrahiLogic.SHEPHERD_LANGS.map(x => `<option value="${x.k}">${esc(x.label)}</option>`).join('')}
        </select></div>
        <button class="btn sm" id="live_register_shepherd">إرسال طلب راعٍ</button>
        ${_shepherdPendingMsg ? `<div style="border:1px solid var(--green);background:#e8f5e9;border-radius:8px;padding:8px 10px;margin-top:10px">
          <div class="li-sub">${esc(_shepherdPendingMsg.ar)}</div>
          <div class="li-sub" dir="${MrahiLogic.langDir(_shepherdPendingMsg.lang)}">${esc(_shepherdPendingMsg.local)}</div>
        </div>` : ''}
      </div>
      <div style="border-top:1px solid #ddd;padding-top:10px;margin-top:14px">
        <div class="li-title">عندي حساب راعٍ معتمد — تسجيل الدخول</div>
        <div class="muted">باسم المستخدم وكلمة المرور فقط، بلا رقم اشتراك.</div>
        <div class="field"><label>اسم المستخدم أو الجوال</label><input class="input" id="live_sh_login_username" dir="ltr" autocomplete="username" placeholder="farog" value="${esc(_shepherdUsername)}"></div>
        ${passField('live_sh_login_password', 'كلمة المرور (٤ خانات)', false)}
        <button class="btn sm outline" id="live_login_shepherd">تسجيل دخول الراعي</button>
      </div>`}`;
  // بطاقة المالك/المشرف: طلبات انضمام راعٍ + الرعاة الحاليون (عربي فقط)
  const memberAdminCard = (isMgr && _liveMe) ? `<div class="card"><h3>🧑‍🌾 طلبات انضمام راعٍ</h3>
      ${_memberAdminError ? `<div class="muted">تعذّر تحديث طلبات الرعاة: ${esc(_memberAdminError)}</div>`
        : !_memberAdminLoaded ? '<div class="muted">جارٍ تحديث طلبات الرعاة…</div>'
        : _liveMemberRequests.length ? _liveMemberRequests.map((r, i) => `<div class="card" style="margin:8px 0">
          <div class="li-title" dir="auto">${esc(r.username || 'راعٍ')}</div>
          <div class="li-sub">اللغة: ${esc(shepherdLangLabel(r.lang))}${r.created_at ? ' • ' + esc(r.created_at.slice(0, 16).replace('T', ' ')) : ''} • بانتظار اعتمادك</div>
          <div class="btn-row" style="margin-top:6px;flex-wrap:wrap">
            <button class="btn sm" data-member-approve="${i}">اعتماد الراعي</button>
            <button class="btn sm outline" data-member-share-request="${i}">📨 إرسال رابط التطبيق للراعي</button>
            <button class="btn sm danger" data-member-reject="${i}">رفض الطلب</button>
          </div></div>`).join('')
        : '<div class="muted">لا طلبات انضمام معلّقة الآن.</div>'}
      <h3 style="margin-top:14px">الرعاة الحاليون</h3>
      ${_liveShepherdMembers.length ? _liveShepherdMembers.map((m, i) => `<div class="card" style="margin:8px 0">
          <div class="li-title" dir="auto">${esc(m.username || 'راعٍ')}</div>
          <div class="li-sub">اللغة: ${esc(shepherdLangLabel(m.lang))} • ${m.stopped ? '⛔ موقوف' : '✅ مفعّل'}</div>
          <div class="btn-row" style="margin-top:6px;flex-wrap:wrap">
            <button class="btn sm outline" data-member-share="${i}">📨 إرسال رابط التطبيق للراعي</button>
            ${m.stopped
              ? `<button class="btn sm" data-member-reactivate="${i}">تفعيل الراعي</button>`
              : `<button class="btn sm danger" data-member-stop="${i}">إيقاف الراعي</button>`}
          </div></div>`).join('')
        : '<div class="muted">لا رعاة حاليون بعد — يظهر الراعي هنا بعد اعتماد طلبه.</div>'}
      <div class="btn-row" style="margin-top:8px"><button class="btn sm outline" id="member_admin_refresh">تحديث طلبات الرعاة</button></div>
    </div>` : '';
  // لوحة الراعي المعتمد: مرآة حلال عميله فقط + نماذج بسيطة بلغته
  let shepherdCard = '';
  if (isShepherdLive) {
    const mir = _shepherdMirror;
    const typeLabel = t => ['camel', 'sheep', 'goat', 'cattle'].includes(t) ? T(t) : (t || '');
    _shepherdMotherPool = mir ? mir.animals.filter(a => a.sex === 'female') : [];
    if (!_shepherdMotherPool.length && mir) _shepherdMotherPool = mir.animals;
    const shepherdOffline = navigator.onLine === false || _shepherdMirrorError === 'offline';
    const shUpdateBtn = `<div class="btn-row" style="margin-top:8px;flex-wrap:wrap"><button class="btn sm outline" id="sh_app_update">${esc(T('updateApp'))}</button></div>`
      + (window.mrahiUpdateInfo ? `<div class="card click hl" id="sh_update_banner" style="margin:8px 0"><div class="li-title">🔄 ${esc(T('updateAvailable'))} (${esc(window.mrahiUpdateInfo.version)})</div></div>` : '');
    shepherdCard = shepherdOffline ? `<div class="card" dir="${MrahiLogic.langDir(shLang)}" style="text-align:center;padding:28px 16px">
      <div style="font-size:2.4rem">📴</div>
      <div class="li-title" style="margin:10px 0">${esc(T('offline'))}</div>
      <div class="muted">لا اتصال بالإنترنت — لا بيانات على هذا الجهاز</div>
      <div class="btn-row" style="justify-content:center;margin-top:14px"><button class="btn sm outline" id="sh_mirror_refresh">${esc(T('refresh'))}</button></div>
      ${shUpdateBtn}
    </div>` : `<div class="card" dir="${MrahiLogic.langDir(shLang)}"><h3>🧑‍🌾 ${esc(T('dashboard'))}</h3>
      ${shUpdateBtn}
      ${_shepherdMirrorError ? `<div class="muted">${esc(_shepherdMirrorError)}</div>` : ''}
      ${!mir ? `<div class="muted">${esc(T('refresh'))}…</div>` : `
      <div class="stats" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        <div class="stat green"><div class="n">${mir.total}</div><div class="l">${esc(T('total'))}</div></div>
        <div class="stat"><div class="n">${mir.pensCount}</div><div class="l">${esc(T('pens'))}</div></div>
      </div>
      <div class="li-sub">${esc(T('lastUpdate'))}: ${esc(mir.lastUpdated ? mir.lastUpdated.slice(0, 16).replace('T', ' ') : '—')}${mir.pens.length ? ' • ' + esc(mir.pens.join('، ')) : ''}</div>
      ${mir.animals.length ? mir.animals.slice(0, 30).map(a => `<div class="li-sub" dir="auto">${esc(a.code || a.name || '—')}${a.name && a.code ? ' • ' + esc(a.name) : ''} • ${esc(typeLabel(a.type))} • ${a.sex === 'female' ? '♀' : a.sex === 'male' ? '♂' : ''}${a.pen ? ' • ' + esc(a.pen) : ''}</div>`).join('')
        : `<div class="muted">${esc(T('noAnimals'))}</div>`}`}
      <div class="btn-row" style="margin-top:8px"><button class="btn sm outline" id="sh_mirror_refresh">${esc(T('refresh'))}</button></div>
      <h3 style="margin-top:14px">👶 ${esc(T('newborn'))}</h3>
      ${_shepherdMotherPool.length
        ? `<div class="field"><label>${esc(T('mother'))}</label><select class="input" id="sh_nb_mother">${_shepherdMotherPool.map((a, i) => `<option value="${i}">${esc(a.code || a.name || a.id)}${a.name && a.code ? ' — ' + esc(a.name) : ''} (${esc(typeLabel(a.type))})</option>`).join('')}</select></div>`
        : `<div class="field"><label>${esc(T('mother'))}</label><input class="input" id="sh_nb_mother_text" dir="auto" placeholder="${esc(T('writeHere'))}"></div>`}
      <div class="field"><label>${esc(T('sex'))}</label><select class="input" id="sh_nb_sex">
        <option value="female">${esc(T('female'))}</option><option value="male">${esc(T('male'))}</option></select></div>
      <div class="field"><label>${esc(T('type'))}</label><select class="input" id="sh_nb_type">
        ${TYPES.map(t => `<option value="${esc(t.k)}">${esc(T(t.k) || t.ar)}</option>`).join('')}</select></div>
      <div class="field"><label>${esc(T('date'))}</label><input class="input" id="sh_nb_birth" dir="ltr" type="date" value="${todayStr()}"></div>
      <button class="btn sm" id="sh_nb_send">${esc(T('send'))}</button>
      <h3 style="margin-top:14px">📝 ${esc(T('note'))}</h3>
      <div class="field"><textarea class="input" id="sh_note_text" rows="2" placeholder="${esc(T('writeHere'))}"></textarea></div>
      <button class="btn sm outline" id="sh_note_send">${esc(T('send'))}</button>
      <h3 style="margin-top:14px">✉️ ${esc(T('message'))}</h3>
      <div class="field"><textarea class="input" id="sh_msg_text" rows="2" placeholder="${esc(T('writeHere'))}"></textarea></div>
      <button class="btn sm outline" id="sh_msg_send">${esc(T('send'))}</button>
    </div>`;
  }
  view().innerHTML = (isShepherdLive ? subscriptionBannerHtml() : '') + `
    <div class="card"><h3>🌐 حسابك على الإنترنت — تسجيل سهل</h3>
      ${accountCard}
      ${isShepherdLive ? '' : `<label style="display:flex;gap:8px;align-items:center;margin:12px 0 4px"><input type="checkbox" id="sync_enabled" ${s.enabled ? 'checked' : ''}> تفعيل خيار الإنترنت (مغلق افتراضياً، ولا يُرفع شيء إلا بزر التحديث اليدوي)</label>
      <div class="btn-row" style="margin-top:6px;flex-wrap:wrap">
        <button class="btn sm outline" id="sync_save">حفظ الإعداد</button>
        ${isMgr ? '<button class="btn sm" id="sync_run">تحديث بيانات الإنترنت</button>' : ''}
      </div>
      <div class="muted" style="font-size:.82rem;margin-top:6px">قاعدة جهازك هي الأصل، والإنترنت ناقل نسخة لا سيد عليها؛ الرفع دلتا فقط (ما تغيّر) لا نسخة كاملة ولا تنزيل بهائم أو حظائر، وبجلستك فقط بلا مفتاح قاعدة بيانات في التطبيق. ${s.lastSyncAt ? 'آخر رفع يدوي: ' + esc(s.lastSyncAt.slice(0, 16).replace('T', ' ')) : 'لم يُرفع أي تحديث إنترنت بعد.'}</div>`}
    </div>
    ${memberAdminCard}
    ${shepherdCard}
    ${isMgr && _liveApprovals.length ? `<div class="card"><h3>🧑‍🌾 طلبات راعٍ بانتظار الاعتماد</h3>
      ${_liveApprovals.map((a, i) => `<div class="card" style="margin:8px 0">
        <div class="li-title">طلب ${esc(a.kind)} — معلّق، لا يدخل الأعداد</div>
        <div class="btn-row" style="margin-top:6px;flex-wrap:wrap">
          <button class="btn sm" data-live-approve="${i}">عرض الفرق — التأكيد الأول</button>
          <button class="btn sm danger" data-live-reject="${i}">رفض هذا الطلب</button>
        </div></div>`).join('')}</div>` : ''}
    ${isMgr && _liveDeviceUpdates.length ? `<div class="card"><h3>📩 إضافات معتمدة — كل إضافة وحدها بتأكيدين</h3>
      ${_liveDeviceUpdates.map((u, i) => `<div class="card" style="margin:8px 0">
        <div class="li-title">${esc(u.title_ar || 'تحديثها على الجهاز')}</div>
        <div class="li-sub">الفرق مخفي حتى التأكيد الأول، ولا تُطبَّق إلا بتأكيد ثانٍ صريح وحدها.</div>
        <div class="btn-row" style="margin-top:6px;flex-wrap:wrap">
          <button class="btn sm" data-live-update="${i}">عرض الفرق — التأكيد الأول</button>
          <button class="btn sm danger" data-live-cancel="${i}">رفض هذه الإضافة</button>
        </div></div>`).join('')}</div>` : ''}
    ${isMgr && _liveInbox && ((_liveInbox.notes || []).length || (_liveInbox.messages || []).length) ? `<div class="card"><h3>📥 ملاحظات ورسائل الراعي (اطلاع)</h3>
      ${(_liveInbox.notes || []).slice(0, 20).map(n => `<div class="li-sub">ملاحظة: ${esc(n.translated_text || n.original_text || '')}</div>`).join('')}
      ${(_liveInbox.messages || []).slice(0, 20).map(m => `<div class="li-sub">رسالة: ${esc(m.translated_text || m.original_text || '')}</div>`).join('')}
    </div>` : ''}
    ${isShepherdLive ? '' : `<div class="card"><h3>كيف يعمل؟</h3>
      <div class="muted">١) المالك: أنشئ حسابك بجوالك وكلمة مرور ٤ أرقام فقط وبلا رقم تحقق، فينشأ رقم اشتراكك ودورك مالكاً تلقائياً، ويظهر لك رقم احتياطي (رقم اشتراكك + رقمين) مرة واحدة احفظه خارج الجوال. ٢) الراعي أول مرة فقط: رقم اشتراك المالك + اسم مستخدم (اسم أو جوال) + كلمة مرور ٤ خانات + لغته، فيصلك طلب انضمامه هنا لتعتمده أو ترفضه، وبعدها يدخل باسم مستخدمه وكلمة مروره فقط ويرى مرآة حلالك ويرسل مولوداً وملاحظة ورسالة فقط — بلا تعديل أو حذف أو إدارة أو مالية أو نسخ. زر «إرسال رابط التطبيق للراعي» في طلبات الانضمام وقائمة الرعاة يفتح مشاركة واتساب برسالة جاهزة بلغة الراعي فيها رابط تحميل التطبيق ورقم اشتراكك واسم مستخدمه وخطوات أول دخول، بلا كلمة مرور. ٣) لا ترى إلا حلالك ودخولك. ٤) زر التحديث يدوياً يرفع دلتا ما تغيّر من جهازك فقط، وطلب مولود الراعي ينتظر اعتمادك بتأكيدين، وكل إضافة وحدها بتأكيدين قبل تطبيقها محلياً مرة واحدة — لا جماعي ولا تلقائي، والرفض أو الإلغاء يبقي جهازك كما هو.</div>
    </div>`}`;
  const $ = id => document.getElementById(id);
  const val = id => ($(id) ? $(id).value.trim() : '');
  const doneAccount = member => {
    _shepherdPendingMsg = null;
    toast(member.role === 'shepherd'
      ? 'تم ✅ ' + (member.username || '') + ' — ' + MrahiLogic.shepherdText(member.lang || shLang, 'dashboard')
      : 'تم ✅ رقم الاشتراك ' + member.client_number + ' — الدور: ' + roleAr(member.role), 6500);
    _memberAdminStale = true; _shepherdMirrorStale = true;
    if (member.role === 'shepherd') {
      // الراعي أونلاين فقط: لوحته ظاهرة له وحده، بلا تحكم نسخة إنترنت.
      try { localStorage.setItem('mrahi_internet_version_visible', '1'); } catch (e) {}
      _internetLoginEntry = false; buildNav(); refreshHeaderMenus(); screenSync(); return;
    }
    if (internetControlAllowed()) {
      // 101 أو عميل فتحه مالك النظام برقم اشتراكه: يظهر التحكم الآن،
      // ونسخة الإنترنت نفسها تبقى مخفية حتى يضغط إظهار/تنشيط.
      _internetLoginEntry = false; refreshHeaderMenus();
      setHash('#/internetversion'); render(); return;
    }
    // عميل لم يُفتح له التحكم: جهاز فقط، لا تبويب ولا تنشيط، والجلسة
    // محفوظة ليعرف التطبيق فتح مالك النظام له لاحقاً برقم اشتراكه.
    try { localStorage.setItem('mrahi_internet_version_visible', '0'); } catch (e) {}
    _internetLoginEntry = false; stopInboxWatch(); applyCurrentMember();
    buildNav(); refreshHeaderMenus();
    toast('رقم اشتراكك ' + member.client_number + ' — التطبيق يعمل على جهازك فقط الآن', 6500);
    setHash('#/home'); render();
  };
  const validPin4 = pin => MrahiLogic.isValidPin4(pin);
  document.querySelectorAll('[data-toggle-pass]').forEach(btn => btn.addEventListener('click', () => {
    const input = $(btn.getAttribute('data-toggle-pass')); if (!input) return;
    input.type = input.type === 'password' ? 'text' : 'password';
    btn.textContent = input.type === 'password' ? 'إظهار' : 'إخفاء'; input.focus();
  }));
  ['live_password', 'live_new_password'].forEach(id => {
    const input = $(id); if (input) input.addEventListener('input', () => { input.value = input.value.replace(/[^0-9]/g, '').slice(0, 4); });
  });
  ['live_sh_password', 'live_sh_login_password'].forEach(id => {
    const input = $(id); if (input) input.addEventListener('input', () => { input.value = input.value.replace(/\s/g, '').slice(0, 4); });
  });
  const modeOwner = $('acct_mode_owner'), modeShepherd = $('acct_mode_shepherd');
  if (modeOwner) modeOwner.addEventListener('click', () => { _acctMode = 'owner'; _acctModeTouched = true; screenSync(); });
  if (modeShepherd) modeShepherd.addEventListener('click', () => { _acctMode = 'shepherd'; _acctModeTouched = true; screenSync(); });
  const needPhonePass = () => {
    const phone = val('live_phone');
    if (!MrahiLogic.isValidPhone(phone)) { toast('اكتب رقم جوال صحيحاً مثل 05xxxxxxxx'); return null; }
    const password = $('live_password').value;
    if (!validPin4(password)) { toast('كلمة المرور ٤ أرقام فقط'); return null; }
    return { phone, password };
  };
  const showBox = (btnId, boxId) => { const b = $(btnId); if (b) b.addEventListener('click', () => { const box = $(boxId); if (box) box.hidden = !box.hidden; }); };
  showBox('live_show_recover', 'live_recover_box');
  const register = $('live_register');
  if (register) register.addEventListener('click', async () => {
    const c = needPhonePass(); if (!c) return;
    toast('انتظر لحظات… جارٍ إنشاء حسابك');
    try { doneAccount(await hlalyApi.registerOwner('', c.phone, c.password)); }
    catch (e) { toast('تعذّر إنشاء الحساب: ' + ((e && e.message) || e), 6500); }
  });
  const login = $('live_login');
  if (login) login.addEventListener('click', async () => {
    const c = needPhonePass(); if (!c) return;
    toast('انتظر لحظات… جارٍ تسجيل الدخول');
    try { doneAccount(await hlalyApi.login(c.phone, c.password)); }
    catch (e) { toast('تعذّر تسجيل الدخول: ' + ((e && e.message) || e), 6500); }
  });
  const registerShepherd = $('live_register_shepherd');
  if (registerShepherd) registerShepherd.addEventListener('click', async () => {
    const username = val('live_sh_username'), lang = val('live_sh_lang') || 'bn';
    const built = MrahiLogic.shepherdRegisterPayload({
      subscriptionNumber: val('live_owner_sub'), username,
      password: $('live_sh_password').value, lang });
    if (!built.ok) { toast(built.error_ar); return; }
    _shepherdUsername = username;
    toast('انتظر لحظات… جارٍ إرسال طلب الراعي');
    try {
      await hlalyApi.registerShepherd(val('live_owner_sub'), username, $('live_sh_password').value, lang);
      _shepherdPendingMsg = MrahiLogic.shepherdPendingMessage(lang);
      toast(_shepherdPendingMsg.ar + ' ' + _shepherdPendingMsg.local, 8000);
      screenSync();
    } catch (e) { toast('تعذّر إرسال طلب الراعي: ' + ((e && e.message) || e), 6500); }
  });
  const loginShepherd = $('live_login_shepherd');
  if (loginShepherd) loginShepherd.addEventListener('click', async () => {
    const username = val('live_sh_login_username');
    const built = MrahiLogic.shepherdLoginPayload(username, $('live_sh_login_password').value);
    if (!built.ok) { toast(built.error_ar); return; }
    _shepherdUsername = username;
    toast('انتظر لحظات… جارٍ تسجيل الدخول');
    try { doneAccount(await hlalyApi.loginShepherd(username, $('live_sh_login_password').value)); }
    catch (e) { toast('تعذّر تسجيل الدخول: ' + ((e && e.message) || e), 8000); }
  });
  const recover = $('live_recover');
  if (recover) recover.addEventListener('click', async () => {
    const phone = val('live_phone');
    if (!MrahiLogic.isValidPhone(phone)) { toast('اكتب رقم جوالك فوق أولاً'); return; }
    if (!val('live_recovery_code')) { toast('اكتب الرقم الاحتياطي الذي حفظته عند التسجيل'); return; }
    if (!validPin4($('live_new_password').value)) { toast('كلمة المرور الجديدة ٤ أرقام فقط'); return; }
    toast('انتظر لحظات… جارٍ استرجاع كلمة المرور');
    try { doneAccount(await hlalyApi.recover(phone, val('live_recovery_code'), $('live_new_password').value)); }
    catch (e) { toast('تعذّر الاسترجاع: ' + ((e && e.message) || e), 6500); }
  });
  const recCopy = $('recovery_copy');
  if (recCopy) recCopy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(_recoveryCodeOnce); toast('نُسخ الرقم الاحتياطي — احفظه خارج الجوال'); }
    catch (e) { toast('الرقم الاحتياطي: ' + _recoveryCodeOnce, 6500); }
  });
  const recSaved = $('recovery_saved');
  if (recSaved) recSaved.addEventListener('click', () => { _recoveryCodeOnce = ''; screenSync(); });
  const signout = $('live_signout');
  if (signout) signout.addEventListener('click', async () => { await hlalyApi.signOut(); toast('سجّلت الخروج — جلستك أُلغيت'); screenSync(); });
  const syncSave = $('sync_save');
  const applySyncCheckbox = () => {
    const box = $('sync_enabled');
    const curS = loadSyncSettings();
    saveSyncSettings(Object.assign({}, curS, { enabled: !!(box && box.checked) }));
    return loadSyncSettings();
  };
  if (syncSave) syncSave.addEventListener('click', () => {
    const saved = applySyncCheckbox();
    toast(saved.enabled
      ? 'فُعّل خيار الإنترنت — لن يُرفع شيء إلا بزر «تحديث بيانات الإنترنت» اليدوي'
      : 'أُغلق خيار الإنترنت — التطبيق يعمل كاملاً دون نت وبيانات جهازك كما هي');
    screenSync();
  });
  const syncRun = $('sync_run');
  if (syncRun) syncRun.addEventListener('click', async () => {
    applySyncCheckbox(); // علامة التفعيل الظاهرة تُحفظ قبل الرفع، لا زر حفظ ميت
    toast('انتظر لحظات… جارٍ تحديث بيانات الإنترنت (دلتا فقط)');
    try {
      const r = await runManualSync();
      toast('تم التحديث اليدوي: رُفع ' + r.uploaded + ' تغييراً، مكرر ' + r.duplicates);
      _memberAdminStale = true;
      screenSync();
    } catch (e) { toast((e && e.message) || 'تعذّر تحديث بيانات الإنترنت — لم يُطبَّق شيء', 6500); }
  });
  // اعتماد/رفض طلب انضمام راعٍ وإيقاف/تفعيل راعٍ حالي (مالك/مشرف، عربي)
  const memberAction = async (confirmText, fn, doneText) => {
    if (!await confirm2(confirmText, { title: 'طلبات الرعاة', okText: 'تأكيد', danger: false })) return;
    toast('انتظر لحظات…');
    try { await fn(); _memberAdminError = ''; toast(doneText); screenSync(); }
    catch (e) { toast('تعذّر التنفيذ: ' + ((e && e.message) || e), 6500); }
  };
  // إرسال رابط التطبيق للراعي: مشاركة أندرويد/واتساب برسالة جاهزة
  // بلغة الراعي (رابط ثابت + رقم الاشتراك + اسم المستخدم + خطوات أول
  // دخول) وبلا كلمة مرور أبداً؛ النسخ احتياط معلن إن تعذرت المشاركة.
  const shareShepherdApp = async (person, pending) => {
    if (!person || !_liveMe) return;
    const text = MrahiLogic.shepherdAppShareMessage({
      lang: person.lang, username: person.username,
      subscriptionNumber: _liveMe.client_number, pending });
    if (await nativeShareText('حلالي — رابط التطبيق للراعي', text)) {
      toast('فتحت قائمة المشاركة — اختر واتساب وأرسلها للراعي 📨'); return;
    }
    if (navigator.share) {
      try { await navigator.share({ title: 'حلالي — رابط التطبيق للراعي', text }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    toast(await copyText(text)
      ? 'لا مشاركة مباشرة هنا — نُسخت رسالة الراعي، الصقها في واتساب وأرسلها ✅'
      : 'تعذّرت المشاركة والنسخ', 6500);
  };
  view().querySelectorAll('[data-member-share-request]').forEach(b => b.addEventListener('click', () =>
    shareShepherdApp(_liveMemberRequests[Number(b.dataset.memberShareRequest)], true)));
  view().querySelectorAll('[data-member-share]').forEach(b => b.addEventListener('click', () =>
    shareShepherdApp(_liveShepherdMembers[Number(b.dataset.memberShare)], false)));
  view().querySelectorAll('[data-member-approve]').forEach(b => b.addEventListener('click', () => {
    const r = _liveMemberRequests[Number(b.dataset.memberApprove)]; if (!r) return;
    memberAction('اعتماد انضمام الراعي «' + r.username + '»؟\nسيستطيع الدخول باسم مستخدمه وكلمة مروره ورؤية مرآة حلالك وإرسال مولود وملاحظة ورسالة فقط.',
      () => hlalyApi.reviewMemberRequest(r.id, true), 'اعتُمد الراعي ✅ يستطيع تسجيل الدخول الآن');
  }));
  view().querySelectorAll('[data-member-reject]').forEach(b => b.addEventListener('click', () => {
    const r = _liveMemberRequests[Number(b.dataset.memberReject)]; if (!r) return;
    memberAction('رفض طلب انضمام الراعي «' + r.username + '»؟\nلن يستطيع الدخول بهذا الطلب.',
      () => hlalyApi.reviewMemberRequest(r.id, false), 'رُفض طلب الانضمام');
  }));
  view().querySelectorAll('[data-member-stop]').forEach(b => b.addEventListener('click', () => {
    const m = _liveShepherdMembers[Number(b.dataset.memberStop)]; if (!m) return;
    memberAction('إيقاف الراعي «' + m.username + '»؟\nلن يستطيع تسجيل الدخول حتى تفعّله من جديد.',
      () => hlalyApi.setShepherdStopped(m.id, true), 'أُوقف الراعي ⛔');
  }));
  view().querySelectorAll('[data-member-reactivate]').forEach(b => b.addEventListener('click', () => {
    const m = _liveShepherdMembers[Number(b.dataset.memberReactivate)]; if (!m) return;
    memberAction('تفعيل الراعي «' + m.username + '» من جديد؟',
      () => hlalyApi.setShepherdStopped(m.id, false), 'فُعّل الراعي ✅');
  }));
  const memberRefresh = $('member_admin_refresh');
  if (memberRefresh) memberRefresh.addEventListener('click', async () => {
    toast('انتظر لحظات… جارٍ تحديث طلبات الرعاة');
    try { await hlalyApi.refreshMemberAdmin(); _memberAdminError = ''; screenSync(); }
    catch (e) { _memberAdminError = (e && e.message) || String(e); screenSync(); }
  });
  // نماذج الراعي البسيطة بلغته: مولود/ملاحظة/رسالة فقط
  // تحديث التطبيق من داخل لوحة الراعي بلغته: تنزيل APK الثابت وتثبيت
  // فوق الحالي بنفس التوقيع، اختياري بلا قفل وبلا بيانات محلية عنده
  const shAppUpdate = $('sh_app_update');
  if (shAppUpdate) shAppUpdate.addEventListener('click', () => {
    if (typeof window.mrahiCheckUpdate === 'function') window.mrahiCheckUpdate(shLang);
  });
  const shUpdateBanner = $('sh_update_banner');
  if (shUpdateBanner) shUpdateBanner.addEventListener('click', () => {
    if (typeof window.mrahiCheckUpdate === 'function') window.mrahiCheckUpdate(shLang);
  });
  const mirrorRefresh = $('sh_mirror_refresh');
  if (mirrorRefresh) mirrorRefresh.addEventListener('click', async () => {
    toast(T('refresh') + '…');
    try { await hlalyApi.refreshShepherdMirror(); _shepherdMirrorError = ''; screenSync(); }
    catch (e) { _shepherdMirror = null; _shepherdMirrorError = (e && e.message) || String(e); screenSync(); }
  });
  const nbSend = $('sh_nb_send');
  if (nbSend) nbSend.addEventListener('click', async () => {
    const motherSel = $('sh_nb_mother');
    const mother = motherSel ? _shepherdMotherPool[Number(motherSel.value)] : null;
    const built = MrahiLogic.shepherdNewbornFormPayload({
      mother, motherTag: val('sh_nb_mother_text'),
      sex: val('sh_nb_sex'), type: val('sh_nb_type'), birth: val('sh_nb_birth') });
    if (!built.ok) { toast(built.error_ar); return; }
    toast('…');
    try { await hlalyApi.shepherdNewborn(built.payload); toast(T('sent'), 6500); screenSync(); } // أُرسل للنت ولا تبقى نسخة محلية في النموذج
    catch (e) { toast((e && e.message) || '—', 6500); }
  });
  const noteSend = $('sh_note_send');
  if (noteSend) noteSend.addEventListener('click', async () => {
    const text = val('sh_note_text'); if (!text) { toast(T('writeHere')); return; }
    try { await hlalyApi.shepherdNote(text); $('sh_note_text').value = ''; toast(T('sentPlain')); }
    catch (e) { toast((e && e.message) || '—', 6500); }
  });
  const msgSend = $('sh_msg_send');
  if (msgSend) msgSend.addEventListener('click', async () => {
    const text = val('sh_msg_text'); if (!text) { toast(T('writeHere')); return; }
    try { await hlalyApi.shepherdMessage(text); $('sh_msg_text').value = ''; toast(T('sentPlain')); }
    catch (e) { toast((e && e.message) || '—', 6500); }
  });
  view().querySelectorAll('[data-live-approve]').forEach(b => b.addEventListener('click', async () => {
    const a = _liveApprovals[Number(b.dataset.liveApprove)]; if (!a) return;
    try { if (await reviewServerApproval(a, true)) toast('اعتُمد الطلب — طبّق رسالة التحديث بتأكيدين'); screenSync(); }
    catch (e) { toast('تعذّر الاعتماد: ' + ((e && e.message) || e), 6500); }
  }));
  view().querySelectorAll('[data-live-reject]').forEach(b => b.addEventListener('click', async () => {
    const a = _liveApprovals[Number(b.dataset.liveReject)]; if (!a) return;
    try { if (await reviewServerApproval(a, false)) toast('رُفض الطلب — بقي جهازك كما هو'); screenSync(); }
    catch (e) { toast('تعذّر الرفض: ' + ((e && e.message) || e), 6500); }
  }));
  view().querySelectorAll('[data-live-update]').forEach(b => b.addEventListener('click', async () => {
    const u = _liveDeviceUpdates[Number(b.dataset.liveUpdate)]; if (!u) return;
    try {
      const done = await confirmAndApplyDeviceUpdate(u);
      if (done) { toast('طُبّقت هذه الإضافة وحدها بعد تأكيدين ✅'); await loadAll(); }
      screenSync();
    } catch (e) { toast('تعذّر تطبيق هذه الإضافة: ' + ((e && e.message) || e), 6500); }
  }));
  view().querySelectorAll('[data-live-cancel]').forEach(b => b.addEventListener('click', async () => {
    const u = _liveDeviceUpdates[Number(b.dataset.liveCancel)]; if (!u) return;
    try { if (await cancelDeviceUpdate(u)) toast('رُفضت هذه الإضافة — بقي جهازك كما هو'); screenSync(); }
    catch (e) { toast('تعذّر الإلغاء: ' + ((e && e.message) || e), 6500); }
  }));
  // تحديث عند فتح الشاشة: طلبات الرعاة للمالك/المشرف، والمرآة للراعي
  if (isMgr && _liveMe && _liveJwt && _memberAdminStale) {
    _memberAdminStale = false;
    hlalyApi.refreshMemberAdmin()
      .then(() => { _memberAdminError = ''; if (parseHash().name === 'sync') screenSync(); })
      .catch(e => { _memberAdminError = (e && e.message) || String(e); _memberAdminLoaded = true; if (parseHash().name === 'sync') screenSync(); });
  }
  if (isShepherdLive && _liveJwt && _shepherdMirrorStale) {
    _shepherdMirrorStale = false;
    hlalyApi.refreshShepherdMirror()
      .then(() => { _shepherdMirrorError = ''; if (parseHash().name === 'sync') screenSync(); })
      .catch(e => { _shepherdMirror = null; _shepherdMirrorError = (e && e.message) || String(e); if (parseHash().name === 'sync') screenSync(); });
  }
}

/* ===== المودال ===== */
function openModal(title, body, onMount) {
  const root = document.getElementById('modalRoot');
  root.innerHTML = `<div class="modal-bg"><div class="modal"><h3>${esc(title)}</h3>${body}<button class="btn outline" id="modalClose" style="margin-top:10px">إلغاء</button></div></div>`;
  root.querySelector('.modal-bg').addEventListener('click', e => { if (e.target.classList.contains('modal-bg')) closeModal(); });
  document.getElementById('modalClose').addEventListener('click', closeModal);
  if (onMount) onMount();
}
function closeModal() { document.getElementById('modalRoot').innerHTML = ''; }

// عرض أيقونة التطبيق بحجمها الطبيعي (عند الضغط على الشعار في الهيدر)
function showAppIcon() {
  const root = document.getElementById('modalRoot');
  const v = window.MRAH_VERSION ? '?v=' + encodeURIComponent(window.MRAH_VERSION) : '';
  root.innerHTML = `<div class="modal-bg appicon-view"><img src="icon-512.png${v}" alt="حلالي"><div class="appicon-cap">حلالي</div></div>`;
  root.querySelector('.appicon-view').addEventListener('click', closeModal);
}

const noPerm = () => '<div class="center-empty">ليست لديك صلاحية الوصول لهذا القسم.<br>راجع مدير النظام.</div>';

/* ===== شاشة بانتظار التفعيل ===== */
/* ===== المصادقة ===== */
function menuVisibilityNow() {
  const live = internetVersionVisible() ? ((typeof _liveMe !== 'undefined' && _liveMe) || (typeof storedLiveMember === 'function' ? storedLiveMember() : null)) : null;
  return MrahiLogic.menuVisibility(currentMember().role, live && live.role);
}
function refreshHeaderMenus() {
  const vis = menuVisibilityNow();
  const qb = document.getElementById('quickBtn'), sb2 = document.getElementById('settingsBtn');
  if (qb) { qb.style.display = vis.quick ? '' : 'none'; qb.setAttribute('aria-hidden', vis.quick ? 'false' : 'true'); }
  if (sb2) { sb2.style.display = vis.settings ? '' : 'none'; sb2.setAttribute('aria-hidden', vis.settings ? 'false' : 'true'); }
  return vis;
}
function syncLocalMemberFromLive(member) {
  if (!member || !member.role) return currentMember();
  try {
    if (member.role === 'owner') {
      localStorage.setItem('mrahi_current_member', 'owner');
    } else if (member.role === 'supervisor' || member.role === 'shepherd') {
      const id = 'live-' + member.role + '-' + String(member.client_number || 'member');
      const list = loadMembers().filter(m => m.id !== id);
      const given = (member.permissions && typeof member.permissions === 'object') ? member.permissions
        : ((member.perms && typeof member.perms === 'object') ? member.perms : null);
      list.push({
        id, name: member.name || (member.role === 'supervisor' ? 'مشرف' : 'راعي'),
        role: member.role, lang: member.lang || member.language || 'bn', is_active: true,
        perms: member.role === 'supervisor'
          ? (given || { view: true, add: true, edit: true, delete: false, admin: true })
          : { view: true, add_newborn: true, notes: true, message: true, add: false, edit: false, delete: false, admin: false },
      });
      localStorage.setItem('mrahi_members_local', JSON.stringify(MrahiLogic.normalizeMembers(list)));
      localStorage.setItem('mrahi_current_member', id);
    }
  } catch (e) {}
  const m = applyCurrentMember();
  if (typeof buildNav === 'function' && document.getElementById('bottomnav')) buildNav();
  return m;
}
function buildNav() {
  // أونلاين فقط: تبويب واحد للراعي هو لوحة النت، بلا شاشات محلية
  const tabs = isShepherd() ? [['#/sync', '🧑‍🌾', 'لوحة الراعي']] : [['#/home', '🏠', 'الرئيسية']];
  if (!isShepherd() && can('animals', 'view')) tabs.push(['#/animals', '🐑', 'الحلال']);
  if (!isShepherd() && can('animals', 'view')) tabs.push(['#/females', '♀️', 'الإناث']);
  if (!isShepherd() && can('animals', 'view')) tabs.push(['#/sires', '🐏', 'الفحول']);
  if (!isShepherd() && can('animals', 'view')) tabs.push(['#/newborns', '👶', 'المواليد']);
  refreshHeaderMenus();
  // الميزانية والتنبيهات والنسخ الاحتياطي في ⋮ الخدمات (استخدام يومي) — ☰ لما يُضبط نادراً فقط
  const nav = document.getElementById('bottomnav');
  nav.style.gridTemplateColumns = `repeat(${tabs.length},1fr)`;
  nav.innerHTML = tabs.map(([r, i, l]) => `<button class="nav-item" data-route="${r}"><span class="nav-ic">${i}</span>${l}</button>`).join('');
  nav.querySelectorAll('.nav-item').forEach(b => b.addEventListener('click', () => setHash(b.dataset.route)));
  refreshSettingsBadge();   // شارة تحديث متاح تنتقل لأيقونة ☰ بعد إزالة تبويب «المزيد»
}
// نقطة حمراء على أيقونة ☰ عند توفّر تحديث جديد (بديل شارة تبويب «المزيد» السابقة)
function refreshSettingsBadge() {
  const b = document.getElementById('settingsBtn'); if (!b) return;
  b.innerHTML = '☰' + (window.MRAH_APK && window.mrahiUpdateInfo ? '<span class="nav-badge"></span>' : '');
}

// الوضع المحلي: قاعدة بيانات محلية، مستخدم واحد، بلا تسجيل دخول
async function startLocalMode() {
  window.MRAH_LOCAL = true;
  bindAdsConnectionListeners();
  bindConnectionListeners();
  restoreLiveSession(); // جلسة سابقة فقط لفحص فتح التحكم برقم الاشتراك
  const _netVisible = internetVersionVisible();
  sb = window.createMrahLocalClient();
  const _storedLive = _netVisible && (typeof storedLiveMember === 'function') ? storedLiveMember() : null;
  const _m = _storedLive ? syncLocalMemberFromLive(_storedLive) : applyCurrentMember();
  setRouteLang(MrahiLogic.routeLang(_m, parseHash().name));
  document.getElementById('app').classList.remove('hidden');
  showLoading(true);
  if (_m.role === 'shepherd') {
    // أونلاين فقط: جلسة الراعي المحفوظة تعني مسح أي بيانات حلال محلية
    // سابقة عند الإقلاع، ولا تحميل قاعدة محلية ولا نسخ دورية.
    await wipeShepherdLocalData();
    if (location.hash !== '#/sync') location.hash = '#/sync';
  } else {
    try { await loadAll(); _internalWrite++; try { await fixStaleMonitoringPregnancies(); } finally { _internalWrite--; } } catch (e) { toast('خطأ تحميل: ' + e.message); }
  }
  buildNav();
  // تجديد صامت عند الفتح إن انتهى access؛ بلا طلب دخول وبلا حجب الشاشة
  if (_liveRefresh && loadSyncSettings().enabled) {
    ensureLiveSession().then(ok => { if (ok) { if (internetVersionVisible()) startInboxWatch(); render(); } }).catch(() => {});
  } else if (_netVisible && _liveJwt && loadSyncSettings().enabled) startInboxWatch();
  showLoading(false);
  if (!location.hash) location.hash = '#/home';
  render();
  ensureNotifPermissionOnce();   // أفضل جهد، غير مُنتظَرة — لا تُبطئ فتح التطبيق
  autoRotateBackup().catch(() => {});   // نسخة دورية مرة باليوم + بانر المجلد عند الإقلاع
}

async function init() {
  setRouteLang('ar');
  watchTextOverrides(); applyTextOverrides(document.body);
  document.getElementById('backBtn').addEventListener('click', goBack);
  document.getElementById('guideBtn').addEventListener('click', showAppIcon);   // شعار التطبيق ← عرض الأيقونة بحجمها الطبيعي
  document.getElementById('quickBtn').addEventListener('click', () => setHash('#/quick'));       // ⋮ الخدمات والعمليات
  document.getElementById('settingsBtn').addEventListener('click', () => setHash('#/settings'));  // ☰ الإعدادات والإدارة
  window.addEventListener('hashchange', () => { if (me && me.is_active) render(); });
  // إشارة توفّر تحديث (يطلقها updater.js): نقطة حمراء على أيقونة ☰ وإبراز البطاقة
  const onUpdSignal = () => { if (!me || !me.is_active) return; buildNav(); if (['settings', 'sync'].includes(parseHash().name)) render(); };
  window.addEventListener('mrahi-update-available', onUpdSignal);
  window.addEventListener('mrahi-update-applied', onUpdSignal);
  // تحرير موارد الوسائط (كاميرا/ميكروفون) عند الخلفية أو الخروج — تنظيف عميق للذاكرة
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseMedia(); });
  window.addEventListener('pagehide', releaseMedia);
  window.addEventListener('freeze', releaseMedia);   // WebView bfcache
  try { const P = window.Capacitor && window.Capacitor.Plugins; if (P && P.App && P.App.addListener) P.App.addListener('appStateChange', s => { if (s && s.isActive === false) releaseMedia(); }); } catch (e) {}

  // التطبيق محلي بالكامل — قاعدة بيانات على الجهاز (IndexedDB)، بلا إنترنت ولا خادم
  startLocalMode();
}

init();
