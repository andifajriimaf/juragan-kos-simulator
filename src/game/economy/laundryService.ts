// Aturan murni usaha Laundry Kiloan (tanpa DOM, tanpa state game langsung).
// Dipakai `main.ts` supaya tarif & potongan stok deterjen tidak ditulis ulang di
// beberapa tempat (mesin, kasir, auto-cuci staf).

import { LAUNDRY_PRICE_PER_ITEM } from '../../data/data.ts';

/** Tarif laundry per pakaian: upgrade "Laundry Mewah" menaikkan tarif. */
export function laundryPricePerItem(laundryLuxury: boolean): number {
  return laundryLuxury ? 7_000 : LAUNDRY_PRICE_PER_ITEM;
}

/** Sisa stok deterjen setelah dipakai sebanyak pakaian yang dicuci (tidak pernah negatif). */
export function consumeLaundrySupplies(stock: number, clothesCount: number): number {
  return Math.max(0, Math.max(0, stock) - Math.max(0, Math.floor(clothesCount)));
}
