const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../logic.js');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const app = read('app.js');
const guide = read('guide.js');
const updater = read('updater.js');
const buildWww = read('scripts/build-www.mjs');
const workflow = read('.github/workflows/android.yml');
const capacitor = JSON.parse(read('capacitor.config.json'));

test('الأساسية 1.0.384 بهوية الأساسية وخدمة إنترنت مضمّنة بلا هوية تجريبية', () => {
  assert.deepEqual(capacitor, { appId: 'me.alaoufi.mrahi', appName: 'حلالي', webDir: 'www' });
  assert.match(workflow, /default: '384'/);
  assert.match(workflow, /default: '1\.0\.384'/);
  assert.match(workflow, /versionCode \$\{\{ github\.event\.inputs\.version_code \|\| '384' \}\}/);
  assert.match(workflow, /tag_name: apk-latest/);
  assert.match(buildWww, /const API_BASE = process\.env\.APP_API_BASE \|\| 'https:\/\//);
  assert.match(buildWww, /const AUTH_BASE = process\.env\.APP_AUTH_BASE \|\| 'https:\/\//);
  assert.doesNotMatch(buildWww, /TRIAL \? 'https:\/\//);
  assert.match(app, /if \(window\.MRAH_API_BASE\) norm\.baseUrl = window\.MRAH_API_BASE/);
  assert.equal(L.SHEPHERD_APP_URL,
    'https://github.com/alaoufi/Hlaly/releases/download/apk-latest/hlaly.apk');
  assert.match(updater, /apk-latest\/hlaly\.apk/);
  assert.doesNotMatch(guide, /النسخة التجريبية وتحديث بيانات الإنترنت/);
});

test('نسخة الإنترنت مخفية افتراضياً والتحكم ل101 أو مفتوح برقم الاشتراك فقط', () => {
  assert.equal(L.internetVersionVisible(null), false);
  assert.equal(L.internetVersionVisible('0'), false);
  assert.equal(L.internetVersionVisible('1'), true);
  assert.equal(L.internetControlAllowed(null), false);
  assert.equal(L.internetControlAllowed({ client_number: 102 }), false);
  assert.equal(L.internetControlAllowed({ client_number: 101 }), true);
  assert.equal(L.internetControlAllowed({ subscription_number: 102, internet_control_enabled: true }), true);
  assert.match(app, /internetControlAllowed\(\) \? \[\{ key: 'internetversion'/);
  assert.match(app, /id="versionEntry"/);
  assert.match(app, /if \(taps < 7\) return;/);
  assert.match(app, /name === 'sync' && _internetLoginEntry/);
  assert.match(app, /setHash\('#\/internetversion'\)/);
  assert.match(app, /التطبيق يعمل على جهازك فقط الآن/);
});

const oldBackups = [
  {
    name: 'بلا حقول رقم وترقيم وانضمام واحتساب ونت',
    input: { animals: [{ id: 1, name: 'أم 42', type: 'goat', sex: 'female', mother_name: 'قديمة' }] },
    check: p => {
      assert.equal(p.animals[0].code, '');
      assert.equal(p.animals[0].tag_color, '');
      assert.equal(p.animals[0].code_date, null);
      assert.equal(p.animals[0].joined_date, null);
      assert.equal(p.animals[0].counted, null);
      assert.equal(p.settings.mrahi_internet_version_visible, '0');
      assert.equal(p.settings.mrahi_members_local, '[]');
      assert.equal(p.settings.mrahi_current_member, 'owner');
    },
  },
  {
    name: 'أسماء حقول قديمة وجداول ناقصة',
    input: {
      animals: [{ id: 2, number: '48', species: 'goat', gender: 'أنثى', birth_date: '2024-01-02',
        numbering_date: '2024-02-03', join_date: '2024-03-04', code_color: 'أصفر', code_shape: 'عريض', sire: 'فحل' }],
      births: [{ id: 3, mother: 2 }],
      settings: { mrahi_pens: '[]' },
    },
    check: p => {
      assert.equal(p.animals[0].code, '48');
      assert.equal(p.animals[0].sex, 'female');
      assert.equal(p.animals[0].birth, '2024-01-02');
      assert.equal(p.animals[0].code_date, '2024-02-03');
      assert.equal(p.animals[0].joined_date, '2024-03-04');
      assert.equal(p.animals[0].tag_color, 'أصفر');
      assert.equal(p.animals[0].father_name, 'فحل');
      assert.equal(p.births[0].mother_id, 2);
      assert.equal(p.expenses, undefined, 'مجموعة غائبة لا تمسح جدولها الحالي');
      assert.equal(p.settings.mrahi_pens, '[]');
    },
  },
  {
    name: 'حقول مستقبلية مجهولة وإعدادات قديمة',
    input: {
      animals: [{ id: 4, code: '9', type: 'camel', sex: 'male', future_cloud_field: { keep: true } }],
      notes: [{ id: 5, title: 'ملاحظة', future_note_field: 'يبقى' }],
      settings: { mrahi_text_overrides: '{}', future_setting: 'يبقى' },
      future_table: [{ id: 6, value: 'يبقى' }],
    },
    check: p => {
      assert.deepEqual(p.animals[0].future_cloud_field, { keep: true });
      assert.equal(p.notes[0].future_note_field, 'يبقى');
      assert.equal(p.settings.future_setting, 'يبقى');
      assert.deepEqual(p.future_table, [{ id: 6, value: 'يبقى' }]);
      assert.equal(p.settings.mrahi_messages_local, '[]');
      assert.equal(p.settings.mrahi_approval_requests, '[]');
    },
  },
  {
    name: 'جداول جهاز ونت جزئية بلا أعضاء أو رسائل أو طلبات',
    input: {
      animals: [{ id: 7, code: '10', type: 'sheep', sex: 'female', counted: true }],
      vaccinations: [{ id: 8, animal_id: 7 }],
      treatments: [{ id: 9, animal_id: 7, name: 'علاج' }],
      tips: [{ id: 10, title: 'نصيحة' }],
    },
    check: p => {
      assert.equal(p.animals[0].counted, true);
      assert.equal(p.vaccinations[0].client_token, '');
      assert.equal(p.treatments[0].next_due, null);
      assert.equal(p.tips[0].detail, '');
      assert.equal(p.settings.mrahi_text_overrides_bn, '{}');
      assert.equal(p.settings.mrahi_edit_unlock_permanent, '0');
    },
  },
];

for (const c of oldBackups) {
  test('استعادة قديمة بصمت وبلا ضياع: ' + c.name, () => {
    const before = JSON.parse(JSON.stringify(c.input));
    const { payload, report } = L.normalizeRestorePayload(c.input);
    assert.ok(payload, 'payload');
    assert.equal(payload.animals.length, before.animals.length);
    assert.ok(report.addedFields > 0);
    assert.equal(report.counts.animals, before.animals.length);
    c.check(payload);
  });
}

test('ترحيل جهاز قديم يضيف الحقول الناقصة ويحفظ العدد والحقول المجهولة', () => {
  const input = {
    animals: [
      { id: 1, number: '48', gender: 'أنثى', future_field: 'يبقى' },
      { id: 2, name: 'بلا رقم', species: 'camel' },
    ],
    births: [{ id: 3, mother: 1 }],
    vaccinations: [{ id: 4, animal_id: 1 }],
  };
  const { tables, report } = L.migrateLocalTables(input);
  assert.equal(report.ok, true);
  assert.equal(report.totalBefore, 4);
  assert.equal(report.totalAfter, 4);
  assert.equal(tables.animals[0].code, '48');
  assert.equal(tables.animals[0].future_field, 'يبقى');
  assert.equal(tables.animals[1].code, '');
  assert.ok('tag_shape' in tables.animals[1]);
  assert.ok('joined_date' in tables.animals[1]);
  assert.ok('counted' in tables.animals[1]);
  assert.equal(tables.births[0].mother_id, 1);
  assert.equal(tables.vaccinations[0].client_token, '');
});

test('الاستعادة ترجع نسخة الإنترنت مخفية وملغاة التنشيط بلا حذف جلسة', () => {
  assert.match(app, /localStorage\.setItem\('mrahi_internet_version_visible', '0'\)/);
  assert.match(app, /saveSyncSettings\(Object\.assign\(\{\}, ss, \{ enabled: false \}\)\)/);
  assert.match(app, /stopInboxWatch\(\)/);
  assert.doesNotMatch(app, /applyRestorePayload[\s\S]{0,12000}removeItem\('mrahi_live_session'\)/);
});
