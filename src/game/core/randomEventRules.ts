// Aturan Random Event & Dunia (P4-39..P4-45):
// - P4-39: peluang WiFi rusak 30%/hari (12% bila WiFi Pro) saat memenuhi syarat.
// - P4-40: peluang lampu/fasilitas kamar rusak 20%/hari saat memenuhi syarat.
// - P4-41: batas penumpukan event negatif dalam satu hari (maks 2).
// - P4-42: masa jeda kerusakan berulang setelah diperbaiki (WiFi & lampu 2 hari).
// - P4-43: keseimbangan frekuensi event positif vs negatif (jendela 7 hari).
// - P4-44: peluang, dampak biaya, & hadiah event acak mengikuti tingkat kesulitan.
// - P4-45: evaluasi variasi aktivitas & event musiman (mingguan, festival, dilema).
// Modul murni tanpa akses DOM/Three.js supaya mudah diuji & dipakai ulang.

import type { GameState, RandomEventTrackerState, StoryProgress } from '../../types.ts';
import { getDifficulty } from './difficulty.ts';
import { isPreventiveMaintenanceActive } from './preventiveMaintenance.ts';
import { DAYS_PER_SEASON } from './seasons.ts';
import {
  getSeasonalFestivalForDay,
  SEASONAL_FESTIVALS,
  WEEKLY_EVENTS,
} from '../../story/events.ts';
import { DILEMMA_CARDS } from '../../story/dilemmas.ts';

export const WIFI_BREAK_BASE_CHANCE = 0.3;
export const WIFI_BREAK_PRO_CHANCE = 0.12;
export const LAMP_BREAK_BASE_CHANCE = 0.2;
export const MAX_NEGATIVE_EVENTS_PER_DAY = 2;
export const WIFI_REPAIR_COOLDOWN_DAYS = 2;
export const LAMP_REPAIR_COOLDOWN_DAYS = 2;
export const BALANCE_WINDOW_DAYS = 7;
export const BALANCE_MIN_EVENTS = 4;
export const BALANCE_NEGATIVE_TOLERANCE = 2;
export const RANDOM_EVENT_HISTORY_DAYS = 14;

export type RandomEventPolarity = 'positive' | 'negative';

function safeDay(day: number): number {
  return Math.max(1, Math.floor(Number.isFinite(day) ? day : 1));
}

function clampChance(value: number): number {
  return Math.max(0, Math.min(0.95, value));
}

function archiveTrackerDay(tracker: RandomEventTrackerState): void {
  if (tracker.negativeCount <= 0 && tracker.positiveCount <= 0) return;
  tracker.history ??= [];
  tracker.history.push({
    day: tracker.day,
    positive: tracker.positiveCount,
    negative: tracker.negativeCount,
  });
  if (tracker.history.length > RANDOM_EVENT_HISTORY_DAYS) {
    tracker.history.splice(0, tracker.history.length - RANDOM_EVENT_HISTORY_DAYS);
  }
}

/** Ambil (atau buat) catatan random event untuk hari ini; hari baru mengarsipkan hitungan kemarin. */
export function ensureRandomEventTracker(sp: StoryProgress, day: number): RandomEventTrackerState {
  const d = safeDay(day);
  if (!sp.randomEvents) {
    sp.randomEvents = { day: d, negativeCount: 0, positiveCount: 0, history: [] };
    return sp.randomEvents;
  }
  const tracker = sp.randomEvents;
  if (d > tracker.day) {
    archiveTrackerDay(tracker);
    tracker.day = d;
    tracker.negativeCount = 0;
    tracker.positiveCount = 0;
  }
  return tracker;
}

function bumpEventCount(tracker: RandomEventTrackerState, polarity: RandomEventPolarity): void {
  if (polarity === 'negative') tracker.negativeCount += 1;
  else tracker.positiveCount += 1;
}

/** Catat satu event acak (positif/negatif) yang benar-benar terjadi hari ini. */
export function recordRandomEvent(sp: StoryProgress, day: number, polarity: RandomEventPolarity): void {
  bumpEventCount(ensureRandomEventTracker(sp, day), polarity);
}

/** Catat WiFi putus karena event acak (P4-39 + P4-42). */
export function recordWifiBreak(sp: StoryProgress, day: number): void {
  const tracker = ensureRandomEventTracker(sp, day);
  tracker.lastWifiBreakDay = tracker.day;
  bumpEventCount(tracker, 'negative');
}

/** Catat lampu kamar putus karena event acak (P4-40 + P4-42). */
export function recordLampBreak(sp: StoryProgress, day: number, roomId: number): void {
  const tracker = ensureRandomEventTracker(sp, day);
  tracker.brokenLampRoomId = roomId;
  tracker.lastLampBreakDay = tracker.day;
  bumpEventCount(tracker, 'negative');
}

/**
 * Dengarkan perbaikan yang sudah dilakukan pemain/sewa:
 * - WiFi terlihat menyala lagi setelah putus → catat hari perbaikan.
 * - Lampu kamar yang putus karena event acak sudah tidak putus → catat hari perbaikan.
 * Dipanggil pagi sebelum undian kerusakan baru (P4-42).
 */
export function syncRepairCooldowns(
  state: Pick<GameState, 'day' | 'wifiBroken' | 'rooms'>,
  sp: StoryProgress
): void {
  const tracker = sp.randomEvents;
  if (!tracker) return;
  const day = safeDay(state.day);
  if (
    tracker.lastWifiBreakDay != null &&
    !state.wifiBroken &&
    (tracker.lastWifiFixDay ?? 0) < tracker.lastWifiBreakDay
  ) {
    tracker.lastWifiFixDay = day;
  }
  if (tracker.brokenLampRoomId != null) {
    const room = state.rooms.find((r) => r.id === tracker.brokenLampRoomId);
    if (!room || !room.lampBroken) {
      tracker.lastLampFixDay = day;
      tracker.brokenLampRoomId = undefined;
    }
  }
}

/** Sisa hari masa jeda kerusakan berulang setelah diperbaiki (0 bila sudah boleh rusak lagi). */
export function getBreakRepairCooldownDaysLeft(
  sp: StoryProgress,
  day: number,
  kind: 'wifi' | 'lamp'
): number {
  const tracker = sp.randomEvents;
  if (!tracker) return 0;
  const breakDay = kind === 'wifi' ? tracker.lastWifiBreakDay : tracker.lastLampBreakDay;
  const fixDay = kind === 'wifi' ? tracker.lastWifiFixDay : tracker.lastLampFixDay;
  if (breakDay == null || fixDay == null || fixDay < breakDay) return 0;
  const cooldown = kind === 'wifi' ? WIFI_REPAIR_COOLDOWN_DAYS : LAMP_REPAIR_COOLDOWN_DAYS;
  return Math.max(0, cooldown - Math.max(0, safeDay(day) - fixDay));
}

export interface DifficultyEventScales {
  readonly chance: number;
  readonly impact: number;
  readonly reward: number;
}

/** P4-44: pengali peluang negatif, dampak biaya negatif, & hadiah positif sesuai tingkat kesulitan. */
export function getDifficultyEventScales(state: Pick<GameState, 'difficulty'>): DifficultyEventScales {
  const preset = getDifficulty(state);
  return {
    chance: preset.negativeEventChanceMultiplier,
    impact: preset.negativeEventImpactMultiplier,
    reward: preset.positiveEventRewardMultiplier,
  };
}

/** Keterangan singkat pengali event acak untuk kesulitan non-Normal (teks polos, aman untuk UI). */
export function describeDifficultyEventModifiers(state: Pick<GameState, 'difficulty'>): string {
  const preset = getDifficulty(state);
  if (preset.id === 'normal') return '';
  const fmt = (n: number) => String(n).replace('.', ',');
  return `Kesulitan ${preset.label}: peluang negatif ×${fmt(preset.negativeEventChanceMultiplier)}, biaya negatif ×${fmt(preset.negativeEventImpactMultiplier)}, hadiah positif ×${fmt(preset.positiveEventRewardMultiplier)}`;
}

/** P4-44: sesuaikan uang event acak — biaya negatif membesar di Ketat, hadiah positif membesar di Santai. */
export function scaleRandomEventMoney(amount: number, state: Pick<GameState, 'difficulty'>): number {
  if (!Number.isFinite(amount) || amount === 0) return 0;
  const scales = getDifficultyEventScales(state);
  const scaled = amount * (amount > 0 ? scales.reward : scales.impact);
  const rounded = Math.round(Math.abs(scaled) / 1_000) * 1_000;
  if (rounded === 0) return Math.sign(scaled) * 1_000;
  return Math.sign(scaled) * rounded;
}

/** P4-44: sesuaikan delta rating/reputasi/kepuasan event acak sesuai tingkat kesulitan. */
export function scaleRandomEventDelta(delta: number, state: Pick<GameState, 'difficulty'>): number {
  if (!Number.isFinite(delta) || delta === 0) return 0;
  const scales = getDifficultyEventScales(state);
  const factor = delta > 0 ? scales.reward : scales.impact;
  const rounded = Math.round(Math.abs(delta * factor) * 100) / 100;
  return Math.sign(delta) * rounded;
}

/** P4-44: sesuaikan biaya insiden (tetap dibulatkan 5.000 & minimal Rp 30.000 seperti aturan lama). */
export function scaleIncidentCost(
  baseCost: number,
  state: Pick<GameState, 'difficulty'>,
  earlyChapterScale = 1
): number {
  const factor = getDifficultyEventScales(state).impact;
  const raw = baseCost * earlyChapterScale * factor;
  return Math.max(30_000, Math.round(raw / 5_000) * 5_000);
}

type RandomEventChanceState = Pick<
  GameState,
  'rooms' | 'wifiBroken' | 'upgrades' | 'difficulty' | 'day' | 'staffHired' | 'staffStrikeDays' | 'risk'
>;

/** P4-39: peluang WiFi rusak pagi ini (0 bila tidak memenuhi syarat, jeda, atau sudah rusak). */
export function getWifiBreakChance(state: RandomEventChanceState, sp?: StoryProgress): number {
  if (state.wifiBroken) return 0;
  if (!state.rooms.some((r) => r.tenant)) return 0;
  if (isPreventiveMaintenanceActive(state)) return 0;
  if (sp && getBreakRepairCooldownDaysLeft(sp, state.day, 'wifi') > 0) return 0;
  const base = state.upgrades.wifi_pro ? WIFI_BREAK_PRO_CHANCE : WIFI_BREAK_BASE_CHANCE;
  return clampChance(base * getDifficultyEventScales(state).chance);
}

/** P4-40: peluang lampu kamar rusak pagi ini (0 bila tidak memenuhi syarat, jeda, atau tak ada lampu menyala). */
export function getLampBreakChance(state: RandomEventChanceState, sp?: StoryProgress): number {
  if (isPreventiveMaintenanceActive(state)) return 0;
  if (!state.rooms.some((r) => !r.lampBroken)) return 0;
  if (sp && getBreakRepairCooldownDaysLeft(sp, state.day, 'lamp') > 0) return 0;
  return clampChance(LAMP_BREAK_BASE_CHANCE * getDifficultyEventScales(state).chance);
}

export interface RandomEventBalanceReport {
  readonly windowDays: number;
  readonly positive: number;
  readonly negative: number;
  readonly verdict: 'belum_ada_data' | 'seimbang' | 'negatif_dominan' | 'positif_dominan';
  readonly summary: string;
}

/** Jumlah event positif & negatif dalam jendela keseimbangan (termasuk hari ini). */
export function getRecentRandomEventCounts(
  sp: StoryProgress,
  day: number
): { positive: number; negative: number } {
  const d = safeDay(day);
  const tracker = sp.randomEvents;
  if (!tracker) return { positive: 0, negative: 0 };
  let positive = 0;
  let negative = 0;
  for (const h of tracker.history ?? []) {
    if (h.day <= d && d - h.day < BALANCE_WINDOW_DAYS) {
      positive += h.positive;
      negative += h.negative;
    }
  }
  if (tracker.day <= d && d - tracker.day < BALANCE_WINDOW_DAYS) {
    positive += tracker.positiveCount;
    negative += tracker.negativeCount;
  }
  return { positive, negative };
}

/** P4-43: evaluasi keseimbangan frekuensi event positif vs negatif dalam 7 hari terakhir. */
export function evaluateRandomEventBalance(sp: StoryProgress, day: number): RandomEventBalanceReport {
  const { positive, negative } = getRecentRandomEventCounts(sp, day);
  const total = positive + negative;
  let verdict: RandomEventBalanceReport['verdict'] = 'belum_ada_data';
  if (total > 0) {
    if (negative >= positive + BALANCE_NEGATIVE_TOLERANCE) verdict = 'negatif_dominan';
    else if (positive >= negative + BALANCE_NEGATIVE_TOLERANCE) verdict = 'positif_dominan';
    else verdict = 'seimbang';
  }
  let summary = `Belum ada event acak tercatat dalam ${BALANCE_WINDOW_DAYS} hari terakhir.`;
  if (verdict === 'seimbang') {
    summary = `Event positif (${positive}) & negatif (${negative}) seimbang dalam ${BALANCE_WINDOW_DAYS} hari terakhir.`;
  } else if (verdict === 'negatif_dominan') {
    summary = `Event negatif (${negative}) mendominasi positif (${positive}) dalam ${BALANCE_WINDOW_DAYS} hari terakhir.`;
  } else if (verdict === 'positif_dominan') {
    summary = `Event positif (${positive}) lebih banyak dari negatif (${negative}) dalam ${BALANCE_WINDOW_DAYS} hari terakhir.`;
  }
  return { windowDays: BALANCE_WINDOW_DAYS, positive, negative, verdict, summary };
}

export interface NegativeEventBudgetVerdict {
  readonly usedToday: number;
  readonly capPerDay: number;
  readonly remainingToday: number;
  readonly balance: RandomEventBalanceReport;
  readonly allowed: boolean;
  readonly blockedBy: 'batas_harian' | 'keseimbangan' | null;
  readonly advice: string;
}

/** P4-41 + P4-43: bolehkah event negatif acak berikutnya dipicu hari ini? */
export function evaluateNegativeEventBudget(sp: StoryProgress, day: number): NegativeEventBudgetVerdict {
  const d = safeDay(day);
  const tracker = sp.randomEvents;
  const usedToday = tracker && tracker.day === d ? tracker.negativeCount : 0;
  const remainingToday = Math.max(0, MAX_NEGATIVE_EVENTS_PER_DAY - usedToday);
  const balance = evaluateRandomEventBalance(sp, d);
  const totalRecent = balance.positive + balance.negative;
  let blockedBy: NegativeEventBudgetVerdict['blockedBy'] = null;
  if (usedToday >= MAX_NEGATIVE_EVENTS_PER_DAY) {
    blockedBy = 'batas_harian';
  } else if (
    totalRecent >= BALANCE_MIN_EVENTS &&
    balance.negative >= balance.positive + BALANCE_NEGATIVE_TOLERANCE
  ) {
    blockedBy = 'keseimbangan';
  }
  const advice =
    blockedBy === 'batas_harian'
      ? `Event negatif hari ini sudah ${usedToday}/${MAX_NEGATIVE_EVENTS_PER_DAY} — tahan dulu sampai besok.`
      : blockedBy === 'keseimbangan'
        ? `${BALANCE_WINDOW_DAYS} hari terakhir event negatif (${balance.negative}) lebih dominan dari positif (${balance.positive}) — utamakan event positif dulu.`
        : `Masih ada ruang ${remainingToday} event negatif hari ini.`;
  return {
    usedToday,
    capPerDay: MAX_NEGATIVE_EVENTS_PER_DAY,
    remainingToday,
    balance,
    allowed: blockedBy === null,
    blockedBy,
    advice,
  };
}

/** P4-41: true bila event negatif acak masih boleh dipicu (belum kena batas harian/keseimbangan). */
export function canTriggerNegativeEvent(sp: StoryProgress, day: number): boolean {
  return evaluateNegativeEventBudget(sp, day).allowed;
}

export interface RandomEventVarietyReport {
  readonly weeklyTotal: number;
  readonly weeklySeen: number;
  readonly seasonalTotal: number;
  readonly seasonalSeen: number;
  readonly dilemmaTotal: number;
  readonly dilemmaAvailable: number;
  readonly dilemmaCompleted: number;
  readonly activities: readonly string[];
  readonly nextFestivalInDays: number | null;
  readonly nextFestivalTitle: string | null;
  readonly verdict: 'bervariasi' | 'cukup' | 'kurang_variasi';
  readonly summary: string;
  readonly advice: string;
}

type VarietyState = Pick<
  GameState,
  'day' | 'sideBusiness' | 'leftLotGarden' | 'leftLotFishing' | 'laundry'
>;

/** P4-45: evaluasi variasi aktivitas, event mingguan, festival musiman, & dilema yang sudah dijalani. */
export function evaluateRandomEventVariety(
  state: VarietyState,
  sp: StoryProgress
): RandomEventVarietyReport {
  const day = safeDay(state.day);
  const weeklyIds = new Set<string>(WEEKLY_EVENTS.map((e) => e.id));
  const weeklySeenSet = new Set<string>(
    (sp.seenWeeklyEvents ?? []).filter((id): id is string => typeof id === 'string' && weeklyIds.has(id))
  );
  const weeklySeen = weeklySeenSet.size;
  const weeklyTotal = WEEKLY_EVENTS.length;
  const seasonalKeys = new Set<string>(
    (sp.seenSeasonalFestivals ?? []).filter((k): k is string => typeof k === 'string')
  );
  const seasonalSeasons = new Set<string>();
  for (const key of seasonalKeys) seasonalSeasons.add(key.split('_')[0]);
  const seasonalSeen = seasonalSeasons.size;
  const seasonalTotal = Object.keys(SEASONAL_FESTIVALS).length;
  const dilemmaTotal = DILEMMA_CARDS.length;
  const dilemmaAvailable = DILEMMA_CARDS.filter((c) => day >= c.minDay).length;
  const dilemmaCompleted = sp.completedDilemmas?.length ?? 0;

  const activities: string[] = [];
  if (state.sideBusiness === 'laundry' || state.laundry) activities.push('Laundry');
  if (state.sideBusiness === 'kios') activities.push('Kios/Warung');
  if (state.leftLotGarden) activities.push('Kebun Lahan Kiri');
  if (state.leftLotFishing) activities.push('Mancing Lahan Kiri');

  let nextFestivalInDays: number | null = null;
  let nextFestivalTitle: string | null = null;
  for (let offset = 0; offset < DAYS_PER_SEASON * 4; offset++) {
    const fest = getSeasonalFestivalForDay(day + offset);
    if (fest) {
      nextFestivalInDays = offset;
      nextFestivalTitle = fest.festival.title;
      break;
    }
  }

  let verdict: RandomEventVarietyReport['verdict'] = 'kurang_variasi';
  if (seasonalSeen >= 1 && (weeklySeen >= 3 || dilemmaCompleted >= 3)) verdict = 'bervariasi';
  else if (weeklySeen >= 1 || seasonalSeen >= 1 || dilemmaCompleted >= 1) verdict = 'cukup';

  const activityLabel = activities.length > 0 ? activities.join(', ') : 'belum ada';
  const summary = `Event mingguan ${weeklySeen}/${weeklyTotal} · Festival musiman ${seasonalSeen}/${seasonalTotal} · Dilema ${dilemmaCompleted}/${dilemmaTotal} (${dilemmaAvailable} terbuka) · Aktivitas: ${activityLabel}`;
  const advice =
    verdict === 'bervariasi'
      ? 'Variasi aktivitas & event sudah bagus — pertahankan rutinitas mingguan dan festival musiman.'
      : verdict === 'cukup'
        ? 'Tambah variasi dengan mencoba event mingguan lain, menyelesaikan dilema, atau buka kebun/mancing/laundry.'
        : 'Mainkan event mingguan tiap 7 hari, festival musiman di hari ke-7 tiap musim, dan selesaikan dilema biar dunia kos tidak monoton.';
  return {
    weeklyTotal,
    weeklySeen,
    seasonalTotal,
    seasonalSeen,
    dilemmaTotal,
    dilemmaAvailable,
    dilemmaCompleted,
    activities,
    nextFestivalInDays,
    nextFestivalTitle,
    verdict,
    summary,
    advice,
  };
}
