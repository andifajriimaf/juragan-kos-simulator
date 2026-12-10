// Aturan murni stok bahan usaha (deterjen Laundry & bahan Warung): diskon kurir
// Bang Ucok dan harga per paket. Dipakai `main.ts` & layar m-Banking HP supaya
// angka yang tampil sama dengan yang ditagih.

import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';

/** Diskon bahan baku usaha setelah Bang Ucok jadi kurir langganan (20%). */
export function supplyDiscountMultiplier(ucokCourierActive: boolean): number {
  return ucokCourierActive ? 0.8 : 1;
}

/** Harga 1 paket stok usaha (deterjen Laundry / bahan Warung) setelah diskon kurir. */
export function supplyPackCost(kind: 'laundry' | 'warung', ucokCourierActive: boolean): number {
  const base =
    kind === 'laundry'
      ? ECONOMY_CONFIG.sideBusiness.laundrySupplyPackCost
      : ECONOMY_CONFIG.sideBusiness.warungSupplyPackCost;
  return Math.round(base * supplyDiscountMultiplier(ucokCourierActive));
}
