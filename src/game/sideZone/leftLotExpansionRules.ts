// Logika murni Ekspansi Lahan Kiri — Opsi C: Hybrid 2+2 Bertahap.
// 2 Petak Kiri (mid-game: Perluasan Kebun Sayur & Kebun Buah) +
// 2 Petak Seberang/Kanan (late-game Sultan >= 4.3★: Rumah Kaca & Tambak/Gubuk Olahan 2x nilai jual).
// Bebas DOM & Three.js, 100% backward-compatible dengan save lama.

import type {
  ExpansionBagItemId,
  GameState,
  LeftLotExpansionPlotId,
  LeftLotExpansionPlotState,
  LeftLotExpansionState,
  ShippingBinSource,
} from '../../types.ts';
import { createDefaultRiskState } from '../save/saveState.ts';
import { hasBagSpace } from './bagRules.ts';
import { ensureLeftLotGarden, GARDEN_CROP_LIST } from './gardenRules.ts';
import { depositToShippingBin } from './shippingBinRules.ts';
import { FISHING_CATCH_LIST, clampTrophyFishStock } from './fishingRules.ts';

export type ExpansionSide = 'left' | 'right';
export type ExpansionHarvestMode = 'bag' | 'shipping_bin' | 'warung_stock' | 'sell_quick';
export type ArtisanProductId = 'selai_buah' | 'ikan_asap';

export const PROCESSED_SHIPPING_MULTIPLIER = 2;
export const MAX_READY_BATCHES_PER_PLOT = 4;

export interface ExpansionPlotSpec {
  readonly id: LeftLotExpansionPlotId;
  readonly side: ExpansionSide;
  readonly tier: 'mid' | 'late';
  readonly name: string;
  readonly emoji: string;
  readonly price: number;
  readonly minRating: number;
  readonly requiredInitialGardenPlots: number;
  readonly requiredPlotId?: LeftLotExpansionPlotId;
  readonly daysPerBatch: number;
  readonly baseHarvestPrice: number;
  readonly warungPortions: number;
  readonly harvestLabel: string;
  readonly description: string;
}

export const EXPANSION_PLOT_SPECS: Readonly<Record<LeftLotExpansionPlotId, ExpansionPlotSpec>> = {
  extra_veggie: {
    id: 'extra_veggie',
    side: 'right',
    tier: 'mid',
    name: 'Full Lahan Tanah',
    emoji: '🥬',
    price: 1_200_000,
    minRating: 0,
    requiredInitialGardenPlots: 4,
    daysPerBatch: 2,
    baseHarvestPrice: 150_000,
    warungPortions: 8,
    harvestLabel: 'Hasil Full Lahan Tanah',
    description: 'Lahan tanah perkebunan luas terbuka penuh bedeng subur di seberang jalan — panen raya tiap 2 hari!',
  },
  fruit_orchard: {
    id: 'fruit_orchard',
    side: 'right',
    tier: 'mid',
    name: 'Kebun Buah Stroberi & Jeruk',
    emoji: '🍓',
    price: 2_000_000,
    minRating: 0,
    requiredInitialGardenPlots: 4,
    requiredPlotId: 'extra_veggie',
    daysPerBatch: 2,
    baseHarvestPrice: 165_000,
    warungPortions: 8,
    harvestLabel: 'Buah Stroberi & Jeruk Segar',
    description: 'Kebun buah panen berulang setiap 2 hari — cocok untuk Kotak Kirim & bahan selai!',
  },
  greenhouse: {
    id: 'greenhouse',
    side: 'left',
    tier: 'late',
    name: 'Rumah Kaca (Greenhouse)',
    emoji: '🏡',
    price: 3_800_000,
    minRating: 4.3,
    requiredInitialGardenPlots: 4,
    requiredPlotId: 'extra_veggie',
    daysPerBatch: 1.5,
    baseHarvestPrice: 240_000,
    warungPortions: 10,
    harvestLabel: 'Sayur Premium Rumah Kaca',
    description: 'Rumah kaca luas di sisi kiri tahan cuaca basah + Meja Olahan 2× nilai jual (Ikan Asap & Selai Buah)!',
  },
  fish_smokehouse: {
    id: 'fish_smokehouse',
    side: 'right',
    tier: 'late',
    name: 'Tambak Ikan & Gubuk Olahan',
    emoji: '🐟',
    price: 5_000_000,
    minRating: 4.3,
    requiredInitialGardenPlots: 4,
    requiredPlotId: 'greenhouse',
    daysPerBatch: 2,
    baseHarvestPrice: 220_000,
    warungPortions: 10,
    harvestLabel: 'Ikan Tambak & Olahan Asap',
    description: 'Panen ikan tambak pasif + olahan Selai Buah / Ikan Asap bernilai 2× di Kotak Kirim!',
  },
};

export const EXPANSION_PLOT_IDS: readonly LeftLotExpansionPlotId[] = [
  'extra_veggie',
  'fruit_orchard',
  'greenhouse',
  'fish_smokehouse',
];

/** 2 Petak Ekspansi Besar aktif di Lahan Usaha: Kiri = Rumah Kaca, Kanan = Full Lahan Tanah. */
export const ACTIVE_EXPANSION_PLOT_IDS: readonly LeftLotExpansionPlotId[] = [
  'greenhouse',
  'extra_veggie',
];

/** Petak utama lahan ekspansi tunggal di Kebun & Danau (lahan lebar di seberang jalan). */
export const MAIN_EXPANSION_PLOT_ID: LeftLotExpansionPlotId = 'extra_veggie';

export const EXPANSION_SALE_OPEN: boolean = false;
export const LAND_STATUS = 'Belum Bisa Dibeli';
export const LAND_MESSAGE = 'Tunggu update selanjutnya.';

export interface ArtisanProductSpec {
  readonly id: ArtisanProductId;
  readonly name: string;
  readonly emoji: string;
  readonly basePrice: number;
  readonly shippedPrice: number;
}

export const ARTISAN_PRODUCTS: Readonly<Record<ArtisanProductId, ArtisanProductSpec>> = {
  selai_buah: {
    id: 'selai_buah',
    name: 'Selai Buah Kebun (Olahan 2×)',
    emoji: '🍓',
    basePrice: 165_000,
    shippedPrice: 165_000 * PROCESSED_SHIPPING_MULTIPLIER,
  },
  ikan_asap: {
    id: 'ikan_asap',
    name: 'Ikan Asap Tambak (Olahan 2×)',
    emoji: '🔥',
    basePrice: 220_000,
    shippedPrice: 220_000 * PROCESSED_SHIPPING_MULTIPLIER,
  },
};

export interface ExpansionCheckResult {
  readonly ok: boolean;
  readonly reason?: string;
}

export interface ExpansionUnlockResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly costPaid?: number;
  readonly spec?: ExpansionPlotSpec;
}

export interface ExpansionLandUpgradeResult extends ExpansionUnlockResult {
  readonly newLevel?: number;
}

export interface ExpansionHarvestResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly batchesHarvested?: number;
  readonly remainingBatches?: number;
  readonly storedInBag?: boolean;
  readonly earned?: number;
  readonly warungPortionsAdded?: number;
  readonly shippedValue?: number;
}

export interface ExpansionBagItemSpec {
  readonly id: ExpansionBagItemId;
  readonly name: string;
  readonly emoji: string;
  readonly source: ShippingBinSource;
  readonly shippingItemId: string;
  readonly shippingBasePrice: number;
  readonly isProcessed: boolean;
}

export const EXPANSION_BAG_ITEM_IDS: readonly ExpansionBagItemId[] = [
  'extra_veggie',
  'fruit_orchard',
  'greenhouse',
  'fish_smokehouse',
  'ikan_asap',
  'selai_buah',
];

export const EXPANSION_BAG_ITEM_SPECS: Readonly<Record<ExpansionBagItemId, ExpansionBagItemSpec>> = {
  extra_veggie: {
    id: 'extra_veggie',
    name: EXPANSION_PLOT_SPECS.extra_veggie.harvestLabel,
    emoji: EXPANSION_PLOT_SPECS.extra_veggie.emoji,
    source: 'garden',
    shippingItemId: 'exp_extra_veggie',
    shippingBasePrice: EXPANSION_PLOT_SPECS.extra_veggie.baseHarvestPrice,
    isProcessed: false,
  },
  fruit_orchard: {
    id: 'fruit_orchard',
    name: EXPANSION_PLOT_SPECS.fruit_orchard.harvestLabel,
    emoji: EXPANSION_PLOT_SPECS.fruit_orchard.emoji,
    source: 'garden',
    shippingItemId: 'exp_fruit_orchard',
    shippingBasePrice: EXPANSION_PLOT_SPECS.fruit_orchard.baseHarvestPrice,
    isProcessed: false,
  },
  greenhouse: {
    id: 'greenhouse',
    name: EXPANSION_PLOT_SPECS.greenhouse.harvestLabel,
    emoji: EXPANSION_PLOT_SPECS.greenhouse.emoji,
    source: 'garden',
    shippingItemId: 'exp_greenhouse',
    shippingBasePrice: EXPANSION_PLOT_SPECS.greenhouse.baseHarvestPrice,
    isProcessed: false,
  },
  fish_smokehouse: {
    id: 'fish_smokehouse',
    name: ARTISAN_PRODUCTS.ikan_asap.name,
    emoji: EXPANSION_PLOT_SPECS.fish_smokehouse.emoji,
    source: 'fishing',
    shippingItemId: 'exp_fish_smokehouse',
    shippingBasePrice: EXPANSION_PLOT_SPECS.fish_smokehouse.baseHarvestPrice * PROCESSED_SHIPPING_MULTIPLIER,
    isProcessed: true,
  },
  ikan_asap: {
    id: 'ikan_asap',
    name: ARTISAN_PRODUCTS.ikan_asap.name,
    emoji: '🔥',
    source: 'fishing',
    shippingItemId: 'artisan_ikan_asap',
    shippingBasePrice: ARTISAN_PRODUCTS.ikan_asap.shippedPrice,
    isProcessed: true,
  },
  selai_buah: {
    id: 'selai_buah',
    name: ARTISAN_PRODUCTS.selai_buah.name,
    emoji: '🍓',
    source: 'garden',
    shippingItemId: 'artisan_selai_buah',
    shippingBasePrice: ARTISAN_PRODUCTS.selai_buah.shippedPrice,
    isProcessed: true,
  },
};

export const EXPANSION_LAND_MAX_LEVEL = 3;

export interface ExpansionLandLevelSpec {
  readonly level: number;
  readonly name: string;
  /** Kedalaman lahan ke belakang (meter) dihitung dari tepi depan dekat jalan. */
  readonly depthMeters: number;
  /** Jumlah bedeng panjang di lahan pada tingkat ini. */
  readonly bedRows: number;
  /** Harga upgrade untuk mencapai tingkat ini (0 untuk tingkat dasar). */
  readonly upgradeCost: number;
  /** Pengali hasil panen lahan utama pada tingkat ini. */
  readonly yieldMultiplier: number;
}

/** Tingkat perluasan lahan utama: makin tinggi makin panjang ke belakang & makin luas. */
export const EXPANSION_LAND_LEVELS: readonly ExpansionLandLevelSpec[] = [
  { level: 1, name: 'Lahan Dasar', depthMeters: 3.4, bedRows: 3, upgradeCost: 0, yieldMultiplier: 1 },
  { level: 2, name: 'Lahan Luas', depthMeters: 5.4, bedRows: 5, upgradeCost: 1_800_000, yieldMultiplier: 1.5 },
  { level: 3, name: 'Lahan Raya', depthMeters: 7.4, bedRows: 7, upgradeCost: 2_800_000, yieldMultiplier: 2 },
];

/** Ambil tingkat luas lahan utama dari state petak (default 1, aman untuk save lama). */
export function getExpansionLandLevel(plot?: LeftLotExpansionPlotState | null): number {
  const raw = plot?.landLevel;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1;
  return Math.min(EXPANSION_LAND_MAX_LEVEL, Math.max(1, Math.floor(raw)));
}

export function getExpansionLandLevelSpec(level: number): ExpansionLandLevelSpec {
  const safeLevel = Number.isFinite(level)
    ? Math.min(EXPANSION_LAND_MAX_LEVEL, Math.max(1, Math.floor(level)))
    : 1;
  return EXPANSION_LAND_LEVELS[safeLevel - 1];
}

/** Pengali hasil panen lahan utama sesuai tingkat luasnya (petak lain selalu 1×). */
export function getExpansionLandYieldMultiplier(
  state: GameState,
  plotId: LeftLotExpansionPlotId
): number {
  if (plotId !== MAIN_EXPANSION_PLOT_ID) return 1;
  const level = getExpansionLandLevel(state.leftLotExpansion?.plots?.[plotId]);
  return getExpansionLandLevelSpec(level).yieldMultiplier;
}

/** Harga satuan hasil panen langsung / setor Kotak Kirim dari petak ekspansi. */
export function getExpansionHarvestUnitPrice(
  state: GameState,
  plotId: LeftLotExpansionPlotId
): number {
  const spec = EXPANSION_PLOT_SPECS[plotId];
  if (!spec) return 0;
  if (plotId === 'fish_smokehouse') {
    return spec.baseHarvestPrice * PROCESSED_SHIPPING_MULTIPLIER;
  }
  return Math.round(spec.baseHarvestPrice * getExpansionLandYieldMultiplier(state, plotId));
}

/** Harga satuan item hasil ekspansi di Tas saat disetor ke Kotak Kirim. */
export function getExpansionBagUnitPrice(
  state: GameState,
  itemId: ExpansionBagItemId
): number {
  const spec = EXPANSION_BAG_ITEM_SPECS[itemId];
  if (!spec) return 0;
  if (itemId === MAIN_EXPANSION_PLOT_ID) {
    return Math.round(
      spec.shippingBasePrice * getExpansionLandYieldMultiplier(state, MAIN_EXPANSION_PLOT_ID)
    );
  }
  return spec.shippingBasePrice;
}

/** Apakah lahan utama masih bisa diperluas ke belakang lagi? */
export function canUpgradeExpansionLand(
  state: GameState,
  plotId: LeftLotExpansionPlotId = MAIN_EXPANSION_PLOT_ID
): ExpansionCheckResult {
  if (!isValidExpansionPlotId(plotId) || plotId !== MAIN_EXPANSION_PLOT_ID) {
    return { ok: false, reason: 'Lahan ini tidak bisa diperluas ke belakang.' };
  }
  const exp = ensureLeftLotExpansion(state);
  const plot = exp.plots[plotId];
  if (!plot.unlocked) {
    return { ok: false, reason: 'Beli lahan ini dulu sebelum memperluasnya ke belakang.' };
  }
  const level = getExpansionLandLevel(plot);
  if (level >= EXPANSION_LAND_MAX_LEVEL) {
    return { ok: false, reason: 'Lahan sudah paling luas (Lv.3).' };
  }
  if (state.testMode) return { ok: true };
  const nextSpec = getExpansionLandLevelSpec(level + 1);
  if (state.money < nextSpec.upgradeCost) {
    return {
      ok: false,
      reason: `Saldo kurang (butuh Rp ${nextSpec.upgradeCost.toLocaleString('id-ID')}).`,
    };
  }
  return { ok: true };
}

/** Perluas lahan utama ke belakang satu tingkat (lebih dalam, lebih banyak bedeng, hasil naik). */
export function upgradeExpansionLand(
  state: GameState,
  plotId: LeftLotExpansionPlotId = MAIN_EXPANSION_PLOT_ID
): ExpansionLandUpgradeResult {
  const check = canUpgradeExpansionLand(state, plotId);
  if (!check.ok) {
    return { ok: false, reason: check.reason };
  }
  const exp = ensureLeftLotExpansion(state);
  const plot = exp.plots[plotId];
  const nextLevel = getExpansionLandLevel(plot) + 1;
  const nextSpec = getExpansionLandLevelSpec(nextLevel);
  const cost = state.testMode ? 0 : nextSpec.upgradeCost;
  if (cost > 0) {
    state.money -= cost;
  }
  plot.landLevel = nextLevel;
  return { ok: true, costPaid: cost, newLevel: nextLevel, spec: EXPANSION_PLOT_SPECS[plotId] };
}

function sanitizeExpansionBagStock(raw: unknown): Partial<Record<ExpansionBagItemId, number>> {
  const clean: Partial<Record<ExpansionBagItemId, number>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
  const rec = raw as Record<string, unknown>;
  for (let i = 0; i < EXPANSION_BAG_ITEM_IDS.length; i++) {
    const id = EXPANSION_BAG_ITEM_IDS[i];
    const val = rec[id];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      clean[id] = Math.floor(val);
    }
  }
  return clean;
}

function makeDefaultPlotState(): LeftLotExpansionPlotState {
  return {
    unlocked: false,
    growthProgress: 0,
    readyBatches: 0,
    totalHarvested: 0,
    landLevel: 1,
  };
}

export function createInitialLeftLotExpansion(day = 1): LeftLotExpansionState {
  return {
    plots: {
      extra_veggie: makeDefaultPlotState(),
      fruit_orchard: makeDefaultPlotState(),
      greenhouse: makeDefaultPlotState(),
      fish_smokehouse: makeDefaultPlotState(),
    },
    lastAdvancedDay: day,
    totalProcessedShipped: 0,
  };
}

export function isValidExpansionPlotId(id: unknown): id is LeftLotExpansionPlotId {
  return typeof id === 'string' && Object.hasOwn(EXPANSION_PLOT_SPECS, id);
}

export function ensureLeftLotExpansion(state: GameState): LeftLotExpansionState {
  if (
    !state.leftLotExpansion ||
    typeof state.leftLotExpansion !== 'object' ||
    Array.isArray(state.leftLotExpansion)
  ) {
    state.leftLotExpansion = createInitialLeftLotExpansion(state.day);
  }
  const exp = state.leftLotExpansion;
  if (!exp.plots || typeof exp.plots !== 'object' || Array.isArray(exp.plots)) {
    exp.plots = createInitialLeftLotExpansion(state.day).plots;
  }
  for (let i = 0; i < EXPANSION_PLOT_IDS.length; i++) {
    const id = EXPANSION_PLOT_IDS[i];
    const p = exp.plots[id];
    if (!p || typeof p !== 'object') {
      exp.plots[id] = makeDefaultPlotState();
    } else {
      p.unlocked = Boolean(p.unlocked);
      p.growthProgress = Number.isFinite(p.growthProgress) && p.growthProgress >= 0 ? p.growthProgress : 0;
      p.readyBatches =
        Number.isFinite(p.readyBatches) && p.readyBatches >= 0
          ? Math.min(MAX_READY_BATCHES_PER_PLOT, Math.floor(p.readyBatches))
          : 0;
      p.totalHarvested =
        Number.isFinite(p.totalHarvested) && p.totalHarvested >= 0 ? Math.floor(p.totalHarvested) : 0;
      const rawLandLevel = p.landLevel;
      p.landLevel =
        typeof rawLandLevel === 'number' && Number.isFinite(rawLandLevel) && rawLandLevel >= 1
          ? Math.min(EXPANSION_LAND_MAX_LEVEL, Math.floor(rawLandLevel))
          : 1;
      if (!p.unlocked) {
        p.landLevel = 1;
      }
    }
  }
  // Migrasi aman save lama yang dulu membuka fruit_orchard / fish_smokehouse -> buka petak besar aktif tanpa menghapus batch lama
  if (exp.plots.fruit_orchard.unlocked && !exp.plots.extra_veggie.unlocked) {
    exp.plots.extra_veggie.unlocked = true;
  }
  if (exp.plots.fish_smokehouse.unlocked && !exp.plots.greenhouse.unlocked) {
    exp.plots.greenhouse.unlocked = true;
  }
  // Lahan ekspansi kini 1 petak lebar: save lama yang hanya membuka Rumah Kaca ikut membuka lahan utama.
  if (exp.plots.greenhouse.unlocked && !exp.plots.extra_veggie.unlocked) {
    exp.plots.extra_veggie.unlocked = true;
  }
  if (!Number.isFinite(exp.lastAdvancedDay)) exp.lastAdvancedDay = state.day;
  if (!Number.isFinite(exp.totalProcessedShipped) || exp.totalProcessedShipped < 0) {
    exp.totalProcessedShipped = 0;
  }
  if (exp.harvestStock !== undefined) {
    exp.harvestStock = sanitizeExpansionBagStock(exp.harvestStock);
  }
  return exp;
}

/** Ambil salinan stok hasil panen ekspansi & olahan 2× di Tas pemain. */
export function getExpansionHarvestBagStock(state: GameState): Record<ExpansionBagItemId, number> {
  const clean = sanitizeExpansionBagStock(state.leftLotExpansion?.harvestStock);
  return {
    extra_veggie: clean.extra_veggie ?? 0,
    fruit_orchard: clean.fruit_orchard ?? 0,
    greenhouse: clean.greenhouse ?? 0,
    fish_smokehouse: clean.fish_smokehouse ?? 0,
    ikan_asap: clean.ikan_asap ?? 0,
    selai_buah: clean.selai_buah ?? 0,
  };
}

/** Jumlah total item hasil panen ekspansi & olahan 2× di Tas pemain. */
export function getTotalExpansionHarvestInBag(state: GameState): number {
  const stock = getExpansionHarvestBagStock(state);
  let total = 0;
  for (let i = 0; i < EXPANSION_BAG_ITEM_IDS.length; i++) {
    total += stock[EXPANSION_BAG_ITEM_IDS[i]];
  }
  return total;
}

/** Konsumsi 1 hasil buah/olahan Lahan Ekspansi dari Tas untuk bingkisan NPC. */
export function consumeAnyExpansionHarvestForGift(state: GameState): {
  consumed: boolean;
  itemName?: string;
  isProcessed?: boolean;
} {
  const exp = ensureLeftLotExpansion(state);
  const stock = getExpansionHarvestBagStock(state);
  for (let i = 0; i < EXPANSION_BAG_ITEM_IDS.length; i++) {
    const id = EXPANSION_BAG_ITEM_IDS[i];
    if (stock[id] > 0) {
      exp.harvestStock ??= {};
      const next = stock[id] - 1;
      if (next > 0) exp.harvestStock[id] = next;
      else delete exp.harvestStock[id];
      const spec = EXPANSION_BAG_ITEM_SPECS[id];
      return { consumed: true, itemName: spec.name, isProcessed: spec.isProcessed };
    }
  }
  return { consumed: false };
}

/** Setor hasil panen ekspansi / olahan 2× dari Tas ke Kotak Kirim. */
export function consumeExpansionHarvestFromBag(
  state: GameState,
  itemId: ExpansionBagItemId,
  quantity = 1
): ExpansionHarvestResult {
  const spec = EXPANSION_BAG_ITEM_SPECS[itemId];
  if (!spec) return { ok: false, reason: 'Item hasil ekspansi tidak valid.' };
  const qty = Math.max(1, Math.floor(Number.isFinite(quantity) ? quantity : 1));
  const exp = ensureLeftLotExpansion(state);
  const current = getExpansionHarvestBagStock(state)[itemId];
  if (current < qty) {
    return { ok: false, reason: `Stok ${spec.name} di Tas kurang (tersedia ${current}).` };
  }
  exp.harvestStock ??= {};
  const next = current - qty;
  if (next > 0) {
    exp.harvestStock[itemId] = next;
  } else {
    delete exp.harvestStock[itemId];
  }
  const unitPrice = getExpansionBagUnitPrice(state, itemId);
  depositToShippingBin(state, spec.source, spec.shippingItemId, spec.name, unitPrice, qty);
  if (spec.isProcessed) {
    exp.totalProcessedShipped += qty;
  }
  return {
    ok: true,
    batchesHarvested: qty,
    shippedValue: unitPrice * qty,
  };
}

/** Setor seluruh hasil panen ekspansi & olahan 2× dari Tas ke Kotak Kirim sekaligus. */
export function depositAllExpansionHarvestFromBagToShippingBin(
  state: GameState
): { ok: boolean; totalMoved: number; reason?: string } {
  const stock = getExpansionHarvestBagStock(state);
  let totalMoved = 0;
  for (let i = 0; i < EXPANSION_BAG_ITEM_IDS.length; i++) {
    const id = EXPANSION_BAG_ITEM_IDS[i];
    const qty = stock[id];
    if (qty <= 0) continue;
    const res = consumeExpansionHarvestFromBag(state, id, qty);
    if (res.ok) totalMoved += qty;
  }
  if (totalMoved <= 0) {
    return { ok: false, totalMoved: 0, reason: 'Tidak ada hasil panen ekspansi di Tas.' };
  }
  return { ok: true, totalMoved };
}

export function canUnlockExpansionPlot(
  state: GameState,
  plotId: LeftLotExpansionPlotId
): ExpansionCheckResult {
  if (!isValidExpansionPlotId(plotId)) {
    return { ok: false, reason: 'Petak lahan tidak valid.' };
  }
  const exp = ensureLeftLotExpansion(state);
  if (exp.plots[plotId].unlocked) {
    return { ok: false, reason: 'Petak lahan ini sudah dimiliki.' };
  }
  // Jangan izinkan petak lain membuka lahan utama lewat migrasi save.
  if (!EXPANSION_SALE_OPEN && !exp.plots[MAIN_EXPANSION_PLOT_ID].unlocked) {
    return { ok: false, reason: LAND_MESSAGE };
  }
  if (state.testMode) return { ok: true };

  const spec = EXPANSION_PLOT_SPECS[plotId];
  const garden = ensureLeftLotGarden(state);
  const openedGardenCount = garden.plots.filter((p) => p.unlocked).length;
  const required = garden.fieldLevel !== undefined ? 12 : spec.requiredInitialGardenPlots;
  if (openedGardenCount < required) {
    return {
      ok: false,
      reason: `Buka minimal ${required} petak Kebun KosKita awal dulu.`,
    };
  }
  if (spec.requiredPlotId && !exp.plots[spec.requiredPlotId].unlocked) {
    const reqSpec = EXPANSION_PLOT_SPECS[spec.requiredPlotId];
    return {
      ok: false,
      reason: `Beli dulu ${reqSpec.name} sebelum membuka petak ini.`,
    };
  }
  if (spec.minRating > 0 && state.rating < spec.minRating) {
    return {
      ok: false,
      reason: `Butuh rating kos minimal ${spec.minRating.toFixed(1)}★ (sekarang ${state.rating.toFixed(1)}★).`,
    };
  }
  if (state.money < spec.price) {
    return {
      ok: false,
      reason: `Saldo kurang (butuh Rp ${spec.price.toLocaleString('id-ID')}).`,
    };
  }
  return { ok: true };
}

/**
 * Beli & buka salah satu dari 4 petak ekspansi Hybrid 2+2.
 * Pengurangan `totalSpent` dicatat pemanggil lewat `logBankTx` agar tidak dobel hitung.
 */
export function unlockExpansionPlot(
  state: GameState,
  plotId: LeftLotExpansionPlotId
): ExpansionUnlockResult {
  const check = canUnlockExpansionPlot(state, plotId);
  if (!check.ok) {
    return { ok: false, reason: check.reason };
  }
  const spec = EXPANSION_PLOT_SPECS[plotId];
  const cost = state.testMode ? 0 : spec.price;
  if (cost > 0) {
    state.money -= cost;
  }
  const exp = ensureLeftLotExpansion(state);
  exp.plots[plotId].unlocked = true;
  exp.plots[plotId].growthProgress = 0;
  exp.plots[plotId].readyBatches = 0;
  exp.plots[plotId].landLevel = 1;
  return { ok: true, costPaid: cost, spec };
}

/**
 * Majukan pertumbuhan harian semua petak ekspansi yang sudah dibuka.
 * - Petak luar ruangan melambat saat musim hujan (`+0.5` hari/hari, normal `+1.0`).
 * - **Rumah Kaca (`greenhouse`)** tetap tumbuh cepat (`+1.5`/hari = panen setiap hari!) meski sedang `'rain'`!
 */
export function advanceLeftLotExpansionDay(state: GameState, weather = 'sunny'): void {
  if (!state.leftLotExpansion) return;
  const exp = ensureLeftLotExpansion(state);
  const isSnow = weather === 'rain';
  for (let i = 0; i < ACTIVE_EXPANSION_PLOT_IDS.length; i++) {
    const id = ACTIVE_EXPANSION_PLOT_IDS[i];
    const plot = exp.plots[id];
    if (!plot.unlocked) continue;
    if (plot.readyBatches >= MAX_READY_BATCHES_PER_PLOT) continue;

    const spec = EXPANSION_PLOT_SPECS[id];
    let delta: number;
    if (id === 'greenhouse') {
      // Rumah Kaca kebal musim hujan — tetap tumbuh 1.5x sehingga selalu siap panen tiap pagi!
      delta = 1.5;
    } else {
      delta = isSnow ? 0.5 : 1.0;
    }

    plot.growthProgress += delta;
    while (plot.growthProgress >= spec.daysPerBatch && plot.readyBatches < MAX_READY_BATCHES_PER_PLOT) {
      plot.growthProgress -= spec.daysPerBatch;
      plot.readyBatches += 1;
    }
  }
  exp.lastAdvancedDay = state.day;
}

/**
 * Panen hasil dari petak ekspansi yang sudah siap (`readyBatches > 0`).
 * Untuk `fish_smokehouse` yang disetor ke Kotak Kirim, otomatis diolah menjadi **Ikan Asap 2×**!
 */
export function harvestExpansionPlot(
  state: GameState,
  plotId: LeftLotExpansionPlotId,
  mode: ExpansionHarvestMode
): ExpansionHarvestResult {
  if (!isValidExpansionPlotId(plotId)) {
    return { ok: false, reason: 'Petak lahan tidak valid.' };
  }
  const exp = ensureLeftLotExpansion(state);
  const plot = exp.plots[plotId];
  if (!plot.unlocked) {
    return { ok: false, reason: 'Petak lahan belum dibeli.' };
  }
  if (plot.readyBatches <= 0) {
    return { ok: false, reason: 'Belum ada hasil siap panen di petak ini.' };
  }

  const spec = EXPANSION_PLOT_SPECS[plotId];
  if (mode === 'bag') {
    const space = hasBagSpace(state, 1);
    if (!space.ok) {
      return { ok: false, reason: space.reason };
    }
    const take = Math.min(plot.readyBatches, space.status.remaining);
    plot.readyBatches -= take;
    plot.totalHarvested += take;
    if (plotId !== 'fish_smokehouse') {
      ensureLeftLotGarden(state).totalHarvested += take;
    }
    exp.harvestStock ??= {};
    exp.harvestStock[plotId] = (exp.harvestStock[plotId] ?? 0) + take;
    return {
      ok: true,
      batchesHarvested: take,
      remainingBatches: plot.readyBatches,
      storedInBag: true,
    };
  }

  const qty = plot.readyBatches;
  plot.readyBatches = 0;
  plot.totalHarvested += qty;
  if (plotId !== 'fish_smokehouse') {
    ensureLeftLotGarden(state).totalHarvested += qty;
  }

  const landMultiplier = getExpansionLandYieldMultiplier(state, plotId);

  if (mode === 'sell_quick') {
    const earned = Math.round(spec.baseHarvestPrice * landMultiplier) * qty;
    state.money += earned;
    state.totalEarned += earned;
    return { ok: true, batchesHarvested: qty, earned };
  }

  if (mode === 'warung_stock') {
    if (!state.risk) state.risk = createDefaultRiskState();
    const added = spec.warungPortions * qty;
    state.risk.warungSupplies = (state.risk.warungSupplies ?? 0) + added;
    return { ok: true, batchesHarvested: qty, warungPortionsAdded: added };
  }

  // shipping_bin: jika berasal dari Tambak/Gubuk Olahan, nilai olahan 2x!
  const isProcessed = plotId === 'fish_smokehouse';
  const unitPrice = isProcessed
    ? spec.baseHarvestPrice * PROCESSED_SHIPPING_MULTIPLIER
    : Math.round(spec.baseHarvestPrice * landMultiplier);
  const label = isProcessed ? ARTISAN_PRODUCTS.ikan_asap.name : spec.harvestLabel;
  depositToShippingBin(
    state,
    isProcessed ? 'fishing' : 'garden',
    `exp_${plotId}`,
    label,
    unitPrice,
    qty
  );
  if (isProcessed) {
    exp.totalProcessedShipped += qty;
  }
  return { ok: true, batchesHarvested: qty, shippedValue: unitPrice * qty };
}

/**
 * Olah hasil Kebun Buah / Tambak di Gubuk Olahan menjadi Selai Buah / Ikan Asap
 * lalu langsung titipkan ke Kotak Kirim dengan nilai jual **2×**!
 */
export function processArtisanBatchToShippingBin(
  state: GameState,
  productId: ArtisanProductId
): ExpansionHarvestResult {
  const exp = ensureLeftLotExpansion(state);
  if (!exp.plots.greenhouse.unlocked && !exp.plots.fish_smokehouse.unlocked) {
    return { ok: false, reason: 'Buka dulu Rumah Kaca (Meja Olahan) untuk membuat olahan 2×.' };
  }
  const sourcePlotId: LeftLotExpansionPlotId =
    productId === 'selai_buah'
      ? exp.plots.fruit_orchard.readyBatches > 0
        ? 'fruit_orchard'
        : 'extra_veggie'
      : exp.plots.fish_smokehouse.readyBatches > 0
        ? 'fish_smokehouse'
        : 'greenhouse';
  const sourcePlot = exp.plots[sourcePlotId];
  if (!sourcePlot.unlocked || sourcePlot.readyBatches <= 0) {
    return {
      ok: false,
      reason:
        productId === 'selai_buah'
          ? 'Belum ada buah siap panen di Kebun Buah untuk diolah jadi selai.'
          : 'Belum ada ikan tambak siap olah di Tambak Ikan.',
    };
  }

  const product = ARTISAN_PRODUCTS[productId];
  const qty = sourcePlot.readyBatches;
  sourcePlot.readyBatches = 0;
  sourcePlot.totalHarvested += qty;
  if (sourcePlotId !== 'fish_smokehouse') {
    ensureLeftLotGarden(state).totalHarvested += qty;
  }
  exp.totalProcessedShipped += qty;

  depositToShippingBin(
    state,
    productId === 'ikan_asap' ? 'fishing' : 'garden',
    `artisan_${productId}`,
    product.name,
    product.shippedPrice,
    qty
  );
  return {
    ok: true,
    batchesHarvested: qty,
    shippedValue: product.shippedPrice * qty,
  };
}

/**
 * Olah hasil Kebun Buah / Tambak di Gubuk Olahan menjadi Selai Buah / Ikan Asap (nilai 2×)
 * dan simpan ke Tas pemain dulu agar pemain menyetor sendiri ke Kotak Kirim.
 */
export function processArtisanBatchToBag(
  state: GameState,
  productId: ArtisanProductId
): ExpansionHarvestResult {
  const exp = ensureLeftLotExpansion(state);
  if (!exp.plots.greenhouse.unlocked && !exp.plots.fish_smokehouse.unlocked) {
    return { ok: false, reason: 'Buka dulu Rumah Kaca (Meja Olahan) untuk membuat olahan 2×.' };
  }
  const sourcePlotId: LeftLotExpansionPlotId =
    productId === 'selai_buah'
      ? exp.plots.fruit_orchard.readyBatches > 0
        ? 'fruit_orchard'
        : 'extra_veggie'
      : exp.plots.fish_smokehouse.readyBatches > 0
        ? 'fish_smokehouse'
        : 'greenhouse';
  const sourcePlot = exp.plots[sourcePlotId];
  if (!sourcePlot.unlocked || sourcePlot.readyBatches <= 0) {
    return {
      ok: false,
      reason:
        productId === 'selai_buah'
          ? 'Belum ada buah siap panen di Kebun Buah untuk diolah jadi selai.'
          : 'Belum ada ikan tambak siap olah di Tambak Ikan.',
    };
  }
  const space = hasBagSpace(state, 1);
  if (!space.ok) {
    return { ok: false, reason: space.reason };
  }
  const take = Math.min(sourcePlot.readyBatches, space.status.remaining);
  sourcePlot.readyBatches -= take;
  sourcePlot.totalHarvested += take;
  if (sourcePlotId !== 'fish_smokehouse') {
    ensureLeftLotGarden(state).totalHarvested += take;
  }
  exp.harvestStock ??= {};
  exp.harvestStock[productId] = (exp.harvestStock[productId] ?? 0) + take;
  return {
    ok: true,
    batchesHarvested: take,
    remainingBatches: sourcePlot.readyBatches,
    storedInBag: true,
    shippedValue: ARTISAN_PRODUCTS[productId].shippedPrice * take,
  };
}

/**
 * Olah langsung 1 ikan / hasil panen dari Tas pemain menjadi produk olahan 2× (`ikan_asap` / `selai_buah`).
 * Aktif bila Rumah Kaca (atau Gubuk Olahan dari save lama) sudah terbuka.
 * Net kapasitas Tas = 0 (1 bahan keluar, 1 produk olahan masuk), sehingga aman meski Tas penuh!
 */
export function processBagItemToArtisan(
  state: GameState,
  productId: ArtisanProductId
): ExpansionHarvestResult & { consumedLabel?: string; productLabel?: string } {
  const exp = ensureLeftLotExpansion(state);
  if (!exp.plots.greenhouse.unlocked && !exp.plots.fish_smokehouse.unlocked) {
    return { ok: false, reason: 'Buka dulu Rumah Kaca di Kebun & Danau untuk memakai Meja Olahan 2× nilai jual.' };
  }
  const product = ARTISAN_PRODUCTS[productId];
  if (productId === 'ikan_asap') {
    const fishStock = state.leftLotFishing?.fishStock;
    if (!fishStock) {
      return { ok: false, reason: 'Belum ada ikan di Tas untuk diasap.' };
    }
    for (let i = 0; i < FISHING_CATCH_LIST.length; i++) {
      const spec = FISHING_CATCH_LIST[i];
      if (spec.isTrash) continue;
      const qty = fishStock[spec.id] ?? 0;
      if (qty > 0) {
        if (qty - 1 > 0) fishStock[spec.id] = qty - 1;
        else delete fishStock[spec.id];
        if (state.leftLotFishing) clampTrophyFishStock(state.leftLotFishing, spec.id);
        exp.harvestStock ??= {};
        exp.harvestStock.ikan_asap = (exp.harvestStock.ikan_asap ?? 0) + 1;
        return {
          ok: true,
          batchesHarvested: 1,
          storedInBag: true,
          shippedValue: product.shippedPrice,
          consumedLabel: spec.name,
          productLabel: product.name,
        };
      }
    }
    return { ok: false, reason: 'Belum ada ikan di Tas untuk diasap.' };
  }

  // selai_buah: terima hasil kebun dari Tas (utamakan hasil Full Lahan Tanah / Kebun Buah, lalu hasil kebun biasa)
  exp.harvestStock ??= {};
  if ((exp.harvestStock.fruit_orchard ?? 0) > 0) {
    const left = (exp.harvestStock.fruit_orchard ?? 0) - 1;
    if (left > 0) exp.harvestStock.fruit_orchard = left;
    else delete exp.harvestStock.fruit_orchard;
    exp.harvestStock.selai_buah = (exp.harvestStock.selai_buah ?? 0) + 1;
    return {
      ok: true,
      batchesHarvested: 1,
      storedInBag: true,
      shippedValue: product.shippedPrice,
      consumedLabel: EXPANSION_PLOT_SPECS.fruit_orchard.harvestLabel,
      productLabel: product.name,
    };
  }
  if ((exp.harvestStock.extra_veggie ?? 0) > 0) {
    const left = (exp.harvestStock.extra_veggie ?? 0) - 1;
    if (left > 0) exp.harvestStock.extra_veggie = left;
    else delete exp.harvestStock.extra_veggie;
    exp.harvestStock.selai_buah = (exp.harvestStock.selai_buah ?? 0) + 1;
    return {
      ok: true,
      batchesHarvested: 1,
      storedInBag: true,
      shippedValue: product.shippedPrice,
      consumedLabel: EXPANSION_PLOT_SPECS.extra_veggie.harvestLabel,
      productLabel: product.name,
    };
  }
  const gardenStock = state.leftLotGarden?.harvestStock;
  if (gardenStock) {
    for (let i = 0; i < GARDEN_CROP_LIST.length; i++) {
      const crop = GARDEN_CROP_LIST[i];
      const qty = gardenStock[crop.id] ?? 0;
      if (qty > 0) {
        if (qty - 1 > 0) gardenStock[crop.id] = qty - 1;
        else delete gardenStock[crop.id];
        exp.harvestStock.selai_buah = (exp.harvestStock.selai_buah ?? 0) + 1;
        return {
          ok: true,
          batchesHarvested: 1,
          storedInBag: true,
          shippedValue: product.shippedPrice,
          consumedLabel: crop.name,
          productLabel: product.name,
        };
      }
    }
  }
  return { ok: false, reason: 'Belum ada hasil panen/buah di Tas untuk diolah jadi Selai Buah.' };
}
