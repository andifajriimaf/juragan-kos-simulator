// Logika murni Kotak Kirim (Shipping Bin ala Harvest Moon) di Lahan Kiri.
// Pemain menyetor hasil panen kebun & tangkapan ikan ke kotak; setiap pagi saat ganti hari,
// pengepul/kurir Bang Ucok menjemput & mencairkan saldo dengan bonus harga pengepul + borongan.

import type {
  GameState,
  LeftLotShippingBinState,
  ShippingBinItem,
  ShippingBinSource,
} from '../../types.ts';

/** Bonus dasar setor ke pengepul Bang Ucok (+15% di atas harga jual langsung). */
export const SHIPPING_BIN_COLLECTOR_BONUS_RATE = 0.15;

/** Minimal jumlah item di kotak agar mendapat bonus borongan tambahan (+10%). */
export const SHIPPING_BIN_BULK_THRESHOLD = 3;
export const SHIPPING_BIN_BULK_BONUS_RATE = 0.10;

export interface ShippingBinQuote {
  itemCount: number;
  baseTotal: number;
  collectorBonus: number;
  bulkBonus: number;
  totalPayout: number;
  bonusPercent: number;
}

export interface ShippingBinDepositResult {
  ok: boolean;
  reason?: string;
  quote: ShippingBinQuote;
}

export interface ShippingBinSettlementResult extends ShippingBinQuote {
  settled: boolean;
  itemSummary: string;
}

export function createInitialShippingBinState(): LeftLotShippingBinState {
  return {
    items: [],
    totalShippedCount: 0,
    totalShippedEarned: 0,
    lastPayoutDay: null,
    lastPayoutAmount: 0,
  };
}

function isValidSource(src: unknown): src is ShippingBinSource {
  return src === 'garden' || src === 'fishing';
}

function sanitizeShippingLabel(raw: string): string {
  return raw.replace(/[<>&"']/g, '').trim().slice(0, 60);
}

/** Pastikan `state.leftLotShippingBin` valid & aman terhadap save lama/impor. */
export function ensureLeftLotShippingBin(state: GameState): LeftLotShippingBinState {
  if (
    !state.leftLotShippingBin ||
    typeof state.leftLotShippingBin !== 'object' ||
    Array.isArray(state.leftLotShippingBin)
  ) {
    state.leftLotShippingBin = createInitialShippingBinState();
    return state.leftLotShippingBin;
  }
  const bin = state.leftLotShippingBin;
  if (!Array.isArray(bin.items)) {
    bin.items = [];
  } else {
    const clean: ShippingBinItem[] = [];
    for (let i = 0; i < bin.items.length; i++) {
      const it = bin.items[i];
      if (!it || typeof it !== 'object') continue;
      if (!isValidSource(it.source)) continue;
      if (typeof it.itemId !== 'string' || !it.itemId) continue;
      if (typeof it.label !== 'string') continue;
      const safeLabel = sanitizeShippingLabel(it.label);
      if (!safeLabel) continue;
      if (!Number.isFinite(it.basePrice) || it.basePrice <= 0) continue;
      const qty = Math.floor(it.quantity);
      if (!Number.isFinite(qty) || qty <= 0) continue;
      clean.push({
        source: it.source,
        itemId: it.itemId,
        label: safeLabel,
        basePrice: Math.round(it.basePrice),
        quantity: qty,
      });
    }
    bin.items = clean;
  }
  if (!Number.isFinite(bin.totalShippedCount) || bin.totalShippedCount < 0) {
    bin.totalShippedCount = 0;
  }
  if (!Number.isFinite(bin.totalShippedEarned) || bin.totalShippedEarned < 0) {
    bin.totalShippedEarned = 0;
  }
  if (bin.lastPayoutDay !== null && bin.lastPayoutDay !== undefined && !Number.isFinite(bin.lastPayoutDay)) {
    bin.lastPayoutDay = null;
  }
  if (bin.lastPayoutAmount !== undefined && (!Number.isFinite(bin.lastPayoutAmount) || bin.lastPayoutAmount < 0)) {
    bin.lastPayoutAmount = 0;
  }
  return bin;
}

export function getShippingBinItemCount(bin?: LeftLotShippingBinState | null): number {
  if (!bin || !Array.isArray(bin.items)) return 0;
  let count = 0;
  for (let i = 0; i < bin.items.length; i++) {
    const q = bin.items[i]?.quantity ?? 0;
    if (Number.isFinite(q) && q > 0) count += Math.floor(q);
  }
  return count;
}

export function calculateShippingBinPayout(bin?: LeftLotShippingBinState | null): ShippingBinQuote {
  if (!bin || !Array.isArray(bin.items) || bin.items.length === 0) {
    return {
      itemCount: 0,
      baseTotal: 0,
      collectorBonus: 0,
      bulkBonus: 0,
      totalPayout: 0,
      bonusPercent: 0,
    };
  }
  let itemCount = 0;
  let baseTotal = 0;
  for (let i = 0; i < bin.items.length; i++) {
    const it = bin.items[i];
    if (!it || !Number.isFinite(it.basePrice) || !Number.isFinite(it.quantity)) continue;
    const qty = Math.floor(it.quantity);
    if (qty <= 0 || it.basePrice <= 0) continue;
    itemCount += qty;
    baseTotal += Math.round(it.basePrice) * qty;
  }
  if (itemCount <= 0 || baseTotal <= 0) {
    return {
      itemCount: 0,
      baseTotal: 0,
      collectorBonus: 0,
      bulkBonus: 0,
      totalPayout: 0,
      bonusPercent: 0,
    };
  }
  const collectorBonus = Math.round(baseTotal * SHIPPING_BIN_COLLECTOR_BONUS_RATE);
  const qualifiesBulk = itemCount >= SHIPPING_BIN_BULK_THRESHOLD;
  const bulkBonus = qualifiesBulk ? Math.round(baseTotal * SHIPPING_BIN_BULK_BONUS_RATE) : 0;
  const totalPayout = baseTotal + collectorBonus + bulkBonus;
  const bonusPercent = Math.round(
    (SHIPPING_BIN_COLLECTOR_BONUS_RATE + (qualifiesBulk ? SHIPPING_BIN_BULK_BONUS_RATE : 0)) * 100
  );
  return {
    itemCount,
    baseTotal,
    collectorBonus,
    bulkBonus,
    totalPayout,
    bonusPercent,
  };
}

/** Hitung estimasi harga satu item bila disetor ke Kotak Kirim (minimal bonus dasar +15%). */
export function getEstimatedShippingUnitPrice(basePrice: number): number {
  if (!Number.isFinite(basePrice) || basePrice <= 0) return 0;
  return Math.round(basePrice * (1 + SHIPPING_BIN_COLLECTOR_BONUS_RATE));
}

export function depositToShippingBin(
  state: GameState,
  source: ShippingBinSource,
  itemId: string,
  label: string,
  basePrice: number,
  quantity = 1
): ShippingBinDepositResult {
  const bin = ensureLeftLotShippingBin(state);
  const qty = Math.floor(quantity);
  const safeLabel = typeof label === 'string' ? sanitizeShippingLabel(label) : '';
  if (!isValidSource(source) || !itemId || !safeLabel || !Number.isFinite(basePrice) || basePrice <= 0 || qty <= 0) {
    return {
      ok: false,
      reason: 'Barang tidak valid untuk dimasukkan ke Kotak Kirim.',
      quote: calculateShippingBinPayout(bin),
    };
  }
  const existing = bin.items.find((it) => it.source === source && it.itemId === itemId);
  if (existing) {
    existing.quantity += qty;
    existing.basePrice = Math.round(basePrice);
    existing.label = safeLabel;
  } else {
    bin.items.push({
      source,
      itemId,
      label: safeLabel,
      basePrice: Math.round(basePrice),
      quantity: qty,
    });
  }
  return {
    ok: true,
    quote: calculateShippingBinPayout(bin),
  };
}

/**
 * Pencairan otomatis setiap pagi saat ganti hari:
 * Bang Ucok menjemput seluruh isi Kotak Kirim, membayar ke saldo pemain, lalu mengosongkan kotak.
 */
export function settleShippingBinMorning(state: GameState): ShippingBinSettlementResult {
  const bin = ensureLeftLotShippingBin(state);
  const quote = calculateShippingBinPayout(bin);
  if (quote.itemCount <= 0 || quote.totalPayout <= 0) {
    bin.items = [];
    return {
      settled: false,
      ...quote,
      itemSummary: '',
    };
  }
  const summaryParts: string[] = [];
  for (let i = 0; i < bin.items.length; i++) {
    const it = bin.items[i];
    summaryParts.push(`${it.label} ×${it.quantity}`);
  }
  const itemSummary = summaryParts.join(', ');

  state.money += quote.totalPayout;
  state.totalEarned += quote.totalPayout;
  bin.totalShippedCount += quote.itemCount;
  bin.totalShippedEarned += quote.totalPayout;
  bin.lastPayoutDay = Number.isFinite(state.day) ? state.day + 1 : 1;
  bin.lastPayoutAmount = quote.totalPayout;
  bin.items = [];

  return {
    settled: true,
    ...quote,
    itemSummary,
  };
}
