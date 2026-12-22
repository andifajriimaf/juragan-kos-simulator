import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState, StoryProgress, TenantData } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import {
  BALANCE_WINDOW_DAYS,
  LAMP_BREAK_BASE_CHANCE,
  MAX_NEGATIVE_EVENTS_PER_DAY,
  WIFI_BREAK_BASE_CHANCE,
  WIFI_BREAK_PRO_CHANCE,
  canTriggerNegativeEvent,
  ensureRandomEventTracker,
  evaluateNegativeEventBudget,
  evaluateRandomEventBalance,
  evaluateRandomEventVariety,
  getBreakRepairCooldownDaysLeft,
  getDifficultyEventScales,
  getLampBreakChance,
  getRecentRandomEventCounts,
  getWifiBreakChance,
  recordLampBreak,
  recordRandomEvent,
  recordWifiBreak,
  scaleIncidentCost,
  scaleRandomEventDelta,
  scaleRandomEventMoney,
  syncRepairCooldowns,
} from '../src/game/core/randomEventRules.ts';
import { renderRandomEventEvalCard } from '../src/ui/phone/randomEventEvalCard.ts';
import { renderBusiness } from '../src/ui/phone/hubViews.ts';

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 'tenant_random_1',
    name: 'Budi Santoso',
    archetype: 'karyawan',
    archetypeLabel: 'Karyawan',
    bio: 'Karyawan kantoran',
    wishSummary: 'Kamar nyaman',
    preferredFurniture: [],
    excuse: 'Lagi nunggu gajian',
    dailyBudget: 600_000,
    hasHijab: false,
    hasCap: false,
    needsAC: false,
    wifiSensitive: false,
    trait: 'rapi',
    lateChance: 0.05,
    messiness: 0.1,
    satisfaction: 85,
    rentStatus: 'paid',
    missedPayments: 0,
    daysStayed: 3,
    nextBillDay: 11,
    agreedRent: 500_000,
    matchScore: 0,
    shirtColor: 0x3b82f6,
    pantsColor: 0x1e293b,
    hairColor: 0x1f2937,
    skinColor: 0xf1c27d,
    ...overrides,
  };
}

function stateWithOccupiedRoom(difficulty: 'santai' | 'normal' | 'ketat' = 'normal'): {
  st: GameState;
  sp: StoryProgress;
} {
  const st = createInitialState(difficulty);
  st.rooms[0].tenant = makeTenant();
  return { st, sp: ensureStoryProgress(st) };
}

test('P4-39: peluang WiFi rusak 30% dasar / 12% WiFi Pro & 0 saat tidak memenuhi syarat', () => {
  const { st, sp } = stateWithOccupiedRoom();
  assert.equal(getWifiBreakChance(st, sp), WIFI_BREAK_BASE_CHANCE);
  st.upgrades.wifi_pro = true;
  assert.equal(getWifiBreakChance(st, sp), WIFI_BREAK_PRO_CHANCE);

  // Tidak memenuhi syarat: belum ada penghuni, WiFi sudah rusak, atau tanpa occupancy.
  st.upgrades.wifi_pro = false;
  st.wifiBroken = true;
  assert.equal(getWifiBreakChance(st, sp), 0);
  st.wifiBroken = false;
  const empty = createInitialState();
  assert.equal(getWifiBreakChance(empty, ensureStoryProgress(empty)), 0);
});

test('P4-39: peluang WiFi rusak mengikuti tingkat kesulitan & Servis Preventif mematikannya', () => {
  const santai = stateWithOccupiedRoom('santai');
  const ketat = stateWithOccupiedRoom('ketat');
  assert.ok(Math.abs(getWifiBreakChance(santai.st, santai.sp) - 0.3 * 0.7) < 1e-9);
  assert.ok(Math.abs(getWifiBreakChance(ketat.st, ketat.sp) - 0.3 * 1.25) < 1e-9);

  ketat.st.staffHired = true;
  ketat.st.risk!.preventiveServiceUntilDay = ketat.st.day + 2;
  assert.equal(getWifiBreakChance(ketat.st, ketat.sp), 0);
  assert.equal(getLampBreakChance(ketat.st, ketat.sp), 0);
});

test('P4-40: peluang lampu kamar rusak 20% saat memenuhi syarat & mengikuti kesulitan', () => {
  const { st, sp } = stateWithOccupiedRoom();
  assert.equal(getLampBreakChance(st, sp), LAMP_BREAK_BASE_CHANCE);
  st.difficulty = 'ketat';
  assert.ok(Math.abs(getLampBreakChance(st, sp) - 0.2 * 1.25) < 1e-9);

  for (const r of st.rooms) r.lampBroken = true;
  assert.equal(getLampBreakChance(st, sp), 0);
});

test('P4-41: event negatif dibatasi per hari & tercatat di tracker', () => {
  const { sp } = stateWithOccupiedRoom();
  assert.equal(canTriggerNegativeEvent(sp, 3), true);
  recordRandomEvent(sp, 3, 'negative');
  assert.equal(canTriggerNegativeEvent(sp, 3), true);
  recordRandomEvent(sp, 3, 'negative');

  const budget = evaluateNegativeEventBudget(sp, 3);
  assert.equal(budget.usedToday, MAX_NEGATIVE_EVENTS_PER_DAY);
  assert.equal(budget.remainingToday, 0);
  assert.equal(budget.allowed, false);
  assert.equal(budget.blockedBy, 'batas_harian');
  assert.match(budget.advice, /batas|ditahan|sudah/i);

  // Hari berikutnya hitungan harian direset dan hari kemarin masuk riwayat.
  recordRandomEvent(sp, 4, 'positive');
  const counts = getRecentRandomEventCounts(sp, 4);
  assert.equal(counts.negative, 2);
  assert.equal(counts.positive, 1);
  assert.equal(evaluateNegativeEventBudget(sp, 4).usedToday, 0);
});

test('P4-42: WiFi & lampu yang baru diperbaiki mendapat masa jeda sebelum bisa rusak lagi', () => {
  const { st, sp } = stateWithOccupiedRoom();
  st.day = 5;
  recordWifiBreak(sp, 5);
  st.wifiBroken = true;
  assert.equal(getWifiBreakChance(st, sp), 0);

  // Hari 6: pemain sudah restart WiFi → tercatat diperbaiki, tidak bisa putus lagi hari 6 & 7.
  st.day = 6;
  st.wifiBroken = false;
  syncRepairCooldowns(st, sp);
  assert.equal(getBreakRepairCooldownDaysLeft(sp, 6, 'wifi'), 2);
  assert.equal(getWifiBreakChance(st, sp), 0);
  assert.equal(getBreakRepairCooldownDaysLeft(sp, 7, 'wifi'), 1);
  assert.equal(getBreakRepairCooldownDaysLeft(sp, 8, 'wifi'), 0);
  st.day = 8;
  assert.equal(getWifiBreakChance(st, sp), WIFI_BREAK_BASE_CHANCE);

  // Lampu kamar yang putus karena event juga kena masa jeda setelah diperbaiki.
  st.day = 5;
  const room = st.rooms[0];
  recordLampBreak(sp, 5, room.id);
  room.lampBroken = true;
  st.day = 6;
  room.lampBroken = false;
  syncRepairCooldowns(st, sp);
  assert.equal(getBreakRepairCooldownDaysLeft(sp, 6, 'lamp'), 2);
  assert.equal(getLampBreakChance(st, sp), 0);
  st.day = 7;
  assert.equal(getLampBreakChance(st, sp), 0);
  st.day = 8;
  assert.equal(getLampBreakChance(st, sp), LAMP_BREAK_BASE_CHANCE);
});

test('P4-43: keseimbangan positif vs negatif memakai jendela 7 hari & menahan negatif berlebih', () => {
  const { sp } = stateWithOccupiedRoom();
  sp.randomEvents = {
    day: 10,
    negativeCount: 0,
    positiveCount: 0,
    history: [
      { day: 1, positive: 0, negative: 9 }, // di luar jendela 7 hari → diabaikan
      { day: 5, positive: 0, negative: 3 },
      { day: 6, positive: 1, negative: 1 },
      { day: 9, positive: 0, negative: 1 },
    ],
  };
  const bal = evaluateRandomEventBalance(sp, 10);
  assert.equal(bal.windowDays, BALANCE_WINDOW_DAYS);
  assert.equal(bal.positive, 1);
  assert.equal(bal.negative, 5);
  assert.equal(bal.verdict, 'negatif_dominan');
  assert.match(bal.summary, /negatif/i);

  const budget = evaluateNegativeEventBudget(sp, 10);
  assert.equal(budget.blockedBy, 'keseimbangan');
  assert.equal(budget.allowed, false);
  assert.equal(canTriggerNegativeEvent(sp, 10), false);

  // Seimbang → negatif masih boleh dipicu.
  sp.randomEvents = {
    day: 10,
    negativeCount: 0,
    positiveCount: 0,
    history: [{ day: 9, positive: 2, negative: 2 }],
  };
  const balanced = evaluateRandomEventBalance(sp, 10);
  assert.equal(balanced.verdict, 'seimbang');
  assert.equal(canTriggerNegativeEvent(sp, 10), true);

  // Positif dominan tidak pernah memblokir negatif.
  sp.randomEvents = {
    day: 10,
    negativeCount: 0,
    positiveCount: 0,
    history: [{ day: 9, positive: 5, negative: 1 }],
  };
  assert.equal(evaluateRandomEventBalance(sp, 10).verdict, 'positif_dominan');
  assert.equal(canTriggerNegativeEvent(sp, 10), true);
});

test('P4-44: pengali kesulitan mengatur peluang, biaya, & hadiah event acak', () => {
  assert.deepEqual(getDifficultyEventScales({ difficulty: 'normal' }), {
    chance: 1,
    impact: 1,
    reward: 1,
  });
  const santai = getDifficultyEventScales({ difficulty: 'santai' });
  const ketat = getDifficultyEventScales({ difficulty: 'ketat' });
  assert.ok(santai.chance < 1 && ketat.chance > 1);
  assert.ok(santai.impact < 1 && ketat.impact > 1);
  assert.ok(santai.reward > 1 && ketat.reward < 1);

  // Biaya negatif & hadiah positif mengikuti tingkat kesulitan.
  assert.equal(scaleRandomEventMoney(-100_000, { difficulty: 'normal' }), -100_000);
  assert.equal(scaleRandomEventMoney(-100_000, { difficulty: 'santai' }), -75_000);
  assert.equal(scaleRandomEventMoney(-100_000, { difficulty: 'ketat' }), -135_000);
  assert.equal(scaleRandomEventMoney(300_000, { difficulty: 'normal' }), 300_000);
  assert.equal(scaleRandomEventMoney(300_000, { difficulty: 'santai' }), 345_000);
  assert.equal(scaleRandomEventMoney(300_000, { difficulty: 'ketat' }), 270_000);
  assert.equal(scaleRandomEventMoney(0, { difficulty: 'ketat' }), 0);

  // Delta rating/reputasi/kepuasan ikut terskala (positif → hadiah, negatif → dampak).
  assert.equal(scaleRandomEventDelta(0.2, { difficulty: 'normal' }), 0.2);
  assert.equal(scaleRandomEventDelta(0.2, { difficulty: 'ketat' }), 0.18);
  assert.equal(scaleRandomEventDelta(-0.1, { difficulty: 'santai' }), -0.08);
  assert.equal(scaleRandomEventDelta(0, { difficulty: 'santai' }), 0);
  assert.equal(scaleRandomEventDelta(0.2, { difficulty: 'normal' }), 0.2);

  // Biaya insiden tetap dibulatkan 5.000 & minimal Rp 30.000, tapi ikut kesulitan.
  assert.equal(scaleIncidentCost(250_000, { difficulty: 'normal' }), 250_000);
  assert.equal(scaleIncidentCost(250_000, { difficulty: 'normal' }, 0.35), 90_000);
  assert.equal(scaleIncidentCost(250_000, { difficulty: 'ketat' }), 340_000);
  assert.equal(scaleIncidentCost(20_000, { difficulty: 'santai' }), 30_000);
});

test('P4-45: evaluasi variasi aktivitas & event musiman', () => {
  const st = createInitialState();
  const sp = ensureStoryProgress(st);
  const fresh = evaluateRandomEventVariety(st, sp);
  assert.equal(fresh.weeklyTotal, 7);
  assert.equal(fresh.seasonalTotal, 4);
  assert.ok(fresh.dilemmaTotal >= 14);
  assert.equal(fresh.weeklySeen, 0);
  assert.equal(fresh.seasonalSeen, 0);
  assert.equal(fresh.verdict, 'kurang_variasi');
  assert.equal(fresh.nextFestivalInDays, 6);
  assert.match(fresh.nextFestivalTitle ?? '', /Festival/);

  sp.seenWeeklyEvents = ['kerja_bakti'];
  sp.seenSeasonalFestivals = ['spring_0'];
  sp.completedDilemmas = ['dilema_1'];
  assert.equal(evaluateRandomEventVariety(st, sp).verdict, 'cukup');

  sp.seenWeeklyEvents = ['kerja_bakti', 'mati_listrik', 'tujuh_belasan'];
  sp.completedDilemmas = ['a', 'b', 'c'];
  const rich = evaluateRandomEventVariety(st, sp);
  assert.equal(rich.verdict, 'bervariasi');
  assert.equal(rich.weeklySeen, 3);
  assert.equal(rich.seasonalSeen, 1);

  st.day = 7;
  st.sideBusiness = 'laundry';
  st.leftLotGarden = undefined;
  const withBiz = evaluateRandomEventVariety(st, ensureStoryProgress(st));
  assert.equal(withBiz.nextFestivalInDays, 0);
  assert.deepEqual(withBiz.activities, ['Laundry']);
});

test('kartu evaluasi random event tampil di HP → Usaha Saya', () => {
  const { st } = stateWithOccupiedRoom('ketat');
  const html = renderRandomEventEvalCard(st);
  assert.match(html, /Evaluasi Random Event & Dunia/);
  assert.match(html, /Peluang WiFi rusak/);
  assert.match(html, /Peluang lampu kamar rusak/);
  assert.match(html, /Batas event negatif harian/);
  assert.match(html, /Keseimbangan 7 hari terakhir/);
  assert.match(html, /Kesulitan Ketat/);
  assert.match(html, /Variasi aktivitas & event musiman/);
  assert.match(html, /Masa jeda|Jeda perbaikan/);

  const businessHtml = renderBusiness(st);
  assert.match(businessHtml, /Evaluasi Random Event & Dunia/);
});

test('ensureRandomEventTracker mengarsipkan hari lama & menjaga riwayat maksimal', () => {
  const { sp } = stateWithOccupiedRoom();
  const tracker = ensureRandomEventTracker(sp, 1);
  recordRandomEvent(sp, 1, 'negative');
  for (let day = 2; day <= 20; day++) {
    ensureRandomEventTracker(sp, day);
  }
  assert.equal(tracker.day, 20);
  assert.equal(tracker.negativeCount, 0);
  assert.ok((tracker.history?.length ?? 0) <= 14);
  assert.equal(tracker.history?.[0].day, 1);
  assert.equal(tracker.history?.[0].negative, 1);
});
