/**
 * طبقة المزامنة السحابية لتطبيق "حرب الإرادة".
 *
 * مسؤوليات هذا الملف:
 *  - تسجيل الدخول/الخروج عبر Supabase Auth (بريد إلكتروني + كلمة مرور).
 *  - قراءة/كتابة جدولي daily_logs و user_stats في Supabase بشرط user_id.
 *  - تحويل حالة التطبيق المحلية إلى صفوف قاعدة البيانات والعكس.
 *  - إدارة علم "حفظ معلّق" (pending) عند انقطاع الاتصال.
 *
 * يعتمد على المعرّف المولّد في js/vendor/supabase.js (حزمة @supabase/supabase-js المجمّعة).
 */
import { getSupabase, isSupabaseConfigured, TABLES } from './vendor/supabase.js';
import { calculateDailyScore, calculateTugOfWar, formatShortArabicDate } from './state.js';

const PENDING_KEY = 'willpower_war_pending_sync_v1';

/** التحقق من تهيئة الاتصال بالسحابة. */
export function cloudAvailable() {
  return isSupabaseConfigured();
}

/* ==================== المصادقة (Supabase Auth) ==================== */

/** يعيد المستخدم النشط حالياً (أو null إن لم توجد جلسة). */
export async function getCurrentUser() {
  if (!cloudAvailable()) return null;
  try {
    const sb = getSupabase();
    const { data, error } = await sb.auth.getSession();
    if (error) return null;
    return data?.session?.user || null;
  } catch {
    return null;
  }
}

/** تسجيل الدخول بالبريد الإلكتروني وكلمة المرور. */
export async function signInWithEmail(email, password) {
  if (!cloudAvailable()) return { ok: false, error: 'not-configured' };
  const sb = getSupabase();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, error };
  return { ok: true, user: data?.user || null, session: data?.session || null };
}

/**
 * إنشاء حساب جديد بالبريد الإلكتروني وكلمة المرور.
 * إن كان تأكيد البريد مُفعّلاً في المشروع فلن تُنشأ جلسة فوراً ويجب تأكيد البريد.
 */
export async function signUpWithEmail(email, password) {
  if (!cloudAvailable()) return { ok: false, error: 'not-configured' };
  const sb = getSupabase();
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) return { ok: false, error };
  return { ok: true, user: data?.user || null, session: data?.session || null };
}

/** تسجيل الخروج وإنهاء الجلسة الحالية. */
export async function signOutUser() {
  if (!cloudAvailable()) return { ok: false, error: 'not-configured' };
  const sb = getSupabase();
  const { error } = await sb.auth.signOut();
  return error ? { ok: false, error } : { ok: true };
}

/**
 * يراقب تغيّرات حالة الجلسة (تسجيل دخول/خروج/تجديد التوكن).
 * @param {(event:string, session:object|null)=>void} callback
 */
export function onAuthChange(callback) {
  if (!cloudAvailable()) return () => {};
  const sb = getSupabase();
  const { data } = sb.auth.onAuthStateChange((event, session) => {
    callback(event, session);
  });
  return () => data?.subscription?.unsubscribe?.();
}

/* ==================== علم الحفظ المعلّق (Offline Queue) ==================== */

/** هل هناك تعديلات محلية لم تُحفظ في السحابة بعد؟ */
export function hasPendingSync() {
  try {
    return localStorage.getItem(PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

function markPending() {
  try {
    localStorage.setItem(PENDING_KEY, '1');
  } catch {
    /* تجاهل */
  }
}

function clearPending() {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    /* تجاهل */
  }
}

/** يمسح علم الحفظ المعلّق (يُستخدم عند تسجيل الخروج). */
export function clearPendingSync() {
  clearPending();
}

/* ==================== أدوات التحويل (Mapping) ==================== */

/** يستخرج كائن اليوم من عمود data بصيغة JSONB (يتحمّل الصيغة القديمة المباشرة). */
export function extractDay(data) {
  if (!data || typeof data !== 'object') return null;
  if (data.day && typeof data.day === 'object') return data.day;
  if (data.prayers && typeof data.prayers === 'object') return data;
  return null;
}

/** يبني صف daily_logs من كائن اليوم (نشط أو مؤرشَف). */
export function buildDayRow(day, { status = 'active', summary = null } = {}) {
  const scoreInfo = calculateDailyScore(day);
  const data = summary ? { kind: 'day', day, summary } : { kind: 'active', day };
  return {
    date_key: day.dateIso,
    data,
    score: summary && Number.isFinite(summary.score) ? summary.score : scoreInfo.score,
    status: summary ? summary.result : status
  };
}

function parseIsoDate(iso) {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

/** يحوّل صف daily_logs إلى عنصر سجل (history item) لعرضه في الواجهة. */
export function rowToHistoryItem(row) {
  if (!row || typeof row !== 'object' || typeof row.date_key !== 'string') return null;
  const day = extractDay(row.data);
  const summary = row.data && typeof row.data === 'object' && row.data.summary ? row.data.summary : null;
  const rowScore = Number.isFinite(row.score) ? row.score : 0;

  if (summary) {
    return {
      id: `cloud-${row.date_key}`,
      isoDate: row.date_key,
      dateLabel: summary.dateLabel || formatShortArabicDate(parseIsoDate(row.date_key)),
      score: Number.isFinite(summary.score) ? summary.score : rowScore,
      baseScore: Number.isFinite(summary.baseScore) ? summary.baseScore : rowScore,
      penaltyTotal: Number.isFinite(summary.penaltyTotal) ? summary.penaltyTotal : 0,
      willpowerPercent: Number.isFinite(summary.willpowerPercent)
        ? summary.willpowerPercent
        : calculateTugOfWar(rowScore).willpowerPercent,
      result: summary.result || row.status || 'steadfast',
      autoEnded: Boolean(summary.autoEnded),
      prayersInMosque: Number.isFinite(summary.prayersInMosque) ? summary.prayersInMosque : 0,
      bossesDefeated: Number.isFinite(summary.bossesDefeated) ? summary.bossesDefeated : 0,
      note: summary.note || (day ? day.dailyNote : '') || ''
    };
  }

  const scoreInfo = day ? calculateDailyScore(day) : null;
  return {
    id: `cloud-${row.date_key}`,
    isoDate: row.date_key,
    dateLabel: formatShortArabicDate(parseIsoDate(row.date_key)),
    score: rowScore,
    baseScore: scoreInfo ? scoreInfo.score : rowScore,
    penaltyTotal: 0,
    willpowerPercent: calculateTugOfWar(rowScore).willpowerPercent,
    result: row.status || 'steadfast',
    autoEnded: false,
    prayersInMosque: scoreInfo ? scoreInfo.prayersInMosque : 0,
    bossesDefeated: scoreInfo ? scoreInfo.bossesDefeated : 0,
    note: day ? day.dailyNote : ''
  };
}

/* ==================== القراءة (Fetch) ==================== */

/**
 * يجلب إحصائيات المستخدم، وينشئ صفاً مبدئياً إن لم يكن موجوداً.
 * @returns {Promise<{streak:number, total_xp:number}>}
 */
async function fetchStats(userId) {
  const sb = getSupabase();
  const { data, error } = await sb
    .from(TABLES.USER_STATS)
    .select('streak,total_xp')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;

  if (!data) {
    // لا يوجد سجل إحصائيات لهذا المستخدم بعد — أنشئ صفاً مبدئياً.
    const initial = { user_id: userId, streak: 0, total_xp: 0 };
    const { error: insertError } = await sb
      .from(TABLES.USER_STATS)
      .upsert(initial, { onConflict: 'user_id' });
    if (insertError) throw insertError;
    return { streak: 0, total_xp: 0 };
  }
  return data;
}

async function fetchRecentLogs(userId, limit) {
  const sb = getSupabase();
  const { data, error } = await sb
    .from(TABLES.DAILY_LOGS)
    .select('date_key,data,score,status')
    .eq('user_id', userId)
    .order('date_key', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

/**
 * يجلب حالة السحابة الكاملة لمستخدم معيّن: الإحصائيات + صف اليوم + سجل آخر أيام.
 * @param {string} userId معرّف المستخدم (user.id) من Supabase Auth.
 * @returns {Promise<{ok:boolean, reason?:string, stats?:object|null, todayRow?:object|null, historyRows?:Array}>}
 */
export async function fetchCloudState(userId, todayIso, limit = 7) {
  if (!cloudAvailable() || !userId) return { ok: false, reason: 'not-configured' };
  try {
    const [stats, logs] = await Promise.all([fetchStats(userId), fetchRecentLogs(userId, limit)]);
    const todayRow = logs.find((row) => row.date_key === todayIso) || null;
    const historyRows = logs.filter((row) => row.date_key !== todayIso);
    return { ok: true, stats, todayRow, historyRows };
  } catch (error) {
    return { ok: false, reason: 'network', error };
  }
}

/* ==================== الكتابة (Upsert) ==================== */

async function upsertDayRow(userId, day, options = {}) {
  const sb = getSupabase();
  const row = { user_id: userId, ...buildDayRow(day, options) };
  const { error } = await sb
    .from(TABLES.DAILY_LOGS)
    .upsert(row, { onConflict: 'user_id,date_key' });
  if (error) throw error;
}

async function upsertStats(userId, streak, totalXp) {
  const sb = getSupabase();
  const { error } = await sb
    .from(TABLES.USER_STATS)
    .upsert({ user_id: userId, streak, total_xp: totalXp }, { onConflict: 'user_id' });
  if (error) throw error;
}

/**
 * حفظ اليوم الحالي (النشط) + الإحصائيات دفعة واحدة.
 * @param {string} userId معرّف المستخدم (user.id).
 * @returns {Promise<{ok:boolean, reason?:string}>}
 */
export async function saveActiveState(userId, state) {
  if (!cloudAvailable() || !userId) return { ok: false, reason: 'not-configured' };
  try {
    await Promise.all([
      upsertDayRow(userId, state.today, { status: 'active' }),
      upsertStats(userId, state.streak, state.careerBaseXp)
    ]);
    clearPending();
    return { ok: true };
  } catch (error) {
    markPending();
    return { ok: false, reason: 'network', error };
  }
}

/**
 * حفظ يوم منتهٍ في السجل (daily_logs) ثم حفظ الحالة الجديدة.
 * @param {string} userId معرّف المستخدم (user.id).
 * @returns {Promise<{ok:boolean, reason?:string}>}
 */
export async function saveArchivedDay(userId, state, completedDay, summary) {
  if (!cloudAvailable() || !userId) return { ok: false, reason: 'not-configured' };
  try {
    await upsertDayRow(userId, completedDay, { status: summary.result, summary });
    await Promise.all([
      upsertDayRow(userId, state.today, { status: 'active' }),
      upsertStats(userId, state.streak, state.careerBaseXp)
    ]);
    clearPending();
    return { ok: true };
  } catch (error) {
    markPending();
    return { ok: false, reason: 'network', error };
  }
}
