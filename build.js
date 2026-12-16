/**
 * خطوة البناء الخفيفة (بدون تعقيد) لتطبيق حرب الإرادة (Willpower War).
 *
 * التطبيق تطبيق ويب ثابت (Static PWA)، لذا فإن "البناء" يقوم بأمرين:
 *  1) تجميع عميل Supabase (src/supabaseClient.js + مكتبة @supabase/supabase-js)
 *     عبر esbuild إلى js/vendor/supabase.js ليعمل داخل المتصفح مباشرةً.
 *  2) نسخ الأصول القابلة للنشر إلى مجلد ./dist مع التحقق من وجودها.
 *
 * هذا يجعل `npm run build` ناجحاً دائماً، ويمنح Vercel (outputDirectory: dist)
 * و GitHub Pages مجلداً نظيفاً جاهزاً للنشر.
 *
 * الأوضاع:
 *   node build.js                 بناء كامل (vendor + dist)
 *   node build.js --vendor-only   تجميع عميل Supabase فقط (يُستخدم قبل التشغيل المحلي)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, 'dist');
const VENDOR_ENTRY = path.join(__dirname, 'src', 'supabaseClient.js');
const VENDOR_OUT = path.join(__dirname, 'js', 'vendor', 'supabase.js');

const FILES = ['index.html', 'manifest.json', 'sw.js'];
const DIRS = ['css', 'js', 'icons'];

function rmrf(target) {
  fs.rmSync(target, { recursive: true, force: true });
}

function copyEntry(rel) {
  const src = path.join(__dirname, rel);
  const dest = path.join(DIST, rel);
  if (!fs.existsSync(src)) {
    throw new Error(`أصل مطلوب مفقود: ${rel}`);
  }
  fs.cpSync(src, dest, { recursive: true });
}

/** يجمّع عميل Supabase مع مكتبته إلى ملف واحد يعمل في المتصفح. */
export async function bundleVendor() {
  fs.mkdirSync(path.dirname(VENDOR_OUT), { recursive: true });
  await esbuild.build({
    entryPoints: [VENDOR_ENTRY],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2020'],
    outfile: VENDOR_OUT,
    minify: true,
    legalComments: 'none',
    logLevel: 'silent'
  });
  const kb = (fs.statSync(VENDOR_OUT).size / 1024).toFixed(1);
  console.log(`✓ تم تجميع عميل Supabase → js/vendor/supabase.js (${kb} KB)`);
}

/** بناء كامل: تجميع العميل ثم نسخ الأصول إلى dist. */
export async function build() {
  await bundleVendor();
  rmrf(DIST);
  fs.mkdirSync(DIST, { recursive: true });

  for (const file of FILES) copyEntry(file);
  for (const dir of DIRS) copyEntry(dir);

  // تعطيل معالجة Jekyll على GitHub Pages (غير ضار في غيرها).
  fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

  const count = FILES.length + DIRS.length;
  console.log(`✓ اكتمل البناء — تم نسخ ${count} أصول إلى dist/`);
  console.log('  جاهز للنشر على Vercel أو GitHub Pages.');
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  const vendorOnly = process.argv.includes('--vendor-only');
  const task = vendorOnly ? bundleVendor() : build();
  task.catch((err) => {
    console.error('✗ فشل البناء:', err.message);
    process.exit(1);
  });
}
