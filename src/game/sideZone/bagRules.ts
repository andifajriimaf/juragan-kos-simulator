// Logika murni kapasitas Tas pemain & upgrade Tas di Toko Online.
// Bebas DOM & Three.js agar mudah dites dan backward-compatible dengan save lama.

import type { GameState } from '../../types.ts';
import { depositAllFishFromBagToShippingBin, getTotalFishInBag } from './fishingRules.ts';
import { depositAllGardenHarvestFromBagToShippingBin, getTotalGardenHarvestInBag } from './gardenRules.ts';
import {
  depositAllExpansionHarvestFromBagToShippingBin,
  getTotalExpansionHarvestInBag,
} from './leftLotExpansionRules.ts';

export type BagLevel = 1 | 2 | 3;

export interface BagLevelSpec {
  readonly level: BagLevel;
  readonly name: string;
  readonly capacity: number;
  readonly price: number;
  readonly description: string;
}

export const BAG_LEVEL_SPECS: Readonly<Record<BagLevel, BagLevelSpec>> = {
  1: {
    level: 1,
    name: 'Tas Awal',
    capacity: 10,
    price: 0,
    description: 'Tas kain sederhana muat hingga 10 hasil tangkapan & panen.',
  },
  2: {
    level: 2,
    name: 'Tas Sedang',
    capacity: 20,
    price: 350_000,
    description: 'Tas kanvas kuat muat hingga 20 item hasil mancing & kebun.',
  },
  3: {
    level: 3,
    name: 'Ransel Besar Juragan',
    capacity: 35,
    price: 900_000,
    description: 'Ransel lega andalan juragan kos — muat hingga 35 item sekaligus!',
  },
};

export interface BagStatus {
  readonly level: BagLevel;
  readonly name: string;
  readonly used: number;
  readonly capacity: number;
  readonly remaining: number;
  readonly isFull: boolean;
  readonly nextLevel: BagLevelSpec | null;
}

export interface BagSpaceCheck {
  readonly ok: boolean;
  readonly reason?: string;
  readonly status: BagStatus;
}

export interface BagUpgradeResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly newLevel?: BagLevel;
  readonly spec?: BagLevelSpec;
  readonly costPaid?: number;
}

export function getBagLevel(state: GameState): BagLevel {
  const raw = state.bagLevel;
  if (raw === 2 || raw === 3) return raw;
  return 1;
}

export function getBagCapacity(state: GameState): number {
  return BAG_LEVEL_SPECS[getBagLevel(state)].capacity;
}

export function getBagUsedCount(state: GameState): number {
  return (
    getTotalFishInBag(state, false) +
    getTotalGardenHarvestInBag(state) +
    getTotalExpansionHarvestInBag(state)
  );
}

/** Jumlah total item yang bisa disetor ke Kotak Kirim (ikan segar + panen kebun + panen ekspansi/olahan). */
export function getTotalShippableInBag(state: GameState): number {
  return (
    getTotalFishInBag(state, true) +
    getTotalGardenHarvestInBag(state) +
    getTotalExpansionHarvestInBag(state)
  );
}

export interface BagShipAllResult {
  readonly ok: boolean;
  readonly totalMoved: number;
  readonly fishMoved: number;
  readonly gardenMoved: number;
  readonly expansionMoved: number;
  readonly reason?: string;
}

/** Setor seluruh hasil panen kebun, hasil ekspansi/olahan, & ikan segar dari Tas ke Kotak Kirim sekaligus. */
export function depositAllFromBagToShippingBin(state: GameState): BagShipAllResult {
  const fishRes = depositAllFishFromBagToShippingBin(state);
  const gardenRes = depositAllGardenHarvestFromBagToShippingBin(state);
  const expRes = depositAllExpansionHarvestFromBagToShippingBin(state);
  const totalMoved = fishRes.totalMoved + gardenRes.totalMoved + expRes.totalMoved;
  if (totalMoved <= 0) {
    return {
      ok: false,
      totalMoved: 0,
      fishMoved: 0,
      gardenMoved: 0,
      expansionMoved: 0,
      reason: 'Tidak ada hasil panen atau ikan segar di Tas untuk disetor.',
    };
  }
  return {
    ok: true,
    totalMoved,
    fishMoved: fishRes.totalMoved,
    gardenMoved: gardenRes.totalMoved,
    expansionMoved: expRes.totalMoved,
  };
}

export function getBagStatus(state: GameState): BagStatus {
  const level = getBagLevel(state);
  const spec = BAG_LEVEL_SPECS[level];
  const used = getBagUsedCount(state);
  const capacity = spec.capacity;
  const remaining = Math.max(0, capacity - used);
  const nextLevel: BagLevelSpec | null =
    level === 1 ? BAG_LEVEL_SPECS[2] : level === 2 ? BAG_LEVEL_SPECS[3] : null;
  return {
    level,
    name: spec.name,
    used,
    capacity,
    remaining,
    isFull: used >= capacity,
    nextLevel,
  };
}

export function hasBagSpace(state: GameState, needed = 1): BagSpaceCheck {
  const status = getBagStatus(state);
  const req = Math.max(1, Math.floor(Number.isFinite(needed) ? needed : 1));
  if (status.used + req > status.capacity) {
    return {
      ok: false,
      reason: `Tas penuh (${status.used}/${status.capacity})! Setor dulu ke Kotak Kirim atau upgrade Tas.`,
      status,
    };
  }
  return { ok: true, status };
}

/**
 * Beli upgrade Tas di Toko Online (Lv.1 → Lv.2 → Lv.3).
 * Pengurangan `totalSpent` dicatat oleh pemanggil lewat `logBankTx` agar tidak dobel hitung.
 */
export function upgradeBagInShop(state: GameState): BagUpgradeResult {
  const status = getBagStatus(state);
  if (!status.nextLevel) {
    return { ok: false, reason: 'Tas kamu sudah level maksimal (Ransel Besar Juragan · 35 slot)!' };
  }
  const next = status.nextLevel;
  const cost = state.testMode ? 0 : next.price;
  if (cost > 0 && state.money < cost) {
    return {
      ok: false,
      reason: `Saldo kurang untuk beli ${next.name} (butuh Rp ${next.price.toLocaleString('id-ID')}).`,
    };
  }
  if (cost > 0) {
    state.money -= cost;
  }
  state.bagLevel = next.level;
  return {
    ok: true,
    newLevel: next.level,
    spec: next,
    costPaid: cost,
  };
}
