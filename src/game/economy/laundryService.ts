// Aturan murni usaha Laundry Kiloan (tanpa DOM, tanpa state game langsung).
// Dipakai `main.ts`, `laundryTick.ts`, & modal kasir agar tarif, layanan Kilat,
// lonjakan hujan, & langganan penghuni kos konsisten di seluruh game.

import { LAUNDRY_PRICE_PER_ITEM, LAUNDRY_WASH_SECONDS } from '../../data/data.ts';
import type { GameState, LaundryServiceTier } from '../../types.ts';
import type { WeatherId } from '../core/seasons.ts';
import type { LaundryCustomer } from '../../types.ts';

/** Pengali tarif layanan Kilat / Wangi Ekstra (+45% dari tarif Reguler). */
export const LAUNDRY_KILAT_RATE_MULTIPLIER = 1.45;

/** Batas waktu layanan Kilat (detik nyata) untuk meraih bonus tip tepat waktu. */
export const LAUNDRY_KILAT_DEADLINE_SECONDS = 90;

/** Tip ekstra saat pesanan Kilat diselesaikan sebelum timer habis. */
export const LAUNDRY_KILAT_ONTIME_TIP = 5_000;

/** Pengali jeda spawn pelanggan saat cuaca hujan (lebih cepat = lonjakan order ~+60%). */
export const LAUNDRY_RAIN_SPAWN_DELAY_MULT = 0.62;

/** Tarif laundry per pakaian: upgrade "Laundry Mewah" & layanan "Kilat" menaikkan tarif. */
export function laundryPricePerItem(
  laundryLuxury: boolean,
  serviceTier: LaundryServiceTier = 'reguler'
): number {
  const base = laundryLuxury ? 7_000 : LAUNDRY_PRICE_PER_ITEM;
  if (serviceTier === 'kilat') {
    // Bulatkan ke kelipatan Rp1.000 agar kembalian tunai di kasir selalu bisa diberikan (pecahan terkecil Rp1.000)
    return Math.round((base * LAUNDRY_KILAT_RATE_MULTIPLIER) / 1_000) * 1_000;
  }
  return base;
}

/** Sisa stok deterjen setelah dipakai sebanyak pakaian yang dicuci (tidak pernah negatif). */
export function consumeLaundrySupplies(stock: number, clothesCount: number): number {
  return Math.max(0, Math.max(0, stock) - Math.max(0, Math.floor(clothesCount)));
}

/** Pengali jeda antar-pelanggan Laundry berdasarkan cuaca (hujan bikin order melonjak). */
export function getLaundrySpawnDelayMultiplier(weather?: WeatherId): number {
  return weather === 'rain' ? LAUNDRY_RAIN_SPAWN_DELAY_MULT : 1;
}

export function laundryRateLabel(luxury: boolean, tier: LaundryServiceTier = 'reguler'): string {
  return 'Rp ' + laundryPricePerItem(luxury, tier).toLocaleString('id-ID');
}

export function laundryBasePhaseSeconds(luxury: boolean, drying: boolean): number {
  return LAUNDRY_WASH_SECONDS * (luxury ? 0.75 : 1) * (drying ? 0.56 : 0.62);
}

// Save lama dapat memuat pelanggan Kilat di kios sebelum upgrade.
export function showLaundryKilatReport(state: Pick<GameState, 'upgrades' | 'laundry'>): boolean {
  return Boolean(state.upgrades.laundry_mewah || state.laundry?.todayLate ||
    state.laundry?.customers.some(customer => customer.serviceTier === 'kilat'));
}

export function laundryKilatChance(luxury: boolean, weather?: WeatherId): number {
  return luxury ? (weather === 'rain' ? 0.45 : 0.30) : 0;
}

/** Pilih paket layanan pelanggan: saat hujan peluang order Kilat lebih tinggi. */
export function pickLaundryServiceTier(
  weather?: WeatherId,
  rng: () => number = Math.random,
  luxury = true
): LaundryServiceTier {
  return luxury && rng() < laundryKilatChance(luxury, weather) ? 'kilat' : 'reguler';
}

export interface TenantLaundrySubscriber {
  readonly roomId: number;
  readonly name: string;
  readonly isFemale: boolean;
  readonly hasHijab: boolean;
  readonly shirtColor: number;
  readonly pantsColor: number;
  readonly skinColor: number;
  readonly hairColor: number;
}

/**
 * Pilih penghuni kos aktif sebagai pelanggan langganan Laundry (peluang 35% jika ada penghuni).
 * Mengembalikan `null` jika tidak ada penghuni aktif atau giliran warga luar.
 */
export function pickTenantLaundrySubscriber(
  state: Pick<GameState, 'rooms'>,
  existingCustomerNames: ReadonlySet<string>,
  rng: () => number = Math.random
): TenantLaundrySubscriber | null {
  const candidates = state.rooms.filter(
    (r) => Boolean(r.tenant) && !existingCustomerNames.has(r.tenant!.name)
  );
  if (candidates.length === 0) return null;
  if (rng() >= 0.35) return null;
  const idx = Math.floor(rng() * candidates.length) % candidates.length;
  const room = candidates[idx];
  const t = room.tenant!;
  return {
    roomId: room.id,
    name: t.name,
    isFemale: t.gender === 'female',
    hasHijab: Boolean(t.hasHijab),
    shirtColor: t.shirtColor ?? 0x3b82f6,
    pantsColor: t.pantsColor ?? 0x334155,
    skinColor: t.skinColor ?? 0xf1c27d,
    hairColor: t.hairColor ?? 0x1e293b,
  };
}

export interface TenantLaundryRewardResult {
  readonly applied: boolean;
  readonly roomId?: number;
  readonly tenantName?: string;
  readonly satisfactionAfter?: number;
  readonly rentImproved?: boolean;
}

/**
 * Berikan bonus langganan saat cucian penghuni kos selesai dilayani:
 * kepuasan penghuni +8% & membantu status sewa lebih tertib tepat waktu.
 */
export function applyTenantLaundryReward(
  state: Pick<GameState, 'rooms'>,
  tenantRoomId?: number
): TenantLaundryRewardResult {
  if (typeof tenantRoomId !== 'number') return { applied: false };
  const room = state.rooms.find((r) => r.id === tenantRoomId);
  const t = room?.tenant;
  if (!room || !t) return { applied: false };

  t.satisfaction = Math.max(0, Math.min(100, Math.round((t.satisfaction ?? 75) + 8)));
  let rentImproved = false;
  if (t.rentStatus === 'late' && (t.partialRentPaid ?? 0) <= 0) {
    // Penghuni yang puas dengan layanan Laundry kos jadi lebih tertib membayar sewa
    // (jangan ubah jika sudah ada cicilan partialRentPaid agar sisa cicilan tidak tertagih penuh lagi)
    t.rentStatus = 'due';
    rentImproved = true;
  }
  return {
    applied: true,
    roomId: room.id,
    tenantName: t.name,
    satisfactionAfter: t.satisfaction,
    rentImproved,
  };
}

/** Pelanggan yang masih mengantre melihat tarif toko saat ini. */
export function laundryOrderRate(state: Pick<GameState, 'upgrades'>, customer: LaundryCustomer): number {
  const rate = customer.acceptedPricePerItem;
  if (customer.status === 'waiting_pickup' && typeof rate === 'number' &&
      Number.isSafeInteger(rate) && rate > 0 && rate % 1000 === 0) return rate;
  return laundryPricePerItem(Boolean(state.upgrades.laundry_mewah), customer.serviceTier);
}

/** Juragan dan Rini menyepakati tarif ketika menerima pakaian. */
export function acceptLaundryOrder(state: Pick<GameState, 'upgrades'>, customer: LaundryCustomer): void {
  customer.acceptedPricePerItem = laundryOrderRate(state, customer);
  customer.status = 'waiting_pickup';
}
