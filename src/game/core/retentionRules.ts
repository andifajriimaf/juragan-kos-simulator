// Retensi D1–D7: Daily Login Streak (7 hari) & Offline Income (kap 8 jam).
// Pure logic tanpa DOM/Three.js, 100% backward-compatible dengan save lama.

import { isLaundryOpen } from './laundryShop.ts';
import type { GameState, RetentionState, TenantData } from '../../types.ts';
import { createDefaultRiskState } from '../save/saveState.ts';
import { applyRatingDelta } from '../../data/economyConfig.ts';
import {
  buildScaledLoginRewardTier,
  type DailyLoginRewardTier,
} from './loginRewardScaling.ts';

export { buildScaledLoginRewardTier, getLoginRewardProgressMultiplier } from './loginRewardScaling.ts';
export type { DailyLoginRewardTier } from './loginRewardScaling.ts';

export const OFFLINE_MIN_MINUTES = 30;
export const OFFLINE_MAX_HOURS = 8;
export const OFFLINE_PER_OCCUPIED_ROOM_PER_HOUR = 12_000;
export const OFFLINE_LAUNDRY_PER_HOUR = 18_000;
/** P4-48: penghuni yang sedang menunggak hanya memberi 50% tarif offline kamarnya. */
export const OFFLINE_LATE_TENANT_RATE_FACTOR = 0.5;

export const DAILY_LOGIN_REWARDS: readonly DailyLoginRewardTier[] = [
  {
    day: 1,
    label: 'Hari 1 · Uang Saku Awal',
    money: 25_000,
    reputationDelta: 0,
    ratingDelta: 0,
    warungSupplies: 0,
    laundrySupplies: 0,
    summary: '+Rp 25.000',
  },
  {
    day: 2,
    label: 'Hari 2 · Sapaan Warga RT 04',
    money: 40_000,
    reputationDelta: 1,
    ratingDelta: 0,
    warungSupplies: 0,
    laundrySupplies: 0,
    summary: '+Rp 40.000 · Reputasi +1',
  },
  {
    day: 3,
    label: 'Hari 3 · Paket Kebun & Deterjen',
    money: 50_000,
    reputationDelta: 0,
    ratingDelta: 0,
    warungSupplies: 0,
    laundrySupplies: 4,
    summary: '+Rp 50.000 · Stok Deterjen +4',
  },
  {
    day: 4,
    label: 'Hari 4 · Semangat Juragan',
    money: 65_000,
    reputationDelta: 2,
    ratingDelta: 0,
    warungSupplies: 0,
    laundrySupplies: 0,
    summary: '+Rp 65.000 · Reputasi +2',
  },
  {
    day: 5,
    label: 'Hari 5 · Bekal Usaha Sampingan',
    money: 80_000,
    reputationDelta: 0,
    ratingDelta: 0,
    warungSupplies: 0,
    laundrySupplies: 5,
    summary: '+Rp 80.000 · Stok Deterjen +5',
  },
  {
    day: 6,
    label: 'Hari 6 · Juragan Teladan',
    money: 100_000,
    reputationDelta: 2,
    ratingDelta: 0,
    warungSupplies: 0,
    laundrySupplies: 0,
    summary: '+Rp 100.000 · Reputasi +2',
  },
  {
    day: 7,
    label: 'Hari 7 · Bonus Mingguan RT 04!',
    money: 150_000,
    reputationDelta: 4,
    ratingDelta: 0.05,
    warungSupplies: 0,
    laundrySupplies: 6,
    summary: '+Rp 150.000 · Reputasi +4 · Rating +0,05★',
  },
];

export interface DailyLoginCheckResult {
  canClaim: boolean;
  todayKey: string;
  nextStreak: number;
  tier: DailyLoginRewardTier;
}

export interface OfflineIncomePreview {
  eligible: boolean;
  elapsedMinutes: number;
  cappedHours: number;
  occupiedRooms: number;
  /** Kamar terisi yang penghuninya bayar lancar (tarif penuh). */
  regularRooms: number;
  /** Kamar terisi yang penghuninya sedang menunggak (tarif 50%). */
  lateRooms: number;
  hasLaundry: boolean;
  /** Tarif offline per jam setelah memperhitungkan kamar menunggak & Laundry. */
  hourlyRate: number;
  amount: number;
}

export interface OfflineHourlyBreakdown {
  readonly occupiedRooms: number;
  readonly regularRooms: number;
  readonly lateRooms: number;
  readonly hasLaundry: boolean;
  readonly regularRoomRate: number;
  readonly lateRoomRate: number;
  readonly laundryRate: number;
  readonly totalRate: number;
}

/** P4-48: penghuni dianggap menunggak bila telat bayar atau punya tunggakan sebelumnya. */
export function isTenantInArrears(tenant: Pick<TenantData, 'rentStatus' | 'missedPayments'>): boolean {
  return tenant.rentStatus === 'late' || tenant.missedPayments > 0;
}

/**
 * P4-46..P4-49/P4-54: rincian tarif offline per jam.
 * - Kamar terisi lancar: Rp 12.000/jam/kamar.
 * - Kamar menunggak: 50% tarif kamar.
 * - Laundry aktif: Rp 18.000/jam.
 * - Warung Pecel sudah dinonaktifkan → tidak ada tarif offline warung.
 */
export function computeOfflineHourlyBreakdown(
  state: Pick<GameState, 'rooms' | 'sideBusiness' | 'laundry'>
): OfflineHourlyBreakdown {
  let regularRooms = 0;
  let lateRooms = 0;
  for (let i = 0; i < state.rooms.length; i++) {
    const tenant = state.rooms[i].tenant;
    if (!tenant) continue;
    if (isTenantInArrears(tenant)) lateRooms += 1;
    else regularRooms += 1;
  }
  const regularRoomRate = regularRooms * OFFLINE_PER_OCCUPIED_ROOM_PER_HOUR;
  const lateRoomRate = Math.round(
    lateRooms * OFFLINE_PER_OCCUPIED_ROOM_PER_HOUR * OFFLINE_LATE_TENANT_RATE_FACTOR
  );
  const hasLaundry = isLaundryOpen(state);
  const laundryRate = hasLaundry ? OFFLINE_LAUNDRY_PER_HOUR : 0;
  return {
    occupiedRooms: regularRooms + lateRooms,
    regularRooms,
    lateRooms,
    hasLaundry,
    regularRoomRate,
    lateRoomRate,
    laundryRate,
    totalRate: regularRoomRate + lateRoomRate + laundryRate,
  };
}

function scaledTierFor(state: GameState, tierDay: number): DailyLoginRewardTier {
  const base = DAILY_LOGIN_REWARDS[Math.max(0, Math.min(DAILY_LOGIN_REWARDS.length - 1, tierDay - 1))];
  return buildScaledLoginRewardTier(base, state);
}

/** Format tanggal lokal YYYY-MM-DD dari timestamp ms. */
export function formatLocalDateKey(nowMs: number): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Selisih hari kalender antara dua kunci tanggal YYYY-MM-DD (dateB - dateA). */
export function diffCalendarDays(dateKeyA: string, dateKeyB: string): number {
  const parse = (k: string): number | null => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  };
  const a = parse(dateKeyA);
  const b = parse(dateKeyB);
  if (a === null || b === null) return 999;
  return Math.round((b - a) / 86_400_000);
}

export function ensureRetentionState(state: GameState): RetentionState {
  if (!state.retention || typeof state.retention !== 'object') {
    state.retention = {};
  }
  return state.retention;
}

/** Perbarui timestamp terakhir aktif saat menyimpan game. */
export function touchLastSeenTimestamp(state: GameState, nowMs = Date.now()): void {
  const r = ensureRetentionState(state);
  if (Number.isFinite(nowMs) && nowMs > 0) {
    r.lastSeenTimestamp = Math.floor(nowMs);
  }
}

/** Cek apakah pemain berhak klaim Daily Login Streak hari ini (berdasarkan tanggal kalender nyata). */
export function checkDailyLoginReward(state: GameState, nowMs = Date.now()): DailyLoginCheckResult {
  const todayKey = formatLocalDateKey(nowMs);
  const r = state.retention;
  const lastDate = r?.lastLoginDate;
  const prevStreak = Math.max(0, Math.min(7, Math.floor(r?.loginStreak ?? 0)));

  if (lastDate === todayKey) {
    const activeDay = Math.max(1, Math.min(7, prevStreak || 1));
    return {
      canClaim: false,
      todayKey,
      nextStreak: activeDay,
      tier: scaledTierFor(state, activeDay),
    };
  }

  let nextStreak = 1;
  if (lastDate) {
    const diff = diffCalendarDays(lastDate, todayKey);
    if (diff === 1) {
      nextStreak = prevStreak >= 7 ? 1 : prevStreak + 1;
    } else if (diff < 0) {
      // Jam perangkat mundur — jangan beri klaim ganda hari yang sama.
      const activeDay = Math.max(1, Math.min(7, prevStreak || 1));
      return {
        canClaim: false,
        todayKey,
        nextStreak: activeDay,
        tier: scaledTierFor(state, activeDay),
      };
    }
  }

  return {
    canClaim: true,
    todayKey,
    nextStreak,
    tier: scaledTierFor(state, nextStreak),
  };
}

/** Klaim hadiah Daily Login Streak (1× per hari kalender). */
export function claimDailyLoginReward(
  state: GameState,
  nowMs = Date.now()
): { claimed: boolean; streak: number; tier: DailyLoginRewardTier } {
  const check = checkDailyLoginReward(state, nowMs);
  if (!check.canClaim) {
    return { claimed: false, streak: check.nextStreak, tier: check.tier };
  }
  const r = ensureRetentionState(state);
  r.lastLoginDate = check.todayKey;
  r.loginStreak = check.nextStreak;

  const tier = check.tier;
  if (tier.money > 0) {
    state.money += tier.money;
    state.totalEarned += tier.money;
  }
  if (tier.reputationDelta > 0) {
    state.reputation = Math.max(0, Math.min(100, (state.reputation ?? 50) + tier.reputationDelta));
  }
  if (tier.ratingDelta > 0) {
    state.rating = applyRatingDelta(state.rating, tier.ratingDelta);
  }
  if (tier.warungSupplies > 0 || tier.laundrySupplies > 0) {
    const risk = state.risk ?? createDefaultRiskState();
    state.risk = risk;
    if (tier.warungSupplies > 0) {
      risk.warungSupplies = (risk.warungSupplies ?? 0) + tier.warungSupplies;
    }
    if (tier.laundrySupplies > 0) {
      risk.laundrySupplies = (risk.laundrySupplies ?? 0) + tier.laundrySupplies;
    }
  }

  return { claimed: true, streak: check.nextStreak, tier };
}

/**
 * Hitung pendapatan pasif ringan saat pemain offline ≥30 menit (maksimal kap 8 jam),
 * berdasarkan kamar terisi (menunggak ×50%) & Laundry aktif. Warung Pecel sudah nonaktif.
 */
export function computeOfflineIncome(state: GameState, nowMs = Date.now()): OfflineIncomePreview {
  const lastSeen = state.retention?.lastSeenTimestamp;
  const bd = computeOfflineHourlyBreakdown(state);
  const hourlyRate = bd.totalRate;

  if (
    !lastSeen ||
    !Number.isFinite(lastSeen) ||
    !Number.isFinite(nowMs) ||
    nowMs <= lastSeen ||
    hourlyRate <= 0
  ) {
    return {
      eligible: false,
      elapsedMinutes: 0,
      cappedHours: 0,
      occupiedRooms: bd.occupiedRooms,
      regularRooms: bd.regularRooms,
      lateRooms: bd.lateRooms,
      hasLaundry: bd.hasLaundry,
      hourlyRate,
      amount: 0,
    };
  }

  const elapsedMinutes = Math.floor((nowMs - lastSeen) / 60_000);
  if (elapsedMinutes < OFFLINE_MIN_MINUTES) {
    return {
      eligible: false,
      elapsedMinutes,
      cappedHours: 0,
      occupiedRooms: bd.occupiedRooms,
      regularRooms: bd.regularRooms,
      lateRooms: bd.lateRooms,
      hasLaundry: bd.hasLaundry,
      hourlyRate,
      amount: 0,
    };
  }

  const cappedHours = Math.min(OFFLINE_MAX_HOURS, elapsedMinutes / 60);
  const rawAmount = Math.round((hourlyRate * cappedHours) / 1_000) * 1_000;
  return {
    eligible: rawAmount > 0,
    elapsedMinutes,
    cappedHours: Math.round(cappedHours * 10) / 10,
    occupiedRooms: bd.occupiedRooms,
    regularRooms: bd.regularRooms,
    lateRooms: bd.lateRooms,
    hasLaundry: bd.hasLaundry,
    hourlyRate,
    amount: rawAmount,
  };
}

/** Klaim pendapatan offline & reset `lastSeenTimestamp` ke sekarang. */
export function claimOfflineIncome(state: GameState, nowMs = Date.now()): OfflineIncomePreview {
  const preview = computeOfflineIncome(state, nowMs);
  touchLastSeenTimestamp(state, nowMs);
  if (!preview.eligible) return preview;
  state.money += preview.amount;
  state.totalEarned += preview.amount;
  return preview;
}
