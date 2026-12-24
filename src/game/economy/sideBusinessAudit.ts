// Evaluasi & perbandingan usaha sampingan (P4-35, P4-36, P4-38):
// - Bandingkan keuntungan Laundry (dari `laundryAudit.ts`), kebun, memancing, & warung.
// - Relevansi bisnis kos setelah usaha sampingan berkembang.
// - Harga jual hasil kebun & ikan berdasarkan waktu mendapatkannya.
// Murni tanpa DOM/Three.js; angka dibaca dari state & konstanta game.

import type { FishingCatchId, GardenCropId, GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { BILLING_CYCLE_DAYS } from '../../data/economyConfig.ts';
import { rewardForLevel } from '../core/questAgenda.ts';
import { GARDEN_CROP_LIST, GARDEN_PLOT_COUNT } from '../sideZone/gardenRules.ts';
import {
  FISHING_CATCH_LIST,
  FISHING_ENERGY_COST,
  FISHING_MAX_CASTS_PER_DAY,
} from '../sideZone/fishingRules.ts';
import { computeRoomEffectiveRentForState } from './rentUpgrade.ts';
import { estimateLaundryDailyProfit } from './laundryAudit.ts';

// ── P4-35: bandingkan keuntungan usaha sampingan ────────────────────────────

/** Perkiraan untung bersih kebun per hari: panen terbaik × bedeng terbuka (di luar modal bibit). */
export function estimateGardenDailyProfit(state: GameState): number {
  let bestPerDay = 0;
  for (let i = 0; i < GARDEN_CROP_LIST.length; i++) {
    const crop = GARDEN_CROP_LIST[i];
    const perDay = (crop.sellPrice - crop.seedCost) / Math.max(1, crop.growDays);
    if (perDay > bestPerDay) bestPerDay = perDay;
  }
  return Math.round(bestPerDay * countUnlockedGardenPlots(state));
}

function countUnlockedGardenPlots(state: GameState): number {
  const plots = state.leftLotGarden?.plots;
  if (!Array.isArray(plots)) return Math.min(GARDEN_PLOT_COUNT, 2);
  let unlocked = 0;
  for (let i = 0; i < plots.length; i++) if (plots[i].unlocked) unlocked += 1;
  return unlocked;
}

/** Rata-rata nilai jual satu tangkapan (peluang bobot spesies × harga jual). */
export function getExpectedFishingValuePerCast(): number {
  let weightSum = 0;
  let value = 0;
  for (let i = 0; i < FISHING_CATCH_LIST.length; i++) {
    const spec = FISHING_CATCH_LIST[i];
    weightSum += spec.weight;
    value += spec.weight * spec.sellPrice;
  }
  return weightSum > 0 ? Math.round(value / weightSum) : 0;
}

function getFishingDailyCasts(state: GameState): number {
  const energy = Math.max(0, state.energy ?? 100);
  return Math.min(FISHING_MAX_CASTS_PER_DAY, Math.floor(energy / FISHING_ENERGY_COST));
}

/** Perkiraan pemasukan memancing per hari (cast yang sanggup dibayar energi). */
export function estimateFishingDailyProfit(state: GameState): number {
  return getExpectedFishingValuePerCast() * getFishingDailyCasts(state);
}

function countOccupiedRooms(state: GameState): number {
  let occupied = 0;
  const rooms = state.rooms ?? [];
  for (let i = 0; i < rooms.length; i++) if (rooms[i].tenant) occupied += 1;
  return occupied;
}

function rewardLevelOf(state: GameState): number {
  const claimed = state.story?.claimedChapters;
  const count = Array.isArray(claimed) ? claimed.length : 0;
  return Math.max(1, Math.min(6, count + 1));
}

/** Tip titipan Warung Bu Dewi per eri (ikut skala level seperti hadiah harian). */
export function getWarungErrandTip(state: GameState): number {
  return rewardForLevel(4_500, rewardLevelOf(state));
}

/** Perkiraan untung aktivitas warung per hari: 1 titipan Bu Dewi (perlu ada penghuni). */
export function estimateWarungDailyProfit(state: GameState): number {
  return countOccupiedRooms(state) > 0 ? getWarungErrandTip(state) : 0;
}

export type SideBusinessId = 'laundry' | 'garden' | 'fishing' | 'warung';

export interface SideBusinessProfitRow {
  readonly id: SideBusinessId;
  readonly icon: string;
  readonly label: string;
  readonly dailyProfit: number;
  readonly note: string;
  readonly available: boolean;
}

export interface SideBusinessComparison {
  readonly rows: readonly SideBusinessProfitRow[];
  readonly bestId: SideBusinessId | null;
  readonly key: string;
}

/** Bandingkan perkiraan untung bersih per hari: Laundry, kebun, memancing, & warung. */
export function compareSideBusinessProfits(state: GameState): SideBusinessComparison {
  const laundryAvailable = state.sideBusiness === 'laundry';
  const laundry = estimateLaundryDailyProfit(state);
  const garden = estimateGardenDailyProfit(state);
  const fishing = estimateFishingDailyProfit(state);
  const warung = estimateWarungDailyProfit(state);
  const rows: SideBusinessProfitRow[] = [
    {
      id: 'laundry',
      icon: '🧺',
      label: 'Laundry Kiloan',
      dailyProfit: laundryAvailable ? laundry.netProfit : 0,
      available: laundryAvailable,
      note: laundryAvailable
        ? `±${laundry.customersServed} pelanggan/hari setelah bahan baku, listrik, air${laundry.wageCost > 0 ? ', & gaji' : ''}`
        : 'Belum dibuka — bangun Laundry di Blok B dulu.',
    },
    {
      id: 'garden',
      icon: '🌱',
      label: 'Kebun',
      dailyProfit: garden,
      available: true,
      note: 'Panen terbaik × bedeng terbuka (di luar modal bibit)',
    },
    {
      id: 'fishing',
      icon: '🎣',
      label: 'Memancing',
      dailyProfit: fishing,
      available: true,
      note: `${getFishingDailyCasts(state)} cast/hari (energi) × rata-rata hasil tangkapan`,
    },
    {
      id: 'warung',
      icon: '🍢',
      label: 'Titipan Warung Bu Dewi',
      dailyProfit: warung,
      available: warung > 0,
      note:
        warung > 0
          ? `${formatRp(getWarungErrandTip(state))} tip per titipan (1×/hari)`
          : 'Butuh penghuni untuk titipan',
    },
  ];
  let bestId: SideBusinessId | null = null;
  let bestProfit = 0;
  let key = 'cmp';
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    key += `:${row.id}=${row.available ? row.dailyProfit : 'x'}`;
    if (row.available && row.dailyProfit > bestProfit) {
      bestProfit = row.dailyProfit;
      bestId = row.id;
    }
  }
  return { rows, bestId, key };
}

// ── P4-36: relevansi bisnis kos setelah usaha sampingan berkembang ──────────

export type KosRelevanceVerdict = 'kos-dominan' | 'seimbang' | 'sampingan-dominan';

export interface KosRelevanceReport {
  readonly rentPerCycle: number;
  readonly sidePerCycle: number;
  readonly rentSharePct: number;
  readonly verdict: KosRelevanceVerdict;
  readonly advice: string;
  readonly key: string;
}

/** Bandingkan pemasukan sewa kamar (per siklus 10 hari) dengan usaha sampingan. */
export function evaluateKosRelevance(state: GameState): KosRelevanceReport {
  let rentPerCycle = 0;
  const rooms = state.rooms ?? [];
  for (let i = 0; i < rooms.length; i++) {
    if (!rooms[i].tenant) continue;
    rentPerCycle += computeRoomEffectiveRentForState(state, rooms[i]);
  }
  const comparison = compareSideBusinessProfits(state);
  let sideDaily = 0;
  for (let i = 0; i < comparison.rows.length; i++) {
    if (comparison.rows[i].available) sideDaily += comparison.rows[i].dailyProfit;
  }
  const sidePerCycle = sideDaily * BILLING_CYCLE_DAYS;
  const total = rentPerCycle + sidePerCycle;
  const rentSharePct = total > 0 ? Math.round((rentPerCycle / total) * 100) : 0;
  let verdict: KosRelevanceVerdict;
  let advice: string;
  if (total <= 0) {
    verdict = 'seimbang';
    advice = 'Belum ada pemasukan — isi kamar kos & buka usaha sampingan dulu.';
  } else if (rentSharePct >= 50) {
    verdict = 'kos-dominan';
    advice = `Sewa kamar masih tulang punggung (${rentSharePct}% pemasukan 10 hari) — bisnis kos tetap relevan walau usaha sampingan jalan.`;
  } else if (rentSharePct >= 25) {
    verdict = 'seimbang';
    advice = `Sewa kamar ${rentSharePct}% & usaha sampingan ${100 - rentSharePct}% — seimbang; jaga kamar tetap terisi biar sewa tidak kalah.`;
  } else {
    verdict = 'sampingan-dominan';
    advice = `Usaha sampingan mendominasi (${100 - rentSharePct}%). Isi kamar kosong, naikkan tarif/renovasi, atau tambah kamar (Lantai 2/Blok B) supaya bisnis kos tetap relevan.`;
  }
  return {
    rentPerCycle,
    sidePerCycle,
    rentSharePct,
    verdict,
    advice,
    key: `kosrel:${rentPerCycle}:${sidePerCycle}:${rentSharePct}`,
  };
}

// ── P4-38: harga jual hasil kebun & ikan berdasarkan waktu mendapatkannya ───

export interface GardenCropPriceRow {
  readonly id: GardenCropId;
  readonly name: string;
  readonly emoji: string;
  readonly growDays: number;
  readonly seedCost: number;
  readonly sellPrice: number;
  readonly netProfit: number;
  readonly pricePerDay: number;
  readonly profitPerDay: number;
}

export interface FishPriceRow {
  readonly id: FishingCatchId;
  readonly name: string;
  readonly emoji: string;
  readonly sellPrice: number;
  readonly chancePct: number;
  readonly expectedValue: number;
  readonly isTrash: boolean;
}

export interface GardenFishPriceEvaluation {
  readonly garden: readonly GardenCropPriceRow[];
  readonly fish: readonly FishPriceRow[];
  readonly bestGardenId: GardenCropId | null;
  readonly bestFishId: FishingCatchId | null;
  readonly expectedFishPerCast: number;
  readonly castsPerDay: number;
  readonly note: string;
  readonly key: string;
}

/** Evaluasi harga hasil kebun (per hari tumbuh) & ikan (per lemparan) dari data game. */
export function evaluateGardenFishPrices(): GardenFishPriceEvaluation {
  const garden: GardenCropPriceRow[] = GARDEN_CROP_LIST.map((crop) => {
    const days = Math.max(1, crop.growDays);
    const netProfit = crop.sellPrice - crop.seedCost;
    return {
      id: crop.id,
      name: crop.name,
      emoji: crop.emoji,
      growDays: crop.growDays,
      seedCost: crop.seedCost,
      sellPrice: crop.sellPrice,
      netProfit,
      pricePerDay: Math.round(crop.sellPrice / days),
      profitPerDay: Math.round(netProfit / days),
    };
  }).sort((a, b) => b.profitPerDay - a.profitPerDay);

  let weightSum = 0;
  for (let i = 0; i < FISHING_CATCH_LIST.length; i++) weightSum += FISHING_CATCH_LIST[i].weight;
  const fish: FishPriceRow[] = FISHING_CATCH_LIST.map((spec) => ({
    id: spec.id,
    name: spec.name,
    emoji: spec.emoji,
    sellPrice: spec.sellPrice,
    chancePct: weightSum > 0 ? Math.round((spec.weight / weightSum) * 1000) / 10 : 0,
    expectedValue: weightSum > 0 ? Math.round((spec.weight / weightSum) * spec.sellPrice) : 0,
    isTrash: spec.isTrash,
  })).sort((a, b) => b.expectedValue - a.expectedValue);

  const expectedFishPerCast = getExpectedFishingValuePerCast();
  const castsPerDay = Math.min(FISHING_MAX_CASTS_PER_DAY, Math.floor(100 / FISHING_ENERGY_COST));
  return {
    garden,
    fish,
    bestGardenId: garden.length > 0 ? garden[0].id : null,
    bestFishId: fish.length > 0 ? fish[0].id : null,
    expectedFishPerCast,
    castsPerDay,
    note: `Kebun: untung/hari = (harga jual − bibit) ÷ hari tumbuh per bedeng. Ikan: peluang × harga jual per lemparan tanpa umpan; sehari ±${castsPerDay} cast (energi 100 ÷ 8) & maks ${FISHING_MAX_CASTS_PER_DAY} cast.`,
    key: `gfp:${garden[0]?.id ?? '-'}:${garden[0]?.profitPerDay ?? 0}:${fish[0]?.id ?? '-'}:${expectedFishPerCast}`,
  };
}
