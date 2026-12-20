// Pasar Loak Akhir Pekan RT 04 (#37):
// Setiap akhir pekan (Sabtu–Minggu / hari ke-6 & ke-7 tiap pekan) muncul 3 penawaran
// furnitur bekas diskon 35–50% (kondisi 65%, butuh servis ringan) & dekorasi kolektor
// terbatas di tab Toko Online (`shopTab.ts`).

import type { FurnitureType, GameState, YardDecorId } from '../../types.ts';
import { FURNITURE_CATALOG, YARD_DECOR_CATALOG } from '../../data/data.ts';

export const FLEA_MARKET_USED_CONDITION = 65;

export interface FleaMarketOffer {
  readonly id: string;
  readonly storageKey: string;
  readonly kind: 'furniture' | 'decor';
  readonly itemId: FurnitureType | YardDecorId;
  readonly name: string;
  readonly originalPrice: number;
  readonly discountPct: number;
  readonly price: number;
  readonly conditionPct: number;
  readonly bought: boolean;
  readonly note: string;
}

/** True pada akhir pekan (Sabtu = hari ke-6, Minggu = hari ke-7 tiap pekan). */
export function isWeekendFleaMarketDay(day: number): boolean {
  const safeDay = Math.max(1, Math.floor(day));
  const dow = ((safeDay - 1) % 7) + 1;
  return dow === 6 || dow === 7;
}

/** Sisa hari menuju Sabtu Pasar Loak berikutnya (0 jika sedang akhir pekan). */
export function getDaysUntilFleaMarket(day: number): number {
  const safeDay = Math.max(1, Math.floor(day));
  const dow = ((safeDay - 1) % 7) + 1;
  if (dow === 6 || dow === 7) return 0;
  return 6 - dow;
}

/** Indeks pekan saat ini (0 untuk hari 1–7, 1 untuk hari 8–14, dst). */
export function getFleaMarketWeekIndex(day: number): number {
  return Math.floor(Math.max(0, Math.floor(day) - 1) / 7);
}

/**
 * Daftar 3 penawaran Pasar Loak Akhir Pekan RT 04 untuk pekan berjalan:
 * - 2 furnitur bekas diskon 35–50% (kondisi 65%, perlu servis ringan)
 * - 1 dekorasi kolektor terbatas diskon 40% (atau furnitur bekas ke-3 bila semua dekor sudah dimiliki)
 */
export function getWeekendFleaMarketOffers(
  state: Pick<GameState, 'day' | 'yardDecor' | 'fleaMarketBought'>
): FleaMarketOffer[] {
  if (!isWeekendFleaMarketDay(state.day)) return [];
  const weekIdx = getFleaMarketWeekIndex(state.day);
  const boughtMap = state.fleaMarketBought ?? {};
  const offers: FleaMarketOffer[] = [];

  const furniturePool = FURNITURE_CATALOG.filter((f) => f.price >= 120_000);
  const discounts = [35, 45, 50];
  const pickCount = 2;

  for (let i = 0; i < pickCount && furniturePool.length > 0; i++) {
    const item = furniturePool[(weekIdx * 3 + i * 5) % furniturePool.length];
    const discountPct = discounts[(weekIdx + i) % discounts.length];
    const price = Math.max(25_000, Math.round((item.price * (100 - discountPct)) / 100 / 5_000) * 5_000);
    const id = `furn_${i}_${item.id}`;
    const storageKey = `${weekIdx}:${id}`;
    offers.push({
      id,
      storageKey,
      kind: 'furniture',
      itemId: item.id,
      name: `${item.name} (Bekas)`,
      originalPrice: item.price,
      discountPct,
      price,
      conditionPct: FLEA_MARKET_USED_CONDITION,
      bought: Boolean(boughtMap[storageKey]),
      note: `Kondisi ${FLEA_MARKET_USED_CONDITION}% — perlu servis ringan`,
    });
  }

  const unownedDecor = YARD_DECOR_CATALOG.filter((d) => !state.yardDecor?.[d.id]);
  if (unownedDecor.length > 0) {
    const decor = unownedDecor[weekIdx % unownedDecor.length];
    const discountPct = 40;
    const price = Math.max(50_000, Math.round((decor.price * (100 - discountPct)) / 100 / 5_000) * 5_000);
    const id = `decor_${decor.id}`;
    const storageKey = `${weekIdx}:${id}`;
    offers.push({
      id,
      storageKey,
      kind: 'decor',
      itemId: decor.id,
      name: `${decor.name} (Kolektor)`,
      originalPrice: decor.price,
      discountPct,
      price,
      conditionPct: 100,
      bought: Boolean(boughtMap[storageKey]),
      note: 'Edisi kolektor akhir pekan RT 04',
    });
  } else if (furniturePool.length > 2) {
    const item = furniturePool[(weekIdx * 3 + 11) % furniturePool.length];
    const discountPct = 50;
    const price = Math.max(25_000, Math.round((item.price * (100 - discountPct)) / 100 / 5_000) * 5_000);
    const id = `furn_2_${item.id}`;
    const storageKey = `${weekIdx}:${id}`;
    offers.push({
      id,
      storageKey,
      kind: 'furniture',
      itemId: item.id,
      name: `${item.name} (Bekas)`,
      originalPrice: item.price,
      discountPct,
      price,
      conditionPct: FLEA_MARKET_USED_CONDITION,
      bought: Boolean(boughtMap[storageKey]),
      note: `Kondisi ${FLEA_MARKET_USED_CONDITION}% — perlu servis ringan`,
    });
  }

  return offers;
}

export interface FleaMarketPurchaseResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly offer?: FleaMarketOffer;
  readonly pricePaid: number;
  readonly roomId?: number;
}

/** Beli barang dari Pasar Loak Akhir Pekan RT 04 (furnitur bekas langsung terpasang 65% di kamar terpilih, atau dekorasi halaman). */
export function buyWeekendFleaMarketOffer(
  state: GameState,
  offerId: string,
  roomIndex: number
): FleaMarketPurchaseResult {
  const offers = getWeekendFleaMarketOffers(state);
  const offer = offers.find((o) => o.id === offerId);
  if (!offer) {
    return { ok: false, reason: 'Penawaran Pasar Loak sudah tutup atau tidak tersedia.', pricePaid: 0 };
  }
  if (offer.bought) {
    return { ok: false, reason: 'Barang ini sudah dibeli pada akhir pekan ini.', offer, pricePaid: 0 };
  }
  const effectivePrice = state.testMode ? 0 : offer.price;
  if (!state.testMode && state.money < effectivePrice) {
    return {
      ok: false,
      reason: `Saldo kurang! Butuh Rp ${offer.price.toLocaleString('id-ID')}.`,
      offer,
      pricePaid: 0,
    };
  }

  if (offer.kind === 'furniture') {
    const room = state.rooms[roomIndex];
    if (!room) {
      return { ok: false, reason: 'Pilih kamar tujuan terlebih dahulu.', offer, pricePaid: 0 };
    }
    const ft = offer.itemId as FurnitureType;
    if (room.furniture[ft]) {
      return {
        ok: false,
        reason: `Kamar ${room.id} sudah memiliki furnitur ini — pilih kamar lain di atas.`,
        offer,
        pricePaid: 0,
      };
    }
    state.money -= effectivePrice;
    state.totalSpent = (state.totalSpent ?? 0) + effectivePrice;
    room.furniture[ft] = true;
    if (!room.furnitureCondition) room.furnitureCondition = {};
    room.furnitureCondition[ft] = FLEA_MARKET_USED_CONDITION;
    if (!state.fleaMarketBought) state.fleaMarketBought = {};
    state.fleaMarketBought[offer.storageKey] = true;
    return { ok: true, offer, pricePaid: effectivePrice, roomId: room.id };
  }

  const decorId = offer.itemId as YardDecorId;
  if (state.yardDecor?.[decorId]) {
    return { ok: false, reason: 'Dekorasi kolektor ini sudah kamu miliki.', offer, pricePaid: 0 };
  }
  state.money -= effectivePrice;
  state.totalSpent = (state.totalSpent ?? 0) + effectivePrice;
  if (!state.yardDecor) state.yardDecor = {};
  state.yardDecor[decorId] = true;
  if (!state.fleaMarketBought) state.fleaMarketBought = {};
  state.fleaMarketBought[offer.storageKey] = true;
  return { ok: true, offer, pricePaid: effectivePrice };
}
