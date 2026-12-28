// Simulasi keuntungan Laundry satu hari dari pelanggan aktual & kapasitas mesin.
// Dipisah dari `economySimulator.ts` supaya bisa dipakai bersama oleh simulasi
// ekonomi kos & model pendapatan harian usaha sampingan tanpa circular dependency.

import {
  LAUNDRY_CLOSE_HOUR,
  LAUNDRY_OPEN_HOUR,
  LAUNDRY_WASH_SECONDS,
} from '../../data/data.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { SECONDS_PER_IN_GAME_HOUR } from '../core/gameClockTick.ts';
import {
  LAUNDRY_KILAT_ONTIME_TIP,
  getLaundrySpawnDelayMultiplier,
  laundryPricePerItem,
} from './laundryService.ts';

export interface LaundryDayInput {
  readonly rating: number;
  readonly weather: 'sunny' | 'rain' | 'cloudy';
  readonly machineCount: number;
  /** Upgrade Laundry Mewah: tarif naik (+40%) & pengering lebih cepat (0,75×). */
  readonly luxuryUpgrade?: boolean;
}

export interface LaundryDayResult {
  readonly customersArrived: number;
  /** Kapasitas mesin: jumlah pelanggan yang benar-benar bisa dilayani hari itu. */
  readonly capacityCustomers: number;
  readonly customersServed: number;
  readonly customersLost: number;
  readonly clothesWashed: number;
  readonly revenue: number;
  readonly supplyCost: number;
  readonly profit: number;
}

/**
 * Simulasi keuntungan Laundry satu hari dari pelanggan aktual & kapasitas mesin:
 * - Jam buka 08.00–18.00 (10 jam in-game = 10 × 45 detik nyata).
 * - Pelanggan datang tiap (11–18 dtk, rata 14,5 dtk) × faktor daya tarik kos × cuaca.
 * - Tiap mesin butuh cuci 9 dtk + pengering 5,04 dtk (+2 dtk bongkar-muat); 3 mesin
 *   membatasi jumlah pelanggan yang terlayani, sisanya hilang.
 * - Tarif per pakaian dari `laundryPricePerItem` (Kilat +45%); rata-rata 2,5 pakaian
 *   per pelanggan (1..4 pakaian) & porsi Kilat sesuai cuaca, asumsi selesai tepat waktu.
 * - Modal deterjen+pewangi `laundryCostPerItem` per pakaian.
 */
export function simulateLaundryDay(input: LaundryDayInput): LaundryDayResult {
  const openSeconds =
    (LAUNDRY_CLOSE_HOUR - LAUNDRY_OPEN_HOUR) * SECONDS_PER_IN_GAME_HOUR;
  const ratingNorm = Math.max(0, Math.min(1, (input.rating - 2.5) / 2.5));
  const factor = Math.max(0.42, Math.min(1.25, 1.0 - ratingNorm * 0.36));
  const weatherMult = getLaundrySpawnDelayMultiplier(input.weather);
  const arrivalInterval = 14.5 * factor * weatherMult;
  const customersArrived = Math.floor(openSeconds / arrivalInterval);

  const drySeconds =
    (input.luxuryUpgrade
      ? LAUNDRY_WASH_SECONDS * 0.75
      : LAUNDRY_WASH_SECONDS) * 0.56;
  const handlingSeconds = 2;
  const cycleSeconds = LAUNDRY_WASH_SECONDS + drySeconds + handlingSeconds;
  const cyclesPerMachine = Math.floor(openSeconds / cycleSeconds);
  const capacityCustomers = Math.max(0, input.machineCount) * cyclesPerMachine;
  const customersServed = Math.min(customersArrived, capacityCustomers);
  const customersLost = Math.max(0, customersArrived - customersServed);

  const avgClothesPerCustomer = 2.5; // 1..4 pakaian, nilai rata-rata
  const clothesWashed = Math.round(customersServed * avgClothesPerCustomer);

  const luxury = Boolean(input.luxuryUpgrade);
  const kilatChance = input.weather === 'rain' ? 0.45 : 0.3;
  const regularPrice = laundryPricePerItem(luxury, 'reguler');
  const kilatPrice = laundryPricePerItem(luxury, 'kilat');
  const weightedPrice = Math.round(
    (1 - kilatChance) * regularPrice + kilatChance * kilatPrice
  );
  const kilatCustomers = Math.round(customersServed * kilatChance);
  const revenue = clothesWashed * weightedPrice + kilatCustomers * LAUNDRY_KILAT_ONTIME_TIP;
  const supplyCost = Math.round(
    clothesWashed * ECONOMY_CONFIG.sideBusiness.laundryCostPerItem
  );

  return {
    customersArrived,
    capacityCustomers,
    customersServed,
    customersLost,
    clothesWashed,
    revenue,
    supplyCost,
    profit: revenue - supplyCost,
  };
}
