import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POINTS,
  END_DAY_PENALTIES,
  createDefaultState,
  normalizeState,
  calculateDailyScore,
  calculateEndDayPenalties,
  previewEndDayOutcome,
  processMidnightRollover,
  calculateTugOfWar,
  getRankInfo,
  getBossPoints,
  parseAlAdhanTimings,
  formatTime12hArabic,
  getNextPrayerInfo,
  updatePrayerTimes,
  syncTodayCalendarDate,
  endDayAndStartNew,
  setPrayerStatus,
  toggleAthkar,
  setQuranPages,
  toggleQuranRead,
  adjustQuranRepetition,
  toggleQuranMemo,
  updateBossTitle,
  toggleBossComplete,
  updateBossFirstStep,
  startFocusSession,
  restartFocusSession,
  completeFocusSession,
  getFocusRemainingMs,
  addSideQuest,
  toggleSideQuest,
  removeSideQuest,
  toggleResilienceShield,
  setDailyNote
} from '../js/state.js';
import { createStaticServer } from '../server.js';

test('prayers scoring supports mosque (+30), home (+15), qada (-15), switching and toggling off', () => {
  let state = createDefaultState();

  let res = setPrayerStatus(state, 'fajr', 'mosque');
  assert.equal(res.delta, POINTS.PRAYER_MOSQUE);
  state = res.state;
  assert.equal(calculateDailyScore(state.today).score, 30);

  // Switch Fajr from mosque (+30) to home (+15) -> delta -15
  res = setPrayerStatus(state, 'fajr', 'home');
  assert.equal(res.delta, -15);
  state = res.state;
  assert.equal(calculateDailyScore(state.today).score, 15);

  // Mark Dhuhr qada -> -15
  res = setPrayerStatus(state, 'dhuhr', 'qada');
  assert.equal(res.delta, -15);
  state = res.state;
  assert.equal(calculateDailyScore(state.today).score, 0);

  // Toggle Dhuhr qada off -> +15
  res = setPrayerStatus(state, 'dhuhr', 'qada');
  assert.equal(res.delta, 15);
  state = res.state;
  assert.equal(calculateDailyScore(state.today).score, 15);
});

test('boss fights use tiered points (+40, +20, +10) and side quests award +5', () => {
  let state = createDefaultState();

  assert.equal(getBossPoints(0), 40);
  assert.equal(getBossPoints(1), 20);
  assert.equal(getBossPoints(2), 10);

  // Empty boss slot cannot be completed
  const emptyBossRes = toggleBossComplete(state, 0);
  assert.equal(emptyBossRes.error, 'EMPTY_TITLE');
  assert.equal(emptyBossRes.delta, 0);

  state = updateBossTitle(state, 0, 'المهمة الأولى');
  state = updateBossTitle(state, 1, 'المهمة الثانية');
  state = updateBossTitle(state, 2, 'المهمة الثالثة');

  let r1 = toggleBossComplete(state, 0);
  assert.equal(r1.delta, 40);
  state = r1.state;

  let r2 = toggleBossComplete(state, 1);
  assert.equal(r2.delta, 20);
  state = r2.state;

  let r3 = toggleBossComplete(state, 2);
  assert.equal(r3.delta, 10);
  state = r3.state;

  // Side quests award +5
  state = addSideQuest(state, 'مهمة سريعة 1');
  state = addSideQuest(state, 'مهمة سريعة 2');
  const q1 = state.today.sideQuests[0].id;
  const q2 = state.today.sideQuests[1].id;
  let sqRes = toggleSideQuest(state, q1);
  assert.equal(sqRes.delta, 5);
  state = toggleSideQuest(sqRes.state, q2).state;

  const { score, bossesDefeated, breakdown } = calculateDailyScore(state.today);
  assert.equal(breakdown.bosses, 70);
  assert.equal(breakdown.sideQuests, 10);
  assert.equal(bossesDefeated, 3);
  assert.equal(score, 80);

  state = removeSideQuest(state, q1);
  assert.equal(calculateDailyScore(state.today).score, 75);
});

test('athkar, quran, and resilience shield integrate with total score', () => {
  let state = createDefaultState();

  state = toggleAthkar(state, 'morning').state; // +15
  state = toggleAthkar(state, 'witr').state; // +15
  state = setQuranPages(state, 10);
  state = toggleQuranRead(state).state; // +25
  state = adjustQuranRepetition(state, 5);
  state = toggleQuranMemo(state).state; // +30
  state = toggleResilienceShield(state).state; // +25

  assert.equal(calculateDailyScore(state.today).score, 15 + 15 + 25 + 30 + 25);
});

test('next prayer countdown and AlAdhan timings parser work accurately', () => {
  const parsed = parseAlAdhanTimings({
    Fajr: '05:08 (EET)',
    Dhuhr: '11:55 (EET)',
    Asr: '14:43 (EET)',
    Maghrib: '17:04 (EET)',
    Isha: '18:27 (EET)'
  });

  assert.deepEqual(parsed, {
    fajr: '05:08',
    dhuhr: '11:55',
    asr: '14:43',
    maghrib: '17:04',
    isha: '18:27'
  });

  assert.equal(formatTime12hArabic('14:43'), '02:43 م');
  assert.equal(formatTime12hArabic('05:08'), '05:08 ص');

  // At 13:10:00 -> next prayer is Asr (14:43), 1h 33m 00s remaining
  const midDay = new Date(2026, 11, 3, 13, 10, 0);
  const nextAsr = getNextPrayerInfo(parsed, midDay);
  assert.equal(nextAsr.id, 'asr');
  assert.equal(nextAsr.isTomorrow, false);
  assert.equal(nextAsr.hours, 1);
  assert.equal(nextAsr.minutes, 33);
  assert.equal(nextAsr.seconds, 0);
  assert.equal(nextAsr.formattedCountdown, '01:33:00');

  // At 22:08:00 -> all prayers passed, next prayer is tomorrow's Fajr (05:08), 7h 00m 00s remaining
  const night = new Date(2026, 11, 3, 22, 8, 0);
  const nextFajr = getNextPrayerInfo(parsed, night);
  assert.equal(nextFajr.id, 'fajr');
  assert.equal(nextFajr.isTomorrow, true);
  assert.equal(nextFajr.hours, 7);
  assert.equal(nextFajr.minutes, 0);
  assert.equal(nextFajr.formattedCountdown, '07:00:00');
});

test('tug of war math and rank progression behave accurately', () => {
  const neutral = calculateTugOfWar(0);
  assert.equal(neutral.willpowerPercent, 50);
  assert.equal(neutral.enemyPercent, 50);

  const winning = calculateTugOfWar(100);
  assert.equal(winning.willpowerPercent, 75);
  assert.equal(winning.enemyPercent, 25);

  const cappedHigh = calculateTugOfWar(400);
  assert.equal(cappedHigh.willpowerPercent, 100);
  assert.equal(cappedHigh.enemyPercent, 0);

  assert.equal(getRankInfo(0).currentRank.title, 'مقاتل مبتدئ');
  assert.equal(getRankInfo(300).currentRank.title, 'مجاهد');
  assert.equal(getRankInfo(800).currentRank.title, 'فارس');
  assert.equal(getRankInfo(1600).currentRank.title, 'قائد');
  assert.equal(getRankInfo(3500).currentRank.title, 'أسطورة الإرادة');
});

test('endDayAndStartNew applies end-of-day penalties and classifies victory / steadfast / defeat', () => {
  // Scenario A: All 5 prayers in mosque (+150), Quran read+memo (+55), all 3 bosses (+70) -> 0 penalties -> Victory
  let fullDay = createDefaultState(new Date(2026, 11, 3, 10, 0, 0));
  fullDay = updatePrayerTimes(fullDay, { fajr: '05:10' }, { sourceLabel: 'ضبط يدوي' });
  for (const p of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
    fullDay = setPrayerStatus(fullDay, p, 'mosque').state;
  }
  fullDay = toggleQuranRead(fullDay).state;
  fullDay = toggleQuranMemo(fullDay).state;
  fullDay = updateBossTitle(fullDay, 0, 'بوس 1');
  fullDay = updateBossTitle(fullDay, 1, 'بوس 2');
  fullDay = updateBossTitle(fullDay, 2, 'بوس 3');
  fullDay = toggleBossComplete(fullDay, 0).state;
  fullDay = toggleBossComplete(fullDay, 1).state;
  fullDay = toggleBossComplete(fullDay, 2).state;
  fullDay = setDailyNote(fullDay, 'يوم كامل مكتمل');

  const previewClean = previewEndDayOutcome(fullDay);
  assert.equal(previewClean.penalties.totalPenalty, 0);
  assert.equal(previewClean.baseScore, 275);
  assert.equal(previewClean.finalScore, 275);
  assert.equal(previewClean.result, 'victory');

  const { nextState: afterVictory, summary } = endDayAndStartNew(fullDay, new Date(2026, 11, 3, 23, 50, 0));
  assert.equal(summary.result, 'victory');
  assert.equal(summary.score, 275);
  assert.equal(summary.penaltyTotal, 0);
  assert.equal(afterVictory.streak, 1);
  assert.equal(afterVictory.careerBaseXp, 275);
  assert.equal(afterVictory.prayerTimes.fajr, '05:10');

  // Scenario B: Partial day leading to exact 0 after penalties -> Steadfast ('صمود'), streak preserved
  // Let's construct exact 0: 3 prayers in mosque (+90), 2 unlogged prayers (-30), Quran incomplete (-20), 3 incomplete bosses (-35), 1 incomplete quest (-5)
  // 90 - 30 - 20 - 35 - 5 = 0!
  let tieDay = createDefaultState(new Date(2026, 11, 4, 10, 0, 0));
  tieDay.careerBaseXp = afterVictory.careerBaseXp;
  tieDay.streak = afterVictory.streak; // 1
  tieDay = setPrayerStatus(tieDay, 'fajr', 'mosque').state; // +30
  tieDay = setPrayerStatus(tieDay, 'dhuhr', 'mosque').state; // +30
  tieDay = setPrayerStatus(tieDay, 'asr', 'mosque').state; // +30
  tieDay = addSideQuest(tieDay, 'مهمة معلقة'); // -5 penalty when uncompleted

  const tiePreview = previewEndDayOutcome(tieDay);
  assert.equal(tiePreview.baseScore, 90);
  assert.equal(tiePreview.penalties.totalPenalty, -90);
  assert.equal(tiePreview.finalScore, 0);
  assert.equal(tiePreview.result, 'steadfast');
  assert.equal(tiePreview.nextStreak, 1); // Streak preserved on steadfast

  const { nextState: afterSteadfast, summary: tieSummary } = endDayAndStartNew(tieDay, new Date(2026, 11, 4, 23, 55, 0));
  assert.equal(tieSummary.result, 'steadfast');
  assert.equal(afterSteadfast.streak, 1);

  // Scenario C: Empty/neglected day -> Defeat ('هزيمة'), streak resets to 0
  const { nextState: afterDefeat, summary: defeatSummary } = endDayAndStartNew(afterSteadfast, new Date(2026, 11, 5, 23, 55, 0));
  assert.equal(defeatSummary.result, 'defeat');
  assert.equal(defeatSummary.score, 5 * END_DAY_PENALTIES.UNLOGGED_PRAYER + END_DAY_PENALTIES.QURAN_READ + END_DAY_PENALTIES.QURAN_MEMO - 35);
  assert.equal(afterDefeat.streak, 0);
});

test('processMidnightRollover closes previous calendar day automatically at 12:00 AM or on new day open', () => {
  let state = createDefaultState(new Date(2026, 11, 3, 22, 0, 0));
  state = setPrayerStatus(state, 'fajr', 'mosque').state;

  // Still Dec 3 at 23:59:59 -> no rollover
  const sameDay = processMidnightRollover(state, new Date(2026, 11, 3, 23, 59, 59));
  assert.equal(sameDay.rolledOver, false);

  // Crosses 12:00:00 AM to Dec 4 -> automatic rollover with penalties
  const midnight = processMidnightRollover(state, new Date(2026, 11, 4, 0, 0, 0));
  assert.equal(midnight.rolledOver, true);
  assert.equal(midnight.summary.autoEnded, true);
  assert.equal(midnight.summary.isoDate, '2026-12-03');
  assert.equal(midnight.state.today.dateIso, '2026-12-04');
  assert.equal(midnight.state.history.length, 1);
  assert.equal(calculateDailyScore(midnight.state.today).score, 0);
  assert.equal(calculateEndDayPenalties(midnight.state.today).missingPrayers.length, 5);
});

test('syncTodayCalendarDate updates empty day silently and flags stale active day', () => {
  const emptyState = createDefaultState(new Date(2026, 11, 2, 10, 0, 0));
  const syncedEmpty = syncTodayCalendarDate(emptyState, new Date(2026, 11, 3, 9, 0, 0));
  assert.equal(syncedEmpty.hasStaleDay, false);
  assert.equal(syncedEmpty.state.today.dateIso, '2026-12-03');

  const activeOldState = setPrayerStatus(emptyState, 'fajr', 'mosque').state;
  const flagged = syncTodayCalendarDate(activeOldState, new Date(2026, 11, 3, 9, 0, 0));
  assert.equal(flagged.hasStaleDay, true);
  assert.equal(flagged.state.today.dateIso, '2026-12-02');
});

test('normalizeState migrates legacy v1 prayer statuses and sanitizes invalid payloads', () => {
  const sanitized = normalizeState({
    careerBaseXp: -50,
    streak: 'invalid',
    today: {
      prayers: { fajr: 'ontime', dhuhr: 'late', asr: 'missed', maghrib: 'bogus' },
      quran: { readPages: -4 },
      bossFights: [{ title: '', completed: true }]
    }
  });

  assert.equal(sanitized.careerBaseXp, 0);
  assert.equal(sanitized.streak, 0);
  assert.equal(sanitized.today.prayers.fajr, 'mosque');
  assert.equal(sanitized.today.prayers.dhuhr, 'home');
  assert.equal(sanitized.today.prayers.asr, 'qada');
  assert.equal(sanitized.today.prayers.maghrib, null);
  assert.equal(sanitized.today.quran.readPages, 0);
  assert.equal(sanitized.today.bossFights[0].completed, false);
});

test('focus session starts, adjusts duration, and awards Boss points on completion', () => {
  let state = createDefaultState();
  state = updateBossTitle(state, 0, 'مهمة كبرى');
  state = updateBossFirstStep(state, 0, 'افتح الملف واكتب أول سطر');

  // Cannot start a focus session for a slot without a task title
  const blocked = startFocusSession(state, 1, 25, new Date(2026, 11, 3, 9, 0, 0));
  assert.equal(blocked.error, 'EMPTY_TITLE');

  const started = startFocusSession(state, 0, 25, new Date(2026, 11, 3, 9, 0, 0));
  assert.equal(started.error, null);
  state = started.state;
  assert.equal(state.today.focusSession.bossIndex, 0);
  assert.equal(state.today.focusSession.durationMinutes, 25);
  assert.equal(getFocusRemainingMs(state.today.focusSession, new Date(2026, 11, 3, 9, 10, 0)), 15 * 60000);

  // Adjustable duration restarts the timer for the same task
  state = restartFocusSession(state, 45, new Date(2026, 11, 3, 9, 0, 0));
  assert.equal(state.today.focusSession.durationMinutes, 45);

  // Completion awards the tier points immediately and clears the session
  const done = completeFocusSession(state);
  assert.equal(done.delta, 40);
  assert.equal(done.state.today.focusSession, null);
  assert.equal(calculateDailyScore(done.state.today).score, 40);

  // Completing again must not double-award
  const again = completeFocusSession(done.state);
  assert.equal(again.delta, 0);
});

test('normalizeState persists boss first steps + focus session and drops invalid sessions', () => {
  const restored = normalizeState({
    today: {
      bossFights: [{ title: 'مهمة', firstStep: 'خطوة أولى', completed: false }],
      focusSession: { bossIndex: 0, durationMinutes: 25, startedAt: 1000, endsAt: 1501000 }
    }
  });
  assert.equal(restored.today.bossFights[0].firstStep, 'خطوة أولى');
  assert.equal(restored.today.focusSession.bossIndex, 0);
  assert.equal(restored.today.focusSession.durationMinutes, 25);

  // A session pointing at an empty slot is discarded
  const invalid = normalizeState({
    today: {
      bossFights: [{ title: '', completed: false }],
      focusSession: { bossIndex: 2, durationMinutes: 25, startedAt: 5, endsAt: 10 }
    }
  });
  assert.equal(invalid.today.focusSession, null);
});

test('local static server serves core app and PWA assets with 200 OK', async () => {
  const server = createStaticServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    for (const route of ['/', '/css/styles.css', '/js/state.js', '/js/cloud.js', '/js/app.js', '/manifest.json', '/sw.js', '/icons/icon.svg', '/icons/icon-192.png']) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, `Expected 200 for ${route}`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
