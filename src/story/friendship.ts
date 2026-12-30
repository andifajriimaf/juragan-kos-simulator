// Sistem Kedekatan (♥ Heart Events) & Kasih Bingkisan ala Harvest Moon.
// Pure logic (tanpa DOM / Three.js), 100% backward-compatible dengan save lama.

import type { GameState } from '../types';
import { ensureStoryProgress } from './story.ts';
import {
  buildBirthdayWaReply,
  getVillageNpcDisplayName,
  isNpcBirthdayToday,
  recordBirthdayMemory,
} from './socialLifeEvents.ts';
import { consumeAnyFreshFishForGift, getTotalFishInBag } from '../game/sideZone/fishingRules.ts';
import {
  consumeAnyGardenHarvestForGift,
  getTotalGardenHarvestInBag,
} from '../game/sideZone/gardenRules.ts';
import {
  consumeAnyExpansionHarvestForGift,
  getTotalExpansionHarvestInBag,
} from '../game/sideZone/leftLotExpansionRules.ts';

export type VillageNpcId = 'bu_dewi' | 'kang_ujang' | 'mbak_rini' | 'pak_rt';
export type AffinityKey = VillageNpcId | `tenant:${string}`;
export type GiftItemId = 'sayur_kebun' | 'olahan_kebun' | 'ikan_kolam' | 'kopi_hangat';

export const GIFT_ITEM_LABELS: Readonly<Record<GiftItemId, string>> = {
  sayur_kebun: '🥬 Sayur Segar Kebun',
  olahan_kebun: '🍯 Buah & Olahan Lahan Kiri',
  ikan_kolam: '🐟 Ikan Segar Danau',
  kopi_hangat: '☕ Kopi & Gorengan Hangat',
};

export interface GiftItemDef {
  id: GiftItemId;
  label: string;
  sublabel: string;
  cost: number;
  baseAffinity: number;
  favoriteFor: VillageNpcId[];
}

export interface HeartEventDef {
  id: string;
  npcId: VillageNpcId;
  npcName: string;
  npcRole: string;
  requiredHearts: 2 | 4;
  title: string;
  text: string;
  rewardText: string;
  ratingDelta: number;
  reputationDelta: number;
  satisfactionAllDelta: number;
}

export interface GiftResult {
  applied: boolean;
  reason?: 'already_gifted' | 'not_enough_money' | 'item_unavailable';
  costPaid: number;
  heartsBefore: number;
  heartsAfter: number;
  pointsAfter: number;
  delta: number;
  isFavorite?: boolean;
  isBirthday?: boolean;
  birthdayWaReply?: string;
  reactionText: string;
  unlockedHeartEvent: HeartEventDef | null;
}

export const MAX_AFFINITY = 100;
export const FAVORITE_GIFT_BONUS = 10;
const HEART_THRESHOLDS: readonly number[] = [15, 35, 55, 75, 95];

const TENANT_GIFT_CYCLE: readonly GiftItemId[] = ['sayur_kebun', 'ikan_kolam', 'kopi_hangat'];

/** Kembalikan bingkisan favorit unik per NPC warga RT 04 maupun penghuni kos. */
export function getFavoriteGiftForNpc(key: AffinityKey): GiftItemId {
  if (key === 'bu_dewi') return 'sayur_kebun';
  if (key === 'pak_rt') return 'ikan_kolam';
  if (key === 'kang_ujang') return 'ikan_kolam';
  if (key === 'mbak_rini') return 'kopi_hangat';
  const namePart = key.split(':').pop() ?? key;
  let hash = 0;
  for (let i = 0; i < namePart.length; i++) {
    hash = (hash * 31 + namePart.charCodeAt(i)) >>> 0;
  }
  return TENANT_GIFT_CYCLE[hash % TENANT_GIFT_CYCLE.length];
}

export const HEART_EVENTS: HeartEventDef[] = [
  {
    id: 'heart_bu_dewi_2',
    npcId: 'bu_dewi',
    npcName: 'Bu Dewi',
    npcRole: 'Penjaga Warung Pecel',
    requiredHearts: 2,
    title: '♥♥ Momen Hangat: Teh Jahe Sore di Warung',
    text: '"Duduk sebentar, Nak! Ibu bikinin teh jahe gula aren khusus buat kamu. Sejak kamu sering mampir dan berbagi cerita, warung ini rasanya bukan cuma tempat jualan, tapi tempat pulang bareng keluarga RT 04."',
    rewardText: 'Rating +0,06★ · Reputasi +5 · Kepuasan semua anak kos +4',
    ratingDelta: 0.06,
    reputationDelta: 5,
    satisfactionAllDelta: 4,
  },
  {
    id: 'heart_bu_dewi_4',
    npcId: 'bu_dewi',
    npcName: 'Bu Dewi',
    npcRole: 'Penjaga Warung Pecel',
    requiredHearts: 4,
    title: '♥♥♥♥ Momen Hangat: Resep Sambal Kacang Keluarga',
    text: '"Sini mendekat, Nak — Ibu tulis resep sambal kacang turun-temurun buat buku catatan kosanmu! Cuma orang yang sudah Ibu anggap anak sendiri yang boleh tahu takaran kencurnya. Makasih ya selalu menghangatkan RT 04."',
    rewardText: 'Rating +0,12★ · Reputasi +10 · Kepuasan semua anak kos +8',
    ratingDelta: 0.12,
    reputationDelta: 10,
    satisfactionAllDelta: 8,
  },
  {
    id: 'heart_kang_ujang_2',
    npcId: 'kang_ujang',
    npcName: 'Kang Ujang',
    npcRole: 'Penjaga Kebersihan Kos',
    requiredHearts: 2,
    title: '♥♥ Momen Hangat: Kopi Hitam Subuh di Teras',
    text: '"Bos, saya seduhin kopi tubruk hangat nih! Jujur ya, dulu saya kira kerja di sini cuma nyapu terus pulang. Tapi karena Bos selalu menghargai kerja saya, halaman ini rasanya kayak halaman rumah sendiri."',
    rewardText: 'Rating +0,06★ · Reputasi +5 · Kepuasan semua anak kos +4',
    ratingDelta: 0.06,
    reputationDelta: 5,
    satisfactionAllDelta: 4,
  },
  {
    id: 'heart_kang_ujang_4',
    npcId: 'kang_ujang',
    npcName: 'Kang Ujang',
    npcRole: 'Penjaga Kebersihan Kos',
    requiredHearts: 4,
    title: '♥♥♥♥ Momen Hangat: Janji Menjaga Kos Sampai Tua',
    text: '"Bos, istri saya di kampung kirim salam dan nitip dodol garut buat Bos! Katanya makasih banyak sudah bikin saya tenang kerja di kota. Selama tenaga saya masih kuat, saya janji jaga kos ini sampai benar-benar megah!"',
    rewardText: 'Rating +0,12★ · Reputasi +10 · Kepuasan semua anak kos +8',
    ratingDelta: 0.12,
    reputationDelta: 10,
    satisfactionAllDelta: 8,
  },
  {
    id: 'heart_mbak_rini_2',
    npcId: 'mbak_rini',
    npcName: 'Mbak Rini',
    npcRole: 'Staf Laundry Kos',
    requiredHearts: 2,
    title: '♥♥ Momen Hangat: Aroma Lavender di Ruang Setrika',
    text: '"Juragan, makasih banget ya selalu perhatian! Tadi saya coba campur sedikit pewangi lavender ke cucian sprei kos — anak-anak langsung bilang kamarnya wangi kayak hotel cozy. Senang banget kerja di tempat yang suportif!"',
    rewardText: 'Rating +0,06★ · Reputasi +5 · Kepuasan semua anak kos +5',
    ratingDelta: 0.06,
    reputationDelta: 5,
    satisfactionAllDelta: 5,
  },
  {
    id: 'heart_mbak_rini_4',
    npcId: 'mbak_rini',
    npcName: 'Mbak Rini',
    npcRole: 'Staf Laundry Kos',
    requiredHearts: 4,
    title: '♥♥♥♥ Momen Hangat: Seragam Rapi untuk Semua Anak Kos',
    text: '"Juragan, karena kerja di sini hidup keluarga saya jauh lebih tenang, hari ini saya setrikain baju wawancara kerja & batik anak kos gratis sebagai rasa syukur! Terima kasih sudah percaya sama saya sejak awal."',
    rewardText: 'Rating +0,12★ · Reputasi +10 · Kepuasan semua anak kos +9',
    ratingDelta: 0.12,
    reputationDelta: 10,
    satisfactionAllDelta: 9,
  },
  {
    id: 'heart_pak_rt_2',
    npcId: 'pak_rt',
    npcName: 'Pak RT Hendra',
    npcRole: 'Ketua RT 04',
    requiredHearts: 2,
    title: '♥♥ Momen Hangat: Jalan Sore Keliling RT 04',
    text: '"Sore-sore gini paling enak jalan santai sambil lihat anak kosmu ngobrol akrab sama tetangga. Dulu gang ini sepi banget, Nak. Kehadiranmu bikin RT 04 hidup lagi kayak zaman orang tuamu dulu!"',
    rewardText: 'Rating +0,07★ · Reputasi +8 · Kepuasan semua anak kos +4',
    ratingDelta: 0.07,
    reputationDelta: 8,
    satisfactionAllDelta: 4,
  },
  {
    id: 'heart_pak_rt_4',
    npcId: 'pak_rt',
    npcName: 'Pak RT Hendra',
    npcRole: 'Ketua RT 04',
    requiredHearts: 4,
    title: '♥♥♥♥ Momen Hangat: Surat Titipan Lama Almarhum Orang Tuamu',
    text: '"Nak, saya simpan foto lama waktu orang tuamu pertama kali membangun 3 kamar kos ini. Di belakangnya tertulis: \'Semoga kelak anak kami menjadikan rumah ini tempat berteduh yang ramah bagi perantau.\' Kamu sudah mewujudkannya."',
    rewardText: 'Rating +0,14★ · Reputasi +14 · Kepuasan semua anak kos +10',
    ratingDelta: 0.14,
    reputationDelta: 14,
    satisfactionAllDelta: 10,
  },
];

export function getTenantAffinityKey(
  tenantName: string,
  roomId?: number,
  moveInDay?: number
): AffinityKey {
  const norm = tenantName.trim().toLowerCase();
  if (roomId !== undefined && moveInDay !== undefined) {
    return `tenant:${roomId}:${moveInDay}:${norm}`;
  }
  return `tenant:${norm}`;
}

export function getNpcAffinity(state: GameState, key: AffinityKey): number {
  const sp = ensureStoryProgress(state);
  const raw = sp.npcAffinity?.[key] ?? 0;
  return Math.max(0, Math.min(MAX_AFFINITY, Math.round(raw)));
}

export function getHeartLevel(points: number): 0 | 1 | 2 | 3 | 4 | 5 {
  let hearts = 0;
  for (const threshold of HEART_THRESHOLDS) {
    if (points >= threshold) hearts++;
  }
  return hearts as 0 | 1 | 2 | 3 | 4 | 5;
}

export function formatHeartMeter(points: number): string {
  const h = getHeartLevel(points);
  return '♥'.repeat(h) + '♡'.repeat(5 - h);
}

export function canGiftNpcToday(state: GameState, key: AffinityKey): boolean {
  const sp = ensureStoryProgress(state);
  return (sp.lastGiftDayByNpc?.[key] ?? 0) !== state.day;
}

export function addNpcAffinity(state: GameState, key: AffinityKey, delta: number): number {
  const sp = ensureStoryProgress(state);
  sp.npcAffinity ??= {};
  const next = Math.max(0, Math.min(MAX_AFFINITY, Math.round((sp.npcAffinity[key] ?? 0) + delta)));
  sp.npcAffinity[key] = next;
  return next;
}

export function getAvailableGiftItems(state: GameState): GiftItemDef[] {
  const items: GiftItemDef[] = [];
  const harvested = state.leftLotGarden?.totalHarvested ?? 0;
  const hasLegacyHarvest =
    harvested > 0 &&
    state.leftLotGarden?.harvestStock === undefined &&
    state.leftLotGarden?.goldHarvestStock === undefined;
  const gardenInBag = getTotalGardenHarvestInBag(state);
  const expInBag = getTotalExpansionHarvestInBag(state);
  const caught = state.leftLotFishing?.totalCaught ?? 0;
  const hasLegacyCatch = caught > 0 && state.leftLotFishing?.fishStock === undefined;
  const fishInBag = getTotalFishInBag(state, true);

  if (gardenInBag > 0 || hasLegacyHarvest) {
    const bagNote = gardenInBag > 0 ? `Stok di Tas: ${gardenInBag} panen · ` : '';
    items.push({
      id: 'sayur_kebun',
      label: '🥬 Bingkisan Sayur Segar Lahan Kiri (Gratis)',
      sublabel: `${bagNote}Hasil panen kebun sendiri · Kedekatan +18 (★ Favorit +${18 + FAVORITE_GIFT_BONUS}: Bu Dewi & beberapa penghuni)`,
      cost: 0,
      baseAffinity: 18,
      favoriteFor: ['bu_dewi'],
    });
  }

  if (expInBag > 0) {
    items.push({
      id: 'olahan_kebun',
      label: '🍯 Buah & Olahan Lahan Kiri dari Tas (Gratis)',
      sublabel: `Stok di Tas: ${expInBag} item · Buah/Selai/Asapan · Kedekatan +22 (Spesial +5 untuk semua warga!)`,
      cost: 0,
      baseAffinity: 22,
      favoriteFor: ['bu_dewi', 'mbak_rini'],
    });
  }

  if (fishInBag > 0 || hasLegacyCatch) {
    const bagNote = fishInBag > 0 ? `Stok di Tas: ${fishInBag} ekor · ` : '';
    items.push({
      id: 'ikan_kolam',
      label: '🐟 Ikan Segar Tangkapan Lahan Kiri (Gratis)',
      sublabel: `${bagNote}Hasil mancing sendiri · Kedekatan +18 (★ Favorit +${18 + FAVORITE_GIFT_BONUS}: Pak RT, Kang Ujang & beberapa penghuni)`,
      cost: 0,
      baseAffinity: 18,
      favoriteFor: ['pak_rt', 'kang_ujang'],
    });
  }

  items.push({
    id: 'kopi_hangat',
    label: '☕ Kopi & Gorengan Hangat Teras (Rp 15.000)',
    sublabel: `Biaya Rp 15.000 · Kedekatan +12 (★ Favorit +${12 + FAVORITE_GIFT_BONUS}: Mbak Rini & beberapa penghuni)`,
    cost: 15_000,
    baseAffinity: 12,
    favoriteFor: ['mbak_rini'],
  });

  return items;
}

function isVillageNpc(key: AffinityKey): key is VillageNpcId {
  return key === 'bu_dewi' || key === 'kang_ujang' || key === 'mbak_rini' || key === 'pak_rt';
}

function getGiftReactionText(key: AffinityKey, giftId: GiftItemId, isFavorite: boolean): string {
  if (giftId === 'olahan_kebun') {
    if (key === 'bu_dewi') {
      return '"Masya Allah, buah & olahan kebun sendiri! Harum banget selainya, Nak — boleh nih buat stok meja tamu warung!"';
    }
    if (key === 'mbak_rini') {
      return '"Wah, buah & olahan buatan Juragan sendiri! Manis dan rapi banget kemasannya — makasih banyak ya, Juragan!"';
    }
    if (key === 'pak_rt') {
      return '"Luar biasa, Lahan Usaha Juragan sudah bisa produksi olahan khas RT 04! Cocok buat oleh-oleh tamu kelurahan, Nak!"';
    }
    if (key === 'kang_ujang') {
      return '"Wih, mantap betul buah & olahan dari Lahan Ekspansi, Bos! Baru lihat aromanya aja sudah bikin semangat kerja!"';
    }
    return '"Serius dikasih buah & olahan khas Lahan Usaha Juragan? Enak banget ini, Juragan — makasih banyak ya! ★"';
  }
  if (key === 'bu_dewi') {
    if (giftId === 'sayur_kebun') {
      return '"Ya ampun, sayur segar petikan Lahan Kiri! Hijau banget ini, Nak! Langsung Ibu masak buat pecel spesial hari ini!"';
    }
    if (giftId === 'ikan_kolam') {
      return '"Wah ikan tangkapan sendiri! Nanti sore Ibu bakar pakai sambal kecap ya, makan bareng di teras!"';
    }
    return '"Makasih kopi hangatnya, Nak! Pas banget nemenin Ibu jaga warung."';
  }
  if (key === 'kang_ujang') {
    if (giftId === 'ikan_kolam') {
      return '"Mantap betul, Bos! Ikan kolam Lahan Kiri memang paling gurih. Nanti saya gorengin buat makan siang bareng!"';
    }
    if (giftId === 'sayur_kebun') {
      return '"Wih, kangkung segar dari Lahan Kiri! Makasih banyak Bos, makin semangat saya jaga halaman kos!"';
    }
    return '"Alhamdulillah, kopi dan gorengan hangat! Pas banget buat tenaga beres-beres, Bos!"';
  }
  if (key === 'mbak_rini') {
    if (giftId === 'kopi_hangat') {
      return '"Wah, Juragan tahu aja saya lagi butuh kopi hangat habis nyetrika! Makasih banyak ya, jadi makin betah!"';
    }
    if (giftId === 'sayur_kebun') {
      return '"Segar banget sayurnya! Lumayan banget buat masak makan malam anak saya di rumah. Terima kasih, Juragan!"';
    }
    return '"Wah dapat ikan segar dari Lahan Kiri! Makasih banyak Juragan, baik banget!"';
  }
  if (key === 'pak_rt') {
    if (giftId === 'ikan_kolam') {
      return '"Wah, dapat ikan besar dari kolam Lahan Kiri! Hobi mancingmu makin jago ya, Nak. Besok sore kita mancing bareng lagi!"';
    }
    if (giftId === 'sayur_kebun') {
      return '"Luar biasa, kebun Lahan Kiri sekarang beneran bermanfaat buat tetangga! Terima kasih banyak ya, Nak!"';
    }
    return '"Wah, repot-repot bawain kopi hangat! Mari duduk sebentar ngobrolin kabar warga RT 04."';
  }
  // Penghuni kos (reaksi berbeda antara bingkisan favorit vs biasa)
  if (giftId === 'sayur_kebun') {
    return isFavorite
      ? '"Wah, ini favoritku banget! Sayur segar petikan Lahan Kiri langsung bikin semangat masak sehat di kos! Makasih banyak, Juragan! ★"'
      : '"Serius dikasih sayur segar dari kebun Lahan Kiri? Makasih banyak Juragan! Langsung berasa tinggal bareng keluarga sendiri!"';
  }
  if (giftId === 'ikan_kolam') {
    return isFavorite
      ? '"Lho, kok Juragan tahu aku paling suka ikan bakar?! Ikan segar Lahan Kiri ini mantap banget, malam ini langsung kita bakar bareng di teras! ★"'
      : '"Wih, dapat ikan segar hasil mancing Juragan! Lumayan banget buat lauk makan malam di kos!"';
  }
  return isFavorite
    ? '"Wah kopi & gorengan hangat — pas banget, ini camilan favoritku tiap sore! Juragan paling pengertian se-RT 04! ★"'
    : '"Makasih banyak kopi & gorengannya, Juragan! Bikin makin betah ngekos di sini!"';
}

export function pickNextHeartEvent(state: GameState, npcId: VillageNpcId): HeartEventDef | null {
  const sp = ensureStoryProgress(state);
  const seen = sp.seenHeartEvents ?? [];
  const hearts = getHeartLevel(getNpcAffinity(state, npcId));
  return (
    HEART_EVENTS.find(
      (ev) => ev.npcId === npcId && hearts >= ev.requiredHearts && !seen.includes(ev.id)
    ) ?? null
  );
}

export function applyNpcGift(state: GameState, key: AffinityKey, giftId: GiftItemId): GiftResult {
  const sp = ensureStoryProgress(state);
  const currentPoints = getNpcAffinity(state, key);
  const heartsBefore = getHeartLevel(currentPoints);

  if (!canGiftNpcToday(state, key)) {
    return {
      applied: false,
      reason: 'already_gifted',
      costPaid: 0,
      heartsBefore,
      heartsAfter: heartsBefore,
      pointsAfter: currentPoints,
      delta: 0,
      reactionText: 'Hari ini kamu sudah memberi bingkisan kepadanya. Besok mampir lagi ya!',
      unlockedHeartEvent: null,
    };
  }

  const available = getAvailableGiftItems(state);
  const item = available.find((g) => g.id === giftId);
  if (!item) {
    return {
      applied: false,
      reason: 'item_unavailable',
      costPaid: 0,
      heartsBefore,
      heartsAfter: heartsBefore,
      pointsAfter: currentPoints,
      delta: 0,
      reactionText: 'Bingkisan ini belum tersedia — panen kebun atau mancing di Lahan Kiri dulu!',
      unlockedHeartEvent: null,
    };
  }

  const cost = state.testMode ? 0 : item.cost;
  if (cost > 0 && state.money < cost) {
    return {
      applied: false,
      reason: 'not_enough_money',
      costPaid: 0,
      heartsBefore,
      heartsAfter: heartsBefore,
      pointsAfter: currentPoints,
      delta: 0,
      reactionText: 'Saldo belum cukup untuk membeli bingkisan ini.',
      unlockedHeartEvent: null,
    };
  }

  if (cost > 0) state.money -= cost;
  let goldBonus = 0;
  if (giftId === 'ikan_kolam') {
    consumeAnyFreshFishForGift(state);
  } else if (giftId === 'sayur_kebun') {
    const consumed = consumeAnyGardenHarvestForGift(state);
    if (consumed.isGold) goldBonus = 5;
  } else if (giftId === 'olahan_kebun') {
    consumeAnyExpansionHarvestForGift(state);
  }

  const exactFavorite = getFavoriteGiftForNpc(key) === giftId;
  const isFavorite =
    exactFavorite ||
    (giftId === 'olahan_kebun' && (key === 'bu_dewi' || key === 'mbak_rini'));
  const baseDelta = (isFavorite ? item.baseAffinity + FAVORITE_GIFT_BONUS : item.baseAffinity) + goldBonus;
  const isBirthday = isNpcBirthdayToday(state, key);
  const delta = isBirthday ? baseDelta * 2 : baseDelta;
  const pointsAfter = addNpcAffinity(state, key, delta);
  const heartsAfter = getHeartLevel(pointsAfter);

  sp.lastGiftDayByNpc ??= {};
  sp.lastGiftDayByNpc[key] = state.day;

  if (exactFavorite) {
    sp.discoveredNpcFavorites ??= {};
    sp.discoveredNpcFavorites[key] = giftId;
  }

  let birthdayWaReply: string | undefined;
  if (isBirthday) {
    const displayName = isVillageNpc(key)
      ? getVillageNpcDisplayName(key)
      : state.rooms.find((r) => r.tenant && key.endsWith(`:${r.tenant.name.trim().toLowerCase()}`))?.tenant?.name ??
        (key.split(':').pop() ?? 'Penghuni');
    recordBirthdayMemory(state, key, displayName);
    birthdayWaReply = buildBirthdayWaReply(displayName, isVillageNpc(key), state.kosName);
  }

  const unlockedHeartEvent = isVillageNpc(key) ? pickNextHeartEvent(state, key) : null;
  const baseReaction =
    goldBonus > 0
      ? `${getGiftReactionText(key, giftId, isFavorite)} (★ Panen Kualitas Emas +5 ♥!)`
      : getGiftReactionText(key, giftId, isFavorite);

  return {
    applied: true,
    costPaid: cost,
    heartsBefore,
    heartsAfter,
    pointsAfter,
    delta,
    isFavorite,
    isBirthday,
    birthdayWaReply,
    reactionText: isBirthday
      ? `${baseReaction} 🎂 Selamat Ulang Tahun! (2× ♥ + Kartu Kenangan di Album RT 04)`
      : baseReaction,
    unlockedHeartEvent,
  };
}
