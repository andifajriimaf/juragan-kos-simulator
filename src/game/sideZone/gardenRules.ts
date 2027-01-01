import { recordOutdoorActivity } from '../core/weeklyChallengeRules.ts';
// Logika murni Kebun KosKita (Lahan Kiri — 4 bedeng sayur bertahap).
// Bebas DOM & Three.js agar mudah di-unit-test dan aman terhadap save lama.

import type {
  GameState,
  GardenCropId,
  LeftLotGardenPlotState,
  LeftLotGardenState,
} from '../../types.ts';
import { createDefaultRiskState } from '../save/saveState.ts';
import { ensureStoryProgress, getCurrentPlayerLevel } from '../../story/story.ts';
import { GARDEN_FIELD_LEVELS, gardenFieldSpec, normalizeGardenField } from './gardenField.ts';
import { hasBagSpace } from './bagRules.ts';
import { depositToShippingBin } from './shippingBinRules.ts';
import { getSeasonForDay, type WeatherId } from '../core/seasons.ts';
import { applyMarketDailyPromoPrice } from './marketRules.ts';

export const GARDEN_PLOT_COUNT = 4;
export const FERTILIZER_PRICE = 30_000;
export const GOLD_HARVEST_PRICE_MULTIPLIER = 1.5;

/** Biaya buka bedeng (index 0 & 1 gratis sejak awal, index 2 & 3 bertahap). */
export const GARDEN_PLOT_UNLOCK_COSTS: readonly number[] = [0, 0, 150_000, 250_000];

export type SeasonalCropTag = 'cerah' | 'hujan' | 'teduh';

export interface GardenCropSpec {
  readonly id: GardenCropId;
  readonly name: string;
  readonly emoji: string;
  readonly seedCost: number;
  readonly growDays: number;
  readonly sellPrice: number;
  readonly warungPortions: number;
  /** Bila terisi, bibit ini eksklusif musiman/cuaca di Kios Bibit Pasar RT 04. */
  readonly seasonTag?: SeasonalCropTag;
  readonly seasonLabel?: string;
}

export const GARDEN_CROPS: Readonly<Record<GardenCropId, GardenCropSpec>> = {
  kangkung: {
    id: 'kangkung',
    name: 'Kangkung',
    emoji: '🥬',
    seedCost: 15_000,
    growDays: 2,
    sellPrice: 40_000,
    warungPortions: 3,
  },
  cabai: {
    id: 'cabai',
    name: 'Cabai Rawit',
    emoji: '🌶️',
    seedCost: 25_000,
    growDays: 3,
    sellPrice: 70_000,
    warungPortions: 5,
  },
  tomat: {
    id: 'tomat',
    name: 'Tomat Segar',
    emoji: '🍅',
    seedCost: 35_000,
    growDays: 3,
    sellPrice: 95_000,
    warungPortions: 7,
  },
  jagung: {
    id: 'jagung',
    name: 'Jagung Manis',
    emoji: '🌽',
    seedCost: 40_000,
    growDays: 3,
    sellPrice: 120_000,
    warungPortions: 8,
    seasonTag: 'cerah',
    seasonLabel: '☀️ Musiman: Cerah/Kemarau',
  },
  sawi: {
    id: 'sawi',
    name: 'Sawi & Bayam',
    emoji: '🥬',
    seedCost: 30_000,
    growDays: 2,
    sellPrice: 88_000,
    warungPortions: 6,
    seasonTag: 'hujan',
    seasonLabel: '🌧️ Musiman: Hujan/Pancaroba',
  },
  wortel: {
    id: 'wortel',
    name: 'Wortel & Lobak',
    emoji: '🥕',
    seedCost: 45_000,
    growDays: 3,
    sellPrice: 135_000,
    warungPortions: 9,
    seasonTag: 'teduh',
    seasonLabel: '🌧️ Musiman: Teduh',
  },
};

export const GARDEN_CROP_LIST: readonly GardenCropSpec[] = [
  GARDEN_CROPS.kangkung,
  GARDEN_CROPS.cabai,
  GARDEN_CROPS.tomat,
  GARDEN_CROPS.jagung,
  GARDEN_CROPS.sawi,
  GARDEN_CROPS.wortel,
];

/** Cek apakah bibit tersedia di Kios Bibit Pasar RT 04 berdasarkan musim/cuaca hari ini. */
export function isCropInSeason(
  crop: GardenCropSpec,
  day: number,
  weather?: WeatherId
): boolean {
  if (!crop.seasonTag) return true;
  const season = getSeasonForDay(day).id;
  if (crop.seasonTag === 'cerah') {
    return season === 'summer' || season === 'spring' || weather === 'sunny';
  }
  if (crop.seasonTag === 'hujan') {
    return season === 'autumn' || season === 'winter' || weather === 'rain';
  }
  return season === 'winter' || weather === 'cloudy' || weather === 'rain';
}

/** Harga dasar panen Kualitas Emas (★ 1,5× harga normal). */
export function getGoldHarvestPrice(spec: GardenCropSpec): number {
  return Math.round(spec.sellPrice * GOLD_HARVEST_PRICE_MULTIPLIER);
}

/** Hitung peluang Panen Kualitas Emas (★) berdasarkan pupuk & kerajinan menyiram. */
export function computeGoldHarvestChance(plot: LeftLotGardenPlotState): number {
  if (!plot.crop) return 0;
  const spec = GARDEN_CROPS[plot.crop];
  let chance = 0.05;
  const fert = typeof plot.fertilizedCount === 'number' && plot.fertilizedCount > 0 ? plot.fertilizedCount : 0;
  if (fert >= 1) chance += 0.45;
  if (fert >= 2) chance += 0.25;
  const care = typeof plot.careCount === 'number' && plot.careCount > 0 ? plot.careCount : 0;
  if (care >= spec.growDays) chance += 0.25;
  return Math.min(0.85, chance);
}

export type GardenPlotVisualStage = 'locked' | 'empty' | 'seedling' | 'growing' | 'ready';

export type GardenHarvestMode = 'bag' | 'sell' | 'warung_stock' | 'shipping_bin';

export interface GardenActionResult {
  ok: boolean;
  reason?: string;
  cost?: number;
  earned?: number;
  warungPortionsAdded?: number;
  shipped?: boolean;
  storedInBag?: boolean;
  isGold?: boolean;
  crop?: GardenCropSpec;
}

export interface GardenDayAdvanceSummary {
  grownCount: number;
  readyCount: number;
}

export interface MarketSeedPurchaseResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly crop?: GardenCropSpec;
  readonly quantity?: number;
  readonly costPaid?: number;
}

function sanitizeSeedStock(raw: unknown): Partial<Record<GardenCropId, number>> {
  const clean: Partial<Record<GardenCropId, number>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
  const rec = raw as Record<string, unknown>;
  for (let i = 0; i < GARDEN_CROP_LIST.length; i++) {
    const id = GARDEN_CROP_LIST[i].id;
    const val = rec[id];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      clean[id] = Math.floor(val);
    }
  }
  return clean;
}

function createDefaultPlot(index: number): LeftLotGardenPlotState {
  return {
    unlocked: (GARDEN_PLOT_UNLOCK_COSTS[index] ?? 0) === 0,
    crop: null,
    growthDays: 0,
    wateredToday: false,
  };
}

export const CAN_CAPACITY = 10;
export const EMPTY_CAN_HINT = 'Air habis. Isi ulang di pompa sebelah kiri pintu kebun.';

export function gardenWater(garden: LeftLotGardenState): number {
  const n = garden.waterRemaining;
  return typeof n === 'number' && Number.isFinite(n)
    ? Math.max(0, Math.min(CAN_CAPACITY, Math.floor(n))) : CAN_CAPACITY;
}

export function refillGardenCan(state: GameState): boolean {
  const garden = ensureLeftLotGarden(state);
  if (gardenWater(garden) === CAN_CAPACITY) return false;
  garden.waterRemaining = CAN_CAPACITY;
  return true;
}

export function createInitialLeftLotGarden(): LeftLotGardenState {
  const plots: LeftLotGardenPlotState[] = [];
  for (let i = 0; i < GARDEN_PLOT_COUNT; i++) {
    plots.push(createDefaultPlot(i));
  }
  return { plots, totalHarvested: 0, waterRemaining: CAN_CAPACITY };
}

/** Pastikan `state.leftLotGarden` selalu valid & lengkap 4 bedeng (kompatibel save lama). */
export function ensureLeftLotGarden(state: GameState): LeftLotGardenState {
  if (!state.leftLotGarden || !Array.isArray(state.leftLotGarden.plots)) {
    state.leftLotGarden = createInitialLeftLotGarden();
    return state.leftLotGarden;
  }
  const garden = state.leftLotGarden;
  garden.waterRemaining = gardenWater(garden);
  if (garden.fieldLevel !== undefined) normalizeGardenField(garden);
  while (garden.plots.length < GARDEN_PLOT_COUNT) {
    garden.plots.push(createDefaultPlot(garden.plots.length));
  }
  for (let i = 0; i < garden.plots.length; i++) {
    const p = garden.plots[i];
    if (!p || typeof p !== 'object') {
      garden.plots[i] = createDefaultPlot(i);
      continue;
    }
    if (garden.fieldLevel === undefined && (GARDEN_PLOT_UNLOCK_COSTS[i] ?? -1) === 0) {
      p.unlocked = true;
    }
    if (p.crop !== null && !(p.crop in GARDEN_CROPS)) {
      p.crop = null;
      p.growthDays = 0;
      p.wateredToday = false;
    }
    if (!Number.isFinite(p.growthDays) || p.growthDays < 0) {
      p.growthDays = 0;
    }
    p.wateredToday = Boolean(p.wateredToday);
  }
  if (!Number.isFinite(garden.totalHarvested) || garden.totalHarvested < 0) {
    garden.totalHarvested = 0;
  }
  if (garden.seedStock !== undefined) {
    garden.seedStock = sanitizeSeedStock(garden.seedStock);
  }
  if (garden.fertilizerStock !== undefined) {
    garden.fertilizerStock =
      Number.isFinite(garden.fertilizerStock) && garden.fertilizerStock > 0
        ? Math.floor(garden.fertilizerStock)
        : 0;
  }
  if (garden.harvestStock !== undefined) {
    garden.harvestStock = sanitizeSeedStock(garden.harvestStock);
  }
  if (garden.goldHarvestStock !== undefined) {
    garden.goldHarvestStock = sanitizeSeedStock(garden.goldHarvestStock);
  }
  return garden;
}

/** Ambil salinan stok hasil panen kebun normal yang sedang disimpan di Tas pemain. */
export function getGardenHarvestBagStock(state: GameState): Record<GardenCropId, number> {
  const clean = sanitizeSeedStock(state.leftLotGarden?.harvestStock);
  return {
    kangkung: clean.kangkung ?? 0,
    cabai: clean.cabai ?? 0,
    tomat: clean.tomat ?? 0,
    jagung: clean.jagung ?? 0,
    sawi: clean.sawi ?? 0,
    wortel: clean.wortel ?? 0,
  };
}

/** Ambil salinan stok hasil panen kebun Kualitas Emas (★) di Tas pemain. */
export function getGardenGoldHarvestBagStock(state: GameState): Record<GardenCropId, number> {
  const clean = sanitizeSeedStock(state.leftLotGarden?.goldHarvestStock);
  return {
    kangkung: clean.kangkung ?? 0,
    cabai: clean.cabai ?? 0,
    tomat: clean.tomat ?? 0,
    jagung: clean.jagung ?? 0,
    sawi: clean.sawi ?? 0,
    wortel: clean.wortel ?? 0,
  };
}

/** Jumlah total item hasil panen kebun (normal + Kualitas Emas ★) di Tas pemain. */
export function getTotalGardenHarvestInBag(state: GameState): number {
  const stock = getGardenHarvestBagStock(state);
  const gold = getGardenGoldHarvestBagStock(state);
  let total = 0;
  for (let i = 0; i < GARDEN_CROP_LIST.length; i++) {
    const id = GARDEN_CROP_LIST[i].id;
    total += stock[id] + gold[id];
  }
  return total;
}

/** Ambil hasil panen kebun dari Tas untuk disetor ke Kotak Kirim atau dijual. */
export function consumeGardenHarvestFromBag(
  state: GameState,
  cropId: GardenCropId,
  mode: 'shipping_bin' | 'sell',
  quantity = 1,
  isGold = false
): GardenActionResult {
  const spec = GARDEN_CROPS[cropId];
  if (!spec) return { ok: false, reason: 'Jenis sayur tidak valid.' };
  const qty = Math.max(1, Math.floor(Number.isFinite(quantity) ? quantity : 1));
  const garden = ensureLeftLotGarden(state);
  const current = isGold
    ? getGardenGoldHarvestBagStock(state)[cropId]
    : getGardenHarvestBagStock(state)[cropId];
  if (current < qty) {
    return { ok: false, reason: `Stok ${spec.name}${isGold ? ' ★' : ''} di Tas kurang (tersedia ${current}).` };
  }
  const bucket = isGold
    ? (garden.goldHarvestStock ??= {})
    : (garden.harvestStock ??= {});
  const next = current - qty;
  if (next > 0) {
    bucket[cropId] = next;
  } else {
    delete bucket[cropId];
  }
  const unitPrice = isGold ? getGoldHarvestPrice(spec) : spec.sellPrice;
  if (mode === 'shipping_bin') {
    const itemId = isGold ? `${spec.id}:gold` : spec.id;
    const label = isGold ? `${spec.name} ★ Emas` : spec.name;
    depositToShippingBin(state, 'garden', itemId, label, unitPrice, qty);
    return { ok: true, shipped: true, isGold, crop: spec };
  }
  const earned = unitPrice * qty;
  state.money += earned;
  state.totalEarned += earned;
  return { ok: true, earned, isGold, crop: spec };
}

/** Konsumsi 1 hasil panen kebun dari Tas untuk bingkisan NPC (utamakan biasa dulu, lalu Kualitas Emas ★). */
export function consumeAnyGardenHarvestForGift(state: GameState): {
  consumed: boolean;
  isGold: boolean;
  cropName?: string;
} {
  const garden = ensureLeftLotGarden(state);
  const regular = getGardenHarvestBagStock(state);
  for (let i = 0; i < GARDEN_CROP_LIST.length; i++) {
    const spec = GARDEN_CROP_LIST[i];
    if (regular[spec.id] > 0) {
      garden.harvestStock ??= {};
      const next = regular[spec.id] - 1;
      if (next > 0) garden.harvestStock[spec.id] = next;
      else delete garden.harvestStock[spec.id];
      return { consumed: true, isGold: false, cropName: spec.name };
    }
  }
  const gold = getGardenGoldHarvestBagStock(state);
  for (let i = 0; i < GARDEN_CROP_LIST.length; i++) {
    const spec = GARDEN_CROP_LIST[i];
    if (gold[spec.id] > 0) {
      garden.goldHarvestStock ??= {};
      const next = gold[spec.id] - 1;
      if (next > 0) garden.goldHarvestStock[spec.id] = next;
      else delete garden.goldHarvestStock[spec.id];
      return { consumed: true, isGold: true, cropName: `${spec.name} ★ Emas` };
    }
  }
  return { consumed: false, isGold: false };
}

/** Setor seluruh hasil panen kebun (normal & Kualitas Emas ★) dari Tas ke Kotak Kirim sekaligus. */
export function depositAllGardenHarvestFromBagToShippingBin(
  state: GameState
): { ok: boolean; totalMoved: number; reason?: string } {
  const stock = getGardenHarvestBagStock(state);
  const gold = getGardenGoldHarvestBagStock(state);
  let totalMoved = 0;
  for (let i = 0; i < GARDEN_CROP_LIST.length; i++) {
    const spec = GARDEN_CROP_LIST[i];
    const qty = stock[spec.id];
    if (qty > 0) {
      const res = consumeGardenHarvestFromBag(state, spec.id, 'shipping_bin', qty, false);
      if (res.ok) totalMoved += qty;
    }
    const gQty = gold[spec.id];
    if (gQty > 0) {
      const gRes = consumeGardenHarvestFromBag(state, spec.id, 'shipping_bin', gQty, true);
      if (gRes.ok) totalMoved += gQty;
    }
  }
  if (totalMoved <= 0) {
    return { ok: false, totalMoved: 0, reason: 'Tidak ada hasil panen kebun di Tas.' };
  }
  return { ok: true, totalMoved };
}

/** Ambil salinan stok bibit sayur di inventaris pemain secara read-only. */
export function getGardenSeedStock(state: GameState): Record<GardenCropId, number> {
  const raw = state.leftLotGarden?.seedStock;
  const clean = sanitizeSeedStock(raw);
  return {
    kangkung: clean.kangkung ?? 0,
    cabai: clean.cabai ?? 0,
    tomat: clean.tomat ?? 0,
    jagung: clean.jagung ?? 0,
    sawi: clean.sawi ?? 0,
    wortel: clean.wortel ?? 0,
  };
}

/** Ambil stok Pupuk Subur (+1 hari tumbuh) secara read-only. */
export function getGardenFertilizerStock(state: GameState): number {
  const raw = state.leftLotGarden?.fertilizerStock;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

/** Beli stok bibit sayur di Toko Tanaman & Bibit Pasar RT 04. */
export function buyGardenSeedsInMarket(
  state: GameState,
  cropId: GardenCropId,
  quantity = 1
): MarketSeedPurchaseResult {
  const spec = GARDEN_CROPS[cropId];
  if (!spec) {
    return { ok: false, reason: 'Jenis bibit tidak valid.' };
  }
  if (!state.testMode && !isCropInSeason(spec, state.day, state.weather)) {
    return {
      ok: false,
      reason: `Bibit ${spec.name} sedang tidak musim (${spec.seasonLabel ?? 'musiman'}).`,
    };
  }
  const qty = Math.max(1, Math.min(20, Math.floor(Number.isFinite(quantity) ? quantity : 1)));
  const unitCost = applyMarketDailyPromoPrice(spec.seedCost, state.day, 'seed');
  const totalCost = state.testMode ? 0 : unitCost * qty;
  if (state.money < totalCost) {
    return { ok: false, reason: `Saldo belum cukup untuk beli ${qty}× bibit ${spec.name}.` };
  }
  const garden = ensureLeftLotGarden(state);
  if (totalCost > 0) state.money -= totalCost;
  garden.seedStock ??= {};
  garden.seedStock[cropId] = (garden.seedStock[cropId] ?? 0) + qty;
  return { ok: true, crop: spec, quantity: qty, costPaid: totalCost };
}

/** Beli Pupuk Subur di Toko Tanaman Pasar RT 04 (+1 hari tumbuh instan per pemakaian). */
export function buyFertilizerInMarket(
  state: GameState,
  quantity = 1
): MarketSeedPurchaseResult {
  const qty = Math.max(1, Math.min(20, Math.floor(Number.isFinite(quantity) ? quantity : 1)));
  const unitCost = applyMarketDailyPromoPrice(FERTILIZER_PRICE, state.day, 'seed');
  const totalCost = state.testMode ? 0 : unitCost * qty;
  if (state.money < totalCost) {
    return { ok: false, reason: `Saldo belum cukup untuk beli ${qty}× Pupuk Subur.` };
  }
  const garden = ensureLeftLotGarden(state);
  if (totalCost > 0) state.money -= totalCost;
  garden.fertilizerStock = (garden.fertilizerStock ?? 0) + qty;
  return { ok: true, quantity: qty, costPaid: totalCost };
}

/** Gunakan 1 Pupuk Subur pada bedeng yang sedang tumbuh untuk mempercepat +1 hari tumbuh. */
export function applyFertilizerToPlot(state: GameState, plotIndex: number): GardenActionResult {
  if (!Number.isInteger(plotIndex) || plotIndex < 0 || plotIndex >= ensureLeftLotGarden(state).plots.length) {
    return { ok: false, reason: 'Bedeng tidak ditemukan.' };
  }
  const garden = ensureLeftLotGarden(state);
  const plot = garden.plots[plotIndex];
  if (!plot.unlocked || !plot.crop) {
    return { ok: false, reason: 'Belum ada tanaman di bedeng ini.' };
  }
  if (isPlotReadyToHarvest(plot)) {
    return { ok: false, reason: 'Tanaman sudah siap panen, tidak perlu dipupuk lagi.' };
  }
  const stock = getGardenFertilizerStock(state);
  if (!state.testMode && stock <= 0) {
    return {
      ok: false,
      reason: 'Stok Pupuk Subur habis! Beli dulu di Toko Tanaman Pasar RT 04.',
    };
  }
  if (!state.testMode) {
    garden.fertilizerStock = Math.max(0, stock - 1);
  }
  const spec = GARDEN_CROPS[plot.crop];
  plot.growthDays = Math.min(spec.growDays, plot.growthDays + 1);
  plot.fertilizedCount = (plot.fertilizedCount ?? 0) + 1;
  return { ok: true, crop: spec };
}

/** Aktifkan layout alami ketika pemain pertama kali menjelajahi zona kebun. */
export function enableGardenField(state: GameState): LeftLotGardenState {
  return normalizeGardenField(ensureLeftLotGarden(state));
}
export function hoeGardenPlot(state: GameState, plotIndex: number): GardenActionResult {
  const plot = enableGardenField(state).plots[plotIndex];
  if (!plot?.unlocked || plot.crop || plot.tilled) return { ok: false, reason: 'Tanah tidak bisa dicangkul.' };
  plot.tilled = true;
  return { ok: true };
}
export function upgradeGardenField(state: GameState, plotIndex: number): GardenActionResult {
  const garden = enableGardenField(state);
  const current = gardenFieldSpec(garden.fieldLevel);
  const next = GARDEN_FIELD_LEVELS[current.level];
  if (!next) return { ok: false, reason: 'Kebun sudah mencapai luas maksimal.' };
  if (!Number.isInteger(plotIndex) || plotIndex < current.count || plotIndex >= next.count) return { ok: false, reason: 'Buka tahap lahan berikutnya dulu.' };
  if (!state.testMode && getCurrentPlayerLevel(state) < next.minLevel && garden.totalHarvested < next.harvests) {
    return { ok: false, reason: `Butuh Level ${next.minLevel} atau ${next.harvests} kali panen.` };
  }
  if (!state.testMode && state.money < next.cost) return { ok: false, reason: 'Saldo belum cukup untuk perluasan kebun.' };
  const paid = state.testMode ? 0 : next.cost;
  state.money -= paid;
  garden.fieldLevel = next.level;
  normalizeGardenField(garden);
  return { ok: true, cost: paid };
}
export function getPlotUnlockCost(plotIndex: number): number {
  return GARDEN_PLOT_UNLOCK_COSTS[plotIndex] ?? 250_000;
}

export function isPlotReadyToHarvest(plot: LeftLotGardenPlotState): boolean {
  if (!plot.unlocked || !plot.crop) return false;
  const spec = GARDEN_CROPS[plot.crop];
  return plot.growthDays >= spec.growDays;
}

export function getPlotVisualStage(plot: LeftLotGardenPlotState): GardenPlotVisualStage {
  if (!plot.unlocked) return 'locked';
  if (!plot.crop) return 'empty';
  const spec = GARDEN_CROPS[plot.crop];
  if (plot.growthDays >= spec.growDays) return 'ready';
  if (plot.growthDays <= 0) return 'seedling';
  return 'growing';
}

/** Rasio pertumbuhan tanaman pada bedeng (0..1) untuk animasi 3D & bilah progres modal. */
export function getGardenGrowthRatio(plot: LeftLotGardenPlotState): number {
  if (!plot.unlocked || !plot.crop) return 0;
  const spec = GARDEN_CROPS[plot.crop];
  if (spec.growDays <= 0) return 1;
  const ratio = plot.growthDays / spec.growDays;
  if (!Number.isFinite(ratio)) return 0;
  return Math.max(0, Math.min(1, ratio));
}

/** Sisa hari tumbuh menuju siap panen (0 bila kosong, terkunci, atau sudah siap panen). */
export function getGardenDaysRemaining(plot: LeftLotGardenPlotState): number {
  if (!plot.unlocked || !plot.crop) return 0;
  const spec = GARDEN_CROPS[plot.crop];
  return Math.max(0, Math.ceil(spec.growDays - plot.growthDays));
}

/** Label tahap pertumbuhan tanaman yang ramah pemain untuk kartu kebun. */
export function getGardenGrowthStageLabel(plot: LeftLotGardenPlotState): string {
  if (!plot.unlocked) return 'Tersegel';
  if (!plot.crop) return plot.tilled === false ? 'Tanah Rumput' : 'Siap Ditanam';
  if (isPlotReadyToHarvest(plot)) return 'Siap Panen';
  if (plot.growthDays <= 0) return 'Semai';
  if (getGardenGrowthRatio(plot) < 0.6) return 'Tunas Muda';
  return 'Tumbuh Subur';
}

/**
 * Skala visual tanaman saat fase tumbuh (0,62..0,95) agar ukuran tanaman
 * terlihat membesar bertahap setiap hari seperti game berkebun.
 */
export function getGardenPlantVisualScale(plot: LeftLotGardenPlotState): number {
  if (!plot.unlocked || !plot.crop) return 0;
  if (isPlotReadyToHarvest(plot)) return 1;
  return 0.62 + getGardenGrowthRatio(plot) * 0.33;
}

export function getGardenPlotInteractLabel(plot: LeftLotGardenPlotState, index: number): string {
  const num = index + 1;
  const stage = getPlotVisualStage(plot);
  if (plot.tilled !== undefined) {
    if (stage === 'locked') return 'Perluas kebun';
    if (stage === 'empty') return plot.tilled ? `Tanam petak #${num}` : `Cangkul petak #${num}`;
    if (stage === 'ready') return `Panen ${plot.crop ? GARDEN_CROPS[plot.crop].name : ''}`;
    return plot.wateredToday ? `Rawat petak #${num}` : `Siram petak #${num}`;
  }
  if (stage === 'locked') return `Buka Bedeng #${num}`;
  if (stage === 'empty') return `Tanam di Bedeng #${num}`;
  const spec = GARDEN_CROPS[plot.crop as GardenCropId];
  if (stage === 'ready') return `Panen ${spec.name} (Bedeng #${num})`;
  return plot.wateredToday
    ? `Cek ${spec.name} · Sudah Disiram (#${num})`
    : `Siram ${spec.name} (Bedeng #${num})`;
}

export function unlockGardenPlot(state: GameState, plotIndex: number): GardenActionResult {
  if (!Number.isInteger(plotIndex) || plotIndex < 0 || plotIndex >= ensureLeftLotGarden(state).plots.length) {
    return { ok: false, reason: 'Bedeng tidak ditemukan.' };
  }
  const garden = ensureLeftLotGarden(state);
  const plot = garden.plots[plotIndex];
  if (plot.unlocked) {
    return { ok: false, reason: 'Bedeng sudah terbuka.' };
  }
  if (garden.fieldLevel !== undefined) return upgradeGardenField(state, plotIndex);
  const cost = getPlotUnlockCost(plotIndex);
  if (!state.testMode && state.money < cost) {
    return { ok: false, reason: 'Saldo belum cukup untuk membuka bedeng ini.' };
  }
  const paid = state.testMode ? 0 : cost;
  if (paid > 0) {
    state.money -= paid;
  }
  plot.unlocked = true;
  return { ok: true, cost: paid };
}

export function plantGardenCrop(
  state: GameState,
  plotIndex: number,
  cropId: GardenCropId
): GardenActionResult {
  if (!Number.isInteger(plotIndex) || plotIndex < 0 || plotIndex >= ensureLeftLotGarden(state).plots.length) {
    return { ok: false, reason: 'Bedeng tidak ditemukan.' };
  }
  const spec = GARDEN_CROPS[cropId];
  if (!spec) {
    return { ok: false, reason: 'Jenis bibit tidak valid.' };
  }
  const garden = ensureLeftLotGarden(state);
  const plot = garden.plots[plotIndex];
  if (!plot.unlocked) {
    return { ok: false, reason: 'Buka bedeng dulu sebelum menanam.' };
  }
  if (plot.crop !== null) {
    return { ok: false, reason: 'Petak ini masih ada tanamannya.' };
  }
  if (plot.tilled === false) return { ok: false, reason: 'Cangkul tanah dulu sebelum menanam.' };
  if (!state.testMode) {
    const stock = getGardenSeedStock(state)[cropId];
    if (stock <= 0) {
      return {
        ok: false,
        reason: '🌱 Stok bibit habis! Beli dulu di Toko Tanaman Pasar RT 04 (ujung jalan kanan).',
      };
    }
    garden.seedStock ??= {};
    garden.seedStock[cropId] = Math.max(0, stock - 1);
  }
  plot.crop = cropId;
  plot.growthDays = 0;
  plot.wateredToday = state.weather === 'rain';
  plot.fertilizedCount = 0;
  plot.careCount = plot.wateredToday ? 1 : 0;
  return { ok: true, cost: 0, crop: spec };
}

/**
 * Saat hujan (`weather === 'rain'`), semua bedeng kebun terbuka yang sedang tumbuh
 * otomatis tersiram air hujan (`wateredToday = true`). Mengembalikan jumlah bedeng yang baru tersiram.
 */
export function syncRainAutoWater(state: GameState): number {
  if (state.weather !== 'rain') return 0;
  const garden = ensureLeftLotGarden(state);
  let newlyWatered = 0;
  for (let i = 0; i < garden.plots.length; i++) {
    const plot = garden.plots[i];
    if (plot.unlocked && plot.crop && !isPlotReadyToHarvest(plot) && !plot.wateredToday) {
      plot.wateredToday = true;
      plot.careCount = (plot.careCount ?? 0) + 1;
      newlyWatered += 1;
    }
  }
  return newlyWatered;
}

export function waterGardenPlot(state: GameState, plotIndex: number): GardenActionResult {
  if (!Number.isInteger(plotIndex) || plotIndex < 0 || plotIndex >= ensureLeftLotGarden(state).plots.length) {
    return { ok: false, reason: 'Bedeng tidak ditemukan.' };
  }
  const garden = ensureLeftLotGarden(state);
  const plot = garden.plots[plotIndex];
  if (!plot.unlocked || !plot.crop) {
    return { ok: false, reason: 'Belum ada tanaman di bedeng ini.' };
  }
  if (isPlotReadyToHarvest(plot)) {
    return { ok: false, reason: 'Tanaman sudah siap panen, tidak perlu disiram.' };
  }
  if (plot.wateredToday) {
    return { ok: false, reason: 'Bedeng ini sudah disiram hari ini.' };
  }
  const water = gardenWater(garden);
  if (!water) return { ok: false, reason: EMPTY_CAN_HINT };
  garden.waterRemaining = water - 1;
  plot.wateredToday = true;
  plot.careCount = (plot.careCount ?? 0) + 1;
  return { ok: true, crop: GARDEN_CROPS[plot.crop] };
}

export function harvestGardenPlot(
  state: GameState,
  plotIndex: number,
  mode: GardenHarvestMode,
  rng: () => number = Math.random
): GardenActionResult {
  if (!Number.isInteger(plotIndex) || plotIndex < 0 || plotIndex >= ensureLeftLotGarden(state).plots.length) {
    return { ok: false, reason: 'Bedeng tidak ditemukan.' };
  }
  const garden = ensureLeftLotGarden(state);
  const plot = garden.plots[plotIndex];
  if (!isPlotReadyToHarvest(plot) || !plot.crop) {
    return { ok: false, reason: 'Tanaman belum siap dipanen.' };
  }
  const spec = GARDEN_CROPS[plot.crop];
  if (mode === 'bag') {
    const space = hasBagSpace(state, 1);
    if (!space.ok) {
      return { ok: false, reason: space.reason };
    }
  }
  const goldChance = computeGoldHarvestChance(plot) + (state.kosIdentity === 'asri' ? 0.05 : 0);
  const isGold = rng() < goldChance;
  const effectivePrice = isGold ? getGoldHarvestPrice(spec) : spec.sellPrice;

  const hadLegacyHarvests = garden.totalHarvested > 0;
  const sp = ensureStoryProgress(state);
  if (sp.discoveredCrops === undefined) {
    const legacyCrops = new Set<GardenCropId>();
    if (hadLegacyHarvests) {
      for (const p of garden.plots) {
        if (p.crop && p.growthDays > 0) legacyCrops.add(p.crop);
      }
      if (garden.harvestStock) {
        for (const cropSpec of GARDEN_CROP_LIST) {
          if ((garden.harvestStock[cropSpec.id] ?? 0) > 0) legacyCrops.add(cropSpec.id);
        }
      }
    }
    sp.discoveredCrops = Array.from(legacyCrops);
  }
  plot.crop = null;
  plot.growthDays = 0;
  plot.wateredToday = false;
  plot.fertilizedCount = 0;
  plot.careCount = 0;
  garden.totalHarvested += 1;
  recordOutdoorActivity(state, 'garden_crop');
  if (!sp.discoveredCrops.includes(spec.id)) {
    sp.discoveredCrops.push(spec.id);
  }

  if (mode === 'bag') {
    if (isGold) {
      garden.goldHarvestStock ??= {};
      garden.goldHarvestStock[spec.id] = (garden.goldHarvestStock[spec.id] ?? 0) + 1;
    } else {
      garden.harvestStock ??= {};
      garden.harvestStock[spec.id] = (garden.harvestStock[spec.id] ?? 0) + 1;
    }
    return { ok: true, storedInBag: true, isGold, crop: spec };
  }

  if (mode === 'sell') {
    state.money += effectivePrice;
    state.totalEarned += effectivePrice;
    return { ok: true, earned: effectivePrice, isGold, crop: spec };
  }

  if (mode === 'shipping_bin') {
    const itemId = isGold ? `${spec.id}:gold` : spec.id;
    const label = isGold ? `${spec.name} ★ Emas` : spec.name;
    depositToShippingBin(state, 'garden', itemId, label, effectivePrice, 1);
    return { ok: true, shipped: true, isGold, crop: spec };
  }

  const risk = state.risk ?? createDefaultRiskState();
  state.risk = risk;
  risk.warungSupplies = (risk.warungSupplies ?? 0) + spec.warungPortions;
  return { ok: true, warungPortionsAdded: spec.warungPortions, isGold, crop: spec };
}

/**
 * Majukan pertumbuhan kebun saat ganti hari.
 * Tanaman yang disiram (atau terkena hujan) bertambah 1 hari tumbuh; status siram direset.
 */
export function advanceLeftLotGardenDay(
  state: GameState,
  isRain = false
): GardenDayAdvanceSummary {
  const garden = ensureLeftLotGarden(state);
  const hasAutoSprinkler = Boolean(state.toolUpgrades?.autoSprinkler);
  let grownCount = 0;
  let readyCount = 0;
  for (let i = 0; i < garden.plots.length; i++) {
    const plot = garden.plots[i];
    if (!plot.unlocked || !plot.crop) {
      plot.wateredToday = false;
      continue;
    }
    const spec = GARDEN_CROPS[plot.crop];
    if (plot.growthDays < spec.growDays && (plot.wateredToday || isRain || hasAutoSprinkler)) {
      plot.growthDays = Math.min(spec.growDays, plot.growthDays + 1);
      if (!plot.wateredToday && (isRain || hasAutoSprinkler)) {
        plot.careCount = (plot.careCount ?? 0) + 1;
      }
      grownCount += 1;
    }
    plot.wateredToday = false;
    if (plot.growthDays >= spec.growDays) {
      readyCount += 1;
    }
  }
  return { grownCount, readyCount };
}
