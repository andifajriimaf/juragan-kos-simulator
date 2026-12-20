// Aturan pure Pasar Kampung RT 04 v2 & Model Belanja Hybrid (Toko Pasar vs Toko Online +15% ongkir).
// Tanpa DOM / Three.js agar mudah dites & 100% backward-compatible dengan save lama.

import type { FurnitureType, GameState, PendingOnlineOrder } from '../../types.ts';
import { FURNITURE_CATALOG } from '../../data/data.ts';
import { getSeasonForDay, type WeatherId } from '../core/seasons.ts';
import { SEASONAL_FESTIVAL_DAY } from '../../story/events.ts';

/** Ongkos kirim Toko Online di HP (+15% dari harga normal Pasar RT 04). */
export const ONLINE_SHIPPING_FEE_RATE = 0.15;

/** Diskon Promo Harian Pasar RT 04 (-15% khusus belanja langsung di ruko yang sedang promo hari itu). */
export const MARKET_DAILY_PROMO_DISCOUNT_RATE = 0.15;

export type MarketPromoCategoryId =
  | 'seed'
  | 'fishing'
  | 'furniture'
  | 'electronics'
  | 'sanitation'
  | 'decor_material'
  | 'pet';

export interface DailyMarketPromoSpec {
  readonly category: MarketPromoCategoryId;
  readonly shopName: string;
  readonly emoji: string;
  readonly discountRate: number;
}

export const MARKET_DAILY_PROMO_POOL: readonly DailyMarketPromoSpec[] = [
  { category: 'pet', shopName: 'Pet Shop RT 04', emoji: '🐾', discountRate: MARKET_DAILY_PROMO_DISCOUNT_RATE },
  { category: 'seed', shopName: 'Kios Bibit & Tani RT 04', emoji: '🌱', discountRate: MARKET_DAILY_PROMO_DISCOUNT_RATE },
  { category: 'fishing', shopName: 'Toko Pancing & Tas RT 04', emoji: '🎣', discountRate: MARKET_DAILY_PROMO_DISCOUNT_RATE },
  { category: 'furniture', shopName: 'Toko Furnitur & Mebel', emoji: '🛋️', discountRate: MARKET_DAILY_PROMO_DISCOUNT_RATE },
  { category: 'electronics', shopName: 'Toko Elektronik RT 04', emoji: '🔌', discountRate: MARKET_DAILY_PROMO_DISCOUNT_RATE },
  { category: 'sanitation', shopName: 'Toko Sanitasi & K. Mandi', emoji: '🚿', discountRate: MARKET_DAILY_PROMO_DISCOUNT_RATE },
  { category: 'decor_material', shopName: 'Toko Cat, Dekor & Material', emoji: '🎨', discountRate: MARKET_DAILY_PROMO_DISCOUNT_RATE },
];

/** Deterministik: tentukan 1 ruko Pasar RT 04 yang mendapat Promo Harian Diskon 15% untuk hari tertentu. */
export function getDailyMarketPromo(day: number): DailyMarketPromoSpec {
  const safeDay = Number.isFinite(day) && day >= 1 ? Math.floor(day) : 1;
  const idx = (safeDay - 1) % MARKET_DAILY_PROMO_POOL.length;
  return MARKET_DAILY_PROMO_POOL[idx];
}

/** Cek apakah kategori ruko tertentu sedang Promo Diskon 15% hari ini. */
export function isMarketCategoryOnPromo(day: number, category: MarketPromoCategoryId): boolean {
  return getDailyMarketPromo(day).category === category;
}

/** Hitung harga belanja langsung di Pasar RT 04 dengan memperhitungkan Promo Harian (-15% bila ruko promo hari itu). */
export function applyMarketDailyPromoPrice(
  basePrice: number,
  day: number,
  category: MarketPromoCategoryId
): number {
  const safeBase = Number.isFinite(basePrice) && basePrice > 0 ? Math.round(basePrice) : 0;
  if (safeBase <= 0 || !isMarketCategoryOnPromo(day, category)) return safeBase;
  const discounted = safeBase * (1 - MARKET_DAILY_PROMO_DISCOUNT_RATE);
  return Math.max(500, Math.round(discounted / 500) * 500);
}

/** Petakan FurnitureType ke kategori ruko Pasar RT 04 untuk cek Promo Harian. */
export function getFurnitureMarketCategory(id: FurnitureType): MarketPromoCategoryId {
  if (id === 'kipas' || id === 'ac') return 'electronics';
  if (id === 'kloset' || id === 'shower' || id === 'wastafel') return 'sanitation';
  if (id === 'karpet' || id === 'tanaman' || id === 'poster') return 'decor_material';
  return 'furniture';
}

export const DECOR_PLANT_PRICES: Readonly<Record<'maple' | 'bonsai', number>> = {
  maple: 180_000,
  bonsai: 75_000,
};

export const DECOR_PLANT_LABELS: Readonly<Record<'maple' | 'bonsai', string>> = {
  maple: 'Japanese Maple',
  bonsai: 'Pohon Bonsai',
};

export interface OnlinePriceQuote {
  readonly basePrice: number;
  readonly shippingFee: number;
  readonly totalPrice: number;
}

export interface MarketPurchaseResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly label?: string;
  readonly costPaid?: number;
  readonly newStock?: number;
}

export interface OnlineOrderResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly label?: string;
  readonly basePrice?: number;
  readonly shippingFee?: number;
  readonly totalPrice?: number;
  readonly pendingCount?: number;
}

export interface OnlineDeliverySettlement {
  readonly delivered: boolean;
  readonly totalItems: number;
  readonly summaryLines: readonly string[];
}

/** Hitung harga pesan lewat Toko Online HP (harga normal + 15% ongkir, dibulatkan ke Rp 1.000 terdekat bila > 0). */
export function computeOnlinePrice(basePrice: number): OnlinePriceQuote {
  const safeBase = Number.isFinite(basePrice) && basePrice > 0 ? Math.round(basePrice) : 0;
  const shippingFee = safeBase > 0 ? Math.round((safeBase * ONLINE_SHIPPING_FEE_RATE) / 500) * 500 : 0;
  return {
    basePrice: safeBase,
    shippingFee,
    totalPrice: safeBase + shippingFee,
  };
}

/** Pastikan array `pendingOnlineOrders` terinisialisasi & aman untuk save lama / impor rusak. */
export function ensurePendingOnlineOrders(state: GameState): PendingOnlineOrder[] {
  if (!Array.isArray(state.pendingOnlineOrders)) {
    state.pendingOnlineOrders = [];
    return state.pendingOnlineOrders;
  }
  const cleaned: PendingOnlineOrder[] = [];
  for (let i = 0; i < state.pendingOnlineOrders.length; i++) {
    const raw = state.pendingOnlineOrders[i];
    if (!raw || typeof raw !== 'object') continue;
    if (raw.kind !== 'furniture' && raw.kind !== 'plant') continue;
    if (typeof raw.itemId !== 'string' || !raw.itemId) continue;
    let canonicalLabel: string | null = null;
    if (raw.kind === 'furniture') {
      const spec = FURNITURE_CATALOG.find((c) => c.id === raw.itemId);
      if (!spec) continue;
      canonicalLabel = spec.name;
    } else if (raw.itemId === 'bonsai' || raw.itemId === 'maple') {
      canonicalLabel = DECOR_PLANT_LABELS[raw.itemId];
    } else {
      continue;
    }
    const qty = typeof raw.quantity === 'number' && Number.isFinite(raw.quantity) ? Math.max(1, Math.floor(raw.quantity)) : 1;
    const basePrice = typeof raw.basePrice === 'number' && Number.isFinite(raw.basePrice) ? Math.max(0, Math.round(raw.basePrice)) : 0;
    const shippingFee = typeof raw.shippingFee === 'number' && Number.isFinite(raw.shippingFee) ? Math.max(0, Math.round(raw.shippingFee)) : 0;
    const orderedDay = typeof raw.orderedDay === 'number' && Number.isFinite(raw.orderedDay) ? Math.max(1, Math.floor(raw.orderedDay)) : state.day;
    const roomIndex =
      typeof raw.roomIndex === 'number' && Number.isFinite(raw.roomIndex) && raw.roomIndex >= 0
        ? Math.floor(raw.roomIndex)
        : undefined;
    cleaned.push({
      id: typeof raw.id === 'string' && raw.id ? raw.id : `ord_${orderedDay}_${i}`,
      kind: raw.kind,
      itemId: raw.itemId,
      label: canonicalLabel,
      quantity: qty,
      basePrice,
      shippingFee,
      orderedDay,
      ...(roomIndex !== undefined ? { roomIndex } : {}),
    });
  }
  state.pendingOnlineOrders = cleaned;
  return state.pendingOnlineOrders;
}

/** Cek apakah item tertentu sudah memiliki pesanan online pending (opsional per `roomIndex`). */
export function hasPendingOnlineOrder(
  state: GameState,
  kind: 'furniture' | 'plant',
  itemId: string,
  roomIndex?: number
): boolean {
  const list = state.pendingOnlineOrders;
  if (!Array.isArray(list) || list.length === 0) return false;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    if (!o || o.kind !== kind || o.itemId !== itemId) continue;
    if (roomIndex === undefined || o.roomIndex === roomIndex) return true;
  }
  return false;
}

/** Total unit barang pesanan online yang sedang dikirim kurir menuju besok pagi. */
export function getPendingOnlineOrderCount(state: GameState): number {
  const list = state.pendingOnlineOrders;
  if (!Array.isArray(list) || list.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < list.length; i++) {
    const q = list[i]?.quantity;
    if (typeof q === 'number' && Number.isFinite(q) && q > 0) total += Math.floor(q);
  }
  return total;
}

/** Beli furnitur/elektronik/sanitasi/dekor langsung di ruko Pasar RT 04 (harga normal atau -15% saat Promo Harian ruko, langsung masuk stok gudang). */
export function buyFurnitureInMarket(
  state: GameState,
  id: FurnitureType,
  quantity = 1
): MarketPurchaseResult {
  const spec = FURNITURE_CATALOG.find((c) => c.id === id);
  if (!spec) return { ok: false, reason: 'Barang tidak ditemukan di katalog.' };
  const qty = Math.max(1, Math.min(20, Math.floor(Number.isFinite(quantity) ? quantity : 1)));
  const category = getFurnitureMarketCategory(id);
  const unitPrice = applyMarketDailyPromoPrice(spec.price, state.day, category);
  const cost = state.testMode ? 0 : unitPrice * qty;
  if (state.money < cost) {
    return { ok: false, reason: `Saldo kurang! Butuh Rp ${cost.toLocaleString('id-ID')}.` };
  }
  state.money -= cost;
  const nextStock = (state.inventory[id] ?? 0) + qty;
  state.inventory[id] = nextStock;
  return {
    ok: true,
    label: spec.name,
    costPaid: cost,
    newStock: nextStock,
  };
}

/** Pesan furnitur lewat Toko Online HP (+15% ongkir, masuk `pendingOnlineOrders` dan tiba besok pagi). */
export function orderFurnitureOnline(
  state: GameState,
  id: FurnitureType,
  quantity = 1,
  roomIndex?: number
): OnlineOrderResult {
  const spec = FURNITURE_CATALOG.find((c) => c.id === id);
  if (!spec) return { ok: false, reason: 'Barang tidak ditemukan di katalog.' };
  const qty = Math.max(1, Math.min(20, Math.floor(Number.isFinite(quantity) ? quantity : 1)));
  const quote = computeOnlinePrice(spec.price * qty);
  const cost = state.testMode ? 0 : quote.totalPrice;
  if (state.money < cost) {
    return {
      ok: false,
      reason: `Saldo kurang! Harga online +15% ongkir Rp ${quote.totalPrice.toLocaleString('id-ID')}.`,
    };
  }
  state.money -= cost;
  const orders = ensurePendingOnlineOrders(state);
  orders.push({
    id: `ord_${state.day}_${orders.length + 1}_${id}`,
    kind: 'furniture',
    itemId: id,
    label: spec.name,
    quantity: qty,
    basePrice: quote.basePrice,
    shippingFee: state.testMode ? 0 : quote.shippingFee,
    orderedDay: state.day,
    ...(typeof roomIndex === 'number' && Number.isFinite(roomIndex) && roomIndex >= 0
      ? { roomIndex: Math.floor(roomIndex) }
      : {}),
  });
  return {
    ok: true,
    label: spec.name,
    basePrice: quote.basePrice,
    shippingFee: state.testMode ? 0 : quote.shippingFee,
    totalPrice: cost,
    pendingCount: getPendingOnlineOrderCount(state),
  };
}

/** Beli tanaman hias halaman (Japanese Maple / Bonsai) langsung di Toko Cat, Dekor & Material Pasar RT 04 (harga normal / -15% saat Promo Harian, langsung masuk stok). */
export function buyPlantInMarket(state: GameState, kind: 'maple' | 'bonsai'): MarketPurchaseResult {
  const basePrice = applyMarketDailyPromoPrice(DECOR_PLANT_PRICES[kind], state.day, 'decor_material');
  const label = DECOR_PLANT_LABELS[kind];
  const cost = state.testMode ? 0 : basePrice;
  if (state.money < cost) {
    return { ok: false, reason: `Saldo kurang! Butuh Rp ${cost.toLocaleString('id-ID')}.` };
  }
  state.money -= cost;
  if (!state.plantStock) state.plantStock = { bonsai: 0, maple: 0 };
  state.plantStock[kind] = (state.plantStock[kind] || 0) + 1;
  return {
    ok: true,
    label,
    costPaid: cost,
    newStock: state.plantStock[kind],
  };
}

/** Pesan tanaman hias lewat Toko Online HP (+15% ongkir, tiba besok pagi). */
export function orderPlantOnline(state: GameState, kind: 'maple' | 'bonsai'): OnlineOrderResult {
  const basePrice = DECOR_PLANT_PRICES[kind];
  const label = DECOR_PLANT_LABELS[kind];
  const quote = computeOnlinePrice(basePrice);
  const cost = state.testMode ? 0 : quote.totalPrice;
  if (state.money < cost) {
    return {
      ok: false,
      reason: `Saldo kurang! Harga online +15% ongkir Rp ${quote.totalPrice.toLocaleString('id-ID')}.`,
    };
  }
  state.money -= cost;
  const orders = ensurePendingOnlineOrders(state);
  orders.push({
    id: `ord_${state.day}_${orders.length + 1}_${kind}`,
    kind: 'plant',
    itemId: kind,
    label,
    quantity: 1,
    basePrice: quote.basePrice,
    shippingFee: state.testMode ? 0 : quote.shippingFee,
    orderedDay: state.day,
  });
  return {
    ok: true,
    label,
    basePrice: quote.basePrice,
    shippingFee: state.testMode ? 0 : quote.shippingFee,
    totalPrice: cost,
    pendingCount: getPendingOnlineOrderCount(state),
  };
}

/** Kirim & masukkan seluruh pesanan Toko Online yang pending ke stok gudang saat pagi hari baru tiba. */
export function deliverPendingOnlineOrdersMorning(state: GameState): OnlineDeliverySettlement {
  const orders = ensurePendingOnlineOrders(state);
  if (orders.length === 0) {
    return { delivered: false, totalItems: 0, summaryLines: [] };
  }
  const countsByLabel = new Map<string, number>();
  let totalItems = 0;
  for (let i = 0; i < orders.length; i++) {
    const ord = orders[i];
    if (ord.kind === 'furniture') {
      const ft = ord.itemId as FurnitureType;
      state.inventory[ft] = (state.inventory[ft] ?? 0) + ord.quantity;
    } else if (ord.kind === 'plant') {
      const pk = ord.itemId === 'maple' ? 'maple' : 'bonsai';
      if (!state.plantStock) state.plantStock = { bonsai: 0, maple: 0 };
      state.plantStock[pk] = (state.plantStock[pk] || 0) + ord.quantity;
    }
    totalItems += ord.quantity;
    countsByLabel.set(ord.label, (countsByLabel.get(ord.label) ?? 0) + ord.quantity);
  }
  state.pendingOnlineOrders = [];
  const summaryLines: string[] = [];
  for (const [label, qty] of countsByLabel.entries()) {
    summaryLines.push(`${label} ×${qty}`);
  }
  return {
    delivered: totalItems > 0,
    totalItems,
    summaryLines,
  };
}

export interface MarketKeeperDialogue {
  readonly speaker: string;
  readonly quote: string;
  readonly isFestivalCountdown: boolean;
}

const SEASON_FESTIVAL_NAMES: Readonly<Record<'spring' | 'summer' | 'autumn' | 'winter', string>> = {
  spring: 'Festival Panen & Sakura RT 04',
  summer: 'Pesta Lampion & Bakar Ikan RT 04',
  autumn: 'Pasar Malam & Kenduri Gugur RT 04',
  winter: 'Malam Hangat & Festival Salju RT 04',
};

/**
 * Obrolan slice-of-life penjaga kios Pasar Kampung RT 04 (termasuk hitung mundur H-2 s.d. H-0 festival musiman).
 */
export function getMarketKeeperDialogue(
  day: number,
  weather: WeatherId | undefined,
  shopKind: 'seed' | 'fishing'
): MarketKeeperDialogue {
  const safeDay = Number.isFinite(day) && day >= 1 ? Math.floor(day) : 1;
  const season = getSeasonForDay(safeDay);
  const daysUntilFestival = SEASONAL_FESTIVAL_DAY - season.dayInSeason;
  const festName = SEASON_FESTIVAL_NAMES[season.id];
  const speaker = shopKind === 'seed' ? 'Pak Tani (Kios Bibit RT 04)' : 'Mang Dede (Toko Pancing RT 04)';

  if (daysUntilFestival >= 0 && daysUntilFestival <= 2) {
    const countdown = daysUntilFestival === 0 ? 'hari ini' : `H-${daysUntilFestival}`;
    const quote =
      shopKind === 'seed'
        ? `"${countdown} menuju ${festName}, Juragan! Warga sudah pada nyiapin hasil kebun terbaik — stok bibit musiman lagi laris manis nih!"`
        : `"${countdown} lagi ${festName}, Juragan! Danau Lahan Kiri lagi ramai ikan besar, siap-siap bawa tangkapan mantap ya!"`;
    return { speaker, quote, isFestivalCountdown: true };
  }

  if (weather === 'rain') {
    return {
      speaker,
      quote:
        shopKind === 'seed'
          ? '"Hujan turun enak banget buat kebun, Juragan! Bedeng otomatis tersiram, pas juga buat tanam Sawi & Bayam musiman."'
          : '"Gerimis begini ikan di danau biasanya suka naik ke permukaan, Juragan. Cobain lempar pancing sore ini!"',
      isFestivalCountdown: false,
    };
  }
  if (weather === 'snow' || season.id === 'winter') {
    return {
      speaker,
      quote:
        shopKind === 'seed'
          ? '"Udara salju dingin begini, bibit Wortel & Lobak lagi subur-suburnya, Juragan! Pakai Pupuk Subur biar peluang Panen Emas ★ makin tinggi."'
          : '"Musim salju air danau mulai membeku, Juragan — kalau dapat Gurame Babon, Bang Ucok pasti berani bayar mahal!"',
      isFestivalCountdown: false,
    };
  }
  return {
    speaker,
    quote:
      shopKind === 'seed'
        ? `"Selamat pagi, Juragan! ${season.label} begini enak buat rawat kebun — rajin siram & beri pupuk biar panen Kualitas Emas ★!"`
        : `"Halo Juragan! Jangan lupa cek Hot Item Bang Ucok hari ini sebelum mancing di Danau Lahan Kiri, lumayan banget bonus +35%-nya!"`,
    isFestivalCountdown: false,
  };
}
