// Jam operasional ruko Pasar Kampung RT 04 (buka/tutup realistis, bukan 24 jam).
// Dipakai penjual NPC, papan "Toko Tutup" di depan ruko, label interaksi, & modal toko.
// Murni (tanpa DOM/Three.js) supaya mudah dites.

import type { MarketShopId } from '../../types.ts';
import { isWithinOpenHours } from '../economy/businessHours.ts';

export interface MarketShopInfo {
  /** Nama lengkap untuk judul modal & papan toko. */
  readonly name: string;
  /** Nama singkat untuk label prompt interaksi. */
  readonly shortName: string;
  readonly emoji: string;
  /** Jam buka 0–24 (inklusif). */
  readonly openHour: number;
  /** Jam tutup 0–24 (eksklusif; lebih kecil dari openHour berarti lewat tengah malam). */
  readonly closeHour: number;
}

/**
 * Jam buka-tutup tiap ruko Pasar RT 04. Rukonya buka pagi menjelang siang dan tutup
 * sore sampai malam — tidak ada yang buka 24 jam supaya suasana pasar terasa nyata.
 */
export const MARKET_SHOP_INFO: Readonly<Record<MarketShopId, MarketShopInfo>> = {
  seed: { name: 'Kios Bibit & Tani RT 04', shortName: 'Kios Bibit & Tani', emoji: '🌱', openHour: 7, closeHour: 17 },
  fishing: { name: 'Toko Pancing & Tas RT 04', shortName: 'Toko Pancing & Tas', emoji: '🎣', openHour: 7, closeHour: 18 },
  furniture: { name: 'Toko Furnitur & Mebel', shortName: 'Toko Furnitur', emoji: '🛋️', openHour: 8, closeHour: 17 },
  electronics: { name: 'Toko Elektronik RT 04', shortName: 'Toko Elektronik', emoji: '🔌', openHour: 8, closeHour: 20 },
  sanitation: { name: 'Toko Sanitasi & K. Mandi', shortName: 'Toko Sanitasi', emoji: '🚿', openHour: 8, closeHour: 17 },
  decor_material: { name: 'Toko Cat, Dekor & Material', shortName: 'Toko Cat & Dekor', emoji: '🎨', openHour: 7, closeHour: 17 },
  pet: { name: 'Pet Shop RT 04', shortName: 'Pet Shop', emoji: '🐾', openHour: 9, closeHour: 18 },
};

export type MarketShopOpenStatus = 'open' | 'belum_buka' | 'sudah_tutup';

/** Apakah ruko `shop` sedang buka pada jam `hour` (0–24, boleh lebih/negatif). */
export function isMarketShopOpen(shop: MarketShopId, hour: number): boolean {
  const info = MARKET_SHOP_INFO[shop];
  return isWithinOpenHours(hour, info.openHour, info.closeHour);
}

/**
 * Status ruko pada jam tertentu: `open`, `belum_buka` (sebelum jam buka hari ini),
 * atau `sudah_tutup` (sudah lewat jam tutup).
 */
export function getMarketShopStatus(shop: MarketShopId, hour: number): MarketShopOpenStatus {
  const info = MARKET_SHOP_INFO[shop];
  if (isWithinOpenHours(hour, info.openHour, info.closeHour)) return 'open';
  const h = ((Number.isFinite(hour) ? hour : 0) % 24 + 24) % 24;
  if (info.openHour < info.closeHour) {
    return h < info.openHour ? 'belum_buka' : 'sudah_tutup';
  }
  if (info.openHour > info.closeHour) {
    // Ruko yang buka melewati tengah malam: jam sepi antara tutup dini hari sampai buka lagi.
    return h >= info.closeHour && h < info.openHour ? 'belum_buka' : 'sudah_tutup';
  }
  return 'open';
}

/** Format jam in-game menjadi dua digit, mis. 7 → "07.00", 17.5 → "17.30". */
export function formatMarketHour(hour: number): string {
  const safe = Number.isFinite(hour) ? hour : 0;
  const totalMinutes = Math.round((((safe % 24) + 24) % 24) * 60) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${hh < 10 ? '0' : ''}${hh}.${mm < 10 ? '0' : ''}${mm}`;
}

/** Rentang jam buka ruko, mis. "07.00 – 17.00". */
export function formatMarketShopHours(shop: MarketShopId): string {
  const info = MARKET_SHOP_INFO[shop];
  return `${formatMarketHour(info.openHour)} – ${formatMarketHour(info.closeHour)}`;
}

/**
 * Label prompt papan toko saat ruko tutup: bedakan "Toko Belum Buka" (masih pagi)
 * dan "Toko Sudah Tutup" (sudah lewat jam tutup), lengkap dengan jam bukanya.
 */
export function getMarketShopNoticeLabel(shop: MarketShopId, hour: number): string {
  const info = MARKET_SHOP_INFO[shop];
  const openLabel = formatMarketHour(info.openHour);
  const status = getMarketShopStatus(shop, hour);
  if (status === 'belum_buka') {
    return `Toko Belum Buka — ${info.shortName} (buka ${openLabel})`;
  }
  if (status === 'sudah_tutup') {
    return `Toko Sudah Tutup — ${info.shortName} (buka ${openLabel})`;
  }
  return `Beli di ${info.name}`;
}
