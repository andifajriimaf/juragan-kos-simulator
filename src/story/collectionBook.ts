// Buku Koleksi / Album RT 04 (Item #11): mencatat jenis ikan, hasil panen kebun,
// & kenangan Heart Events yang sudah terbuka. Pure logic, backward-compatible save lama.

import type { FishingCatchId, FishingFishId, GameState, GardenCropId } from '../types.ts';
import { ensureStoryProgress } from './story.ts';
import { FISHING_CATCHES } from '../game/sideZone/fishingRules.ts';
import {
  GIFT_ITEM_LABELS,
  HEART_EVENTS,
  getFavoriteGiftForNpc,
  type AffinityKey,
  type GiftItemId,
  type VillageNpcId,
} from './friendship.ts';

export type AlbumMilestoneId = 'half' | 'full';

export interface AlbumMilestoneDef {
  readonly id: AlbumMilestoneId;
  readonly requiredPercent: number;
  readonly title: string;
  readonly rewardMoney: number;
  readonly rewardReputation: number;
  readonly rewardRating: number;
  readonly collectorBonusLabel: string;
}

export const ALBUM_MILESTONES: readonly AlbumMilestoneDef[] = [
  {
    id: 'half',
    requiredPercent: 50,
    title: 'Kolektor Aktif RT 04 (50%)',
    rewardMoney: 350_000,
    rewardReputation: 8,
    rewardRating: 0,
    collectorBonusLabel: 'Bonus Pengepul Bang Ucok +5% permanen',
  },
  {
    id: 'full',
    requiredPercent: 100,
    title: 'Legenda Album RT 04 (100%)',
    rewardMoney: 1_000_000,
    rewardReputation: 15,
    rewardRating: 0.15,
    collectorBonusLabel: 'Bonus Pengepul Bang Ucok +10% total permanen',
  },
];

export interface CollectionNpcFavoriteEntry {
  readonly key: AffinityKey;
  readonly npcName: string;
  readonly discovered: boolean;
  readonly favoriteLabel: string;
}

export interface AlbumMilestoneStatus {
  readonly def: AlbumMilestoneDef;
  readonly unlocked: boolean;
  readonly claimed: boolean;
}

export interface AlbumMilestoneClaimResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly milestone?: AlbumMilestoneDef;
}

export interface CollectionFishEntry {
  readonly id: FishingFishId;
  readonly name: string;
  readonly emoji: string;
  readonly rarity: string;
  readonly discovered: boolean;
  readonly bestWeightKg?: number;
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
  npcFavorites: CollectionNpcFavoriteEntry[];
  milestones: AlbumMilestoneStatus[];
  totalFound: number;
  totalItems: number;
  percent: number;
}

const COLLECTIBLE_FISH: readonly {
  id: FishingFishId;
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
  { id: 'jagung', name: 'Jagung Manis', emoji: '🌽' },
  { id: 'sawi', name: 'Sawi & Bayam', emoji: '🥬' },
  { id: 'wortel', name: 'Wortel & Lobak', emoji: '🥕' },
];

const VILLAGE_FAVORITE_NPCS: readonly { id: VillageNpcId; name: string }[] = [
  { id: 'bu_dewi', name: 'Bu Dewi' },
  { id: 'pak_rt', name: 'Pak RT Hendra' },
  { id: 'kang_ujang', name: 'Kang Ujang' },
  { id: 'mbak_rini', name: 'Mbak Rini' },
];

/** Catat jenis ikan yang pernah ditangkap ke Buku Koleksi (abaikan rongsokan/sampah danau). */
export function recordDiscoveredFish(state: GameState, catchId: FishingCatchId): boolean {
  if (FISHING_CATCHES[catchId]?.isTrash) return false;
  const sp = ensureStoryProgress(state);
  sp.discoveredFish ??= [];
  if (sp.discoveredFish.includes(catchId)) return false;
  sp.discoveredFish.push(catchId);
  return true;
}

/** Kumpulkan crop dari save lama yang belum memiliki field `discoveredCrops`. */
function collectLegacyBackfillCrops(state: GameState): GardenCropId[] {
  if ((state.leftLotGarden?.totalHarvested ?? 0) <= 0) return [];
  const found = new Set<GardenCropId>();
  const plots = state.leftLotGarden?.plots ?? [];
  for (const p of plots) {
    if (p.crop && p.growthDays > 0) {
      found.add(p.crop);
    }
  }
  const bagStock = state.leftLotGarden?.harvestStock;
  if (bagStock && typeof bagStock === 'object') {
    for (const crop of COLLECTIBLE_CROPS) {
      if ((bagStock[crop.id] ?? 0) > 0) found.add(crop.id);
    }
  }
  return Array.from(found);
}

/** Catat jenis tanaman kebun yang pernah dipanen ke Buku Koleksi. */
export function recordDiscoveredCrop(state: GameState, cropId: GardenCropId): boolean {
  const sp = ensureStoryProgress(state);
  if (sp.discoveredCrops === undefined) {
    sp.discoveredCrops = collectLegacyBackfillCrops(state);
  }
  if (sp.discoveredCrops.includes(cropId)) return false;
  sp.discoveredCrops.push(cropId);
  return true;
}

/** Ringkasan Buku Koleksi / Album RT 04 (auto-backfill dari save lama agar tidak kehilangan progres). */
export function getCollectionBookSummary(state: GameState): CollectionBookSummary {
  const sp = ensureStoryProgress(state);

  const fishSet = new Set<string>(sp.discoveredFish ?? []);
  const bestFish = state.leftLotFishing?.bestCatchId;
  if (bestFish && !FISHING_CATCHES[bestFish]?.isTrash) fishSet.add(bestFish);
  const stock = state.leftLotFishing?.fishStock;
  if (stock && typeof stock === 'object') {
    for (const key of Object.keys(stock)) {
      const count = stock[key as FishingCatchId] ?? 0;
      const spec = FISHING_CATCHES[key as FishingCatchId];
      if (count > 0 && spec && !spec.isTrash) fishSet.add(key);
    }
  }

  const cropSet = new Set<string>(sp.discoveredCrops ?? []);
  // Auto-backfill hanya untuk save lama yang belum punya field discoveredCrops
  if (sp.discoveredCrops === undefined) {
    for (const c of collectLegacyBackfillCrops(state)) {
      cropSet.add(c);
    }
  }

  const heartSet = new Set<string>(sp.seenHeartEvents ?? []);

  const fish: CollectionFishEntry[] = COLLECTIBLE_FISH.map((f) => {
    const w1 = state.leftLotFishing?.bestWeightBySpecies?.[f.id];
    const w2 = sp.bestFishWeightKg?.[f.id];
    const best = Math.max(
      typeof w1 === 'number' && Number.isFinite(w1) ? w1 : 0,
      typeof w2 === 'number' && Number.isFinite(w2) ? w2 : 0
    );
    return {
      ...f,
      discovered: fishSet.has(f.id),
      ...(best > 0 ? { bestWeightKg: best } : {}),
    };
  });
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

  const discoveredFavs = sp.discoveredNpcFavorites ?? {};
  const npcFavorites: CollectionNpcFavoriteEntry[] = VILLAGE_FAVORITE_NPCS.map((npc) => {
    const isDiscovered = Boolean(discoveredFavs[npc.id]);
    const favId = getFavoriteGiftForNpc(npc.id);
    return {
      key: npc.id,
      npcName: npc.name,
      discovered: isDiscovered,
      favoriteLabel: isDiscovered ? GIFT_ITEM_LABELS[favId] : '???',
    };
  });
  for (const key of Object.keys(discoveredFavs)) {
    if (!key.startsWith('tenant:')) continue;
    const rawFav = discoveredFavs[key] as GiftItemId;
    const label = GIFT_ITEM_LABELS[rawFav] ?? GIFT_ITEM_LABELS[getFavoriteGiftForNpc(key as AffinityKey)];
    npcFavorites.push({
      key: key as AffinityKey,
      npcName: key.slice('tenant:'.length),
      discovered: true,
      favoriteLabel: label,
    });
  }

  const claimedList = sp.claimedAlbumMilestones ?? [];
  const milestones: AlbumMilestoneStatus[] = ALBUM_MILESTONES.map((def) => ({
    def,
    unlocked: percent >= def.requiredPercent,
    claimed: claimedList.includes(def.id),
  }));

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
    npcFavorites,
    milestones,
    totalFound,
    totalItems,
    percent,
  };
}

/** Klaim hadiah Milestone Buku Koleksi / Album RT 04 (50% atau 100%). */
export function claimAlbumMilestone(
  state: GameState,
  milestoneId: AlbumMilestoneId
): AlbumMilestoneClaimResult {
  const def = ALBUM_MILESTONES.find((m) => m.id === milestoneId);
  if (!def) return { ok: false, reason: 'Milestone Album tidak ditemukan.' };
  const sp = ensureStoryProgress(state);
  sp.claimedAlbumMilestones ??= [];
  if (sp.claimedAlbumMilestones.includes(milestoneId)) {
    return { ok: false, reason: 'Hadiah milestone ini sudah pernah diklaim.' };
  }
  const summary = getCollectionBookSummary(state);
  if (summary.percent < def.requiredPercent) {
    return {
      ok: false,
      reason: `Koleksi baru ${summary.percent}% — butuh minimal ${def.requiredPercent}% untuk klaim!`,
    };
  }
  sp.claimedAlbumMilestones.push(milestoneId);
  state.money += def.rewardMoney;
  state.totalEarned += def.rewardMoney;
  state.reputation = Math.min(100, (state.reputation ?? 0) + def.rewardReputation);
  if (def.rewardRating > 0) {
    state.rating = Math.min(5, Math.round(((state.rating ?? 3) + def.rewardRating) * 100) / 100);
  }
  return { ok: true, milestone: def };
}
