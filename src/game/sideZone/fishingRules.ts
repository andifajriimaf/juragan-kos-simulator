// Logika murni fitur Mancing di Sungai/Kolam Lahan Kiri.
// Bebas DOM & Three.js agar mudah di-unit-test dan aman untuk save lama.

import type {
  FishingCatchId,
  GameState,
  LeftLotFishingState,
} from '../../types.ts';
import { createDefaultRiskState } from '../save/saveState.ts';
import { depositToShippingBin } from './shippingBinRules.ts';

export const FISHING_ENERGY_COST = 8;
export const FISHING_MAX_CASTS_PER_DAY = 6;

export interface FishingCatchSpec {
  readonly id: FishingCatchId;
  readonly name: string;
  readonly emoji: string;
  readonly weight: number;
  readonly sellPrice: number;
  readonly warungPortions: number;
  readonly isTrash: boolean;
  readonly flavor: string;
}

export const FISHING_CATCHES: Readonly<Record<FishingCatchId, FishingCatchSpec>> = {
  lele: {
    id: 'lele',
    name: 'Ikan Lele Lokal',
    emoji: '🐟',
    weight: 34,
    sellPrice: 25_000,
    warungPortions: 2,
    isTrash: false,
    flavor: 'Segar banget, cocok buat pecel lele!',
  },
  nila: {
    id: 'nila',
    name: 'Ikan Nila Segar',
    emoji: '🐠',
    weight: 28,
    sellPrice: 38_000,
    warungPortions: 3,
    isTrash: false,
    flavor: 'Dagingnya tebal, favorit anak kos.',
  },
  patin: {
    id: 'patin',
    name: 'Ikan Patin Sungai',
    emoji: '🐟',
    weight: 16,
    sellPrice: 55_000,
    warungPortions: 4,
    isTrash: false,
    flavor: 'Lumayan gede, gurih buat lauk warung!',
  },
  gurame: {
    id: 'gurame',
    name: 'Gurame Babon',
    emoji: '🐡',
    weight: 8,
    sellPrice: 90_000,
    warungPortions: 6,
    isTrash: false,
    flavor: 'Tangkapan langka! Harganya mantap.',
  },
  sepatu_tua: {
    id: 'sepatu_tua',
    name: 'Sepatu Tua',
    emoji: '🥾',
    weight: 14,
    sellPrice: 3_000,
    warungPortions: 0,
    isTrash: true,
    flavor: 'Yah, nyangkut rongsokan sungai. Masih laku dijual loak!',
  },
};

export const FISHING_CATCH_LIST: readonly FishingCatchSpec[] = [
  FISHING_CATCHES.lele,
  FISHING_CATCHES.nila,
  FISHING_CATCHES.patin,
  FISHING_CATCHES.gurame,
  FISHING_CATCHES.sepatu_tua,
];

export type FishingResolveMode = 'sell' | 'warung_stock' | 'shipping_bin';

export interface FishingCheckResult {
  ok: boolean;
  reason?: string;
  remainingCasts: number;
}

export interface FishingCastResult {
  ok: boolean;
  reason?: string;
  catchSpec?: FishingCatchSpec;
  remainingCasts: number;
}

export interface FishingResolveResult {
  ok: boolean;
  reason?: string;
  earned?: number;
  warungPortionsAdded?: number;
  shipped?: boolean;
  catchSpec?: FishingCatchSpec;
}

export function createInitialLeftLotFishing(day = 1): LeftLotFishingState {
  return {
    lastFishedDay: day,
    castsToday: 0,
    totalCaught: 0,
    bestCatchId: null,
  };
}

export function isValidFishingCatchId(id: unknown): id is FishingCatchId {
  return typeof id === 'string' && Object.hasOwn(FISHING_CATCHES, id);
}

/** Pastikan `state.leftLotFishing` valid & reset kuota harian bila hari sudah berganti. */
export function ensureLeftLotFishing(state: GameState): LeftLotFishingState {
  const today = Number.isFinite(state.day) && state.day >= 1 ? state.day : 1;
  if (!state.leftLotFishing || typeof state.leftLotFishing !== 'object') {
    state.leftLotFishing = createInitialLeftLotFishing(today);
    return state.leftLotFishing;
  }
  const f = state.leftLotFishing;
  if (!Number.isFinite(f.totalCaught) || f.totalCaught < 0) {
    f.totalCaught = 0;
  }
  if (!Number.isFinite(f.castsToday) || f.castsToday < 0) {
    f.castsToday = 0;
  }
  if (f.lastFishedDay !== today) {
    f.lastFishedDay = today;
    f.castsToday = 0;
  }
  if (f.bestCatchId && !isValidFishingCatchId(f.bestCatchId)) {
    f.bestCatchId = null;
  }
  if (f.pendingCatchId && !isValidFishingCatchId(f.pendingCatchId)) {
    f.pendingCatchId = null;
    f.pendingSweetSpot = false;
  }
  return f;
}

export function canCastFishingLine(state: GameState): FishingCheckResult {
  const f = ensureLeftLotFishing(state);
  const remainingCasts = Math.max(0, FISHING_MAX_CASTS_PER_DAY - f.castsToday);
  if (f.pendingCatchId) {
    return {
      ok: false,
      reason: 'Klaim dulu hasil tangkapan sebelumnya.',
      remainingCasts: state.testMode ? FISHING_MAX_CASTS_PER_DAY : remainingCasts,
    };
  }
  if (state.testMode) {
    return { ok: true, remainingCasts: FISHING_MAX_CASTS_PER_DAY };
  }
  if (remainingCasts <= 0) {
    return {
      ok: false,
      reason: 'Ikan di sungai sudah kenyang hari ini. Coba mancing lagi besok pagi!',
      remainingCasts: 0,
    };
  }
  const energy = state.energy ?? 100;
  if (energy < FISHING_ENERGY_COST) {
    return {
      ok: false,
      reason: `Energi kurang (butuh ${FISHING_ENERGY_COST} energi untuk mancing).`,
      remainingCasts,
    };
  }
  return { ok: true, remainingCasts };
}

/**
 * Pilih hasil tangkapan berdasarkan nilai acak [0, 1).
 * Jika `sweetSpotHit` true (pemain menarik pas di zona hijau), sampah disingkirkan
 * dan peluang ikan bernilai lebih tinggi sedikit meningkat.
 */
export function rollFishingCatch(rngValue: number, sweetSpotHit = false): FishingCatchSpec {
  const clamped = Math.max(0, Math.min(0.999999, Number.isFinite(rngValue) ? rngValue : 0));
  const pool = sweetSpotHit
    ? FISHING_CATCH_LIST.filter((c) => !c.isTrash)
    : FISHING_CATCH_LIST;
  let totalWeight = 0;
  for (let i = 0; i < pool.length; i++) {
    totalWeight += pool[i].weight;
  }
  let cursor = clamped * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    cursor -= pool[i].weight;
    if (cursor < 0) return pool[i];
  }
  return pool[pool.length - 1];
}

export function performFishingCast(
  state: GameState,
  rngValue = Math.random(),
  sweetSpotHit = false
): FishingCastResult {
  const check = canCastFishingLine(state);
  if (!check.ok) {
    return { ok: false, reason: check.reason, remainingCasts: check.remainingCasts };
  }
  const f = ensureLeftLotFishing(state);
  if (!state.testMode) {
    state.energy = Math.max(0, (state.energy ?? 100) - FISHING_ENERGY_COST);
    f.castsToday += 1;
  }
  const catchSpec = rollFishingCatch(rngValue, sweetSpotHit);
  f.pendingCatchId = catchSpec.id;
  f.pendingSweetSpot = sweetSpotHit;
  if (!catchSpec.isTrash) {
    f.totalCaught += 1;
    const prevBest = f.bestCatchId ? FISHING_CATCHES[f.bestCatchId] : null;
    if (!prevBest || catchSpec.sellPrice > prevBest.sellPrice) {
      f.bestCatchId = catchSpec.id;
    }
  }
  const remainingCasts = state.testMode
    ? FISHING_MAX_CASTS_PER_DAY
    : Math.max(0, FISHING_MAX_CASTS_PER_DAY - f.castsToday);
  return { ok: true, catchSpec, remainingCasts };
}

export function resolveFishingCatch(
  state: GameState,
  catchId: FishingCatchId,
  mode: FishingResolveMode
): FishingResolveResult {
  if (!isValidFishingCatchId(catchId)) {
    return { ok: false, reason: 'Hasil tangkapan tidak valid.' };
  }
  const spec = FISHING_CATCHES[catchId];
  if (mode === 'sell') {
    state.money += spec.sellPrice;
    state.totalEarned += spec.sellPrice;
    if (state.leftLotFishing?.pendingCatchId === catchId) {
      state.leftLotFishing.pendingCatchId = null;
      state.leftLotFishing.pendingSweetSpot = false;
    }
    return { ok: true, earned: spec.sellPrice, catchSpec: spec };
  }
  if (mode === 'shipping_bin') {
    if (spec.isTrash) {
      return { ok: false, reason: 'Sampah sungai tidak diterima pengepul di Kotak Kirim.' };
    }
    depositToShippingBin(state, 'fishing', spec.id, spec.name, spec.sellPrice, 1);
    if (state.leftLotFishing?.pendingCatchId === catchId) {
      state.leftLotFishing.pendingCatchId = null;
      state.leftLotFishing.pendingSweetSpot = false;
    }
    return { ok: true, shipped: true, catchSpec: spec };
  }
  if (spec.isTrash || spec.warungPortions <= 0) {
    return { ok: false, reason: 'Barang ini tidak bisa dimasukkan ke stok Warung.' };
  }
  const risk = state.risk ?? createDefaultRiskState();
  state.risk = risk;
  risk.warungSupplies = (risk.warungSupplies ?? 0) + spec.warungPortions;
  if (state.leftLotFishing?.pendingCatchId === catchId) {
    state.leftLotFishing.pendingCatchId = null;
    state.leftLotFishing.pendingSweetSpot = false;
  }
  return { ok: true, warungPortionsAdded: spec.warungPortions, catchSpec: spec };
}
