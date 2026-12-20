// Buku Koleksi / Album RT 04 (Item #11): mencatat jenis ikan, hasil panen kebun,
// & kenangan Heart Events yang sudah terbuka. Pure logic, backward-compatible save lama.

import type { FishingCatchId, GameState, GardenCropId } from '../types.ts';
import { ensureStoryProgress } from './story.ts';
import { HEART_EVENTS } from './friendship.ts';

export interface CollectionFishEntry {
  readonly id: Exclude<FishingCatchId, 'sepatu_tua'>;
  readonly name: string;
  readonly emoji: string;
  readonly rarity: string;
  readonly discovered: boolean;
}

export interface CollectionCropEntry {
  readonly id: GardenCropId;
  readonly name: string;
  readonly emoji: string;
  readonly discovered: boolean;
}

export interface CollectionHeartEntry {
  readonly id: string;
  readonly npcName: string;
  readonly title: string;
  readonly unlocked: boolean;
}

export interface CollectionBookSummary {
  fish: CollectionFishEntry[];
  fishFound: number;
  fishTotal: number;
  crops: CollectionCropEntry[];
  cropsFound: number;
  cropsTotal: number;
  hearts: CollectionHeartEntry[];
  heartsFound: number;
  heartsTotal: number;
  totalFound: number;
  totalItems: number;
  percent: number;
}

const COLLECTIBLE_FISH: readonly {
  id: Exclude<FishingCatchId, 'sepatu_tua'>;
  name: string;
  emoji: string;
  rarity: string;
}[] = [
  { id: 'lele', name: 'Ikan Lele Lokal', emoji: '🐟', rarity: 'Biasa' },
  { id: 'nila', name: 'Ikan Nila Segar', emoji: '🐠', rarity: 'Biasa' },
  { id: 'patin', name: 'Ikan Patin Sungai', emoji: '🐟', rarity: 'Segar' },
  { id: 'gurame', name: 'Gurame Babon', emoji: '🐡', rarity: 'Langka' },
];

const COLLECTIBLE_CROPS: readonly { id: GardenCropId; name: string; emoji: string }[] = [
  { id: 'kangkung', name: 'Kangkung', emoji: '🥬' },
  { id: 'cabai', name: 'Cabai Rawit', emoji: '🌶️' },
  { id: 'tomat', name: 'Tomat Segar', emoji: '🍅' },
];

/** Catat jenis ikan yang pernah ditangkap ke Buku Koleksi (abaikan rongsokan sepatu_tua). */
export function recordDiscoveredFish(state: GameState, catchId: FishingCatchId): boolean {
  if (catchId === 'sepatu_tua') return false;
  const sp = ensureStoryProgress(state);
  sp.discoveredFish ??= [];
  if (sp.discoveredFish.includes(catchId)) return false;
  sp.discoveredFish.push(catchId);
  return true;
}

/** Catat jenis tanaman kebun yang pernah dipanen ke Buku Koleksi. */
export function recordDiscoveredCrop(state: GameState, cropId: GardenCropId): boolean {
  const sp = ensureStoryProgress(state);
  sp.discoveredCrops ??= [];
  if (sp.discoveredCrops.includes(cropId)) return false;
  sp.discoveredCrops.push(cropId);
  return true;
}

/** Ringkasan Buku Koleksi / Album RT 04 (auto-backfill dari save lama agar tidak kehilangan progres). */
export function getCollectionBookSummary(state: GameState): CollectionBookSummary {
  const sp = ensureStoryProgress(state);

  const fishSet = new Set<string>(sp.discoveredFish ?? []);
  const bestFish = state.leftLotFishing?.bestCatchId;
  if (bestFish && bestFish !== 'sepatu_tua') fishSet.add(bestFish);
  const stock = state.leftLotFishing?.fishStock;
  if (stock && typeof stock === 'object') {
    for (const key of Object.keys(stock)) {
      const count = stock[key as FishingCatchId] ?? 0;
      if (count > 0 && key !== 'sepatu_tua') fishSet.add(key);
    }
  }

  const cropSet = new Set<string>(sp.discoveredCrops ?? []);
  const plots = state.leftLotGarden?.plots ?? [];
  for (const p of plots) {
    if (p.crop && p.growthDays > 0 && (state.leftLotGarden?.totalHarvested ?? 0) > 0) {
      cropSet.add(p.crop);
    }
  }

  const heartSet = new Set<string>(sp.seenHeartEvents ?? []);

  const fish: CollectionFishEntry[] = COLLECTIBLE_FISH.map((f) => ({
    ...f,
    discovered: fishSet.has(f.id),
  }));
  const crops: CollectionCropEntry[] = COLLECTIBLE_CROPS.map((c) => ({
    ...c,
    discovered: cropSet.has(c.id),
  }));
  const hearts: CollectionHeartEntry[] = HEART_EVENTS.map((h) => ({
    id: h.id,
    npcName: h.npcName,
    title: h.title,
    unlocked: heartSet.has(h.id),
  }));

  const fishFound = fish.filter((f) => f.discovered).length;
  const cropsFound = crops.filter((c) => c.discovered).length;
  const heartsFound = hearts.filter((h) => h.unlocked).length;
  const totalFound = fishFound + cropsFound + heartsFound;
  const totalItems = fish.length + crops.length + hearts.length;
  const percent = totalItems > 0 ? Math.round((totalFound / totalItems) * 100) : 0;

  return {
    fish,
    fishFound,
    fishTotal: fish.length,
    crops,
    cropsFound,
    cropsTotal: crops.length,
    hearts,
    heartsFound,
    heartsTotal: hearts.length,
    totalFound,
    totalItems,
    percent,
  };
}
