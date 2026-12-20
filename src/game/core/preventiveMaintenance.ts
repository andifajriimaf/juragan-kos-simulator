// Servis Preventif Mingguan oleh Kang Ujang:
// Biaya ringan untuk mengecek instalasi listrik, plafon, AC, & furnitur kos
// selama 7 hari: memulihkan kondisi furnitur, membetulkan lampu putus,
// memangkas keausan harian (-65%), dan meredam risiko kerusakan mendadak.

import type { GameState } from '../../types.ts';
import { ALL_FURNITURE_TYPES } from './furniture.ts';
import { isStaffOnStrike } from '../economy/staffSalary.ts';
import { ensureStoryProgress } from '../../story/story.ts';

export const PREVENTIVE_SERVICE_DURATION_DAYS = 7;
export const PREVENTIVE_SERVICE_BASE_COST = 45_000;
export const PREVENTIVE_SERVICE_PER_ROOM_COST = 10_000;
export const PREVENTIVE_SERVICE_MAX_COST = 120_000;
export const PREVENTIVE_SERVICE_WEAR_SCALE = 0.35;
export const PREVENTIVE_SERVICE_CONDITION_BOOST = 22;

export interface PreventiveMaintenanceResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly costPaid: number;
  readonly restoredItems: number;
  readonly lampsFixed: number;
  readonly untilDay: number;
}

/** Hitung biaya Servis Preventif Mingguan (skala ringan sesuai kamar terisi, gratis di testMode). */
export function computePreventiveMaintenanceCost(
  state: Pick<GameState, 'rooms' | 'testMode'>
): number {
  if (state.testMode) return 0;
  let occupied = 0;
  for (let i = 0; i < state.rooms.length; i++) {
    if (state.rooms[i].tenant) occupied += 1;
  }
  const raw = PREVENTIVE_SERVICE_BASE_COST + occupied * PREVENTIVE_SERVICE_PER_ROOM_COST;
  return Math.min(PREVENTIVE_SERVICE_MAX_COST, raw);
}

/** True bila perlindungan Servis Preventif Mingguan sedang aktif (Kang Ujang aktif & tidak mogok). */
export function isPreventiveMaintenanceActive(
  state: Pick<GameState, 'day' | 'staffHired' | 'risk' | 'staffStrikeDays'>
): boolean {
  if (!state.staffHired) return false;
  if (isStaffOnStrike(state, 'ujang', state.day)) return false;
  const untilDay = state.risk?.preventiveServiceUntilDay ?? 0;
  return untilDay >= state.day;
}

/** Sisa hari perlindungan Servis Preventif Mingguan (0 bila tidak aktif). */
export function getPreventiveMaintenanceDaysLeft(
  state: Pick<GameState, 'day' | 'staffHired' | 'risk' | 'staffStrikeDays'>
): number {
  if (!isPreventiveMaintenanceActive(state)) return 0;
  const untilDay = state.risk?.preventiveServiceUntilDay ?? 0;
  return Math.max(0, untilDay - state.day);
}

/**
 * Jalankan Servis Preventif Mingguan oleh Kang Ujang:
 * - Memeriksa & menaikkan kondisi semua furnitur terpasang (+22%, maks 100%)
 * - Menghapus risiko kambuh tukang murah (`cheapRepairRiskUntilDay`)
 * - Memperbaiki lampu kamar yang sedang putus
 * - Mengaktifkan perlindungan 7 hari ke depan (keausan -65% & redam kerusakan mendadak)
 */
export function runWeeklyPreventiveMaintenance(state: GameState): PreventiveMaintenanceResult {
  if (!state.staffHired) {
    return {
      ok: false,
      reason: 'Rekrut Kang Ujang dulu di HP → Staf Kos untuk Servis Preventif Mingguan.',
      costPaid: 0,
      restoredItems: 0,
      lampsFixed: 0,
      untilDay: 0,
    };
  }
  if (isStaffOnStrike(state, 'ujang', state.day)) {
    return {
      ok: false,
      reason: 'Kang Ujang sedang mogok — lunasi tunggakan gaji dulu sebelum menjadwalkan servis.',
      costPaid: 0,
      restoredItems: 0,
      lampsFixed: 0,
      untilDay: 0,
    };
  }
  const cost = computePreventiveMaintenanceCost(state);
  if (!state.testMode && state.money < cost) {
    return {
      ok: false,
      reason: `Saldo kurang! Butuh Rp ${cost.toLocaleString('id-ID')} untuk Servis Preventif Mingguan.`,
      costPaid: 0,
      restoredItems: 0,
      lampsFixed: 0,
      untilDay: 0,
    };
  }

  state.money -= cost;
  if (!state.risk) {
    state.risk = { loanBalance: 0 };
  }
  // advanceToNextDay menaikkan state.day sebelum menghitung keausan furnitur & kejutan pagi,
  // jadi untilDay = state.day + 7 mencakup tepat 7 transisi malam (day+1 .. day+7).
  const untilDay = state.day + PREVENTIVE_SERVICE_DURATION_DAYS;
  state.risk.preventiveServiceUntilDay = untilDay;

  let restoredItems = 0;
  let lampsFixed = 0;
  for (let i = 0; i < state.rooms.length; i++) {
    const r = state.rooms[i];
    const hasLampComplaint = Boolean(
      r.tenant?.complaint && !r.tenant.complaint.resolved && r.tenant.complaint.kind === 'mati_lampu'
    );
    if (r.lampBroken || hasLampComplaint) {
      r.lampBroken = false;
      if (hasLampComplaint && r.tenant?.complaint) {
        r.tenant.complaint.resolved = true;
        ensureStoryProgress(state).complaintsResolvedCount += 1;
      }
      lampsFixed += 1;
    }
    if (!r.furnitureCondition) r.furnitureCondition = {};
    for (let j = 0; j < ALL_FURNITURE_TYPES.length; j++) {
      const ft = ALL_FURNITURE_TYPES[j];
      if (!r.furniture[ft]) continue;
      const cur = r.furnitureCondition[ft] ?? 100;
      if (cur < 100) {
        r.furnitureCondition[ft] = Math.min(100, +(cur + PREVENTIVE_SERVICE_CONDITION_BOOST).toFixed(1));
        restoredItems += 1;
      }
      if (r.cheapRepairRiskUntilDay?.[ft]) {
        delete r.cheapRepairRiskUntilDay[ft];
      }
    }
  }

  return {
    ok: true,
    costPaid: cost,
    restoredItems,
    lampsFixed,
    untilDay,
  };
}
