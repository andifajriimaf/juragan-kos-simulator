// Logika murni Kebun KosKita (Lahan Kiri — 4 bedeng sayur bertahap).
// Bebas DOM & Three.js agar mudah di-unit-test dan aman terhadap save lama.

import type {
  GameState,
  GardenCropId,
  LeftLotGardenPlotState,
  LeftLotGardenState,
} from '../../types.ts';
import { createDefaultRiskState } from '../save/saveState.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { depositToShippingBin } from './shippingBinRules.ts';

export const GARDEN_PLOT_COUNT = 4;

/** Biaya buka bedeng (index 0 & 1 gratis sejak awal, index 2 & 3 bertahap). */
export const GARDEN_PLOT_UNLOCK_COSTS: readonly number[] = [0, 0, 150_000, 250_000];

export interface GardenCropSpec {
  readonly id: GardenCropId;
  readonly name: string;
  readonly seedCost: number;
  readonly growDays: number;
  readonly sellPrice: number;
  readonly warungPortions: number;
}

export const GARDEN_CROPS: Readonly<Record<GardenCropId, GardenCropSpec>> = {
  kangkung: {
    id: 'kangkung',
    name: 'Kangkung',
    seedCost: 15_000,
    growDays: 2,
    sellPrice: 40_000,
    warungPortions: 3,
  },
  cabai: {
    id: 'cabai',
    name: 'Cabai Rawit',
    seedCost: 25_000,
    growDays: 3,
    sellPrice: 70_000,
    warungPortions: 5,
  },
  tomat: {
    id: 'tomat',
    name: 'Tomat Segar',
    seedCost: 35_000,
    growDays: 3,
    sellPrice: 95_000,
    warungPortions: 7,
  },
};

export const GARDEN_CROP_LIST: readonly GardenCropSpec[] = [
  GARDEN_CROPS.kangkung,
  GARDEN_CROPS.cabai,
  GARDEN_CROPS.tomat,
];

export type GardenPlotVisualStage = 'locked' | 'empty' | 'seedling' | 'growing' | 'ready';

export type GardenHarvestMode = 'sell' | 'warung_stock' | 'shipping_bin';

export interface GardenActionResult {
  ok: boolean;
  reason?: string;
  cost?: number;
  earned?: number;
  warungPortionsAdded?: number;
  shipped?: boolean;
  crop?: GardenCropSpec;
}

export interface GardenDayAdvanceSummary {
  grownCount: number;
  readyCount: number;
}

function createDefaultPlot(index: number): LeftLotGardenPlotState {
  return {
    unlocked: (GARDEN_PLOT_UNLOCK_COSTS[index] ?? 0) === 0,
    crop: null,
    growthDays: 0,
    wateredToday: false,
  };
}

export function createInitialLeftLotGarden(): LeftLotGardenState {
  const plots: LeftLotGardenPlotState[] = [];
  for (let i = 0; i < GARDEN_PLOT_COUNT; i++) {
    plots.push(createDefaultPlot(i));
  }
  return { plots, totalHarvested: 0 };
}

/** Pastikan `state.leftLotGarden` selalu valid & lengkap 4 bedeng (kompatibel save lama). */
export function ensureLeftLotGarden(state: GameState): LeftLotGardenState {
  if (!state.leftLotGarden || !Array.isArray(state.leftLotGarden.plots)) {
    state.leftLotGarden = createInitialLeftLotGarden();
    return state.leftLotGarden;
  }
  const garden = state.leftLotGarden;
  while (garden.plots.length < GARDEN_PLOT_COUNT) {
    garden.plots.push(createDefaultPlot(garden.plots.length));
  }
  for (let i = 0; i < GARDEN_PLOT_COUNT; i++) {
    const p = garden.plots[i];
    if (!p || typeof p !== 'object') {
      garden.plots[i] = createDefaultPlot(i);
      continue;
    }
    if ((GARDEN_PLOT_UNLOCK_COSTS[i] ?? 0) === 0) {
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
  return garden;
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

export function getGardenPlotInteractLabel(plot: LeftLotGardenPlotState, index: number): string {
  const num = index + 1;
  const stage = getPlotVisualStage(plot);
  if (stage === 'locked') return `Buka Bedeng #${num}`;
  if (stage === 'empty') return `Tanam di Bedeng #${num}`;
  const spec = GARDEN_CROPS[plot.crop as GardenCropId];
  if (stage === 'ready') return `Panen ${spec.name} (Bedeng #${num})`;
  return plot.wateredToday
    ? `Cek ${spec.name} · Sudah Disiram (#${num})`
    : `Siram ${spec.name} (Bedeng #${num})`;
}

export function unlockGardenPlot(state: GameState, plotIndex: number): GardenActionResult {
  if (plotIndex < 0 || plotIndex >= GARDEN_PLOT_COUNT) {
    return { ok: false, reason: 'Bedeng tidak ditemukan.' };
  }
  const garden = ensureLeftLotGarden(state);
  const plot = garden.plots[plotIndex];
  if (plot.unlocked) {
    return { ok: false, reason: 'Bedeng sudah terbuka.' };
  }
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
  if (plotIndex < 0 || plotIndex >= GARDEN_PLOT_COUNT) {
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
    return { ok: false, reason: 'Bedeng ini masih ada tanamannya.' };
  }
  if (!state.testMode && state.money < spec.seedCost) {
    return { ok: false, reason: 'Saldo belum cukup untuk beli bibit.' };
  }
  const paid = state.testMode ? 0 : spec.seedCost;
  if (paid > 0) {
    state.money -= paid;
  }
  plot.crop = cropId;
  plot.growthDays = 0;
  plot.wateredToday = state.weather === 'rain';
  return { ok: true, cost: paid, crop: spec };
}

/**
 * Saat hujan (`weather === 'rain'`), semua bedeng kebun terbuka yang sedang tumbuh
 * otomatis tersiram air hujan (`wateredToday = true`). Mengembalikan jumlah bedeng yang baru tersiram.
 */
export function syncRainAutoWater(state: GameState): number {
  if (state.weather !== 'rain') return 0;
  const garden = ensureLeftLotGarden(state);
  let newlyWatered = 0;
  for (let i = 0; i < GARDEN_PLOT_COUNT; i++) {
    const plot = garden.plots[i];
    if (plot.unlocked && plot.crop && !isPlotReadyToHarvest(plot) && !plot.wateredToday) {
      plot.wateredToday = true;
      newlyWatered += 1;
    }
  }
  return newlyWatered;
}

export function waterGardenPlot(state: GameState, plotIndex: number): GardenActionResult {
  if (plotIndex < 0 || plotIndex >= GARDEN_PLOT_COUNT) {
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
  plot.wateredToday = true;
  return { ok: true, crop: GARDEN_CROPS[plot.crop] };
}

export function harvestGardenPlot(
  state: GameState,
  plotIndex: number,
  mode: GardenHarvestMode
): GardenActionResult {
  if (plotIndex < 0 || plotIndex >= GARDEN_PLOT_COUNT) {
    return { ok: false, reason: 'Bedeng tidak ditemukan.' };
  }
  const garden = ensureLeftLotGarden(state);
  const plot = garden.plots[plotIndex];
  if (!isPlotReadyToHarvest(plot) || !plot.crop) {
    return { ok: false, reason: 'Tanaman belum siap dipanen.' };
  }
  const spec = GARDEN_CROPS[plot.crop];
  plot.crop = null;
  plot.growthDays = 0;
  plot.wateredToday = false;
  garden.totalHarvested += 1;
  const sp = ensureStoryProgress(state);
  sp.discoveredCrops ??= [];
  if (!sp.discoveredCrops.includes(spec.id)) {
    sp.discoveredCrops.push(spec.id);
  }

  if (mode === 'sell') {
    state.money += spec.sellPrice;
    state.totalEarned += spec.sellPrice;
    return { ok: true, earned: spec.sellPrice, crop: spec };
  }

  if (mode === 'shipping_bin') {
    depositToShippingBin(state, 'garden', spec.id, spec.name, spec.sellPrice, 1);
    return { ok: true, shipped: true, crop: spec };
  }

  const risk = state.risk ?? createDefaultRiskState();
  state.risk = risk;
  risk.warungSupplies = (risk.warungSupplies ?? 0) + spec.warungPortions;
  return { ok: true, warungPortionsAdded: spec.warungPortions, crop: spec };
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
  for (let i = 0; i < GARDEN_PLOT_COUNT; i++) {
    const plot = garden.plots[i];
    if (!plot.unlocked || !plot.crop) {
      plot.wateredToday = false;
      continue;
    }
    const spec = GARDEN_CROPS[plot.crop];
    if (plot.growthDays < spec.growDays && (plot.wateredToday || isRain || hasAutoSprinkler)) {
      plot.growthDays = Math.min(spec.growDays, plot.growthDays + 1);
      grownCount += 1;
    }
    plot.wateredToday = false;
    if (plot.growthDays >= spec.growDays) {
      readyCount += 1;
    }
  }
  return { grownCount, readyCount };
}
