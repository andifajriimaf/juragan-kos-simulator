// Peringatan harian yang dihitung dari state (murni, tanpa DOM):
// - tagihan jatuh tempo besok & proyeksi saldo tidak cukup (UX-89, UX-90)
// - furnitur hampir rusak di bawah 40% (UX-91)
// - penghuni yang dipenuhi syarat akan keluar (UX-92)

import type { GameState, RoomState } from '../../types.ts';
import { FURNITURE_CATALOG } from '../../data/data.ts';
import { formatRp } from '../../data/data.ts';
import { calculateKosBills } from '../economy/kosBills.ts';
import { computeDailyUtilityBill } from '../economy/greenUtilities.ts';
import { isBillingDay, isLoanInterestDay } from '../economy/dayTick.ts';
import { ECONOMY_CONFIG, computeMinInstallment } from '../../data/economyConfig.ts';
import { computeRemainingCycleDue } from '../economy/rentContracts.ts';

/** Ambang kondisi furnitur "hampir rusak" (belum rusak, tapi perlu servis). */
export const FURNITURE_NEAR_BROKEN_CONDITION = 40;
/** Sisa hari minimum sebelum batas nunggak 15 hari untuk peringatan keluar. */
export const LEAVING_WARNING_DAYS = 3;

export interface DueSoonSummary {
  count: number;
  total: number;
  text: string;
}

/** Tagihan sewa yang jatuh tempo hari ini/besok (belum termasuk yang sudah nunggak). */
export function summarizeDueSoonBills(state: GameState): DueSoonSummary | null {
  let today = 0;
  let count = 0;
  let total = 0;
  for (const r of state.rooms) {
    const t = r.tenant;
    if (!t || t.rentStatus === 'late') continue;
    const due = t.nextBillDay;
    if (typeof due !== 'number') continue;
    const delta = due - state.day;
    if (delta < 0 || delta > 1) continue;
    if (delta === 0) today++;
    count++;
    // Pakai sisa setelah cicilan yang sudah masuk agar peringatan tidak melebih-lebihkan tagihan.
    total += computeRemainingCycleDue(t.agreedRent ?? 0, t.partialRentPaid);
  }
  if (count === 0) return null;
  return {
    count,
    total,
    text: `${count} tagihan jatuh tempo ${today === count ? 'hari ini' : today ? 'hari ini dan besok' : 'besok'} (${formatRp(total)})`,
  };
}

export interface CashflowWarning {
  dueTotal: number;
  projectedMoney: number;
  shortfall: number;
  text: string;
}

/** Kebutuhan kas besok, tanpa mengandalkan sewa yang belum diterima. */
export function predictCashShortfall(state: GameState): CashflowWarning | null {
  if (state.testMode) return null;
  const day = state.day + 1;
  let dueTotal = computeDailyUtilityBill(state).total + ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost;
  if (isBillingDay(day)) {
    const cycle = calculateKosBills(state, day);
    dueTotal += (cycle.bills?.total ?? 0) + cycle.totalStaffDue;
    if (state.risk?.loanAutoDebit && state.risk.loanBalance > 0 && isLoanInterestDay(day)) {
      dueTotal += computeMinInstallment(state.risk.loanBalance);
    }
  }
  if (!dueTotal) return null;
  const projected = state.money - dueTotal;
  if (projected >= 0) return null;
  const shortfall = -projected;
  return {
    dueTotal,
    projectedMoney: projected,
    shortfall,
    text: `Estimasi biaya rutin besok ${formatRp(dueTotal)}. Saldo saat ini kurang ${formatRp(shortfall)}.`,
  };
}

export interface NearBrokenFurniture {
  roomIndex: number;
  roomId: number;
  furnitureId: string;
  name: string;
  condition: number;
}

/** Daftar furnitur yang kondisinya di bawah 40% (belum rusak). */
export function findNearBrokenFurniture(state: GameState): NearBrokenFurniture[] {
  const out: NearBrokenFurniture[] = [];
  for (let i = 0; i < state.rooms.length; i++) {
    const r = state.rooms[i];
    const cond = r.furnitureCondition;
    if (!cond) continue;
    for (const fId of Object.keys(cond) as (keyof typeof cond)[]) {
      if (!r.furniture[fId]) continue;
      const value = cond[fId] ?? 100;
      if (value >= FURNITURE_NEAR_BROKEN_CONDITION) continue;
      const spec = FURNITURE_CATALOG.find((f) => f.id === fId);
      out.push({
        roomIndex: i,
        roomId: r.id,
        furnitureId: String(fId),
        name: spec?.name ?? String(fId),
        condition: Math.round(value),
      });
    }
  }
  return out;
}

export interface LeavingForecast {
  roomIndex: number;
  roomId: number;
  tenantName: string;
  reason: string;
  text: string;
}

/** Penghuni yang hampir pasti keluar: nunggak mendekati batas atau janji bayar hari ini. */
export function forecastLeavingTenants(state: GameState): LeavingForecast[] {
  const out: LeavingForecast[] = [];
  const fleeAfter = ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays;
  for (let i = 0; i < state.rooms.length; i++) {
    const r: RoomState = state.rooms[i];
    const t = r.tenant;
    if (!t) continue;
    if (t.rentStatus === 'late') {
      const dueDay = t.nextBillDay ?? state.day;
      const lateDays = Math.max(0, state.day - dueDay);
      const left = Math.max(0, fleeAfter - lateDays);
      if (left <= LEAVING_WARNING_DAYS) {
        out.push({
          roomIndex: i,
          roomId: r.id,
          tenantName: t.name,
          reason: 'nunggak',
          text: `${t.name} (K.${r.id}) nunggak ${lateDays}/${fleeAfter} hari — tinggal ${left} hari lagi sebelum dipersilakan keluar.`,
        });
        continue;
      }
    }
    if (typeof t.politePayDay === 'number' && t.politePayDay === state.day) {
      out.push({
        roomIndex: i,
        roomId: r.id,
        tenantName: t.name,
        reason: 'janji_bayar',
        text: `${t.name} (K.${r.id}) janji bayar hari ini — kalau tidak ditepati, besok dia dipersilakan keluar.`,
      });
      continue;
    }
    if (t.moveOutOnCycleEnd && typeof t.nextBillDay === 'number' && t.nextBillDay - state.day <= LEAVING_WARNING_DAYS) {
      out.push({
        roomIndex: i,
        roomId: r.id,
        tenantName: t.name,
        reason: 'pamit',
        text: `${t.name} (K.${r.id}) akan pamit pindah dalam ${Math.max(0, t.nextBillDay - state.day)} hari — siapkan penghuni baru.`,
      });
    }
  }
  return out;
}
