// يجمّع ملفات الويب الثابتة في مجلد www/ ليغلّفها Capacitor داخل تطبيق أندرويد.
// النسخة المحلية تستخدم index.local.html (بلا Supabase) وقاعدة بيانات IndexedDB.
import { mkdirSync, rmSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';

const WWW = 'www';
const VERSION = process.env.APP_VERSION || 'dev';
const TRIAL = process.env.APP_TRIAL === '1';
// خدمة نسخة الإنترنت المنشورة على Neon: مضمّنة في الأساسية والتجريبية،
// لكنها مخفية وملغاة التنشيط افتراضياً ولا تظهر إلا بفتح مالك النظام.
const API_BASE = process.env.APP_API_BASE || 'https://br-twilight-wave-bs5u2z3d-hlalyapi.compute.c-7.ap-southeast-1.aws.neon.tech';
const AUTH_BASE = process.env.APP_AUTH_BASE || 'https://ep-little-feather-bszg1gcm.neonauth.c-7.ap-southeast-1.aws.neon.tech/neondb/auth';
rmSync(WWW, { recursive: true, force: true });
mkdirSync(WWW, { recursive: true });

// نسخ ملف الـHTML مع كسر التخزين المؤقّت: استبدال __BUILDV__ برقم النسخة في روابط الأصول
// (يمنع WebView من تشغيل app.js/app.css قديمة بعد تحديث التطبيق).
const html = readFileSync('index.local.html', 'utf8').replace(/__BUILDV__/g, encodeURIComponent(VERSION));
writeFileSync(`${WWW}/index.html`, html);
for (const f of ['logic.js', 'texts.js', 'app.js', 'app.css', 'guide.js', 'local-db.js', 'updater.js', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-180.png']) {
  copyFileSync(f, `${WWW}/${f}`);
}
// رقم النسخة (يُحقَن في البناء) — يظهر في التطبيق ويُستخدم للتحديث التلقائي
writeFileSync(`${WWW}/version.js`, `window.MRAH_VERSION = ${JSON.stringify(VERSION)};\nwindow.MRAH_TRIAL = ${TRIAL ? 'true' : 'false'};\nwindow.MRAH_API_BASE = ${JSON.stringify(API_BASE)};\nwindow.MRAH_AUTH_BASE = ${JSON.stringify(AUTH_BASE)};\n`);
console.log(`✓ www/ جاهز للتغليف بـ Capacitor (النسخة ${VERSION}${TRIAL ? ' — تجريبية بجانب الحالية' : ''})`);
