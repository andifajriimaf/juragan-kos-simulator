// Model pendapatan harian usaha sampingan untuk simulasi ekonomi (A-2) & evaluasi (A-8):
// Laundry memakai produksi `simulateLaundryDay`, kebun memakai panen terbaik × bedeng,
// memancing memakai nilai harapan tangkapan × cast dari energi, & warung memakai tip titipan.

import { BILLING_CYCLE_DAYS, ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { rewardForLevel } from '../core/questAgenda.ts';
import { GARDEN_CROP_LIST, GARDEN_PLOT_COUNT } from '../sideZone/gardenRules.ts';
import {
  FISHING_CATCH_LIST,
  FISHING_ENERGY_COST,
  FISHING_MAX_CASTS_PER_DAY,
} from '../sideZone/fishingRules.ts';
import {
  DAILY_ELEC_PER_LAUNDRY_MACHINE,
  DAILY_WATER_PER_LAUNDRY_MACHINE,
} from './greenUtilities.ts';
import { simulateLaundryDay } from './laundryDaySim.ts';

export type SimSideBusinessKind = 'laundry' | 'garden' | 'fishing' | 'warung';

export interface SimSideBusinessOptions {
  readonly laundry?: boolean;
  readonly garden?: boolean;
  readonly fishing?: boolean;
  readonly warung?: boolean;
  /** Bedeng kebun yang dikelola (default 2, maks 4). */
  readonly gardenPlots?: number;
  /** Jumlah mesin Laundry aktif (default 3, maks 3). */
  readonly laundryMachines?: number;
  readonly laundryLuxury?: boolean;
  readonly laundryStaff?: boolean;
  /** Cast memancing per hari (default 12 = energi 100 ÷ 8, maks 30). */
  readonly fishingCasts?: number;
}

export interface SimSideBusinessContext {
  readonly rating: number;
  /** Level pemain (untuk skala tip warung). */
  readonly level?: number;
  readonly occupiedRooms?: number;
}

export interface SimSideBusinessDayIncome {
  readonly total: number;
  readonly byKind: Record<SimSideBusinessKind, number>;
}

export const SIM_DEFAULT_GARDEN_PLOTS = 2;
export const SIM_DEFAULT_LAUNDRY_MACHINES = 3;
export const SIM_WARUNG_BASE_TIP = 4_500;
export const SIM_GARDEN_TOTAL_PLOTS = GARDEN_PLOT_COUNT;
export const SIM_FISHING_MAX_CASTS = FISHING_MAX_CASTS_PER_DAY;

/** Nilai harapan satu lemparan pancing: Σ bobot × harga jual ÷ Σ bobot. */
export function getSimFishingValuePerCast(): number {
  let weightSum = 0;
  let value = 0;
  for (let i = 0; i < FISHING_CATCH_LIST.length; i++) {
    const spec = FISHING_CATCH_LIST[i];
    weightSum += spec.weight;
    value += spec.weight * spec.sellPrice;
  }
  return weightSum > 0 ? Math.round(value / weightSum) : 0;
}

/** Untung panen terbaik per hari per bedeng (harga jual − bibit) ÷ hari tumbuh. */
export function getSimBestGardenProfitPerPlotDay(): number {
  let best = 0;
  for (let i = 0; i < GARDEN_CROP_LIST.length; i++) {
    const crop = GARDEN_CROP_LIST[i];
    const perDay = (crop.sellPrice - crop.seedCost) / Math.max(1, crop.growDays);
    if (perDay > best) best = perDay;
  }
  return best;
}

function clampInt(value: number | undefined, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

/** Untung bersih Laundry per hari setelah listrik, air, & gaji staf (bila ada). */
export function computeSimLaundryDailyNet(options: SimSideBusinessOptions, rating: number): number {
  const machines = clampInt(options.laundryMachines, SIM_DEFAULT_LAUNDRY_MACHINES, 1, 3);
  const day = simulateLaundryDay({
    rating: Number.isFinite(rating) ? rating : 2.5,
    weather: 'sunny',
    machineCount: machines,
    luxuryUpgrade: Boolean(options.laundryLuxury),
  });
  const elec = machines * DAILY_ELEC_PER_LAUNDRY_MACHINE;
  const water = machines * DAILY_WATER_PER_LAUNDRY_MACHINE;
  const wage = options.laundryStaff
    ? Math.round(ECONOMY_CONFIG.staff.mbakRiniMonthlySalary / BILLING_CYCLE_DAYS)
    : 0;
  return day.profit - elec - water - wage;
}

/** Untung kebun per hari: panen terbaik × bedeng yang dikelola (di luar modal bibit). */
export function computeSimGardenDailyNet(options: SimSideBusinessOptions): number {
  const plots = clampInt(options.gardenPlots, SIM_DEFAULT_GARDEN_PLOTS, 1, GARDEN_PLOT_COUNT);
  return Math.round(getSimBestGardenProfitPerPlotDay() * plots);
}

/** Pemasukan memancing per hari: nilai harapan per cast × cast dari energi (maks 30). */
export function computeSimFishingDailyNet(options: SimSideBusinessOptions): number {
  const energyCasts = Math.floor(100 / Math.max(1, FISHING_ENERGY_COST));
  const defaultCasts = Math.min(FISHING_MAX_CASTS_PER_DAY, energyCasts);
  const casts = clampInt(options.fishingCasts, defaultCasts, 1, FISHING_MAX_CASTS_PER_DAY);
  return getSimFishingValuePerCast() * casts;
}

/** Tip titipan Warung Bu Dewi per hari: 1×/hari bila ada penghuni, ikut skala level. */
export function computeSimWarungDailyNet(
  options: SimSideBusinessOptions,
  ctx: SimSideBusinessContext
): number {
  if (!options.warung) return 0;
  if ((ctx.occupiedRooms ?? 0) <= 0) return 0;
  const level = clampInt(ctx.level, 1, 1, 6);
  return rewardForLevel(SIM_WARUNG_BASE_TIP, level);
}

/** Total pendapatan harian semua usaha sampingan yang diaktifkan. */
export function computeSimSideBusinessDailyIncome(
  options: SimSideBusinessOptions,
  ctx: SimSideBusinessContext
): SimSideBusinessDayIncome {
  const byKind: Record<SimSideBusinessKind, number> = {
    laundry: options.laundry ? computeSimLaundryDailyNet(options, ctx.rating) : 0,
    garden: options.garden ? computeSimGardenDailyNet(options) : 0,
    fishing: options.fishing ? computeSimFishingDailyNet(options) : 0,
    warung: computeSimWarungDailyNet(options, ctx),
  };
  return {
    total: byKind.laundry + byKind.garden + byKind.fishing + byKind.warung,
    byKind,
  };
}
