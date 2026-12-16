/**
 * إعداد عميل Supabase لتطبيق "حرب الإرادة".
 *
 * هذا الملف هو الوحيد الذي يعتمد على مكتبة @supabase/supabase-js (تبعية npm)،
 * ويُجمَّع عبر esbuild إلى js/vendor/supabase.js ليعمل داخل المتصفح بدون bundler،
 * مما يحافظ على عمل التطبيق كتطبيق ثابت (Static PWA) ودعم العمل دون اتصال.
 */
import { createClient } from '@supabase/supabase-js';

/** العنوان الأساسي لمشروع Supabase (بدون لاحقة /rest/v1). */
export const SUPABASE_URL = 'https://ckedwcapkriwcykxxqtw.supabase.co';

/** المفتاح العام (publishable) — آمن للاستخدام في المتصفح. */
export const SUPABASE_ANON_KEY = 'sb_publishable_iru9SDrFfpeUo-_d_3kJNQ_RJ73KPjv';

/** أسماء الجداول في قاعدة البيانات. */
export const TABLES = Object.freeze({
  DAILY_LOGS: 'daily_logs',
  USER_STATS: 'user_stats'
});

let client = null;

/** يتحقق من وجود إعدادات صالحة للاتصال بالسحابة. */
export function isSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

/** يعيد عميل Supabase (يُنشأ مرة واحدة فقط). */
export function getSupabase() {
  if (!isSupabaseConfigured()) return null;
  if (client) return client;

  const baseUrl = SUPABASE_URL.replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
  client = createClient(baseUrl, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'willpower_war_auth_v1'
    },
    global: { headers: { 'x-application-name': 'willpower-war' } }
  });
  return client;
}
