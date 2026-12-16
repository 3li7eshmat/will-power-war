/**
 * Willpower War ("حرب الإرادة") - Core Game State, Scoring & Prayer Time Engine
 * Pure ES module with zero DOM dependencies so it can run in browser & Node tests.
 */

export const STORAGE_KEY = 'willpower_war_state_v1';
export const TUG_OF_WAR_SCALE = 200;
export const MAX_HISTORY_RECORDS = 30;
export const VISIBLE_HISTORY_DAYS = 7;

export const POINTS = Object.freeze({
  PRAYER_MOSQUE: 30,
  PRAYER_HOME: 15,
  PRAYER_QADA: -15,
  ATHKAR: 15,
  QURAN_READ: 25,
  QURAN_MEMO: 30,
  BOSS_TIERS: [40, 20, 10],
  SIDE_QUEST: 5,
  RESILIENCE_SHIELD: 25
});

export const END_DAY_PENALTIES = Object.freeze({
  UNLOGGED_PRAYER: -15,
  QURAN_READ: -10,
  QURAN_MEMO: -10,
  BOSS_TIERS: [-20, -10, -5],
  SIDE_QUEST: -5
});

/** Focus-timer defaults used by the "ابدأ التنفيذ الآن" flow. */
export const DEFAULT_FOCUS_MINUTES = 25;
export const FOCUS_PRESETS = Object.freeze([15, 25, 45]);
export const MIN_FOCUS_MINUTES = 1;
export const MAX_FOCUS_MINUTES = 180;
export const FIRST_STEP_MINUTES = 5;

export const PRAYER_LIST = Object.freeze([
  { id: 'fajr', name: 'الفجر', icon: '🌅' },
  { id: 'dhuhr', name: 'الظهر', icon: '☀️' },
  { id: 'asr', name: 'العصر', icon: '🌤️' },
  { id: 'maghrib', name: 'المغرب', icon: '🌇' },
  { id: 'isha', name: 'العشاء', icon: '🌙' }
]);

export const DEFAULT_PRAYER_TIMES = Object.freeze({
  fajr: '05:05',
  dhuhr: '11:55',
  asr: '14:45',
  maghrib: '17:05',
  isha: '18:25'
});

export const ATHKAR_LIST = Object.freeze([
  { id: 'morning', name: 'أذكار الصباح', icon: '☀️', points: POINTS.ATHKAR },
  { id: 'evening', name: 'أذكار المساء', icon: '🌆', points: POINTS.ATHKAR },
  { id: 'witr', name: 'الوتر', icon: '✨', points: POINTS.ATHKAR }
]);

export const RANKS = Object.freeze([
  { minXp: 0, title: 'مقاتل مبتدئ', badge: '🛡️' },
  { minXp: 300, title: 'مجاهد', badge: '⚔️' },
  { minXp: 800, title: 'فارس', badge: '🐎' },
  { minXp: 1600, title: 'قائد', badge: '👑' },
  { minXp: 3000, title: 'أسطورة الإرادة', badge: '🔥' }
]);

/** Returns points awarded for a given Boss Fight slot index (40 / 20 / 10). */
export function getBossPoints(index) {
  return POINTS.BOSS_TIERS[index] ?? 10;
}

/** Returns end-of-day penalty points for an incomplete Boss Fight slot (-20 / -10 / -5). */
export function getBossPenalty(index) {
  return END_DAY_PENALTIES.BOSS_TIERS[index] ?? -5;
}

/** Formats local calendar date as YYYY-MM-DD. */
export function getLocalDateIso(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Creates a fresh day state object. */
export function createDefaultDay(date = new Date()) {
  return {
    dateIso: getLocalDateIso(date),
    prayers: {
      fajr: null,
      dhuhr: null,
      asr: null,
      maghrib: null,
      isha: null
    },
    athkar: {
      morning: false,
      evening: false,
      witr: false
    },
    quran: {
      readPages: 0,
      readCompleted: false,
      newMemo: '',
      reviewMemo: '',
      repetitions: 0,
      memoCompleted: false
    },
    bossFights: [
      { id: 'boss-1', title: '', firstStep: '', completed: false },
      { id: 'boss-2', title: '', firstStep: '', completed: false },
      { id: 'boss-3', title: '', firstStep: '', completed: false }
    ],
    sideQuests: [],
    resilienceShield: false,
    dailyNote: '',
    focusSession: null
  };
}

/** Creates a fresh persistent application state. */
export function createDefaultState(date = new Date()) {
  return {
    version: 2,
    careerBaseXp: 0,
    streak: 0,
    prayerTimes: { ...DEFAULT_PRAYER_TIMES },
    prayerSettings: {
      mode: 'manual',
      city: 'Cairo',
      country: 'Egypt',
      latitude: null,
      longitude: null,
      sourceLabel: 'مواقيت افتراضية (قابلة للتحديث)',
      lastUpdatedDate: null
    },
    today: createDefaultDay(date),
    history: []
  };
}

/** Validates and normalizes an HH:MM 24h time string. */
export function normalizeTimeString(raw, fallback = '12:00') {
  if (typeof raw !== 'string') return fallback;
  const match = raw.match(/(\d{1,2}):(\d{2})/);
  if (!match) return fallback;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return fallback;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Parses AlAdhan API timings object into clean 24h HH:MM prayer times. */
export function parseAlAdhanTimings(timings) {
  if (!timings || typeof timings !== 'object') return null;
  return {
    fajr: normalizeTimeString(timings.Fajr, DEFAULT_PRAYER_TIMES.fajr),
    dhuhr: normalizeTimeString(timings.Dhuhr, DEFAULT_PRAYER_TIMES.dhuhr),
    asr: normalizeTimeString(timings.Asr, DEFAULT_PRAYER_TIMES.asr),
    maghrib: normalizeTimeString(timings.Maghrib, DEFAULT_PRAYER_TIMES.maghrib),
    isha: normalizeTimeString(timings.Isha, DEFAULT_PRAYER_TIMES.isha)
  };
}

/** Migrates legacy v1 prayer status values to v2 ('mosque' | 'home' | 'qada'). */
function migratePrayerStatus(val) {
  if (val === 'ontime') return 'mosque';
  if (val === 'late') return 'home';
  if (val === 'missed') return 'qada';
  if (val === 'mosque' || val === 'home' || val === 'qada') return val;
  return null;
}

/** Ensures loaded state from storage conforms to expected structure. */
export function normalizeState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') return base;

  const todayRaw = raw.today && typeof raw.today === 'object' ? raw.today : {};
  const prayersRaw = todayRaw.prayers && typeof todayRaw.prayers === 'object' ? todayRaw.prayers : {};
  const athkarRaw = todayRaw.athkar && typeof todayRaw.athkar === 'object' ? todayRaw.athkar : {};
  const quranRaw = todayRaw.quran && typeof todayRaw.quran === 'object' ? todayRaw.quran : {};
  const timesRaw = raw.prayerTimes && typeof raw.prayerTimes === 'object' ? raw.prayerTimes : {};
  const settingsRaw = raw.prayerSettings && typeof raw.prayerSettings === 'object' ? raw.prayerSettings : {};

  const prayers = { ...base.today.prayers };
  for (const p of PRAYER_LIST) {
    prayers[p.id] = migratePrayerStatus(prayersRaw[p.id] ?? null);
  }

  const prayerTimes = { ...base.prayerTimes };
  for (const p of PRAYER_LIST) {
    prayerTimes[p.id] = normalizeTimeString(timesRaw[p.id], DEFAULT_PRAYER_TIMES[p.id]);
  }

  const prayerSettings = {
    mode: ['auto-geo', 'auto-city', 'manual'].includes(settingsRaw.mode) ? settingsRaw.mode : 'manual',
    city: typeof settingsRaw.city === 'string' ? settingsRaw.city : 'Cairo',
    country: typeof settingsRaw.country === 'string' ? settingsRaw.country : 'Egypt',
    latitude: Number.isFinite(settingsRaw.latitude) ? settingsRaw.latitude : null,
    longitude: Number.isFinite(settingsRaw.longitude) ? settingsRaw.longitude : null,
    sourceLabel:
      typeof settingsRaw.sourceLabel === 'string' && settingsRaw.sourceLabel.trim()
        ? settingsRaw.sourceLabel
        : base.prayerSettings.sourceLabel,
    lastUpdatedDate: typeof settingsRaw.lastUpdatedDate === 'string' ? settingsRaw.lastUpdatedDate : null
  };

  const athkar = { ...base.today.athkar };
  for (const a of ATHKAR_LIST) {
    athkar[a.id] = Boolean(athkarRaw[a.id]);
  }

  const bossFights = base.today.bossFights.map((slot, index) => {
    const incoming = Array.isArray(todayRaw.bossFights) ? todayRaw.bossFights[index] : null;
    if (!incoming || typeof incoming !== 'object') return slot;
    const title = typeof incoming.title === 'string' ? incoming.title : '';
    return {
      id: slot.id,
      title,
      firstStep: typeof incoming.firstStep === 'string' ? incoming.firstStep : '',
      completed: Boolean(incoming.completed) && title.trim().length > 0
    };
  });

  const focusSession = normalizeFocusSession(todayRaw.focusSession, bossFights);

  const sideQuests = Array.isArray(todayRaw.sideQuests)
    ? todayRaw.sideQuests
        .filter((q) => q && typeof q === 'object' && typeof q.title === 'string' && q.title.trim())
        .map((q) => ({
          id: typeof q.id === 'string' ? q.id : generateId('quest'),
          title: q.title.trim(),
          completed: Boolean(q.completed)
        }))
    : [];

  const history = Array.isArray(raw.history)
    ? raw.history.filter((h) => h && typeof h === 'object').slice(0, MAX_HISTORY_RECORDS)
    : [];

  return {
    version: 2,
    careerBaseXp: Number.isFinite(raw.careerBaseXp) ? Math.max(0, Math.round(raw.careerBaseXp)) : 0,
    streak: Number.isFinite(raw.streak) ? Math.max(0, Math.round(raw.streak)) : 0,
    prayerTimes,
    prayerSettings,
    today: {
      dateIso: typeof todayRaw.dateIso === 'string' ? todayRaw.dateIso : base.today.dateIso,
      prayers,
      athkar,
      quran: {
        readPages: Number.isFinite(quranRaw.readPages) ? Math.max(0, Math.round(quranRaw.readPages)) : 0,
        readCompleted: Boolean(quranRaw.readCompleted),
        newMemo: typeof quranRaw.newMemo === 'string' ? quranRaw.newMemo : '',
        reviewMemo: typeof quranRaw.reviewMemo === 'string' ? quranRaw.reviewMemo : '',
        repetitions: Number.isFinite(quranRaw.repetitions) ? Math.max(0, Math.round(quranRaw.repetitions)) : 0,
        memoCompleted: Boolean(quranRaw.memoCompleted)
      },
      bossFights,
      sideQuests,
      resilienceShield: Boolean(todayRaw.resilienceShield),
      dailyNote: typeof todayRaw.dailyNote === 'string' ? todayRaw.dailyNote : '',
      focusSession
    },
    history
  };
}

/** Validates and restores a persisted focus-timer session bound to a Boss Fight slot. */
export function normalizeFocusSession(raw, bossFights) {
  if (!raw || typeof raw !== 'object') return null;
  const bossIndex = Number(raw.bossIndex);
  if (!Number.isInteger(bossIndex) || bossIndex < 0 || bossIndex >= 3) return null;
  if (!bossFights || !bossFights[bossIndex] || !bossFights[bossIndex].title.trim()) return null;

  const startedAt = Number(raw.startedAt);
  const endsAt = Number(raw.endsAt);
  if (!Number.isFinite(startedAt) || !Number.isFinite(endsAt) || endsAt <= startedAt) return null;

  const durationMinutes = clampFocusMinutes(raw.durationMinutes) ?? Math.max(1, Math.round((endsAt - startedAt) / 60000));

  return { bossIndex, durationMinutes, startedAt, endsAt };
}

/** Clamps a focus duration (in minutes) into the supported range. */
export function clampFocusMinutes(value) {
  const minutes = Math.round(Number(value));
  if (!Number.isFinite(minutes)) return null;
  return Math.max(MIN_FOCUS_MINUTES, Math.min(MAX_FOCUS_MINUTES, minutes));
}

/** Points lookup for a single prayer status ('mosque' | 'home' | 'qada'). */
export function getPrayerPoints(status) {
  if (status === 'mosque') return POINTS.PRAYER_MOSQUE;
  if (status === 'home') return POINTS.PRAYER_HOME;
  if (status === 'qada') return POINTS.PRAYER_QADA;
  return 0;
}

/** Deterministically computes today's willpower score and section breakdowns. */
export function calculateDailyScore(today) {
  let prayers = 0;
  let prayersInMosque = 0;
  let prayersPerformed = 0;
  for (const p of PRAYER_LIST) {
    const status = today.prayers[p.id];
    prayers += getPrayerPoints(status);
    if (status === 'mosque') prayersInMosque += 1;
    if (status === 'mosque' || status === 'home') prayersPerformed += 1;
  }

  let athkar = 0;
  for (const a of ATHKAR_LIST) {
    if (today.athkar[a.id]) athkar += a.points;
  }

  let quran = 0;
  if (today.quran.readCompleted) quran += POINTS.QURAN_READ;
  if (today.quran.memoCompleted) quran += POINTS.QURAN_MEMO;

  let bosses = 0;
  let bossesDefeated = 0;
  today.bossFights.forEach((boss, index) => {
    if (boss.completed && boss.title.trim().length > 0) {
      bosses += getBossPoints(index);
      bossesDefeated += 1;
    }
  });

  let sideQuests = 0;
  for (const quest of today.sideQuests) {
    if (quest.completed) sideQuests += POINTS.SIDE_QUEST;
  }

  const resilience = today.resilienceShield ? POINTS.RESILIENCE_SHIELD : 0;
  const score = prayers + athkar + quran + bosses + sideQuests + resilience;

  return {
    score,
    prayersInMosque,
    prayersPerformed,
    bossesDefeated,
    breakdown: {
      prayers,
      athkar,
      quran,
      bosses,
      sideQuests,
      resilience
    }
  };
}

/** Converts today's net score into Tug-of-War bar percentages and battle status. */
export function calculateTugOfWar(score) {
  const rawPercent = 50 + (score / TUG_OF_WAR_SCALE) * 50;
  const willpowerPercent = Math.round(Math.max(0, Math.min(100, rawPercent)));
  const enemyPercent = 100 - willpowerPercent;

  let statusText = 'نقطة التماس — المعركة متكافئة';
  let statusTone = 'neutral';

  if (score >= 160) {
    statusText = 'سيطرة ساحقة لقوة الإرادة!';
    statusTone = 'dominant';
  } else if (score > 0) {
    statusText = 'قوة الإرادة تتقدم في الميدان';
    statusTone = 'winning';
  } else if (score < 0 && score > -60) {
    statusText = 'انتبه! التسويف يكتسب أرضاً';
    statusTone = 'danger';
  } else if (score <= -60) {
    statusText = 'تحذير أحمر: العدو يهاجم بقوة!';
    statusTone = 'critical';
  }

  return {
    willpowerPercent,
    enemyPercent,
    statusText,
    statusTone
  };
}

/** Calculates current rank and progress toward next rank based on total XP. */
export function getRankInfo(totalXp) {
  const safeXp = Math.max(0, Math.round(totalXp));
  let currentIndex = 0;
  for (let i = 0; i < RANKS.length; i += 1) {
    if (safeXp >= RANKS[i].minXp) {
      currentIndex = i;
    }
  }

  const currentRank = RANKS[currentIndex];
  const nextRank = RANKS[currentIndex + 1] || null;

  if (!nextRank) {
    return {
      currentRank,
      nextRank: null,
      progressPercent: 100,
      xpToNext: 0,
      totalXp: safeXp
    };
  }

  const span = nextRank.minXp - currentRank.minXp;
  const gained = safeXp - currentRank.minXp;
  const progressPercent = Math.round(Math.max(0, Math.min(100, (gained / span) * 100)));

  return {
    currentRank,
    nextRank,
    progressPercent,
    xpToNext: nextRank.minXp - safeXp,
    totalXp: safeXp
  };
}

/** Formats 24h HH:MM into Arabic 12-hour format (e.g. "02:45 م"). */
export function formatTime12hArabic(time24) {
  const normalized = normalizeTimeString(time24, '12:00');
  const [hStr, mStr] = normalized.split(':');
  const h24 = Number(hStr);
  const period = h24 >= 12 ? 'م' : 'ص';
  const h12 = h24 % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${period}`;
}

/** Formats live clock Date with seconds in Arabic 12-hour format. */
export function formatLiveClockArabic(date = new Date()) {
  const h24 = date.getHours();
  const m = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  const period = h24 >= 12 ? 'م' : 'ص';
  const h12 = String(h24 % 12 || 12).padStart(2, '0');
  return `${h12}:${m}:${s} ${period}`;
}

/** Determines the next upcoming prayer and exact countdown from current time. */
export function getNextPrayerInfo(prayerTimes, now = new Date()) {
  for (const prayer of PRAYER_LIST) {
    const time24 = normalizeTimeString(prayerTimes?.[prayer.id], DEFAULT_PRAYER_TIMES[prayer.id]);
    const [hours, minutes] = time24.split(':').map(Number);
    const candidate = new Date(now);
    candidate.setHours(hours, minutes, 0, 0);

    if (candidate.getTime() > now.getTime()) {
      return buildCountdownResult(prayer, time24, false, candidate, now);
    }
  }

  // All prayers for today have passed -> next prayer is tomorrow's Fajr
  const fajr = PRAYER_LIST[0];
  const fajrTime = normalizeTimeString(prayerTimes?.fajr, DEFAULT_PRAYER_TIMES.fajr);
  const [hours, minutes] = fajrTime.split(':').map(Number);
  const tomorrowFajr = new Date(now);
  tomorrowFajr.setDate(tomorrowFajr.getDate() + 1);
  tomorrowFajr.setHours(hours, minutes, 0, 0);

  return buildCountdownResult(fajr, fajrTime, true, tomorrowFajr, now);
}

function buildCountdownResult(prayer, time24, isTomorrow, targetDate, now) {
  const remainingMs = Math.max(0, targetDate.getTime() - now.getTime());
  const totalSeconds = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  return {
    id: prayer.id,
    name: prayer.name,
    icon: prayer.icon,
    time24,
    formattedTime: formatTime12hArabic(time24),
    isTomorrow,
    remainingMs,
    hours,
    minutes,
    seconds,
    formattedCountdown: `${hh}:${mm}:${ss}`
  };
}

/** Formats a Date object as a full Arabic date label. */
export function formatArabicDate(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(date);
  } catch {
    return getLocalDateIso(date);
  }
}

/** Formats a Date object as a concise Arabic date label for history items. */
export function formatShortArabicDate(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      weekday: 'short',
      day: 'numeric',
      month: 'short'
    }).format(date);
  } catch {
    return getLocalDateIso(date);
  }
}

/** Checks whether any progress or notes were recorded in the active day. */
export function hasTodayActivity(today) {
  const anyPrayer = Object.values(today.prayers).some((v) => v !== null);
  const anyAthkar = Object.values(today.athkar).some(Boolean);
  const anyQuran =
    today.quran.readPages > 0 ||
    today.quran.readCompleted ||
    today.quran.newMemo.trim().length > 0 ||
    today.quran.reviewMemo.trim().length > 0 ||
    today.quran.repetitions > 0 ||
    today.quran.memoCompleted;
  const anyBoss = today.bossFights.some(
    (b) => b.title.trim().length > 0 || b.completed || (b.firstStep || '').trim().length > 0
  );
  const anyQuest = today.sideQuests.length > 0;

  return (
    anyPrayer ||
    anyAthkar ||
    anyQuran ||
    anyBoss ||
    anyQuest ||
    today.resilienceShield ||
    today.dailyNote.trim().length > 0
  );
}

/** Computes itemized end-of-day penalties for unlogged prayers, incomplete Quran wird, and incomplete tasks. */
export function calculateEndDayPenalties(today) {
  const missingPrayers = [];
  for (const p of PRAYER_LIST) {
    if (today.prayers[p.id] === null) {
      missingPrayers.push({
        id: p.id,
        label: `صلاة ${p.name} (لم تُسجّل / لم تُصلَّ)`,
        penalty: END_DAY_PENALTIES.UNLOGGED_PRAYER
      });
    }
  }

  const missingQuran = [];
  if (!today.quran.readCompleted) {
    missingQuran.push({
      id: 'read',
      label: 'ورد القراءة اليومي لم يكتمل',
      penalty: END_DAY_PENALTIES.QURAN_READ
    });
  }
  if (!today.quran.memoCompleted) {
    missingQuran.push({
      id: 'memo',
      label: 'ورد الحفظ والمراجعة لم يكتمل',
      penalty: END_DAY_PENALTIES.QURAN_MEMO
    });
  }

  const missingBosses = [];
  today.bossFights.forEach((boss, index) => {
    if (!boss.completed) {
      const titleText = boss.title.trim();
      missingBosses.push({
        id: boss.id,
        label: titleText
          ? `المهمة الكبرى ${index + 1}: ${titleText}`
          : `المهمة الكبرى ${index + 1} (غير مكتملة)`,
        penalty: getBossPenalty(index)
      });
    }
  });

  const missingQuests = [];
  for (const quest of today.sideQuests) {
    if (!quest.completed) {
      missingQuests.push({
        id: quest.id,
        label: `مهمة سريعة: ${quest.title}`,
        penalty: END_DAY_PENALTIES.SIDE_QUEST
      });
    }
  }

  const allItems = [...missingPrayers, ...missingQuran, ...missingBosses, ...missingQuests];
  const totalPenalty = allItems.reduce((sum, item) => sum + item.penalty, 0);

  return {
    totalPenalty,
    items: allItems,
    missingPrayers,
    missingQuran,
    missingBosses,
    missingQuests
  };
}

/** Classifies final day outcome into victory (>0), steadfast (===0), or defeat (<0). */
export function classifyDayResult(finalScore) {
  if (finalScore > 0) return 'victory';
  if (finalScore === 0) return 'steadfast';
  return 'defeat';
}

/** Computes next streak based on day outcome. */
export function resolveNextStreak(currentStreak, result) {
  if (result === 'victory') return currentStreak + 1;
  if (result === 'steadfast') return currentStreak;
  return 0;
}

/** Previews the exact score, Tug-of-War bar, rank XP, and streak after applying end-of-day losses. */
export function previewEndDayOutcome(state) {
  const scoreInfo = calculateDailyScore(state.today);
  const penalties = calculateEndDayPenalties(state.today);
  const finalScore = scoreInfo.score + penalties.totalPenalty;
  const tug = calculateTugOfWar(finalScore);
  const result = classifyDayResult(finalScore);
  const nextStreak = resolveNextStreak(state.streak, result);
  const nextTotalXp = Math.max(0, state.careerBaseXp + finalScore);

  return {
    baseScore: scoreInfo.score,
    prayersInMosque: scoreInfo.prayersInMosque,
    bossesDefeated: scoreInfo.bossesDefeated,
    penalties,
    finalScore,
    tug,
    result,
    nextStreak,
    nextTotalXp
  };
}

/** Syncs dateIso when day is empty; otherwise flags that an older day is still open. */
export function syncTodayCalendarDate(state, date = new Date()) {
  const currentIso = getLocalDateIso(date);
  if (state.today.dateIso === currentIso) {
    return { state, hasStaleDay: false };
  }
  if (!hasTodayActivity(state.today)) {
    return {
      state: {
        ...state,
        today: {
          ...state.today,
          dateIso: currentIso
        }
      },
      hasStaleDay: false
    };
  }
  return { state, hasStaleDay: true };
}

/** Ends the current day with end-of-day penalties applied, archives its summary, updates XP & streak, and resets today. */
export function endDayAndStartNew(state, date = new Date(), { autoEnded = false } = {}) {
  const outcome = previewEndDayOutcome(state);

  const archivedIso = state.today.dateIso || getLocalDateIso(date);
  const archivedDate = archivedIso === getLocalDateIso(date)
    ? date
    : new Date(`${archivedIso}T12:00:00`);

  const summary = {
    id: generateId('day'),
    isoDate: archivedIso,
    dateLabel: formatShortArabicDate(Number.isNaN(archivedDate.getTime()) ? date : archivedDate),
    score: outcome.finalScore,
    baseScore: outcome.baseScore,
    penaltyTotal: outcome.penalties.totalPenalty,
    willpowerPercent: outcome.tug.willpowerPercent,
    result: outcome.result,
    autoEnded,
    prayersInMosque: outcome.prayersInMosque,
    bossesDefeated: outcome.bossesDefeated,
    note: state.today.dailyNote.trim()
  };

  const nextState = {
    ...state,
    careerBaseXp: outcome.nextTotalXp,
    streak: outcome.nextStreak,
    today: createDefaultDay(date),
    history: [summary, ...state.history].slice(0, MAX_HISTORY_RECORDS)
  };

  return { nextState, summary, outcome };
}

/** Automatically closes the previous calendar day at midnight (12:00 AM) or on opening in a new day. */
export function processMidnightRollover(state, now = new Date()) {
  const currentIso = getLocalDateIso(now);
  if (state.today.dateIso && state.today.dateIso < currentIso) {
    const { nextState, summary, outcome } = endDayAndStartNew(state, now, { autoEnded: true });
    return { rolledOver: true, state: nextState, summary, outcome };
  }
  return { rolledOver: false, state, summary: null, outcome: null };
}

/** Updates prayer times and prayer settings in persistent state. */
export function updatePrayerTimes(state, nextTimes, nextSettings = {}) {
  const mergedTimes = { ...state.prayerTimes };
  for (const p of PRAYER_LIST) {
    if (nextTimes && nextTimes[p.id] !== undefined) {
      mergedTimes[p.id] = normalizeTimeString(nextTimes[p.id], mergedTimes[p.id]);
    }
  }

  return {
    ...state,
    prayerTimes: mergedTimes,
    prayerSettings: {
      ...state.prayerSettings,
      ...nextSettings
    }
  };
}

/** Toggles or switches a prayer status ('mosque' | 'home' | 'qada') and returns the point delta. */
export function setPrayerStatus(state, prayerId, nextStatus) {
  if (!(prayerId in state.today.prayers)) return { state, delta: 0 };
  const prevStatus = state.today.prayers[prayerId];
  const resolvedStatus = prevStatus === nextStatus ? null : nextStatus;
  const delta = getPrayerPoints(resolvedStatus) - getPrayerPoints(prevStatus);

  return {
    delta,
    state: {
      ...state,
      today: {
        ...state.today,
        prayers: {
          ...state.today.prayers,
          [prayerId]: resolvedStatus
        }
      }
    }
  };
}

/** Toggles an athkar/sunnah shield and returns the point delta. */
export function toggleAthkar(state, athkarId) {
  if (!(athkarId in state.today.athkar)) return { state, delta: 0 };
  const nextVal = !state.today.athkar[athkarId];
  const delta = nextVal ? POINTS.ATHKAR : -POINTS.ATHKAR;

  return {
    delta,
    state: {
      ...state,
      today: {
        ...state.today,
        athkar: {
          ...state.today.athkar,
          [athkarId]: nextVal
        }
      }
    }
  };
}

/** Sets Quran pages read today (clamped >= 0). */
export function setQuranPages(state, pages) {
  const safePages = Math.max(0, Math.round(Number(pages) || 0));
  return {
    ...state,
    today: {
      ...state.today,
      quran: {
        ...state.today.quran,
        readPages: safePages
      }
    }
  };
}

/** Toggles Quran reading completion (+25 points). */
export function toggleQuranRead(state) {
  const nextVal = !state.today.quran.readCompleted;
  return {
    delta: nextVal ? POINTS.QURAN_READ : -POINTS.QURAN_READ,
    state: {
      ...state,
      today: {
        ...state.today,
        quran: {
          ...state.today.quran,
          readCompleted: nextVal
        }
      }
    }
  };
}

/** Updates Quran memorization & review text fields. */
export function updateQuranMemoFields(state, { newMemo, reviewMemo }) {
  return {
    ...state,
    today: {
      ...state.today,
      quran: {
        ...state.today.quran,
        newMemo: newMemo !== undefined ? newMemo : state.today.quran.newMemo,
        reviewMemo: reviewMemo !== undefined ? reviewMemo : state.today.quran.reviewMemo
      }
    }
  };
}

/** Adjusts Quran memorization repetition count (clamped >= 0). */
export function adjustQuranRepetition(state, amount) {
  const nextCount = Math.max(0, state.today.quran.repetitions + amount);
  return {
    ...state,
    today: {
      ...state.today,
      quran: {
        ...state.today.quran,
        repetitions: nextCount
      }
    }
  };
}

/** Toggles Quran memorization completion (+30 points). */
export function toggleQuranMemo(state) {
  const nextVal = !state.today.quran.memoCompleted;
  return {
    delta: nextVal ? POINTS.QURAN_MEMO : -POINTS.QURAN_MEMO,
    state: {
      ...state,
      today: {
        ...state.today,
        quran: {
          ...state.today.quran,
          memoCompleted: nextVal
        }
      }
    }
  };
}

/** Updates title of one of the 3 Boss Fights. */
export function updateBossTitle(state, index, title) {
  if (index < 0 || index >= state.today.bossFights.length) return state;
  const bossFights = state.today.bossFights.map((slot, idx) => {
    if (idx !== index) return slot;
    const clearedCompleted = title.trim().length === 0 ? false : slot.completed;
    return { ...slot, title, completed: clearedCompleted };
  });

  return {
    ...state,
    today: {
      ...state.today,
      bossFights
    }
  };
}

/** Toggles completion of a Boss Fight slot (+40 / +20 / +10 points by slot tier). */
export function toggleBossComplete(state, index) {
  const target = state.today.bossFights[index];
  if (!target) return { state, delta: 0, error: null };
  if (!target.title.trim()) {
    return { state, delta: 0, error: 'EMPTY_TITLE' };
  }

  const nextVal = !target.completed;
  const points = getBossPoints(index);
  const bossFights = state.today.bossFights.map((slot, idx) =>
    idx === index ? { ...slot, completed: nextVal } : slot
  );

  return {
    delta: nextVal ? points : -points,
    error: null,
    state: {
      ...state,
      today: {
        ...state.today,
        bossFights
      }
    }
  };
}

/** Updates the optional "first 5-minute step" hint for one Boss Fight slot. */
export function updateBossFirstStep(state, index, firstStep) {
  if (index < 0 || index >= state.today.bossFights.length) return state;
  const bossFights = state.today.bossFights.map((slot, idx) =>
    idx === index ? { ...slot, firstStep } : slot
  );

  return {
    ...state,
    today: {
      ...state.today,
      bossFights
    }
  };
}

/** Clears a Boss Fight slot. */
export function clearBossSlot(state, index) {
  return updateBossTitle(state, index, '');
}

/** Remaining focus-timer milliseconds for the active session (never negative). */
export function getFocusRemainingMs(session, now = new Date()) {
  if (!session) return 0;
  return Math.max(0, session.endsAt - now.getTime());
}

/**
 * Starts a focus session for a Boss Fight slot. Requires the slot to have a title
 * so the timer can display "current task + first step only".
 */
export function startFocusSession(state, index, durationMinutes = DEFAULT_FOCUS_MINUTES, now = new Date()) {
  const boss = state.today.bossFights[index];
  if (!boss || !boss.title.trim()) return { state, error: 'EMPTY_TITLE' };

  const minutes = clampFocusMinutes(durationMinutes) ?? DEFAULT_FOCUS_MINUTES;
  const startedAt = now.getTime();

  return {
    error: null,
    state: {
      ...state,
      today: {
        ...state.today,
        focusSession: {
          bossIndex: index,
          durationMinutes: minutes,
          startedAt,
          endsAt: startedAt + minutes * 60000
        }
      }
    }
  };
}

/** Restarts the active focus session with a new duration, keeping the same task. */
export function restartFocusSession(state, durationMinutes, now = new Date()) {
  const session = state.today.focusSession;
  if (!session) return state;
  return startFocusSession(state, session.bossIndex, durationMinutes, now).state;
}

/** Cancels the active focus session without awarding points. */
export function cancelFocusSession(state) {
  if (!state.today.focusSession) return state;
  return {
    ...state,
    today: {
      ...state.today,
      focusSession: null
    }
  };
}

/**
 * Completes the active focus session: closes it and awards the Boss Fight points
 * immediately (unless the task was already marked complete).
 */
export function completeFocusSession(state) {
  const session = state.today.focusSession;
  if (!session) return { state, delta: 0 };
  const cleared = cancelFocusSession(state);

  const boss = cleared.today.bossFights[session.bossIndex];
  if (!boss || boss.completed) return { state: cleared, delta: 0 };

  const res = toggleBossComplete(cleared, session.bossIndex);
  return { state: res.state, delta: res.delta };
}

/** Adds a new Side Quest item. */
export function addSideQuest(state, title) {
  const trimmed = title.trim();
  if (!trimmed) return state;
  const quest = {
    id: generateId('quest'),
    title: trimmed,
    completed: false
  };

  return {
    ...state,
    today: {
      ...state.today,
      sideQuests: [quest, ...state.today.sideQuests]
    }
  };
}

/** Toggles completion of a Side Quest (+5 points). */
export function toggleSideQuest(state, questId) {
  let delta = 0;
  const sideQuests = state.today.sideQuests.map((quest) => {
    if (quest.id !== questId) return quest;
    const nextVal = !quest.completed;
    delta = nextVal ? POINTS.SIDE_QUEST : -POINTS.SIDE_QUEST;
    return { ...quest, completed: nextVal };
  });

  return {
    delta,
    state: {
      ...state,
      today: {
        ...state.today,
        sideQuests
      }
    }
  };
}

/** Removes a Side Quest by id. */
export function removeSideQuest(state, questId) {
  return {
    ...state,
    today: {
      ...state.today,
      sideQuests: state.today.sideQuests.filter((q) => q.id !== questId)
    }
  };
}

/** Toggles the daily Resilience Shield (+25 points). */
export function toggleResilienceShield(state) {
  const nextVal = !state.today.resilienceShield;
  return {
    delta: nextVal ? POINTS.RESILIENCE_SHIELD : -POINTS.RESILIENCE_SHIELD,
    state: {
      ...state,
      today: {
        ...state.today,
        resilienceShield: nextVal
      }
    }
  };
}

/** Updates today's reflection note. */
export function setDailyNote(state, dailyNote) {
  return {
    ...state,
    today: {
      ...state.today,
      dailyNote
    }
  };
}

function generateId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
