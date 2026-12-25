// #34 Kontrak Sewa Fleksibel: Bulanan (standar 10 hari), 3 Bulan DP (diskon 5%, 30 hari cair di muka),
// & Mingguan (+20% / +25% musim ramai, 5 hari). Pure logic, save-compatible.
// Catatan istilah: "bulanan" di UI = 1 siklus standar 10 hari (kalender kos memakai bulan 30 hari).

import type { RentContractType } from '../../types.ts';
import { BILLING_CYCLE_DAYS } from '../../data/economyConfig.ts';
import { DAYS_PER_SEASON } from '../core/seasons.ts';
import { SEASONAL_FESTIVAL_DAY } from '../../story/events.ts';

export interface RentContractOption {
  readonly type: RentContractType;
  readonly label: string;
  readonly shortLabel: string;
  readonly cycleDays: number;
  /** Jumlah kas yang langsung cair di muka saat kontrak disepakati / diperpanjang. */
  readonly upfrontPayment: number;
  /** Tarif sewa per siklus tagihan berikutnya. */
  readonly cycleRent: number;
  /** Pemasukan ekuivalen 10 hari agar semua kontrak bisa dibandingkan secara adil. */
  readonly equivalent10Day: number;
  /** Total pemasukan kontrak selama 30 hari (bulan kalender kos). */
  readonly total30Day: number;
  readonly description: string;
  readonly isPeakSeasonBonus: boolean;
}

/** Musim ramai = H-2 sampai hari H festival musim (hari ke-5..7 tiap musim). */
export function isPeakRentSeason(day: number): boolean {
  const safeDay = Math.max(1, Math.floor(day));
  const dayInSeason = ((safeDay - 1) % DAYS_PER_SEASON) + 1;
  return dayInSeason >= SEASONAL_FESTIVAL_DAY - 2 && dayInSeason <= SEASONAL_FESTIVAL_DAY;
}

/** Panjang siklus tagihan kontrak dalam hari (mingguan 5, standar 10, 3 bulan 30). */
export function getContractCycleDays(contractType?: RentContractType): number {
  if (contractType === 'quarterly') return BILLING_CYCLE_DAYS * 3;
  if (contractType === 'weekly') return Math.max(4, Math.round(BILLING_CYCLE_DAYS / 2));
  return BILLING_CYCLE_DAYS;
}

/** Teks panjang periode kontrak, mis. "10 hari" untuk kontrak standar. */
export function getContractPeriodText(contractType?: RentContractType): string {
  return `${getContractCycleDays(contractType)} hari`;
}

/** Teks pendek periode kontrak untuk kartu ringkas, mis. "10 hr". */
export function getContractPeriodShort(contractType?: RentContractType): string {
  return `${getContractCycleDays(contractType)} hr`;
}

/** Label periode kontrak yang ramah dibaca, mis. "Mingguan 5 hari". */
export function getContractPeriodLabel(contractType?: RentContractType): string {
  if (contractType === 'quarterly') return '3 Bulan 30 hari';
  if (contractType === 'weekly') return 'Mingguan 5 hari';
  return 'Bulanan 10 hari';
}

/**
 * Normalisasi nominal per siklus kontrak apa pun ke nilai ekuivalen 10 hari supaya
 * potensi sewa bisa dibandingkan adil di Tagihan, Kalender, WA, & notifikasi.
 */
export function normalizeRentTo10Day(amount: number, contractType?: RentContractType): number {
  const days = getContractCycleDays(contractType);
  return Math.round((amount * BILLING_CYCLE_DAYS) / days);
}

/** Total pemasukan kontrak selama 30 hari kalender kos. */
export function getContract30DayTotal(amount: number, contractType?: RentContractType): number {
  const days = getContractCycleDays(contractType);
  return Math.round((amount * 30) / days);
}

/** Sisa tagihan satu siklus setelah cicilan yang sudah masuk (minimal nol). */
export function computeRemainingCycleDue(cycleRent: number, partialPaid?: number): number {
  const paid = Number.isFinite(partialPaid) ? Math.max(0, partialPaid as number) : 0;
  return Math.max(0, Math.round(cycleRent - paid));
}

/** Hitung opsi kontrak sewa fleksibel dari tarif sewa standar per siklus (10 hari = 1 bulan kos). */
export function buildRentContractOptions(baseMonthlyRent: number, day: number): readonly RentContractOption[] {
  const monthlyRent = Math.max(50_000, Math.round(baseMonthlyRent / 1_000) * 1_000);
  const peak = isPeakRentSeason(day);

  // 3 Bulan DP: diskon 5%, 3 siklus (30 hari) dibayar sekaligus di muka untuk modal renovasi cepat
  const quarterlyUpfront = Math.round((monthlyRent * 3 * 0.95) / 1_000) * 1_000;
  const quarterlyCycleDays = BILLING_CYCLE_DAYS * 3;

  // Mingguan (5 hari = setengah siklus): +20% tarif ekuivalen, ekstra menarik saat musim ramai/festival
  const weeklyMultiplier = peak ? 1.25 : 1.2;
  const weeklyRent = Math.round(((monthlyRent * 0.5) * weeklyMultiplier) / 1_000) * 1_000;
  const weeklyCycleDays = Math.max(4, Math.round(BILLING_CYCLE_DAYS / 2));

  return [
    {
      type: 'monthly',
      label: 'Bulanan (Standar 10 hari)',
      shortLabel: 'Bulanan',
      cycleDays: BILLING_CYCLE_DAYS,
      upfrontPayment: monthlyRent,
      cycleRent: monthlyRent,
      equivalent10Day: monthlyRent,
      total30Day: monthlyRent * 3,
      description: `Tagihan rutin tiap ${BILLING_CYCLE_DAYS} hari (kas di muka berulang tiap siklus) · arus kas stabil.`,
      isPeakSeasonBonus: false,
    },
    {
      type: 'quarterly',
      label: '3 Bulan DP (Diskon 5% · 30 hari)',
      shortLabel: '3 Bulan DP',
      cycleDays: quarterlyCycleDays,
      upfrontPayment: quarterlyUpfront,
      cycleRent: quarterlyUpfront,
      equivalent10Day: Math.round(quarterlyUpfront / 3),
      total30Day: quarterlyUpfront,
      description: `Diskon 5% · kas cair sekaligus di muka untuk 30 hari (3 siklus), bukan berulang · cocok untuk modal renovasi!`,
      isPeakSeasonBonus: false,
    },
    {
      type: 'weekly',
      label: peak ? 'Mingguan 5 Hari Musim Ramai (+25%)' : 'Mingguan 5 Hari (+20%)',
      shortLabel: 'Mingguan',
      cycleDays: weeklyCycleDays,
      upfrontPayment: weeklyRent,
      cycleRent: weeklyRent,
      equivalent10Day: normalizeRentTo10Day(weeklyRent, 'weekly'),
      total30Day: getContract30DayTotal(weeklyRent, 'weekly'),
      description: peak
        ? `Tarif +25% jelang Festival RT 04 (musim ramai) · tagihan berulang tiap ${weeklyCycleDays} hari.`
        : `Tarif +20% (berulang) · tagihan cepat tiap ${weeklyCycleDays} hari.`,
      isPeakSeasonBonus: peak,
    },
  ];
}

/** Hitung hari jatuh tempo berikutnya sesuai jenis kontrak penyewa (default 'monthly'). */
export function nextContractBillDay(currentDay: number, contractType?: RentContractType): number {
  const safeDay = Math.max(1, Math.floor(currentDay));
  return safeDay + getContractCycleDays(contractType);
}

/** Label singkat jenis kontrak untuk tampilan modal kamar / penyewa. */
export function getContractShortLabel(contractType?: RentContractType): string {
  if (contractType === 'quarterly') return 'Kontrak 3 Bulan DP';
  if (contractType === 'weekly') return 'Kontrak Mingguan';
  return 'Kontrak Bulanan';
}

/** Konversi tarif dasar 10-harian (bulanan) ke tarif per-siklus sesuai jenis kontrak aktif. */
export function scaleMonthlyRentForContract(
  baseMonthlyRent: number,
  contractType?: RentContractType,
  day = 1
): number {
  if (!contractType || contractType === 'monthly') return baseMonthlyRent;
  const opt = buildRentContractOptions(baseMonthlyRent, day).find((o) => o.type === contractType);
  return opt ? opt.cycleRent : baseMonthlyRent;
}

export const SARI_ADVANCE_DAYS = 6 * BILLING_CYCLE_DAYS;

/** Kontrak cerita Sari meliputi enam siklus standar, terlepas dari periode sewa sebelumnya. */
export function sariAdvance(cycleRent: number, contractType?: RentContractType) {
  const days = SARI_ADVANCE_DAYS;
  return { days, amount: Math.round(cycleRent * days / getContractCycleDays(contractType)) };
}
