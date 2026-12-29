'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const L = require('../logic.js');
const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');

test('راعٍ أول مرة: اشتراك المالك + اسم مستخدم (اسم لا جوال) + ٤ خانات + لغة', () => {
  const r = L.shepherdRegisterPayload({ subscriptionNumber: '101', username: 'farog', password: '1234', lang: 'ur' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.body, { subscription_number: 101, username: 'farog', password: '1234', lang: 'ur' });
  // جوال كاسم مستخدم يُطبَّع، واسم عادي يبقى كما هو بلا تحقق جوال
  assert.equal(L.shepherdRegisterPayload({ subscriptionNumber: 101, username: '0501234567', password: 'abcd', lang: 'bn' }).body.username, '+966501234567');
  assert.equal(L.isValidUsername('farog'), true);
  assert.equal(L.isValidUsername('a b'), false);
  assert.equal(L.isValidPass4('ab12'), true);
  assert.equal(L.isValidPass4('123'), false);
  assert.equal(L.shepherdRegisterPayload({ subscriptionNumber: '', username: 'farog', password: '1234', lang: 'bn' }).ok, false);
  assert.equal(L.shepherdRegisterPayload({ subscriptionNumber: 101, username: 'farog', password: '123', lang: 'bn' }).ok, false);
  for (const lang of ['bn', 'hi', 'am', 'ur', 'so']) {
    assert.equal(L.shepherdRegisterPayload({ subscriptionNumber: 101, username: 'farog', password: '1234', lang }).body.lang, lang);
  }
});

test('دخول الراعي بعد الاعتماد باسم المستخدم وكلمة المرور فقط بلا رقم اشتراك', () => {
  const r = L.shepherdLoginPayload('farog', '1234');
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(r.body).sort(), ['password', 'username']);
  assert.ok(!('subscription_number' in r.body));
});

test('رسالة انتظار الاعتماد عربي + بلغة الراعي، وخطأ pending/stopped عربي واضح', () => {
  for (const lang of ['bn', 'hi', 'am', 'ur', 'so']) {
    const m = L.shepherdPendingMessage(lang);
    assert.match(m.ar, /انتظر اعتماد المالك أو المشرف/);
    assert.ok(m.local.length > 10 && m.local !== m.ar, lang);
  }
  assert.match(L.authErrorAr(403, { code: 'pending' }, ''), /بانتظار اعتماد المالك أو المشرف/);
  assert.match(L.authErrorAr(401, { status: 'pending' }, ''), /بانتظار اعتماد/);
  assert.match(L.authErrorAr(403, { code: 'stopped' }, ''), /حسابك موقوف/);
  assert.match(L.memberStatusErrorAr({ member: { role: 'shepherd', status: 'pending' } }), /بانتظار اعتماد/);
  assert.match(L.memberStatusErrorAr({ member: { role: 'shepherd', status: 'stopped' } }), /موقوف/);
  assert.equal(L.memberStatusErrorAr({ member: { role: 'shepherd', status: 'active' } }), '');
});

test('طلبات انضمام ورعاة حاليون: تطبيع مرن وحالة إيقاف/تفعيل', () => {
  const reqs = L.normalizeMemberRequests({ member_requests: [
    { id: 7, username: 'farog', lang: 'ur', status: 'pending', created_at: '2026-12-29T01:00:00Z' },
    { id: 8, username: 'old', status: 'rejected' }] });
  assert.equal(reqs.length, 1);
  assert.equal(reqs[0].username, 'farog');
  const members = L.normalizeShepherdMembers({ members: [
    { id: 1, username: 'farog', lang: 'ur', status: 'active', role: 'shepherd' },
    { id: 2, username: '0501234567', is_active: false, role: 'shepherd' },
    { id: 3, username: 'boss', role: 'owner' }] });
  assert.equal(members.length, 2);
  assert.equal(members[0].stopped, false);
  assert.equal(members[1].stopped, true);
});

test('مرآة الراعي: عدد وقائمة مختصرة وآخر تحديث من /animals و/pens', () => {
  const mir = L.mirrorSummary(
    { animals: [
      { id: 1, code: '34', name: '', type: 'sheep', sex: 'female', pen_id: 2, updated_at: '2026-12-28T10:00:00Z' },
      { id: 2, tag_number: '9', type: 'goat', sex: 'male', pen_name: 'حظيرة الماعز', updated_at: '2026-12-29T09:00:00Z' }],
      total: 2 },
    { pens: [{ id: 2, name: 'حظيرة الغنم' }] });
  assert.equal(mir.total, 2);
  assert.equal(mir.pensCount, 1);
  assert.equal(mir.lastUpdated, '2026-12-29T09:00:00Z');
  assert.equal(mir.animals[0].pen, 'حظيرة الغنم');
  assert.equal(mir.animals[1].code, '9');
});

test('نموذج مولود الراعي: أم/جنس/نوع/تاريخ فقط', () => {
  const ok = L.shepherdNewbornFormPayload({ mother: { id: 1, code: '34', type: 'sheep' }, sex: 'female', type: 'sheep', birth: '2026-12-29' });
  assert.equal(ok.ok, true);
  assert.equal(ok.payload.mother_tag, '34');
  assert.equal(ok.payload.birth_date, '2026-12-29');
  assert.equal(L.shepherdNewbornFormPayload({ sex: 'female', type: 'sheep', birth: '2026-12-29' }).ok, false);
  assert.equal(L.shepherdNewbornFormPayload({ motherTag: '34', sex: 'x', type: 'sheep', birth: '2026-12-29' }).ok, false);
});

test('واجهة screenSync: اختيار مالك/راعٍ، لا صندوق دعوة، اعتماد وإيقاف ولوحة راعٍ', () => {
  for (const id of ['acct_mode_owner', 'acct_mode_shepherd', 'live_owner_sub', 'live_sh_username',
    'live_sh_lang', 'live_register_shepherd', 'live_sh_login_username',
    'live_login_shepherd', 'member_admin_refresh', 'sh_mirror_refresh', 'sh_nb_send', 'sh_note_send', 'sh_msg_send']) {
    assert.ok(app.includes('id="' + id + '"'), id);
  }
  for (const id of ['live_sh_password', 'live_sh_login_password']) {
    assert.ok(app.includes("passField('" + id + "'"), id);
  }
  assert.ok(!app.includes('live_invite'), 'no invite box/code in UI');
  assert.ok(!app.includes('/invites'), 'no invite endpoints');
  assert.match(app, /اسم المستخدم أو الجوال/);
  assert.match(app, /placeholder="farog"/);
  assert.match(app, /إرسال طلب راعٍ/);
  assert.match(app, /طلبات انضمام راعٍ/);
  assert.match(app, /data-member-approve/);
  assert.match(app, /data-member-reject/);
  assert.match(app, /data-member-stop/);
  assert.match(app, /data-member-reactivate/);
  for (const path of ['/auth/register-shepherd', '/member-requests', '/members/', '/stop', '/reactivate',
    '/animals', '/pens', '/approvals/newborn', '/notes', '/messages']) {
    assert.ok(app.includes(path), path);
  }
  // إشعار صوتي لطلب انضمام ضمن checkInboxAlerts
  const inboxFn = app.slice(app.indexOf('async function checkInboxAlerts()'), app.indexOf('function startInboxWatch()'));
  assert.match(inboxFn, /member-requests/);
  assert.match(inboxFn, /طلب انضمام راعٍ بانتظار اعتمادك/);
  assert.match(inboxFn, /beepAlert\(\)/);
  // تحديث عند فتح الشاشة
  assert.match(app, /name === 'sync'\) \{ _memberAdminStale = true; _shepherdMirrorStale = true; \}/);
  // الراعي يصل لشاشة لوحته
  assert.equal(L.shepherdRouteAllowed('sync'), true);
  // نصوص لوحة الراعي بكل لغاته
  for (const lang of ['bn', 'hi', 'am', 'ur', 'so']) {
    assert.ok(L.shepherdText(lang, 'newborn').length > 2, lang);
    assert.notEqual(L.shepherdText(lang, 'dashboard'), L.shepherdText('ar', 'dashboard'), lang);
  }
});

test('رسالة رابط التطبيق للراعي بلغته: رابط ثابت واشتراك واسم مستخدم وبلا كلمة مرور', () => {
  assert.equal(L.SHEPHERD_APP_URL,
    'https://github.com/alaoufi/Hlaly/releases/download/apk-latest/hlaly.apk');
  for (const lang of ['bn', 'hi', 'am', 'ur', 'so']) {
    const msg = L.shepherdAppShareMessage({
      lang, username: 'farog', subscriptionNumber: 101, password: '9999', pending: true });
    assert.ok(msg.includes(L.SHEPHERD_APP_URL), lang);
    assert.ok(msg.includes('101'), lang);
    assert.ok(msg.includes('farog'), lang);
    assert.ok(!msg.includes('9999'), lang + ': password must never be shared');
    assert.ok(msg.split('\n').length >= 7, lang);
    assert.match(msg, /☰/);
  }
  const approved = L.shepherdAppShareMessage({ lang: 'bn', username: 'farog', subscriptionNumber: '101' });
  assert.ok(approved.includes('101') && approved.includes('farog'));
  assert.ok(app.includes('data-member-share-request'));
  assert.ok(app.includes('data-member-share='));
  assert.ok(app.includes('إرسال رابط التطبيق للراعي'));
  assert.match(app, /nativeShareText\('حلالي — رابط التطبيق للراعي'/);
  const wf = fs.readFileSync(__dirname + '/../.github/workflows/android-trial.yml', 'utf8');
  assert.ok(wf.includes('cp "hlaly-trial-$APP_VERSION.apk" hlaly-trial.apk'));
  assert.ok(wf.includes('tag_name: apk-trial'));
});

test('جلسة ثابتة بعد أول دخول: حفظ واستعادة وتجديد صامت وبطاقة اتصال واضحة', () => {
  const now = 1800000000000;
  const sess = L.normalizeLiveSession({ token: 'a', refresh_token: 'r', expires_in: 3600,
    member: { client_number: '101', role: 'owner' } }, now);
  assert.equal(sess.access_token, 'a');
  assert.equal(sess.refresh_token, 'r');
  assert.equal(sess.access_expires_at, now + 3600000);
  assert.equal(L.liveSessionNeedsRefresh(sess, now), false);
  assert.equal(L.liveSessionNeedsRefresh(sess, now + 3600000), true);
  assert.equal(L.liveSessionNeedsRefresh({ refresh_token: 'r' }, now), true);
  assert.equal(L.normalizeLiveSession('{}'), null);
  assert.equal(L.connectionState({ hasSession: true, enabled: true, online: true, accessValid: true }), 'connected');
  assert.equal(L.connectionState({ hasSession: true, enabled: true, online: false, accessValid: true }), 'offline-session-kept');
  assert.equal(L.connectionState({ hasSession: false, enabled: true, online: true }), 'no-session');
  for (const needle of ['mrahi_live_session', 'restoreLiveSession()', 'refreshLiveSession',
    '/auth/refresh', '/auth/logout', 'ensureLiveSession()', 'أنت الآن متصل بالإنترنت',
    'غير متصل الآن — جلستك محفوظة', "addEventListener('online'", "addEventListener('offline'"]) {
    assert.ok(app.includes(needle), needle);
  }
  // الجلسة لا تدخل النسخ: لا ذكر لها في بناء حمولة النسخة
  assert.ok(!/backup[^]{0,400}mrahi_live_session/.test(app));
});
