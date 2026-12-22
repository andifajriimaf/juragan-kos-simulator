// Evaluasi tingkat kesulitan tiap bab & penyelarasan hadiahnya (P4-18 & P4-19).
//
// P4-18: setiap bab dinilai dari bobot misinya (jenis, jumlah target) plus biaya wajib
// yang ditagih misi (mis. Level 10 menuntut Lantai 2 Rp 2,2 jt), lalu diberi jenjang
// Ringan / Sedang / Berat / Epik supaya kurva kesulitan bisa dibaca pemain & diuji.
// P4-19: hadiah bab minimal menutup 35% biaya wajibnya (`withChapterRewardFloor`), jadi
// misi yang memaksa beli bangunan mahal tidak lagi diganjar Rp 600 rb saja.
// Pure logic: hanya membaca definisi bab + katalog harga.

import type { StoryChapter } from '../../story/story.ts';
import { GLOBAL_UPGRADES, SIDE_BUSINESS_CATALOG, formatRp } from '../../data/data.ts';

export type ChapterDifficultyTier = 'ringan' | 'sedang' | 'berat' | 'epik';

export interface ChapterEffort {
  /** Skor usaha 0–100 (semakin besar semakin berat). */
  score: number;
  tier: ChapterDifficultyTier;
  label: string;
  icon: string;
  /** Biaya wajib yang dituntut misi bab ini (beli upgrade/usaha), rupiah. */
  costRp: number;
  incomeTarget: number;
  tenantTarget: number;
  ratingTarget: number;
  /** Alasan ringkas untuk tooltip/kartu misi. */
  notes: string[];
}

export const CHAPTER_TIER_LABEL: Record<ChapterDifficultyTier, string> = {
  ringan: 'Ringan',
  sedang: 'Sedang',
  berat: 'Berat',
  epik: 'Epik',
};

export const CHAPTER_TIER_ICON: Record<ChapterDifficultyTier, string> = {
  ringan: '🟢',
  sedang: '🟡',
  berat: '🟠',
  epik: '🔴',
};

/** Hadiah bab minimal menutup sekian persen biaya wajibnya (P4-19). */
export const REWARD_COST_COVER_PCT = 0.35;

function upgradePrice(id: string): number {
  return GLOBAL_UPGRADES.find((u) => u.id === id)?.price ?? 0;
}

/** 5 fasilitas bersama termurah — perkiraan biaya misi "pasang 5 fasilitas bersama". */
const FIVE_CHEAPEST_SHARED_COST = (() => {
  const sharedIds = [
    'rak_sepatu',
    'dispenser_bersama',
    'wifi_pro',
    'cctv_gerbang',
    'talang_air',
    'mcb_baru',
    'taman_mewah',
    'kolam_mewah',
    'laundry_mewah',
  ];
  const prices = sharedIds
    .map((id) => upgradePrice(id))
    .filter((p) => p > 0)
    .sort((a, b) => a - b);
  return prices.slice(0, 5).reduce((sum, p) => sum + p, 0);
})();

/** Total 5 fasilitas premium (Fasad Mewah, Kolam Koi, Laundry Premium, Lt.2, Blok B). */
export const PREMIUM_FIVE_COST =
  upgradePrice('fasad_mewah') +
  upgradePrice('kolam_mewah') +
  upgradePrice('laundry_mewah') +
  upgradePrice('lantai_2') +
  upgradePrice('lahan_baru');

const LAUNDRY_BUSINESS_COST = SIDE_BUSINESS_CATALOG.find((b) => b.id === 'laundry')?.price ?? 0;

/** Biaya wajib per jenis misi (kunci = akhiran ID misi, mis. `l10_floor2` → `floor2`). */
const MISSION_COST: Readonly<Record<string, number>> = {
  floor2: upgradePrice('lantai_2'),
  blokb: upgradePrice('lahan_baru'),
  laundry: LAUNDRY_BUSINESS_COST,
  b2: upgradePrice('blok_b_lantai_2'),
  kolam: upgradePrice('kolam_mewah'),
  premium: upgradePrice('laundry_mewah'),
  fasad: upgradePrice('fasad_mewah'),
  fasad_mewah: upgradePrice('fasad_mewah'),
  shared_facilities: FIVE_CHEAPEST_SHARED_COST,
  renovate: 120_000,
  upgrade: 120_000,
  facade: 120_000,
};

/** Bobot usaha per jenis misi (semakin besar semakin banyak langkah/waktu). */
const MISSION_EFFORT_WEIGHT: Readonly<Record<string, number>> = {
  // Level 1–15
  trash: 2,
  weeds: 2,
  lamp: 1,
  tenant: 3,
  upgrade: 3,
  banner: 4,
  wa_chat: 2,
  daily_activity: 2,
  full_f1: 5,
  renovate: 3,
  essentials: 5,
  essentials_all: 6,
  rating: 6,
  harvest: 3,
  sidestory: 5,
  pet: 3,
  income: 10,
  fishing: 3,
  shipping: 4,
  gift: 3,
  fill2: 4,
  tenants: 8,
  heart: 5,
  festival: 5,
  // Level master 16–100
  cash: 8,
  satisfaction: 5,
  prospects: 6,
  refill: 5,
  days: 8,
  complaints: 4,
  served: 5,
  greet: 3,
  community: 4,
  gifts: 3,
  hearts: 5,
  festivals: 5,
  decor: 2,
  facade: 3,
  fasad_mewah: 8,
  shared_facilities: 6,
  clean: 2,
  alumni: 6,
  reputation: 6,
  guard_staff: 5,
  staff: 6,
  // Ekspansi besar kelipatan 10 (butuh bangunan mahal)
  floor2: 26,
  blokb: 30,
  laundry: 24,
  b2: 26,
  kolam: 20,
  premium: 20,
  fasad: 14,
};

function missionSuffix(missionId: string): string {
  return missionId.replace(/^l\d+_/, '');
}

function parseIncomeTarget(label: string): number {
  const juta = label.match(/Rp\s*([\d.,]+)\s*juta/i);
  if (juta) return Math.round(Number(juta[1].replace(',', '.')) * 1_000_000);
  const ribu = label.match(/Rp\s*([\d.,]+)\s*ribu/i);
  if (ribu) return Math.round(Number(ribu[1].replace(',', '.')) * 1_000);
  return 0;
}

function parseTenantTarget(label: string): number {
  const match = label.match(/(\d+)\s+(?:kamar terisi|penghuni aktif|kamar terisi penghuni)/i);
  return match ? Number(match[1]) : 0;
}

function parseRatingTarget(label: string): number {
  const match = label.match(/Rating(?:\s+Kos)?(?:\s+minimal)?\s*([\d.,]+)/i);
  return match ? Number(match[1].replace(',', '.')) : 0;
}

/** Biaya wajib yang dituntut misi sebuah bab (dipakai P4-19 & audit hadiah). */
export function requiredCostRp(chapter: StoryChapter): number {
  let cost = 0;
  for (const mission of chapter.missions) {
    const suffix = missionSuffix(mission.id);
    if (suffix === 'premium' && (chapter.id === 80 || chapter.id === 100)) {
      cost += PREMIUM_FIVE_COST;
      continue;
    }
    cost += MISSION_COST[suffix] ?? 0;
  }
  return cost;
}

/** Nilai kesulitan satu bab (P4-18). */
export function evaluateChapterEffort(chapter: StoryChapter): ChapterEffort {
  let weightSum = 0;
  let incomeTarget = 0;
  let tenantTarget = 0;
  let ratingTarget = 0;
  const notes: string[] = [];

  for (const mission of chapter.missions) {
    weightSum += MISSION_EFFORT_WEIGHT[missionSuffix(mission.id)] ?? 3;
    incomeTarget = Math.max(incomeTarget, parseIncomeTarget(mission.label));
    tenantTarget = Math.max(tenantTarget, parseTenantTarget(mission.label));
    ratingTarget = Math.max(ratingTarget, parseRatingTarget(mission.label));
  }

  const costRp = requiredCostRp(chapter);
  const costScore = Math.min(30, costRp / 250_000);
  const incomeScore = incomeTarget > 0 ? Math.min(16, 8 * Math.log10(1 + incomeTarget / 500_000)) : 0;
  const ratingScore = ratingTarget > 0 ? Math.min(9, Math.max(0, ratingTarget - 3) * 5) : 0;
  const tenantScore = tenantTarget > 0 ? Math.min(10, tenantTarget * 0.9) : 0;

  const score = Math.max(
    1,
    Math.min(100, Math.round(weightSum + costScore + incomeScore + ratingScore + tenantScore))
  );
  const tier: ChapterDifficultyTier =
    score < 14 ? 'ringan' : score < 28 ? 'sedang' : score < 48 ? 'berat' : 'epik';

  if (costRp > 0) notes.push(`Biaya wajib ±${formatRp(costRp)}`);
  if (incomeTarget > 0) notes.push(`Target omset ${formatRp(incomeTarget)}`);
  if (tenantTarget > 0) notes.push(`Minimal ${tenantTarget} kamar terisi`);
  if (ratingTarget > 0) notes.push(`Rating ${ratingTarget.toFixed(1)}★`);
  notes.push(`${chapter.missions.length} misi`);

  return {
    score,
    tier,
    label: CHAPTER_TIER_LABEL[tier],
    icon: CHAPTER_TIER_ICON[tier],
    costRp,
    incomeTarget,
    tenantTarget,
    ratingTarget,
    notes,
  };
}

function roundUpTo5k(value: number): number {
  return Math.ceil(value / 5_000) * 5_000;
}

/** Hadiah minimum yang wajar untuk bab ini (P4-19): tutup 35% biaya wajibnya. */
export function recommendedChapterReward(chapter: StoryChapter): number {
  const cover = roundUpTo5k(requiredCostRp(chapter) * REWARD_COST_COVER_PCT);
  return Math.max(chapter.rewardMoney, cover);
}

/** Pasang lantai hadiah: hadiah bab tidak boleh jauh lebih kecil dari biaya wajibnya. */
export function withChapterRewardFloor(chapter: StoryChapter): StoryChapter {
  const reward = recommendedChapterReward(chapter);
  if (reward === chapter.rewardMoney) return chapter;
  return { ...chapter, rewardMoney: reward };
}

export interface ChapterRewardAudit {
  id: number;
  title: string;
  rewardMoney: number;
  costRp: number;
  /** Persentase hadiah terhadap biaya wajib (0 bila bab tidak menuntut biaya). */
  coveragePct: number;
  tier: ChapterDifficultyTier;
  score: number;
  ok: boolean;
}

/** Audit hadiah semua bab: `ok` bila bab tanpa biaya wajib, atau hadiah ≥ 35% biaya wajib. */
export function auditChapterRewards(chapters: readonly StoryChapter[]): ChapterRewardAudit[] {
  return chapters.map((chapter) => {
    const effort = evaluateChapterEffort(chapter);
    const coveragePct = effort.costRp > 0 ? Math.round((chapter.rewardMoney / effort.costRp) * 100) : 0;
    const ok = effort.costRp === 0 || coveragePct >= Math.round(REWARD_COST_COVER_PCT * 100);
    return {
      id: chapter.id,
      title: chapter.title,
      rewardMoney: chapter.rewardMoney,
      costRp: effort.costRp,
      coveragePct,
      tier: effort.tier,
      score: effort.score,
      ok,
    };
  });
}
