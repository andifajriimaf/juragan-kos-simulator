// #34 Kontrak Sewa Fleksibel: Bulanan (standar), 3 Bulan DP (diskon 5%, kas cair di muka),
// & Mingguan (+20% tarif, cocok saat musim ramai / festival). Pure logic, save-compatible.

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
  readonly description: string;
  readonly isPeakSeasonBonus: boolean;
}

/** Musim ramai = H-2 sampai hari H festival musim (hari ke-5..7 tiap musim). */
export function isPeakRentSeason(day: number): boolean {
  const safeDay = Math.max(1, Math.floor(day));
  const dayInSeason = ((safeDay - 1) % DAYS_PER_SEASON) + 1;
  return dayInSeason >= SEASONAL_FESTIVAL_DAY - 2 && dayInSeason <= SEASONAL_FESTIVAL_DAY;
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
      label: 'Bulanan (Standar)',
      shortLabel: 'Bulanan',
      cycleDays: BILLING_CYCLE_DAYS,
      upfrontPayment: monthlyRent,
      cycleRent: monthlyRent,
      description: `Tagihan rutin tiap ${BILLING_CYCLE_DAYS} hari · arus kas stabil.`,
      isPeakSeasonBonus: false,
    },
    {
      type: 'quarterly',
      label: '3 Bulan DP (Diskon 5%)',
      shortLabel: '3 Bulan DP',
      cycleDays: quarterlyCycleDays,
      upfrontPayment: quarterlyUpfront,
      cycleRent: quarterlyUpfront,
      description: `Kas cair 3× di muka (hemat 5% bagi penyewa) · cocok untuk modal renovasi!`,
      isPeakSeasonBonus: false,
    },
    {
      type: 'weekly',
      label: peak ? 'Mingguan Musim Ramai (+25%)' : 'Mingguan (+20%)',
      shortLabel: 'Mingguan',
      cycleDays: weeklyCycleDays,
      upfrontPayment: weeklyRent,
      cycleRent: weeklyRent,
      description: peak
        ? `Tarif +25% jelang Festival RT 04 · tagihan tiap ${weeklyCycleDays} hari.`
        : `Tarif +20% fleksibel · tagihan cepat tiap ${weeklyCycleDays} hari.`,
      isPeakSeasonBonus: peak,
    },
  ];
}

/** Hitung hari jatuh tempo berikutnya sesuai jenis kontrak penyewa (default 'monthly'). */
export function nextContractBillDay(currentDay: number, contractType?: RentContractType): number {
  const safeDay = Math.max(1, Math.floor(currentDay));
  if (contractType === 'quarterly') return safeDay + BILLING_CYCLE_DAYS * 3;
  if (contractType === 'weekly') return safeDay + Math.max(4, Math.round(BILLING_CYCLE_DAYS / 2));
  return safeDay + BILLING_CYCLE_DAYS;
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
