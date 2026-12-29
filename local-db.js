/* حلالي — قاعدة بيانات محلية (IndexedDB) بواجهة موحّدة (from/rpc) يستخدمها app.js
   الهدف: تشغيل التطبيق بالكامل دون إنترنت ولا خادم، مع تخزين دائم على الجهاز.
   التطبيق محلي بالكامل: init() يستخدم هذا العميل دائماً (window.MRAH_LOCAL = true). */
(function () {
  'use strict';
  // يتيح هذا الملف عميلاً محلياً عبر createMrahLocalClient يستدعيه app.js عند الإقلاع.

  const DB_NAME = 'mrahi_local';
  const DB_VERSION = 6;   // 2: mrahi_expenses. 3: إصلاح ذاتي للمتاجر الناقصة. 4: متجر mrahi_med_stock (مخزون الأدوية). 5: متجر mrahi_media (صور/فيديو/صوت البهيمة). 6: متجر mrahi_edit_log (سجل تعديلات الحقول)

  // الجداول المخزّنة محلياً. الإعدادات والعدّادات مفتاحها نصّي 'key'، والبقية رقم تلقائي 'id'.
  const KEY_STORES = { mrahi_settings: 'key', mrahi_counters: 'key' };
  const ID_STORES = [
    'mrahi_animals', 'mrahi_matings', 'mrahi_pregnancies', 'mrahi_births',
    'mrahi_vaccine_types', 'mrahi_vaccinations', 'mrahi_treatments', 'mrahi_treatment_types',
    'mrahi_members', 'mrahi_backups', 'mrahi_trash', 'mrahi_tips', 'mrahi_types', 'mrahi_expenses', 'mrahi_med_stock',
    'mrahi_media', 'mrahi_edit_log', 'mrahi_notes',
    // جداول سحابية تبقى فارغة في الوضع المحلي (حتى لا تنكسر استعلامات loadAll)
    'mrahi_herd_shares', 'mrahi_forum_categories', 'mrahi_forum_moderators',
    'mrahi_forum_bans', 'mrahi_forum_topics', 'mrahi_forum_posts', 'mrahi_forum_likes',
  ];

  // كل المتاجر المطلوبة (للتحقّق من اكتمالها وإصلاح أي نقص ذاتياً)
  function neededStores() { return ID_STORES.concat(Object.keys(KEY_STORES)); }
  function missingStores(db) { return neededStores().filter(n => !db.objectStoreNames.contains(n)); }

  // فتح قاعدة البيانات بنسخة محدّدة مع إنشاء أي متجر ناقص أثناء الترقية
  function openAt(version) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = (e) => { if (!settled) { settled = true; reject(e); } };
      const timer = setTimeout(() => fail(new Error('blocked: فتح قاعدة البيانات المحلية تأخر أكثر من 8 ثوانٍ')), 8000);
      const req = version ? indexedDB.open(DB_NAME, version) : indexedDB.open(DB_NAME);
      req.onupgradeneeded = () => {
        const db = req.result;
        ID_STORES.forEach(name => {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id', autoIncrement: true });
        });
        Object.keys(KEY_STORES).forEach(name => {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: KEY_STORES[name] });
        });
      };
      req.onsuccess = () => { if (!settled) { settled = true; clearTimeout(timer);
        req.result.onversionchange = () => { try { req.result.close(); } catch (e) {} };
        resolve(req.result); } };
      req.onerror = () => { clearTimeout(timer); fail(req.error || new Error('تعذّر فتح قاعدة البيانات المحلية')); };
      req.onblocked = () => { clearTimeout(timer); fail(new Error('blocked: نسخة أخرى من التطبيق تحجب قاعدة البيانات')); };
    });
  }

  let _dbPromise = null;
  function openDB() {
    if (_dbPromise) return _dbPromise;
    // إصلاح ذاتي: إن نقص أي متجر (مثلاً mrahi_expenses في قاعدة قديمة)، أعِد الفتح برقم نسخة أعلى لإنشائه.
    // افتح بلا رقم أولاً: قاعدة أُصلحت سابقاً برقم أعلى (7) لا تُفتح برقم أقل
    _dbPromise = openAt(null).then(db => {
      if (db.version >= DB_VERSION && missingStores(db).length === 0) return db;
      const next = Math.max(DB_VERSION, db.version + 1);
      db.close();
      return openAt(next);
    }).catch(e => { _dbPromise = null; throw e; }); // لا وعد فاشل محفوظ للأبد — إعادة المحاولة ممكنة
    return _dbPromise;
  }

  const promisify = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });

  async function getAll(store) {
    const db = await openDB();
    if (!db.objectStoreNames.contains(store)) return [];
    const tx = db.transaction(store, 'readonly');
    return promisify(tx.objectStore(store).getAll());
  }
  async function writeTx(store, fn) {
    const db = await openDB();
    if (!db.objectStoreNames.contains(store)) throw new Error('جدول قاعدة البيانات المحلية غير موجود: ' + store);
    const tx = db.transaction(store, 'readwrite');
    const os = tx.objectStore(store);
    const done = new Promise((resolve, reject) => {
      const timer = setTimeout(() => { try { tx.abort(); } catch (e) {}
        reject(new Error('حفظ قاعدة البيانات المحلية تأخر أكثر من 10 ثوانٍ')); }, 10000);
      tx.oncomplete = () => { clearTimeout(timer); resolve(); };
      tx.onerror = () => { clearTimeout(timer); reject(tx.error || new Error('فشل حفظ قاعدة البيانات')); };
      tx.onabort = () => { clearTimeout(timer); reject(tx.error || new Error('أُلغي حفظ قاعدة البيانات')); };
    });
    let out;
    try { out = await fn(os); } catch (e) { try { tx.abort(); } catch (x) {} await done.catch(() => {}); throw e; }
    await done;
    return out;
  }

  const matchRow = (row, filters) => filters.every(([col, op, v]) => {
    const cell = row[col];
    if (op === 'eq') return cell === v || (cell != null && v != null && String(cell) === String(v) && !isNaN(Number(cell)) && !isNaN(Number(v)));
    if (op === 'neq') return cell !== v;
    if (op === 'in') return Array.isArray(v) && v.includes(cell);
    return true;
  });

  // باني استعلام قابل للسَّلسلة و«قابل للانتظار» (thenable) عبر then().
  class Query {
    constructor(store) { this.store = store; this.filters = []; this._op = 'select'; this._payload = null; this._order = null; this._limit = null; this._single = null; this._onConflict = null; }
    select() { return this; }
    insert(payload) { this._op = 'insert'; this._payload = payload; return this; }
    update(payload) { this._op = 'update'; this._payload = payload; return this; }
    upsert(payload, opts) { this._op = 'upsert'; this._payload = payload; this._onConflict = (opts && opts.onConflict) || (KEY_STORES[this.store] || 'id'); return this; }
    delete() { this._op = 'delete'; return this; }
    eq(c, v) { this.filters.push([c, 'eq', v]); return this; }
    neq(c, v) { this.filters.push([c, 'neq', v]); return this; }
    in(c, v) { this.filters.push([c, 'in', v]); return this; }
    order(c, opts) { this._order = { col: c, asc: !opts || opts.ascending !== false }; return this; }
    limit(n) { this._limit = n; return this; }
    single() { this._single = 'one'; return this; }
    maybeSingle() { this._single = 'maybe'; return this; }
    then(resolve, reject) { return this._run().then(resolve, reject); }
    catch(reject) { return this._run().catch(reject); }

    async _run() {
      try { return await this._exec(); }
      catch (e) { return { data: null, error: { message: (e && e.message) || String(e) } }; }
    }
    _shape(arr) {
      let rows = arr;
      if (this._order) { const { col, asc } = this._order; rows = rows.slice().sort((a, b) => { const x = a[col], y = b[col]; if (x === y) return 0; return (x > y ? 1 : -1) * (asc ? 1 : -1); }); }
      if (this._limit != null) rows = rows.slice(0, this._limit);
      if (this._single) return { data: rows.length ? rows[0] : null, error: null };
      return { data: rows, error: null };
    }
    async _exec() {
      const store = this.store;
      if (this._op === 'select') {
        const all = await getAll(store);
        return this._shape(all.filter(r => matchRow(r, this.filters)));
      }
      if (this._op === 'insert') {
        const items = Array.isArray(this._payload) ? this._payload : [this._payload];
        const inserted = new Array(items.length);
        // قراءة رموز عدم التكرار في معاملة قراءة منفصلة قبل معاملة الكتابة:
        // الانتظار (await) داخل معاملة الكتابة قد يجعلها غير نشطة في بعض WebView
        // فيفشل الإدخال بعد «انتظر لحظات» ويعود النموذج بلا حفظ ظاهر السبب.
        let byToken = null;
        if (items.some(it => it && it.client_token)) {
          byToken = {};
          (await getAll(store)).forEach(r => { if (r && r.client_token) byToken[r.client_token] = r; });
        }
        await writeTx(store, (os) => {
          // إصدار كل الطلبات متزامناً داخل المعاملة دون أي await بينها
          items.forEach((it, idx) => {
            if (it && it.client_token && byToken[it.client_token]) {
              // إعادة محاولة بعد تصحيح: حدّث السجل نفسه بالحمولة الجديدة لا ابتلعها
              const merged = Object.assign({}, byToken[it.client_token], it, { id: byToken[it.client_token].id });
              os.put(merged); inserted[idx] = merged; byToken[it.client_token] = merged; return;
            }
            const rec = Object.assign({}, it);
            if (rec.created_at == null && !KEY_STORES[store]) rec.created_at = new Date().toISOString();
            if (rec.updated_at == null && !KEY_STORES[store]) rec.updated_at = rec.created_at;
            const req = os.add(rec);
            req.onsuccess = () => { if (rec.id == null) rec.id = req.result; inserted[idx] = rec; };
            if (rec.client_token && byToken) byToken[rec.client_token] = rec;
          });
        });
        if (this._single) return { data: inserted[0] || null, error: null };
        return { data: inserted, error: null };
      }
      if (this._op === 'update') {
        const all = await getAll(store);
        const targets = all.filter(r => matchRow(r, this.filters));
        const payload = Object.assign({}, this._payload);
        if (payload.updated_at == null && !KEY_STORES[store]) payload.updated_at = new Date().toISOString();
        if (!targets.length) return { data: null, error: { message: 'السجل غير موجود — لم يُحفظ شيء' } };
        await writeTx(store, (os) => { for (const r of targets) os.put(Object.assign({}, r, payload)); });
        return { data: targets, error: null };
      }
      if (this._op === 'upsert') {
        const conflict = this._onConflict;
        const items = Array.isArray(this._payload) ? this._payload : [this._payload];
        await writeTx(store, (os) => {
          for (const it of items) {
            const rec = Object.assign({}, it);
            if (rec.created_at == null && !KEY_STORES[store]) rec.created_at = new Date().toISOString();
            if (rec.updated_at == null && !KEY_STORES[store]) rec.updated_at = rec.created_at;
            os.put(rec); // keyPath = conflict (key) ⇒ put يستبدل أو يضيف
          }
        });
        return { data: null, error: null };
      }
      if (this._op === 'delete') {
        const all = await getAll(store);
        const targets = all.filter(r => matchRow(r, this.filters));
        const kp = KEY_STORES[store] || 'id';
        // الحذف عملية idempotent: جدول فارغ أو سجل غائب عند مسح ما قبل الاستعادة
        // نجاح آمن (المطلوب أصلاً ألا يبقى)، ولا يخفي فشلاً حقيقياً في معاملة الكتابة.
        if (!targets.length) return { data: [], error: null };
        await writeTx(store, (os) => { for (const r of targets) os.delete(r[kp]); });
        return { data: targets, error: null };
      }
      return { data: null, error: null };
    }
  }

  // دوال الخادم (RPC) — في الوضع المحلي ننفّذ ما له معنى محلياً ونُحيّد الباقي.
  async function rpc(name) {
    try {
      if (name === 'mrahi_purge_trash') {
        const cutoff = Date.now() - 30 * 86400000;
        const all = await getAll('mrahi_trash');
        const old = all.filter(r => r.created_at && new Date(r.created_at).getTime() < cutoff);
        await writeTx('mrahi_trash', (os) => { for (const r of old) os.delete(r.id); });
        return { data: null, error: null };
      }
      // mrahi_resolve_login / mrahi_site_visit / mrahi_invite_to_herd / mrahi_forum_* : لا أثر محلي
      return { data: null, error: null };
    } catch (e) { return { data: null, error: { message: String(e) } }; }
  }

  function createLocalClient() {
    return {
      from(table) { return new Query(table); },
      rpc(name, params) { return rpc(name, params); },
      channel() { const ch = { on() { return ch; }, subscribe() { return ch; } }; return ch; },
      removeChannel() { },
      auth: {
        async getSession() { return { data: { session: null } }; },
        onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; },
        async signInWithPassword() { return { data: {}, error: null }; },
        async signUp() { return { data: {}, error: null }; },
        async signOut() { return { error: null }; },
      },
    };
  }

  window.createMrahLocalClient = createLocalClient;
})();
