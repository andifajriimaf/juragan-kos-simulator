// Logika murni fitur Mancing & Tas Ikan di Lahan Kiri.
// Bebas DOM & Three.js agar mudah di-unit-test dan aman untuk save lama.

import type {
  FishingCatchId,
  GameState,
  LeftLotFishingState,
} from '../../types.ts';
import { createDefaultRiskState } from '../save/saveState.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { depositToShippingBin } from './shippingBinRules.ts';
import { hasBagSpace } from './bagRules.ts';

export const FISHING_ENERGY_COST = 8;
export const FISHING_MAX_CASTS_PER_DAY = 30;
export const FISHING_OPEN_HOUR = 6;
export const FISHING_CLOSE_HOUR = 18;
export const FISHING_ROD_STARTER_PRICE = 120_000;
export const FISHING_ROD_PRO_PRICE = 450_000;
/** Peluang minimal ikan lepas saat reel 100% meski joran sudah di-upgrade maksimal. */
export const FISHING_MIN_ESCAPE_CHANCE = 0.05;

export type FishingRodTier = 0 | 1 | 2;

export interface FishingRodPurchaseResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly tier?: 1 | 2;
  readonly costPaid?: number;
}

/** Cek apakah jam sekarang berada dalam jam buka mancing (pagi–sore 06.00–18.00). */
export function isFishingOpenHour(timeOfDay?: number): boolean {
  if (typeof timeOfDay !== 'number' || !Number.isFinite(timeOfDay)) return true;
  return timeOfDay >= FISHING_OPEN_HOUR && timeOfDay < FISHING_CLOSE_HOUR;
}

export type FishingRarity = 'Biasa' | 'Segar' | 'Langka' | 'Rongsokan';

export interface FishingCatchSpec {
  readonly id: FishingCatchId;
  readonly name: string;
  readonly emoji: string;
  readonly rarity: FishingRarity;
  readonly rarityColorHex: number;
  readonly minKg: number;
  readonly maxKg: number;
  /** Kecepatan gerak ikan di mini-game reel Fish It (1 = santai, 1.55 = lincah). */
  readonly reelAgility: number;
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
    rarity: 'Biasa',
    rarityColorHex: 0x38bdf8,
    minKg: 0.4,
    maxKg: 1.4,
    reelAgility: 1.0,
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
    rarity: 'Biasa',
    rarityColorHex: 0x34d399,
    minKg: 0.5,
    maxKg: 1.8,
    reelAgility: 1.15,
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
    rarity: 'Segar',
    rarityColorHex: 0xa78bfa,
    minKg: 1.2,
    maxKg: 3.4,
    reelAgility: 1.32,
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
    rarity: 'Langka',
    rarityColorHex: 0xfbbf24,
    minKg: 2.2,
    maxKg: 5.5,
    reelAgility: 1.52,
    weight: 8,
    sellPrice: 90_000,
    warungPortions: 6,
    isTrash: false,
    flavor: 'Tangkapan langka! Pengepul & warga pasti berebut.',
  },
  sepatu_tua: {
    id: 'sepatu_tua',
    name: 'Sepatu Tua',
    emoji: '🥾',
    rarity: 'Rongsokan',
    rarityColorHex: 0x94a3b8,
    minKg: 0.3,
    maxKg: 0.6,
    reelAgility: 0.85,
    weight: 14,
    sellPrice: 3_000,
    warungPortions: 0,
    isTrash: true,
    flavor: 'Yah, nyangkut rongsokan danau. Simpan dulu di tas lalu buang nanti.',
  },
};

export const FISHING_CATCH_LIST: readonly FishingCatchSpec[] = [
  FISHING_CATCHES.lele,
  FISHING_CATCHES.nila,
  FISHING_CATCHES.patin,
  FISHING_CATCHES.gurame,
  FISHING_CATCHES.sepatu_tua,
];

export type FishingResolveMode = 'bag' | 'sell' | 'warung_stock' | 'shipping_bin';
export type FishBagConsumeMode = 'shipping_bin' | 'warung_stock' | 'gift';

export interface FishingCheckResult {
  ok: boolean;
  reason?: string;
  remainingCasts: number;
}

export interface FishingCastResult {
  ok: boolean;
  reason?: string;
  escaped?: boolean;
  catchSpec?: FishingCatchSpec;
  weightKg?: number;
  remainingCasts: number;
}

export interface FishingResolveResult {
  ok: boolean;
  reason?: string;
  earned?: number;
  warungPortionsAdded?: number;
  shipped?: boolean;
  storedInBag?: boolean;
  consumedCount?: number;
  catchSpec?: FishingCatchSpec;
}

export function createInitialLeftLotFishing(day = 1): LeftLotFishingState {
  return {
    lastFishedDay: day,
    castsToday: 0,
    totalCaught: 0,
    bestCatchId: null,
    fishStock: {},
  };
}

export function isValidFishingCatchId(id: unknown): id is FishingCatchId {
  return typeof id === 'string' && Object.hasOwn(FISHING_CATCHES, id);
}

/** Hitung berat tangkapan (1 desimal kg) secara deterministik dari rngValue [0, 1). */
export function rollCatchWeightKg(spec: FishingCatchSpec, rngValue = Math.random()): number {
  const clamped = Math.max(0, Math.min(0.999999, Number.isFinite(rngValue) ? rngValue : 0.5));
  const raw = spec.minKg + clamped * (spec.maxKg - spec.minKg);
  return Math.round(raw * 10) / 10;
}

/**
 * Penambahan progress (%) per tap pada mini-game mancing tap-tap (tanpa zona hijau).
 * Ikan biasa +16%/tap, ikan segar +14%/tap, ikan langka +11%/tap agar mudah & seru di HP.
 */
export function computeReelTapGain(reelAgility: number): number {
  if (reelAgility >= 1.35) return 11;
  if (reelAgility >= 1.15) return 14;
  return 16;
}

/**
 * Hitung peluang ikan lepas meski tarikan reel mencapai 100%.
 * Semakin langka ikannya semakin besar peluang lepas; upgrade joran menurunkan peluang
 * secara bertahap namun selalu menyisakan batas bawah `FISHING_MIN_ESCAPE_CHANCE` (5%).
 * Rongsokan tidak bisa berenang lepas (0%).
 */
export function computeFishingEscapeChance(
  spec: FishingCatchSpec,
  rodTier: number = 1
): number {
  if (spec.isTrash || spec.rarity === 'Rongsokan') return 0;
  let base = 0.1;
  if (spec.rarity === 'Langka') {
    base = 0.33;
  } else if (spec.rarity === 'Segar') {
    base = 0.2;
  }
  const normalizedTier = Number.isFinite(rodTier) ? Math.floor(rodTier) : 1;
  const upgradeLevels = Math.max(0, normalizedTier - 1);
  const reduction = upgradeLevels * 0.08;
  return Math.max(FISHING_MIN_ESCAPE_CHANCE, Math.round((base - reduction) * 1000) / 1000);
}

/** Tentukan secara deterministik (pakai `rng`) apakah ikan berhasil lepas di ujung joran saat reel 100%. */
export function rollFishingEscape(
  spec: FishingCatchSpec,
  rodTier: number = 1,
  rng: () => number = Math.random
): boolean {
  const chance = computeFishingEscapeChance(spec, rodTier);
  if (chance <= 0) return false;
  const raw = rng();
  const clamped = Number.isFinite(raw) ? Math.max(0, Math.min(0.999999, raw)) : 0.5;
  return clamped < chance;
}

/**
 * Selesaikan tarikan reel 100%: cek peluang ikan lepas terlebih dahulu.
 * Jika ikan lepas: `escaped: true`, kuota tangkapan harian (`castsToday`) & Tas TIDAK berubah.
 * Jika berhasil: catat tangkapan via `recordLandedFishingCatch`.
 */
export function resolveFishingReelCompletion(
  state: GameState,
  catchId: FishingCatchId,
  sweetSpotHit: boolean,
  weightKg: number,
  rng: () => number = Math.random
): FishingCastResult {
  if (!isValidFishingCatchId(catchId)) {
    return { ok: false, reason: 'Hasil tangkapan tidak valid.', remainingCasts: 0 };
  }
  const catchSpec = FISHING_CATCHES[catchId];
  const rodTier = getFishingRodTier(state);
  if (rollFishingEscape(catchSpec, rodTier, rng)) {
    const f = ensureLeftLotFishing(state);
    const remainingCasts = state.testMode
      ? FISHING_MAX_CASTS_PER_DAY
      : Math.max(0, FISHING_MAX_CASTS_PER_DAY - f.castsToday);
    return {
      ok: true,
      escaped: true,
      catchSpec,
      weightKg,
      remainingCasts,
    };
  }
  return recordLandedFishingCatch(state, catchId, sweetSpotHit, weightKg);
}

function sanitizeFishStock(raw: unknown): Partial<Record<FishingCatchId, number>> {
  const clean: Partial<Record<FishingCatchId, number>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
  const rec = raw as Record<string, unknown>;
  for (let i = 0; i < FISHING_CATCH_LIST.length; i++) {
    const id = FISHING_CATCH_LIST[i].id;
    const val = rec[id];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      clean[id] = Math.floor(val);
    }
  }
  return clean;
}

/** Pastikan `state.leftLotFishing` valid & reset kuota harian bila hari sudah berganti. */
export function ensureLeftLotFishing(state: GameState): LeftLotFishingState {
  const today = Number.isFinite(state.day) && state.day >= 1 ? state.day : 1;
  if (!state.leftLotFishing || typeof state.leftLotFishing !== 'object' || Array.isArray(state.leftLotFishing)) {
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
    f.pendingWeightKg = undefined;
  }
  if (f.fishStock !== undefined) {
    f.fishStock = sanitizeFishStock(f.fishStock);
  }
  // Kompatibilitas save lama: pemain yang sudah pernah mancing atau punya Joran Pro otomatis memiliki joran.
  if (f.ownedFishingRod === undefined && (f.totalCaught > 0 || Boolean(state.toolUpgrades?.proFishingRod))) {
    f.ownedFishingRod = true;
    f.fishingRodTier = state.toolUpgrades?.proFishingRod ? 2 : 1;
  } else if (state.toolUpgrades?.proFishingRod) {
    f.ownedFishingRod = true;
    f.fishingRodTier = 2;
  } else if (f.fishingRodTier === 1 || f.fishingRodTier === 2) {
    f.ownedFishingRod = true;
  }
  return f;
}

/** Cek apakah pemain sudah memiliki joran pancing (read-only, aman untuk save lama). */
export function hasOwnedFishingRod(state: GameState): boolean {
  if (state.testMode) return true;
  if (state.toolUpgrades?.proFishingRod) return true;
  const f = state.leftLotFishing;
  if (!f || typeof f !== 'object' || Array.isArray(f)) return false;
  if (f.ownedFishingRod === true) return true;
  if (f.fishingRodTier === 1 || f.fishingRodTier === 2) return true;
  return Number.isFinite(f.totalCaught) && f.totalCaught > 0;
}

/** Ambil tier joran yang dimiliki: 0 = belum punya, 1 = Pemula, 2 = Pro. */
export function getFishingRodTier(state: GameState): FishingRodTier {
  if (state.toolUpgrades?.proFishingRod) return 2;
  const f = state.leftLotFishing;
  if (f && typeof f === 'object' && !Array.isArray(f)) {
    if (f.fishingRodTier === 2) return 2;
    if (f.ownedFishingRod === true || f.fishingRodTier === 1) return 1;
    if (Number.isFinite(f.totalCaught) && f.totalCaught > 0) return 1;
  }
  return 0;
}

/**
 * Beli atau upgrade Joran Pancing di Toko Pancing Pasar RT 04.
 * Tier 1 = Joran Pemula (Rp 120.000), Tier 2 = Joran Pro (Rp 450.000, peluang ikan Langka & Segar jauh naik).
 */
export function buyFishingRodInMarket(
  state: GameState,
  targetTier: 1 | 2
): FishingRodPurchaseResult {
  const f = ensureLeftLotFishing(state);
  const current = getFishingRodTier(state);
  if (targetTier === 1) {
    if (current >= 1) {
      return { ok: false, reason: 'Kamu sudah punya Joran Pancing!' };
    }
    const price = state.testMode ? 0 : FISHING_ROD_STARTER_PRICE;
    if (state.money < price) {
      return { ok: false, reason: 'Saldo belum cukup untuk beli Joran Pancing Pemula.' };
    }
    if (price > 0) state.money -= price;
    f.ownedFishingRod = true;
    f.fishingRodTier = 1;
    return { ok: true, tier: 1, costPaid: price };
  }
  if (current >= 2) {
    return { ok: false, reason: 'Joran Pancing kamu sudah level Pro maksimal!' };
  }
  if (current < 1) {
    return { ok: false, reason: 'Beli Joran Pancing Pemula dulu sebelum upgrade ke Joran Pro.' };
  }
  const price = state.testMode ? 0 : FISHING_ROD_PRO_PRICE;
  if (state.money < price) {
    return { ok: false, reason: 'Saldo belum cukup untuk upgrade ke Joran Pancing Pro.' };
  }
  if (price > 0) state.money -= price;
  f.ownedFishingRod = true;
  f.fishingRodTier = 2;
  state.toolUpgrades = { ...(state.toolUpgrades ?? {}), proFishingRod: true };
  return { ok: true, tier: 2, costPaid: price };
}

/** Ambil salinan stok ikan di Tas pemain secara read-only (tidak memutasi save lama). */
export function getFishBagStock(state: GameState): Record<FishingCatchId, number> {
  const raw =
    state.leftLotFishing && typeof state.leftLotFishing === 'object' && !Array.isArray(state.leftLotFishing)
      ? state.leftLotFishing.fishStock
      : undefined;
  const stock = sanitizeFishStock(raw);
  return {
    lele: stock.lele ?? 0,
    nila: stock.nila ?? 0,
    patin: stock.patin ?? 0,
    gurame: stock.gurame ?? 0,
    sepatu_tua: stock.sepatu_tua ?? 0,
  };
}

/** Total item/ikan di dalam Tas pemain. Set `excludeTrash = true` untuk menghitung ikan layak konsumsi saja. */
export function getTotalFishInBag(state: GameState, excludeTrash = false): number {
  const stock = getFishBagStock(state);
  let total = 0;
  for (let i = 0; i < FISHING_CATCH_LIST.length; i++) {
    const spec = FISHING_CATCH_LIST[i];
    if (excludeTrash && spec.isTrash) continue;
    total += stock[spec.id];
  }
  return total;
}

export function canCastFishingLine(state: GameState): FishingCheckResult {
  const f = ensureLeftLotFishing(state);
  const remainingCasts = Math.max(0, FISHING_MAX_CASTS_PER_DAY - f.castsToday);
  if (f.pendingCatchId) {
    return {
      ok: false,
      reason: 'Simpan dulu hasil tangkapan sebelumnya ke Tas.',
      remainingCasts: state.testMode ? FISHING_MAX_CASTS_PER_DAY : remainingCasts,
    };
  }
  const space = hasBagSpace(state, 1);
  if (!space.ok) {
    return {
      ok: false,
      reason: space.reason,
      remainingCasts: state.testMode ? FISHING_MAX_CASTS_PER_DAY : remainingCasts,
    };
  }
  if (state.testMode) {
    return { ok: true, remainingCasts: FISHING_MAX_CASTS_PER_DAY };
  }
  if (!hasOwnedFishingRod(state)) {
    return {
      ok: false,
      reason: '🎣 Belum punya joran! Beli dulu di Toko Pancing Pasar RT 04 (ujung jalan kanan).',
      remainingCasts,
    };
  }
  if (!isFishingOpenHour(state.timeOfDay)) {
    return {
      ok: false,
      reason: '🌙 Danau sudah gelap — mancing hanya buka pagi sampai sore (06.00–18.00).',
      remainingCasts,
    };
  }
  if (remainingCasts <= 0) {
    return {
      ok: false,
      reason: 'Ikan di danau sudah kenyang hari ini. Coba mancing lagi besok pagi!',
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
 * Jika `sweetSpotHit` true (lemparan power/tarikan mantap), sampah disingkirkan.
 * Jika `hasProRod` true (Joran Pro), peluang ikan Segar (Patin) & Langka (Gurame) meningkat jauh.
 */
export function rollFishingCatch(
  rngValue: number,
  sweetSpotHit = false,
  hasProRod = false
): FishingCatchSpec {
  const clamped = Math.max(0, Math.min(0.999999, Number.isFinite(rngValue) ? rngValue : 0));
  const pool = sweetSpotHit
    ? FISHING_CATCH_LIST.filter((c) => !c.isTrash)
    : FISHING_CATCH_LIST;
  const effectiveWeight = (spec: FishingCatchSpec): number => {
    if (!hasProRod) return spec.weight;
    if (spec.rarity === 'Langka') return spec.weight * 2.5;
    if (spec.rarity === 'Segar') return spec.weight * 1.6;
    if (spec.isTrash) return spec.weight * 0.25;
    return spec.weight;
  };
  let totalWeight = 0;
  for (let i = 0; i < pool.length; i++) {
    totalWeight += effectiveWeight(pool[i]);
  }
  let cursor = clamped * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    cursor -= effectiveWeight(pool[i]);
    if (cursor < 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/** Potong energi saat pemain melempar pancing (kuota harian HANYA berkurang jika ikan benar-benar tertangkap). */
export function spendFishingCastAttempt(state: GameState): FishingCheckResult {
  const check = canCastFishingLine(state);
  if (!check.ok) return check;
  const f = ensureLeftLotFishing(state);
  if (!state.testMode) {
    state.energy = Math.max(0, (state.energy ?? 100) - FISHING_ENERGY_COST);
  }
  const remainingCasts = state.testMode
    ? FISHING_MAX_CASTS_PER_DAY
    : Math.max(0, FISHING_MAX_CASTS_PER_DAY - f.castsToday);
  return { ok: true, remainingCasts };
}

/** Catat ikan yang benar-benar berhasil ditarik & hitung ke kuota tangkapan harian (gagal tarik/sampah tidak mengurangi kuota). */
export function recordLandedFishingCatch(
  state: GameState,
  catchId: FishingCatchId,
  sweetSpotHit: boolean,
  weightKg: number
): FishingCastResult {
  if (!isValidFishingCatchId(catchId)) {
    return { ok: false, reason: 'Hasil tangkapan tidak valid.', remainingCasts: 0 };
  }
  const f = ensureLeftLotFishing(state);
  // Save dengan totalCaught === 0 yang baru saja mendaratkan ikan pertama harus mulai memakai fishStock
  // supaya ikan pending (belum disimpan ke Tas) tidak dianggap bingkisan legacy gratis.
  if (f.fishStock === undefined && f.totalCaught === 0) {
    f.fishStock = {};
  }
  const catchSpec = FISHING_CATCHES[catchId];
  f.pendingCatchId = catchSpec.id;
  f.pendingSweetSpot = sweetSpotHit;
  f.pendingWeightKg = weightKg;
  if (!catchSpec.isTrash) {
    if (!state.testMode) {
      f.castsToday += 1;
    }
    f.totalCaught += 1;
    const prevBest = f.bestCatchId && isValidFishingCatchId(f.bestCatchId) ? FISHING_CATCHES[f.bestCatchId] : null;
    if (!prevBest || catchSpec.sellPrice > prevBest.sellPrice) {
      f.bestCatchId = catchSpec.id;
    }
    const sp = ensureStoryProgress(state);
    sp.discoveredFish ??= [];
    if (!sp.discoveredFish.includes(catchSpec.id)) {
      sp.discoveredFish.push(catchSpec.id);
    }
  }
  const remainingCasts = state.testMode
    ? FISHING_MAX_CASTS_PER_DAY
    : Math.max(0, FISHING_MAX_CASTS_PER_DAY - f.castsToday);
  return { ok: true, catchSpec, weightKg, remainingCasts };
}

export function performFishingCast(
  state: GameState,
  rngValue = Math.random(),
  sweetSpotHit = false
): FishingCastResult {
  const spent = spendFishingCastAttempt(state);
  if (!spent.ok) {
    return { ok: false, reason: spent.reason, remainingCasts: spent.remainingCasts };
  }
  const catchSpec = rollFishingCatch(rngValue, sweetSpotHit, Boolean(state.toolUpgrades?.proFishingRod));
  const weightKg = rollCatchWeightKg(catchSpec, (rngValue * 7.13) % 1);
  return recordLandedFishingCatch(state, catchSpec.id, sweetSpotHit, weightKg);
}

/** Simpan hasil tangkapan ke Tas pemain (`leftLotFishing.fishStock`) dan bersihkan pendingCatchId. */
export function storeCatchInBag(state: GameState, catchId: FishingCatchId): FishingResolveResult {
  if (!isValidFishingCatchId(catchId)) {
    return { ok: false, reason: 'Hasil tangkapan tidak valid.' };
  }
  const space = hasBagSpace(state, 1);
  if (!space.ok) {
    return { ok: false, reason: space.reason };
  }
  const f = ensureLeftLotFishing(state);
  const stock = f.fishStock ?? {};
  stock[catchId] = (stock[catchId] ?? 0) + 1;
  f.fishStock = stock;
  if (f.pendingCatchId === catchId) {
    f.pendingCatchId = null;
    f.pendingSweetSpot = false;
    f.pendingWeightKg = undefined;
  }
  return { ok: true, storedInBag: true, catchSpec: FISHING_CATCHES[catchId] };
}

/**
 * Ambil ikan dari Tas pemain untuk ditaruh ke Kotak Kirim, stok Warung Pecel, atau bingkisan warga.
 * (Tidak ada jual instan dari tas — pencairan uang lewat Kotak Kirim / Warung).
 */
export function consumeFishFromBag(
  state: GameState,
  catchId: FishingCatchId,
  mode: FishBagConsumeMode,
  qty = 1
): FishingResolveResult {
  if (!isValidFishingCatchId(catchId)) {
    return { ok: false, reason: 'Jenis ikan tidak valid.' };
  }
  const spec = FISHING_CATCHES[catchId];
  const f = ensureLeftLotFishing(state);
  const stock = f.fishStock ?? {};
  const available = stock[catchId] ?? 0;
  const amount = Math.max(1, Math.floor(Number.isFinite(qty) ? qty : 1));
  if (available < amount) {
    return { ok: false, reason: `${spec.name} di Tas tidak cukup.` };
  }
  if (spec.isTrash) {
    return { ok: false, reason: 'Rongsokan tidak bisa disetor atau dijadikan bingkisan.' };
  }

  if (mode === 'shipping_bin') {
    depositToShippingBin(state, 'fishing', spec.id, spec.name, spec.sellPrice, amount);
    stock[catchId] = available - amount;
    if (stock[catchId] <= 0) delete stock[catchId];
    return { ok: true, shipped: true, consumedCount: amount, catchSpec: spec };
  }

  if (mode === 'warung_stock') {
    if (spec.warungPortions <= 0) {
      return { ok: false, reason: 'Barang ini tidak bisa dimasukkan ke stok Warung.' };
    }
    const risk = state.risk ?? createDefaultRiskState();
    state.risk = risk;
    const added = spec.warungPortions * amount;
    risk.warungSupplies = (risk.warungSupplies ?? 0) + added;
    stock[catchId] = available - amount;
    if (stock[catchId] <= 0) delete stock[catchId];
    return { ok: true, warungPortionsAdded: added, consumedCount: amount, catchSpec: spec };
  }

  // mode === 'gift'
  stock[catchId] = available - amount;
  if (stock[catchId] <= 0) delete stock[catchId];
  return { ok: true, consumedCount: amount, catchSpec: spec };
}

/** Ambil 1 ikan segar pertama dari Tas saat memberikan bingkisan ikan ke warga (return null jika tas kosong). */
export function consumeAnyFreshFishForGift(state: GameState): FishingCatchSpec | null {
  const stock = getFishBagStock(state);
  for (let i = 0; i < FISHING_CATCH_LIST.length; i++) {
    const spec = FISHING_CATCH_LIST[i];
    if (!spec.isTrash && stock[spec.id] > 0) {
      const res = consumeFishFromBag(state, spec.id, 'gift', 1);
      if (res.ok) return spec;
    }
  }
  return null;
}

/** Taruh semua ikan layak konsumsi dari Tas sekaligus ke Kotak Kirim (Shipping Bin). */
export function depositAllFishFromBagToShippingBin(state: GameState): {
  ok: boolean;
  totalMoved: number;
  reason?: string;
} {
  const stock = getFishBagStock(state);
  let totalMoved = 0;
  for (let i = 0; i < FISHING_CATCH_LIST.length; i++) {
    const spec = FISHING_CATCH_LIST[i];
    if (spec.isTrash) continue;
    const count = stock[spec.id];
    if (count > 0) {
      const res = consumeFishFromBag(state, spec.id, 'shipping_bin', count);
      if (res.ok) totalMoved += count;
    }
  }
  if (totalMoved <= 0) {
    return { ok: false, totalMoved: 0, reason: 'Tidak ada ikan segar di Tas untuk ditaruh ke Kotak Kirim.' };
  }
  return { ok: true, totalMoved };
}

/** Buang rongsokan (sepatu tua) dari Tas agar tas rapi (default 1 buah). */
export function discardTrashFromBag(
  state: GameState,
  catchId: FishingCatchId,
  qty = 1
): FishingResolveResult {
  if (!isValidFishingCatchId(catchId)) {
    return { ok: false, reason: 'Item tidak valid.' };
  }
  const spec = FISHING_CATCHES[catchId];
  if (!spec.isTrash) {
    return { ok: false, reason: 'Hanya rongsokan yang bisa dibuang dari Tas.' };
  }
  const f = ensureLeftLotFishing(state);
  const stock = f.fishStock ?? {};
  const available = stock[catchId] ?? 0;
  if (available <= 0) {
    return { ok: false, reason: 'Tidak ada rongsokan di Tas.' };
  }
  const removeCount = Math.min(available, Math.max(1, Math.floor(Number.isFinite(qty) ? qty : 1)));
  const remaining = available - removeCount;
  if (remaining <= 0) {
    delete stock[catchId];
  } else {
    stock[catchId] = remaining;
  }
  f.fishStock = stock;
  return { ok: true, consumedCount: removeCount, catchSpec: spec };
}

export function resolveFishingCatch(
  state: GameState,
  catchId: FishingCatchId,
  mode: FishingResolveMode
): FishingResolveResult {
  if (!isValidFishingCatchId(catchId)) {
    return { ok: false, reason: 'Hasil tangkapan tidak valid.' };
  }
  if (mode === 'bag') {
    return storeCatchInBag(state, catchId);
  }
  const spec = FISHING_CATCHES[catchId];
  if (mode === 'sell') {
    state.money += spec.sellPrice;
    state.totalEarned += spec.sellPrice;
    if (state.leftLotFishing?.pendingCatchId === catchId) {
      state.leftLotFishing.pendingCatchId = null;
      state.leftLotFishing.pendingSweetSpot = false;
      state.leftLotFishing.pendingWeightKg = undefined;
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
      state.leftLotFishing.pendingWeightKg = undefined;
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
    state.leftLotFishing.pendingWeightKg = undefined;
  }
  return { ok: true, warungPortionsAdded: spec.warungPortions, catchSpec: spec };
}
