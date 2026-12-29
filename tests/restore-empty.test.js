const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { indexedDB, IDBKeyRange } = require('fake-indexeddb');

global.window = global;
global.indexedDB = indexedDB;
global.IDBKeyRange = IDBKeyRange;
eval(fs.readFileSync(__dirname + '/../logic.js', 'utf8'));
eval(fs.readFileSync(__dirname + '/../local-db.js', 'utf8'));

const RESTORE_TABLES = [
  'mrahi_treatments','mrahi_vaccinations','mrahi_births','mrahi_pregnancies','mrahi_matings',
  'mrahi_vaccine_types','mrahi_treatment_types','mrahi_expenses','mrahi_med_stock','mrahi_types',
  'mrahi_animals','mrahi_trash','mrahi_notes','mrahi_tips'
];

test('استعادة على تجريبية فارغة: مسح كل جدول غير ممتلئ نجاح آمن ثم إدخال بالأعداد', async () => {
  const sb = createMrahLocalClient();
  for (const t of RESTORE_TABLES) {
    const r = await sb.from(t).delete().neq('id', -1);
    assert.equal(r.error, null, t);
    assert.deepEqual(r.data, [], t);
  }
  const old = { animals:[{id:1,species:'goat',gender:'أنثى',tag:'12'}], births:[{id:2,mother_id:1}],
    treatments:[{id:3,animal_id:1}], vaccinations:[], settings:{mrahi_pens:'[]'} };
  const { payload, report } = MrahiLogic.normalizeRestorePayload(old);
  assert.equal(payload.animals[0].code, '12');
  assert.equal(payload.births[0].offspring_id, null);
  assert.equal(report.counts.total, 3);
  let done = 0; const progress = [];
  const tick = () => { done++; progress.push(done + '/' + report.counts.total); };
  const animal = await sb.from('mrahi_animals').insert(payload.animals.map(({id,...a})=>a)).single();
  assert.equal(animal.error, null); tick();
  const birth = await sb.from('mrahi_births').insert(payload.births.map(({id,...b})=>({...b,mother_id:animal.data.id})));
  assert.equal(birth.error, null); tick();
  const treatment = await sb.from('mrahi_treatments').insert(payload.treatments.map(({id,...t})=>({...t,animal_id:animal.data.id})));
  assert.equal(treatment.error, null); tick();
  assert.deepEqual(progress, ['1/3','2/3','3/3']);
  for (const t of ['mrahi_animals','mrahi_births','mrahi_treatments']) {
    assert.equal((await sb.from(t).select('*')).data.length, 1, t);
  }
});

test('حذف غائب لا يخفي فشلاً حقيقياً: تحديث غائب وإدخال جدول مجهول يفشلان صراحة', async () => {
  const sb = createMrahLocalClient();
  assert.equal((await sb.from('mrahi_treatments').delete().eq('id', 999999)).error, null);
  assert.match((await sb.from('mrahi_treatments').update({name:'x'}).eq('id', 999999)).error.message, /السجل غير موجود/);
  assert.match((await sb.from('mrahi_missing_restore_table').insert({name:'x'})).error.message, /غير موجود/);
});
