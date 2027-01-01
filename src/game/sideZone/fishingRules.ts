import { recordOutdoorActivity } from '../core/weeklyChallengeRules.ts';
// Logika murni fitur Mancing & Tas Ikan di Lahan Kiri.
// Bebas DOM & Three.js agar mudah di-unit-test dan aman untuk save lama.

import type {
  FishingBaitId,
  FishingCatchId,
  GameState,
  LeftLotFishingState,
} from '../../types.ts';
import { createDefaultRiskState } from '../save/saveState.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { depositToShippingBin } from './shippingBinRules.ts';
import { hasBagSpace } from './bagRules.ts';
import { applyMarketDailyPromoPrice } from './marketRules.ts';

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
  /** Nama pendek untuk chip peluang tangkapan di popup mancing. */
  readonly shortName: string;
  readonly emoji: string;
  readonly rarity: FishingRarity;
  readonly rarityColorHex: number;
  readonly minKg: number;
  readonly maxKg: number;
  /** Kecepatan gerak ikan di mini-game reel (1 = santai, 1.55 = lincah). */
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
    shortName: 'Lele',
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
    shortName: 'Nila',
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
    shortName: 'Patin',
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
    shortName: 'Gurame',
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
  kaleng_bekas: {
    id: 'kaleng_bekas',
    name: 'Kaleng Bekas',
    shortName: 'Kaleng',
    emoji: '🥫',
    rarity: 'Rongsokan',
    rarityColorHex: 0x94a3b8,
    minKg: 0.1,
    maxKg: 0.3,
    reelAgility: 0.8,
    weight: 12,
    sellPrice: 2_000,
    warungPortions: 0,
    isTrash: true,
    flavor: 'Kaleng penyok nyangkut di dasar danau. Bukan ikan, tapi ya begitulah mancing!',
  },
  ranting_kayu: {
    id: 'ranting_kayu',
    name: 'Ranting Kayu',
    shortName: 'Ranting',
    emoji: '🪵',
    rarity: 'Rongsokan',
    rarityColorHex: 0x94a3b8,
    minKg: 0.4,
    maxKg: 1.2,
    reelAgility: 0.85,
    weight: 10,
    sellPrice: 1_000,
    warungPortions: 0,
    isTrash: true,
    flavor: 'Ranting basah tersangkut di kail. Buang dari Tas biar tidak kepenuhan.',
  },
  tulang_ikan: {
    id: 'tulang_ikan',
    name: 'Tulang Ikan',
    shortName: 'Tulang',
    emoji: '🦴',
    rarity: 'Rongsokan',
    rarityColorHex: 0x94a3b8,
    minKg: 0.1,
    maxKg: 0.4,
    reelAgility: 0.8,
    weight: 8,
    sellPrice: 1_500,
    warungPortions: 0,
    isTrash: true,
    flavor: 'Tulang ikan besar sisa mangsa ikan lain. Simpan dulu atau buang nanti.',
  },
  botol_kaca: {
    id: 'botol_kaca',
    name: 'Botol Kaca',
    shortName: 'Botol',
    emoji: '🍾',
    rarity: 'Rongsokan',
    rarityColorHex: 0x94a3b8,
    minKg: 0.2,
    maxKg: 0.6,
    reelAgility: 0.9,
    weight: 8,
    sellPrice: 2_500,
    warungPortions: 0,
    isTrash: true,
    flavor: 'Botol kaca buram terangkat dari dasar danau. Lumayan buat bank sampah.',
  },
  sepatu_tua: {
    id: 'sepatu_tua',
    name: 'Sepatu Tua',
    shortName: 'Sepatu',
    emoji: '🥾',
    rarity: 'Rongsokan',
    rarityColorHex: 0x94a3b8,
    minKg: 0.3,
    maxKg: 0.6,
    reelAgility: 0.85,
    weight: 8,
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
  FISHING_CATCHES.kaleng_bekas,
  FISHING_CATCHES.ranting_kayu,
  FISHING_CATCHES.tulang_ikan,
  FISHING_CATCHES.botol_kaca,
  FISHING_CATCHES.sepatu_tua,
];

export type FishingResolveMode = 'bag' | 'sell' | 'warung_stock' | 'shipping_bin';
export type FishBagConsumeMode = 'shipping_bin' | 'warung_stock' | 'gift';

export interface FishingCheckResult {
  ok: boolean;
  reason?: string;
  remainingCasts: number;
}

/** Bonus harga Ikan Babon (+20% bila berat >= 85% dari maxKg spesies). */
export const FISHING_TROPHY_WEIGHT_RATIO = 0.85;
export const FISHING_TROPHY_PRICE_BONUS_RATE = 0.2;

/** Pengali bobot ikan Langka saat Golden Hour (06.00–09.00 & 15.30–18.00). */
export const FISHING_GOLDEN_HOUR_RARE_MULT = 1.35;

export interface FishingBaitSpec {
  readonly id: FishingBaitId;
  readonly name: string;
  readonly emoji: string;
  readonly price: number;
  readonly description: string;
  readonly trashWeightMult: number;
  readonly rareWeightMult: number;
  readonly escapeReduction: number;
}

export const FISHING_BAITS: Readonly<Record<FishingBaitId, FishingBaitSpec>> = {
  cacing: {
    id: 'cacing',
    name: 'Umpan Cacing Segar',
    emoji: '🪱',
    price: 8_000,
    description: 'Kurangi sampah 60% & turunkan peluang ikan lepas -5%.',
    trashWeightMult: 0.4,
    rareWeightMult: 1.0,
    escapeReduction: 0.05,
  },
  pelet_emas: {
    id: 'pelet_emas',
    name: 'Pelet Emas RT 04',
    emoji: '✨',
    price: 25_000,
    description: '2× peluang ikan Langka (Gurame Babon) & kurangi sampah 50%.',
    trashWeightMult: 0.5,
    rareWeightMult: 2.0,
    escapeReduction: 0.02,
  },
};

export const FISHING_BAIT_IDS: readonly FishingBaitId[] = ['cacing', 'pelet_emas'];

/** Cek apakah jam saat ini masuk Golden Hour Mancing (06.00–09.00 atau 15.30–18.00). */
export function isFishingGoldenHour(timeOfDay: number): boolean {
  if (!Number.isFinite(timeOfDay)) return false;
  return (timeOfDay >= 6 && timeOfDay <= 9) || (timeOfDay >= 15.5 && timeOfDay <= 18);
}

/** Cek apakah tangkapan tergolong "Ikan Babon" (berat >= 85% maxKg spesies, bukan rongsokan). */
export function isTrophyFishWeight(spec: FishingCatchSpec, weightKg: number): boolean {
  if (spec.isTrash || !Number.isFinite(weightKg)) return false;
  return weightKg >= Math.round(spec.maxKg * FISHING_TROPHY_WEIGHT_RATIO * 10) / 10;
}

/** Hitung harga jual ikan dengan bonus Ikan Babon (+20% bila berat >= 85% maxKg). */
export function computeFishSellPrice(spec: FishingCatchSpec, weightKg?: number): number {
  if (typeof weightKg === 'number' && isTrophyFishWeight(spec, weightKg)) {
    return Math.round(spec.sellPrice * (1 + FISHING_TROPHY_PRICE_BONUS_RATE));
  }
  return spec.sellPrice;
}

/** Ambil stok umpan pancing habis pakai milik pemain. */
export function getFishingBaitStock(state: GameState): Record<FishingBaitId, number> {
  const raw = state.leftLotFishing?.baitStock;
  const cacing = typeof raw?.cacing === 'number' && Number.isFinite(raw.cacing) && raw.cacing > 0 ? Math.floor(raw.cacing) : 0;
  const pelet_emas =
    typeof raw?.pelet_emas === 'number' && Number.isFinite(raw.pelet_emas) && raw.pelet_emas > 0
      ? Math.floor(raw.pelet_emas)
      : 0;
  return { cacing, pelet_emas };
}

/** Ambil umpan aktif yang masih punya stok (null bila tidak memakai umpan atau stok habis). */
export function getActiveFishingBait(state: GameState): FishingBaitId | null {
  const active = state.leftLotFishing?.activeBait;
  if (active !== 'cacing' && active !== 'pelet_emas') return null;
  const stock = getFishingBaitStock(state);
  return stock[active] > 0 ? active : null;
}

/** Pilih atau lepas umpan aktif sebelum melempar kail. */
export function selectActiveFishingBait(state: GameState, baitId: FishingBaitId | null): boolean {
  const f = ensureLeftLotFishing(state);
  if (baitId === null) {
    f.activeBait = null;
    return true;
  }
  if (baitId !== 'cacing' && baitId !== 'pelet_emas') return false;
  const stock = getFishingBaitStock(state);
  if (stock[baitId] <= 0) return false;
  f.activeBait = baitId;
  return true;
}

/** Beli Umpan Pancing habis pakai di Toko Pancing Pasar RT 04 (ikut Promo Harian -15% bila Toko Pancing promo). */
export function buyFishingBaitInMarket(
  state: GameState,
  baitId: FishingBaitId,
  quantity = 1
): { ok: boolean; reason?: string; costPaid?: number; newStock?: number; baitName?: string } {
  const spec = FISHING_BAITS[baitId];
  if (!spec) return { ok: false, reason: 'Jenis umpan tidak valid.' };
  const qty = Math.max(1, Math.min(20, Math.floor(Number.isFinite(quantity) ? quantity : 1)));
  const unitPrice = applyMarketDailyPromoPrice(spec.price, state.day, 'fishing');
  const cost = state.testMode ? 0 : unitPrice * qty;
  if (state.money < cost) {
    return { ok: false, reason: `Saldo kurang! Butuh Rp ${cost.toLocaleString('id-ID')}.` };
  }
  state.money -= cost;
  const f = ensureLeftLotFishing(state);
  f.baitStock ??= {};
  const nextStock = (getFishingBaitStock(state)[baitId] ?? 0) + qty;
  f.baitStock[baitId] = nextStock;
  if (!f.activeBait) {
    f.activeBait = baitId;
  }
  return { ok: true, costPaid: cost, newStock: nextStock, baitName: spec.name };
}

/** Pakai 1 umpan aktif saat melempar pancing; mengembalikan jenis umpan yang dipakai (atau null). */
export function consumeActiveFishingBait(state: GameState): FishingBaitId | null {
  const active = getActiveFishingBait(state);
  if (!active) return null;
  const f = ensureLeftLotFishing(state);
  const current = getFishingBaitStock(state)[active];
  const next = Math.max(0, current - 1);
  f.baitStock ??= {};
  if (next > 0) {
    f.baitStock[active] = next;
  } else {
    delete f.baitStock[active];
    f.activeBait = null;
  }
  return active;
}

/** Ambil rekor berat terbesar (kg) untuk spesies ikan tertentu. */
export function getBestFishWeightKg(state: GameState, catchId: FishingCatchId): number | null {
  const w1 = state.leftLotFishing?.bestWeightBySpecies?.[catchId];
  const w2 = state.story?.bestFishWeightKg?.[catchId];
  const best = Math.max(
    typeof w1 === 'number' && Number.isFinite(w1) ? w1 : 0,
    typeof w2 === 'number' && Number.isFinite(w2) ? w2 : 0
  );
  return best > 0 ? best : null;
}

export interface FishingCastResult {
  ok: boolean;
  reason?: string;
  escaped?: boolean;
  catchSpec?: FishingCatchSpec;
  weightKg?: number;
  isTrophy?: boolean;
  isNewRecord?: boolean;
  baitUsed?: FishingBaitId | null;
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

/** Hitung berat tangkapan (1 desimal kg) secara deterministik dari rngValue [0, 1). Saat hujan, ikan sungai cenderung lebih besar! */
export function rollCatchWeightKg(
  spec: FishingCatchSpec,
  rngValue = Math.random(),
  weather?: string
): number {
  const clamped = Math.max(0, Math.min(0.999999, Number.isFinite(rngValue) ? rngValue : 0.5));
  const boosted =
    weather === 'rain' && !spec.isTrash
      ? Math.min(0.999999, clamped + (1 - clamped) * 0.25)
      : clamped;
  const raw = spec.minKg + boosted * (spec.maxKg - spec.minKg);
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
  rodTier: number = 1,
  baitId?: FishingBaitId | null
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
  const baitReduction = baitId && FISHING_BAITS[baitId] ? FISHING_BAITS[baitId].escapeReduction : 0;
  const reduction = upgradeLevels * 0.08 + baitReduction;
  return Math.max(FISHING_MIN_ESCAPE_CHANCE, Math.round((base - reduction) * 1000) / 1000);
}

/** Tentukan secara deterministik (pakai `rng`) apakah ikan berhasil lepas di ujung joran saat reel 100%. */
export function rollFishingEscape(
  spec: FishingCatchSpec,
  rodTier: number = 1,
  rng: () => number = Math.random,
  baitId?: FishingBaitId | null
): boolean {
  const chance = computeFishingEscapeChance(spec, rodTier, baitId);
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
  rng: () => number = Math.random,
  baitId?: FishingBaitId | null
): FishingCastResult {
  if (!isValidFishingCatchId(catchId)) {
    return { ok: false, reason: 'Hasil tangkapan tidak valid.', remainingCasts: 0 };
  }
  const catchSpec = FISHING_CATCHES[catchId];
  const rodTier = getFishingRodTier(state);
  if (rollFishingEscape(catchSpec, rodTier, rng, baitId)) {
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
    kaleng_bekas: stock.kaleng_bekas ?? 0,
    ranting_kayu: stock.ranting_kayu ?? 0,
    tulang_ikan: stock.tulang_ikan ?? 0,
    botol_kaca: stock.botol_kaca ?? 0,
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

/** Pengali bobot sampah saat lemparan masuk Zona Emas (sampah tetap bisa dapat, hanya lebih jarang). */
export const FISHING_SWEET_SPOT_TRASH_MULT = 0.5;
/** Pengali bobot saat memakai Joran Pro (Tier 2). */
export const FISHING_PRO_ROD_RARE_MULT = 2.5;
export const FISHING_PRO_ROD_FRESH_MULT = 1.6;
export const FISHING_PRO_ROD_TRASH_MULT = 0.6;

export interface FishingCatchChance {
  readonly spec: FishingCatchSpec;
  /** Peluang tangkapan dalam persen (0–100, dibulatkan 1 desimal). */
  readonly chancePct: number;
}

/** Bobot efektif satu hasil tangkapan — dipakai bersama oleh roll & tampilan peluang agar selalu cocok. */
function computeEffectiveCatchWeight(
  spec: FishingCatchSpec,
  sweetSpotHit: boolean,
  hasProRod: boolean,
  goldenHour: boolean,
  bait?: FishingBaitSpec
): number {
  let w = spec.weight;
  if (spec.isTrash && sweetSpotHit) {
    w *= FISHING_SWEET_SPOT_TRASH_MULT;
  }
  if (hasProRod) {
    if (spec.rarity === 'Langka') w *= FISHING_PRO_ROD_RARE_MULT;
    else if (spec.rarity === 'Segar') w *= FISHING_PRO_ROD_FRESH_MULT;
    else if (spec.isTrash) w *= FISHING_PRO_ROD_TRASH_MULT;
  }
  if (goldenHour && spec.rarity === 'Langka') {
    w *= FISHING_GOLDEN_HOUR_RARE_MULT;
  }
  if (bait) {
    if (spec.isTrash) w *= bait.trashWeightMult;
    if (spec.rarity === 'Langka') w *= bait.rareWeightMult;
  }
  return w;
}

/**
 * Pilih hasil tangkapan berdasarkan nilai acak [0, 1).
 * Jika `sweetSpotHit` true (lemparan power masuk Zona Emas), bobot sampah diturunkan 50%
 * sehingga ikan lebih sering dapat — tapi sampah tetap mungkin nyangkut (ala Harvest Moon).
 * Jika `hasProRod` true (Joran Pro), peluang ikan Segar (Patin) & Langka (Gurame) meningkat,
 * sedangkan sampah dikurangi (tetap ada).
 */
export function rollFishingCatch(
  rngValue: number,
  sweetSpotHit = false,
  hasProRod = false,
  opts?: { timeOfDay?: number; baitId?: FishingBaitId | null }
): FishingCatchSpec {
  const clamped = Math.max(0, Math.min(0.999999, Number.isFinite(rngValue) ? rngValue : 0));
  const goldenHour = opts?.timeOfDay !== undefined && isFishingGoldenHour(opts.timeOfDay);
  const bait = opts?.baitId ? FISHING_BAITS[opts.baitId] : undefined;
  let totalWeight = 0;
  for (let i = 0; i < FISHING_CATCH_LIST.length; i++) {
    totalWeight += computeEffectiveCatchWeight(FISHING_CATCH_LIST[i], sweetSpotHit, hasProRod, goldenHour, bait);
  }
  let cursor = clamped * totalWeight;
  for (let i = 0; i < FISHING_CATCH_LIST.length; i++) {
    cursor -= computeEffectiveCatchWeight(FISHING_CATCH_LIST[i], sweetSpotHit, hasProRod, goldenHour, bait);
    if (cursor < 0) return FISHING_CATCH_LIST[i];
  }
  return FISHING_CATCH_LIST[FISHING_CATCH_LIST.length - 1];
}

/**
 * Hitung peluang tiap hasil tangkapan (ikan & sampah) dalam persen untuk ditampilkan di popup.
 * Memakai bobot yang sama persis dengan `rollFishingCatch` agar angka di layar = hasil sebenarnya.
 */
export function computeFishingCatchChances(
  sweetSpotHit = false,
  hasProRod = false,
  opts?: { timeOfDay?: number; baitId?: FishingBaitId | null }
): FishingCatchChance[] {
  const goldenHour = opts?.timeOfDay !== undefined && isFishingGoldenHour(opts.timeOfDay);
  const bait = opts?.baitId ? FISHING_BAITS[opts.baitId] : undefined;
  const weights: number[] = [];
  let totalWeight = 0;
  for (let i = 0; i < FISHING_CATCH_LIST.length; i++) {
    const w = computeEffectiveCatchWeight(FISHING_CATCH_LIST[i], sweetSpotHit, hasProRod, goldenHour, bait);
    weights.push(w);
    totalWeight += w;
  }
  const rows: FishingCatchChance[] = [];
  for (let i = 0; i < FISHING_CATCH_LIST.length; i++) {
    const chancePct = totalWeight > 0 ? Math.round((weights[i] / totalWeight) * 1000) / 10 : 0;
    rows.push({ spec: FISHING_CATCH_LIST[i], chancePct });
  }
  return rows;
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
  let isNewRecord = false;
  const isTrophy = isTrophyFishWeight(catchSpec, weightKg);
  if (!catchSpec.isTrash) {
    if (!state.testMode) {
      f.castsToday += 1;
    }
    f.totalCaught += 1;
    recordOutdoorActivity(state, 'lake_fish');
    const prevBest = f.bestCatchId && isValidFishingCatchId(f.bestCatchId) ? FISHING_CATCHES[f.bestCatchId] : null;
    if (!prevBest || catchSpec.sellPrice > prevBest.sellPrice) {
      f.bestCatchId = catchSpec.id;
    }
    const prevSpeciesWeight = getBestFishWeightKg(state, catchSpec.id) ?? 0;
    if (Number.isFinite(weightKg) && weightKg > prevSpeciesWeight) {
      f.bestWeightBySpecies ??= {};
      f.bestWeightBySpecies[catchSpec.id] = weightKg;
      isNewRecord = true;
    }
    const sp = ensureStoryProgress(state);
    sp.discoveredFish ??= [];
    if (!sp.discoveredFish.includes(catchSpec.id)) {
      sp.discoveredFish.push(catchSpec.id);
    }
    if (isNewRecord) {
      sp.bestFishWeightKg ??= {};
      sp.bestFishWeightKg[catchSpec.id] = weightKg;
    }
  }
  const remainingCasts = state.testMode
    ? FISHING_MAX_CASTS_PER_DAY
    : Math.max(0, FISHING_MAX_CASTS_PER_DAY - f.castsToday);
  return { ok: true, catchSpec, weightKg, isTrophy, isNewRecord, remainingCasts };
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
  const baitUsed = consumeActiveFishingBait(state);
  const catchSpec = rollFishingCatch(rngValue, sweetSpotHit, Boolean(state.toolUpgrades?.proFishingRod), {
    timeOfDay: state.timeOfDay,
    baitId: baitUsed,
  });
  const weightKg = rollCatchWeightKg(catchSpec, (rngValue * 7.13) % 1, state.weather);
  const res = recordLandedFishingCatch(state, catchSpec.id, sweetSpotHit, weightKg);
  return { ...res, baitUsed };
}

/** Simpan hasil tangkapan ke Tas pemain (`leftLotFishing.fishStock`) dan bersihkan pendingCatchId. */
export function storeCatchInBag(state: GameState, catchId: FishingCatchId, weightKg?: number): FishingResolveResult {
  if (!isValidFishingCatchId(catchId)) {
    return { ok: false, reason: 'Hasil tangkapan tidak valid.' };
  }
  const space = hasBagSpace(state, 1);
  if (!space.ok) {
    return { ok: false, reason: space.reason };
  }
  const f = ensureLeftLotFishing(state);
  const spec = FISHING_CATCHES[catchId];
  const effectiveWeight = typeof weightKg === 'number' && Number.isFinite(weightKg) ? weightKg : f.pendingWeightKg;
  const stock = f.fishStock ?? {};
  stock[catchId] = (stock[catchId] ?? 0) + 1;
  f.fishStock = stock;
  if (typeof effectiveWeight === 'number' && isTrophyFishWeight(spec, effectiveWeight)) {
    f.trophyFishStock ??= {};
    f.trophyFishStock[catchId] = (f.trophyFishStock[catchId] ?? 0) + 1;
  }
  if (f.pendingCatchId === catchId) {
    f.pendingCatchId = null;
    f.pendingSweetSpot = false;
    f.pendingWeightKg = undefined;
  }
  return { ok: true, storedInBag: true, catchSpec: spec };
}

/**
 * Ambil ikan dari Tas pemain untuk ditaruh ke Kotak Kirim, stok Warung Pecel, atau bingkisan warga.
 * (Tidak ada jual instan dari tas — pencairan uang lewat Kotak Kirim / Warung).
 */
/** Pastikan jumlah stok Ikan Babon tidak melebihi sisa stok ikan spesies terkait di Tas. */
export function clampTrophyFishStock(f: LeftLotFishingState, catchId: FishingCatchId): void {
  if (!f.trophyFishStock) return;
  const remaining = Math.max(0, Math.floor(f.fishStock?.[catchId] ?? 0));
  const curTrophy = Math.max(0, Math.floor(f.trophyFishStock[catchId] ?? 0));
  const clamped = Math.min(curTrophy, remaining);
  if (clamped > 0) f.trophyFishStock[catchId] = clamped;
  else delete f.trophyFishStock[catchId];
}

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
    const trophyAvail = Math.min(available, Math.max(0, Math.floor(f.trophyFishStock?.[catchId] ?? 0)));
    const trophyCount = Math.min(trophyAvail, amount);
    const normalCount = amount - trophyCount;
    if (trophyCount > 0) {
      const trophyPrice = computeFishSellPrice(spec, spec.maxKg);
      depositToShippingBin(state, 'fishing', `${spec.id}:trophy`, `${spec.name} (Babon +20%)`, trophyPrice, trophyCount);
      if (f.trophyFishStock) {
        const nextTrophy = trophyAvail - trophyCount;
        if (nextTrophy > 0) f.trophyFishStock[catchId] = nextTrophy;
        else delete f.trophyFishStock[catchId];
      }
    }
    if (normalCount > 0) {
      depositToShippingBin(state, 'fishing', spec.id, spec.name, spec.sellPrice, normalCount);
    }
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
    clampTrophyFishStock(f, catchId);
    return { ok: true, warungPortionsAdded: added, consumedCount: amount, catchSpec: spec };
  }

  // mode === 'gift'
  stock[catchId] = available - amount;
  if (stock[catchId] <= 0) delete stock[catchId];
  clampTrophyFishStock(f, catchId);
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
