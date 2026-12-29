'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');
const updater = require('../updater.js');

const A = (id, extra) => Object.assign({ id, status: 'present', type: 'sheep', sex: 'female', source: 'purchased', pen_id: 1 }, extra);
const counted = (a) => a._counted !== false;   // محتسَبة افتراضياً إلا إن عُلّمت بغير ذلك
const ids = (arr) => arr.map((a) => a.id);

/* ===== الترتيب ===== */
test('ترتيب الترقيم يقرأ الأرقام العربية والفارسية', () => {
  const arr = [A(1, { code: '١٢' }), A(2, { code: '3' }), A(3, { code: '۷' })];
  assert.deepEqual(ids(L.sortAnimals(arr, 'code', 'asc')), [2, 3, 1]);
  assert.deepEqual(ids(L.sortAnimals(arr, 'code', 'desc')), [1, 3, 2]);
  assert.equal(L.codeNumOf({ code: 'وسم ٤٥' }), 45);
  assert.equal(L.codeNumOf({ code: 'بلا رقم' }), null);
});

test('ترتيب الترقيم: بلا رقم آخر القائمة في الاتجاهين، وكاسر تعادل ثابت', () => {
  const arr = [A(9, { code: '' }), A(5, { code: 'B12' }), A(3, { code: 'A12' }), A(7, { code: 'A12' })];
  assert.deepEqual(ids(L.sortAnimals(arr, 'code', 'asc')), [3, 7, 5, 9]);
  assert.deepEqual(ids(L.sortAnimals(arr.slice().reverse(), 'code', 'asc')), [3, 7, 5, 9]);
  assert.equal(ids(L.sortAnimals(arr, 'code', 'desc')).at(-1), 9);
});

test('ترتيب العمر بتاريخ الميلاد الفعلي لا الأشهر الكاملة', () => {
  // نفس العمر بالأشهر الكاملة تقريباً، لكن أياماً مختلفة
  const arr = [A(1, { birth: '2026-01-20' }), A(2, { birth: '2026-01-05' }), A(3, { birth: null })];
  assert.deepEqual(ids(L.sortAnimals(arr, 'age', 'desc')), [2, 1, 3]);  // الأكبر أولاً
  assert.deepEqual(ids(L.sortAnimals(arr, 'age', 'asc')), [1, 2, 3]);   // الأصغر أولاً، وبلا تاريخ أخيراً
});

test('ترتيب تاريخ الإدخال بالاتجاهين ولا يعدّل الأصل', () => {
  const arr = [A(2), A(1), A(3)];
  assert.deepEqual(ids(L.sortAnimals(arr, 'entry', 'desc')), [3, 2, 1]);
  assert.deepEqual(ids(L.sortAnimals(arr, 'entry', 'asc')), [1, 2, 3]);
  assert.deepEqual(ids(arr), [2, 1, 3]);
});

/* ===== الفلاتر ===== */
test('فلتر الجنس «الكل» (فارغ) لا يخفي الذكور', () => {
  const arr = [A(1, { sex: 'male', purpose: 'sire' }), A(2, { sex: 'female' })];
  assert.deepEqual(ids(L.filterAnimals(arr, { sexSel: [] }, counted)), [1, 2]);
  assert.deepEqual(ids(L.filterAnimals(arr, { sexSel: ['female'] }, counted)), [2]);
});

test('المصدر والغرض بُعدان مستقلان: معدّ للبيع لا يختفي من فلتر مصدره', () => {
  const bornSale = A(1, { source: 'born', designation: 'sale' });
  const born = A(2, { source: 'born' });
  const boughtSale = A(3, { source: 'purchased', purpose: 'sale' });
  const arr = [bornSale, born, boughtSale];
  // داخل المصدر «أو»: إنتاج أو مشترى يشمل المعدّ للبيع منهما
  assert.deepEqual(ids(L.filterAnimals(arr, { sourceSel: ['born', 'purchased'] }, counted)), [1, 2, 3]);
  assert.deepEqual(ids(L.filterAnimals(arr, { sourceSel: ['born'] }, counted)), [1, 2]);
  // وبين الأبعاد «و»: إنتاج ومعدّ للبيع
  assert.deepEqual(ids(L.filterAnimals(arr, { sourceSel: ['born'], saleOnly: true }, counted)), [1]);
  assert.deepEqual(ids(L.filterAnimals(arr, { saleOnly: true }, counted)), [1, 3]);
  assert.deepEqual(ids(L.filterAnimals(arr, { sourceSel: [] }, counted)), [1, 2, 3]);
  // توافق اختيار قديم محفوظ
  assert.deepEqual(ids(L.filterAnimals(arr, { sourceSel: ['sale'] }, counted)), [1, 3]);
  assert.deepEqual(ids(L.filterAnimals(arr, { sourceSel: ['born', 'sale'] }, counted)), [1, 2]);
  // اختيار كل قيم البعد = الكل بتمثيل واحد
  assert.deepEqual(L.normalizeFilterSelection(['male', 'female'], L.SEX_VALUES), []);
  assert.deepEqual(L.normalizeFilterSelection(['female'], L.SEX_VALUES), ['female']);
});

test('فلاتر طبيعية: نوع/حظيرة/إنتاج/حالة', () => {
  const arr = [
    A(1, { type: 'goat' }),
    A(2, { pen_id: null }),
    A(3, { source: 'born' }),
    A(4, { source: 'born', _counted: false }),
    A(5, { status: 'sold' }),
  ];
  assert.deepEqual(ids(L.filterAnimals(arr, { type: 'goat' }, counted)), [1]);
  assert.deepEqual(ids(L.filterAnimals(arr, { noPenOnly: true }, counted)), [2]);
  assert.deepEqual(ids(L.filterAnimals(arr, { productionOnly: true }, counted)), [3, 4]); // الإنتاج بدون المشترى: محتسبة وتابعة أمها
  assert.deepEqual(ids(L.filterAnimals(arr, {}, counted)), [1, 2, 3, 4]);
});

test('طلب المواليد من الرئيسية يتجاوز إخفاء غير المحتسَبة والفلاتر المحفوظة', () => {
  const applied = L.applyPendingAnimalRequest(
    { type: 'goat', sourceSel: ['purchased'], sexSel: ['female'], noPenOnly: true, productionOnly: true },
    { kind: 'newborn', sex: 'all' });
  assert.deepEqual(applied.state, { type: '', sourceSel: ['born'], sexSel: [], saleOnly: false, noPenOnly: false, productionOnly: false, penId: '', unnumberedOnly: false, codeSearch: '' });
  const arr = [
    A(1, { source: 'born', _counted: false, pen_id: null }),               // مولود غير محتسَب بلا حظيرة
    A(2, { source: 'born', _counted: false, designation: 'sale' }),       // مولود معدّ للبيع
    A(3, { source: 'born' }),                                              // مولود محتسَب: ليس «حديثاً»
    A(4, { source: 'purchased', _counted: false }),
  ];
  const list = L.filterAnimals(arr, Object.assign({}, applied.state, {
    onlyRealNewborn: applied.onlyRealNewborn, showUncounted: false,
  }), counted);
  assert.deepEqual(ids(list), [1, 2]);
});

test('طلب «في الحظيرة» يصفّر الفلاتر فيطابق عدد البطاقة', () => {
  const applied = L.applyPendingAnimalRequest(null, { kind: 'counted' });
  const arr = [A(1), A(2, { _counted: false }), A(3, { sex: 'male', pen_id: null, type: 'camel' })];
  const list = L.filterAnimals(arr, Object.assign({}, applied.state, {
    onlyCounted: applied.onlyCounted, showUncounted: false,
  }), counted);
  assert.deepEqual(ids(list), [1, 3]);
});

/* ===== بحث القوائم ===== */
test('بحث القوائم: تطبيع عربي وكلمات متعددة وكلمات مفتاحية', () => {
  const cats = [
    { title: '⚙️ إعدادات الحظيرة — التصنيف والحظائر', items: [
      ['🏠 الحظائر (إضافة/تعديل)', '#/pens', 'حظيرة فرعية نقل'],
      ['🔃 ترتيب عرض القوائم', '#/herdsettings', 'فرز تصاعدي تنازلي'],
    ] },
    { title: '💾 بياناتي وحفظها', items: [['💾 النسخ الاحتياطي', '#/backup', 'استعادة']] },
  ];
  assert.equal(L.searchMenuItems(cats, 'حظيره')[0][1], '#/pens');       // ة/ه
  assert.equal(L.searchMenuItems(cats, 'ترتيب القوائم')[0][1], '#/herdsettings');
  assert.equal(L.searchMenuItems(cats, 'استعاده')[0][1], '#/backup');  // كلمة مفتاحية
  assert.deepEqual(L.searchMenuItems(cats, 'غير موجود'), []);
  assert.deepEqual(L.searchMenuItems(cats, '  '), []);
});

/* ===== مقارنة إصدارات التحديث ===== */
test('مقارنة الإصدارات كاملة لا الرقم الأخير فقط', () => {
  assert.equal(L.compareVersions('1.1.0', '1.0.999'), 1);
  assert.equal(L.compareVersions('2.0.0', '1.9.9'), 1);
  assert.equal(L.compareVersions('1.0.203', '1.0.99'), 1);
  assert.equal(L.compareVersions('1.0.5', '1.0.5'), 0);
  assert.equal(L.compareVersions('1.0', '1.0.0'), 0);
  assert.equal(L.isNewerVersion('1.0.6', '1.0.5'), true);
  assert.equal(L.isNewerVersion('1.0.5', '1.0.6'), false);
  assert.equal(L.isNewerVersion('', '1.0.0'), false);
  // نفس المنطق في updater.js فعلياً
  assert.equal(updater.isNewerVersion('1.1.0', '1.0.999'), true);
  assert.equal(updater.compareVersions('1.0.5', '1.0.5'), 0);
});

test('طلب بطاقة معد للبيع يصفّر الفلاتر ويختار للبيع فقط', () => {
  const r = L.applyPendingAnimalRequest(null, { kind: 'sale' });
  assert.deepEqual(r.state.sourceSel, []);
  assert.equal(r.state.saleOnly, true);
  assert.equal(r.state.type, '');
  assert.deepEqual(r.state.sexSel, []);
});

test('فلتر المواليد يستخدم تعريف المولود من التطبيق (ذكر صغير محتسَب يظهر)', () => {
  const male = { id: 1, status: 'present', source: 'born', sex: 'male' };
  const adult = { id: 2, status: 'present', source: 'born', sex: 'female' };
  const counted = () => true;   // الكل محتسَب (قاعدة الاحتساب للإناث فقط مثلاً)
  const r = L.filterAnimals([male, adult], { onlyRealNewborn: true, isNewborn: a => a.id === 1 }, counted);
  assert.deepEqual(r.map(a => a.id), [1]);
});

test('الإنتاج عندي بدون المشترى يشمل المحتسَبة وتابعة أمها ويستبعد المشترى والمجهول', () => {
  const young = { id: 1, status: 'present', source: 'born', sex: 'male' };
  const grown = { id: 2, status: 'present', source: 'born', sex: 'female' };
  const bought = { id: 3, status: 'present', source: 'purchased', sex: 'female' };
  const unknown = { id: 4, status: 'present', source: '', sex: 'female' };
  const r = L.filterAnimals([young, grown, bought, unknown], { productionOnly: true }, () => true);
  assert.deepEqual(r.map(a => a.id), [1, 2]);
  assert.equal(L.sourceKindLabel('purchased'), 'مشترى');
});

test('فلتر حظيرة معينة لا يتداخل مع نوع آخر أو حظيرة أخرى', () => {
  const arr=[A(1,{type:'camel',pen_id:2}),A(2,{type:'goat',pen_id:2}),A(3,{type:'camel',pen_id:3}),A(4,{type:'camel',pen_id:null})];
  assert.deepEqual(ids(L.filterAnimals(arr,{type:'camel',penId:2},counted)),[1]);
  assert.deepEqual(ids(L.filterAnimals(arr,{penId:'none'},counted)),[4]);
  const g=L.groupAnimals([arr[1],arr[0],arr[2]],['camel','goat'],a=>'حظيرة '+a.pen_id);
  assert.deepEqual(g.map(x=>[x.type,x.penId,x.items.length]),[['camel',2,1],['camel',3,1],['goat',2,1]]);
});
test('الولادات الجديدة أحدث أولاً وعدّ الجنس يطابق المجموع والفحل اختياري', () => {
  const arr=[A(1,{source:'born',sex:'male',birth:'2026-12-20'}),A(2,{source:'born',sex:'female',birth:'2026-12-24'}),A(3,{source:'purchased',birth:'2026-12-25'})];
  const r=L.recentBirths(arr,a=>a.source==='born',10);
  assert.deepEqual([r.total,r.male,r.female,ids(r.items)],[2,1,1,[2,1]]);
  assert.equal(L.normalizeFatherName('  '),'');
  assert.equal(L.normalizeFatherName(' فحل ٧ '),'فحل ٧');
});

test('كل أنواع النسخ مصنفة وملفها خارجي ثابت للموازية', () => {
  assert.equal(L.MIRROR_BACKUP_FILE, 'حلالي-موازية.json');
  assert.equal(L.backupKindOf('حلالي-موازية.json'), 'mirror');
  assert.equal(L.backupKindOf('حلالي-تلقائية-2026-12-25.json'), 'periodic');
  assert.equal(L.backupKindOf('حلالي-نسخة-2026-12-25.json'), 'manual');
  assert.equal(L.backupKindOf('حلالي-نسخة-داخلية-7.json'), 'manual');
  assert.equal(L.backupKindOf('حلالي-قبل-الاستعادة-2026-12-25.json'), 'pre-restore');
  assert.equal(L.backupKindOf('حلالي-مشاركة-2026-12-25.json'), 'share');
  assert.equal(L.backupKindOf('حلالي-تبادل-معلومات-2026-12-25.json'), 'exchange');
  assert.equal(L.backupKindOf('حلالي-بهائم-2026-12-25.csv'), 'export');
  assert.equal(L.backupKindLabel('mirror'), 'موازية');
});
test('منع تكرار ملفات النسخ بالاسم وعدّ الاستعادة بالأعداد', () => {
  const files = L.dedupeBackupFiles([
    { name: 'حلالي-موازية.json', mtime: 1, size: 10 },
    { name: 'حلالي-موازية.json', mtime: 2, size: 20 },
    { name: 'حلالي-نسخة-1.json', mtime: 3, size: 5 },
    null, {},
  ]);
  assert.deepEqual(files.map(f => [f.name, f.size]), [['حلالي-نسخة-1.json', 5], ['حلالي-موازية.json', 20]]);
  const c = L.restoreCounts({ animals: [1, 2], births: [1], vaccinations: [1, 2, 3], treatments: [] });
  assert.deepEqual([c.animals, c.births, c.vaccinations, c.treatments, c.total], [2, 1, 3, 0, 6]);
  assert.equal(L.restoreCounts(null).total, 0);
});

test('استعادة نسخة قديمة ناقصة الحقول: ترقية وإضافة فارغة بلا فشل', () => {
  const old = { animals: [
      { id: 1, species: 'goat', gender: 'أنثى', tag: 'A1' },
      { id: 2, type: 'camel', sex: 'ذكر', birth_date: '2026-01-01', sire: 'فحل' },
      null, 'تالف',
    ],
    births: [{ id: 5, mother_id: 1 }] };
  const { payload, report } = L.normalizeRestorePayload(old);
  assert.equal(payload.animals.length, 2);
  assert.equal(report.skipped, 2);
  assert.ok(report.upgraded >= 4 && report.addedFields > 10);
  assert.deepEqual([payload.animals[0].type, payload.animals[0].sex, payload.animals[0].code,
    payload.animals[0].status, payload.animals[0].pen_id, payload.animals[0].father_name],
    ['goat', 'female', 'A1', 'present', null, '']);
  assert.deepEqual([payload.animals[1].sex, payload.animals[1].birth, payload.animals[1].father_name],
    ['male', '2026-01-01', 'فحل']);
  assert.equal(payload.births[0].offspring_id, null);
  assert.equal(payload.expenses, undefined); // مجموعة غائبة لا تمسح الحالية
  assert.deepEqual(payload.settings, {
    mrahi_internet_version_visible: '0',
    mrahi_members_local: '[]', mrahi_current_member: 'owner',
    mrahi_messages_local: '[]', mrahi_approval_requests: '[]',
    mrahi_text_overrides_bn: '{}', mrahi_edit_unlock_permanent: '0',
  });
  assert.equal(report.counts.animals, 2);
});
test('استعادة نسخة حالية كاملة تبقى كما هي', () => {
  const cur = { animals: [{ id: 1, code: 'B2', name: 'ناقة', type: 'camel', sex: 'female',
      status: 'present', source: 'born', birth: '2026-12-01', pen_id: 3, father_name: 'فحل' }],
    births: [], vaccinations: [], treatments: [], settings: { x: '1' } };
  const { payload, report } = L.normalizeRestorePayload(cur);
  assert.equal(payload.animals[0].code, 'B2');
  assert.equal(payload.animals[0].pen_id, 3);
  assert.equal(report.upgraded, 0);
  assert.equal(L.normalizeRestorePayload(null).payload, null);
  assert.equal(L.normalizeRestorePayload({}).payload, null);
});

test('عدد كل شريحة فلتر يطابق قائمتها من التعريف نفسه', () => {
  const arr=[A(1,{type:'camel',sex:'male',source:'born',pen_id:2}),A(2,{type:'goat',sex:'female',source:'purchased',pen_id:2}),A(3,{type:'camel',sex:'female',source:'purchased',pen_id:null,designation:'sale'}),A(4,{type:'goat',sex:'male',source:'gift',pen_id:3})];
  const base={type:'',sourceSel:[],sexSel:[],noPenOnly:false,productionOnly:false,penId:''};
  assert.equal(L.filterCount(arr,base,{type:'camel'},counted),L.filterAnimals(arr,{...base,type:'camel'},counted).length);
  assert.equal(L.filterCount(arr,base,{type:'camel'},counted),2);
  assert.equal(L.filterCount(arr,{...base,type:'camel'},{sexSel:['female']},counted),1);
  assert.equal(L.filterCount(arr,base,{sourceSel:['sale']},counted),1);
  assert.equal(L.filterCount(arr,base,{noPenOnly:true,penId:''},counted),1);
  assert.equal(L.filterCount(arr,base,{productionOnly:true},counted),1);
});

test('شرائح الفلاتر بعدّ واجهات: سيناريو لقطتي المالك حرفياً (مشترى/ذكر ثم إضافة أنثى)', () => {
  // موجود كله 48: مشترى 19 (ذكر 1 وأنثى 18)، إنتاج 28 منها 7 معدّة للبيع،
  // إهداء 1، والذكور كلهم 11 — أعداد اللقطتين قبل الإصلاح وبعده.
  const arr = [];
  let id = 0;
  const add = (n, o) => { for (let i = 0; i < n; i++) arr.push(A(++id, o)); };
  add(1, { source: 'purchased', sex: 'male' });
  add(18, { source: 'purchased', sex: 'female' });
  add(9, { source: 'born', sex: 'male' });
  add(12, { source: 'born', sex: 'female' });
  add(7, { source: 'born', sex: 'female', designation: 'sale' });
  add(1, { source: 'gift', sex: 'male' });
  assert.equal(arr.length, 48);
  const facet = (opts, dim, v) => L.filterFacetCount(arr, opts, dim, v, counted);
  // اللقطة الأولى: مصدر مشترى + جنس ذكر — الظاهر 1
  const st1 = { sourceSel: ['purchased'], sexSel: ['male'] };
  assert.equal(L.filterAnimals(arr, st1, counted).length, 1);
  // عدد الأنثى ضمن المشترى 18 قبل اختيارها (كان 19 نتيجة تبديل مضلّلة)
  assert.equal(facet(st1, 'sex', 'female'), 18);
  assert.equal(facet(st1, 'sex', 'male'), 1);
  assert.equal(facet(st1, 'sex', ''), 19);
  // أعداد المصدر ضمن الذكور: الكل 11 ومشترى 1 وإنتاج 9 وإهداء 1 ومجهول 0
  assert.equal(facet(st1, 'source', ''), 11);
  assert.equal(facet(st1, 'source', 'purchased'), 1);
  assert.equal(facet(st1, 'source', 'born'), 9);
  assert.equal(facet(st1, 'source', 'gift'), 1);
  assert.equal(facet(st1, 'source', 'unknown'), 0);
  // اللقطة الثانية: إضافة أنثى — الظاهر يزيد 1 إلى 19 وأعداد الشرائح لا تنهار
  const st2 = { sourceSel: ['purchased'], sexSel: ['male', 'female'] };
  assert.equal(L.filterAnimals(arr, st2, counted).length, 19);
  assert.equal(facet(st2, 'sex', 'female'), 18);
  assert.equal(facet(st2, 'sex', 'male'), 1);
  assert.equal(facet(st2, 'sex', ''), 19);
  // أعداد المصدر ضمن الجنسين: الكل 48 ومشترى 19 وإنتاج 28 وإهداء 1
  assert.equal(facet(st2, 'source', ''), 48);
  assert.equal(facet(st2, 'source', 'purchased'), 19);
  assert.equal(facet(st2, 'source', 'born'), 28);
  assert.equal(facet(st2, 'source', 'gift'), 1);
  // مجموع قيم البعد الواحد = الكل في ذلك البعد، وكل شريحة تساوي قائمتها وحدها
  assert.equal(['born', 'purchased', 'gift', 'unknown'].reduce((n, k) => n + facet(st2, 'source', k), 0), 48);
  assert.equal(facet(st1, 'sex', 'female'),
    L.filterAnimals(arr, { sourceSel: ['purchased'], sexSel: ['female'] }, counted).length);
  // مسح الفلاتر يرجع موجود كله، والمعدّ للبيع بُعد غرض مستقل عدده 7
  assert.equal(L.filterAnimals(arr, { sourceSel: [], sexSel: [] }, counted).length, 48);
  assert.equal(L.filterCount(arr, st2, { saleOnly: true }, counted), 0);
  assert.equal(L.filterCount(arr, { sourceSel: [], sexSel: [] }, { saleOnly: true }, counted), 7);
});


test('طباعة فلتر سطر واحد: قسما مرقّمة/غير مرقّمة، داخل كل قسم العمر ثم الأم', () => {
  const sex=x=>x.sex==='female'?'أنثى':'ذكر';
  const st=x=>({sold:'مباعة',dead:'نافقة',present:'موجودة'})[x.status]||'';
  const place=x=>L.herdPlaceLabel(x, a=>a._counted!==false);
  const row=(a,mother,age,alert)=>L.filterPrintRow(a,mother,age,sex,st,place,alert||'');
  // مثال صورة المالك حرفياً: أنثى الأم 24 تابع 3 شهر، في سطر واحد
  const kid={id:6,sex:'female',source:'born',status:'present',code:'',birth:'2026-09-27',_counted:false};
  assert.equal(L.filterPrintLine(row(kid,{code:'24'},'3 شهر'),5),'6. أنثى الأم: 24 تابع 3 شهر');
  const rows=[
    row({id:1,code:'22',sex:'female',status:'present',birth:'2024-01-01',_counted:true},null,'سنتان'),
    row({id:2,code:'9',sex:'male',status:'present',birth:'2026-09-27',_counted:true},{code:'٣٠'},'3 شهر'),
    row(kid,{code:'24'},'3 شهر'),
    row({id:7,sex:'male',source:'born',status:'present',code:'',birth:'2026-09-27',_counted:false},{code:'10'},'3 شهر'),
    row({id:8,sex:'female',source:'born',status:'present',code:'',birth:'2026-09-27',_counted:false},null,'3 شهر'),
    row({id:9,sex:'female',source:'born',status:'present',code:'',birth:'2025-09-27',_counted:true},{code:'99'},'سنة','متطابقة وتختلف في الاحتساب — أصلحها'),
  ];
  const txt=L.filterPrintText('الحلال','ماعز • كل الحظائر',rows,'2026/12/27','asc');
  assert.match(txt,/العدد: 6/);
  assert.match(txt,/الترتيب داخل القسم: العمر تصاعدي \(الأصغر أولاً\) ثم الأم/);
  assert.match(txt,/مرقّمة \(2\)\n1\. 9 ذكر الأم: ٣٠ بالحظيرة 3 شهر\n2\. 22 أنثى بالحظيرة سنتان/);
  // غير المرقّمة: الأصغر أولاً، وداخل نفس العمر الأم 10 ثم 24 ثم بلا أم؛ الأكبر آخراً
  assert.match(txt,/غير مرقّمة \(4\)\n1\. ذكر الأم: 10 تابع 3 شهر\n2\. أنثى الأم: 24 تابع 3 شهر\n3\. أنثى تابعة لأمها 3 شهر\n4\. أنثى الأم: 99 بالحظيرة سنة\n   ⚠️ متطابقة وتختلف في الاحتساب — أصلحها/);
  assert.doesNotMatch(txt,/المصدر|شرح الاحتساب|الإنجاب|عضو حظيرة|احتسابها/);
  // عكس اتجاه العمر من شريط الترتيب: الأكبر أولاً داخل القسم
  const desc=L.filterPrintText('الحلال','',rows,'2026/12/27','desc');
  assert.match(desc,/الترتيب داخل القسم: العمر تنازلي \(الأكبر أولاً\) ثم الأم/);
  assert.ok(desc.indexOf('22 أنثى') < desc.indexOf('9 ذكر'));
  assert.ok(desc.indexOf('الأم: 99') < desc.indexOf('الأم: 10'));
  // قسم فارغ لا عنوان له، ومجموع القسمين = العدد الكلي
  const only=L.filterPrintText('الحلال','',[rows[2]],'2026/12/27','asc');
  assert.match(only,/غير مرقّمة \(1\)/); assert.doesNotMatch(only,/^مرقّمة \(/m);
  const sections=L.filterPrintSections(rows,'asc');
  assert.equal(sections.reduce((n,x)=>n+x.rows.length,0),rows.length);
  // تفصيل قديم مختصر بلا إنجاب
  assert.deepEqual(L.filterPrintDetail(kid,[kid],{code:'24'},'3 شهر',sex,st,null,place),
    [['الجنس','أنثى'],['الأم','24'],['الحالة','تابع'],['العمر','3 شهر']]);
});

test('فلتر غير مرقّمة والبحث في الرقم بأعداد تطابق القائمة', () => {
  const arr=[A(1,{code:'١٠٠'}),A(2,{code:'101'}),A(3,{}),A(4,{code:'  '})];
  const base={type:'',sourceSel:[],sexSel:[],noPenOnly:false,productionOnly:false,penId:''};
  assert.equal(L.filterAnimals(arr,{...base,unnumberedOnly:true},counted).length,2);
  assert.equal(L.filterCount(arr,base,{unnumberedOnly:true},counted),2);
  assert.deepEqual(L.filterAnimals(arr,{...base,codeSearch:'100'},counted).map(a=>a.id),[1]);
  assert.deepEqual(L.filterAnimals(arr,{...base,codeSearch:'١٠'},counted).map(a=>a.id),[1,2]);
});

test('رابط الأم/الفحل النصّي: مطابقة فريدة فقط، والمتشابه لا يتحول لرابط', () => {
  const arr=[
    {id:1,code:'١٠٠',sex:'female',type:'goat'},
    {id:2,code:'100',sex:'female',type:'sheep'},
    {id:3,name:'الفحل',sex:'male',type:'goat'},
    {id:4,name:'الفحل',sex:'male',type:'goat'},
    {id:5,code:'200',sex:'male',type:'goat'},
  ];
  assert.equal(L.uniqueAnimalByText(arr,'100','female','goat').id,1);
  assert.equal(L.uniqueAnimalByText(arr,'١٠٠','female','sheep').id,2);
  assert.equal(L.uniqueAnimalByText(arr,'100','female',''),null);
  assert.equal(L.uniqueAnimalByText(arr,'الفحل','male','goat'),null);
  assert.equal(L.uniqueAnimalByText(arr,'200','male','goat').id,5);
  assert.equal(L.uniqueAnimalByText(arr,'','female','goat'),null);
  assert.equal(L.uniqueAnimalByText(arr,'999','female','goat'),null);
});

test('تعارض الرقم واللون: نفس الرقم واللون ممنوع، ولون مختلف مسموح', () => {
  const arr=[
    {id:1,code:'١٠٠',tag_color:'أحمر',status:'present'},
    {id:2,code:'100',tag_color:'أزرق',status:'present'},
    {id:3,code:'0100',tag_color:'أحمر',status:'present'},
    {id:4,code:'200',tag_color:'',status:'sold'},
    {id:5,code:'',tag_color:'',status:'present'},
  ];
  assert.equal(L.normalizeAnimalCode('٠١٠٠'),'100');
  assert.deepEqual(L.findCodeColorConflicts(arr,{code:'100',tag_color:'أحمر'}).map(a=>a.id),[1,3]);
  assert.deepEqual(L.findCodeColorConflicts(arr,{code:'100',tag_color:'أخضر'}),[]);
  assert.deepEqual(L.findCodeColorConflicts(arr,{code:'١٠٠',tag_color:'أحمر'},1).map(a=>a.id),[3]);
  assert.deepEqual(L.findCodeColorConflicts(arr,{code:'200',tag_color:''}),[]);
  assert.deepEqual(L.findCodeColorConflicts(arr,{code:'',tag_color:''}),[]);
  const groups=L.codeColorConflictGroups(arr);
  assert.equal(groups.length,1); assert.equal(groups[0].items.length,2); assert.equal(groups[0].color,'أحمر');
  const batch=L.batchCodeColorConflicts(arr,[{code:'300',tag_color:'أحمر'},{code:'٣٠٠',tag_color:'أحمر'},{code:'100',tag_color:'أزرق'}]);
  assert.equal(batch.length,2); assert.equal(batch[0].withinBatch,true); assert.equal(batch[1].existing[0].id,2);
});

test('فروقات المتعارضة: تاريخ الترقيم والولادة وانضمامها للحظيرة بلا اختراع', () => {
  // مولودة: الترقيم من تاريخ إدخالها (لا code_date قديم)، والانضمام ببلوغ عمر الاحتساب
  const born = L.conflictDates({ source:'born', birth:'2026-09-18', created_at:'2026-09-20T10:00:00' }, 7);
  assert.equal(born.codeDate, '2026-09-20'); assert.equal(born.codeDateIsEntry, true);
  assert.equal(born.joinedDate, '2027-04-18'); assert.equal(born.joinedKind, 'maturity');
  // مشترى: الانضمام بتاريخ الشراء، والترقيم الصريح يقدَّم على الإدخال
  const bought = L.conflictDates({ source:'purchased', buy_date:'2025-01-05', code_date:'2025-02-01', created_at:'2025-03-01T00:00:00' }, 7);
  assert.equal(bought.codeDate, '2025-02-01'); assert.equal(bought.codeDateIsEntry, false);
  assert.equal(bought.joinedDate, '2025-01-05'); assert.equal(bought.joinedKind, 'buy');
  // انضمام مسجل صراحة يقدَّم على كل مشتق، وفارغ كلياً يرجع فارغاً (يُحذف من البطاقة)
  const rec = L.conflictDates({ source:'born', birth:'2026-01-01', joined_date:'2026-06-01' }, 7);
  assert.equal(rec.joinedDate, '2026-06-01'); assert.equal(rec.joinedKind, 'recorded');
  const empty = L.conflictDates({}, 7);
  assert.equal(empty.codeDate, null); assert.equal(empty.joinedDate, null);
  // نسخة قديمة بلا الحقلين: تُضاف فارغة عند الاستعادة فلا تفشل ولا تُختم
  const norm = L.normalizeRestorePayload({ animals:[{ id:1, code:'48', status:'present' }] });
  assert.equal(norm.payload.animals[0].code_date, null);
  assert.equal(norm.payload.animals[0].joined_date, null);
});

test('تعارض الرقم والشكل واللون: شكل أو لون مختلف مسموح، ونفس الثلاثة ممنوع', () => {
  const arr=[
    {id:1,code:'100',tag_shape:'دائري',tag_color:'أحمر',tag_place:'ear',status:'present'},
    {id:2,code:'100',tag_shape:'مربع',tag_color:'أحمر',tag_place:'neck',status:'present'},
    {id:3,code:'١٠٠',tag_shape:'دائري',tag_color:'أزرق',tag_place:'ear',status:'present'},
  ];
  // نفس الرقم واللون بشكل مختلف: مسموح (لا يطابق إلا صاحب الشكل نفسه)
  assert.deepEqual(L.findCodeColorConflicts(arr,{code:'100',tag_shape:'مثلث',tag_color:'أحمر'}),[]);
  assert.deepEqual(L.findCodeColorConflicts(arr,{code:'100',tag_shape:'دائري',tag_color:'أحمر'}).map(a=>a.id),[1]);
  assert.deepEqual(L.findCodeColorConflicts(arr,{code:'100',tag_shape:'دائري',tag_color:'أخضر'}),[]);
  // مكان الرقم وصف لا يدخل مفتاح التعارض
  assert.deepEqual(L.findCodeColorConflicts(arr,{code:'100',tag_shape:'دائري',tag_color:'أحمر',tag_place:'neck'}).map(a=>a.id),[1]);
  assert.equal(L.codeColorConflictGroups(arr).length,0);
  const batch=L.batchCodeColorConflicts(arr,[{code:'300',tag_shape:'دائري',tag_color:'أحمر'},{code:'٣٠٠',tag_shape:'مربع',tag_color:'أحمر'},{code:'300',tag_shape:'دائري',tag_color:'أحمر'}]);
  assert.equal(batch.length,1); assert.equal(batch[0].withinBatch,true);
  // نسخة قديمة بلا مكان/تواريخ/داخلي: تُضاف فارغة، وأسماء قديمة تُرقّى
  const norm=L.normalizeRestorePayload({animals:[{id:9,code:'48',status:'present',birth_date:'2026-01-01',numbering_date:'2026-02-01',join_date:'2026-03-01',code_place:'neck'}]});
  const a=norm.payload.animals[0];
  assert.deepEqual([a.birth,a.code_date,a.joined_date,a.tag_place,a.tag_shape,a.tag_color,a.counted,a.created_at,a.updated_at],
    ['2026-01-01','2026-02-01','2026-03-01','neck','','',null,null,null]);
});

test('ترتيب الإدخال: الرقم وكل ما يخصه بمربع واحد متقارب، والتواريخ بتاريخ اليوم قابلة للتعديل', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'app.css'), 'utf8');
  // مربع واحد يجمع نوع المعرّف والرقم واللون والشكل والمكان وتاريخي الترقيم والانضمام في إضافة/تعديل البهيمة
  const box = app.slice(app.indexOf('id="numCard"'), app.indexOf('id="bornRows"'));
  for (const id of ['f_kind','f_code','f_tagcolor','f_tagshape','f_tagplace','f_codedate','f_joineddate']) assert.ok(box.includes(id), id);
  assert.ok(box.includes("a ? a.code_date : todayStr()"));
  assert.ok(box.includes("a.joined_date && String(a.joined_date).slice(0,10) <= todayStr()")); // انضمام مستقبلي لا يُعرض فعلياً
  // بطاقات المواليد ومداخل الترقيم المفردة/الجماعية بالمربع نفسه وتاريخ ترقيم اليوم
  for (const frag of ["prefix + '_codedate_' + i, todayStr()", "'of_codedate', todayStr()", "'b_codedate', todayStr()", "'bk_codedate', todayStr()", "'bk_joineddate', todayStr()"]) assert.ok(app.includes(frag), frag);
  assert.ok((app.match(/num-box/g) || []).length >= 5);
  // أسطر متقاربة مع بقاء لمس 44px
  assert.ok(css.includes('.num-grid')); assert.ok(css.includes('min-height: 44px'));
});

test('ترتيب تاريخ الترقيم والانضمام وعدد الإنجاب بالاتجاهين، وبلا تاريخ آخر القائمة', () => {
  const arr = [
    A(1, { code_date: '2026-03-01', joined_date: '2025-01-01' }),
    A(2, { code_date: '2026-01-01', joined_date: '2026-06-01' }),
    A(3, { code_date: null, joined_date: null }),
    A(4, { code_date: '٢٠٢٦-02-01', joined_date: '2025-06-01' }),
  ];
  assert.deepEqual(ids(L.sortAnimals(arr, 'code_date', 'asc')), [2, 4, 1, 3]);
  assert.deepEqual(ids(L.sortAnimals(arr, 'code_date', 'desc')), [1, 4, 2, 3]);
  assert.deepEqual(ids(L.sortAnimals(arr, 'joined_date', 'asc')), [1, 4, 2, 3]);
  assert.deepEqual(ids(L.sortAnimals(arr, 'joined_date', 'desc')), [2, 4, 1, 3]);
  const counts = { 1: 5, 2: 0, 3: 2, 4: 5 };
  assert.deepEqual(ids(L.sortAnimals(arr, 'offspring', 'desc', counts)), [1, 4, 3, 2]);
  assert.deepEqual(ids(L.sortAnimals(arr, 'offspring', 'asc', (a) => counts[a.id])), [2, 3, 1, 4]);
  assert.deepEqual(ids(arr), [1, 2, 3, 4]);   // لا يعدّل الأصل ولا العدد
});

test('شريط الترتيب ظاهر فوق قوائم الفلاتر كلها بأساسه واتجاهه', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'app.css'), 'utf8');
  for (const k of ['code', 'age', 'code_date', 'joined_date', 'offspring']) assert.ok(app.includes(`{ k: '${k}'`), k);
  assert.ok(app.includes('sortBasisLabel()'));
  assert.ok((app.match(/sortBarHtml\(/g) || []).length >= 6);   // تعريف + الحلال/الأرشيف/الفحول/الإناث/المواليد
  assert.ok((app.match(/bindSortBar\(screen/g) || []).length >= 5);
  assert.ok(css.includes('.sort-bar select') && css.includes('min-height:44px'));
});

test('معاينة توحيد الوسم الأصفر العريض: أعداد متطابقة وتعرض ناتج قبل التنفيذ', () => {
  const target = { tag_color: 'أصفر', tag_shape: 'وسم أذن عريض', tag_place: 'ear' };
  const arr = [
    A(1, { code: '48', tag_color: '', tag_shape: '', tag_place: '' }),
    A(2, { code: '٤٨', tag_color: 'أحمر', tag_shape: 'دائري', tag_place: 'ear' }),
    A(3, { code: '49', tag_color: 'أصفر', tag_shape: 'وسم أذن عريض', tag_place: 'ear' }),
    A(4, { code: '', tag_color: '', tag_shape: '', tag_place: '' }),
    A(5, { code: '50', status: 'sold', tag_color: '', tag_shape: '', tag_place: '' }),
    A(6, { code: '60', idkind: 'tag', tag_color: '', tag_shape: 'كي ناري', tag_place: 'body' }),
    A(7, { code: '70', idkind: 'chip', tag_color: '', tag_shape: '', tag_place: '' }),
    A(8, { code: 'أم الخير', idkind: 'name', tag_color: '', tag_shape: '', tag_place: '' }),
  ];
  const p = L.bulkTagPreview(arr, target);
  assert.equal(p.numbered, 4);                    // أي مرقّمة في كل السجلات، والمباعة ضمنها
  assert.equal(p.numberedPresent, 3);
  assert.equal(p.numberedOther, 1);
  assert.equal(p.already, 1);
  assert.deepEqual(ids(p.toChange), [1, 2, 5]);   // الوسم/الشريحة/الاسم لا تُمسّ
  assert.equal(p.numbered, p.already + p.toChange.length);
  assert.equal(p.conflictGroups.length, 1);       // 48 و٤٨ يتعارضان بعد التوحيد
  assert.equal(p.conflictAnimals, 2);
  assert.equal(arr[0].tag_color, '');              // المعاينة لا تغيّر البيانات
});

test('الرقم يُعرض كوسم بشكله ولونه، وافتراضي الإضافة آخر إضافة ثم وسم المالك', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'app.css'), 'utf8');
  assert.ok(app.includes("OWNER_TAG = { tag_color: 'أصفر', tag_shape: 'وسم أذن عريض', tag_place: 'ear' }"));
  assert.ok(app.includes('function tagHtml(a)'));
  assert.ok(app.includes("tagHtml(a) + (a.name"));          // display يعرض الوسم بدل رقم عادي
  assert.ok(app.includes('displayText(a)'));                 // النصي للتنبيهات والطباعة والمشاركة
  for (const cls of ['shape-paddle', 'shape-paddle-sm', 'shape-round', 'shape-square', 'shape-oval', 'shape-triangle', 'shape-diamond', 'shape-hexagon', 'shape-octagon', 'shape-shield', 'shape-drop', 'shape-leaf', 'shape-crescent', 'shape-arrow', 'shape-medal', 'shape-strip', 'shape-collar', 'shape-chain']) assert.ok(css.includes('.ear-tag.' + cls), cls);
  assert.ok(app.includes('mrahi_last_tag'));                 // افتراضي آخر إضافة
  assert.ok((app.match(/lastTagDefaults\(\)/g) || []).length >= 8);
  // التوحيد الجماعي: نسخة خارجية قبل التنفيذ ولا تغيير لتاريخ الترقيم
  assert.ok(app.includes("saveManualBackupExternal('قبل توحيد الوسم الأصفر العريض', true)"));
  assert.ok(app.includes('_keepCodeDate: true'));
  assert.ok(app.includes('bulkTagPreview(C.animals, OWNER_TAG)'));
});

test('كل الألوان والأشكال المعروفة للترقيم موجودة ولكل شكل رسمه', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  for (const c of ['أصفر','فيروزي','ذهبي','فضي','كحلي','عنابي','زيتوني','ليموني','مرجاني','خزامي','بيج','كريمي']) assert.ok(app.includes(`'${c}'`), c);
  for (const sh of ['وسم أذن عريض','وسم طويل ضيق','وسم أذن صغير','راية عريضة','زر/قرص','زر إلكتروني','شريط حلقي','مشبك معدني','سوار رجل','بطاقة طوق','مدالية','طوق عريض','سلسلة']) assert.ok(app.includes(`'${sh}'`), sh);
  // لا أشكال اجتهادية ما تباع في السوق في قائمة الخيارات
  const def = app.match(/const TAG_SHAPES_DEF = \[(.*?)\];/)[1];
  for (const sh of ['مثلث','معيّن','خماسي','سداسي','ثماني','شبه منحرف','درع','قطرة','ورقة شجر','هلال','سهم','نجمة','قلب','دائري','بيضاوي','مربع','مستطيل']) assert.ok(!def.includes(`'${sh}'`), sh);
});

test('وسم الأذن العريض مثل صورة المالك والأشكال والألوان ظاهرة في الإضافة والتعديل', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'app.css'), 'utf8');
  // SVG بعنق وزر وثقب وجسم عريض ورقم كبير
  assert.ok(app.includes('function paddleTagSvg'));
  assert.ok(app.includes('viewBox="0 0 64 74"'));
  assert.ok(css.includes('.ear-tag .paddle-svg'));
  // لا قوائم نصية للون/الشكل في أي مدخل ترقيم
  assert.ok(!app.includes("fSelect('لون الرقم/الوسم'"));
  assert.ok(!app.includes("fSelect('شكل الرقم/الوسم'"));
  // المنتقيان في المداخل الستة: مواليد/إضافة وتعديل/نتاج/ولادة/جماعية/إدارة
  for (const id of ['f_tagcolor', 'f_tagshape', 'of_tagcolor', 'of_tagshape', 'b_tagcolor', 'b_tagshape', 'bk_tagcolor', 'bk_tagshape', 'cf_color', 'cf_shape']) assert.ok(app.includes("'" + id + "'"), id);
  assert.ok(app.includes("tagColorField('لون الرقم', prefix + '_tagcolor_' + i"));
  assert.ok(app.includes("tagShapeField('شكل الرقم/الوسم (صورة)', prefix + '_tagshape_' + i"));
  // اللون مكتوب بلونه والأبيض بحدود، والشكل مرسوم بمعاينة
  assert.ok(app.includes('class="tag-color-name'));
  assert.ok(css.includes('.tag-color-name.white'));
  assert.ok(app.includes('tag-shape-preview'));
  assert.ok(css.includes('.tag-pick button.sel'));
  assert.ok(css.includes('.ear-tag.shape-flag') && css.includes('.ear-tag.shape-long'));
  // أشكال أخرى حقيقية مرسومة SVG + أشكال وسم صورة بلا لون + أماكن أوسع
  for (const sh of ['وسم طويل ضيق','راية عريضة','زر إلكتروني','شريط حلقي','مشبك معدني','سوار رجل','بطاقة طوق','كي بارد','كي ناري','قص أذن','وشم أذن','دهان']) assert.ok(app.includes(sh), sh);
  assert.ok(app.includes('function shapeTagSvg') && app.includes('function wasmSvg'));
  assert.ok(app.includes("a.idkind === 'name'") && app.includes("a.idkind === 'tag'"));
  for (const pl of ['سوار بالرجل','على الجسم','على القرن']) assert.ok(app.includes(pl), pl);
});

test('الأشكال والألوان قائمة منسدلة تنكمش وتتمدد وافتراضيها آخر حفظ تم', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'app.css'), 'utf8');
  // منكمشة افتراضياً: رأس بالمختار وسهم وشبكة مخفية، والاختيار يطويها
  assert.ok(app.includes('class="tag-pick-toggle" aria-expanded="false"'));
  assert.ok(app.includes('role="listbox" hidden'));
  assert.ok(app.includes("closest('.tag-pick-toggle')"));
  assert.ok(app.includes('box.hidden = true;'));
  assert.ok(css.includes('.tag-pick-toggle'));
  assert.ok(css.includes('.tag-pick-wrap .tag-pick[hidden]'));
  // آخر حفظ تم: إضافة وتعديل ترقيم يحدّثان الافتراضي، واختبار الإدارة يبدأ منه
  assert.ok(app.includes('function rememberLastTag(a)'));
  assert.ok(app.includes("if (key === 'animals') rememberLastTag(obj);"));
  assert.ok(app.includes('rememberLastTag(Object.assign({}, rec, obj))'));
  assert.ok(app.includes("tagColorField('لون الرقم', 'cf_color', lastTagDefaults().tag_color)"));
  assert.ok(app.includes("tagShapeField('شكل الرقم/الوسم (صورة)', 'cf_shape', lastTagDefaults().tag_shape"));
});

test('فصل المعرّف: رقم لون وشكل ومكان، وسم شكل صورة ومكان بلا لون، اسم وحده', () => {
  assert.deepEqual(L.idKindFields('number'), { code: true, color: true, shape: true, place: true, date: true });
  assert.deepEqual(L.idKindFields('tag'), { code: true, color: false, shape: true, place: true, date: true });
  assert.deepEqual(L.idKindFields('name'), { code: true, color: false, shape: false, place: false, date: false });
  assert.deepEqual(L.idKindFields('none'), { code: false, color: false, shape: false, place: false, date: false });
});

test('الأم والأب من نفس نوع الحلال فقط: إبل لا تظهر لها أرقام الماعز', () => {
  const arr = [
    A(1, { type: 'camel', sex: 'female', code: '10' }),
    A(2, { type: 'goat', sex: 'female', code: '48' }),
    A(3, { type: 'camel', sex: 'male', purpose: 'sire', code: '7' }),
    A(4, { type: 'goat', sex: 'male', purpose: 'sire', code: '9' }),
    A(5, { type: 'sheep', sex: 'female', code: '48' }),
  ];
  assert.deepEqual(ids(L.parentCandidates(arr, 'camel', 'female', 0)), [1]);
  assert.deepEqual(ids(L.parentCandidates(arr, 'camel', 'male', 0)), [3]);
  assert.deepEqual(ids(L.parentCandidates(arr, 'goat', 'female', 2)), []);   // استثناء نفسها
  assert.deepEqual(L.parentCandidates(arr, '', 'female', 0), []);            // بلا نوع مختار لا قائمة أصلاً
  assert.equal(L.parentCandidates(arr, 'camel', 'female', 0).length, 1);     // العدد يطابق القائمة
  // فحل خارجي: نفس النوع فقط، ومجهول النوع لا يظهر لأي نوع
  assert.equal(L.sireMatchesType({ type: 'camel' }, 'camel'), true);
  assert.equal(L.sireMatchesType({ type: 'goat' }, 'camel'), false);
  assert.equal(L.sireMatchesType({ type: '' }, 'camel'), false);
  assert.equal(L.sireMatchesType({ type: 'camel' }, ''), false);
  const fs = require('node:fs'); const path = require('node:path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  // الإضافة/التعديل: الأم مفلترة بالنوع وتُبنى من جديد عند تغييره، وحماية عند الحفظ
  assert.ok(app.includes("mothersOfType(a ? a.type : (animalFilter || 'sheep'), id)"));
  assert.ok(app.includes("rebuildMotherSelect(val('f_type'), id)"));
  assert.ok(app.includes("showSaveError('الأم يجب أن تكون من نفس نوع الحلال"));
  // النتاج والولادة والتلقيح: الفحل بنوع الأم، والتلقيح بلا أم مختارة بلا قائمة فحول
  assert.ok(app.includes("sireSelectHtml('of_fatherSel'") && app.includes('mother.type'));
  assert.ok(app.includes("sireSelectHtml('b_sireSel'") && app.includes('mother ? mother.type : null'));
  assert.ok(app.includes("rebuildSireSelect('m_sireSel', mom ? mom.type : null"));
  assert.ok(!app.includes('!s.type || s.type === type'));   // لا فحل خارجي مجهول النوع في أي قائمة
});

test('مشاركة مباشرة أصلية وحفظ بتحديد المكان لنص الفلتر وPDF', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const java = fs.readFileSync(path.join(__dirname, '..', 'plugins/mrahi-save-folder/native/src/main/java/me/alaoufi/mrahi/savefolder/SaveFolderPlugin.java'), 'utf8');
  // أندرويد أصلي: قائمة مشاركة نص/ملف ومنتقي حفظ باسم، لا navigator.share وحده
  assert.ok(java.includes('public void shareText') && java.includes('Intent.ACTION_SEND'));
  assert.ok(java.includes('public void shareFile') && java.includes('FileProvider.getUriForFile'));
  assert.ok(java.includes('public void saveFileAs') && java.includes('Intent.ACTION_CREATE_DOCUMENT'));
  assert.ok(java.includes('saveFileAsResult') && java.includes('"place"'));
  // الواجهة: مشاركة مباشرة وحفظ بتحديد المكان للنص وPDF، ومكان ظاهر بعد الحفظ
  assert.ok(app.includes('📨 مشاركة مباشرة') && app.includes('nativeShareText'));
  assert.ok(app.includes('💾 حفظ ملف… تحديد المكان') && app.includes('saveFileWithPicker'));
  assert.ok(app.includes('📨 مشاركة PDF مباشرة') && app.includes('💾 حفظ PDF… تحديد المكان'));
  assert.ok(app.includes("info.innerHTML = '✅ حُفظ <b>'"));
  assert.ok(app.includes('حدّد المكان والاسم بنفسك قبل الحفظ'));
  assert.ok(!app.includes('لا مشاركة مباشرة هنا — نُسخ النص'));
  assert.ok(!app.includes('عند الحفظ يُحفظ في مجلد النسخ الخارجي'));
});


test('علاقات مركزية: قعود إبل وأم/أب نصّي فريد بنفس النوع، ولا خلط مع ماعز بنفس الرقم', () => {
  const arr = [
    A(1, { type:'camel', sex:'female', code:'10' }),
    A(2, { type:'goat', sex:'female', code:'10' }),
    A(3, { type:'camel', sex:'male', purpose:'sire', code:'7', name:'فحل الإبل' }),
    A(4, { type:'goat', sex:'male', purpose:'sire', code:'7' }),
    A(5, { type:'camel', sex:'male', source:'born', code:'', mother_name:'١٠', father_name:'٧' }),
    A(6, { type:'goat', sex:'female', source:'born', code:'22', mother_id:2, father_name:'7' }),
    A(7, { type:'camel', sex:'female', source:'born', code:'23', father_name:'7 - فحل الإبل' }),
  ];
  const idx = L.relationIndex(arr);
  assert.equal(idx.motherByChild[5].id, 1);          // قعود الإبل أمه ناقة 10 لا ماعز 10
  assert.equal(idx.fatherByChild[5].id, 3);
  assert.equal(idx.fatherByChild[6].id, 4);
  assert.equal(idx.fatherByChild[7].id, 3);          // صيغة قديمة رقم - اسم
  assert.deepEqual(ids(L.offspringOf(arr[0], arr, idx)), [5]);
  assert.deepEqual(ids(L.offspringOf(arr[2], arr, idx)), [5, 7]);
  assert.equal(idx.counts[3], 2); assert.equal(idx.counts[4], 1);
  // ترتيب الإنجاب من نفس العدّ
  assert.equal(ids(L.sortAnimals([arr[3], arr[2]], 'offspring', 'desc', idx.counts))[0], 3);
  // طباعة الفلتر مختصرة بلا إنجاب؛ الإنتاج في بطاقة البهيمة من نفس العلاقة
  const detail = L.filterPrintDetail(arr[2], arr, null, '', x => x.sex === 'male' ? 'ذكر' : 'أنثى', null, idx);
  assert.ok(!detail.some(f => /الإنجاب/.test(f[0])));
});

test('تشابه الأسماء/الأرقام أو اختلاف النوع: لا رابط ولا عدّ إنتاج', () => {
  const arr = [
    A(1, { type:'goat', sex:'male', code:'48' }),
    A(2, { type:'goat', sex:'male', code:'٤٨' }),
    A(3, { type:'goat', sex:'female', source:'born', father_name:'48' }),
    A(4, { type:'camel', sex:'female', source:'born', father_name:'48' }),
    A(5, { type:'goat', sex:'female', source:'born', father_id:1, father_name:'48' }),
  ];
  const idx = L.relationIndex(arr);
  assert.equal(idx.fatherByChild[3], undefined);     // متشابهان
  assert.equal(idx.fatherByChild[4], undefined);     // نوع آخر
  assert.equal(idx.fatherByChild[5].id, 1);          // ربط مباشر صريح يحسم
  assert.equal(idx.counts[1], 1); assert.equal(idx.counts[2], undefined);
});

test('فحل خارجي: نتاجه بنفس النوع فقط ولا يسرق نتاج فحل داخلي', () => {
  const ext = [{ id:'e1', type:'camel', code:'99' }, { id:'e2', type:'goat', code:'99' }, { id:'e3', type:'', code:'55' }];
  const arr = [
    A(1, { type:'camel', sex:'female', source:'born', father_name:'99' }),
    A(2, { type:'goat', sex:'female', source:'born', father_name:'99' }),
    A(3, { type:'camel', sex:'male', code:'88' }),
    A(4, { type:'camel', sex:'female', source:'born', father_name:'88' }),
    A(5, { type:'camel', sex:'female', source:'born', father_name:'55' }),
  ];
  assert.deepEqual(ids(L.externalSireOffspring(ext[0], arr, ext)), [1]);
  assert.deepEqual(ids(L.externalSireOffspring(ext[1], arr, ext)), [2]);
  assert.deepEqual(L.externalSireOffspring(ext[2], arr, ext), []);   // مجهول النوع
  assert.deepEqual(ids(L.externalSireOffspring({ id:'e9', type:'camel', code:'88' }, arr, ext.concat([{ id:'e9', type:'camel', code:'88' }]))), []);
});

test('لقطة المالك: 36 ماعزاً منها 28 محتسبة و8 غير، وقعود إبل واحد يظهر في إبل والكل', () => {
  const arr = [];
  for (let i = 1; i <= 36; i++) arr.push(A(i, { type:'goat', sex: i % 2 ? 'female' : 'male', source:'born', pen_id:2, _counted: i <= 28 }));
  arr.push(A(37, { type:'camel', sex:'male', source:'born', pen_id:3, _counted:false }));
  const base = { type:'', sourceSel:[], sexSel:['female'], noPenOnly:false, productionOnly:false, penId:2, unnumberedOnly:false, codeSearch:'', showUncounted:true };
  // تحت فلاتر لاصقة يختفي القعود — وهذا سبب الخلل؛ عدد النوع الحقيقي وضغطه بعد تصفير الثانوية يطابقان
  assert.equal(L.filterCount(arr, base, { type:'camel' }, counted), 0);
  const present = arr.filter(a => a.status === 'present');
  assert.equal(present.filter(a => a.type === 'camel').length, 1);
  assert.equal(present.filter(a => a.type === 'goat').length, 36);
  assert.equal(present.length, 37);
  const goats = present.filter(a => a.type === 'goat');
  assert.equal(goats.filter(counted).length, 28);
  assert.equal(goats.filter(a => !counted(a)).length, 8);
  const reset = { type:'camel', sourceSel:[], sexSel:[], noPenOnly:false, productionOnly:false, penId:'', unnumberedOnly:false, codeSearch:'', showUncounted:true };
  assert.deepEqual(ids(L.filterAnimals(arr, reset, counted)), [37]);
  assert.equal(L.filterAnimals(arr, { ...reset, type:'' }, counted).length, 37);
  assert.equal(L.filterAnimals(arr, { ...reset, type:'', sexSel:['male'] }, counted).filter(a => a.type === 'camel').length, 1);
});

test('عدد الشريحة الثانوية يساوي نتيجة تبديلها، وحظيرة فرعية وبحث رقم مطبّع', () => {
  const arr = [
    A(1, { type:'camel', sex:'male', source:'born', pen_id:11, code:'012' }),
    A(2, { type:'goat', sex:'female', source:'purchased', pen_id:2, code:'١٢٠' }),
    A(3, { type:'goat', sex:'female', source:'born', pen_id:99, code:'  ' }),
    A(4, { type:'goat', sex:'male', source:'gift', pen_id:null, code:'' }),
  ];
  const pens = [{ id:1, name:'رئيسية', parentId:null }, { id:11, name:'فرعية', parentId:1 }, { id:2, name:'ماعز', parentId:null }];
  const base = { type:'', sourceSel:[], sexSel:[], noPenOnly:false, productionOnly:false, penId:'', validPenIds:[1,11,2], showUncounted:true };
  const toggled = L.toggleSelection(['female'], 'male');
  assert.equal(L.filterCount(arr, { ...base, sexSel:['female'] }, { sexSel:toggled }, counted),
    L.filterAnimals(arr, { ...base, sexSel:toggled }, counted).length);
  assert.deepEqual(ids(L.filterAnimals(arr, { ...base, penId:1, penIds:L.penDescendantIds(pens, 1) }, counted)), [1]);
  assert.deepEqual(ids(L.filterAnimals(arr, { ...base, noPenOnly:true }, counted)), [3, 4]);   // يتيمة 99 = بلا حظيرة
  assert.deepEqual(ids(L.filterAnimals(arr, { ...base, codeSearch:'١٢' }, counted)), [1, 2]);
  assert.deepEqual(ids(L.filterAnimals(arr, { ...base, unnumberedOnly:true }, counted)), [3, 4]);
  assert.equal(L.animalInPen(arr[0], 1, pens), true);
  assert.equal(L.animalInPen(arr[2], 1, pens), false);
});

test('تعارض المعرّفات منفصل: شريحة ووسم ورقم بنفس الرقم لا يتعارضون، والوسم بلا لون في المرشح', () => {
  const arr = [
    A(1, { code:'22', idkind:'number', tag_shape:'وسم أذن عريض', tag_color:'' }),
    A(2, { code:'22', idkind:'chip' }),
    A(3, { code:'22', idkind:'tag', tag_shape:'كي ناري', tag_color:'أصفر' }),
  ];
  assert.equal(L.codeColorConflictGroups(arr).length, 0);
  const cand = L.normalizeIdCandidate({ code:'22', idkind:'tag', tag_shape:'وسم أذن عريض', tag_color:'أصفر' });
  assert.equal(cand.tag_color, '');
  assert.deepEqual(ids(L.findCodeColorConflicts(arr, { code:'22', idkind:'number', tag_shape:'وسم أذن عريض', tag_color:'' })), [1]);
  assert.deepEqual(L.findCodeColorConflicts(arr, { code:'22', idkind:'name' }), []);
});

test('استعادة: حقول مجهولة من نسخة أحدث تُحفظ لا تُحذف، وتكرار/غياب رقم لا يصادم العلاقات', () => {
  const { payload, report } = L.normalizeRestorePayload({ animals: [
    { id:1, code:'1', type:'goat', sex:'female', unknown_field:'x' },
    { id:1, code:'2', type:'goat', sex:'female' },
    { code:'3', type:'camel', sex:'male' },
  ], pregnancies: [{ id:9, animal_id:1, mating_id:5, bogus:1 }] });
  assert.equal(payload.animals.length, 3);
  assert.equal(new Set(payload.animals.map(a => a.id)).size, 3);
  assert.equal(payload.animals[0].unknown_field, 'x');   // لا حذف صامت لحقول نسخة أحدث
  assert.equal(payload.pregnancies[0].mating_id, 5);
  assert.ok(report.keptUnknownFields >= 2 && report.duplicateIds === 1 && report.missingIds === 1);
});

/* ===== الاحتساب المركزي وسببه وترتيب غير المرقّمة (ملاحظة المالك 2026-12-27) ===== */
const ctxGoat = { rule: { mode: 'age', age: 6, sex: 'both' }, matureAge: 6, ageMonths: () => 3, includeMales: true, includeSires: true };
test('توأما أم 34: سبب الاختلاف ظاهر — يدوي مقابل تتبع أمها، بلا تغيير بيانات', () => {
  const twinA = A(3, { type: 'goat', sex: 'female', source: 'born', code: '', mother_id: 34, birth: '2026-09-27' });
  const twinB = A(4, { type: 'goat', sex: 'female', source: 'born', code: '', mother_id: 34, birth: '2026-09-27', counted: true, counted_reason: 'فطام مبكر بقرار المالك', joined_date: '2026-12-20' });
  const ia = L.countedInfo(twinA, ctxGoat), ib = L.countedInfo(twinB, ctxGoat);
  assert.equal(ia.counted, false); assert.equal(ia.reason, 'young');
  assert.match(ia.label, /تتبع أمّها.*عمرها 3 من 6 شهر/);
  assert.equal(ib.counted, true); assert.equal(ib.reason, 'manual_in');
  assert.match(ib.label, /أُضيفت يدوياً للعدّ، انضمامها 2026\/12\/20/);
  const fn = (a) => L.countedInfo(a, ctxGoat).counted;
  const groups = L.countedAnomalyGroups([twinA, twinB], fn);
  assert.equal(groups.length, 1); assert.deepEqual(ids(groups[0]), [3, 4]);
  assert.equal(twinA.counted, undefined); assert.equal(twinB.counted, true); // كشف فقط، لا توحيد صامت
});
test('كشف اختلاف الشقيقات بكل الأنواع، ولا كشف عند اختلاف جنس/حالة/أم/ميلاد أو اتفاق الاحتساب', () => {
  const base = { sex: 'male', source: 'born', mother_id: 9, birth: '2026-01-01' };
  const fn = (a) => a.counted === true;
  for (const type of ['camel', 'sheep', 'goat', 'cow']) {
    assert.equal(L.countedAnomalyGroups([A(1, { ...base, type }), A(2, { ...base, type, counted: true })], fn).length, 1, type);
  }
  assert.equal(L.countedAnomalyGroups([A(1, base), A(2, { ...base, sex: 'female', counted: true })], fn).length, 0);
  assert.equal(L.countedAnomalyGroups([A(1, base), A(2, { ...base, status: 'sold', counted: true })], fn).length, 0);
  assert.equal(L.countedAnomalyGroups([A(1, base), A(2, { ...base, mother_id: 10, counted: true })], fn).length, 0);
  assert.equal(L.countedAnomalyGroups([A(1, base), A(2, { ...base, birth: '2026-02-01', counted: true })], fn).length, 0);
  assert.equal(L.countedAnomalyGroups([A(1, { ...base, counted: true }), A(2, { ...base, counted: true })], fn).length, 0);
  assert.equal(L.countedAnomalyGroups([A(1, { ...base, mother_id: null, mother_name: '34' }), A(2, { ...base, mother_id: null, mother_name: '34', counted: true })], fn).length, 1);
});
test('أسباب الاحتساب كلها من تعريف واحد: يدوي وإعداد وبلوغ ووضع يدوي وبلا ميلاد', () => {
  const at = (a, ctx) => L.countedInfo(a, ctx || ctxGoat);
  assert.equal(at(A(1, { counted: false, counted_reason: 'إخراج يدوي', birth: '2020-01-01' })).reason, 'manual_out');
  assert.equal(at(A(1, { status: 'sold', counted: true })).counted, false);
  assert.equal(at(A(1, { sex: 'male', purpose: 'sire', source: 'purchased' }), { ...ctxGoat, includeSires: false }).reason, 'sire_setting');
  assert.equal(at(A(1, { sex: 'male', source: 'purchased' }), { ...ctxGoat, includeMales: false }).reason, 'male_setting');
  assert.equal(at(A(1, { sex: 'male', source: 'born', birth: '2026-09-27' }), { ...ctxGoat, rule: { mode: 'age', age: 6, sex: 'female' } }).reason, 'young'); // مولود صغير تابع لأمه مهما كان جنسه
  assert.equal(at(A(1, { source: 'born', birth: '2026-01-01' }), { ...ctxGoat, ageMonths: () => 12 }).reason, 'mature');
  assert.equal(at(A(1, { source: 'born', birth: '2026-09-27' }), { ...ctxGoat, rule: { mode: 'manual', age: 0, sex: 'both' } }).reason, 'young');
  assert.equal(at(A(1, { source: 'purchased' }), { ...ctxGoat, rule: { mode: 'manual', age: 0, sex: 'both' } }).counted, true);
  assert.equal(at(A(1, { source: 'born', birth: null })).reason, 'no_birth_born');
  assert.equal(at(A(1, { source: 'born', birth: '2026-09-27' }), { ...ctxGoat, rule: { mode: 'age', age: 0, sex: 'both' } }).reason, 'young'); // بلا عمر قاعدة يبقى حد البلوغ
  assert.equal(at(A(1, { source: 'purchased', birth: '2026-09-27' }), { ...ctxGoat, rule: { mode: 'age', age: 0, sex: 'both' }, matureAge: 0 }).reason, 'no_age_rule');
});
test('فلتر غير مرقّمة المالك: 15 = 8 أنثى + 7 ذكر، والترتيب محتسبة ثم غير وداخلها العمر', () => {
  const arr = [];
  for (let i = 1; i <= 15; i++) arr.push(A(i, { type: 'goat', sex: i <= 8 ? 'female' : 'male', source: 'born', code: '', pen_id: 2,
    birth: '2026-' + String((i % 9) + 1).padStart(2, '0') + '-01', counted: i % 3 === 0 ? true : undefined }));
  arr.push(A(16, { type: 'goat', code: '29', pen_id: 2 })); // مرقّمة خارج الفلتر
  const fn = (a) => L.countedInfo(a, { ...ctxGoat, ageMonths: () => 3 }).counted;
  const list = L.filterAnimals(arr, { type: 'goat', unnumberedOnly: true, showUncounted: true }, fn);
  assert.equal(list.length, 15);
  assert.equal(list.filter(a => a.sex === 'female').length, 8);
  assert.equal(list.filter(a => a.sex === 'male').length, 7);
  const sorted = L.sortUnnumbered(list, 'desc', fn); // الأكبر عمراً أولاً داخل كل مجموعة
  const firstUncounted = sorted.findIndex(a => !fn(a));
  assert.ok(sorted.slice(0, firstUncounted).every(fn) && sorted.slice(firstUncounted).every(a => !fn(a)));
  assert.equal(sorted.filter(fn).length + sorted.filter(a => !fn(a)).length, 15);
  const births = (xs) => xs.map(a => a.birth);
  assert.deepEqual(births(sorted.slice(0, firstUncounted)), births(sorted.slice(0, firstUncounted)).slice().sort());
  const asc = L.sortUnnumbered(list, 'asc', fn);
  const fu = asc.findIndex(a => !fn(a));
  assert.deepEqual(births(asc.slice(fu)), births(asc.slice(fu)).slice().sort().reverse());
  // طباعة غير المرقّمة قسم واحد سطر لكل بهيمة، وعدد القسم = العدد الكلي
  const rows = list.map(a => L.filterPrintRow(a, { code: '34' }, '3 شهر',
    x => x.sex === 'female' ? 'أنثى' : 'ذكر', null, x => L.herdPlaceLabel(x, fn), ''));
  const text = L.filterPrintText('الحلال', 'ماعز • غير مرقّمة فقط', rows, '2026/12/27', 'desc');
  assert.match(text, /العدد: 15/);
  assert.match(text, /غير مرقّمة \(15\)/);
  assert.doesNotMatch(text, /^مرقّمة \(/m);
  assert.equal(text.split('\n').filter(l => /^\d+\. /.test(l)).length, 15);
  assert.doesNotMatch(text, /الاحتساب|المصدر|عضو حظيرة/);
});
test('تدقيق موسع يكشف فئات فاتت فحص الأعداد: علاقات وتواريخ وحالة ومعرّف وحمل', () => {
  const animals = [
    A(1, { type: 'goat', sex: 'female', code: '34', pen_id: 2 }),
    A(2, { type: 'goat', sex: 'female', source: 'born', code: '', mother_id: 1, birth: '2026-09-27', pen_id: 2 }),
    A(3, { type: 'goat', sex: 'female', source: 'born', code: '', mother_id: 1, birth: '2026-09-27', counted: true, counted_reason: 'فطام', pen_id: 2 }),
    A(4, { type: 'camel', sex: 'female', source: 'born', code: '', mother_id: 1, birth: '2027-01-01', pen_id: 99 }),
    A(5, { type: 'goat', sex: 'female', source: 'born', code: '', tag_color: 'أصفر', purpose: 'sire', status: 'sold', pen_id: 2 }),
    A(6, { type: 'goat', sex: 'male', code: '7', idkind: 'name', counted: false, counted_reason: 'إخراج', birth: '2020-01-01', pen_id: 2 }),
  ];
  const issues = L.dataQualityIssues(animals, { today: '2026-12-27', pens: [{ id: 2, type: 'goat' }],
    pregnancies: [{ id: 1, animal_id: 6 }, { id: 2, animal_id: 404 }],
    countedInfoOf: (a) => L.countedInfo(a, { ...ctxGoat, ageMonths: () => (a.id === 6 ? 80 : 3) }),
    matureAgeOf: () => 6, ageMonths: (b) => (b === '2020-01-01' ? 80 : 3) });
  const kinds = Object.fromEntries(issues.map(g => [g.kind, g.items.map(a => a.id)]));
  assert.deepEqual(kinds.counted_sibling, [2, 3]);
  assert.deepEqual(kinds.manual_young, [3]);
  assert.deepEqual(kinds.manual_mature_out, [6]);
  assert.deepEqual(kinds.mother_link, [4]);
  assert.deepEqual(kinds.born_no_mother, [5]);
  assert.deepEqual(kinds.pen_link, [4]);
  assert.deepEqual(kinds.dates, [4]);
  assert.deepEqual(kinds.status_dates, [5]);
  assert.deepEqual(kinds.identifier, [5, 6]);
  assert.deepEqual(kinds.sex_purpose, [5]);
  assert.equal(kinds.pregnancy_link.length, 2);
  // بيانات سليمة: لا إنذار كاذب
  assert.deepEqual(L.dataQualityIssues([animals[0], animals[1]], { today: '2026-12-27', pens: [{ id: 2, type: 'goat' }],
    countedInfoOf: (a) => L.countedInfo(a, ctxGoat), matureAgeOf: () => 6, ageMonths: () => 3 }), []);
});

test('تنبيه تطابق أم 34 وإصلاحه بخيارَي المالك: معاينة وسبب وتاريخ واختفاء التنبيه وتطابق الأعداد', () => {
  const base = { type: 'goat', sex: 'female', source: 'born', code: '', mother_id: 34, pen_id: 2, birth: '2026-09-27' };
  const twins = [A(3, base), A(4, { ...base, counted: true, counted_reason: 'فطام مبكر بقرار المالك', joined_date: '2026-12-20' })];
  const fn = (a) => L.countedInfo(a, ctxGoat).counted;
  assert.equal(L.countedAnomalyGroups(twins, fn).length, 1);
  // اختلاف الحظيرة يكسر التطابق فلا تنبيه
  assert.equal(L.countedAnomalyGroups([twins[0], { ...twins[1], pen_id: 3 }], fn).length, 0);
  for (const target of [true, false]) {
    const prev = L.countedFixPreview(twins, target);
    assert.equal(prev.total, 2);
    // محتسبات: واحدة تتغيّر؛ غير محتسبات: الاثنتان (الفارغ يصير صريحاً) ولا مطابقة أصلاً
    assert.equal(prev.toChange.length, target ? 1 : 2);
    assert.equal(prev.already.length, target ? 1 : 0);
    // إلغاء/فشل نسخة = لا تطبيق للمعاينة، والبيانات كما هي والتنبيه باقٍ
    assert.equal(twins[0].counted, undefined); assert.equal(twins[1].counted, true);
    assert.equal(L.countedAnomalyGroups(twins, fn).length, 1);
    const fixed = twins.map(a => prev.toChange.includes(a) ? L.applyCountedFix(a, target, '2026-12-27') : a);
    assert.equal(L.countedAnomalyGroups(fixed, fn).length, 0);
    assert.equal(fixed.filter(fn).length, target ? 2 : 0);
    const changed = fixed.find(a => a.counted_reason);
    assert.match(changed.counted_reason, /إصلاح تنبيه تطابق الشقيقات باختيار المالك/);
    assert.equal(changed.counted_changed_at, '2026-12-27');
    assert.match(L.countedInfo(changed, ctxGoat).label, /السبب:.*تاريخ التعديل اليدوي: 2026\/12\/27/);
    if (target) assert.equal(fixed[0].joined_date, '2026-12-27');
  }
  // بوابة النسخة الخارجية في واجهة الإصلاح قبل أي dbUpdate، وفشلها يمنع التنفيذ
  const app = require('node:fs').readFileSync(__dirname + '/../app.js', 'utf8');
  const modal = app.slice(app.indexOf('function countedFixModal'), app.indexOf('function countedFixModal') + 5000);
  assert.ok(modal.indexOf('saveManualBackupExternal') < modal.indexOf("dbUpdate('animals'"));
  assert.match(modal, /if \(!bk\.ok\)[\s\S]*لم يُنفَّذ الإصلاح الجماعي/);
  assert.match(app, /متطابقة وتختلف في الاحتساب — أصلحها/); // مختصر في القائمة والطباعة
  assert.match(app, /إحداهما خطأ على الأرجح\. أصلح بياناتك واجعلها متطابقة متناغمة/); // التفصيل في بطاقة البهيمة
});
test('أنماط متطابقة أخرى بحذر: اختلاف المصدر ينبّه، والغرض والترقيم لا إنذار كاذب، وحقول السبب تنجو من الاستعادة', () => {
  const base = { type: 'goat', sex: 'male', source: 'born', mother_id: 9, pen_id: 2, birth: '2026-01-01' };
  const fn = () => false;
  assert.deepEqual(L.identicalSiblingAlerts([A(1, base), A(2, { ...base, source: 'purchased' })], fn).map(x => x.kind), ['source']);
  assert.deepEqual(L.identicalSiblingAlerts([A(1, { ...base, purpose: 'sire', code: '1' }),
    A(2, { ...base, purpose: 'sale', designation: 'sale', code: '' })], fn), []);
  const { payload } = L.normalizeRestorePayload({ animals: [
    { id: 1, type: 'goat', counted: true, counted_reason: 'سبب', counted_changed_at: '2026-12-27' },
    { id: 2, type: 'goat' },
  ] });
  assert.equal(payload.animals[0].counted_reason, 'سبب');
  assert.equal(payload.animals[0].counted_changed_at, '2026-12-27');
  assert.equal(payload.animals[1].counted_reason, '');
  assert.equal(payload.animals[1].counted_changed_at, null);
});

test('المحتسَبة عضو حظيرة كامل بلا انعزال، وغير المحتسَبة تتبع أمها، والإنتاج بدون المشترى بأعداد متطابقة', () => {
  const ctx = { rule: { mode: 'age', age: 6, sex: 'female' }, matureAge: 6, ageMonths: () => 3, includeMales: true, includeSires: true };
  const countedYoungMale = A(1, { type: 'goat', sex: 'male', source: 'born', mother_id: 34, birth: '2026-09-27', pen_id: 2 });
  const following = A(2, { type: 'goat', sex: 'female', source: 'born', mother_id: 34, birth: '2026-09-27', pen_id: 2 });
  const bought = A(3, { type: 'goat', sex: 'female', source: 'purchased', pen_id: 2 });
  const gift = A(4, { type: 'goat', sex: 'male', source: 'gift', pen_id: 2 });
  const unknown = A(5, { type: 'goat', sex: 'female', source: '', pen_id: 2 });
  const soldProd = A(6, { type: 'goat', sex: 'female', source: 'born', status: 'sold', pen_id: 2 });
  const fn = (a) => L.countedInfo(a, ctx).counted;
  assert.equal(fn(countedYoungMale), false); // مولود عمره 3 تابع لأمه مهما كان جنسه
  assert.equal(L.isHerdMember(countedYoungMale, fn), false);
  assert.equal(L.isFollowingMother(countedYoungMale, fn), true);
  assert.equal(L.isFollowingMother(following, fn), true);
  assert.match(L.countedInfo(following, ctx).label, /تتبع أمّها ولا تُحسب فرد حظيرة/);
  const report = L.productionReport([countedYoungMale, following, bought, gift, unknown, soldProd], fn);
  assert.deepEqual(report.map(g => [g.kind, g.total, g.counted, g.following, g.male, g.female]), [
    ['production', 2, 0, 2, 1, 1], ['purchased', 1, 1, 0, 0, 1],
    ['gift', 1, 1, 0, 1, 0], ['unknown', 1, 1, 0, 0, 1],
  ]);
  assert.equal(report.reduce((n, g) => n + g.total, 0), 5);
  assert.equal(L.sourceKind(unknown), 'unknown');
  assert.match(L.sourceKindLabel('unknown'), /مجهول المصدر — يحتاج تصنيفاً/);
  assert.deepEqual(ids(L.filterAnimals([countedYoungMale, following, bought, unknown],
    { sourceSel: ['unknown'] }, fn)), [5]);
  // استعادة بلا مصدر: مجهول لا مشترى مفترض
  const { payload } = L.normalizeRestorePayload({ animals: [{ id: 9, type: 'goat' }] });
  assert.equal(payload.animals[0].source, '');
  assert.equal(L.sourceKind(payload.animals[0]), 'unknown');
  const app = require('node:fs').readFileSync(__dirname + '/../app.js', 'utf8');
  assert.match(app, /function isNewborn\(a\) \{ return isFollowingMother\(a\); \}/);
  assert.match(app, /الإنتاج عندي بدون المشترى/);
  assert.doesNotMatch(app, /a\.source \|\| 'purchased'/);
});

test('وسم المكان المختصر وعدد الحظيرة: بالحظيرة يدخل، تابع لأمه لا يدخل', () => {
  const fn = (a) => L.countedInfo(a, { ...ctxGoat, ageMonths: () => 3 }).counted;
  const arr = [
    A(1, { type:'goat', sex:'female', source:'born', code:'', mother_id:36, birth:'2026-09-27' }),
    A(2, { type:'goat', sex:'male', source:'born', code:'', mother_id:36, birth:'2026-09-27' }),
    A(3, { type:'goat', sex:'female', source:'born', code:'', mother_id:36, birth:'2026-09-27', counted:true, counted_reason:'فطام مبكر' }),
    A(4, { type:'goat', sex:'female', source:'purchased', code:'9', counted:false, counted_reason:'إخراج يدوي' }),
    A(5, { type:'goat', sex:'female', source:'purchased', code:'10', status:'sold' }),
  ];
  assert.equal(L.herdPlaceLabel(arr[0], fn), 'تابعة لأمها');
  assert.equal(L.herdPlaceLabel(arr[1], fn), 'تابع لأمه');
  assert.equal(L.herdPlaceLabel(arr[2], fn), 'بالحظيرة');
  assert.equal(L.herdPlaceLabel(arr[3], fn), 'خارج عدد الحظيرة');
  assert.equal(L.herdPlaceLabel(arr[4], fn), '');
  const present = arr.filter(a => a.status === 'present');
  assert.equal(present.filter(a => L.herdPlaceLabel(a, fn) === 'بالحظيرة').length, present.filter(fn).length);
  assert.equal(present.filter(fn).length, 1);
});

test('الرقم كتلة واحدة: 63 والأرقام الطويلة والتواريخ والأسعار لا تنكسر بين سطرين', () => {
  const fs = require('node:fs');
  const css = fs.readFileSync(__dirname + '/../app.css', 'utf8');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  assert.match(css, /\.row \{ display: grid; grid-template-columns: minmax\(7\.5rem, 38%\) minmax\(0, 1fr\);/); assert.match(css, /\.row \.k \{[^}]*min-width: 0; overflow-wrap: break-word; word-break: normal;/); // شبكة بعنوان ثابت، لا anywhere يكسر العربية حرفاً حرفاً
  assert.match(css, /\.row \.v\.v-num \{[^}]*white-space: nowrap;[^}]*word-break: keep-all; unicode-bidi: isolate;/);
  assert.match(css, /\.num-block, \.stat \.n, \.menu-count, \.ear-tag-num, \.id-chip \{ white-space: nowrap;/);
  assert.doesNotMatch(css, /\.card \{[^}]*overflow-wrap: anywhere;/);
  assert.match(app, /class="v v-num">\$\{list\.length\}/);
  assert.doesNotMatch(app, /grid-template-columns:(?:1fr 1fr|repeat\(3,1fr\))/);
  const plain = (v) => String(v).replace(/<[^>]*>/g, '').trim();
  const isNum = (v) => /^[+\-]?[0-9٠-٩۰-۹][0-9٠-٩۰-۹\s.,:%\/\-]*$/.test(plain(v))
    || /^[0-9٠-٩۰-۹]+\s*(شهر|أشهر|سنة|سنوات|يوم|أيام|ر\.س|ريال)?$/.test(plain(v));
  for (const v of ['63', '123456789', '2026/12/27', '12,500.75', '3 شهر', '٦٣']) assert.equal(isNum(v), true, v);
  assert.equal(isNum('ملاحظة طويلة فيها 63'), false);
});

test('الخارج سجل تاريخي متوقف: عمر عند الخروج لكل الحالات ولا احتساب ولا طباعة بعمر جارٍ', () => {
  const cases = [
    ['sold', { sale_date: '2026-06-15' }, 'العمر عند البيع'],
    ['dead', { dead_date: '2026-06-15' }, 'العمر عند النفوق'],
    ['given', { gift_date: '2026-06-15', gift_to: 'فلان' }, 'العمر عند الإهداء'],
    ['missing', { missing_date: '2026-06-15' }, 'العمر عند الفقد'],
    ['slaughtered', { slaughter_date: '2026-06-15' }, 'العمر عند الذبح'],
  ];
  for (const [status, extra, label] of cases) {
    const a = A(1, { type: 'goat', sex: 'female', source: 'born', code: '7', mother_id: 34,
      birth: '2025-01-15', status, counted: true, pen_id: 2, purpose: 'sale', ...extra });
    assert.equal(L.isExited(a), true, status);
    assert.equal(L.exitDateOf(a), '2026-06-15', status);
    assert.equal(L.exitAgeMonths(a), 17, status);
    assert.equal(L.exitAgeLabel(a), label, status);
    assert.equal(L.herdPlaceLabel(a, () => true), '', status);
    assert.equal(L.countedInfo(a, ctxGoat).counted, false, status);
    const row = L.filterPrintRow(a, { code: '34' }, '1 سنة و5 شهر', () => 'أنثى',
      x => ({ sold:'مباعة', dead:'نافقة', given:'اهداء', missing:'مفقودة', slaughtered:'ذُبحت' })[x.status],
      () => 'بالحظيرة', '');
    assert.equal(row.exitAgeMonths, 17, status);
    assert.doesNotMatch(L.filterPrintLine(row, 0), /بالحظيرة|تابع/);
  }
  assert.equal(L.isExited(A(2, { status: 'present' })), false);
  assert.equal(L.exitAgeMonths(A(3, { status: 'dead', birth: '2026-01-01' })), null); // بلا تاريخ خروج لا عمر مخترع
  // ترتيب طباعة الخارج بعمر الخروج لا بتاريخ الميلاد وحده
  const olderBirthYoungerExit = L.filterPrintRow(
    A(4, { code:'1', birth:'2024-01-01', status:'dead', dead_date:'2024-07-01' }), null, '6 شهر', ()=>'أنثى', ()=>'نافقة', null, '');
  const youngerBirthOlderExit = L.filterPrintRow(
    A(5, { code:'2', birth:'2025-01-01', status:'sold', sale_date:'2026-01-01' }), null, '1 سنة', ()=>'أنثى', ()=>'مباعة', null, '');
  assert.deepEqual(L.filterPrintSections([youngerBirthOlderExit, olderBirthYoungerExit], 'asc').flatMap(x=>x.rows.map(r=>r.id)), [5,4]); // مفصولة بالحالة: مباعة ثم نافقة
  // لا تنبيه احتساب لشقيقات خارجات ولو اختلف الحقل اليدوي المخزن
  const base = { type:'goat', sex:'female', source:'born', mother_id:34, birth:'2026-01-01', status:'dead', dead_date:'2026-06-01' };
  assert.equal(L.countedAnomalyGroups([A(6,base), A(7,{...base,counted:true})], a=>a.counted===true).length, 0);
  const app = require('node:fs').readFileSync(__dirname + '/../app.js', 'utf8');
  assert.match(app, /سجل تاريخي متوقف/);
  assert.match(app, /!exited && a\.birth && matureAgeFor\(a\.type\) \? row\('🌱 سنّ البلوغ/);
  assert.match(app, /!exited \? row\('الاحتساب في الحظيرة'/);
  assert.match(app, /const monPreg = exited \? null/);
  assert.match(app, /presentAnimal\(p\.animal_id\)/);
  assert.match(app, /ageLineOf\(a\)/);
});

test('فصل الأنواع والحظائر: إبل مباعة ظاهرة، وكل نوع بحظائره وخارجه والإجمالي بعد التفصيل', () => {
  const types = [{k:'camel',ar:'إبل'},{k:'sheep',ar:'غنم'},{k:'goat',ar:'ماعز'},{k:'cattle',ar:'بقر'}];
  const pens = [
    {id:1,name:'حظيرة الإبل',type:'camel'}, {id:2,name:'الماعز الأولى',type:'goat'},
    {id:3,name:'حظيرة مشتركة',type:''}, {id:4,name:'حظيرة غنم فارغة',type:'sheep'},
  ];
  const arr = [A(1,{type:'camel',sex:'male',status:'present',pen_id:1,code:'1'}),
    A(2,{type:'camel',sex:'female',status:'sold',pen_id:1,code:'2',sale_date:'2026-01-01'})];
  for (let i=0;i<44;i++) arr.push(A(100+i,{type:'goat',sex:i%2?'male':'female',status:'present',pen_id:i<40?2:3,code:String(i+1)}));
  for (let i=0;i<10;i++) arr.push(A(200+i,{type:'goat',sex:'female',status:'sold',pen_id:2,code:String(50+i),sale_date:'2026-01-01'}));
  for (let i=0;i<7;i++) arr.push(A(300+i,{type:'goat',sex:'female',status:'dead',pen_id:2,code:String(70+i),dead_date:'2026-01-01'}));
  arr.push(A(400,{type:'camel',sex:'female',status:'present',pen_id:3,code:'3'}));
  // لقطة المالك بلا الأخيرة: إبل موجود 1، ماعز موجود 44 محتسب 36، مباعة 11 فيها إبل، نافقة 7، إجمالي 63
  const ownerArr = arr.filter(a=>a.id!==400);
  const countedFn = a => a.type==='goat' && a.id>=100 && a.id<136;
  const bd = L.speciesBreakdown(ownerArr, types, pens, countedFn, a=>a.type==='camel'&&a.status==='present');
  assert.deepEqual(bd.sections.map(s=>s.label), ['إبل','ماعز']); // لا قسم غنم/بقر فارغ
  const camel = bd.sections[0], goat = bd.sections[1];
  assert.equal(camel.present.length,1); assert.equal(camel.counted.length,0);
  assert.equal(camel.byStatus.sold.length,1); assert.equal(camel.total,2);
  assert.equal(goat.present.length,44); assert.equal(goat.counted.length,36);
  assert.equal(goat.byStatus.sold.length,10); assert.equal(goat.byStatus.dead.length,7);
  assert.equal(goat.total,61);
  assert.equal(bd.present.length,45); assert.equal(bd.byStatus.sold.length,11);
  assert.equal(bd.byStatus.dead.length,7); assert.equal(bd.total,63);
  assert.equal(bd.present.length+bd.exited.length,bd.total);
  assert.equal(bd.sections.reduce((n,s)=>n+s.total,0),bd.total);
  assert.equal(bd.sections.reduce((n,s)=>n+(s.byStatus.sold?s.byStatus.sold.length:0),0),bd.byStatus.sold.length);
  assert.deepEqual(camel.pens.map(p=>[p.penName,p.items.length]), [['حظيرة الإبل',1]]);
  assert.deepEqual(goat.pens.map(p=>[p.penName,p.items.length]), [['الماعز الأولى',40],['حظيرة مشتركة',4]]);
  // حظيرة مشتركة فيها إبل وماعز: تظهر في قسم كل نوع بعدد نوعه وحده
  const bd2 = L.speciesBreakdown(arr, types, pens, countedFn, ()=>false);
  assert.equal(bd2.sections[0].pens.find(p=>p.penName==='حظيرة مشتركة').items.length,1);
  assert.equal(bd2.sections[1].pens.find(p=>p.penName==='حظيرة مشتركة').items.length,4);
  // فلتر حظيرة مفصول بالنوع لا يجمع الإبل مع الماعز في الحظيرة نفسها
  assert.deepEqual(ids(L.filterAnimals(arr,{penId:'camel|3',validPenIds:[1,2,3,4]},()=>true)),[400]);
  assert.equal(L.filterAnimals(arr,{penId:'goat|3',validPenIds:[1,2,3,4]},()=>true).length,4);
  // الطباعة: نوع ثم حظيرة/حالة ثم مرقّمة، ولا عنوان فارغ
  const rows = ownerArr.map(a=>L.filterPrintRow(a,null,'3 شهر',x=>x.sex==='male'?'ذكر':'أنثى',
    x=>({sold:'مباعة',dead:'نافقة'})[x.status]||'موجودة',()=>'بالحظيرة','',
    {typeLabel:a.type==='camel'?'إبل':'ماعز',typeOrder:a.type==='camel'?0:2,
     penName:a.status==='present'?(a.type==='camel'?'حظيرة الإبل':(a.pen_id===3?'حظيرة مشتركة':'الماعز الأولى')):''}));
  const text = L.filterPrintText('الحلال','كل الأنواع',rows,'2026/12/27','asc');
  assert.match(text,/إبل • 🏠 حظيرة الإبل • مرقّمة \(1\)/);
  assert.match(text,/إبل • مباعة • مرقّمة \(1\)/);
  assert.match(text,/ماعز • مباعة • مرقّمة \(10\)/);
  assert.match(text,/ماعز • نافقة • مرقّمة \(7\)/);
  assert.doesNotMatch(text,/غنم|بقر/);
  const app = require('node:fs').readFileSync(__dirname + '/../app.js', 'utf8');
  assert.match(app,/speciesBreakdown\(A\)/);
  assert.match(app,/الإجمالي العام — بعد التفصيل حسب النوع/);
  assert.match(app,/optgroup label=/);
  assert.match(app,/speciesBreakdown\(list\)\.sections/);
});

test('حفظ المولود: مهلة وفشل وإعادة محاولة وفارق ولادتين تنبيه لا منع', async () => {
  // فارق أقل من 4 شهور للماعز (حد 120 يوماً) ينبه، والتوائم والفارق الكافي لا ينبهان
  const chk = L.birthIntervalCheck(['2026-09-01'], '2026-12-27', 150);
  assert.equal(chk.diffDays, 117); assert.equal(chk.limitDays, 120); assert.equal(chk.previousDate, '2026-09-01');
  assert.equal(L.birthIntervalCheck(['2026-12-27'], '2026-12-27', 150), null); // توائم
  assert.equal(L.birthIntervalCheck(['2026-08-01'], '2026-12-27', 150), null); // فارق كافٍ
  assert.equal(L.birthIntervalCheck(['2026-02-01'], '2026-12-27', 390).limitDays, 360); // إبل
  // مهلة: بطء يرفض برسالة واضحة، ونجاح سريع يمر، وفشل يمر بسبب
  await assert.rejects(L.withTimeout(new Promise(r => setTimeout(r, 60)), 10, 'حفظ المولود'), /تأخر أكثر/);
  assert.equal(await L.withTimeout(Promise.resolve(7), 1000, 'الحفظ'), 7);
  await assert.rejects(L.withTimeout(Promise.reject(new Error('قاعدة ممتلئة')), 1000, 'الحفظ'), /قاعدة ممتلئة/);
  assert.match(L.saveErrorMessage(Object.assign(new Error('x تأخر'), { timeout: true })), /بيانات النموذج باقية.*لن يتكرر/);
  assert.match(L.saveErrorMessage(new Error('blocked: x')), /نسخة أخرى/);
  // الاستعادة تحفظ رمز عدم التكرار وتجاوز التنبيه
  const norm = L.normalizeRestorePayload({ animals: [{ id: 1, client_token: 't1', birth_interval_override: 'حُفظ رغم التنبيه' }],
    births: [{ id: 2, client_token: 't2', birth_interval_override: 'x' }] });
  assert.equal(norm.payload.animals[0].client_token, 't1');
  assert.equal(norm.payload.animals[0].birth_interval_override, 'حُفظ رغم التنبيه');
  assert.equal(norm.payload.births[0].client_token, 't2');
  // واجهة الحفظ: تقدم فوري، تنبيه قابل للتجاوز، رمز ثابت، لا تعطيل 15 ثانية
  const app = require('node:fs').readFileSync(__dirname + '/../app.js', 'utf8');
  const local = require('node:fs').readFileSync(__dirname + '/../local-db.js', 'utf8');
  assert.match(app, /جارٍ الحفظ… انتظر لحظات/);
  assert.match(app, /حفظ رغم التنبيه/);
  assert.match(app, /confirmBirthInterval/);
  assert.match(app, /formSaveToken\('of_save'/);
  assert.match(app, /formSaveToken\('b_save'/);
  assert.match(app, /refreshKeys\(\['animals', 'births', 'pregnancies'\]\)/);
  assert.doesNotMatch(app, /dataset.busy.*15000/);
  assert.match(local, /client_token/);
  assert.match(local, /onblocked/);
  // إنهاء الحفظ: خروج فوري ثم «تم الحفظ»، والتحديث بالخلفية لا قبل الخروج
  assert.match(app, /function finishSave\(message, exitFn, refreshFn\)/);
  assert.match(app, /exitFn\(\).*toast\(message, 4500\)/s);
  assert.ok(app.includes('finishSave(obj.source'));
  assert.match(app, /finishSave\('تم الحفظ ✅', goBack/);
  assert.doesNotMatch(app, /toast\('تم الحفظ ✅'\); await refreshKeys/);
  assert.ok(!app.includes('await refreshKeys([\'animals\', \'births\', \'pregnancies\']); screenAnimalDetail'));
  assert.match(app, /لم يثبت الحفظ في قاعدة البيانات/);
  assert.match(app, /saveErrorMessage\(e\)\);/);
  assert.match(app, /showSaveError\(shown\)/); // سبب الفشل حوار ثابت لا تنبيه يختفي
  assert.doesNotMatch(app, /confirm2\(`إضافة \$\{n\} مولوداً/); // لا تأكيد ثانٍ بعد تنبيه الفارق
  assert.doesNotMatch(app, /confirm2\(`إضافة \$\{codes\.length\} مولوداً/);
  assert.doesNotMatch(local, /await promisify\(os\.getAll\(\)\)/); // لا انتظار داخل معاملة الكتابة
});

test('بطاقة القائمة صف قصير متوازن ببيانات واضحة وزر إضافة لا يغطي آخر بطاقة', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const css = fs.readFileSync(__dirname + '/../app.css', 'utf8');
  assert.match(app, /class="card click animal-row"/);
  assert.match(app, /arOf\(TYPES, a\.type\).*sexTerm\(a\).*place/s);
  assert.match(app, /الأم:.*ageLineOf\(a\).*الإنجاب.*penLink\(a\)/s);
  assert.match(css, /\.animal-row \{ display:grid; grid-template-columns:auto minmax\(0,1fr\) auto;/);
  assert.match(css, /body\.has-fab #app \{ padding-bottom: calc\(154px/);
  assert.match(app, /document\.body\.classList\.add\('has-fab'\)/);
});

test('الغرض حقل واحد: قراءة القديم ذي الحقلين بلا فقد وكتابة متزامنة', () => {
  // سيناريو المالك: ذكر purpose=sale وdesignation=sale معاً = غرض واحد «معدّ للبيع»
  assert.equal(L.canonicalPurpose({ sex: 'male', purpose: 'sale', designation: 'sale' }), 'sale');
  assert.equal(L.purposeLabel({ sex: 'male', purpose: 'sale', designation: 'sale' }), '💰 معدّ للبيع');
  // قرار مالك 2026-12-27: غرض الفحل يظهر «فحل» فقط
  assert.equal(L.purposeLabel({ sex: 'male', purpose: 'sire', designation: 'raise' }), '🐏 فحل');
  // كل تركيبات القديم
  assert.equal(L.canonicalPurpose({ sex: 'male', purpose: 'sire', designation: 'sale' }), 'sire');
  assert.equal(L.canonicalPurpose({ sex: 'male', purpose: 'sale', designation: 'raise' }), 'sale');
  assert.equal(L.canonicalPurpose({ sex: 'male', purpose: '', designation: 'sale' }), 'sale');
  assert.equal(L.canonicalPurpose({ sex: 'female', purpose: '', designation: 'raise' }), 'raise');
  assert.equal(L.canonicalPurpose({ sex: 'female', purpose: 'sale', designation: '' }), 'sale');
  assert.equal(L.canonicalPurpose({ sex: 'male', purpose: '', designation: '' }), '');
  assert.equal(L.canonicalPurpose(null), '');
  // الكتابة: الحقلان متزامنان دائماً، وفلاتر البيع والفحل ترى النتيجة نفسها
  assert.deepEqual(L.purposeFields('male', 'sale'), { purpose: 'sale', designation: 'sale' });
  assert.deepEqual(L.purposeFields('male', 'sire'), { purpose: 'sire', designation: 'raise' });
  assert.deepEqual(L.purposeFields('male', 'raise'), { purpose: '', designation: 'raise' });
  assert.deepEqual(L.purposeFields('female', 'sale'), { purpose: '', designation: 'sale' });
  assert.deepEqual(L.purposeFields('female', 'sire'), { purpose: '', designation: 'raise' });
  assert.deepEqual(L.purposeFields('male', ''), { purpose: '', designation: '' });
  assert.equal(L.isForSale({ sex: 'male', ...L.purposeFields('male', 'sale') }), true);
  assert.equal(L.isForSale({ sex: 'male', ...L.purposeFields('male', 'sire') }), false);
  // واجهة: لا حقل ثانٍ في أي مدخل، وحقل واحد في الإضافة/التعديل/النتاج/الولادة/الصفوف
  const app = require('node:fs').readFileSync(__dirname + '/../app.js', 'utf8');
  assert.doesNotMatch(app, /MALE_PURPOSE|const DESIGN|_des_|f_design|of_des|b_des|غرض الذكر/);
  assert.match(app, /fSelect\('الغرض', prefix \+ '_purpose_' \+ i/);
  assert.match(app, /fSelect\('الغرض', 'f_purpose'/);
  assert.match(app, /fSelect\('الغرض', 'of_purpose'/);
  assert.match(app, /fSelect\('الغرض', 'b_purpose'/);
  assert.equal((app.match(/purposeFields\(/g) || []).length >= 6, true);
  // العرض واحد: بطاقة/تفاصيل/مشاركة/تعارض من purposeLabelOf
  assert.equal((app.match(/purposeLabelOf\(a\)/g) || []).length >= 4, true);
  // لا عبارة «فحل للقطيع» في الواجهة أو الدليل
  const guide = require('node:fs').readFileSync(__dirname + '/../guide.js', 'utf8');
  const logic = require('node:fs').readFileSync(__dirname + '/../logic.js', 'utf8');
  assert.doesNotMatch(app + guide + logic, /فحل للقطيع|فحول القطيع/);
  assert.match(app, /k: 'sire', ar: '🐏 فحل'/);
});

test('حفظ أم 27: لا تعطيل زر في الالتقاط، وبدء مرصود، وفشل صريح لا صامت', () => {
  const app = require('node:fs').readFileSync(__dirname + '/../app.js', 'utf8');
  // جذر العطل: disabled في مرحلة الالتقاط قبل وصول النقرة لمعالج الزر
  assert.doesNotMatch(app, /b\.dataset\.busy = '1'; b\.disabled = true;/);
  assert.match(app, /setTimeout\(\(\) => \{ if \(document\.body\.contains\(b\) && b\.dataset\.busy\) b\.disabled = true; \}, 0\)/);
  assert.match(app, /b\.dataset\.started = '1'/);
  assert.match(app, /لم يبدأ الحفظ — نقرة زر الحفظ لم تصل معالجه/);
  assert.match(app, /unhandledrejection/);
  assert.match(app, /saveFailureDialog/);
  // العدد الافتراضي 1 فلا حفظ بلا عدد، وخطأ العدد حوار ثابت لا تنبيه يختفي
  assert.match(app, /fInput\('العدد', 'of_count', '1'/);
  assert.match(app, /showSaveError\('أدخل عدد المواليد أولاً/);
  // تاريخ بشرطة مائلة من WebView يُقرأ في فارق الولادتين
  assert.notEqual(L.birthIntervalCheck(['2026/09/28'], '2026/12/27', 150), null);
});


test('تنبيهات البهيمة (جرس): علاج وتكرار علاج وأخرى، إنجاز يقدّم أو ينهي بلا تراكم', () => {
  const now = Date.parse('2026-12-27T09:00:00');
  const once = L.normalizeAnimalAlert({ id: 1, animal_id: 27, kind: 'treatment', title: 'جرعة', date: '2026-12-27', time: '08:00', repeat: 'once' });
  assert.equal(L.alertIsDue(once, now), true);
  assert.equal(L.alertAdvance(once, now).status, 'done');
  const rep = L.normalizeAnimalAlert({ id: 2, animal_id: 27, kind: 'repeat_treatment', title: 'مضاد', date: '2026-12-20', time: '08:00', repeat: 'every', every_days: 3 });
  const adv = L.alertAdvance(rep, now);           // فائتة متراكمة تُتخطى لموعد لاحق
  assert.equal(adv.status, 'active'); assert.equal(adv.date, '2026-12-29');
  const monthly = L.normalizeAnimalAlert({ id: 3, animal_id: 27, kind: 'other', title: 'قص', date: '2026-01-31', time: '08:00', repeat: 'monthly', end_date: '2026-03-31' });
  assert.equal(L.alertAdvance(monthly, Date.parse('2026-01-31T09:00:00')).date, '2026-02-28');
  const dailyEnd = L.normalizeAnimalAlert({ id: 4, animal_id: 27, kind: 'treatment', title: 'يومي', date: '2026-12-27', time: '08:00', repeat: 'daily', end_date: '2026-12-27' });
  assert.equal(L.alertAdvance(dailyEnd, now).status, 'done');
  assert.equal(L.alertRepeatLabel(rep), 'كل 3 يوم');
  // موقوف ومنتهٍ لا يحينان، والتأجيل يقدّم الموعد الفعلي
  assert.equal(L.alertIsDue({ ...once, status: 'paused' }, now), false);
  assert.equal(L.alertIsDue({ ...once, snoozed_until: '2026-12-28T08:00' }, now), false);
  // مواعيد إشعارات الجهاز مستقبلية فقط
  const occ = L.alertOccurrences({ ...rep, date: '2026-12-28' }, now, 3, 180);
  assert.equal(occ.length, 3); assert.ok(occ.every(t => t > now));
});

test('تنبيهات البهيمة: ترقية قديمة ناقصة بلا فشل وعدم تكرار عند إعادة الحفظ والنسخ', () => {
  const old = [
    { id: 5, animal_id: 27, title: 'قديم', date: '2026/12/28' },                    // بلا نوع/وقت/تكرار/حالة
    { id: 6, animal_id: 27, title: 'مكرر', date: '2026-12-28', client_token: 'al-1' },
    { id: 7, animal_id: 27, title: 'مكرر', date: '2026-12-28', client_token: 'al-1' },
    { title: 'بلا بهيمة', date: '2026-12-28' },
    { animal_id: 27, title: 'بلا تاريخ' },
    null, 'نص',
  ];
  const norm = L.normalizeAnimalAlerts(old);
  assert.equal(norm.length, 2);
  assert.equal(norm[0].kind, 'other'); assert.equal(norm[0].time, '08:00');
  assert.equal(norm[0].repeat, 'once'); assert.equal(norm[0].status, 'active');
  // مفتاح النسخ والاستعادة موجود في app.js وإعادة تعيين animal_id عند الاستعادة
  const app = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(app.includes("'mrahi_animal_alerts'"), 'تنبيهات البهائم تدخل النسخ الاحتياطية');
  assert.ok(app.includes('animal_id: idMap[x.animal_id]'), 'الاستعادة تعيد تعيين بهيمة التنبيه');
  assert.ok(app.includes('id="animalBell"') && app.includes('>🔔</button>'), 'أيقونة جرس واضحة بجانب اسم/رقم البهيمة');
  assert.ok(app.includes("aria-label=\"تنبيهات هذه البهيمة\""), 'الجرس موصوف لقارئ الشاشة');
  assert.ok(app.includes('animalAlertsModal(a)'), 'ضغط الجرس يفتح تنبيهات هذه البهيمة');
  assert.ok(app.includes('id="bellAdd"') && app.includes('function bellAddModal'), 'إضافة تنبيه من شاشة التنبيهات العامة باختيار البهيمة');
  assert.ok(app.includes('data-bellanimal'), 'إدارة تنبيهات البهيمة من شاشة التنبيهات العامة');
  assert.ok(app.includes('alertOccurrences(x, Date.now(), 12, 180)'), 'إشعارات جهاز مجدولة');
});

test('رجوع مباعة ونافقة للحظيرة: خيار أول وحقول خروج تُمسح واحتساب وتنبيهات تعود', () => {
  assert.deepEqual(L.ANIMAL_STATUS_OPTIONS.map(x => x.k), ['present', 'sold', 'dead', 'given', 'missing', 'slaughtered']);
  assert.equal(L.ANIMAL_STATUS_OPTIONS[0].ar, 'موجودة بالحظيرة');
  const sold = { id: 27, type: 'goat', sex: 'female', source: 'born', birth: '2026-09-27', status: 'sold', sale_date: '2026-12-20', sale_price: 900, dead_date: '2026-01-01', gift_to: 'فلان' };
  const back = { ...sold, ...L.animalStatusPatch('present', sold) };
  assert.equal(back.status, 'present');
  for (const f of ['sale_date', 'sale_price', 'dead_date', 'gift_date', 'gift_to', 'missing_date', 'slaughter_date']) assert.equal(back[f], null, f);
  assert.equal(back.birth, sold.birth); assert.equal(L.exitDateOf(back), null);
  const ctx = { rule: { mode: 'age', age: 6, sex: 'both' }, matureAge: 6, ageMonths: () => 3 };
  assert.equal(L.countedInfo(back, ctx).counted, false);
  assert.equal(L.herdPlaceLabel(back, a => L.countedInfo(a, ctx).counted), 'تابعة لأمها');
  const adult = { ...back, birth: '2024-01-01' };
  const ctxAdult = { ...ctx, ageMonths: () => 35 };
  assert.equal(L.countedInfo(adult, ctxAdult).counted, true);
  assert.equal(L.herdPlaceLabel(adult, a => L.countedInfo(a, ctxAdult).counted), 'بالحظيرة');
  const deadBack = { ...sold, status: 'dead', dead_date: '2026-12-21', ...L.animalStatusPatch('present') };
  assert.equal(deadBack.status, 'present'); assert.equal(deadBack.dead_date, null);
  // تنبيه نشط يوقف بسبب الخروج ثم يعود، والموقوف يدوياً والمنتهي لا يعودان
  const alerts = [
    { id: 1, animal_id: 27, title: 'علاج', date: '2026-12-28', status: 'active' },
    { id: 2, animal_id: 27, title: 'يدوي', date: '2026-12-28', status: 'paused' },
    { id: 3, animal_id: 27, title: 'منتهٍ', date: '2026-12-28', status: 'done' },
    { id: 4, animal_id: 28, title: 'أخرى', date: '2026-12-28', status: 'active' },
  ];
  const exited = L.alertsForStatusTransition(alerts, 27, 'present', 'sold');
  assert.equal(exited[0].status, 'paused'); assert.equal(exited[0].paused_by_exit, true);
  assert.equal(exited[1].paused_by_exit, false); assert.equal(exited[3].status, 'active');
  const returned = L.alertsForStatusTransition(exited, 27, 'sold', 'present');
  assert.equal(returned[0].status, 'active'); assert.equal(returned[0].paused_by_exit, false);
  assert.equal(returned[1].status, 'paused'); assert.equal(returned[2].status, 'done');
  // استعادة موجودة بحقول خروج قديمة تُنظّف، وخارجة تبقي تاريخها وحده
  const restored = L.normalizeRestorePayload({ animals: [
    { id: 1, status: 'present', sale_date: '2026-01-01', sale_price: 5 },
    { id: 2, status: 'sold', sale_date: '2026-01-02', dead_date: '2026-01-03' },
  ] }).payload.animals;
  assert.equal(restored[0].sale_date, null); assert.equal(restored[1].sale_date, '2026-01-02'); assert.equal(restored[1].dead_date, null);
  const app = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'app.js'), 'utf8');
  assert.match(app, /fSelect\('الحالة', 'f_status', EXIT, a\.status\)/);
  assert.match(app, /a\.status === 'dead' \|\| a\.status === 'slaughtered'/);
  assert.match(app, /تصحيح خطأ فقط/);
  // سجل التعديلات بعد نجاح الحفظ فقط: فشل الحفظ لا يترك أثر تصحيح لم يحدث
  assert.ok(app.indexOf('const logRows = prepareFieldChanges') < app.indexOf('await writeFieldChanges(logRows)'));
  assert.match(app, /if \(error\) throw error;\n  mergeCacheRow[\s\S]*await writeFieldChanges\(logRows\)/);
  assert.match(app, /alertsForStatusTransition\(loadAnimalAlerts\(\), id, statusBefore, obj\.status\)/);
});


test('بوابة انحدار سيناريوهات اليوم كلها قبل أي تسليم', () => {
  // كل سيناريو له اختبار مخصص أعلاه؛ هنا تثبيت وجودها حتى لا يُحذف أحدها بصمت
  const src = require('node:fs').readFileSync(__filename, 'utf8');
  for (const name of [
    'حفظ المولود: مهلة وفشل وإعادة محاولة وفارق ولادتين',
    'بطاقة القائمة صف قصير متوازن',
    'لقطة المالك: 36 ماعزاً منها 28 محتسبة و8 غير',
    'عدد كل شريحة فلتر يطابق قائمتها',
    'علاقات مركزية: قعود إبل',
    'طباعة فلتر سطر واحد',
    'فصل الأنواع والحظائر: إبل مباعة ظاهرة',
    'الخارج سجل تاريخي متوقف',
    'تنبيه تطابق أم 34',
    'الإنتاج عندي بدون المشترى يشمل المحتسَبة',
    'الرقم كتلة واحدة: 63',
    'الغرض حقل واحد',
    'تنبيهات البهيمة (جرس)',
    'حفظ أم 27: لا تعطيل زر في الالتقاط',
    'رجوع مباعة ونافقة للحظيرة',
    'فتح بطاقة البهيمة: راجعة للحظيرة وبلا رقم',
    'قائمة الإنجاب تحت كفاءته وترتيب نموذج التعديل',
  ]) assert.ok(src.includes(name), 'سيناريو مفقود من بوابة الانحدار: ' + name);
});

test('فتح بطاقة البهيمة: راجعة للحظيرة وبلا رقم ومعرّف نصي ونفس الهاش', () => {
  const returned = { ...A(27, { code: '27', status: 'sold', sale_date: '2026-12-20' }), ...L.animalStatusPatch('present') };
  const unnumbered = A('28', { code: '', name: '', mother_id: 27 });
  const animals = [returned, unnumbered, A(29, { code: '29' })];
  // راجعة من مباعة: موجودة وتفتح بهاش جديد
  let d = L.animalOpenDecision(animals, '27', '#/animals');
  assert.equal(d.ok, true); assert.equal(d.animal.status, 'present'); assert.equal(d.target, '#/animal/27'); assert.equal(d.action, 'hash');
  // نفس الهاش (قائمة فوق هاش بطاقة/محاولة سابقة): إعادة رسم صريحة لا صمت
  d = L.animalOpenDecision(animals, 27, '#/animal/27');
  assert.equal(d.action, 'render');
  // بلا رقم ومعرّفها نصي في البيانات، والضغط يرسل نصاً أو رقماً أو عربياً
  for (const id of ['28', 28, '٢٨']) {
    d = L.animalOpenDecision(animals, id, '#/newborns');
    assert.equal(d.ok, true, String(id)); assert.equal(d.animal, unnumbered); assert.equal(d.target, '#/animal/28');
  }
  assert.equal(L.findAnimalById(animals, '٢٧'), returned);
  assert.equal(L.sameAnimalId('027', 27), true);
  assert.equal(L.sameAnimalId('', 27), false);
  // مفقودة/محذوفة: سبب صريح لا صمت
  d = L.animalOpenDecision(animals, 999, '#/animals');
  assert.equal(d.ok, false); assert.equal(d.action, 'error'); assert.match(d.reason, /غير موجود|حُذفت/);
  // كل مواضع الفتح تمر بالبروسيجر المركزي والتفويض العام، ولا setHash مباشر لبطاقة
  const app = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'app.js'), 'utf8');
  assert.match(app, /async function openAnimalCard\(id/);
  assert.match(app, /document\.addEventListener\('click'[\s\S]*\[data-alink\],\[data-momopen\],\[data-goa\],\[data-newborn\],\[data-editlogopen\]/);
  assert.match(app, /const card = t\.closest\('\[data-aid\]'\)/);
  assert.match(app, /button,input,select,textarea,a,label,\[data-off\],\[data-penlink\]/); // أزرار داخلية لا تُسرق
  assert.ok(!app.includes("setHash('#/animal/'"), 'فتح بطاقة مباشر خارج البروسيجر المركزي');
  for (const marker of ['data-aid', 'data-alink', 'data-goa', 'data-newborn', 'data-editlogopen', 'animalListModal', 'screenArchive', 'screenFemales', 'screenSires', 'screenNewborns', 'screenConflicts'])
    assert.ok(app.includes(marker), 'موضع فتح مفقود: ' + marker);
  // خطأ رسم الشاشة يظهر بسبب ثابت وإعادة محاولة، لا قائمة صامتة
  assert.match(app, /لم تُفتح الشاشة/);
  assert.match(app, /mrahi_last_open_error/);
  assert.match(app, /لم تُفتح البطاقة/);
});

test('رجوع مولود اليوم مباعاً خطأ: يندمج بالحظيرة وباسم فحل2 وغرض فحل وتابع لأمه', () => {
  const pens = [{ id: 2, name: 'الماعز الأولى', type: 'goat' }];
  const mother27 = A(270, { type:'goat', sex:'female', code:'27', pen_id:2 });
  const mother42 = A(420, { type:'goat', sex:'female', code:'42', pen_id:2 });
  // قاعدة قديمة: معرّفات نصية، counted بلا سبب، انضمام مستقبلي، غرض بيع
  const sold = A('99', { type:'goat', sex:'male', source:'born', code:'', name:'', mother_id:'270',
    father_name:'1', birth:'2026-12-27', pen_id:'2', status:'sold', sale_date:'2026-12-27',
    purpose:'sale', designation:'sale', counted:true, joined_date:'2027-04-26' });
  const ctx = { rule:{mode:'age',age:4,sex:'both'}, matureAge:4, ageMonths:()=>0, today:'2026-12-27' };
  const fn = a => L.countedInfo(a, ctx).counted;
  // counted=true لا يُكتب إلا بزر احتساب يدوي، فيبقى معتمداً ولو بلا سبب قديم؛
  // إلغاؤه في 1.0.342 هو ما نقل صغار المالك من بالحظيرة إلى تابع وغيّر 37 إلى 27.
  assert.equal(fn({ ...sold, status:'present' }), true);
  assert.match(L.countedInfo({ ...sold, status:'present' }, ctx).label, /يدوياً.*بلا سبب مسجل/);
  assert.equal(L.herdPlaceLabel({ ...sold, status:'present' }, fn), 'بالحظيرة');
  // الرجوع + تسمية + غرض فحل + أم مختارة (قرار المالك، هنا 42 كمثال اختبار لا افتراض بياناته)
  const back = { ...sold, ...L.animalStatusPatch('present', sold), name:'فحل2', idkind:'name',
    ...L.purposeFields('male','sire'), mother_id:420, joined_date:null, counted:null };
  assert.equal(back.status,'present'); assert.equal(back.sale_date,null);
  assert.equal(L.canonicalPurpose(back),'sire'); assert.equal(L.isForSale(back),false);
  assert.equal(L.parentAnimalOf(back,[mother27,mother42,back],'mother').code,'42');
  const members = L.penMembers([mother27,mother42,back], 2, pens, fn);
  assert.equal(members.total,3); assert.deepEqual(ids(members.following),['99']);
  assert.equal(members.counted.length,2);
  // بحث الاسم بأرقام عربية/لاتينية، وقائمة الحلال والفحول
  assert.deepEqual(ids(L.filterAnimals([back],{type:'goat',codeSearch:'فحل٢',showUncounted:true},fn)),['99']);
  assert.deepEqual(ids(L.filterAnimals([back],{type:'goat',sourceSel:['born'],showUncounted:true},fn)),['99']);
  // تنبيهات جودة للتناقضات الظاهرة قبل الإصلاح، ولا تنبيه بعدها
  const before = L.dataQualityIssues([{...sold,status:'present'}],{today:'2026-12-27',pens,countedInfoOf:a=>L.countedInfo(a,ctx),matureAgeOf:()=>4,ageMonths:()=>0}).map(g=>g.kind);
  assert.ok(before.includes('joined_future') && before.includes('counted_no_reason'));
  const after = L.dataQualityIssues([mother42,back],{today:'2026-12-27',pens,countedInfoOf:a=>L.countedInfo(a,ctx),matureAgeOf:()=>4,ageMonths:()=>0}).map(g=>g.kind);
  assert.ok(!after.includes('joined_future') && !after.includes('counted_no_reason'));
  // طبقات الواجهة: أفراد الحظيرة، اسم ظاهر، أم بمعرّف مرن، سجل تعديلات مرن، فحول مركزية
  const app = require('node:fs').readFileSync(require('node:path').join(__dirname,'..','app.js'),'utf8');
  assert.match(app,/penMembers\(C\.animals, id, allPens\(\), inHerdCount\)/);
  assert.match(app,/أفراد الحظيرة/);
  assert.match(app,/الاسم\/المسمى \(معرّف ظاهر قابل للبحث\)/);
  assert.match(app,/sameAnimalId\(a\.id, selectedId\)/);
  assert.match(app,/sameAnimalId\(l\.rec_id, recId\)/);
  assert.match(app,/normalizeAnimalWrite/);
  assert.doesNotMatch(app,/a\.sex === 'male' && a\.purpose === 'sire'/);
});


test('قائمة الإنجاب تحت كفاءته وترتيب نموذج التعديل: عدد وقائمة وفتح وتعديل', () => {
  const mother42 = A(42, { type:'goat', sex:'female', code:'42' });
  const sire = A(7, { type:'goat', sex:'male', code:'7', purpose:'sire' });
  const arr = [mother42, sire,
    A(101, { type:'goat', sex:'female', source:'born', code:'51', mother_id:'42', father_id:7, birth:'2026-01-17' }),
    A(102, { type:'goat', sex:'male', source:'born', code:'', name:'فحل2', mother_id:42, father_name:'7', birth:'2026-12-27' }),
    A(103, { type:'goat', sex:'female', source:'born', code:'', mother_name:'٤٢', birth:'2026-12-27', status:'sold', sale_date:'2026-12-27' }),
    A(104, { type:'camel', sex:'female', source:'born', code:'', mother_name:'42', birth:'2026-12-27' }),
    A(105, { type:'goat', sex:'male', source:'born', code:'60', mother_id:42, birth:null }),
  ];
  const idx = L.relationIndex(arr);
  const sum = L.offspringSummary(mother42, arr, idx);
  // لقطة 42 ممتدة: إجمالي وولادات وآخر ولادة من الملخص نفسه، توائم متجاورة، بلا ميلاد أخيراً، إبل لا تخلط
  assert.equal(sum.total, 4); assert.equal(sum.parities, 2); assert.equal(sum.lastBirth, '2026-12-27');
  assert.deepEqual(ids(sum.list), [102, 103, 101, 105]);
  assert.deepEqual(ids(sum.numbered), [101, 105]); assert.deepEqual(ids(sum.unnumbered), [102, 103]);
  assert.equal(idx.counts[42], sum.total);
  // أب/فحل من العلاقة نفسها، ولا إنجاب = ملخص فارغ بلا قسم
  assert.deepEqual(ids(L.offspringSummary(sire, arr, idx).list), [102, 101]);
  assert.equal(L.offspringSummary(arr[3], arr, idx).total, 0);
  // إنتاج بدون مشترى من المصدر نفسه: الموجودة المولودة فقط
  const prod = L.productionReport(arr.filter(a => a.type === 'goat'), counted).find(g => g.kind === 'production');
  assert.deepEqual(ids(prod.items), [101, 102, 105]);
  const app = require('node:fs').readFileSync(require('node:path').join(__dirname,'..','app.js'),'utf8');
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname,'..','app.css'),'utf8');
  // قائمة تحت كفاءة الإنجاب مباشرة، صف واحد بفتح مركزي بلا زر تعديل وتاريخ ولادة وحالة
  assert.match(app, /قائمة الإنجاب[\s\S]*offSummary\.total/);
  assert.ok(app.indexOf('كفاءة الإنجاب') < app.indexOf('${offReproList}'));
  assert.match(app, /function offspringRowHtml[\s\S]*data-aid=[\s\S]*ولادة/);
  assert.doesNotMatch(app.slice(app.indexOf('function offspringRowHtml'), app.indexOf('function offspringStatsHtml')), /data-aeditlink|✎ تعديل/, 'لا زر تعديل في صف الإنجاب');
  assert.match(app, /offspringSummaryOf\(a\)/);
  assert.doesNotMatch(app, /const offCard =/);
  // نموذج التعديل: مجموعات متقاربة، لون ظاهر لا مطوي، حفظ وإلغاء ثابتان
  assert.match(app, /البيانات الأساسية[\s\S]*الحالة والخروج[\s\S]*الرقم والترقيم[\s\S]*النسب[\s\S]*ملاحظات[\s\S]*edit-actions[\s\S]*cancelBtn[\s\S]*saveBtn/);
  assert.match(app, /fInput\('لون البهيمة', 'f_color'/);
  assert.doesNotMatch(app, /extraToggle|تفاصيل إضافية \(لون البهيمة\)/);
  assert.match(css, /\.edit-actions \{ position: sticky/);
  assert.match(css, /\.form-grid \{ display: grid; grid-template-columns: 1fr 1fr/);
});


test('إحصائيات لقطة المالك: فرق 27/37 إعادة تصنيف لا فقد، وموجود كله مفصل', () => {
  const pens = [{ id: 1, name: 'الإبل', type: 'camel' }, { id: 2, name: 'الماعز الأولى', type: 'goat' }];
  const types = [{ k: 'camel', ar: 'إبل' }, { k: 'goat', ar: 'ماعز' }];
  const arr = [A(1, { type:'camel', sex:'male', pen_id:1, birth:'2020-01-01' })];
  // ماعز بالغة محتسبة 27
  for (let i = 0; i < 27; i++) arr.push(A(100 + i, { type:'goat', sex:'female', pen_id:2, birth:'2020-01-01' }));
  // صغار 20: عشرة احتسبها المالك يدوياً قديماً بلا سبب، وعشرة تابعون
  for (let i = 0; i < 20; i++) arr.push(A(200 + i, { type:'goat', sex:i < 8 ? 'male' : 'female', source:'born',
    pen_id:2, birth:'2026-10-01', counted:i < 10 ? true : null,
    purpose:i < 7 ? 'sale' : '', designation:i < 7 ? 'sale' : '' }));
  for (let i = 0; i < 6; i++) arr.push(A(300 + i, { type:'camel', sex:'female', status:'sold', sale_date:'2026-01-01' }));
  for (let i = 0; i < 4; i++) arr.push(A(310 + i, { type:'goat', sex:'female', status:'sold', sale_date:'2026-01-01' }));
  for (let i = 0; i < 7; i++) arr.push(A(320 + i, { type:'goat', sex:'female', status:'dead', dead_date:'2026-01-01' }));
  const ctx = { rule:{mode:'age',age:4,sex:'both'}, matureAge:4, ageMonths:b=>b && b.startsWith('2020') ? 80 : 2, today:'2026-12-27' };
  const fn = a => L.countedInfo(a, ctx).counted;
  const following = a => L.isFollowingMother(a, fn);
  const hs = L.herdStats(arr, types, pens, fn, following);
  const goat = hs.breakdown.sections.find(x => x.type === 'goat');
  const camel = hs.breakdown.sections.find(x => x.type === 'camel');
  // قبل 1.0.342 وبعده الموجود واحد: ماعز 47 = 37 بالحظيرة + 10 تابع
  assert.equal(goat.present.length, 47);
  assert.equal(goat.counted.length, 37);
  assert.equal(goat.following.length, 10);
  assert.equal(goat.other.length, 0);
  assert.equal(camel.present.length, 1); assert.equal(camel.counted.length, 1);
  assert.equal(hs.present.length, 48);
  assert.equal(hs.counted.length, 38);
  assert.equal(hs.following.length, 10);
  assert.equal(hs.present.length, hs.counted.length + hs.following.length + hs.other.length);
  assert.equal(hs.forSale.length, 7);
  assert.equal(hs.sold.length, 10); assert.equal(hs.dead.length, 7);
  assert.equal(goat.byStatus.sold.length, 4); assert.equal(camel.byStatus.sold.length, 6);
  assert.equal(goat.pens[0].items.length, 47);
  assert.equal(goat.pens[0].counted.length + goat.pens[0].following.length + goat.pens[0].other.length, 47);
  // ضغط بطاقة موجود كله يعرض الموجود كله بلا فلتر لاصق، وقائمته تطابق العدد
  const req = L.applyPendingAnimalRequest(null, { kind:'present' });
  assert.equal(req.onlyCounted, false); assert.equal(req.onlyRealNewborn, false);
  assert.equal(L.filterAnimals(arr, { ...req.state, showUncounted:true, isNewborn:following }, fn).length, 48);
  const app = require('node:fs').readFileSync(require('node:path').join(__dirname,'..','app.js'),'utf8');
  assert.match(app, /herdStats\(C\.animals, TYPES, allPens\(\), inHerdCount, isFollowingMother\)/);
  assert.match(app, /'موجود كله'[\s\S]*بالحظيرة ' \+ hs\.counted\.length[\s\S]*تابع لأمه ' \+ hs\.following\.length/);
  assert.match(app, /pendingPresentAll = true/);
  assert.doesNotMatch(app, /obj\.counted = null; obj\.counted_changed_at = null/);
  // فلتر نشط مغلق يُسمّى صريحاً، والظاهر يُصالح مع موجود كله والمخفي
  assert.match(app, /activeFilterNames[\s\S]*غير المحتسَبة مخفية بالإعدادات/);
  assert.match(app, /العدد الظاهر: \$\{list\.length\} من موجود كله \$\{presentAll\.length\}[\s\S]*مخفي بالفلاتر/);
  assert.match(app, /مسح الفلاتر النشطة وإظهار موجود كله/);
  // شريط «عرض: موجود كله / عرض الكل» الأخضر محذوف بقرار المالك، ومنطق العرض والأعداد والفلاتر باقية
  assert.doesNotMatch(app, /reqBar|reqClear|📌 عرض:/);
  assert.match(app, /applyPendingAnimalRequest/);
  assert.match(app, /view\(\)\.innerHTML = chips \+ codeSearchBox/);
});


test('صف الإنجاب وملخصه لا ينضغطان حرفاً حرفاً ولا يتداخلان', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const css = fs.readFileSync(__dirname + '/../app.css', 'utf8');
  // لقطة مالك بطاقة 42: «ذكر • العمر 11 شهر» منضغط عمودياً وملخص مقصوص
  assert.match(app, /class="card click animal-row offspring-row" data-aid=/);
  assert.match(app, /animal-part/);
  assert.doesNotMatch(app, /data-aeditlink/, 'لا زر تعديل مكرر في صفوف داخل البطاقة');
  assert.match(app, /function offspringStatsHtml\(list\)/);
  assert.match(app, /const offStats = offspringStatsHtml\(offspring\);/);
  assert.match(css, /\.animal-row \{ display:grid; grid-template-columns:auto minmax\(0,1fr\) auto;[^}]*width:100%;/);
  assert.match(css, /\.animal-line \{[^}]*overflow-wrap:break-word; word-break:normal;/);
  assert.doesNotMatch(css, /\.animal-line \{[^}]*overflow-wrap:anywhere/);
  assert.match(css, /\.animal-part \{ white-space:nowrap; \}/);
  assert.match(css, /\.animal-edit \{[^}]*min-width:76px;[^}]*white-space:nowrap;/);
  assert.match(css, /\.offspring-stats \{ display:flex; flex-wrap:wrap;/);
  assert.match(css, /\.offspring-stat \{ white-space:nowrap; \}/);
  assert.match(css, /\.animal-row > \.animal-main:only-child \{ grid-column:1 \/ -1; \}/);
  // فتح وتعديل وعدد من التعريف المركزي نفسه بلا تغيير
  assert.match(app, /offspringSummaryOf\(a\)/);
  assert.match(app, /addFab\('✎ تعديل', \(\) => setHash\('#\/animal-edit\/' \+ id\)\)/);
});

test('لا HTML خام ظاهر: وسم النسب مرسوم برابط، ولا هروب مزدوج في أي شاشة', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const css = fs.readFileSync(__dirname + '/../app.css', 'utf8');
  // لقطة مالك فحول المراح: span class="ear-tag shape-paddle..." كنص أخضر مسطّر
  assert.doesNotMatch(app, /chain\.map\(esc\)/);
  assert.doesNotMatch(app, /esc\(display\(/);
  assert.doesNotMatch(app, /esc\(tagHtml\(/);
  assert.doesNotMatch(app, /esc\(externalSireLabel\(/);
  assert.doesNotMatch(app, /esc\(animalLink\(/);
  // سلسلة النسب عناصر لا HTML، والداخلي وسم مرسوم برابط لبطاقته
  assert.match(app, /chain\.push\(found\)/);
  assert.match(app, /const lineageItemHtml = \(it\) => it\.kind === 'internal' \? animalLink\(it\.s\) : externalSireLabel\(it\.s\)/);
  assert.match(app, /class="li-sub lineage-row">🔗 النسب: \$\{chain\.map\(lineageItemHtml\)/);
  // سجل التعديلات: الأم نصّ (المستدعي يهرّب) لا HTML وسم
  assert.match(app, /field === 'mother_id'\) \{ const m = animalById\(v\); return m \? displayText\(m\)/);
  // عناوين نوافذ الفحل الخارجي نصّ صِرف لأن openModal يهرّب العنوان
  assert.match(app, /const externalSireText =/);
  assert.match(app, /animalListModal\('نتاج الفحل الخارجي ' \+ externalSireText\(s\)/);
  assert.doesNotMatch(app, /animalListModal\([^)]*externalSireLabel\(/);
  // العربية لا تنكسر حرفاً حرفاً في سطر النسب وصفوف القوائم
  assert.match(css, /\.lineage-row \{[^}]*overflow-wrap: break-word; word-break: normal;/);
  assert.doesNotMatch(css, /\.row \.k \{[^}]*overflow-wrap: anywhere/);
});

test('محرر نصوص التطبيق: مفاتيح ثابتة وحفظ فوري وإعادة افتراضي ونسخ', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const guide = fs.readFileSync(__dirname + '/../guide.js', 'utf8');
  const textsSrc = fs.readFileSync(__dirname + '/../texts.js', 'utf8');
  const registry = JSON.parse(textsSrc.slice(textsSrc.indexOf('['), textsSrc.lastIndexOf(']') + 1));
  assert.equal(registry.length >= 900, true);
  assert.equal(new Set(registry.map(x => x.k)).size, registry.length);
  assert.equal(registry.some(x => x.d === '🐏 فحل'), true);
  assert.equal(registry.some(x => /فحل للقطيع|فحول القطيع/.test(x.d)), false);
  const sire = registry.find(x => x.d === '🐏 فحل');
  const ov = L.normalizeTextOverrides({ [sire.k]: 'فحلي', unknown: 'x', bad: 3 }, registry);
  assert.deepEqual(ov, { [sire.k]: 'فحلي' });
  assert.deepEqual(L.normalizeTextOverrides('تالف', registry), {});
  assert.deepEqual(L.normalizeTextOverrides(null, registry), {});
  const pairs = L.textOverridePairs(registry, ov);
  assert.equal(L.applyTextOverrides('🐏 فحل', pairs), 'فحلي');
  assert.equal(L.applyTextOverrides('الغرض: 🐏 فحل', pairs), 'الغرض: فحلي');   // مقطع واجهة كامل بعد فاصل يترجم، لا استبدال داخل كلمة/اسم
  assert.match(app, /function screenTexts\(\)/);
  assert.match(app, /texts: \{ t: 'محرر نصوص التطبيق'/);
  assert.match(app, /✏️ محرر نصوص التطبيق', '#\/texts'/);
  assert.match(app, /data-no-texts/);
  assert.match(app, /mrahi_text_overrides/);
  assert.match(app, /BACKUP_SETTING_KEYS = \[.*'mrahi_text_overrides'.*'mrahi_edit_unlock_permanent'\]/s);
  assert.match(app, /normalizeTextOverrides\(localStorage\.getItem\('mrahi_text_overrides'\)/);
  // تعليمات الفحول في الدليل فقط لا قائمة الفحول
  assert.doesNotMatch(app, /الفحول = الذكور|لتحويل ذكر إلى فحل:/);
  assert.match(guide, /يصبح الذكر فحلاً بثلاث طرق/);
  assert.match(guide, /محرر نصوص التطبيق/);
});

test('صفوف التفاصيل لا تنضغط وشرح الاحتساب مختصر خارج بطاقة البهيمة', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const css = fs.readFileSync(__dirname + '/../app.css', 'utf8');
  // لقطة مالك تعارض 48: عنوان «الاحتساب في الحظيرة» حرفاً تحت حرف وقيمة طويلة
  assert.match(css, /\.row \{ display: grid; grid-template-columns: minmax\(7\.5rem, 38%\) minmax\(0, 1fr\);/);
  assert.match(css, /\.row \.k \{[^}]*overflow-wrap: break-word; word-break: normal;/);
  assert.match(css, /\.row \.v \{[^}]*min-width: 0; overflow-wrap: break-word; word-break: normal;/);
  assert.doesNotMatch(css, /\.row[^{]*\{[^}]*overflow-wrap:\s*anywhere/);
  // مختصر في التعارض والتنبيهات، وكامل في بطاقة البهيمة وحدها
  const ctx = { rule: { mode: 'age', age: 6, sex: 'both' }, matureAge: 6, ageMonths: () => 3, today: '2026-12-27' };
  const bought48 = { status: 'present', source: 'purchased', sex: 'female', birth: null };
  assert.equal(L.countedInfo(bought48, ctx).short, 'بالحظيرة (ليست مولودة بالمراح)');
  assert.match(L.countedInfo(bought48, ctx).label, /أصبحت من الحظيرة: كل ما ينطبق/);
  const young = { status: 'present', source: 'born', sex: 'male', birth: '2026-09-27' };
  assert.equal(L.countedInfo(young, ctx).short, 'تابع لأمه (صغيرة)');
  assert.match(app, /row\('الاحتساب', countedShortLabel\(a\)\)/);
  assert.match(app, /row\('الاحتساب في الحظيرة', countedLabel\(a\)\)/);
  assert.doesNotMatch(app.slice(app.indexOf('function conflictCard'), app.indexOf('function sexTerm')), /countedLabel\(a\)/);
});

test('فصل المباع/النافق عن الحظيرة: قوائم وفلاتر وأعداد الموجود فقط والأرشيف مفصل والرجوع منه فقط', () => {
  const types = [{k:'camel',ar:'إبل'},{k:'goat',ar:'ماعز'}];
  const pens = [{id:1,name:'الماعز الأولى',type:'goat'},{id:2,name:'الإبل',type:'camel'}];
  const arr = [
    A(1,{type:'goat',sex:'female',status:'present',pen_id:1,code:'10',source:'purchased'}),
    A(2,{type:'goat',sex:'male',status:'present',pen_id:1,code:'11',purpose:'sire',source:'purchased'}),
    A(3,{type:'goat',sex:'female',status:'present',pen_id:1,source:'born',mother_id:1,birth:'2026-10-01'}),
    A(4,{type:'goat',sex:'female',status:'sold',pen_id:1,code:'12',sale_date:'2026-12-01',sale_price:900}),
    A(5,{type:'goat',sex:'male',status:'dead',pen_id:null,code:'13',dead_date:'2026-12-02'}),
    A(6,{type:'camel',sex:'male',status:'present',pen_id:2,code:'1',source:'purchased'}),
    A(7,{type:'camel',sex:'female',status:'sold',pen_id:2,code:'2',sale_date:'2026-11-01'}),
    A(8,{type:'goat',sex:'female',status:'given',pen_id:99,code:'14',gift_date:'2026-10-01'}),
  ];
  const counted = a => a.status === 'present' && a.id !== 3;
  // تعريفا الفصل المركزيان
  assert.deepEqual(ids(L.presentAnimals(arr)), [1,2,3,6]);
  assert.deepEqual(ids(L.exitedAnimals(arr)), [4,5,7,8]);
  // الحلال وفلاتره والبحث بالرقم: الخارج لا يدخل أي فلتر
  assert.deepEqual(ids(L.filterAnimals(arr, {}, counted)), [1,2,3,6]);
  assert.deepEqual(ids(L.filterAnimals(arr, {type:'goat', sexSel:['female']}, counted)), [1,3]);
  assert.deepEqual(ids(L.filterAnimals(arr, {codeSearch:'12'}, counted)), []);
  assert.deepEqual(ids(L.filterAnimals(arr, {penId:1}, counted)), [1,2,3]);
  // أفراد الحظيرة وأعداد الرئيسية: موجود كله بلا خارج
  assert.deepEqual(ids(L.penMembers(arr, 1, pens, counted).items), [1,2,3]);
  const stats = L.herdStats(arr, types, pens, counted, a => L.isFollowingMother(a, counted));
  assert.deepEqual(ids(stats.present), [1,2,3,6]);
  assert.deepEqual(ids(stats.sold), [4,7]);
  assert.deepEqual(ids(stats.dead), [5]);
  // الأرشيف مفصل نوع ثم حالة ثم حظيرة سابقة، والمحذوفة/الغائبة موسومة
  const arch = L.archiveBreakdown(arr, types, pens);
  assert.equal(arch.total, 4);
  const goat = arch.sections.find(s => s.type === 'goat');
  assert.deepEqual(goat.statuses.map(s => s.status), ['sold','dead','given']);
  assert.equal(goat.statuses[0].pens[0].penName, 'الماعز الأولى');
  assert.equal(goat.statuses[1].pens[0].penName, 'بدون حظيرة سابقة');
  assert.equal(goat.statuses[2].pens[0].penName, 'حظيرة سابقة محذوفة');
  const camel = arch.sections.find(s => s.type === 'camel');
  assert.deepEqual(ids(camel.statuses[0].pens[0].items), [7]);
  // تعديل الخارجة حالات خروج فقط بلا «موجودة بالحظيرة»
  assert.deepEqual(L.statusEditOptions(arr[3]).map(o => o.k), L.EXIT_STATUSES);
  assert.equal(L.ANIMAL_EXIT_OPTIONS.some(o => o.k === 'present'), false);
  // واجهة: لا زر رجوع في بطاقة البهيمة، والرجوع من بطاقة الأرشيف باقٍ،
  // وقوائم التلقيح/التطعيم/العلاج للموجود، وتصنيف النقاط الثلاث باسم المباع/النافق
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const guide = fs.readFileSync(__dirname + '/../guide.js', 'utf8');
  assert.doesNotMatch(app, /id="qBack"|getElementById\('qBack'\)/);
  assert.match(app, /data-arback/);
  assert.match(app, /const EXIT = MrahiLogic\.ANIMAL_EXIT_OPTIONS;/);
  assert.match(app, /isExited\(a\) && status === 'present'\) \{ showSaveError/);
  assert.match(app, /المباع\/النافق — الأرشيف/);
  assert.match(app, /presentAnimals\(C\.animals\)\.filter\(a => a\.sex === 'female' && inHerdCount\(a\)\)/);
  assert.equal((app.match(/fAnimalSelect\('البهيمة', '[vt]_animal', 0, MrahiLogic\.presentAnimals\(C\.animals\)\)/g) || []).length, 2);
  assert.match(app, /الحظيرة السابقة: /);
  assert.match(app, /row\('🏠 الحظيرة السابقة'/);
  assert.doesNotMatch(app, /إجمالي كل السجلات \(كل الحالات/);
  assert.match(guide, /تصحيح الرجوع إن كان الخروج بالخطأ من بطاقتها هنا فقط/);
  assert.match(guide, /لا رجوع من بطاقة البهيمة ولا من «✎ تعديل»/);
});

test('المكان حظيرة فقط ومعدّ للبيع غرض: قعود فحل مكانها القديم معدّ للبيع', () => {
  const pens = [{id:1,name:'الإبل',type:'camel'},{id:9,name:'💰 معدّ للبيع',type:'camel',system:'sale'}];
  const qaud = A(1,{type:'camel',sex:'male',status:'present',pen_id:9,purpose:'sire',designation:'raise',code:'1'});
  const saleOld = A(2,{type:'camel',sex:'male',status:'present',pen_id:9,code:'2'});
  const normal = A(3,{type:'camel',sex:'female',status:'present',pen_id:1,code:'3'});
  assert.equal(L.isSalePenDef(pens[1]), true);
  assert.equal(L.placePenOf(qaud, pens), null);            // المكان ليس معدّ للبيع
  assert.equal(L.placePenOf(normal, pens).name, 'الإبل');  // المكان اسم الحظيرة
  assert.equal(L.canonicalPurpose(qaud, pens), 'sire');    // الغرض الصريح فحل يبقى
  assert.equal(L.purposeLabel(qaud, pens), '🐏 فحل');
  assert.equal(L.canonicalPurpose(saleOld, pens), 'sale'); // قديم مكانها معدّ للبيع يُقرأ غرضاً
  assert.equal(L.isForSale(saleOld, pens), true);
  assert.equal(L.animalInPen(qaud, 9, pens), false);
  assert.deepEqual(ids(L.penMembers([qaud,normal], 1, pens, () => true).items), [3]);
  assert.deepEqual(ids(L.filterAnimals([qaud,saleOld,normal], {saleOnly:true, pens}, () => true)), [2]);
  assert.deepEqual(ids(L.filterAnimals([qaud,saleOld,normal], {noPenOnly:true, pens}, () => true)), [1,2]);
  const arch = L.archiveBreakdown([A(4,{type:'camel',status:'sold',pen_id:9,sale_date:'2026-12-01'})],
    [{k:'camel',ar:'إبل'}], pens);
  assert.equal(arch.sections[0].statuses[0].pens[0].penName, 'بدون حظيرة سابقة');
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  assert.doesNotMatch(app, /ensureSalePen/);
  assert.match(app, /placePenOf\(a, loadPens\(\)\)/);
  assert.match(app, /row\('الاحتساب', countedShortLabel\(a\)\)/);
  assert.doesNotMatch(app, /row\('المكان', countedShortLabel/);
});

test('استعادة نسخة حالية: كل حقول العلاج والحمل والمصروف ونوع التطعيم تبقى', () => {
  const { payload } = L.normalizeRestorePayload({
    animals: [{ id:1, code:'1', type:'goat', sex:'female', pen_transfer_skip: 7 }],
    treatments: [{ id:2, animal_id:1, treatment_type:'مضاد', med_name:'أوكسي', withdrawal_days:14, next_due:'2027-01-01', action:'إبرة' }],
    pregnancies: [{ id:3, animal_id:1, abort_date:'2026-12-01', abort_cause:'سبب', abort_gest_days:40 }],
    expenses: [{ id:4, kind:'feed', category:'علف', note:'ملاحظة', recurring:true, amount:100 }],
    vaccineTypes: [{ id:5, name:'لقاح', usage:'استخدام', dose:'2مل', validity_days:365, milk_withdrawal_days:3, meat_withdrawal_days:21, species:['ماعز'], source:'مصدر' }],
    medstock: [{ id:6, name:'دواء', low:2 }],
    notes: [{ id:7, title:'عنوان', detail:'تفصيل' }],
  });
  assert.equal(payload.animals[0].pen_transfer_skip, 7);
  assert.equal(payload.treatments[0].med_name, 'أوكسي');
  assert.equal(payload.treatments[0].withdrawal_days, 14);
  assert.equal(payload.pregnancies[0].abort_cause, 'سبب');
  assert.equal(payload.expenses[0].category, 'علف');
  assert.equal(payload.vaccineTypes[0].meat_withdrawal_days, 21);
  assert.deepEqual(payload.vaccineTypes[0].species, ['ماعز']);
  assert.equal(payload.medstock[0].low, 2);
  assert.equal(payload.notes[0].title, 'عنوان');
});

test('مراجعة شاملة: بالغ غير محتسب بإعداد ليس تابعاً لأمه، وصغيرة مشترى سببها صريح', () => {
  const ctx = { rule: { mode: 'age', age: 6, sex: 'both' }, matureAge: 6, includeSires: false, includeMales: true, today: '2026-12-27', ageMonths: b => Math.floor((new Date('2026-12-27') - new Date(b)) / 2629800000) };
  const sire = { id: 1, status: 'present', source: 'born', sex: 'male', purpose: 'sire', birth: '2024-01-01', type: 'goat' };
  const info = a => L.countedInfo(a, ctx);
  assert.equal(info(sire).reason, 'sire_setting');
  assert.equal(L.isFollowingMother(sire, a => info(a).counted, info), false);
  const young = { id: 2, status: 'present', source: 'born', sex: 'female', birth: '2026-10-01', type: 'goat' };
  assert.equal(L.isFollowingMother(young, a => info(a).counted, info), true);
  const bought = { id: 3, status: 'present', source: 'purchased', sex: 'female', birth: '2026-10-01', type: 'goat' };
  assert.equal(info(bought).reason, 'young_other');
  assert.equal(L.isFollowingMother(bought, a => info(a).counted, info), false);
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'app.js'), 'utf8');
  assert.match(app, /females = MrahiLogic\.presentAnimals\(C\.animals\)\.filter\(a => a\.sex === 'female' && inHerdCount\(a\)\)/);
  assert.match(app, /bulkOp === 'mate'\) cands = cands\.filter\(a => a\.sex === 'female' && inHerdCount\(a\) && !C\.pregnancies\.some/);
  assert.match(app, /destOpts = allPens\(\)\.filter\(p => p\.id !== fromId && !MrahiLogic\.isSalePenDef\(p\)/);
  assert.match(app, /mon = C\.pregnancies\.filter\(p => p\.status === 'monitoring' && presentAnimal\(p\.animal_id\)\)/);
});

test('فتح التعديل دائم حتى الإيقاف اليدوي، بلا مؤقت، ويدخل النسخ والاستعادة', () => {
  const fs = require('fs'), path = require('path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const guide = fs.readFileSync(path.join(__dirname, '..', 'guide.js'), 'utf8');
  const texts = fs.readFileSync(path.join(__dirname, '..', 'texts.js'), 'utf8');
  assert.match(app, /mrahi_edit_unlock_permanent/);
  assert.match(app, /unlockEditPermanently/);
  assert.match(app, /إيقاف الفتح الدائم وقفل الآن/);
  assert.match(app, /BACKUP_SETTING_KEYS = \[[^\]]*'mrahi_edit_unlock_permanent'/);
  assert.match(app, /p\.settings\.mrahi_edit_unlock_permanent !== '1'/);
  assert.doesNotMatch(app, /EDIT_LOCK_DURATIONS|data-unlockmin|unlockEditFor|editUnlockRemainingMs|فتح التعديل مؤقّتاً|مفتوحان مؤقّتاً/);
  assert.doesNotMatch(guide + texts, /٥\/١٥\/٣٠\/٦٠|ينتهي الفتح المؤقّت/);
  assert.match(guide, /الفتح الدائم يبقى بعد إغلاق التطبيق وفتحه/);
});

test('الإدارة عربي فقط وبنغالية الراعي في صلاحياته الضيقة واعتماد مولود فقط', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const guide = fs.readFileSync(__dirname + '/../guide.js', 'utf8');
  const textsSrc = fs.readFileSync(__dirname + '/../texts.js', 'utf8');
  const registry = JSON.parse(textsSrc.slice(textsSrc.indexOf('['), textsSrc.lastIndexOf(']') + 1));
  assert.equal(registry.every(x => x.b && x.b.trim()), true);
  const bnPairs = L.textOverridePairs(registry, {}, {}, 'bn');
  assert.equal(bnPairs.length >= 900, true);
  const female = registry.find(x => x.d === 'أنثى');
  assert.equal(L.applyTextOverrides('أنثى', bnPairs), female.b);
  assert.equal(L.translateUiText('أنثى', registry, 'ar', 'bn').translated, true);
  assert.equal(L.translateUiText(female.b, registry, 'bn', 'ar').text, 'أنثى');
  assert.equal(L.translateUiText('نص مجهول تماماً', registry, 'ar', 'bn').translated, false);
  // لا مبدّل لغة للإدارة ولا لغة جهاز في النسخ الجديدة
  assert.doesNotMatch(app, /id="langBn"|id="langAr"|setAppLang/);
  assert.doesNotMatch(app, /BACKUP_SETTING_KEYS = \[[^\]]*'mrahi_lang'/);
  assert.match(app, /localStorage\.removeItem\('mrahi_lang'\)/);
  assert.match(app, /الإدارة عربي فقط/);
  assert.match(guide, /الراعي وصلاحياته الضيقة/);
  // اللغة بحسب الدور والمسار
  const members = L.normalizeMembers([
    { id: '1', name: 'راعٍ', lang: 'ar', role: 'shepherd', perms: { view: true, add: true, edit: true, delete: true, admin: true } },
    { id: '2', name: 'مشرف', lang: 'bn', role: 'supervisor', perms: { view: true, add: true, edit: true, delete: false, admin: true } },
  ]);
  assert.equal(members[0].lang, 'bn');
  assert.equal(members[1].lang, 'ar');
  assert.deepEqual(members[0].perms, { view: true, add_newborn: true, notes: true, message: true, add: false, edit: false, delete: false, admin: false });
  for (const act of ['view', 'add_newborn', 'notes', 'message']) assert.equal(L.memberCan(members[0], act), true, act);
  for (const act of ['add', 'edit', 'delete', 'admin', 'owner']) assert.equal(L.memberCan(members[0], act), false, act);
  assert.equal(L.memberCan(members[1], 'admin'), true);
  assert.equal(L.memberCan(members[1], 'delete'), false);
  assert.equal(L.memberCan(members[1], 'owner'), false);
  assert.equal(L.memberCan({ role: 'owner', is_active: true }, 'owner'), true);
  assert.equal(L.routeLang(members[0], 'sync'), 'bn'); // أونلاين فقط: لوحة النت وحدها بلغته
  assert.equal(L.routeLang(members[0], 'animals'), 'ar');
  assert.equal(L.routeLang(members[0], 'notes'), 'ar');
  assert.equal(L.routeLang(members[0], 'settings'), 'ar');
  assert.equal(L.routeLang(members[0], 'finance'), 'ar');
  assert.equal(L.routeLang(members[0], 'backup'), 'ar');
  assert.equal(L.routeLang(members[1], 'animals'), 'ar');
  assert.equal(L.shepherdRouteAllowed('animal'), false); // أونلاين فقط 1.0.380
  assert.equal(L.shepherdRouteAllowed('animal-edit'), false);
  assert.equal(L.shepherdRouteAllowed('archive'), false);
  // مولود فقط طلبًا معلّقًا، وطلب قديم غير مولود لا يُعتمد
  assert.equal(L.isNewbornInsert('animals', { source: 'born', status: 'present', mother_id: 7, birth: '2026-12-28' }), true);
  assert.equal(L.isNewbornInsert('animals', { source: 'purchased', status: 'present', mother_id: 7, birth: '2026-12-28' }), false);
  assert.equal(L.isNewbornInsert('treatments', { source: 'born', status: 'present', mother_id: 7, birth: '2026-12-28' }), false);
  assert.match(app, /الراعي يضيف المواليد فقط/);
  assert.match(app, /طلب قديم ليس مولودًا/);
  assert.match(app, /لا يدخل الأعداد قبل الاعتماد/);
  assert.match(app, /طلب مولود الراعي لا يغلق الحمل قبل الاعتماد/);
  assert.doesNotMatch(app, /أُرسل التعديل لاعتماد المشرف/);
  assert.match(app, /function screenMembers\(\)/);
  assert.match(app, /function screenMessages\(\)/);
  assert.match(app, /function screenApprovals\(\)/);
  assert.match(app, /guardWrite\('delete'\)/);
  assert.match(app, /mrahi_approval_requests/);
  assert.match(app, /mrahi_messages_local/);
  assert.match(app, /mrahi_owner_pin_hash/);
  assert.match(app, /mb_pin/);
  assert.equal(L.normalizeMembers([{ id: '3', name: 'راعٍ', role: 'shepherd', pin_hash: 'abc' }])[0].pin_hash, 'abc');
});

test('تجريبية بجانب الحالية ونت مغلق افتراضياً ودلتا يدوية واعتماد مرة واحدة', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const upd = fs.readFileSync(__dirname + '/../updater.js', 'utf8');
  const build = fs.readFileSync(__dirname + '/../scripts/build-www.mjs', 'utf8');
  // مغلق افتراضياً، ولا مفتاح قاعدة يبقى في الإعدادات مهما ورد
  assert.deepEqual(L.normalizeSyncSettings(null),
    { enabled: false, baseUrl: '', deviceId: '', lastCursor: '', lastSyncAt: '' });
  const s = L.normalizeSyncSettings({ enabled: true, baseUrl: 'https://sync.example/api/', apiKey: 'x', token: 'y' });
  assert.equal(s.enabled, true);
  assert.equal(s.baseUrl, 'https://sync.example/api');
  assert.equal('apiKey' in s || 'token' in s, false);
  assert.equal(L.normalizeSyncSettings({ enabled: true, baseUrl: 'http://evil.example' }).enabled, false);
  assert.equal(L.isValidSyncBaseUrl('http://localhost:8787'), true);
  // دلتا فقط: ما بعد المؤشر، والمعلّق وحده من الطلبات، وهوية أم ثابتة
  const mother = { id: 7, client_token: 'mom1', status: 'present', sex: 'female', updated_at: '2026-12-01T00:00:00Z' };
  const delta = L.buildSyncDelta({
    animals: [mother,
      { id: 8, client_token: 'new1', updated_at: '2026-12-28T10:00:00Z' },
      { id: 9, client_token: 'old1', updated_at: '2026-12-02T00:00:00Z' }],
    approvals: [
      { id: 'ap1', status: 'pending', at: '2026-12-28T11:00:00Z', obj: { mother_id: 7, sex: 'female', birth: '2026-12-28' } },
      { id: 'ap2', status: 'approved', at: '2026-12-28T11:30:00Z', obj: {} }],
    messages: [{ id: 'm1', from_id: 'a', to_id: 'owner', text: 'x', at: '2026-12-28T12:00:00Z' }],
  }, '2026-12-20T00:00:00Z', { deviceId: 'dev-1' });
  assert.equal(delta.protocol, 'hlaly-delta/1');
  assert.equal(delta.total, 3);
  assert.equal(delta.upserts.animals.length, 1);
  assert.equal(delta.upserts.approvals[0]._mother_sync_id, 'animals:tok:mom1');
  // المحلي أصل: تعارض أحدث محلياً يُتخطى، وأم الطلب تُعاد لرقم هذا الجهاز
  const localMother = Object.assign({}, mother, { id: 42 });
  const plan = L.planSyncApply({
    animals: [localMother, { id: 50, client_token: 'new1', updated_at: '2026-12-28T13:00:00Z' }],
    approvals: [], messages: [],
  }, delta, []);
  assert.equal(plan.skippedConflict, 1);
  assert.equal(plan.approvals.length, 1);
  assert.equal(plan.approvals[0].obj.mother_id, 42);
  assert.match(L.syncDiffSummaryAr(plan, delta), /قاعدة جهازك هي الأصل/);
  assert.match(L.syncDiffSummaryAr(plan, delta), /تأكيد أول لعرض فرقها وتأكيد ثانٍ صريح/);
  // مرة واحدة: المطبَّق سابقاً مكرر لا يُعاد
  const again = L.planSyncApply({ animals: [localMother], approvals: [], messages: [] }, delta,
    ['animals:tok:new1', 'approvals:ap1', 'messages:m1']);
  assert.equal(again.total, 0);
  assert.equal(again.skippedDuplicate, 3);
  // أم غير معروفة هنا: لا اعتماد على رقم غريب
  const orphan = L.planSyncApply({ animals: [], approvals: [], messages: [] }, delta, []);
  assert.equal(orphan.approvals.length, 0);
  // رسالة عربية بالفرق
  assert.match(L.approvalDiffAr({ member_name: 'راعٍ', obj: { sex: 'female', birth: '2026-12-28' } }, '34'),
    /طلب إضافة مولود من راعٍ[\s\S]*الأم: 34[\s\S]*مرة واحدة فقط/);
  // واجهة API بلا مفتاح، وزر يدوي، ولا تطبيق صامت، وتجريبية معزولة عن تحديث الإنتاج
  assert.match(app, /\/sync\/manual-update/);
  assert.match(app, /\/device-updates\//);
  assert.match(app, /\/auth\/login/);
  assert.match(app, /تحديث بيانات الإنترنت/);
  assert.match(app, /confirmAndApplyDeviceUpdate/);
  assert.match(app, /التأكيد الأول — عرض الفرق/);
  assert.match(app, /التأكيد الثاني — تطبيق هذه الإضافة فقط/);
  assert.doesNotMatch(app, /applyStagedSync|sync_apply/); // لا تطبيق جماعي صامت
  const items = L.syncPlanItems(plan);
  assert.equal(items.length, 2);
  assert.match(items.find(i => i.entity === 'approvals').diffAr, /طلب إضافة مولود/);
  assert.equal(L.syncPlanItems(again).length, 0);
  assert.match(app, /notifyApprovalDecision\(req, true\)/);
  assert.doesNotMatch(app, /mrahi_sync_settings'.*BACKUP|BACKUP_SETTING_KEYS = \[[^\]]*mrahi_sync/);
  assert.match(upd, /MRAH_TRIAL/);
  assert.match(upd, /internetEnabled\(\)/);
  assert.match(build, /APP_TRIAL/);
  assert.match(build, /MRAH_TRIAL/);
});

test('إعلانات محاكاة فقط: باتصال النت والموافقة، بلا مخزّن ولا شبكة حقيقية', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const base = { route: 'home', role: 'owner', simulation: true, consent: true, internetEnabled: true, online: true };
  assert.equal(L.adsDecision(base).show, true);
  assert.equal(L.adsDecision(Object.assign({}, base, { online: false })).show, false); // ما دخل النت: لا إعلان
  assert.match(L.adsDecision(Object.assign({}, base, { online: false })).reasonAr, /لا إعلان مخزّن/);
  assert.equal(L.adsDecision(Object.assign({}, base, { consent: false })).show, false);
  assert.equal(L.adsDecision(Object.assign({}, base, { internetEnabled: false })).show, false);
  assert.equal(L.adsDecision(Object.assign({}, base, { simulation: false })).show, false);
  for (const route of ['animals', 'animal', 'animal-edit', 'newborns', 'notes', 'messages', 'backup']) {
    assert.equal(L.adsDecision(Object.assign({}, base, { route })).show, false, route); // لا تعيق الحظيرة أو الحفظ
  }
  assert.equal(L.adsDecision(Object.assign({}, base, { role: 'shepherd' })).show, false);
  assert.equal(L.adsDecision(Object.assign({}, base, { ownerPaidNoAds: true })).show, false); // إيقاف المالك/المدفوع
  assert.deepEqual(L.normalizeAdsSettings({ simulation: true, adContent: 'x', accountId: 'y' }),
    { simulation: true, consent: false, ownerPaidNoAds: false }); // لا محتوى ولا حساب يُحفظ
  assert.match(app, /موضع إعلان — محاكاة فقط/);
  assert.match(app, /addEventListener\('offline'/);
  assert.doesNotMatch(app, /adsbygoogle|admob|googlesyndication|doubleclick/i); // لا شبكة إعلانات حقيقية
  assert.doesNotMatch(app, /BACKUP_SETTING_KEYS = \[[^\]]*mrahi_ads/);
});

test('ربط API الحي: عمليات دلتا بهائم/حظائر متغيرة فقط بهويات UUID ثابتة', () => {
  const input = {
    animals: [
      { id: 1, code: '34', type: 'goat', sex: 'female', status: 'present', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-28T10:00:00Z' },
      { id: 2, code: '35', type: 'goat', sex: 'male', status: 'present', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-10T10:00:00Z' },
    ],
    pens: [{ id: 9, name: 'حظيرة الماعز', type: 'goat', updated_at: '2026-12-28T09:00:00Z' }],
    pensUpdatedAt: '2026-12-28T09:00:00Z',
    cursor: '2026-12-20T00:00:00Z',
  };
  const r = L.buildLiveOperations(input);
  assert.equal(r.operations.length, 2); // بهيمة متغيرة + حظيرة، لا القديمة ولا snapshot
  assert.ok(r.operations.every(op => /^[0-9a-f-]{36}$/.test(op.op_id) && /^[0-9a-f-]{36}$/.test(op.entity_id)));
  assert.equal(r.operations[1].action, 'update');
  assert.equal(r.operations[1].changed_fields.tag_number, '34');
  assert.equal(L.buildLiveOperations(input).operations[1].op_id, r.operations[1].op_id); // تكرار = مكرر خادمياً
  assert.equal(r.nextCursor, '2026-12-28T10:00:00Z');
});

test('أول رفع بعد استعادة: بلا تواريخ يدخل، والدفعات بعدد وحجم، وسبب الخادم العربي يظهر', () => {
  const animals = Array.from({ length: 250 }, (_, i) => ({ id: i + 1, code: String(i + 1), type: 'goat', sex: 'female', status: 'present', notes: 'س'.repeat(2000) }));
  const r = L.buildLiveOperations({ animals, pens: [{ id: 1, name: 'الماعز الأولى', type: 'goat' }], cursor: '' });
  assert.equal(r.operations.length, 251); // لا إسقاط صامت لقديم بلا تاريخ
  assert.ok(r.operations.every(op => op.new_version >= 1 && op.new_version > op.base_version));
  const chunks = L.chunkLiveOperations(r.operations, 100, 120000);
  assert.ok(chunks.length >= 3);
  assert.ok(chunks.every(c => c.length <= 100 && JSON.stringify(c).length <= 121000));
  assert.equal(chunks.flat().length, 251);
  // بعد مؤشر: حظيرة بلا تاريخ لا تُعاد كل ضغطة
  assert.equal(L.buildLiveOperations({ animals: [], pens: [{ id: 1, name: 'أ' }], cursor: '2026-12-28T00:00:00Z' }).operations.length, 0);
  assert.equal(L.authErrorAr(400, { message_ar: 'عملية رقم ٣ غير صالحة' }, ''), 'عملية رقم ٣ غير صالحة');
  assert.match(L.authErrorAr(413, {}, ''), /تُقسَّم/);
});

test('ربط API الحي: حمولة مولود الراعي وخطة تطبيق الإضافة المعتمدة', () => {
  const mother = { id: 5, code: '34', type: 'goat', sex: 'female', status: 'present' };
  const payload = L.shepherdNewbornPayload(
    { obj: { type: 'goat', sex: 'female', mother_id: 5, birth: '2026-12-28' } }, mother);
  assert.equal(payload.mother_tag, '34');
  const plan = L.deviceDeltaPlan({ species: 'goat', sex: 'female', mother_tag: '34', birth_date: '2026-12-28' }, [mother]);
  assert.equal(plan.action, 'insert_newborn');
  assert.equal(plan.animal.mother_id, 5);
  assert.equal(L.deviceDeltaPlan({ species: 'goat', sex: 'male', mother_tag: '99' }, [mother]).mother, null);
  assert.equal(L.deviceDeltaPlan({ note_ar: 'مريضة' }, []).action, 'add_note');
  assert.equal(L.deviceDeltaPlan({}, []).action, 'unknown');
});

test('لغات الراعي الخمس: اتجاه وترجمة واجهة وملاحظات ورسائل مع الأصل', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(require('node:path').join(__dirname, '..', 'app.js'), 'utf8');
  assert.deepEqual(L.SHEPHERD_LANGS.map(x => x.k), ['bn', 'hi', 'am', 'ur', 'so']);
  assert.equal(L.langDir('ur'), 'rtl');
  for (const lang of ['bn', 'hi', 'am', 'so']) assert.equal(L.langDir(lang), 'ltr');
  assert.equal(L.langDir('ar'), 'rtl');
  for (const lang of ['bn', 'hi', 'am', 'ur', 'so']) {
    const out = L.translateUiText('الحظيرة مريضة اليوم', [], 'ar', lang);
    assert.equal(out.translated, true, lang);
    assert.ok(!out.text.includes('الحظيرة'), lang);
    const back = L.translateUiText(out.text, [], lang, 'ar');
    assert.ok(back.text.includes('الحظيرة'), lang + ' back: ' + back.text);
    assert.ok(L.textOverridePairs([{ k: 'x', d: 'الحظيرة', b: 'খামার' }], {}, {}, lang).length > 0, lang);
  }
  // الإدارة عربي فقط مهما كانت لغة العضو
  assert.equal(L.routeLang({ role: 'supervisor', lang: 'ur' }, 'notes'), 'ar');
  assert.equal(L.routeLang({ role: 'owner', lang: 'hi' }, 'home'), 'ar');
  assert.equal(L.routeLang({ role: 'shepherd', lang: 'ur' }, 'sync'), 'ur'); // أونلاين فقط: لوحته وحدها بلغته
  assert.equal(L.routeLang({ role: 'shepherd', lang: 'so' }, 'sync'), 'so'); // لوحة الراعي على sync بلغته؛ إدارة المالك/المشرف عربي فقط أعلاه
  // لغة الراعي تُحفظ، والمشرف عربي قسراً، والرسائل تحفظ لغتي الطرفين والأصل
  assert.equal(L.normalizeMembers([{ id: '1', name: 'أ', role: 'shepherd', lang: 'am' }])[0].lang, 'am');
  assert.equal(L.normalizeMembers([{ id: '2', name: 'ب', role: 'supervisor', lang: 'ur' }])[0].lang, 'ar');
  const msg = L.normalizeMessages([{ id: 'm', from_id: '1', to_id: 'owner', text: 'x', from_lang: 'hi', to_lang: 'ar' }])[0];
  assert.equal(msg.from_lang, 'hi');
  assert.match(app, /mb_lang/);
  assert.match(app, /أسماء البهائم لا تُترجم/);
  assert.match(app, /langDir/);
});

test('تسجيل سهل 1.0.365: جوال وكلمة مرور فقط، اشتراك 101، استرجاع وطلب راعٍ بلا دعوة', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  // رقم الاشتراك بسيط متسلسل من 101؛ المعرف الداخلي HL-... لا يُعرض أبداً
  const owner101 = L.normalizeLiveMember({ member: { client_number: 'HL-XXXXXX-XXXXXX', subscription_number: 101, role: 'owner' }, subscription_number: 101 });
  assert.equal(owner101.client_number, '101');
  assert.equal(owner101.subscription_number, 101);
  assert.equal(JSON.stringify(owner101).includes('HL-'), false);
  assert.equal(L.normalizeLiveMember({ member: { client_number: 'HL-XXXXXX-XXXXXX', role: 'owner' } }).client_number, '');
  assert.equal(L.normalizeLiveMember({ subscription_number: '102', role: 'shepherd' }).client_number, '102');
  assert.match(app, /ترحيل 1\.0\.371/);
  assert.match(app, /رقمك الاحتياطي لاسترجاع كلمة المرور/);
  assert.match(app, /أنت الآن متصل بالإنترنت/);
  assert.match(app, /وارد الراعي/);
  assert.match(app, /beepAlert/);
  assert.match(app, /mrahi_seen_inbox/);
  assert.equal(L.authErrorAr(400, { error: 'manual delta update confirmation and operations required' }, 'manual delta'), 'تعذّر إتمام الطلب — راجع البيانات وحاول مرة أخرى');
  assert.equal(L.extractRecoveryCode({ backup_number: '10141' }), '10141');
  assert.equal(L.normalizeLiveMember({}), null);
  assert.equal(L.normalizeInviteCode({ invite: { code: 'ABC123' } }), 'ABC123');
  assert.equal(L.normalizePhone('0501234567'), '+966501234567');
  assert.equal(L.normalizePhone('+966501234567'), '+966501234567');
  assert.equal(L.normalizePhone('501234567'), '+966501234567');
  assert.equal(L.isValidPhone('0501234567'), true);
  assert.equal(L.isValidPhone('123'), false);
  assert.equal(L.extractAuthToken({ token: 't1' }), 't1');
  assert.equal(L.extractRecoveryCode({ recovery_code: 'R-1' }), 'R-1');
  assert.match(L.authErrorAr(429, { retry_after: 120 }), /محاولات كثيرة.*2 دقيقة/);
  assert.match(L.authErrorAr(401, {}), /غير صحيحة/);
  assert.match(L.authErrorAr(409, {}), /مسجّل من قبل/);
  // بلا بريد وبلا رمز بريد وبلا حقل عنوان يدوي
  assert.doesNotMatch(app, /sync_url|عنوان خدمة الإنترنت المنشور|live_email|email-otp|sign-up\/email/);
  assert.match(app, /if \(window\.MRAH_API_BASE\) norm\.baseUrl = window\.MRAH_API_BASE/);
  for (const path of ['/register/owner', '/auth/login', '/auth/recover', '/auth/register-shepherd', '/member-requests']) {
    assert.ok(app.includes(path), path);
  }
  assert.match(app, /إنشاء حساب مالك جديد/);
  assert.match(app, /رقم الاشتراك/);
  assert.doesNotMatch(app, /ينشأ رقم اشتراكك \(يبدأ بـ101\)/);
  assert.match(app, /رقمك الاحتياطي لاسترجاع كلمة المرور — احفظه، يظهر مرة واحدة فقط/);
  assert.doesNotMatch(app, /دعوة مشرف أو راعٍ/); // 1.0.368 الدعوة ليست في واجهة العميل
  assert.match(app, /subscriptionBannerHtml/);
});

test('الخدمات والعمليات ظاهرة للمالك والمشرف ومحدودة للراعي 1.0.366', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  for (const [local, live] of [['owner', ''], ['supervisor', ''], ['shepherd', 'owner'], ['shepherd', 'supervisor'], ['owner', 'shepherd']]) {
    const v = L.menuVisibility(local, live);
    assert.equal(v.quick, true, local + '/' + live);
    assert.equal(v.settings, true, local + '/' + live);
  }
  assert.deepEqual(L.menuVisibility('shepherd', 'shepherd'),
    { manager: false, quick: false, settings: false, shepherdLimited: true });
  assert.equal(L.menuVisibility('shepherd', '').quick, false);
  // لا بطاقة خدمات في الرئيسية (قرار مالك 2026-12-29)؛ إدارة الحلال في ⋮ فقط، والهيدر يُحدّث عند كل رسم/دخول
  assert.equal((app.match(/data-go="#\/quick"/g) || []).length, 0);
  assert.match(app, /refreshHeaderMenus\(\);[\s\S]*?if \(cur\.role === 'shepherd'/);
  assert.match(app, /syncLocalMemberFromLive\(_liveMe\)/);
  assert.match(app, /syncLocalMemberFromLive\(_storedLive\)/);
  assert.match(app, /quickMenuCats\(\)/);
  assert.match(app, /settingsMenuCats\(\)/);
});


test('توزيع القائمتين: ☰ إدارية بحتة و⋮ إدارة الحلال بلا تكرار 1.0.367', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const quick = app.slice(app.indexOf('function quickMenuCats()'), app.indexOf('function screenQuickMenu()'));
  const settings = app.slice(app.indexOf('function settingsMenuCats()'), app.indexOf('// بنود إعدادات الحظيرة الفرعية'));
  for (const h of ['#/pens','#/animals','#/newborns','#/sires','#/females','#/archive','#/herdsettings','#/inspect','#/pregnancies','#/bulk','#/trash','#/conflicts']) {
    assert.ok(quick.includes("'" + h + "'"), 'quick ' + h);
    assert.ok(!settings.includes("'" + h + "'"), 'settings must not contain ' + h);
  }
  for (const h of ['#/sync','#/members','#/messages','#/approvals','#/control','#/backup','#/texts','#/guide']) {
    assert.ok(settings.includes("'" + h + "'"), 'settings ' + h);
    assert.ok(!quick.includes("'" + h + "'"), 'quick must not contain ' + h);
  }
  const hashes = [...(quick + settings).matchAll(/'#\/[a-z-]+(?:\/[a-z0-9]+)?'/g)].map(m => m[0]);
  assert.equal(new Set(hashes).size, hashes.length, 'duplicate menu destination: ' + hashes.join(','));
  assert.ok(!app.includes('servicesCard'), 'no herd services card duplicated inside ☰');
  // بحث القوائم لا يكرر وجهة واحدة من بنود الحظيرة الفرعية
  const cats = [
    { title: '⋮ إدارة الحلال', items: [['🏠 الحظائر', '#/pens', 'حظيرة']] },
    { title: '⚙️ إعدادات الحظيرة', items: [['🏠 الحظائر (إضافة/تعديل)', '#/pens', 'حظيرة']] },
  ];
  assert.equal(L.searchMenuItems(cats, 'حظيرة').length, 1);
  // الراعي وحده محدود، والمالك/المشرف يريان القائمتين
  assert.equal(L.menuVisibility('shepherd', 'shepherd').quick, false);
  assert.equal(L.menuVisibility('owner', '').quick, true);
  assert.equal(L.menuVisibility('supervisor', '').settings, true);
});


test('ترتيب الرئيسية والقائمتين 1.0.377: الحساب أعلى ☰ والبطاقات الثلاث تحت وبلا فارغ', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const home = app.slice(app.indexOf('function screenHome()'), app.indexOf('/* ===== النصائح والمعلومات ===== */'));
  // معلومات الحساب/الاتصال ليست في الرئيسية، وأعلى ☰ فقط لا ⋮
  assert.ok(!home.includes('subscriptionBannerHtml()'), 'no account banner on home');
  assert.match(app, /menuKey === 'settings' && internetVersionVisible\(\) \? subscriptionBannerHtml\(\) : ''/);
  // الراعي بلا ☰: حالته أعلى لوحة الراعي في sync
  assert.match(app, /isShepherdLive \? subscriptionBannerHtml\(\) : ''/);
  // البطاقات الثلاث تحت (بعد بحث/ولادات جديدة) وبألوانها، وكل فارغة مخفية
  for (const [cond, label, cls] of [['births.length','ولادات قادمة','amber'],['vaccs.length','تطعيمات قادمة','blue'],['treats.length','علاجات حالية','red']]) {
    assert.ok(home.includes(cond + " ? stat('data-go=\"#/alerts\"', " + cond + ", '" + label + "', '" + cls + "')"), label);
  }
  assert.match(home, /upcomingCards\.length \? statRow\(upcomingCards\.length, upcomingCards\) : ''/);
  assert.ok(home.indexOf('${hasHerd ? upcomingRow') > home.indexOf('الولادات الجديدة'), 'upcoming cards below recent births');
  assert.ok(home.indexOf("'موجود كله'") < home.indexOf('${hasHerd ? upcomingRow'), 'present card above upcoming cards');
  // إدارة الحلال في ⋮ والإدارة في ☰ باقية
  assert.equal(L.menuVisibility('shepherd', 'shepherd').settings, false);
  assert.equal(L.menuVisibility('owner', '').quick, true);
});


test('الرئيسية بلا بطاقة خدمات ومربعات ملونة 1.0.378', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const css = fs.readFileSync(__dirname + '/../app.css', 'utf8');
  const home = app.slice(app.indexOf('function screenHome()'), app.indexOf('/* ===== النصائح والمعلومات ===== */'));
  assert.ok(!home.includes('⋮ الخدمات والعمليات</div>'), 'no services card on home');
  assert.ok(!home.includes('data-go="#/quick"'), 'home does not link services card');
  assert.match(app, /quickBtn.*#\/quick/, 'services stay in three dots');
  for (const cls of ['blue','pink','lavender','amber','mint','sand','teal']) {
    assert.ok(home.includes("'" + cls + "'"), cls + ' used on home');
    assert.match(css, new RegExp('\\.stat\\.' + cls + ' \\{ background: #[0-9A-Fa-f]{6}; \\}'), cls + ' pastel');
  }
  assert.match(home, /bornM \? stat\('data-born="male"'/);
  assert.match(home, /forSale \? stat\('data-sale="1"'/);
  assert.match(home, /dead \? stat\('data-sfilter="dead"'/);
});

test('كلمة مرور الحساب ٤ أرقام فقط أيّ خانات وصفحة بسيطة 1.0.370', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  for (const ok of ['7392', '1234', '4321', '1111', '0000', '1212', '1122', '1357', '2580', '9665']) assert.equal(L.isValidPin4(ok), true, ok);
  for (const bad of ['258', '25800', '25a0', '']) assert.equal(L.isValidPin4(bad), false, bad);
  assert.match(app, /id="live_password"[^>]*inputmode="numeric"[^>]*maxlength="4"/);
  assert.match(app, /id="live_phone"/);
  assert.ok(!app.includes('id="live_name"'), 'no name field');
  assert.ok(!app.includes('live_password_confirm'), 'no confirm field');
  assert.ok(!app.includes('live_new_password_confirm'), 'no new confirm field');
  assert.match(app, /id="live_recover_box" hidden/);
  assert.ok(!app.includes('live_invite_box'), 'invite box removed 2026-12-29');
  assert.match(app, /data-toggle-pass="live_password"/);
  assert.ok(!app.includes('كلمة المرور ٨ أحرف'));
});


test('واجهة العميل تسجيل وتحديث وحلاله فقط بلا دعوة أو إعلانات 1.0.368', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const syncStart = app.indexOf('function screenSync()'); const sync = app.slice(syncStart, syncStart + 60000);
  assert.ok(!sync.includes('invite_create'), 'no invite creation in client UI');
  assert.ok(!sync.includes('ads_save'), 'no ads settings in client UI');
  assert.ok(!sync.includes('مواضع الإعلان'), 'no ads card in client UI');
  assert.match(sync, /تحديث بيانات الإنترنت/);
  assert.match(sync, /لا ترى إلا حلالك ودخولك/);
});

test('أقسام القائمتين تتمدد وتنكمش وحالتها محفوظة والبحث يفتح المطابق 1.0.379', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const css = fs.readFileSync(__dirname + '/../app.css', 'utf8');
  // منطق الطيّ: المحفوظ يغلب الافتراضي، والتبديل لا يمس بقية الأقسام
  assert.equal(L.menuSectionOpen({}, 'quick:breeding', true), true);
  assert.equal(L.menuSectionOpen({}, 'quick:health', false), false);
  assert.equal(L.menuSectionOpen({ 'quick:health': true }, 'quick:health', false), true);
  assert.equal(L.menuSectionOpen({ 'quick:breeding': false }, 'quick:breeding', true), false);
  const s1 = L.toggleMenuSection({}, 'quick:health', false);
  assert.deepEqual(s1, { 'quick:health': true });
  const s2 = L.toggleMenuSection(s1, 'settings:data', false);
  assert.deepEqual(s2, { 'quick:health': true, 'settings:data': true });
  assert.equal(L.toggleMenuSection(s2, 'quick:health', false)['quick:health'], false);
  // البحث يرجع مفتاح القسم ليُفتح ويُبرز
  const cats = [
    { key: 'breeding', title: '🐑 إدارة الحلال', items: [['🐑 الحلال', '#/animals', 'حلال']] },
    { key: 'health', title: '💉 الصحة', items: [['💉 إعطاء تطعيم', '#/vaccinate/0', 'لقاح']] },
  ];
  const m = L.searchMenuItems(cats, 'تطعيم');
  assert.equal(m.length, 1);
  assert.equal(m[0][3], 'health');
  // الواجهة: عنوان القسم زر بسهم وحالة محفوظة محلياً، والبحث يبرز النتيجة
  assert.match(app, /button type="button" class="menu-section menu-toggle"/);
  assert.match(app, /aria-expanded=/);
  assert.match(app, /mrahi_menu_sections/);
  assert.match(app, /toggleMenuSection\(loadMenuSections\(\)/);
  assert.match(app, /menu-row menu-hit/);
  assert.match(css, /button\.menu-section/);
  assert.match(css, /\.menu-row\.menu-hit/);
  // الصلاحيات كما هي: القائمتان من تعريفيهما دون تغيير
  assert.match(app, /function quickMenuCats\(\)/);
  assert.match(app, /function settingsMenuCats\(\)/);
});

test('وضع الراعي أونلاين فقط بلا بيانات محلية 1.0.380', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  // مسار واحد فقط: لوحة النت
  assert.deepEqual(L.SHEPHERD_ROUTES, ['sync']);
  assert.equal(L.shepherdRouteAllowed('sync'), true);
  for (const r of ['home', 'animals', 'females', 'sires', 'newborns', 'animal', 'notes', 'messages', 'backup']) {
    assert.equal(L.shepherdRouteAllowed(r), false, r);
  }
  // المسح يشمل جداول الحلال ومفاتيحها، ولا يمس الجلسة
  for (const st of ['mrahi_animals', 'mrahi_notes', 'mrahi_media', 'mrahi_backups', 'mrahi_settings']) {
    assert.ok(L.SHEPHERD_WIPE_STORES.includes(st), st);
  }
  for (const k of ['mrahi_approval_requests', 'mrahi_messages_local', 'mrahi_seen_inbox', 'mrahi_pens']) {
    assert.ok(L.SHEPHERD_WIPE_KEYS.includes(k), k);
  }
  assert.ok(!L.SHEPHERD_WIPE_KEYS.includes('mrahi_live_session'), 'session kept');
  assert.ok(!L.SHEPHERD_WIPE_KEYS.includes('mrahi_live_member'), 'login identity kept');
  // نص الانقطاع بكل لغات الراعي
  for (const lang of ['ar', 'bn', 'hi', 'am', 'ur', 'so']) {
    assert.ok(L.shepherdText(lang, 'offline').length > 10, lang);
  }
  // الواجهة: مسح عند الدخول والإقلاع، لا نسخ، لا طلب محلي، انقطاع بلا بيانات
  assert.match(app, /async function wipeShepherdLocalData\(\)/);
  assert.match(app, /if \(member\.role === 'shepherd'\) await wipeShepherdLocalData\(\)/);
  assert.match(app, /if \(_m\.role === 'shepherd'\) \{[\s\S]*?await wipeShepherdLocalData\(\)/);
  assert.match(app, /وضع الراعي أونلاين فقط — أضف المولود من لوحة الراعي/);
  assert.ok(!app.includes("saveApprovals(pend.concat"), 'no local pending request');
  assert.match(app, /if \(isShepherd\(\)\) return; \/\/ أونلاين فقط: لا نسخ/);
  assert.match(app, /navigator\.onLine === false\) \{ _shepherdMirror = null; throw new Error\('offline'\)/);
  assert.match(app, /لا اتصال بالإنترنت — لا بيانات على هذا الجهاز/);
  assert.match(app, /\[\['#\/sync', '🧑‍🌾', 'لوحة الراعي'\]\]/);
});

test('تحديث داخلي مالك وراعٍ بلا إجبار، والتجريبية من وسمها', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const upd = fs.readFileSync(__dirname + '/../updater.js', 'utf8');
  const wf = fs.readFileSync(__dirname + '/../.github/workflows/android-trial.yml', 'utf8');
  // التجريبية من وسمها وحده، والإنتاج من وسمه، بلا عبور
  assert.deepEqual(updater.updateUrls(true), {
    versionJson: 'https://github.com/alaoufi/Hlaly/releases/download/apk-trial/version.json',
    apk: 'https://github.com/alaoufi/Hlaly/releases/download/apk-trial/hlaly-trial.apk',
  });
  assert.match(updater.updateUrls(false).versionJson, /apk-latest\/version\.json$/);
  assert.ok(!upd.includes('لا تحديث إنتاجي منها'), 'trial no longer excluded');
  // فحص عند الفتح للراعي المسجل دائماً، ومالك الجهاز فقط لا فحص خلفي له
  assert.match(upd, /if \(!shepherd && !window\.MRAH_TRIAL && !internetEnabled\(\)\) return;/);
  assert.match(upd, /mrahi_live_member/);
  assert.match(upd, /scheduleBoot/);
  // اختياري: زر لاحقاً ولا حجب
  assert.match(upd, /TX\('later'\)/);
  assert.match(upd, /TX\('optional'\)/);
  // تنزيل من إصدارات حلالي الرسمية فقط وتثبيت فوق الحالي
  assert.match(upd, /releases\/download\//);
  assert.match(upd, /downloadApk\(apkUrl/);
  assert.match(upd, /installApk\(path/);
  // نصوص التحديث بكل لغات الراعي + العربية
  for (const lang of ['ar', 'bn', 'hi', 'am', 'ur', 'so']) {
    for (const k of ['title', 'now', 'later', 'downloading', 'latest', 'offline']) {
      assert.ok(updater.updateText(lang, k).length > 2, lang + ':' + k);
    }
    assert.ok(L.shepherdText(lang, 'updateApp').length > 2, lang + ':updateApp');
    assert.ok(L.shepherdText(lang, 'updateAvailable').length > 2, lang + ':updateAvailable');
  }
  assert.notEqual(updater.updateText('bn', 'title'), updater.updateText('ar', 'title'));
  // زر الشرطات للمالك في التجريبية أيضاً، وزر لوحة الراعي بلغته
  assert.match(app, /I\(window\.MRAH_APK, '🔄 تحقق من وجود تحديث', '__checkupdate'/);
  assert.ok(!app.includes("MRAH_APK && !window.MRAH_TRIAL, '🔄 تحقق"), 'trial owner button enabled');
  assert.match(app, /id="sh_app_update"/);
  assert.match(app, /window\.mrahiCheckUpdate\(shLang\)/);
  assert.match(app, /id="sh_update_banner"/);
  // سير التجريبية ينشر version.json يشير للأصل الثابت
  assert.match(wf, /releases\/download\/apk-trial\/hlaly-trial\.apk/);
  assert.match(wf, /^\s+version\.json$/m);
  assert.match(wf, /1.0.383/);
});


test('نسخة الإنترنت إخفاء/إظهار افتراضي مخفي 1.0.382', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  const upd = fs.readFileSync(__dirname + '/../updater.js', 'utf8');
  // الافتراضي مخفي، والإظهار صريح فقط
  for (const raw of [null, undefined, '', '0', 'false', 0]) assert.equal(L.internetVersionVisible(raw), false, String(raw));
  for (const raw of ['1', 'true', true]) assert.equal(L.internetVersionVisible(raw), true, String(raw));
  assert.deepEqual(L.INTERNET_ROUTES, ['sync', 'members', 'messages', 'approvals']);
  // تبويب/قسم باسمها فيه إخفاء/إظهار
  assert.match(app, /title: '🌐 نسخة الإنترنت'/);
  assert.match(app, /إخفاء نسخة الإنترنت \(ظاهرة الآن\)/);
  assert.match(app, /إظهار نسخة الإنترنت \(مخفية الآن\)/);
  assert.match(app, /function screenInternetVersion\(\)/);
  assert.match(app, /id="netHide"/); assert.match(app, /id="netShow"/);
  // مخفية: جهاز فقط مالك بلا لغات/صلاحيات، ومسارات النت محجوبة، وبنودها غائبة
  assert.match(app, /if \(!internetVersionVisible\(\)\) return ownerMember\(\);/);
  assert.match(app, /INTERNET_ROUTES\.includes\(name\)/);
  assert.match(app, /I\(net, '🌐 حساب الإنترنت/);
  assert.match(app, /I\(net && can\('animals', 'admin'\), '👥 الأعضاء والصلاحيات'/);
  assert.match(app, /I\(net, '💬 مراسلة الأعضاء'/);
  assert.match(app, /I\(net && isAdmin\(\), '✅ طلبات الاعتماد'/);
  assert.match(app, /internetVersionVisible\(\) \? langCard : ''/);
  assert.match(app, /menuKey === 'settings' && internetVersionVisible\(\) \? subscriptionBannerHtml/);
  // إلغاء تنشيط: مؤقت وارد يقف، لا فحص وارد/جلسة/تحديث خلفي، بلا حذف جلسة محفوظة
  assert.match(app, /function stopInboxWatch\(\)/);
  assert.match(app, /async function checkInboxAlerts\(\) \{\s+if \(!internetVersionVisible\(\)\) return;/);
  assert.match(app, /جلسة محفوظة تُفحص مرة لمعرفة هل فتح مالك النظام التحكم/);
  assert.match(upd, /mrahi_internet_version_visible'\) !== '1'\) return;/);
  const hideFn = app.slice(app.indexOf('async function setInternetVersionVisible'), app.indexOf('function screenInternetVersion'));
  assert.ok(!hideFn.includes("removeItem('mrahi_live_session')"), 'session preserved on hide');
  assert.ok(!hideFn.includes("removeItem('mrahi_live_member')"), 'account preserved on hide');
  assert.match(hideFn, /stopInboxWatch\(\)/);
  // إظهار: تنشيط سهل بجلسة محفوظة وعودة الوارد
  assert.match(hideFn, /restoreLiveSession\(\)/);
  assert.match(hideFn, /startInboxWatch\(\)/);
  // إقلاع مخفي: لا استعادة جلسة ولا راعٍ يمسح/يحجب بيانات الجهاز
  assert.match(app, /restoreLiveSession\(\); \/\/ جلسة سابقة فقط لفحص فتح التحكم/);
  assert.match(app, /const _storedLive = _netVisible &&/);
});
