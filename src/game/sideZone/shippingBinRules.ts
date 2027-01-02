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

/** Bonus Permintaan Pengepul Harian (Hot Item Bang Ucok +35% di atas harga dasar item tersebut). */
export const SHIPPING_BIN_HOT_ITEM_BONUS_RATE = 0.35;

export interface DailyHotItemSpec {
  readonly itemId: string;
  readonly source: ShippingBinSource;
  readonly label: string;
  readonly emoji: string;
  readonly bonusRate: number;
}

const DAILY_HOT_ITEM_POOL: readonly DailyHotItemSpec[] = [
  { itemId: 'kangkung', source: 'garden', label: 'Kangkung', emoji: '🥬', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
  { itemId: 'lele', source: 'fishing', label: 'Ikan Lele Lokal', emoji: '🐟', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
  { itemId: 'tomat', source: 'garden', label: 'Tomat Segar', emoji: '🍅', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
  { itemId: 'nila', source: 'fishing', label: 'Ikan Nila Segar', emoji: '🐠', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
  { itemId: 'jagung', source: 'garden', label: 'Jagung Manis', emoji: '🌽', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
  { itemId: 'sawi', source: 'garden', label: 'Sawi & Bayam', emoji: '🥬', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
  { itemId: 'gurame', source: 'fishing', label: 'Gurame Babon', emoji: '🐡', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
  { itemId: 'cabai', source: 'garden', label: 'Cabai Rawit', emoji: '🌶️', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
  { itemId: 'wortel', source: 'garden', label: 'Wortel & Lobak', emoji: '🥕', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
  { itemId: 'patin', source: 'fishing', label: 'Ikan Patin Sungai', emoji: '🐟', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
];

const EXPANSION_HOT_ITEMS: Readonly<Record<'extra_veggie' | 'greenhouse', readonly DailyHotItemSpec[]>> = {
  extra_veggie: [
    { itemId: 'exp_extra_veggie', source: 'garden', label: 'Hasil Full Lahan Tanah', emoji: '🥬', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
  ],
  greenhouse: [
    { itemId: 'exp_greenhouse', source: 'garden', label: 'Panen Rumah Kaca', emoji: '🌿', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
    { itemId: 'artisan_selai_buah', source: 'garden', label: 'Selai Buah (Olahan 2×)', emoji: '🍓', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
    { itemId: 'artisan_ikan_asap', source: 'fishing', label: 'Ikan Asap (Olahan 2×)', emoji: '🔥', bonusRate: SHIPPING_BIN_HOT_ITEM_BONUS_RATE },
  ],
};

/** Kumpulkan pool Hot Item aktif untuk state tertentu (otomatis ikutkan hasil petak ekspansi & olahan bila sudah terbuka). */
export function getEligibleHotItemPool(state?: GameState | null): readonly DailyHotItemSpec[] {
  const plots = state?.leftLotExpansion?.plots;
  if (!plots) return DAILY_HOT_ITEM_POOL;
  const hasSoil = Boolean(plots.extra_veggie?.unlocked || plots.fruit_orchard?.unlocked);
  const hasGh = Boolean(plots.greenhouse?.unlocked || plots.fish_smokehouse?.unlocked);
  if (!hasSoil && !hasGh) return DAILY_HOT_ITEM_POOL;
  const pool: DailyHotItemSpec[] = [...DAILY_HOT_ITEM_POOL];
  if (hasSoil) pool.push(...EXPANSION_HOT_ITEMS.extra_veggie);
  if (hasGh) pool.push(...EXPANSION_HOT_ITEMS.greenhouse);
  return pool;
}

/** Deterministik: tentukan Hot Item Bang Ucok (+35%) untuk hari tertentu (ikutkan hasil ekspansi bila sudah terbuka). */
export function getDailyHotItem(day: number, state?: GameState | null): DailyHotItemSpec {
  const safeDay = Number.isFinite(day) && day >= 1 ? Math.floor(day) : 1;
  const pool = getEligibleHotItemPool(state);
  const bin = state?.leftLotShippingBin;
  if (bin && bin.lockedHotItemDay === safeDay && typeof bin.lockedHotItemId === 'string') {
    const locked = pool.find((it) => it.itemId === bin.lockedHotItemId);
    if (locked) return locked;
  }
  const idx = (safeDay - 1) % pool.length;
  // Alternate the order after a full round. Each item keeps one turn per round,
  // and the first item stays fixed to avoid repeats across the boundary.
  const reverse = Math.floor((safeDay - 1) / pool.length) % 2 === 1;
  return pool[reverse && idx > 0 ? pool.length - idx : idx];
}

/** Cek apakah item Kotak Kirim (termasuk varian Kualitas Emas `:gold` & Ikan Babon `:trophy`) cocok dengan Hot Item harian. */
export function matchesHotItem(itemId: string, hotItemId: string): boolean {
  return itemId === hotItemId || itemId === `${hotItemId}:gold` || itemId === `${hotItemId}:trophy`;
}

/** Hitung bonus permanen pengepul dari Milestone Buku Koleksi / Album RT 04 (+5% untuk 50%, +10% total untuk 100%). */
export function getAlbumCollectorBonusRate(state?: GameState | null): number {
  const claimed = state?.story?.claimedAlbumMilestones;
  if (!Array.isArray(claimed) || claimed.length === 0) return 0;
  if (claimed.includes('full')) return 0.10;
  if (claimed.includes('half')) return 0.05;
  return 0;
}

export interface ShippingBinQuote {
  itemCount: number;
  baseTotal: number;
  collectorBonus: number;
  bulkBonus: number;
  hotItemBonus: number;
  hotItemLabel?: string;
  albumBonus: number;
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
  isNewRecord?: boolean;
  bangUcokDialogue?: string;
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
  if (bin.bestPayoutAmount !== undefined && (!Number.isFinite(bin.bestPayoutAmount) || bin.bestPayoutAmount < 0)) {
    bin.bestPayoutAmount = 0;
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

export function calculateShippingBinPayout(
  bin?: LeftLotShippingBinState | null,
  hotItemDay?: number,
  albumBonusRate = 0,
  state?: GameState | null
): ShippingBinQuote {
  if (!bin || !Array.isArray(bin.items) || bin.items.length === 0) {
    return {
      itemCount: 0,
      baseTotal: 0,
      collectorBonus: 0,
      bulkBonus: 0,
      hotItemBonus: 0,
      albumBonus: 0,
      totalPayout: 0,
      bonusPercent: 0,
    };
  }
  const hotSpec = hotItemDay !== undefined ? getDailyHotItem(hotItemDay, state) : null;
  let itemCount = 0;
  let baseTotal = 0;
  let hotBaseTotal = 0;
  for (let i = 0; i < bin.items.length; i++) {
    const it = bin.items[i];
    if (!it || !Number.isFinite(it.basePrice) || !Number.isFinite(it.quantity)) continue;
    const qty = Math.floor(it.quantity);
    if (qty <= 0 || it.basePrice <= 0) continue;
    const lineBase = Math.round(it.basePrice) * qty;
    itemCount += qty;
    baseTotal += lineBase;
    if (hotSpec && matchesHotItem(it.itemId, hotSpec.itemId)) {
      hotBaseTotal += lineBase;
    }
  }
  if (itemCount <= 0 || baseTotal <= 0) {
    return {
      itemCount: 0,
      baseTotal: 0,
      collectorBonus: 0,
      bulkBonus: 0,
      hotItemBonus: 0,
      albumBonus: 0,
      totalPayout: 0,
      bonusPercent: 0,
    };
  }
  const collectorBonus = Math.round(baseTotal * SHIPPING_BIN_COLLECTOR_BONUS_RATE);
  const qualifiesBulk = itemCount >= SHIPPING_BIN_BULK_THRESHOLD;
  const bulkBonus = qualifiesBulk ? Math.round(baseTotal * SHIPPING_BIN_BULK_BONUS_RATE) : 0;
  const hotItemBonus =
    hotSpec && hotBaseTotal > 0 ? Math.round(hotBaseTotal * hotSpec.bonusRate) : 0;
  const safeAlbumRate = Number.isFinite(albumBonusRate) && albumBonusRate > 0 ? albumBonusRate : 0;
  const albumBonus = safeAlbumRate > 0 ? Math.round(baseTotal * safeAlbumRate) : 0;
  const totalPayout = baseTotal + collectorBonus + bulkBonus + hotItemBonus + albumBonus;
  const bonusPercent = Math.round(((totalPayout - baseTotal) / baseTotal) * 100);
  return {
    itemCount,
    baseTotal,
    collectorBonus,
    bulkBonus,
    hotItemBonus,
    ...(hotItemBonus > 0 && hotSpec ? { hotItemLabel: hotSpec.label } : {}),
    albumBonus,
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
  const unitPrice = Math.round(basePrice);
  if (!isValidSource(source) || !itemId || !safeLabel || !Number.isSafeInteger(unitPrice) || unitPrice <= 0 || !Number.isSafeInteger(qty) || qty <= 0 || !Number.isSafeInteger(qty * unitPrice)) {
    return {
      ok: false,
      reason: 'Barang tidak valid untuk dimasukkan ke Kotak Kirim.',
      quote: calculateShippingBinPayout(bin),
    };
  }
  const safeDay = Number.isFinite(state.day) && state.day >= 1 ? Math.floor(state.day) : 1;
  if (bin.lockedHotItemDay !== safeDay || !bin.lockedHotItemId) {
    bin.lockedHotItemDay = safeDay;
    bin.lockedHotItemId = getDailyHotItem(safeDay, state).itemId;
  }
  // Harga lot yang sudah disetor tidak boleh berubah ketika harga panen berikutnya naik.
  const existing = bin.items.find((it) => it.source === source && it.itemId === itemId && it.basePrice === unitPrice);
  if (existing) {
    existing.quantity += qty;
    existing.label = safeLabel;
  } else {
    bin.items.push({
      source,
      itemId,
      label: safeLabel,
      basePrice: unitPrice,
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
export function settleShippingBinMorning(
  state: GameState,
  hotItemDay?: number
): ShippingBinSettlementResult {
  const bin = ensureLeftLotShippingBin(state);
  const effectiveHotDay =
    hotItemDay !== undefined
      ? hotItemDay
      : Math.max(1, (Number.isFinite(state.day) ? Math.floor(state.day) : 1) - 1);
  const albumRate = getAlbumCollectorBonusRate(state);
  const quote = calculateShippingBinPayout(bin, effectiveHotDay, albumRate, state);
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

  const prevBest = bin.bestPayoutAmount ?? 0;
  const isNewRecord =
    (prevBest > 0 && quote.totalPayout > prevBest) || (prevBest === 0 && quote.totalPayout >= 150_000);
  if (quote.totalPayout > prevBest) {
    bin.bestPayoutAmount = quote.totalPayout;
  }
  const bangUcokDialogue = isNewRecord
    ? prevBest > 0
      ? `Bang Ucok: "Waduh, pecah rekor setoran RT 04 nih, Juragan! Sampai penuh bak pikap saya — besok setor lagi ya, langganan pasar udah pada nunggu!"`
      : `Bang Ucok: "Mantap betul setoran besar perdana dari Kebun & Danau! Keren, Juragan — besok pagi pikap saya siap jemput lagi!"`
    : undefined;

  state.money += quote.totalPayout;
  state.totalEarned += quote.totalPayout;
  bin.totalShippedCount += quote.itemCount;
  bin.totalShippedEarned += quote.totalPayout;
  bin.lastPayoutDay = Number.isFinite(state.day) ? state.day : 1;
  bin.lastPayoutAmount = quote.totalPayout;
  bin.items = [];

  return {
    settled: true,
    ...quote,
    itemSummary,
    ...(isNewRecord ? { isNewRecord: true, bangUcokDialogue } : {}),
  };
}
