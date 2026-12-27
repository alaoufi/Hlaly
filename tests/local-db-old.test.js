// تكامل قاعدة قديمة: متاجر ناقصة + بيانات موجودة، ثم إضافة مولود بفارق < 4 شهور
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { indexedDB: _idb, IDBKeyRange: _kr } = require('fake-indexeddb');
global.window = global.window || {};
global.indexedDB = _idb;
global.IDBKeyRange = _kr;

test('قاعدة قديمة: إضافة مولود تثبت بسجل وعدد، وإعادة المحاولة لا تكرر', async () => {
  const { indexedDB, IDBKeyRange } = require('fake-indexeddb');
  // قاعدة قديمة بنسخة أقدم ومتاجر أقل (بلا edit_log/media/notes...)
  await new Promise((resolve, reject) => {
    const req = indexedDB.open('mrahi_local', 5);
    req.onupgradeneeded = () => {
      const db = req.result;
      ['mrahi_animals', 'mrahi_births', 'mrahi_pregnancies'].forEach(n =>
        db.createObjectStore(n, { keyPath: 'id', autoIncrement: true }));
      db.createObjectStore('mrahi_settings', { keyPath: 'key' });
      const tx = req.transaction;
      tx.objectStore('mrahi_animals').add({ id: 34, type: 'goat', sex: 'female', status: 'present', source: 'purchased', code: '34' });
      tx.objectStore('mrahi_animals').add({ id: 40, type: 'goat', sex: 'female', status: 'present', source: 'born', code: '', mother_id: 34, birth: '2026-09-28' });
    };
    req.onsuccess = () => { req.result.close(); resolve(); };
    req.onerror = () => reject(req.error);
  });
  global.window = {};
  global.indexedDB = indexedDB;
  global.IDBKeyRange = IDBKeyRange;
  eval(fs.readFileSync(__dirname + '/../local-db.js', 'utf8'));
  const sb = global.window.createMrahLocalClient();
  const before = await sb.from('mrahi_animals').select('*');
  assert.equal(before.error, null);
  assert.equal(before.data.length, 2);
  const newborn = { type: 'goat', sex: 'female', status: 'present', source: 'born', code: '', mother_id: 34,
    birth: '2026-12-27', client_token: 'of_save-test-one0',
    birth_interval_override: 'حُفظ رغم تنبيه فارق ولادتين: سابق 2026-09-28، فارق 90 يوم، حد 120 يوم' };
  const ins = await sb.from('mrahi_animals').insert(newborn).select().single();
  assert.equal(ins.error, null, JSON.stringify(ins.error));
  assert.ok(ins.data && ins.data.id > 40, 'معرّف جديد بعد بيانات قديمة');
  assert.equal(ins.data.birth_interval_override, newborn.birth_interval_override);
  // إعادة محاولة بنفس الرمز: نفس السجل، لا تكرار
  const retry = await sb.from('mrahi_animals').insert({ ...newborn }).select().single();
  assert.equal(retry.error, null);
  assert.equal(retry.data.id, ins.data.id);
  const after = await sb.from('mrahi_animals').select('*');
  assert.equal(after.data.length, 3);
  // تحديث وحذف على القاعدة القديمة بعد الترحيل
  const upd = await sb.from('mrahi_animals').update({ counted: true, counted_reason: 'إضافة يدوية' }).eq('id', ins.data.id);
  assert.equal(upd.error, null);
  const del = await sb.from('mrahi_animals').delete().eq('id', 40);
  assert.equal(del.error, null);
  const final = await sb.from('mrahi_animals').select('*');
  assert.equal(final.data.length, 2);
  assert.equal(final.data.find(a => a.id === ins.data.id).counted_reason, 'إضافة يدوية');
});

test('إعادة إقلاع بعد إصلاح قاعدة برقم أعلى، وتحديث مفقود يفشل، وتصحيح رمز لا يُبتلع', async () => {
  const fs2 = require('node:fs');
  // وحدة جديدة = إقلاع جديد على القاعدة نفسها (قد تكون برقم 7 بعد الإصلاح)
  global.window = global.window || {};
  eval(fs2.readFileSync(__dirname + '/../local-db.js', 'utf8'));
  const sb2 = global.window.createMrahLocalClient();
  const rows = await sb2.from('mrahi_animals').select('*');
  assert.equal(rows.error, null, JSON.stringify(rows.error));
  assert.ok(rows.data.length >= 2);
  const missing = await sb2.from('mrahi_animals').update({ counted: true }).eq('id', 999999);
  assert.ok(missing.error, 'تحديث سجل غير موجود يجب أن يفشل لا نجاح وهمي');
  const ins = await sb2.from('mrahi_animals').insert({ type:'goat', sex:'male', status:'present', code:'77', client_token:'tok-fix-1' }).select().single();
  assert.equal(ins.error, null);
  const fixed = await sb2.from('mrahi_animals').insert({ type:'goat', sex:'female', status:'present', code:'78', client_token:'tok-fix-1' }).select().single();
  assert.equal(fixed.data.id, ins.data.id);
  assert.equal(fixed.data.code, '78');
  assert.equal(fixed.data.sex, 'female');
});
