// تكامل قاعدة قديمة: متاجر ناقصة + بيانات موجودة، ثم إضافة مولود بفارق < 4 شهور
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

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
