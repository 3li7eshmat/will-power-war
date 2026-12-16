import {
  STORAGE_KEY,
  VISIBLE_HISTORY_DAYS,
  PRAYER_LIST,
  ATHKAR_LIST,
  DEFAULT_FOCUS_MINUTES,
  FOCUS_PRESETS,
  FIRST_STEP_MINUTES,
  createDefaultState,
  normalizeState,
  getBossPoints,
  getLocalDateIso,
  calculateDailyScore,
  calculateTugOfWar,
  getRankInfo,
  formatArabicDate,
  formatTime12hArabic,
  formatLiveClockArabic,
  getNextPrayerInfo,
  parseAlAdhanTimings,
  updatePrayerTimes,
  previewEndDayOutcome,
  processMidnightRollover,
  endDayAndStartNew,
  setPrayerStatus,
  toggleAthkar,
  setQuranPages,
  toggleQuranRead,
  updateQuranMemoFields,
  adjustQuranRepetition,
  toggleQuranMemo,
  updateBossTitle,
  updateBossFirstStep,
  toggleBossComplete,
  startFocusSession,
  restartFocusSession,
  cancelFocusSession,
  completeFocusSession,
  getFocusRemainingMs,
  clampFocusMinutes,
  addSideQuest,
  toggleSideQuest,
  removeSideQuest,
  toggleResilienceShield,
  setDailyNote,
  hasTodayActivity
} from './state.js';
import {
  cloudAvailable,
  hasPendingSync,
  fetchCloudState,
  saveActiveState,
  saveArchivedDay,
  rowToHistoryItem,
  extractDay,
  getCurrentUser,
  signInWithEmail,
  signUpWithEmail,
  signOutUser,
  onAuthChange,
  clearPendingSync
} from './cloud.js';

let appState = loadState();
let deferredInstallPrompt = null;
let lastRenderedNextPrayerId = null;
let isEndDayPreviewActive = false;

// Auth (Supabase) runtime state
let currentUserId = null;
let authMode = 'login';

// Cloud sync (Supabase) runtime flags
let initialCloudSyncDone = false;
let cloudPushTimer = null;
let cloudPushInFlight = false;
let cloudPushQueued = false;

// Cached DOM references
const dom = {
  bootScreen: document.getElementById('boot-screen'),
  appShell: document.getElementById('app-shell'),
  authScreen: document.getElementById('auth-screen'),
  authForm: document.getElementById('auth-form'),
  authTabs: document.querySelectorAll('[data-auth-tab]'),
  authEmail: document.getElementById('auth-email'),
  authPassword: document.getElementById('auth-password'),
  authError: document.getElementById('auth-error'),
  authSuccess: document.getElementById('auth-success'),
  authSubmitBtn: document.getElementById('auth-submit-btn'),
  authHint: document.getElementById('auth-hint'),
  userEmailLabel: document.getElementById('user-email-label'),
  logoutBtn: document.getElementById('logout-btn'),

  currentDateLabel: document.getElementById('current-date-label'),
  liveClockLabel: document.getElementById('live-clock-label'),
  installPwaBtn: document.getElementById('install-pwa-btn'),
  endDayBtn: document.getElementById('end-day-btn'),

  syncStatus: document.getElementById('sync-status'),
  syncStatusText: document.getElementById('sync-status-text'),

  nextPrayerIcon: document.getElementById('next-prayer-icon'),
  nextPrayerName: document.getElementById('next-prayer-name'),
  nextPrayerTime: document.getElementById('next-prayer-time'),
  nextPrayerTomorrow: document.getElementById('next-prayer-tomorrow'),
  prayerSourceLabel: document.getElementById('prayer-source-label'),
  nextPrayerCountdown: document.getElementById('next-prayer-countdown'),
  nextPrayerHuman: document.getElementById('next-prayer-human'),
  jumpPrayerSettingsBtn: document.getElementById('jump-prayer-settings-btn'),

  tugBarWrapper: document.getElementById('tug-bar-wrapper'),
  tugProgressbar: document.getElementById('tug-progressbar'),
  tugFillPlayer: document.getElementById('tug-fill-player'),
  tugFillEnemy: document.getElementById('tug-fill-enemy'),
  tugClashMarker: document.getElementById('tug-clash-marker'),
  willpowerPercentLabel: document.getElementById('willpower-percent-label'),
  enemyPercentLabel: document.getElementById('enemy-percent-label'),
  battleStatusPill: document.getElementById('battle-status-pill'),

  dailyScoreValue: document.getElementById('daily-score-value'),
  dailyScoreHint: document.getElementById('daily-score-hint'),
  totalXpBadge: document.getElementById('total-xp-badge'),
  rankTitleValue: document.getElementById('rank-title-value'),
  rankProgressFill: document.getElementById('rank-progress-fill'),
  rankNextHint: document.getElementById('rank-next-hint'),
  streakValue: document.getElementById('streak-value'),
  frontlineSummaryValue: document.getElementById('frontline-summary-value'),
  bossSummaryHint: document.getElementById('boss-summary-hint'),

  prayersSection: document.getElementById('prayers-section'),
  togglePrayerSettingsBtn: document.getElementById('toggle-prayer-settings-btn'),
  prayerSettingsPanel: document.getElementById('prayer-settings-panel'),
  prayerApiStatus: document.getElementById('prayer-api-status'),
  fetchGeoPrayersBtn: document.getElementById('fetch-geo-prayers-btn'),
  cityFetchForm: document.getElementById('city-fetch-form'),
  prayerCityInput: document.getElementById('prayer-city-input'),
  prayerCountryInput: document.getElementById('prayer-country-input'),
  manualTimesForm: document.getElementById('manual-times-form'),
  manualTimeInputs: {
    fajr: document.getElementById('manual-time-fajr'),
    dhuhr: document.getElementById('manual-time-dhuhr'),
    asr: document.getElementById('manual-time-asr'),
    maghrib: document.getElementById('manual-time-maghrib'),
    isha: document.getElementById('manual-time-isha')
  },
  prayersList: document.getElementById('prayers-list'),
  prayersSectionPoints: document.getElementById('prayers-section-points'),
  athkarGrid: document.getElementById('athkar-grid'),

  quranSectionPoints: document.getElementById('quran-section-points'),
  quranReadCard: document.getElementById('quran-read-card'),
  quranPagesInput: document.getElementById('quran-pages-input'),
  pagesDecBtn: document.getElementById('pages-dec-btn'),
  pagesIncBtn: document.getElementById('pages-inc-btn'),
  pagesInc5Btn: document.getElementById('pages-inc5-btn'),
  quranReadCompleteBtn: document.getElementById('quran-read-complete-btn'),

  quranMemoCard: document.getElementById('quran-memo-card'),
  quranNewMemoInput: document.getElementById('quran-new-memo-input'),
  quranReviewMemoInput: document.getElementById('quran-review-memo-input'),
  quranRepCount: document.getElementById('quran-rep-count'),
  repDecBtn: document.getElementById('rep-dec-btn'),
  repIncBtn: document.getElementById('rep-inc-btn'),
  repResetBtn: document.getElementById('rep-reset-btn'),
  quranMemoCompleteBtn: document.getElementById('quran-memo-complete-btn'),

  battlefieldSectionPoints: document.getElementById('battlefield-section-points'),
  bossList: document.getElementById('boss-list'),
  addQuestForm: document.getElementById('add-quest-form'),
  newQuestInput: document.getElementById('new-quest-input'),
  questList: document.getElementById('quest-list'),
  resilienceShieldBtn: document.getElementById('resilience-shield-btn'),
  resilienceShieldBadge: document.getElementById('resilience-shield-badge'),

  dailyNoteInput: document.getElementById('daily-note-input'),
  historyList: document.getElementById('history-list'),
  resetAllBtn: document.getElementById('reset-all-btn'),

  endDayModal: document.getElementById('end-day-modal'),
  modalPenaltiesSection: document.getElementById('modal-penalties-section'),
  modalPenaltyPill: document.getElementById('modal-penalty-pill'),
  modalPenaltiesBody: document.getElementById('modal-penalties-body'),
  modalBaseScoreVal: document.getElementById('modal-base-score-val'),
  modalPenaltyVal: document.getElementById('modal-penalty-val'),
  modalFinalScoreVal: document.getElementById('modal-final-score-val'),
  modalResultVal: document.getElementById('modal-result-val'),
  modalStreakVal: document.getElementById('modal-streak-val'),
  modalNoteInput: document.getElementById('modal-note-input'),
  cancelEndDayBtn: document.getElementById('cancel-end-day-btn'),
  confirmEndDayBtn: document.getElementById('confirm-end-day-btn'),

  resetModal: document.getElementById('reset-modal'),
  cancelResetBtn: document.getElementById('cancel-reset-btn'),
  confirmResetBtn: document.getElementById('confirm-reset-btn'),

  focusModal: document.getElementById('focus-modal'),
  focusCloseBtn: document.getElementById('focus-close-btn'),
  focusModalTitle: document.getElementById('focus-modal-title'),
  focusFirstStep: document.getElementById('focus-first-step'),
  focusTimer: document.getElementById('focus-timer'),
  focusProgressFill: document.getElementById('focus-progress-fill'),
  focusPresets: document.getElementById('focus-presets'),
  focusCancelBtn: document.getElementById('focus-cancel-btn'),
  focusCompleteBtn: document.getElementById('focus-complete-btn'),
  focusHint: document.getElementById('focus-hint'),

  toastContainer: document.getElementById('toast-container')
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return createDefaultState();
  }
}

function persistLocal() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function saveState() {
  persistLocal();
  scheduleCloudPush();
}

/* ==================== المزامنة السحابية (Supabase Cloud Sync) ==================== */

const CLOUD_STATUS_TEXT = {
  connecting: 'جارٍ الاتصال بالسحابة…',
  online: 'متصل بالسحابة ✓',
  saving: 'جارٍ الحفظ…',
  offline: 'حفظ محلي (بدون سحابة)',
  error: 'تعذّر الاتصال — حفظ محلي'
};

/** يحدّث مؤشر حالة المزامنة في الأعلى. */
function setCloudStatus(stateKey) {
  if (!dom.syncStatus) return;
  dom.syncStatus.dataset.state = stateKey;
  dom.syncStatusText.textContent = CLOUD_STATUS_TEXT[stateKey] || CLOUD_STATUS_TEXT.offline;
}

/** يجدول حفظ الحالة الحالية في السحابة (بتأخير بسيط لدمج التعديلات السريعة). */
function scheduleCloudPush() {
  if (!cloudAvailable() || !currentUserId) return;
  setCloudStatus('saving');
  clearTimeout(cloudPushTimer);
  cloudPushTimer = setTimeout(runCloudPush, 700);
}

/** ينفّذ الحفظ الفعلي، مع منع تراكب الطلبات وإعادة المحاولة عند التزاحم. */
async function runCloudPush() {
  if (!cloudAvailable() || !currentUserId) return;
  if (cloudPushInFlight) {
    cloudPushQueued = true;
    return;
  }
  cloudPushInFlight = true;
  const res = await saveActiveState(currentUserId, appState);
  cloudPushInFlight = false;

  if (res.ok) {
    setCloudStatus('online');
  } else {
    setCloudStatus(res.reason === 'not-configured' ? 'offline' : 'error');
  }

  if (cloudPushQueued) {
    cloudPushQueued = false;
    scheduleCloudPush();
  }
}

/** يدمج حالة السحابة (إحصائيات + سجل آخر 7 أيام + يوم اليوم) مع الحالة المحلية. */
function applyRemoteState(remote) {
  if (remote.stats) {
    if (Number.isFinite(remote.stats.streak)) {
      appState.streak = Math.max(0, Math.round(remote.stats.streak));
    }
    if (Number.isFinite(remote.stats.total_xp)) {
      appState.careerBaseXp = Math.max(0, Math.round(remote.stats.total_xp));
    }
  }

  const history = (remote.historyRows || [])
    .filter((row) => ['victory', 'steadfast', 'defeat'].includes(row.status))
    .map(rowToHistoryItem)
    .filter(Boolean)
    .sort((a, b) => (a.isoDate < b.isoDate ? 1 : -1));
  if (history.length) {
    appState.history = history;
  }

  if (remote.todayRow) {
    const remoteDay = extractDay(remote.todayRow.data);
    if (remoteDay) {
      appState.today = normalizeState({ today: remoteDay }).today;
    }
  }
}

/** يزامن التطبيق مع السحابة عند الفتح (جلب ثم دمج) لمستخدم مسجَّل الدخول. */
async function initCloudSync() {
  if (!cloudAvailable() || !currentUserId) {
    setCloudStatus('offline');
    initialCloudSyncDone = true;
    return;
  }

  setCloudStatus('connecting');
  try {
    // ارفع أي تعديلات محلية معلّقة من انقطاع سابق حتى لا تُفقد قبل الجلب.
    if (hasPendingSync()) {
      await runCloudPush();
    }

    const remote = await fetchCloudState(currentUserId, appState.today.dateIso, VISIBLE_HISTORY_DAYS);
    if (!remote.ok) {
      setCloudStatus(remote.reason === 'not-configured' ? 'offline' : 'error');
      return;
    }

    applyRemoteState(remote);
    persistLocal();
    renderAll();

    // إن لم يكن لليوم الحالي صف في السحابة، ارفع الحالة المحلية إليه.
    if (!remote.todayRow && hasTodayActivity(appState.today)) {
      await runCloudPush();
    }
    setCloudStatus('online');
  } catch {
    setCloudStatus('error');
  } finally {
    initialCloudSyncDone = true;
  }
}

/* ==================== شاشة المصادقة (Auth Screen) ==================== */

/** يحوّل رسائل أخطاء Supabase الإنجليزية إلى رسائل عربية واضحة. */
function translateAuthError(error) {
  const raw = (error && (error.message || error.error_description || error)) || '';
  const msg = String(raw).toLowerCase();

  if (msg.includes('invalid login credentials')) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  if (msg.includes('email not confirmed')) return 'يرجى تأكيد بريدك الإلكتروني أولاً (تحقق من صندوق الوارد).';
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'هذا البريد الإلكتروني مسجّل بالفعل، جرّب تسجيل الدخول.';
  }
  if (msg.includes('password should be at least') || msg.includes('password is too short')) {
    return 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.';
  }
  if (msg.includes('unable to validate email') || msg.includes('invalid email') || msg.includes('invalid format')) {
    return 'صيغة البريد الإلكتروني غير صحيحة.';
  }
  if (msg.includes('email rate limit') || msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'تم تجاوز الحد المسموح من المحاولات، حاول لاحقاً.';
  }
  if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('network request failed')) {
    return 'تعذّر الاتصال بالخدمة، تحقق من الإنترنت وحاول مجدداً.';
  }
  if (msg.includes('signup is disabled')) return 'إنشاء الحسابات غير مُفعّل حالياً.';
  if (msg === 'not-configured') return 'خدمة المزامنة غير مُهيّأة.';
  return 'حدث خطأ غير متوقع، حاول مرة أخرى.';
}

/** يبدّل بين وضعي "تسجيل الدخول" و"إنشاء حساب". */
function setAuthMode(mode) {
  authMode = mode === 'signup' ? 'signup' : 'login';
  dom.authTabs.forEach((tab) => {
    const isActive = tab.dataset.authTab === authMode;
    tab.classList.toggle('active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
  });
  if (dom.authSubmitBtn) {
    dom.authSubmitBtn.textContent = authMode === 'signup' ? 'إنشاء الحساب' : 'دخول المعركة';
  }
  if (dom.authPassword) {
    dom.authPassword.autocomplete = authMode === 'signup' ? 'new-password' : 'current-password';
  }
  if (dom.authHint) {
    dom.authHint.textContent =
      authMode === 'signup'
        ? 'إنشاء حساب جديد يتطلب كلمة مرور من 6 أحرف على الأقل.'
        : 'سجّل الدخول للوصول إلى تقدّمك المحفوظ في السحابة.';
  }
  hideAuthFeedback();
}

function showAuthError(message) {
  if (!dom.authError) return;
  dom.authError.textContent = message;
  dom.authError.classList.remove('hidden');
  if (dom.authSuccess) dom.authSuccess.classList.add('hidden');
}

function showAuthSuccess(message) {
  if (!dom.authSuccess) return;
  dom.authSuccess.textContent = message;
  dom.authSuccess.classList.remove('hidden');
  if (dom.authError) dom.authError.classList.add('hidden');
}

function hideAuthFeedback() {
  dom.authError?.classList.add('hidden');
  dom.authSuccess?.classList.add('hidden');
}

function setAuthLoading(isLoading) {
  if (!dom.authSubmitBtn) return;
  dom.authSubmitBtn.disabled = isLoading;
  if (isLoading) {
    dom.authSubmitBtn.textContent = authMode === 'signup' ? 'جارٍ إنشاء الحساب…' : 'جارٍ تسجيل الدخول…';
  } else {
    dom.authSubmitBtn.textContent = authMode === 'signup' ? 'إنشاء الحساب' : 'دخول المعركة';
  }
}

/** يعالج إرسال نموذج تسجيل الدخول / إنشاء الحساب. */
async function handleAuthSubmit(event) {
  event.preventDefault();
  const email = (dom.authEmail?.value || '').trim();
  const password = dom.authPassword?.value || '';

  hideAuthFeedback();

  if (!email || !password) {
    showAuthError('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
    return;
  }
  if (password.length < 6) {
    showAuthError('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
    return;
  }

  setAuthLoading(true);
  try {
    if (authMode === 'signup') {
      const res = await signUpWithEmail(email, password);
      if (!res.ok) {
        showAuthError(translateAuthError(res.error));
        return;
      }
      if (res.session) {
        // تم إنشاء الحساب وتسجيل الدخول تلقائياً.
        return;
      }
      showAuthSuccess('تم إنشاء الحساب! تحقق من بريدك الإلكتروني لتأكيد الحساب ثم سجّل الدخول.');
      dom.authPassword.value = '';
    } else {
      const res = await signInWithEmail(email, password);
      if (!res.ok) {
        showAuthError(translateAuthError(res.error));
        return;
      }
      // عند النجاح يتكفّل onAuthStateChange بفتح التطبيق.
    }
  } catch (error) {
    showAuthError(translateAuthError(error));
  } finally {
    setAuthLoading(false);
  }
}

/** يعرض شاشة الدخول ويخفي التطبيق. */
function showAuthScreen() {
  dom.bootScreen?.classList.add('hidden');
  dom.appShell?.classList.add('hidden');
  dom.authScreen?.classList.remove('hidden');
  setAuthMode(authMode);
  setTimeout(() => dom.authEmail?.focus(), 60);
}

/** يعرض التطبيق ويخفي شاشة الدخول والتحميل. */
function showAppShell() {
  dom.bootScreen?.classList.add('hidden');
  dom.authScreen?.classList.add('hidden');
  dom.appShell?.classList.remove('hidden');
}

/** يُنفَّذ بعد نجاح تسجيل الدخول: يهيّئ التطبيق ويبدأ المزامنة. */
async function handleSignedIn(user) {
  if (!user || currentUserId === user.id) return;
  currentUserId = user.id;

  if (dom.userEmailLabel) {
    dom.userEmailLabel.textContent = `👤 ${user.email || 'مستخدم'}`;
    dom.userEmailLabel.classList.remove('hidden');
  }
  if (dom.authPassword) dom.authPassword.value = '';

  showAppShell();
  setCloudStatus('connecting');
  renderAll();

  await initCloudSync();
  restoreFocusSession();
}

/** يُنفَّذ عند تسجيل الخروج: يعيد التطبيق لحالة البداية ويعرض شاشة الدخول. */
function handleSignedOut() {
  currentUserId = null;
  initialCloudSyncDone = false;
  cloudPushInFlight = false;
  cloudPushQueued = false;
  clearTimeout(cloudPushTimer);
  clearPendingSync();

  appState = createDefaultState();
  persistLocal();
  dom.userEmailLabel?.classList.add('hidden');

  setCloudStatus('offline');
  showAuthScreen();
}

async function handleLogout() {
  if (!cloudAvailable()) {
    handleSignedOut();
    return;
  }
  dom.logoutBtn.disabled = true;
  try {
    await signOutUser();
  } finally {
    dom.logoutBtn.disabled = false;
  }
}

/** يهيّئ المصادقة عند فتح التطبيق: يحلّ الجلسة الحالية ويعرض الشاشة المناسبة. */
async function initAuth() {
  if (!cloudAvailable()) {
    // لا توجد إعدادات سحابة: اعمل محلياً بدون تسجيل دخول.
    showAppShell();
    setCloudStatus('offline');
    initialCloudSyncDone = true;
    restoreFocusSession();
    return;
  }

  onAuthChange((event, session) => {
    if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') {
      if (session?.user) {
        const user = session.user;
        // نؤجل التنفيذ خارج قفل المصادقة لتجنّب التعارض مع Supabase.
        setTimeout(() => handleSignedIn(user), 0);
      } else if (event === 'INITIAL_SESSION') {
        setTimeout(showAuthScreen, 0);
      }
      return;
    }
    if (event === 'SIGNED_OUT') {
      setTimeout(handleSignedOut, 0);
    }
  });

  // مسار احتياطي في حال لم يُطلق الحدث الأولي كما هو متوقع.
  const user = await getCurrentUser();
  if (user) {
    await handleSignedIn(user);
  } else {
    showAuthScreen();
  }
}

function formatPoints(pts) {
  if (pts > 0) return `+${pts}`;
  return `${pts}`;
}

function showToast(text, tone = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${tone}`;
  toast.textContent = text;
  dom.toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 2400);
}

function triggerBarReaction(delta) {
  if (!delta) return;
  dom.tugBarWrapper.classList.remove('shake', 'surge');
  void dom.tugBarWrapper.offsetWidth;
  if (delta < 0) {
    dom.tugBarWrapper.classList.add('shake');
  } else {
    dom.tugBarWrapper.classList.add('surge');
  }
}

function commitMutation(result, feedbackMessage = null) {
  appState = result.state;
  saveState();
  renderAll();

  if (result.delta > 0) {
    triggerBarReaction(result.delta);
    showToast(feedbackMessage || `+${result.delta} نقطة إرادة!`, 'positive');
  } else if (result.delta < 0) {
    triggerBarReaction(result.delta);
    showToast(feedbackMessage || `${result.delta} نقطة — هجوم من التسويف!`, 'negative');
  } else if (feedbackMessage) {
    showToast(feedbackMessage, 'info');
  }
}

function formatAlAdhanDateParam(date = new Date()) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function formatRemainingHuman(hours, minutes) {
  if (hours === 0 && minutes === 0) return 'أقل من دقيقة';
  if (hours === 0) return `متبقي ${minutes} دقيقة`;
  if (minutes === 0) return `متبقي ${hours} ساعة`;
  return `متبقي ${hours} ساعة و ${minutes} دقيقة`;
}

function formatResultBadge(result) {
  if (result === 'victory') return '🏆 انتصار';
  if (result === 'steadfast') return '🛡️ صمود';
  return '💀 هزيمة';
}

function runMidnightCheck(now = new Date(), showNotification = true) {
  const rolled = processMidnightRollover(appState, now);
  if (!rolled.rolledOver) return false;

  const completedDay = appState.today;
  isEndDayPreviewActive = false;
  dom.endDayModal.classList.add('hidden');
  appState = rolled.state;
  saveState();
  renderAll();
  autoRefreshPrayerTimesIfStale();

  if (cloudAvailable() && currentUserId) {
    setCloudStatus('saving');
    saveArchivedDay(currentUserId, appState, completedDay, rolled.summary).then((res) => {
      setCloudStatus(res.ok ? 'online' : res.reason === 'not-configured' ? 'offline' : 'error');
    });
  }

  if (showNotification) {
    showToast(
      `🕛 انتهى يوم ${rolled.summary.dateLabel} تلقائياً (${formatResultBadge(rolled.summary.result)}: ${formatPoints(rolled.summary.score)} نقطة)`,
      rolled.summary.result === 'victory' ? 'positive' : 'negative'
    );
  }
  return true;
}

function updateClockAndCountdown() {
  const now = new Date();
  if (runMidnightCheck(now, true)) {
    return;
  }

  dom.currentDateLabel.textContent = formatArabicDate(now);
  dom.liveClockLabel.textContent = formatLiveClockArabic(now);

  const next = getNextPrayerInfo(appState.prayerTimes, now);
  dom.nextPrayerIcon.textContent = next.icon;
  dom.nextPrayerName.textContent = next.name;
  dom.nextPrayerTime.textContent = next.formattedTime;
  dom.nextPrayerTomorrow.classList.toggle('hidden', !next.isTomorrow);
  dom.prayerSourceLabel.textContent = `المصدر: ${appState.prayerSettings.sourceLabel}`;
  dom.nextPrayerCountdown.textContent = next.formattedCountdown;
  dom.nextPrayerHuman.textContent = formatRemainingHuman(next.hours, next.minutes);

  if (lastRenderedNextPrayerId !== null && lastRenderedNextPrayerId !== next.id) {
    const scoreInfo = calculateDailyScore(appState.today);
    renderPrayersAndAthkar(scoreInfo.breakdown);
  }
  lastRenderedNextPrayerId = next.id;

  // Live focus-timer tick: auto-complete the session when the countdown hits zero.
  // يُؤجَّل حتى تنتهي المزامنة الأولى حتى لا يستبدل الحفظ السحابي جلسة محلية جديدة.
  if (initialCloudSyncDone && appState.today.focusSession) {
    const remaining = updateFocusTimerDisplay();
    if (remaining <= 0) {
      finishFocusSession();
    }
  }
}

function renderCommandCenter(scoreInfo, previewOutcome = null) {
  const effectiveScore = previewOutcome ? previewOutcome.finalScore : scoreInfo.score;
  const { prayersInMosque, bossesDefeated } = scoreInfo;
  const tug = previewOutcome ? previewOutcome.tug : calculateTugOfWar(effectiveScore);

  dom.willpowerPercentLabel.textContent = `${tug.willpowerPercent}%`;
  dom.enemyPercentLabel.textContent = `${tug.enemyPercent}%`;
  dom.tugFillPlayer.style.width = `${tug.willpowerPercent}%`;
  dom.tugFillEnemy.style.width = `${tug.enemyPercent}%`;
  dom.tugClashMarker.style.right = `${tug.willpowerPercent}%`;
  dom.tugProgressbar.setAttribute('aria-valuenow', String(tug.willpowerPercent));

  dom.battleStatusPill.textContent = previewOutcome
    ? `معاينة بعد الخصم: ${tug.statusText}`
    : tug.statusText;
  dom.battleStatusPill.dataset.tone = tug.statusTone;

  dom.dailyScoreValue.textContent = `${formatPoints(effectiveScore)} نقطة`;
  dom.dailyScoreValue.classList.remove('positive', 'negative');
  if (previewOutcome) {
    dom.dailyScoreValue.classList.add(effectiveScore >= 0 ? 'positive' : 'negative');
    dom.dailyScoreHint.textContent = `قبل الخصم ${formatPoints(previewOutcome.baseScore)} | خصم ${previewOutcome.penalties.totalPenalty}`;
  } else if (effectiveScore > 0) {
    dom.dailyScoreValue.classList.add('positive');
    dom.dailyScoreHint.textContent = 'متقدم نحو الانتصار اليومي';
  } else if (effectiveScore < 0) {
    dom.dailyScoreValue.classList.add('negative');
    dom.dailyScoreHint.textContent = 'عوّض بالصلاة أو مهمة سريعة!';
  } else {
    dom.dailyScoreHint.textContent = 'ابدأ أول إنجاز لتحريك الشريط';
  }

  const liveTotalXp = Math.max(0, appState.careerBaseXp + effectiveScore);
  const rankInfo = getRankInfo(liveTotalXp);
  dom.totalXpBadge.textContent = `${rankInfo.totalXp} XP`;
  dom.rankTitleValue.textContent = `${rankInfo.currentRank.badge} ${rankInfo.currentRank.title}`;
  dom.rankProgressFill.style.width = `${rankInfo.progressPercent}%`;
  dom.rankNextHint.textContent = rankInfo.nextRank
    ? `متبقي ${rankInfo.xpToNext} نقطة لرتبة ${rankInfo.nextRank.title}`
    : 'بلغت أعلى رتبة في حرب الإرادة!';

  const displayStreak = previewOutcome ? previewOutcome.nextStreak : appState.streak;
  dom.streakValue.textContent = `🔥 ${displayStreak} ${displayStreak === 1 ? 'يوم' : 'أيام'}`;
  dom.frontlineSummaryValue.textContent = `${prayersInMosque}/5 في المسجد`;
  dom.bossSummaryHint.textContent = `${bossesDefeated}/3 مهام كبرى منجزة`;
}

function updateSectionBadge(el, points) {
  el.textContent = `${formatPoints(points)} نقطة`;
  el.classList.remove('positive', 'negative');
  if (points > 0) el.classList.add('positive');
  if (points < 0) el.classList.add('negative');
}

function syncPrayerSettingsInputs() {
  if (document.activeElement !== dom.prayerCityInput) {
    dom.prayerCityInput.value = appState.prayerSettings.city || '';
  }
  if (document.activeElement !== dom.prayerCountryInput) {
    dom.prayerCountryInput.value = appState.prayerSettings.country || '';
  }
  for (const prayer of PRAYER_LIST) {
    const input = dom.manualTimeInputs[prayer.id];
    if (input && document.activeElement !== input) {
      input.value = appState.prayerTimes[prayer.id];
    }
  }
}

function renderPrayersAndAthkar(breakdown) {
  updateSectionBadge(dom.prayersSectionPoints, breakdown.prayers + breakdown.athkar);
  syncPrayerSettingsInputs();

  const nextPrayer = getNextPrayerInfo(appState.prayerTimes, new Date());
  lastRenderedNextPrayerId = nextPrayer.id;

  dom.prayersList.innerHTML = '';
  for (const prayer of PRAYER_LIST) {
    const status = appState.today.prayers[prayer.id];
    const isNext = prayer.id === nextPrayer.id && !nextPrayer.isTomorrow;
    const row = document.createElement('div');
    row.className = `prayer-row ${isNext ? 'is-next' : ''}`;
    if (status) row.dataset.status = status;

    const timeDisplay = formatTime12hArabic(appState.prayerTimes[prayer.id]);

    row.innerHTML = `
      <div class="prayer-info">
        <span class="prayer-icon" aria-hidden="true">${prayer.icon}</span>
        <div class="prayer-title-wrap">
          <div class="prayer-name-line">
            <span class="prayer-name">${prayer.name}</span>
            ${isNext ? '<span class="next-tag">القادمة</span>' : ''}
          </div>
          <span class="prayer-time-badge">🕒 ${timeDisplay}</span>
        </div>
      </div>
      <div class="prayer-actions">
        <button type="button" class="prayer-btn ${status === 'mosque' ? 'active' : ''}" data-prayer="${prayer.id}" data-type="mosque">
          في المسجد (+30)
        </button>
        <button type="button" class="prayer-btn ${status === 'home' ? 'active' : ''}" data-prayer="${prayer.id}" data-type="home">
          في البيت (+15)
        </button>
        <button type="button" class="prayer-btn ${status === 'qada' ? 'active' : ''}" data-prayer="${prayer.id}" data-type="qada">
          قضاء (-15)
        </button>
      </div>
    `;
    dom.prayersList.appendChild(row);
  }

  dom.athkarGrid.innerHTML = '';
  for (const item of ATHKAR_LIST) {
    const active = appState.today.athkar[item.id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `athkar-btn ${active ? 'active' : ''}`;
    btn.dataset.athkar = item.id;
    btn.setAttribute('aria-pressed', String(active));
    btn.innerHTML = `
      <span aria-hidden="true">${item.icon}</span>
      <span class="athkar-title">${item.name}</span>
      <span class="athkar-pts">${active ? '✓ درع مفعل' : `+${item.points} نقطة`}</span>
    `;
    dom.athkarGrid.appendChild(btn);
  }
}

function renderQuran(breakdown) {
  updateSectionBadge(dom.quranSectionPoints, breakdown.quran);
  const { quran } = appState.today;

  if (document.activeElement !== dom.quranPagesInput) {
    dom.quranPagesInput.value = String(quran.readPages);
  }
  dom.quranReadCard.classList.toggle('completed', quran.readCompleted);
  dom.quranReadCompleteBtn.classList.toggle('active', quran.readCompleted);
  dom.quranReadCompleteBtn.textContent = quran.readCompleted
    ? '✓ تم إتمام ورد القراءة (+25)'
    : 'أتممت ورد القراءة اليوم (+25)';

  if (document.activeElement !== dom.quranNewMemoInput) {
    dom.quranNewMemoInput.value = quran.newMemo;
  }
  if (document.activeElement !== dom.quranReviewMemoInput) {
    dom.quranReviewMemoInput.value = quran.reviewMemo;
  }
  dom.quranRepCount.textContent = String(quran.repetitions);
  dom.quranMemoCard.classList.toggle('completed', quran.memoCompleted);
  dom.quranMemoCompleteBtn.classList.toggle('active', quran.memoCompleted);
  dom.quranMemoCompleteBtn.textContent = quran.memoCompleted
    ? '✓ تم إتمام ورد الحفظ (+30)'
    : 'أتممت ورد الحفظ (+30)';
}

function initBossSlots() {
  dom.bossList.innerHTML = '';
  appState.today.bossFights.forEach((boss, index) => {
    const pts = getBossPoints(index);
    const slot = document.createElement('div');
    slot.className = 'boss-slot';
    slot.dataset.bossIndex = String(index);

    // السطر العلوي: الشارة + اسم المهمة + زر الإنجاز
    const top = document.createElement('div');
    top.className = 'boss-top';

    const badge = document.createElement('span');
    badge.className = 'boss-badge';
    badge.textContent = `زعيم ${index + 1} · +${pts}`;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'boss-input';
    input.maxLength = 120;
    input.placeholder = `المهمة الكبرى رقم ${index + 1}...`;
    input.setAttribute('aria-label', `المهمة الكبرى رقم ${index + 1}`);
    input.dataset.bossInputIndex = String(index);

    const defeatBtn = document.createElement('button');
    defeatBtn.type = 'button';
    defeatBtn.className = 'boss-defeat-btn';
    defeatBtn.dataset.bossCompleteIndex = String(index);

    top.append(badge, input, defeatBtn);

    // السطر السفلي: أول خطوة (5 دقائق) + زر ابدأ التنفيذ الآن
    const bottom = document.createElement('div');
    bottom.className = 'boss-bottom';

    const stepInput = document.createElement('input');
    stepInput.type = 'text';
    stepInput.className = 'boss-step-input';
    stepInput.maxLength = 120;
    stepInput.placeholder = `🎯 أول خطوة (${FIRST_STEP_MINUTES} دقائق) — اكسر حاجز البدء`;
    stepInput.setAttribute('aria-label', `أول خطوة للمهمة الكبرى رقم ${index + 1}`);
    stepInput.dataset.bossStepIndex = String(index);

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'boss-start-btn';
    startBtn.dataset.bossStartIndex = String(index);
    startBtn.textContent = '▶ ابدأ التنفيذ الآن';

    bottom.append(stepInput, startBtn);

    slot.append(top, bottom);
    dom.bossList.appendChild(slot);
  });
}

function renderBattlefield(breakdown) {
  updateSectionBadge(
    dom.battlefieldSectionPoints,
    breakdown.bosses + breakdown.sideQuests + breakdown.resilience
  );

  appState.today.bossFights.forEach((boss, index) => {
    const pts = getBossPoints(index);
    const slot = dom.bossList.querySelector(`[data-boss-index="${index}"]`);
    if (!slot) return;
    const input = slot.querySelector('.boss-input');
    const stepInput = slot.querySelector('.boss-step-input');
    const btn = slot.querySelector('.boss-defeat-btn');
    const startBtn = slot.querySelector('.boss-start-btn');

    slot.classList.toggle('defeated', boss.completed);
    if (document.activeElement !== input) {
      input.value = boss.title;
    }
    if (document.activeElement !== stepInput) {
      stepInput.value = boss.firstStep || '';
    }
    btn.classList.toggle('active', boss.completed);
    btn.textContent = boss.completed ? `✓ هُزِم (+${pts})` : `إنجاز (+${pts})`;

    const isFocusing = appState.today.focusSession?.bossIndex === index;
    startBtn.classList.toggle('active', isFocusing);
    startBtn.textContent = isFocusing ? '⏱ جاري التركيز...' : '▶ ابدأ التنفيذ الآن';
  });

  dom.questList.innerHTML = '';
  if (appState.today.sideQuests.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'quest-empty';
    empty.textContent = 'لا توجد مهام سريعة بعد — أضف أول مهمة لتجميع +5 نقاط.';
    dom.questList.appendChild(empty);
  } else {
    for (const quest of appState.today.sideQuests) {
      const li = document.createElement('li');
      li.className = `quest-item ${quest.completed ? 'completed' : ''}`;

      const label = document.createElement('label');
      label.className = 'quest-check-label';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'quest-checkbox';
      checkbox.checked = quest.completed;
      checkbox.dataset.questToggle = quest.id;

      const titleSpan = document.createElement('span');
      titleSpan.className = 'quest-title';
      titleSpan.textContent = quest.title;

      label.append(checkbox, titleSpan);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'quest-delete-btn';
      delBtn.dataset.questDelete = quest.id;
      delBtn.title = 'حذف المهمة';
      delBtn.setAttribute('aria-label', `حذف ${quest.title}`);
      delBtn.textContent = '✕';

      li.append(label, delBtn);
      dom.questList.appendChild(li);
    }
  }

  const shieldActive = appState.today.resilienceShield;
  dom.resilienceShieldBtn.classList.toggle('active', shieldActive);
  dom.resilienceShieldBtn.setAttribute('aria-pressed', String(shieldActive));
  dom.resilienceShieldBadge.textContent = shieldActive ? '✓ درع مفعل (+25)' : '+25 نقطة';
}

function renderHistoryAndNote() {
  if (document.activeElement !== dom.dailyNoteInput) {
    dom.dailyNoteInput.value = appState.today.dailyNote;
  }

  const recentDays = appState.history.slice(0, VISIBLE_HISTORY_DAYS);
  dom.historyList.innerHTML = '';

  if (recentDays.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'history-empty';
    empty.textContent = 'لم يتم تسجيل أيام منتهية بعد. اضغط "إنهاء اليوم وبدء يوم جديد" لحفظ معركة اليوم.';
    dom.historyList.appendChild(empty);
    return;
  }

  for (const day of recentDays) {
    const item = document.createElement('div');
    item.className = `history-item ${day.result}`;

    const top = document.createElement('div');
    top.className = 'history-top';

    const dateSpan = document.createElement('span');
    dateSpan.className = 'history-date';
    dateSpan.textContent = day.dateLabel;
    if (day.autoEnded) {
      const autoTag = document.createElement('span');
      autoTag.className = 'history-auto-tag';
      autoTag.textContent = '(تلقائي 12:00 ص)';
      dateSpan.appendChild(autoTag);
    }

    const meta = document.createElement('div');
    meta.className = 'history-meta';

    const scoreSpan = document.createElement('span');
    const penaltyInfo = day.penaltyTotal < 0 ? ` · خصم ${day.penaltyTotal}` : '';
    scoreSpan.textContent = `${formatPoints(day.score)} نقطة (${day.willpowerPercent}%${penaltyInfo})`;

    const badge = document.createElement('span');
    badge.className = `result-pill ${day.result}`;
    badge.textContent = formatResultBadge(day.result);

    meta.append(scoreSpan, badge);
    top.append(dateSpan, meta);
    item.appendChild(top);

    if (day.note) {
      const noteEl = document.createElement('p');
      noteEl.className = 'history-note';
      noteEl.textContent = `💡 ${day.note}`;
      item.appendChild(noteEl);
    }

    dom.historyList.appendChild(item);
  }
}

function renderAll() {
  const scoreInfo = calculateDailyScore(appState.today);
  const previewOutcome = isEndDayPreviewActive ? previewEndDayOutcome(appState) : null;
  renderCommandCenter(scoreInfo, previewOutcome);
  renderPrayersAndAthkar(scoreInfo.breakdown);
  renderQuran(scoreInfo.breakdown);
  renderBattlefield(scoreInfo.breakdown);
  renderHistoryAndNote();
  updateClockAndCountdown();
}

function togglePrayerSettingsPanel(forceOpen = null) {
  const shouldOpen = forceOpen !== null ? forceOpen : dom.prayerSettingsPanel.classList.contains('hidden');
  dom.prayerSettingsPanel.classList.toggle('hidden', !shouldOpen);
  dom.togglePrayerSettingsBtn.setAttribute('aria-expanded', String(shouldOpen));
}

async function fetchPrayerTimesByCoords(latitude, longitude, silent = false) {
  if (!silent) {
    dom.prayerApiStatus.textContent = 'جاري جلب المواقيت حسب موقعك...';
  }
  try {
    const now = new Date();
    const dateParam = formatAlAdhanDateParam(now);
    const url = `https://api.aladhan.com/v1/timings/${dateParam}?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('HTTP error');
    const json = await response.json();
    const parsed = parseAlAdhanTimings(json?.data?.timings);
    if (!parsed) throw new Error('Invalid timings');

    const timezone = json?.data?.meta?.timezone || 'الموقع الحالي';
    appState = updatePrayerTimes(appState, parsed, {
      mode: 'auto-geo',
      latitude,
      longitude,
      sourceLabel: `AlAdhan (${timezone})`,
      lastUpdatedDate: getLocalDateIso(now)
    });
    saveState();
    renderAll();
    dom.prayerApiStatus.textContent = '✓ تم التحديث عبر الموقع بنجاح';
    if (!silent) showToast('تم تحديث مواقيت الصلاة حسب موقعك!', 'positive');
  } catch {
    dom.prayerApiStatus.textContent = 'تعذر الاتصال بخدمة المواقيت — يمكنك الضبط يدوياً أدناه.';
    if (!silent) showToast('تعذر جلب المواقيت، استخدم الضبط اليدوي.', 'negative');
  }
}

async function fetchPrayerTimesByCity(city, country, silent = false) {
  const cleanCity = city.trim();
  const cleanCountry = country.trim();
  if (!cleanCity || !cleanCountry) {
    dom.prayerApiStatus.textContent = 'أدخل اسم المدينة والدولة أولاً.';
    return;
  }

  if (!silent) {
    dom.prayerApiStatus.textContent = `جاري جلب مواقيت ${cleanCity}...`;
  }
  try {
    const now = new Date();
    const dateParam = formatAlAdhanDateParam(now);
    const url = `https://api.aladhan.com/v1/timingsByCity/${dateParam}?city=${encodeURIComponent(cleanCity)}&country=${encodeURIComponent(cleanCountry)}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('HTTP error');
    const json = await response.json();
    const parsed = parseAlAdhanTimings(json?.data?.timings);
    if (!parsed) throw new Error('Invalid timings');

    appState = updatePrayerTimes(appState, parsed, {
      mode: 'auto-city',
      city: cleanCity,
      country: cleanCountry,
      sourceLabel: `AlAdhan (${cleanCity})`,
      lastUpdatedDate: getLocalDateIso(now)
    });
    saveState();
    renderAll();
    dom.prayerApiStatus.textContent = `✓ تم تحديث مواقيت ${cleanCity}`;
    if (!silent) showToast(`تم تحديث مواقيت ${cleanCity} بنجاح!`, 'positive');
  } catch {
    dom.prayerApiStatus.textContent = 'تعذر جلب مواقيت المدينة — تأكد من الاتصال أو اضبطها يدوياً.';
    if (!silent) showToast('تعذر جلب مواقيت المدينة، يمكنك الضبط يدوياً.', 'negative');
  }
}

function requestGeolocationPrayers() {
  if (!('geolocation' in navigator)) {
    dom.prayerApiStatus.textContent = 'المتصفح لا يدعم تحديد الموقع — استخدم البحث بالمدينة أو الضبط اليدوي.';
    return;
  }
  dom.prayerApiStatus.textContent = 'جاري طلب صلاحية الموقع...';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      fetchPrayerTimesByCoords(pos.coords.latitude, pos.coords.longitude, false);
    },
    () => {
      dom.prayerApiStatus.textContent = 'لم يتم السماح بالموقع — يمكنك الجلب بالمدينة أو الضبط يدوياً.';
    },
    { timeout: 10000 }
  );
}

function autoRefreshPrayerTimesIfStale() {
  const todayIso = getLocalDateIso(new Date());
  const settings = appState.prayerSettings;
  if (settings.lastUpdatedDate === todayIso) return;

  if (settings.mode === 'auto-geo' && Number.isFinite(settings.latitude) && Number.isFinite(settings.longitude)) {
    fetchPrayerTimesByCoords(settings.latitude, settings.longitude, true);
  } else if (settings.mode === 'auto-city' && settings.city && settings.country) {
    fetchPrayerTimesByCity(settings.city, settings.country, true);
  }
}

function renderPenaltyGroup(title, items) {
  if (!items.length) return null;
  const group = document.createElement('div');
  group.className = 'penalty-group';

  const heading = document.createElement('div');
  heading.className = 'penalty-group-title';
  heading.textContent = title;
  group.appendChild(heading);

  for (const item of items) {
    const row = document.createElement('div');
    row.className = 'penalty-item';

    const label = document.createElement('span');
    label.textContent = item.label;

    const pts = document.createElement('span');
    pts.className = 'penalty-item-pts';
    pts.textContent = `${item.penalty} نقطة`;

    row.append(label, pts);
    group.appendChild(row);
  }
  return group;
}

function openEndDayModal() {
  isEndDayPreviewActive = true;
  const outcome = previewEndDayOutcome(appState);
  const { penalties } = outcome;

  // Apply live preview immediately on Command Center points & Tug-of-War bar
  const scoreInfo = calculateDailyScore(appState.today);
  renderCommandCenter(scoreInfo, outcome);
  if (penalties.totalPenalty < 0) {
    triggerBarReaction(penalties.totalPenalty);
  }

  dom.modalPenaltiesBody.innerHTML = '';
  const hasPenalties = penalties.items.length > 0;
  dom.modalPenaltiesSection.classList.toggle('clean', !hasPenalties);
  dom.modalPenaltyPill.textContent = hasPenalties
    ? `${penalties.totalPenalty} نقطة خسارة`
    : '0 خسائر 🎉';

  if (!hasPenalties) {
    const cleanMsg = document.createElement('div');
    cleanMsg.className = 'penalty-clean';
    cleanMsg.textContent = 'ما شاء الله! أتممت جميع الصلوات والأوراد والمهام بدون أي خصم.';
    dom.modalPenaltiesBody.appendChild(cleanMsg);
  } else {
    const groups = [
      renderPenaltyGroup('🕌 صلوات لم تُسجّل / لم تُصلَّ', penalties.missingPrayers),
      renderPenaltyGroup('📖 ورد القرآن غير المكتمل', penalties.missingQuran),
      renderPenaltyGroup('⚔️ المهام اليومية غير المكتملة', [...penalties.missingBosses, ...penalties.missingQuests])
    ];
    for (const g of groups) {
      if (g) dom.modalPenaltiesBody.appendChild(g);
    }
  }

  dom.modalBaseScoreVal.textContent = `${formatPoints(outcome.baseScore)}`;
  dom.modalPenaltyVal.textContent = `${penalties.totalPenalty}`;
  dom.modalFinalScoreVal.textContent = `${formatPoints(outcome.finalScore)}`;
  dom.modalFinalScoreVal.style.color =
    outcome.finalScore > 0 ? '#34d399' : outcome.finalScore === 0 ? '#67e8f9' : '#f87171';

  dom.modalResultVal.textContent = formatResultBadge(outcome.result);
  dom.modalResultVal.style.color =
    outcome.result === 'victory' ? '#34d399' : outcome.result === 'steadfast' ? '#67e8f9' : '#f87171';
  dom.modalStreakVal.textContent = `Streak: ${outcome.nextStreak} ${outcome.nextStreak === 1 ? 'يوم' : 'أيام'}`;
  dom.modalNoteInput.value = appState.today.dailyNote;

  dom.endDayModal.classList.remove('hidden');
}

function closeEndDayModal() {
  if (!isEndDayPreviewActive && dom.endDayModal.classList.contains('hidden')) return;
  isEndDayPreviewActive = false;
  dom.endDayModal.classList.add('hidden');
  renderAll();
}

/* ==================== Focus Timer (وضع التركيز) ==================== */

let audioCtx = null;

/** Unlocks the Web Audio context on a user gesture so the end-of-timer chime can play. */
function unlockAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!audioCtx && Ctx) audioCtx = new Ctx();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  } catch {
    audioCtx = null;
  }
}

/** Plays a short three-note chime when a focus session is completed. */
function playChime() {
  if (!audioCtx) return;
  try {
    const now = audioCtx.currentTime;
    [880, 1174.66, 1567.98].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + i * 0.18;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.22, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + 0.4);
    });
  } catch {
    /* ignore audio errors */
  }
}

function buildFocusPresets() {
  for (const minutes of FOCUS_PRESETS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'focus-preset-chip';
    chip.dataset.focusMinutes = String(minutes);
    chip.textContent = `${minutes} د`;
    dom.focusPresets.appendChild(chip);
  }

  const custom = document.createElement('input');
  custom.type = 'number';
  custom.min = '1';
  custom.max = '180';
  custom.id = 'focus-custom-input';
  custom.className = 'focus-custom-input';
  custom.placeholder = 'مخصص';
  custom.setAttribute('aria-label', 'مدة تركيز مخصصة بالدقائق');
  dom.focusPresets.appendChild(custom);

  const applyBtn = document.createElement('button');
  applyBtn.type = 'button';
  applyBtn.className = 'focus-preset-chip focus-preset-apply';
  applyBtn.dataset.focusApply = 'true';
  applyBtn.textContent = 'تطبيق';
  dom.focusPresets.appendChild(applyBtn);
}

/** Refreshes countdown text + progress bar; returns remaining milliseconds. */
function updateFocusTimerDisplay() {
  const session = appState.today.focusSession;
  if (!session) return 0;

  const remaining = getFocusRemainingMs(session, new Date());
  const totalMs = session.durationMinutes * 60000;
  const totalSec = Math.max(0, Math.ceil(remaining / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;

  dom.focusTimer.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  dom.focusTimer.classList.toggle('expiring', remaining <= 60000);

  const pct = totalMs > 0 ? Math.min(100, ((totalMs - remaining) / totalMs) * 100) : 0;
  dom.focusProgressFill.style.width = `${pct}%`;
  return remaining;
}

function renderFocusModal() {
  const session = appState.today.focusSession;
  if (!session) return;
  const boss = appState.today.bossFights[session.bossIndex];
  if (!boss) return;

  dom.focusModalTitle.textContent = boss.title;
  const step = (boss.firstStep || '').trim();
  dom.focusFirstStep.textContent = step
    ? `🎯 أول خطوة (${FIRST_STEP_MINUTES} دقائق): ${step}`
    : `ابدأ بأصغر خطوة ممكنة الآن لمدة ${FIRST_STEP_MINUTES} دقائق فقط.`;

  dom.focusPresets.querySelectorAll('.focus-preset-chip').forEach((chip) => {
    chip.classList.toggle('active', Number(chip.dataset.focusMinutes) === session.durationMinutes);
  });

  updateFocusTimerDisplay();
}

function openFocusModal() {
  if (!appState.today.focusSession) return;
  renderFocusModal();
  dom.focusModal.classList.remove('hidden');
}

function startFocusForBoss(index) {
  unlockAudio();
  const res = startFocusSession(appState, index, DEFAULT_FOCUS_MINUTES, new Date());
  if (res.error === 'EMPTY_TITLE') {
    const input = dom.bossList.querySelector(`[data-boss-input-index="${index}"]`);
    if (input) input.focus();
    showToast('اكتب اسم المهمة الكبرى أولاً قبل بدء التركيز!', 'info');
    return;
  }
  appState = res.state;
  saveState();
  renderAll();
  openFocusModal();
}

function applyFocusDuration(minutes) {
  const clamped = clampFocusMinutes(minutes);
  if (!clamped) {
    showToast('أدخل مدة صحيحة بالدقائق (1 - 180).', 'info');
    return;
  }
  unlockAudio();
  appState = restartFocusSession(appState, clamped, new Date());
  saveState();
  renderAll();
  renderFocusModal();
}

function cancelFocus() {
  if (appState.today.focusSession) {
    appState = cancelFocusSession(appState);
    saveState();
  }
  dom.focusModal.classList.add('hidden');
  renderAll();
  showToast('تم إلغاء جلسة التركيز.', 'info');
}

/** Closes the focus session and awards the Boss Fight points immediately. */
function settleFocusSession(message) {
  const { state, delta } = completeFocusSession(appState);
  appState = state;
  saveState();
  dom.focusModal.classList.add('hidden');
  renderAll();

  if (delta > 0) {
    triggerBarReaction(delta);
    playChime();
    if (navigator.vibrate) navigator.vibrate([180, 90, 180]);
    showToast(message || `+${delta} نقطة! مهمة كبرى منجزة 💪`, 'positive');
  } else {
    showToast('أُغلقت جلسة التركيز.', 'info');
  }
}

function completeFocus() {
  settleFocusSession('أحسنت! أتممت المهمة الكبرى — تمت إضافة النقاط.');
}

function finishFocusSession() {
  settleFocusSession('⏱ انتهى المؤقت — أحسنت! تمت إضافة نقاط المهمة الكبرى فوراً.');
}

/** Restores an in-progress focus session after a reload, completing it if it already expired. */
function restoreFocusSession() {
  const session = appState.today.focusSession;
  if (!session) return;
  if (getFocusRemainingMs(session, new Date()) <= 0) {
    finishFocusSession();
  } else {
    openFocusModal();
  }
}

function bindEvents() {
  // Auth: نموذج الدخول + تبويبات الوضع + زر الخروج
  dom.authForm?.addEventListener('submit', handleAuthSubmit);
  dom.authTabs.forEach((tab) => {
    tab.addEventListener('click', () => setAuthMode(tab.dataset.authTab));
  });
  dom.logoutBtn?.addEventListener('click', handleLogout);

  // Prayer settings panel toggles & API/manual handlers
  dom.togglePrayerSettingsBtn.addEventListener('click', () => {
    togglePrayerSettingsPanel();
  });

  dom.jumpPrayerSettingsBtn.addEventListener('click', () => {
    togglePrayerSettingsPanel(true);
    dom.prayersSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  dom.fetchGeoPrayersBtn.addEventListener('click', requestGeolocationPrayers);

  dom.cityFetchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    fetchPrayerTimesByCity(dom.prayerCityInput.value, dom.prayerCountryInput.value, false);
  });

  dom.manualTimesForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const nextTimes = {
      fajr: dom.manualTimeInputs.fajr.value,
      dhuhr: dom.manualTimeInputs.dhuhr.value,
      asr: dom.manualTimeInputs.asr.value,
      maghrib: dom.manualTimeInputs.maghrib.value,
      isha: dom.manualTimeInputs.isha.value
    };
    appState = updatePrayerTimes(appState, nextTimes, {
      mode: 'manual',
      sourceLabel: 'ضبط يدوي',
      lastUpdatedDate: getLocalDateIso(new Date())
    });
    saveState();
    renderAll();
    dom.prayerApiStatus.textContent = '✓ تم حفظ المواقيت اليدوية';
    showToast('تم حفظ مواقيت الصلاة يدوياً!', 'positive');
  });

  // Prayers status delegation ('mosque' | 'home' | 'qada')
  dom.prayersList.addEventListener('click', (e) => {
    const btn = e.target.closest('.prayer-btn');
    if (!btn) return;
    const prayerId = btn.dataset.prayer;
    const type = btn.dataset.type;
    const res = setPrayerStatus(appState, prayerId, type);

    let msg = null;
    if (res.delta > 0 && type === 'mosque') msg = `+${res.delta} نقطة! صلاة في المسجد`;
    if (res.delta > 0 && type === 'home') msg = `+${res.delta} نقطة! صلاة في البيت`;
    if (res.delta < 0 && type === 'qada') msg = `${res.delta} نقطة — قضاء (هجوم التسويف!)`;
    commitMutation(res, msg);
  });

  // Athkar delegation
  dom.athkarGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.athkar-btn');
    if (!btn) return;
    const id = btn.dataset.athkar;
    const res = toggleAthkar(appState, id);
    commitMutation(res, res.delta > 0 ? '+15 نقطة! تم تفعيل الدرع' : null);
  });

  // Quran reading
  dom.pagesDecBtn.addEventListener('click', () => {
    appState = setQuranPages(appState, appState.today.quran.readPages - 1);
    saveState();
    renderAll();
  });

  dom.pagesIncBtn.addEventListener('click', () => {
    appState = setQuranPages(appState, appState.today.quran.readPages + 1);
    saveState();
    renderAll();
  });

  dom.pagesInc5Btn.addEventListener('click', () => {
    appState = setQuranPages(appState, appState.today.quran.readPages + 5);
    saveState();
    renderAll();
  });

  dom.quranPagesInput.addEventListener('input', (e) => {
    appState = setQuranPages(appState, e.target.value);
    saveState();
  });

  dom.quranReadCompleteBtn.addEventListener('click', () => {
    const res = toggleQuranRead(appState);
    commitMutation(res, res.delta > 0 ? '+25 نقطة! تقبل الله ورد القراءة' : null);
  });

  // Quran memorization
  dom.quranNewMemoInput.addEventListener('input', (e) => {
    appState = updateQuranMemoFields(appState, { newMemo: e.target.value });
    saveState();
  });

  dom.quranReviewMemoInput.addEventListener('input', (e) => {
    appState = updateQuranMemoFields(appState, { reviewMemo: e.target.value });
    saveState();
  });

  dom.repDecBtn.addEventListener('click', () => {
    appState = adjustQuranRepetition(appState, -1);
    saveState();
    renderAll();
  });

  dom.repIncBtn.addEventListener('click', () => {
    appState = adjustQuranRepetition(appState, 1);
    saveState();
    renderAll();
  });

  dom.repResetBtn.addEventListener('click', () => {
    appState = adjustQuranRepetition(appState, -appState.today.quran.repetitions);
    saveState();
    renderAll();
  });

  dom.quranMemoCompleteBtn.addEventListener('click', () => {
    const res = toggleQuranMemo(appState);
    commitMutation(res, res.delta > 0 ? '+30 نقطة! بارك الله في حفظك' : null);
  });

  // Boss fights (+40 / +20 / +10) — titles + optional "first step"
  dom.bossList.addEventListener('input', (e) => {
    const stepInput = e.target.closest('[data-boss-step-index]');
    if (stepInput) {
      const index = Number(stepInput.dataset.bossStepIndex);
      appState = updateBossFirstStep(appState, index, stepInput.value);
      saveState();
      return;
    }

    const input = e.target.closest('[data-boss-input-index]');
    if (!input) return;
    const index = Number(input.dataset.bossInputIndex);
    appState = updateBossTitle(appState, index, input.value);
    saveState();
    renderAll();
  });

  dom.bossList.addEventListener('click', (e) => {
    const startBtn = e.target.closest('[data-boss-start-index]');
    if (startBtn) {
      startFocusForBoss(Number(startBtn.dataset.bossStartIndex));
      return;
    }

    const btn = e.target.closest('[data-boss-complete-index]');
    if (!btn) return;
    const index = Number(btn.dataset.bossCompleteIndex);
    const res = toggleBossComplete(appState, index);
    if (res.error === 'EMPTY_TITLE') {
      const input = dom.bossList.querySelector(`[data-boss-input-index="${index}"]`);
      if (input) input.focus();
      showToast('اكتب اسم المهمة الكبرى أولاً لهزيمتها!', 'info');
      return;
    }
    commitMutation(res, res.delta > 0 ? `+${res.delta} نقطة! سقطت مهمة كبرى!` : null);
  });

  // Side quests (+5)
  dom.addQuestForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = dom.newQuestInput.value.trim();
    if (!title) return;
    appState = addSideQuest(appState, title);
    dom.newQuestInput.value = '';
    saveState();
    renderAll();
  });

  dom.questList.addEventListener('change', (e) => {
    const checkbox = e.target.closest('[data-quest-toggle]');
    if (!checkbox) return;
    const res = toggleSideQuest(appState, checkbox.dataset.questToggle);
    commitMutation(res, res.delta > 0 ? '+5 نقاط! مهمة سريعة منجزة' : null);
  });

  dom.questList.addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-quest-delete]');
    if (!delBtn) return;
    appState = removeSideQuest(appState, delBtn.dataset.questDelete);
    saveState();
    renderAll();
  });

  // Resilience shield
  dom.resilienceShieldBtn.addEventListener('click', () => {
    const res = toggleResilienceShield(appState);
    commitMutation(res, res.delta > 0 ? '+25 نقطة! درع الصمود مفعّل' : null);
  });

  // Daily note
  dom.dailyNoteInput.addEventListener('input', (e) => {
    appState = setDailyNote(appState, e.target.value);
    saveState();
  });

  // End Day Modal
  dom.endDayBtn.addEventListener('click', openEndDayModal);
  dom.cancelEndDayBtn.addEventListener('click', closeEndDayModal);
  dom.endDayModal.addEventListener('click', (e) => {
    if (e.target === dom.endDayModal) closeEndDayModal();
  });

  dom.confirmEndDayBtn.addEventListener('click', () => {
    isEndDayPreviewActive = false;
    appState = setDailyNote(appState, dom.modalNoteInput.value);
    const completedDay = appState.today;
    const { nextState, summary } = endDayAndStartNew(appState, new Date(), { autoEnded: false });
    appState = nextState;
    saveState();
    dom.endDayModal.classList.add('hidden');
    renderAll();

    if (cloudAvailable() && currentUserId) {
      setCloudStatus('saving');
      saveArchivedDay(currentUserId, appState, completedDay, summary).then((res) => {
        setCloudStatus(res.ok ? 'online' : res.reason === 'not-configured' ? 'offline' : 'error');
      });
    }

    showToast(
      `${formatResultBadge(summary.result)} (${formatPoints(summary.score)} نقطة) — تم حفظ اليوم وبدأ يوم جديد`,
      summary.result === 'victory' ? 'positive' : summary.result === 'steadfast' ? 'info' : 'negative'
    );
  });

  // Reset All Modal
  dom.resetAllBtn.addEventListener('click', () => {
    dom.resetModal.classList.remove('hidden');
  });
  dom.cancelResetBtn.addEventListener('click', () => {
    dom.resetModal.classList.add('hidden');
  });
  dom.resetModal.addEventListener('click', (e) => {
    if (e.target === dom.resetModal) dom.resetModal.classList.add('hidden');
  });
  dom.confirmResetBtn.addEventListener('click', () => {
    isEndDayPreviewActive = false;
    appState = createDefaultState();
    saveState();
    dom.resetModal.classList.add('hidden');
    renderAll();
    showToast('تمت إعادة ضبط البيانات بنجاح', 'info');
  });

  // Focus Timer modal
  dom.focusCompleteBtn.addEventListener('click', completeFocus);
  dom.focusCancelBtn.addEventListener('click', cancelFocus);
  dom.focusCloseBtn.addEventListener('click', cancelFocus);
  dom.focusModal.addEventListener('click', (e) => {
    if (e.target === dom.focusModal) cancelFocus();
  });

  dom.focusPresets.addEventListener('click', (e) => {
    const chip = e.target.closest('.focus-preset-chip');
    if (!chip) return;
    if (chip.dataset.focusApply === 'true') {
      const custom = document.getElementById('focus-custom-input');
      applyFocusDuration(custom ? custom.value : '');
      return;
    }
    if (chip.dataset.focusMinutes) {
      applyFocusDuration(Number(chip.dataset.focusMinutes));
    }
  });

  // حالة الاتصال بالشبكة: أعد المزامنة عند العودة للاتصال
  window.addEventListener('online', () => {
    if (cloudAvailable()) initCloudSync();
  });
  window.addEventListener('offline', () => setCloudStatus('offline'));

  // PWA Install flow
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    dom.installPwaBtn.classList.remove('hidden');
  });

  dom.installPwaBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    dom.installPwaBtn.classList.add('hidden');
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration failure should not disrupt app usage
    });
  }
}

initBossSlots();
buildFocusPresets();
bindEvents();
setAuthMode('login');
setCloudStatus('connecting');
if (!runMidnightCheck(new Date(), true)) {
  renderAll();
}
autoRefreshPrayerTimesIfStale();
setInterval(updateClockAndCountdown, 1000);
registerServiceWorker();
initAuth();
