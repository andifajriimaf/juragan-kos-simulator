// Evaluasi Retensi & Motivasi Bermain (P4-46..P4-49, P4-54):
// - P4-46: evaluasi offline income Rp 12.000 per kamar per jam terhadap sewa.
// - P4-47: evaluasi offline income Laundry Rp 18.000 per jam terhadap laba Laundry.
// - P4-48: evaluasi penghasilan offline dari penghuni yang sedang menunggak (×50%).
// - P4-49: evaluasi batas maksimal offline income 8 jam terhadap keseimbangan ekonomi.
// - P4-54: Warung Pecel sudah nonaktif → tidak ada lagi tarif offline warung.
// Modul murni tanpa DOM/Three.js supaya mudah diuji & dipakai ulang.

import type { GameState } from '../../types.ts';
import {
  formatRp,
  LAUNDRY_CLOSE_HOUR,
  LAUNDRY_OPEN_HOUR,
} from '../../data/data.ts';
import { BILLING_CYCLE_DAYS, ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { isLaundryOpen } from './laundryShop.ts';
import { estimateLaundryDailyProfit } from '../economy/laundryAudit.ts';
import {
  computeOfflineHourlyBreakdown,
  isTenantInArrears,
  OFFLINE_LATE_TENANT_RATE_FACTOR,
  OFFLINE_LAUNDRY_PER_HOUR,
  OFFLINE_MAX_HOURS,
  OFFLINE_PER_OCCUPIED_ROOM_PER_HOUR,
} from './retentionRules.ts';

const HOURS_PER_RENT_CYCLE = BILLING_CYCLE_DAYS * 24;
const OFFLINE_ROOM_RATE_HIGH_RATIO = 2;
const OFFLINE_ROOM_RATE_LOW_RATIO = 0.5;
const OFFLINE_LAUNDRY_RATE_HIGH_RATIO = 4;
const OFFLINE_LAUNDRY_RATE_LOW_RATIO = 0.5;
const OFFLINE_CAP_HIGH_RATIO = 1.5;
const OFFLINE_CAP_LOW_RATIO = 0.4;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function fmtNum(value: number): string {
  return String(value).replace('.', ',');
}

export type OfflineRoomRateVerdict = 'belum_ada_penghuni' | 'tinggi' | 'wajar' | 'rendah';

export interface OfflineRoomRateEval {
  readonly ratePerRoomPerHour: number;
  readonly avgRentPerHour: number;
  readonly ratio: number;
  readonly perDayIncome: number;
  readonly verdict: OfflineRoomRateVerdict;
  readonly summary: string;
  readonly advice: string;
}

/**
 * P4-46: bandingkan Rp 12.000/kamar/jam dengan sewa kamar per jam
 * (sewa kontrak 10 hari = 240 jam). Offline income adalah bonus retensi,
 * bukan pengganti menagih sewa.
 */
export function evaluateOfflineRoomRate(state: GameState): OfflineRoomRateEval {
  const rate = OFFLINE_PER_OCCUPIED_ROOM_PER_HOUR;
  const perDayIncome = rate * OFFLINE_MAX_HOURS;
  let rooms = 0;
  let rentSum = 0;
  for (const room of state.rooms) {
    const tenant = room.tenant;
    if (!tenant) continue;
    rooms += 1;
    rentSum += Math.max(0, tenant.agreedRent ?? 0);
  }
  if (rooms === 0 || rentSum <= 0) {
    return {
      ratePerRoomPerHour: rate,
      avgRentPerHour: 0,
      ratio: 0,
      perDayIncome,
      verdict: 'belum_ada_penghuni',
      summary: `Tarif offline kamar ${formatRp(rate)}/jam/kamar — belum ada kamar terisi untuk dibandingkan dengan sewa.`,
      advice: 'Isi kamar dengan penghuni dulu; evaluasi rasio terhadap sewa akan muncul otomatis.',
    };
  }
  const avgRentPerHour = Math.round(rentSum / rooms / HOURS_PER_RENT_CYCLE);
  const ratio = round2(rate / (rentSum / rooms / HOURS_PER_RENT_CYCLE));
  const verdict: OfflineRoomRateVerdict =
    ratio > OFFLINE_ROOM_RATE_HIGH_RATIO
      ? 'tinggi'
      : ratio >= OFFLINE_ROOM_RATE_LOW_RATIO
        ? 'wajar'
        : 'rendah';
  const summary = `Tarif offline ${formatRp(rate)}/jam/kamar vs rata-rata sewa ${formatRp(avgRentPerHour)}/jam (rasio ${fmtNum(ratio)}×) · 8 jam = ${formatRp(perDayIncome)}/kamar.`;
  const advice =
    verdict === 'tinggi'
      ? `Offline 8 jam ≈ ${fmtNum(ratio)}× sewa per jam — anggap bonus retensi, jangan dijadikan pemasukan utama & tetap tagih sewa tepat waktu.`
      : verdict === 'wajar'
        ? 'Tarif offline seimbang terhadap sewa kamar — aman sebagai bonus retensi harian.'
        : 'Tarif offline terasa kecil terhadap sewa — pertimbangkan menaikkan sedikit atau tambah Laundry aktif.';
  return { ratePerRoomPerHour: rate, avgRentPerHour, ratio, perDayIncome, verdict, summary, advice };
}

export type OfflineLaundryRateVerdict =
  | 'tidak_aktif'
  | 'terlalu_tinggi'
  | 'wajar'
  | 'terlalu_rendah';

export interface OfflineLaundryRateEval {
  readonly active: boolean;
  readonly ratePerHour: number;
  readonly dailyEstimateNet: number;
  readonly avgNetPerHour: number;
  readonly ratio: number;
  readonly verdict: OfflineLaundryRateVerdict;
  readonly summary: string;
  readonly advice: string;
}

/**
 * P4-47: bandingkan tarif offline Laundry Rp 18.000/jam dengan estimasi
 * laba bersih Laundry per jam operasional (08.00–18.00).
 */
export function evaluateOfflineLaundryRate(state: GameState): OfflineLaundryRateEval {
  const rate = OFFLINE_LAUNDRY_PER_HOUR;
  if (!isLaundryOpen(state)) {
    return {
      active: false,
      ratePerHour: rate,
      dailyEstimateNet: 0,
      avgNetPerHour: 0,
      ratio: 0,
      verdict: 'tidak_aktif',
      summary: `Laundry belum aktif — tarif offline Laundry ${formatRp(rate)}/jam belum berlaku.`,
      advice: state.laundryStaffHired ? 'Izinkan Mbak Rini membuka Laundry lewat WA.' : 'Buka laundry lewat papan di Blok B untuk mendapat tambahan offline Rp 18.000/jam.',
    };
  }
  const est = estimateLaundryDailyProfit(state);
  const dailyEstimateNet = est.netProfit;
  const openHours = Math.max(1, LAUNDRY_CLOSE_HOUR - LAUNDRY_OPEN_HOUR);
  const avgNetPerHour = Math.round(dailyEstimateNet / openHours);
  if (avgNetPerHour <= 0) {
    return {
      active: true,
      ratePerHour: rate,
      dailyEstimateNet,
      avgNetPerHour,
      ratio: 0,
      verdict: 'wajar',
      summary: `Tarif offline Laundry ${formatRp(rate)}/jam · estimasi laba bersih Laundry ${formatRp(dailyEstimateNet)}/hari (${openHours} jam buka).`,
      advice: 'Laba Laundry sedang tipis — offline Rp 18.000/jam berfungsi sebagai penyangga saat pemain kembali.',
    };
  }
  const ratio = round2(rate / avgNetPerHour);
  const verdict: OfflineLaundryRateVerdict =
    ratio > OFFLINE_LAUNDRY_RATE_HIGH_RATIO
      ? 'terlalu_tinggi'
      : ratio >= OFFLINE_LAUNDRY_RATE_LOW_RATIO
        ? 'wajar'
        : 'terlalu_rendah';
  const summary = `Tarif offline Laundry ${formatRp(rate)}/jam vs estimasi laba bersih ${formatRp(avgNetPerHour)}/jam buka (rasio ${fmtNum(ratio)}×).`;
  const advice =
    verdict === 'wajar'
      ? 'Tarif offline Laundry seimbang dengan laba usaha — aman sebagai bonus retensi.'
      : verdict === 'terlalu_tinggi'
        ? 'Tarif offline Laundry jauh di atas laba per jam — kurangi jam offline atau tingkatkan pelayanan Laundry.'
        : 'Tarif offline Laundry kecil dibanding laba usaha — masih aman, bisa dievaluasi bila pelanggan makin ramai.';
  return { active: true, ratePerHour: rate, dailyEstimateNet, avgNetPerHour, ratio, verdict, summary, advice };
}

export type OfflineArrearsVerdict =
  | 'tidak_ada_penghuni'
  | 'tidak_ada_menunggak'
  | 'ada_menunggak';

export interface OfflineArrearsEval {
  readonly occupiedRooms: number;
  readonly regularRooms: number;
  readonly lateRooms: number;
  readonly lateRoomIds: readonly number[];
  readonly fullHourly: number;
  readonly effectiveHourly: number;
  readonly withheldHourly: number;
  readonly lateSharePct: number;
  readonly verdict: OfflineArrearsVerdict;
  readonly summary: string;
  readonly advice: string;
}

/**
 * P4-48: evaluasi kontribusi offline dari kamar yang penghuninya menunggak.
 * Penghuni menunggak (telat bayar / punya missedPayments) hanya memberi 50% tarif kamar.
 */
export function evaluateOfflineArrears(state: GameState): OfflineArrearsEval {
  const bd = computeOfflineHourlyBreakdown(state);
  const lateRoomIds: number[] = [];
  for (const room of state.rooms) {
    if (!room.tenant) continue;
    if (isTenantInArrears(room.tenant)) lateRoomIds.push(room.id);
  }
  const fullHourly =
    bd.occupiedRooms * OFFLINE_PER_OCCUPIED_ROOM_PER_HOUR + bd.laundryRate;
  const effectiveHourly = bd.totalRate;
  const withheldHourly = Math.max(0, fullHourly - effectiveHourly);
  const lateSharePct =
    bd.occupiedRooms > 0 ? Math.round((bd.lateRooms / bd.occupiedRooms) * 100) : 0;
  const factorPct = Math.round(OFFLINE_LATE_TENANT_RATE_FACTOR * 100);
  if (bd.occupiedRooms === 0) {
    return {
      occupiedRooms: 0,
      regularRooms: 0,
      lateRooms: 0,
      lateRoomIds,
      fullHourly,
      effectiveHourly,
      withheldHourly,
      lateSharePct: 0,
      verdict: 'tidak_ada_penghuni',
      summary: 'Belum ada kamar terisi — offline income kamar belum berlaku.',
      advice: 'Isi kamar dulu; penghuni yang lancar bayar memberi tarif offline penuh.',
    };
  }
  if (bd.lateRooms === 0) {
    return {
      occupiedRooms: bd.occupiedRooms,
      regularRooms: bd.regularRooms,
      lateRooms: 0,
      lateRoomIds,
      fullHourly,
      effectiveHourly,
      withheldHourly: 0,
      lateSharePct: 0,
      verdict: 'tidak_ada_menunggak',
      summary: `Semua ${bd.occupiedRooms} kamar terisi bayar lancar → offline penuh ${formatRp(effectiveHourly)}/jam.`,
      advice: 'Pertahankan ketepatan bayar; penghuni lancar memberi tarif offline kamar 100%.',
    };
  }
  return {
    occupiedRooms: bd.occupiedRooms,
    regularRooms: bd.regularRooms,
    lateRooms: bd.lateRooms,
    lateRoomIds,
    fullHourly,
    effectiveHourly,
    withheldHourly,
    lateSharePct,
    verdict: 'ada_menunggak',
    summary: `${bd.lateRooms}/${bd.occupiedRooms} kamar menunggak (${lateSharePct}%) → tarif kamar ${factorPct}% (${formatRp(withheldHourly)}/jam ditahan; efektif ${formatRp(effectiveHourly)}/jam).`,
    advice: 'Kejar tunggakan lewat HP → Tagihan atau WA supaya tarif offline kamar kembali penuh.',
  };
}

export type OfflineCapVerdict =
  | 'belum_ada_penghuni'
  | 'terlalu_besar'
  | 'wajar'
  | 'terlalu_kecil';

export interface OfflineCapEval {
  readonly capHours: number;
  readonly hourlyRate: number;
  readonly maxOfflineIncome: number;
  readonly dailyRentIncome: number;
  readonly dailyOpCost: number;
  readonly ratioToRent: number;
  readonly ratioToOpCost: number;
  readonly verdict: OfflineCapVerdict;
  readonly summary: string;
  readonly advice: string;
}

/**
 * P4-49: evaluasi batas maksimal 8 jam terhadap keseimbangan ekonomi:
 * bandingkan hasil offline maksimum dengan pemasukan sewa harian & biaya operasional.
 */
export function evaluateOfflineCapBalance(state: GameState): OfflineCapEval {
  const bd = computeOfflineHourlyBreakdown(state);
  const hourlyRate = bd.totalRate;
  const capHours = OFFLINE_MAX_HOURS;
  const maxOfflineIncome = hourlyRate * capHours;
  const dailyOpCost = ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost;
  let rentSum = 0;
  for (const room of state.rooms) {
    if (room.tenant) rentSum += Math.max(0, room.tenant.agreedRent ?? 0);
  }
  const dailyRentIncome = Math.round(rentSum / BILLING_CYCLE_DAYS);
  if (hourlyRate <= 0) {
    return {
      capHours,
      hourlyRate: 0,
      maxOfflineIncome: 0,
      dailyRentIncome,
      dailyOpCost,
      ratioToRent: 0,
      ratioToOpCost: 0,
      verdict: 'belum_ada_penghuni',
      summary: `Batas offline ${capHours} jam belum berlaku — belum ada kamar terisi atau Laundry aktif.`,
      advice: 'Isi kamar / buka Laundry dulu untuk mengaktifkan offline income.',
    };
  }
  const ratioToRent = dailyRentIncome > 0 ? round2(maxOfflineIncome / dailyRentIncome) : 0;
  const ratioToOpCost = dailyOpCost > 0 ? round2(maxOfflineIncome / dailyOpCost) : 0;
  const verdict: OfflineCapVerdict =
    dailyRentIncome <= 0 || ratioToRent > OFFLINE_CAP_HIGH_RATIO
      ? 'terlalu_besar'
      : ratioToRent >= OFFLINE_CAP_LOW_RATIO
        ? 'wajar'
        : 'terlalu_kecil';
  const summary = `Batas ${capHours} jam → maks ${formatRp(maxOfflineIncome)} (≈${fmtNum(ratioToRent)}× sewa harian ${formatRp(dailyRentIncome)} & ${fmtNum(ratioToOpCost)}× biaya operasional ${formatRp(dailyOpCost)}/hari).`;
  const advice =
    verdict === 'wajar'
      ? 'Batas 8 jam seimbang: cukup untuk bonus retensi tanpa mengalahkan pemasukan sewa.'
      : verdict === 'terlalu_besar'
        ? 'Hasil offline maksimum melebihi pemasukan sewa harian — tetap batasi 1× klaim/hari & jangan gantikan menagih sewa.'
        : 'Hasil offline maksimum kecil terhadap sewa — pemain tetap perlu aktif mengelola kos.';
  return {
    capHours,
    hourlyRate,
    maxOfflineIncome,
    dailyRentIncome,
    dailyOpCost,
    ratioToRent,
    ratioToOpCost,
    verdict,
    summary,
    advice,
  };
}

export interface RetentionOfflineReport {
  readonly room: OfflineRoomRateEval;
  readonly laundry: OfflineLaundryRateEval;
  readonly arrears: OfflineArrearsEval;
  readonly cap: OfflineCapEval;
  /** P4-54: catatan bahwa Warung Pecel sudah nonaktif dari offline income. */
  readonly warungNote: string;
}

/** Ringkasan seluruh evaluasi offline income untuk kartu HP & pengujian. */
export function evaluateOfflineIncomeBalance(state: GameState): RetentionOfflineReport {
  return {
    room: evaluateOfflineRoomRate(state),
    laundry: evaluateOfflineLaundryRate(state),
    arrears: evaluateOfflineArrears(state),
    cap: evaluateOfflineCapBalance(state),
    warungNote: 'Warung Pecel nonaktif — konfigurasi offline income warung sudah dibersihkan (hanya kamar terisi & Laundry).',
  };
}
