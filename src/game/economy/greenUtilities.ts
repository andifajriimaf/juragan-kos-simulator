// Utilitas Harian (Listrik & Air) + Upgrade Hijau (#39):
// - Tagihan listrik & air harian mengikuti jumlah kamar ber-AC & mesin Laundry aktif.
// - Upgrade Panel Surya Atap (`panel_surya`): hemat 40% biaya listrik harian & tagihan 10 hari.
// - Upgrade Filter Air Tandon (`filter_tandon`): keausan fasilitas kamar mandi 45% lebih pelan
//   dan hemat 20% biaya air harian & tagihan 10 hari.

import type { FurnitureType, GameState } from '../../types.ts';
import { getSeasonForDay } from '../core/seasons.ts';

export const SOLAR_ELECTRICITY_DISCOUNT = 0.4;
export const WATER_FILTER_WATER_DISCOUNT = 0.2;
export const WATER_FILTER_BATHROOM_WEAR_SCALE = 0.55;

export const DAILY_ELEC_PER_AC = 3_500;
export const DAILY_ELEC_PER_LAUNDRY_MACHINE = 3_000;
export const DAILY_WATER_PER_OCCUPIED_ROOM = 1_500;
export const DAILY_WATER_PER_LAUNDRY_MACHINE = 2_000;
export const DRY_SEASON_HOUSEHOLD_WATER_MULT = 1.10;

const BATHROOM_FURNITURE: ReadonlySet<FurnitureType> = new Set(['shower', 'wastafel', 'kloset']);

export function isBathroomFurniture(ft: FurnitureType): boolean {
  return BATHROOM_FURNITURE.has(ft);
}

/** Faktor pengali keausan furnitur kamar mandi saat Filter Air Tandon terpasang. */
export function getBathroomWearScale(
  state: Pick<GameState, 'upgrades'>,
  furnitureId: FurnitureType
): number {
  if (state.upgrades?.filter_tandon && isBathroomFurniture(furnitureId)) {
    return WATER_FILTER_BATHROOM_WEAR_SCALE;
  }
  return 1;
}

export interface DailyUtilityBillBreakdown {
  readonly acCount: number;
  readonly laundryMachineCount: number;
  readonly occupiedRooms: number;
  readonly rawElectricity: number;
  readonly electricity: number;
  readonly solarSaved: number;
  readonly rawWater: number;
  readonly water: number;
  readonly filterSaved: number;
  readonly total: number;
}

/**
 * Hitung biaya utilitas listrik & air harian berdasarkan jumlah AC di kamar terisi
 * dan jumlah mesin Laundry aktif, setelah diskon Panel Surya & Filter Air Tandon.
 */
export function computeDailyUtilityBill(
  state: Pick<GameState, 'rooms' | 'upgrades' | 'sideBusiness' | 'laundry' | 'testMode'> & Partial<Pick<GameState, 'day'>>
): DailyUtilityBillBreakdown {
  let occupiedRooms = 0;
  let acCount = 0;
  for (let i = 0; i < state.rooms.length; i++) {
    const r = state.rooms[i];
    if (!r.tenant) continue;
    occupiedRooms += 1;
    if (r.furniture.ac) acCount += 1;
  }
  const laundryMachineCount =
    state.sideBusiness === 'laundry' ? (state.laundry?.machines?.length ?? 0) : 0;

  // Beban harian baru berjalan setelah ada AC, mesin Laundry, atau >= 1 penghuni
  const rawElectricity =
    acCount * DAILY_ELEC_PER_AC + laundryMachineCount * DAILY_ELEC_PER_LAUNDRY_MACHINE;
  const rawWater =
    Math.round(occupiedRooms * DAILY_WATER_PER_OCCUPIED_ROOM *
      (getSeasonForDay(state.day ?? 1).id === 'summer' ? DRY_SEASON_HOUSEHOLD_WATER_MULT : 1)) +
    laundryMachineCount * DAILY_WATER_PER_LAUNDRY_MACHINE;

  const hasSolar = Boolean(state.upgrades?.panel_surya);
  const hasFilter = Boolean(state.upgrades?.filter_tandon);
  const electricity = hasSolar
    ? Math.round(rawElectricity * (1 - SOLAR_ELECTRICITY_DISCOUNT))
    : rawElectricity;
  const water = hasFilter
    ? Math.round(rawWater * (1 - WATER_FILTER_WATER_DISCOUNT))
    : rawWater;

  const total = state.testMode ? 0 : electricity + water;
  return {
    acCount,
    laundryMachineCount,
    occupiedRooms,
    rawElectricity,
    electricity: state.testMode ? 0 : electricity,
    solarSaved: state.testMode ? 0 : Math.max(0, rawElectricity - electricity),
    rawWater,
    water: state.testMode ? 0 : water,
    filterSaved: state.testMode ? 0 : Math.max(0, rawWater - water),
    total,
  };
}

/** Terapkan diskon Panel Surya & Filter Air Tandon pada tagihan 10-harian. */
export function applyGreenUpgradeDiscountsToBills(
  electricity: number,
  water: number,
  upgrades: Partial<GameState['upgrades']> | undefined
): { electricity: number; water: number; solarSaved: number; filterSaved: number } {
  const nextElec = upgrades?.panel_surya
    ? Math.round(electricity * (1 - SOLAR_ELECTRICITY_DISCOUNT))
    : electricity;
  const nextWater = upgrades?.filter_tandon
    ? Math.round(water * (1 - WATER_FILTER_WATER_DISCOUNT))
    : water;
  return {
    electricity: nextElec,
    water: nextWater,
    solarSaved: Math.max(0, electricity - nextElec),
    filterSaved: Math.max(0, water - nextWater),
  };
}
