// Logika murni Pesanan Komunitas Mingguan RT 04 (tanpa DOM / Three.js).
// Memberi target jangka pendek 3 hari (panen sayur & ikan dari Tas) dengan hadiah uang,
// Reputasi, dan bibit sayur, 100% backward-compatible dengan save lama.

import type {
  CommunityOrderRequirement,
  CommunityOrderState,
  ExpansionBagItemId,
  FishingCatchId,
  GameState,
  GardenCropId,
} from '../../types.ts';
import { clampTrophyFishStock, getFishBagStock } from './fishingRules.ts';
import { getExpansionHarvestBagStock } from './leftLotExpansionRules.ts';
import {
  GARDEN_CROPS,
  ensureLeftLotGarden,
  getGardenGoldHarvestBagStock,
  getGardenHarvestBagStock,
} from './gardenRules.ts';

interface CommunityOrderTemplate {
  readonly key: string;
  readonly requester: string;
  readonly title: string;
  readonly description: string;
  readonly requirements: readonly CommunityOrderRequirement[];
  readonly rewardMoney: number;
  readonly rewardReputation: number;
  readonly rewardSeedCropId: GardenCropId;
  readonly rewardSeedQty: number;
}

const COMMUNITY_ORDER_TEMPLATES: readonly CommunityOrderTemplate[] = [
  {
    key: 'arisan_bu_dewi',
    requester: 'Bu Dewi',
    title: 'Katering Arisan RT 04 Bu Dewi',
    description: 'Bu Dewi butuh bahan segar dari Kebun & Danau buat masak pecel & ikan bakar arisan warga.',
    requirements: [
      { kind: 'garden', itemId: 'kangkung', label: 'Kangkung', qty: 2 },
      { kind: 'fish', itemId: 'lele', label: 'Ikan Lele Lokal', qty: 2 },
    ],
    rewardMoney: 260_000,
    rewardReputation: 6,
    rewardSeedCropId: 'tomat',
    rewardSeedQty: 3,
  },
  {
    key: 'syukuran_pak_rt',
    requester: 'Pak RT Hendra',
    title: 'Syukuran Kerja Bakti RT 04',
    description: 'Pak RT Hendra pesan lauk segar untuk makan siang bareng warga seusai kerja bakti selokan.',
    requirements: [
      { kind: 'garden', itemId: 'tomat', label: 'Tomat Segar', qty: 2 },
      { kind: 'fish', itemId: 'nila', label: 'Ikan Nila Segar', qty: 2 },
    ],
    rewardMoney: 340_000,
    rewardReputation: 8,
    rewardSeedCropId: 'jagung',
    rewardSeedQty: 3,
  },
  {
    key: 'sambal_mbak_rini',
    requester: 'Mbak Rini',
    title: 'Paket Sambal & Sayur Anak Kos',
    description: 'Mbak Rini mau bikin stok sambal & sayur hangat bareng anak-anak kos saat malam minggu.',
    requirements: [
      { kind: 'garden', itemId: 'cabai', label: 'Cabai Rawit', qty: 2 },
      { kind: 'garden', itemId: 'kangkung', label: 'Kangkung', qty: 2 },
    ],
    rewardMoney: 300_000,
    rewardReputation: 7,
    rewardSeedCropId: 'sawi',
    rewardSeedQty: 3,
  },
  {
    key: 'bakar_ikan_kang_ujang',
    requester: 'Kang Ujang',
    title: 'Bakar Ikan Pos Ronda RT 04',
    description: 'Kang Ujang & bapak-bapak pos ronda butuh ikan segar plus cabai buat bakar-bakar malam ini.',
    requirements: [
      { kind: 'fish', itemId: 'patin', label: 'Ikan Patin Sungai', qty: 2 },
      { kind: 'garden', itemId: 'cabai', label: 'Cabai Rawit', qty: 1 },
    ],
    rewardMoney: 360_000,
    rewardReputation: 8,
    rewardSeedCropId: 'wortel',
    rewardSeedQty: 3,
  },
];

/** Template Pesanan Komunitas tier tinggi (hadiah besar Rp 560rb–780rb) aktif bila petak ekspansi sudah terbuka. */
export const COMMUNITY_ORDER_EXPANSION_TEMPLATES: readonly CommunityOrderTemplate[] = [
  {
    key: 'panen_raya_pak_rt',
    requester: 'Pak RT Hendra',
    title: 'Bazar Panen Raya RT 04 (Tier Tinggi)',
    description: 'Pak RT memesan hasil Full Lahan Tanah & ikan segar untuk bazar warga akhir pekan.',
    requirements: [
      { kind: 'expansion', itemId: 'extra_veggie', label: 'Hasil Full Lahan Tanah', qty: 1 },
      { kind: 'fish', itemId: 'nila', label: 'Ikan Nila Segar', qty: 2 },
    ],
    rewardMoney: 560_000,
    rewardReputation: 10,
    rewardSeedCropId: 'jagung',
    rewardSeedQty: 4,
  },
  {
    key: 'hampers_artisan_bu_dewi',
    requester: 'Bu Dewi (Warung)',
    title: 'Hampers Olahan Premium RT 04 (Tier Sultan)',
    description: 'Bu Dewi butuh produk olahan 2× (Ikan Asap & Selai Buah) untuk hampers tamu kecamatan!',
    requirements: [
      { kind: 'expansion', itemId: 'ikan_asap', label: 'Ikan Asap (Olahan 2×)', qty: 1 },
      { kind: 'expansion', itemId: 'selai_buah', label: 'Selai Buah (Olahan 2×)', qty: 1 },
    ],
    rewardMoney: 780_000,
    rewardReputation: 14,
    rewardSeedCropId: 'tomat',
    rewardSeedQty: 5,
  },
];

export const COMMUNITY_ORDER_DURATION_DAYS = 3;
export const COMMUNITY_ORDER_CYCLE_DAYS = 4;

export interface CommunityOrderItemProgress {
  readonly req: CommunityOrderRequirement;
  readonly have: number;
  readonly met: boolean;
}

export interface CommunityOrderProgress {
  readonly order: CommunityOrderState;
  readonly items: CommunityOrderItemProgress[];
  readonly canFulfill: boolean;
  readonly daysLeft: number;
  readonly expired: boolean;
}

export interface CommunityOrderFulfillResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly order?: CommunityOrderState;
  readonly seedName?: string;
}

function buildOrderForCycle(cycleIndex: number, startDay: number, state?: GameState): CommunityOrderState {
  const plots = state?.leftLotExpansion?.plots;
  const hasSoil = Boolean(plots?.extra_veggie?.unlocked || plots?.fruit_orchard?.unlocked);
  const hasGh = Boolean(plots?.greenhouse?.unlocked || plots?.fish_smokehouse?.unlocked);
  const pool: CommunityOrderTemplate[] = [...COMMUNITY_ORDER_TEMPLATES];
  if (hasSoil) pool.push(COMMUNITY_ORDER_EXPANSION_TEMPLATES[0]);
  if (hasGh) pool.push(COMMUNITY_ORDER_EXPANSION_TEMPLATES[1]);
  const tpl = pool[cycleIndex % pool.length];
  return {
    id: `${tpl.key}_c${cycleIndex}`,
    requester: tpl.requester,
    title: tpl.title,
    description: tpl.description,
    requirements: tpl.requirements.map((r) => ({ ...r })),
    startDay,
    deadlineDay: startDay + COMMUNITY_ORDER_DURATION_DAYS,
    rewardMoney: tpl.rewardMoney,
    rewardReputation: tpl.rewardReputation,
    rewardSeedCropId: tpl.rewardSeedCropId,
    rewardSeedQty: tpl.rewardSeedQty,
    completed: false,
  };
}

/**
 * Pastikan ada Pesanan Komunitas RT 04 aktif untuk siklus hari ini.
 * Pesanan baru muncul otomatis bila belum ada atau siklus lama sudah lewat batas waktu.
 */
export function ensureActiveCommunityOrder(state: GameState): CommunityOrderState {
  const day = Number.isFinite(state.day) && state.day >= 1 ? Math.floor(state.day) : 1;
  const cur = state.communityOrder;
  if (cur && typeof cur === 'object' && Array.isArray(cur.requirements) && cur.requirements.length > 0) {
    if (!cur.completed && day <= cur.deadlineDay) {
      return cur;
    }
    if (cur.completed && day < cur.startDay + COMMUNITY_ORDER_CYCLE_DAYS) {
      return cur;
    }
  }
  const cycleIndex = Math.floor((day - 1) / COMMUNITY_ORDER_CYCLE_DAYS);
  const next = buildOrderForCycle(cycleIndex, day, state);
  state.communityOrder = next;
  return next;
}

/** Hitung jumlah stok di Tas yang tersedia untuk 1 item Pesanan Komunitas (panen normal + Emas ★ + hasil ekspansi/olahan). */
function getBagCountForRequirement(state: GameState, req: CommunityOrderRequirement): number {
  if (req.kind === 'garden') {
    const id = req.itemId as GardenCropId;
    const regular = getGardenHarvestBagStock(state)[id] ?? 0;
    const gold = getGardenGoldHarvestBagStock(state)[id] ?? 0;
    return regular + gold;
  }
  if (req.kind === 'expansion') {
    const expId = req.itemId as ExpansionBagItemId;
    return getExpansionHarvestBagStock(state)[expId] ?? 0;
  }
  const fishId = req.itemId as FishingCatchId;
  return getFishBagStock(state)[fishId] ?? 0;
}

/** Ringkasan progres Pesanan Komunitas RT 04 terhadap isi Tas saat ini. */
export function getCommunityOrderProgress(state: GameState): CommunityOrderProgress {
  const order = ensureActiveCommunityOrder(state);
  const day = Number.isFinite(state.day) && state.day >= 1 ? Math.floor(state.day) : 1;
  const daysLeft = Math.max(0, order.deadlineDay - day);
  const expired = !order.completed && day > order.deadlineDay;
  const items: CommunityOrderItemProgress[] = order.requirements.map((req) => {
    const have = getBagCountForRequirement(state, req);
    return { req, have, met: have >= req.qty };
  });
  const canFulfill = !order.completed && !expired && items.every((it) => it.met);
  return { order, items, canFulfill, daysLeft, expired };
}

/** Penuhi Pesanan Komunitas RT 04 dengan menyerahkan stok hasil panen/ikan dari Tas. */
export function fulfillCommunityOrder(state: GameState): CommunityOrderFulfillResult {
  const progress = getCommunityOrderProgress(state);
  const { order } = progress;
  if (order.completed) {
    return { ok: false, reason: 'Pesanan Komunitas periode ini sudah selesai.' };
  }
  if (progress.expired) {
    return { ok: false, reason: 'Batas waktu Pesanan Komunitas sudah lewat.' };
  }
  if (!progress.canFulfill) {
    return { ok: false, reason: 'Stok hasil panen/ikan di Tas belum mencukupi pesanan ini.' };
  }

  // Konsumsi item dari Tas (utamakan panen biasa dulu sebelum Kualitas Emas ★)
  const garden = ensureLeftLotGarden(state);
  for (let i = 0; i < order.requirements.length; i++) {
    const req = order.requirements[i];
    if (req.kind === 'garden') {
      const id = req.itemId as GardenCropId;
      let remaining = req.qty;
      const regHave = getGardenHarvestBagStock(state)[id] ?? 0;
      if (regHave > 0 && remaining > 0) {
        const takeReg = Math.min(regHave, remaining);
        garden.harvestStock ??= {};
        const left = regHave - takeReg;
        if (left > 0) garden.harvestStock[id] = left;
        else delete garden.harvestStock[id];
        remaining -= takeReg;
      }
      if (remaining > 0) {
        const goldHave = getGardenGoldHarvestBagStock(state)[id] ?? 0;
        const takeGold = Math.min(goldHave, remaining);
        garden.goldHarvestStock ??= {};
        const left = goldHave - takeGold;
        if (left > 0) garden.goldHarvestStock[id] = left;
        else delete garden.goldHarvestStock[id];
      }
    } else if (req.kind === 'expansion' && state.leftLotExpansion?.harvestStock) {
      const expId = req.itemId as ExpansionBagItemId;
      const have = state.leftLotExpansion.harvestStock[expId] ?? 0;
      const left = Math.max(0, have - req.qty);
      if (left > 0) state.leftLotExpansion.harvestStock[expId] = left;
      else delete state.leftLotExpansion.harvestStock[expId];
    } else if (state.leftLotFishing?.fishStock) {
      const fishId = req.itemId as FishingCatchId;
      const have = state.leftLotFishing.fishStock[fishId] ?? 0;
      const left = Math.max(0, have - req.qty);
      if (left > 0) state.leftLotFishing.fishStock[fishId] = left;
      else delete state.leftLotFishing.fishStock[fishId];
      clampTrophyFishStock(state.leftLotFishing, fishId);
    }
  }

  order.completed = true;
  state.money += order.rewardMoney;
  state.totalEarned += order.rewardMoney;
  state.reputation = Math.min(100, (state.reputation ?? 0) + order.rewardReputation);
  garden.seedStock ??= {};
  garden.seedStock[order.rewardSeedCropId] =
    (garden.seedStock[order.rewardSeedCropId] ?? 0) + order.rewardSeedQty;

  const seedName = GARDEN_CROPS[order.rewardSeedCropId]?.name ?? order.rewardSeedCropId;
  return { ok: true, order, seedName };
}
