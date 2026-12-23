// Audit keseimbangan ekonomi (A-1, A-3, A-4, A-9):
// - A-1: investigasi penyebab pemain pasif selalu bangkrut (biaya dasar vs sewa 1 kamar).
// - A-3: evaluasi sewa aktual vs tagihan + operasional + gaji staf per siklus.
// - A-4: evaluasi harga kasur & modal awal untuk membuka kamar berikutnya.
// - A-9: evaluasi keseimbangan tiap tingkat kesulitan (aktif vs pasif, 365 hari).
// Murni tanpa DOM/Three.js; semua angka dari konstanta & fungsi produksi game.

import type { GameState } from '../../types.ts';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PRESETS,
  type DifficultyId,
} from '../core/difficulty.ts';
import {
  BILLING_CYCLE_DAYS,
  ECONOMY_CONFIG,
  computeBillingCycleBills,
} from '../../data/economyConfig.ts';
import { FURNITURE_CATALOG, computeRoomRent, formatRp, roomHasBed } from '../../data/data.ts';
import { createEmptyFurniture } from '../core/furniture.ts';
import { DAILY_WATER_PER_OCCUPIED_ROOM, computeDailyUtilityBill } from './greenUtilities.ts';
import { computeEffectiveRoomRent } from './roomRent.ts';
import { computeRoomEffectiveRentForState } from './rentUpgrade.ts';
import { getContractCycleDays } from './rentContracts.ts';
import { calculateKosBills } from './kosBills.ts';
import { isBillingDay, kosBillMultiplier } from './dayTick.ts';
import { simulateEconomy } from './economySimulator.ts';

// ── A-1: investigasi penyebab pemain pasif selalu bangkrut ───────────────────

export const PASSIVE_INVESTIGATION_DAYS = 365;
export const PASSIVE_INVESTIGATION_SEED = 20261212;

export interface PassiveDifficultyRow {
  readonly difficulty: DifficultyId;
  readonly label: string;
  readonly startingMoney: number;
  readonly finalMoney: number;
  readonly lowestCash: number;
  readonly recoveredCrises: number;
  readonly bankruptDay: number | null;
}

export type PassiveBankruptcyCause = 'sewa-kurang' | 'biaya-berlebih' | 'arus-kas' | 'seimbang';

export interface PassiveBankruptcyInvestigation {
  readonly days: number;
  readonly seed: number;
  readonly oneRoomRentPerCycle: number;
  readonly billsPerCycle: number;
  readonly dailyOpsPerCycle: number;
  readonly totalCostPerCycle: number;
  readonly netPerCycle: number;
  readonly rows: readonly PassiveDifficultyRow[];
  readonly allBankrupt: boolean;
  readonly anyBankrupt: boolean;
  readonly cause: PassiveBankruptcyCause;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** Tarif minimum kamar berkasur per siklus (setelah tier & batas bawah tarif). */
export function getMinimumBedRoomRentPerCycle(): number {
  const base = computeRoomRent(createEmptyFurniture(true), 'krem', false, undefined, 'A');
  return computeEffectiveRoomRent(base, 1, 0);
}

/** Biaya dasar per siklus untuk 1 kamar terisi tanpa AC pada Normal level 1. */
function computeBaseRoomCostPerCycle(): { bills: number; dailyOps: number; total: number } {
  const raw = computeBillingCycleBills({
    day: BILLING_CYCLE_DAYS + 1,
    occupiedRooms: 1,
    acRooms: 0,
    fanOrTvRooms: 0,
  });
  const bills = Math.round(
    raw.total * kosBillMultiplier(DIFFICULTY_PRESETS.normal.billMultiplier, 1)
  );
  const dailyOps =
    (ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost + DAILY_WATER_PER_OCCUPIED_ROOM) *
    BILLING_CYCLE_DAYS;
  return { bills, dailyOps, total: bills + dailyOps };
}

/**
 * A-1: jalankan pemain pasif (tanpa renovasi/ekspansi) 365 hari di semua kesulitan,
 * lalu bandingkan sewa 1 kamar berkasur dengan biaya dasar per siklus.
 */
export function investigatePassiveBankruptcy(
  seed: number = PASSIVE_INVESTIGATION_SEED
): PassiveBankruptcyInvestigation {
  const oneRoomRentPerCycle = getMinimumBedRoomRentPerCycle();
  const cost = computeBaseRoomCostPerCycle();
  const netPerCycle = oneRoomRentPerCycle - cost.total;

  const rows: PassiveDifficultyRow[] = DIFFICULTY_ORDER.map((difficulty) => {
    const preset = DIFFICULTY_PRESETS[difficulty];
    const res = simulateEconomy({
      difficulty,
      playStyle: 'pasif',
      days: PASSIVE_INVESTIGATION_DAYS,
      seed,
    });
    return {
      difficulty,
      label: preset.label,
      startingMoney: preset.startingMoney,
      finalMoney: res.final.money,
      lowestCash: res.final.lowestCash,
      recoveredCrises: res.final.recoveredCrises,
      bankruptDay: res.final.bankruptcyDay,
    };
  });

  const allBankrupt = rows.every((r) => r.bankruptDay !== null);
  const anyBankrupt = rows.some((r) => r.bankruptDay !== null);
  const worst = rows.reduce((w, r) => (r.finalMoney < w.finalMoney ? r : w), rows[0]);
  const cause: PassiveBankruptcyCause =
    netPerCycle < 0 ? 'biaya-berlebih' : anyBankrupt ? 'arus-kas' : 'seimbang';

  const summary = allBankrupt
    ? `Pasif ${PASSIVE_INVESTIGATION_DAYS} hari bangkrut di semua kesulitan — sewa ${formatRp(oneRoomRentPerCycle)}/siklus vs biaya ${formatRp(cost.total)}/siklus (net ${formatRp(netPerCycle)}).`
    : `Pasif ${PASSIVE_INVESTIGATION_DAYS} hari bertahan di semua kesulitan (akhir terendah ${formatRp(worst.finalMoney)} di ${worst.label}). Satu kamar berkasur ${formatRp(oneRoomRentPerCycle)}/siklus menutup biaya ${formatRp(cost.total)}/siklus → net +${formatRp(netPerCycle)}/siklus.`;

  const advice =
    allBankrupt || anyBankrupt
      ? netPerCycle < 0
        ? `Biaya dasar ${formatRp(cost.bills)} tagihan + ${formatRp(cost.dailyOps)} operasional per ${BILLING_CYCLE_DAYS} hari melebihi sewa 1 kamar — turunkan biaya dasar atau naikkan sewa minimum.`
        : 'Unit economics 1 kamar sudah positif; bangkrut berasal dari arus kas awal/penunggak — jaga bantalan kas & tagih lebih awal.'
      : netPerCycle >= 0
        ? `Penyebab dulu selalu bangkrut sudah ditutup: biaya dasar ${formatRp(cost.bills)} tagihan + ${formatRp(cost.dailyOps)} operasional per ${BILLING_CYCLE_DAYS} hari kini di bawah sewa minimum ${formatRp(oneRoomRentPerCycle)} (net +${formatRp(netPerCycle)}/siklus).`
        : 'Biaya dasar masih di atas sewa 1 kamar — pemain pasif akan kembali bangkrut.';

  return {
    days: PASSIVE_INVESTIGATION_DAYS,
    seed,
    oneRoomRentPerCycle,
    billsPerCycle: cost.bills,
    dailyOpsPerCycle: cost.dailyOps,
    totalCostPerCycle: cost.total,
    netPerCycle,
    rows,
    allBankrupt,
    anyBankrupt,
    cause,
    summary,
    advice,
    key: `pb:${PASSIVE_INVESTIGATION_DAYS}:${seed}:${oneRoomRentPerCycle}:${cost.total}:${netPerCycle}:${rows.map((r) => r.bankruptDay ?? 'x').join(',')}`,
  };
}

// ── A-3: evaluasi sewa vs biaya operasional ──────────────────────────────────

export type RentOpsVerdict = 'kosong' | 'defisit' | 'tipis' | 'sehat';

export interface RentVsOperationalAudit {
  readonly occupiedRooms: number;
  readonly rentPerCycle: number;
  readonly billsPerCycle: number;
  readonly dailyOpsPerCycle: number;
  readonly staffPerCycle: number;
  readonly totalCostPerCycle: number;
  readonly netPerCycle: number;
  readonly marginPct: number;
  readonly verdict: RentOpsVerdict;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

function nextBillingDayFrom(day: number): number {
  for (let offset = 1; offset <= BILLING_CYCLE_DAYS; offset++) {
    if (isBillingDay(day + offset)) return day + offset;
  }
  return day + BILLING_CYCLE_DAYS;
}

/** A-3: sewa efektif kamar terisi vs tagihan + operasional + gaji staf per siklus. */
export function evaluateRentVsOperationalCosts(state: GameState): RentVsOperationalAudit {
  let occupiedRooms = 0;
  let rentPerCycle = 0;
  for (const room of state.rooms) {
    if (!room.tenant) continue;
    occupiedRooms += 1;
    // Bandingkan tarif yang disepakati per 10 hari, bukan harga iklan kamar.
    const { agreedRent, contractType } = room.tenant;
    rentPerCycle += agreedRent && agreedRent > 0
      ? Math.round(agreedRent * BILLING_CYCLE_DAYS / getContractCycleDays(contractType))
      : computeRoomEffectiveRentForState(state, room);
  }

  const billDay = nextBillingDayFrom(state.day);
  const settlement = calculateKosBills(state, billDay);
  const billsPerCycle = state.testMode ? 0 : (settlement.bills?.total ?? 0);
  const staffPerCycle = state.testMode ? 0 : settlement.totalStaffDue;
  const dailyOpsPerCycle = state.testMode
    ? 0
    : Math.round(
        (ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost + computeDailyUtilityBill(state).total) *
          BILLING_CYCLE_DAYS
      );
  const totalCostPerCycle = billsPerCycle + dailyOpsPerCycle + staffPerCycle;
  const netPerCycle = rentPerCycle - totalCostPerCycle;
  const marginPct = rentPerCycle > 0 ? Math.round((netPerCycle / rentPerCycle) * 1000) / 10 : 0;

  const verdict: RentOpsVerdict =
    rentPerCycle <= 0
      ? 'kosong'
      : netPerCycle < 0
        ? 'defisit'
        : marginPct < 20
          ? 'tipis'
          : 'sehat';

  const summary =
    occupiedRooms === 0
      ? `Belum ada kamar terisi — biaya ${formatRp(totalCostPerCycle)}/siklus (tagihan ${formatRp(billsPerCycle)} + operasional ${formatRp(dailyOpsPerCycle)}).`
      : `Sewa ${occupiedRooms} kamar ${formatRp(rentPerCycle)}/siklus vs biaya ${formatRp(totalCostPerCycle)} (tagihan ${formatRp(billsPerCycle)} + operasional ${formatRp(dailyOpsPerCycle)}${staffPerCycle > 0 ? ` + gaji staf ${formatRp(staffPerCycle)}` : ''}) → net ${netPerCycle >= 0 ? '+' : '−'}${formatRp(Math.abs(netPerCycle))} (${marginPct}%).`;

  const advice =
    verdict === 'kosong'
      ? 'Isi kamar dulu (kasur + penghuni) supaya sewa masuk; tagihan & operasional tetap jalan walau kosong.'
      : verdict === 'defisit'
        ? `Biaya melebihi sewa ${formatRp(Math.abs(netPerCycle))}/siklus — naikkan tarif lewat furnitur/renovasi, pasang Panel Surya/Filter Tandon, atau kurangi AC & staf.`
        : verdict === 'tipis'
          ? `Margin ${marginPct}% masih tipis — sisihkan bantalan kas minimal 1 siklus biaya (${formatRp(totalCostPerCycle)}) sebelum belanja besar.`
          : `Margin ${marginPct}% sehat — sewa menutup tagihan, operasional, & gaji; sisa ${formatRp(netPerCycle)}/siklus bisa untuk renovasi/ekspansi.`;

  return {
    occupiedRooms,
    rentPerCycle,
    billsPerCycle,
    dailyOpsPerCycle,
    staffPerCycle,
    totalCostPerCycle,
    netPerCycle,
    marginPct,
    verdict,
    summary,
    advice,
    key: `rentops:${state.day}:${occupiedRooms}:${rentPerCycle}:${totalCostPerCycle}:${verdict}`,
  };
}

// ── A-4: evaluasi harga kasur & modal buka kamar berikutnya ──────────────────

export type NextRoomVerdict = 'aman' | 'ketat' | 'tunggu_penghuni' | 'penuh';

export interface NextRoomDifficultyRow {
  readonly difficulty: DifficultyId;
  readonly label: string;
  readonly startingMoney: number;
  readonly cashLeftAfterBed: number;
  readonly cyclesToAfford: number;
  readonly verdict: NextRoomVerdict;
}

export interface NextRoomCostEvaluation {
  readonly bedPrice: number;
  readonly oneRoomRentPerCycle: number;
  readonly expectedRoomRentPerCycle: number;
  readonly rows: readonly NextRoomDifficultyRow[];
  readonly roomsWithoutBed: number;
  readonly canOpenNextNow: boolean;
  readonly cyclesToOpenNext: number;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** A-4: harga kasur & modal awal tiap kesulitan untuk membuka kamar berikutnya. */
export function evaluateNextRoomCost(state: GameState): NextRoomCostEvaluation {
  const bedPrice = FURNITURE_CATALOG.find((f) => f.id === 'kasur')?.price ?? 0;
  const oneRoomRentPerCycle = getMinimumBedRoomRentPerCycle();
  const expectedRoomRentPerCycle = computeRoomEffectiveRentForState(state, {
    id: 101,
    block: 'A',
    furniture: createEmptyFurniture(true),
    wallPaint: 'krem',
  });

  const rows: NextRoomDifficultyRow[] = DIFFICULTY_ORDER.map((difficulty) => {
    const preset = DIFFICULTY_PRESETS[difficulty];
    const startingMoney = preset.startingMoney;
    const cashLeftAfterBed = startingMoney - bedPrice;
    const cyclesToAfford =
      cashLeftAfterBed >= 0
        ? 0
        : Math.ceil(-cashLeftAfterBed / Math.max(1, oneRoomRentPerCycle));
    const verdict: NextRoomVerdict =
      cashLeftAfterBed >= oneRoomRentPerCycle
        ? 'aman'
        : cashLeftAfterBed >= 0
          ? 'ketat'
          : 'tunggu_penghuni';
    return {
      difficulty,
      label: preset.label,
      startingMoney,
      cashLeftAfterBed,
      cyclesToAfford,
      verdict,
    };
  });

  let roomsWithoutBed = 0;
  for (const room of state.rooms) {
    if (!roomHasBed(room)) roomsWithoutBed += 1;
  }
  const canOpenNextNow =
    roomsWithoutBed > 0 && (state.testMode || state.money >= bedPrice);
  const liveRent = Math.max(1, expectedRoomRentPerCycle);
  const cyclesToOpenNext =
    roomsWithoutBed === 0 || canOpenNextNow
      ? 0
      : Math.ceil(Math.max(0, bedPrice - state.money) / liveRent);

  const summary = `Buka kamar berikutnya butuh ${formatRp(bedPrice)} (kasur). Sisa modal awal setelah kasur: ${rows
    .map((r) => `${r.label} ${formatRp(r.cashLeftAfterBed)}`)
    .join(' · ')}. Kamar tanpa kasur: ${roomsWithoutBed}.`;

  const advice =
    roomsWithoutBed === 0
      ? 'Semua kamar sudah berkasur — tambah kamar lewat ekspansi (Lantai 2 / Blok B) atau naikkan kualitas kamar.'
      : canOpenNextNow
        ? `Kas ${formatRp(state.money)} cukup untuk kasur ${formatRp(bedPrice)} — buka kamar berikutnya sekarang (sisa ${formatRp(state.money - bedPrice)}).`
        : `Kas ${formatRp(state.money)} kurang ${formatRp(Math.max(0, bedPrice - state.money))} untuk kasur — tunggu ±${cyclesToOpenNext} siklus sewa (${formatRp(liveRent)}/siklus) atau jual furnitur/cicil renovasi.`;

  return {
    bedPrice,
    oneRoomRentPerCycle,
    expectedRoomRentPerCycle,
    rows,
    roomsWithoutBed,
    canOpenNextNow,
    cyclesToOpenNext,
    summary,
    advice,
    key: `nextroom:${state.day}:${state.money}:${bedPrice}:${roomsWithoutBed}:${canOpenNextNow ? 1 : 0}:${cyclesToOpenNext}`,
  };
}

// ── A-9: evaluasi keseimbangan tingkat kesulitan ─────────────────────────────

export const DIFFICULTY_BALANCE_DAYS = 365;
export const DIFFICULTY_BALANCE_SEED = 20261212;

export type DifficultyRowVerdict = 'sehat' | 'rawan' | 'bangkrut';
export type DifficultyBalanceVerdict = 'seimbang' | 'perlu_penyesuaian';

export interface DifficultyBalanceRow {
  readonly difficulty: DifficultyId;
  readonly label: string;
  readonly startingMoney: number;
  readonly day365ActiveMoney: number;
  readonly activeBankruptDay: number | null;
  readonly day365PassiveMoney: number;
  readonly passiveBankruptDay: number | null;
  readonly expansionsBuilt: number;
  readonly verdict: DifficultyRowVerdict;
}

export interface DifficultyBalanceReport {
  readonly days: number;
  readonly seed: number;
  readonly rows: readonly DifficultyBalanceRow[];
  readonly ordered: boolean;
  readonly allActiveSurvive: boolean;
  readonly allPassiveSurvive: boolean;
  readonly verdict: DifficultyBalanceVerdict;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** A-9: bandingkan hasil 365 hari tiap kesulitan (gaya agresif vs pasif). */
export function evaluateDifficultyBalance(
  seed: number = DIFFICULTY_BALANCE_SEED
): DifficultyBalanceReport {
  const rows: DifficultyBalanceRow[] = DIFFICULTY_ORDER.map((difficulty) => {
    const preset = DIFFICULTY_PRESETS[difficulty];
    const active = simulateEconomy({
      difficulty,
      playStyle: 'agresif',
      days: DIFFICULTY_BALANCE_DAYS,
      seed,
    });
    const passive = simulateEconomy({
      difficulty,
      playStyle: 'pasif',
      days: DIFFICULTY_BALANCE_DAYS,
      seed,
    });
    const verdict: DifficultyRowVerdict =
      active.final.bankruptcyDay !== null
        ? 'bangkrut'
        : active.final.money < preset.startingMoney
          ? 'rawan'
          : 'sehat';
    return {
      difficulty,
      label: preset.label,
      startingMoney: preset.startingMoney,
      day365ActiveMoney: active.final.money,
      activeBankruptDay: active.final.bankruptcyDay,
      day365PassiveMoney: passive.final.money,
      passiveBankruptDay: passive.final.bankruptcyDay,
      expansionsBuilt: active.final.expansionsBuilt,
      verdict,
    };
  });

  let ordered = rows.length > 1;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i - 1].day365ActiveMoney <= rows[i].day365ActiveMoney) ordered = false;
  }
  const allActiveSurvive = rows.every((r) => r.activeBankruptDay === null);
  const allPassiveSurvive = rows.every((r) => r.passiveBankruptDay === null);
  const verdict: DifficultyBalanceVerdict =
    allActiveSurvive && ordered ? 'seimbang' : 'perlu_penyesuaian';

  const summary = rows
    .map(
      (r) =>
        `${r.label}: aktif ${formatRp(r.day365ActiveMoney)}${r.activeBankruptDay !== null ? ` (bangkrut H-${r.activeBankruptDay})` : ''} · pasif ${formatRp(r.day365PassiveMoney)}${r.passiveBankruptDay !== null ? ` (bangkrut H-${r.passiveBankruptDay})` : ''}`
    )
    .join(' | ');
  const advice =
    verdict === 'seimbang'
      ? 'Urutan kesulitan sehat: Santai > Normal > Ketat untuk pemain aktif, dan pemain pasif bertahan di semua tingkat. Tidak perlu penyesuaian angka.'
      : `Perlu penyesuaian: ${allActiveSurvive ? '' : 'ada pemain aktif yang bangkrut; '}${ordered ? '' : 'urutan Santai > Normal > Ketat tidak terpenuhi; '}periksa modal awal / pengali tagihan.`;

  return {
    days: DIFFICULTY_BALANCE_DAYS,
    seed,
    rows,
    ordered,
    allActiveSurvive,
    allPassiveSurvive,
    verdict,
    summary,
    advice,
    key: `diffbal:${DIFFICULTY_BALANCE_DAYS}:${seed}:${rows.map((r) => `${r.difficulty}=${r.day365ActiveMoney}/${r.day365PassiveMoney}`).join(',')}:${verdict}`,
  };
}
