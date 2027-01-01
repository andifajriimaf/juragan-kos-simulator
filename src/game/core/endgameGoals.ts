// Target perkembangan akhir permainan (P4-21) & tujuan bermain setelah level maksimal (P4-22).
//
// P4-21: begitu seluruh fasilitas kos terbuka (semua upgrade + Laundry + 12 kamar),
// muncul target perkembangan lanjutan (kamar lengkap, rating, pelanggan, reputasi,
// koleksi) supaya pemain punya arah setelah tidak ada lagi yang bisa dibangun.
// P4-22: setelah 100 bab cerita tuntas, fase "Legenda" memberi tujuan jangka panjang
// yang bisa terus dikejar (omset, kamar mewah, cerita & Heart Event, pelanggan).
// Semua target bersifat opsional: tidak menghukum pemain yang berhenti bermain.
// Pure logic, tanpa DOM/Three.js.

import type { EndgameGoalId, EndgameGoalPhase, GameState } from '../../types.ts';
import { paths, areAllChaptersClaimed } from '../../story/legacy.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { GLOBAL_UPGRADES } from '../../data/data.ts';
import { roomEssentialsCount, HIDDEN_UPGRADE_IDS } from '../progressionRules.ts';
import { getCollectionBookSummary } from '../../story/collectionBook.ts';

export type EndgamePhase = 'locked' | EndgameGoalPhase;

export interface EndgameGoalDef {
  readonly id: EndgameGoalId;
  readonly phase: EndgameGoalPhase;
  readonly icon: string;
  readonly title: string;
  readonly desc: string;
  /** Nilai target (progress dibandingkan dengan angka ini). */
  readonly target: number;
  readonly unit: string;
  readonly rewardBaseRp: number;
  readonly costRp?: number;
  readonly rewardRating: number;
  readonly rewardReputation: number;
  readonly progress: (state: GameState) => number;
}

/** Fasilitas yang wajib sudah dibeli sebelum target akhir terbuka. */
export const FACILITY_UPGRADE_IDS = GLOBAL_UPGRADES.map((u) => u.id).filter(
  (id) => !HIDDEN_UPGRADE_IDS.includes(id)
);

export const FACILITY_TOTAL_ROOMS = 12;

function laundryServed(state: GameState): number {
  const sp = ensureStoryProgress(state);
  return Math.max(sp.laundryServedCount ?? 0, state.laundry?.todayCustomersServed ?? 0);
}

function mewahRoomCount(state: GameState): number {
  return (state.rooms ?? []).filter(
    (r) => Boolean(r.furniture?.kasur_mewah) && Boolean(r.furniture?.ac)
  ).length;
}

/** Rating dalam persepuluh (4.8★ → 48) supaya target berupa bilangan bulat. */
function ratingTenths(state: GameState): number {
  return Math.round((state.rating ?? 0) * 10);
}

export const ENDGAME_GOALS: readonly EndgameGoalDef[] = [
  // ── Fase fasilitas lengkap (P4-21) ──
  {
    id: 'fac_rooms_full',
    phase: 'facilities',
    icon: '🛏️',
    title: 'Lengkapi 12 kamar',
    desc: 'Setiap kamar punya 5 kebutuhan pokok (kasur, pendingin, meja, lemari, kloset).',
    target: FACILITY_TOTAL_ROOMS,
    unit: 'kamar',
    rewardBaseRp: 1_200_000,
    rewardRating: 0.1,
    rewardReputation: 6,
    progress: (st) => (st.rooms ?? []).filter((r) => roomEssentialsCount(r) >= 5).length,
  },
  {
    id: 'fac_rating_max',
    phase: 'facilities',
    icon: '⭐',
    title: 'Rating kos 5.0★',
    desc: 'Pertahankan pelayanan sampai rating kos menyentuh angka maksimal.',
    target: 50,
    unit: '×0.1★',
    rewardBaseRp: 1_500_000,
    rewardRating: 0.1,
    rewardReputation: 8,
    progress: ratingTenths,
  },
  {
    id: 'fac_laundry_1000',
    phase: 'facilities',
    icon: '🧺',
    title: 'Layani 1.000 pelanggan Laundry',
    desc: 'Buktikan usaha sampingan berjalan rapi, bukan cuma jadi bangunan kosong.',
    target: 1_000,
    unit: 'pelanggan',
    rewardBaseRp: 1_800_000,
    rewardRating: 0,
    rewardReputation: 10,
    progress: laundryServed,
  },
  {
    id: 'fac_reputation_95',
    phase: 'facilities',
    icon: '🏅',
    title: 'Reputasi Juragan 95',
    desc: 'Nama baikmu di RT 04 hampir sempurna di mata warga & penghuni.',
    target: 95,
    unit: 'reputasi',
    rewardBaseRp: 1_000_000,
    rewardRating: 0,
    rewardReputation: 0,
    progress: (st) => Math.round(st.reputation ?? 50),
  },
  {
    id: 'fac_album_full',
    phase: 'facilities',
    icon: '📖',
    title: 'Lengkapi Buku Koleksi RT 04',
    desc: 'Semua ikan, hasil panen, dan kenangan Heart Event tercatat di album.',
    target: 18,
    unit: 'item',
    rewardBaseRp: 2_000_000,
    rewardRating: 0.15,
    rewardReputation: 12,
    progress: (st) => getCollectionBookSummary(st).totalFound,
  },

  // ── Fase Legenda setelah level maksimal (P4-22) ──
  {
    id: 'legend_income_150',
    phase: 'post_max',
    icon: '💰',
    title: 'Omset Rp 150 juta',
    desc: 'Lewati puncak cerita: bawa kos legendaris ini menembus omset Rp 150 juta.',
    target: 150,
    unit: 'juta',
    rewardBaseRp: 3_000_000,
    rewardRating: 0.1,
    rewardReputation: 10,
    progress: (st) => Math.floor((st.totalEarned ?? 0) / 1_000_000),
  },
  {
    id: 'legend_mewah_rooms',
    phase: 'post_max',
    icon: '❄️',
    title: '12 kamar serba mewah',
    desc: 'Semua kamar memakai Kasur Mewah & AC — kos sekelas hotel butik.',
    target: FACILITY_TOTAL_ROOMS,
    unit: 'kamar',
    rewardBaseRp: 3_500_000,
    rewardRating: 0.15,
    rewardReputation: 12,
    progress: mewahRoomCount,
  },
  {
    id: 'legend_side_stories',
    phase: 'post_max',
    icon: '💬',
    title: '20 cerita pribadi penghuni',
    desc: 'Dengarkan kisah anak kos sampai tak ada lagi yang tersisa.',
    target: 20,
    unit: 'cerita',
    rewardBaseRp: 2_500_000,
    rewardRating: 0.1,
    rewardReputation: 10,
    progress: (st) => ensureStoryProgress(st).completedSideStories.length,
  },
  {
    id: 'legend_hearts',
    phase: 'post_max',
    icon: '♥',
    title: 'Buka 8 Heart Event',
    desc: 'Kedekatan sejati dengan seluruh warga & penghuni RT 04.',
    target: 8,
    unit: 'heart event',
    rewardBaseRp: 3_000_000,
    rewardRating: 0.15,
    rewardReputation: 15,
    progress: (st) => ensureStoryProgress(st).seenHeartEvents?.length ?? 0,
  },
  {
    id: 'legend_laundry_3000',
    phase: 'post_max',
    icon: '🏭',
    title: 'Layani 3.000 pelanggan Laundry',
    desc: 'Usaha sampingan yang jadi mesin uang utama kos legendaris ini.',
    target: 3_000,
    unit: 'pelanggan',
    rewardBaseRp: 4_000_000,
    rewardRating: 0,
    rewardReputation: 15,
    progress: laundryServed,
  },
  // ── B-20: target pencapaian jangka panjang setelah level maksimal ──
  {
    id: 'legend_income_500',
    phase: 'post_max',
    icon: '💎',
    title: 'Omset Rp 500 juta',
    desc: 'Bawa kos legendaris ini menembus omset setengah miliar rupiah.',
    target: 500,
    unit: 'juta',
    rewardBaseRp: 8_000_000,
    rewardRating: 0.2,
    rewardReputation: 20,
    progress: (st) => Math.floor((st.totalEarned ?? 0) / 1_000_000),
  },
  {
    id: 'legend_tenants_100',
    phase: 'post_max',
    icon: '🎓',
    title: 'Layani 100 penghuni',
    desc: 'Seratus anak kos sudah pernah menempati kamar kos legendaris ini.',
    target: 100,
    unit: 'penghuni',
    rewardBaseRp: 5_000_000,
    rewardRating: 0.1,
    rewardReputation: 15,
    progress: (st) => Math.max(0, Math.floor(st.tenantsServed ?? 0)),
  },
  {
    id: 'legend_reputation_100',
    phase: 'post_max',
    icon: '🌟',
    title: 'Reputasi Juragan 100',
    desc: 'Nama baik kos mencapai puncak di mata warga & penghuni RT 04.',
    target: 100,
    unit: 'reputasi',
    rewardBaseRp: 4_000_000,
    rewardRating: 0.15,
    rewardReputation: 0,
    progress: (st) => Math.round(st.reputation ?? 60),
  },
  {
    id: 'legend_accreditation_4',
    phase: 'post_max',
    icon: '🏅',
    title: 'Akreditasi Kos Teladan Tingkat 4',
    desc: 'Raih plakat Akreditasi Kos Teladan tertinggi dari inspeksi Pak RT Hendra.',
    target: 4,
    unit: 'tingkat',
    rewardBaseRp: 4_500_000,
    rewardRating: 0.15,
    rewardReputation: 20,
    progress: (st) => Math.max(0, Math.min(4, Math.floor(st.accreditation?.tier ?? 0))),
  },
  {
    id: 'legend_branch_2',
    phase: 'post_max',
    icon: '🏢',
    title: 'Buka Cabang Prestige ke-2',
    desc: 'Buka cabang baru lewat Prestige setelah mencapai level tertinggi.',
    target: 2,
    unit: 'cabang',
    rewardBaseRp: 10_000_000,
    rewardRating: 0.2,
    rewardReputation: 25,
    progress: (st) => Math.max(1, Math.floor(st.branchCount ?? 1)),
  },
  {
    id: 'legend_service_30', phase: 'post_max', icon: '🤝', title: '30 Hari Kos Teladan',
    desc: 'Jaga minimal 10 kamar terisi, rating ≥4,5, semua penghuni puas ≥70 dan kas tidak minus selama 30 hari berturut-turut.',
    target: 30, unit: 'hari', rewardBaseRp: 0, rewardRating: 0, rewardReputation: 5,
    progress: (st) => st.story?.endgameService?.best ?? 0,
  },
  {
    id: 'legend_community_project', phase: 'post_max', icon: '🏡', title: 'Proyek Rumah Belajar RT 04',
    desc: 'Tuntaskan 30 Hari Kos Teladan lalu sumbangkan Rp 5 juta untuk perpustakaan warga. Opsional, tanda jasa tanpa bonus uang.',
    target: 30, unit: 'hari', costRp: 5_000_000, rewardBaseRp: 0, rewardRating: 0, rewardReputation: 10,
    progress: (st) => st.story?.endgameService?.best ?? 0,
  },
];

/** Semua fasilitas (yang bisa dibeli) sudah terpasang & 12 kamar berdiri. */
export function areAllFacilitiesOpen(state: GameState): boolean {
  if ((state.rooms ?? []).length < FACILITY_TOTAL_ROOMS) return false;
  if (state.sideBusiness !== 'laundry') return false;
  return FACILITY_UPGRADE_IDS.every((id) => Boolean(state.upgrades[id]));
}

/** Semua bab cerita (1–100) sudah diklaim. */
export { areAllChaptersClaimed };

export function getEndgamePhase(state: GameState): EndgamePhase {
  if (areAllChaptersClaimed(state)) return 'post_max';
  if (areAllFacilitiesOpen(state)) return 'facilities';
  return 'locked';
}

export interface EndgameGoalStatus {
  readonly def: EndgameGoalDef;
  readonly progress: number;
  readonly done: boolean;
  readonly claimed: boolean;
  readonly percent: number;
}

export interface EndgamePlan {
  readonly phase: EndgamePhase;
  readonly headline: string;
  readonly note: string;
  readonly goals: EndgameGoalStatus[];
  /** Target berikutnya yang belum selesai (untuk petunjuk HUD). */
  readonly next: EndgameGoalStatus | null;
}

function buildStatus(state: GameState, def: EndgameGoalDef, claimed: readonly string[]): EndgameGoalStatus {
  const raw = def.progress(state);
  const progress = Math.max(0, Math.min(def.target, raw));
  return {
    def,
    progress,
    done: progress >= def.target,
    claimed: claimed.includes(def.id),
    percent: def.target > 0 ? Math.round((progress / def.target) * 100) : 0,
  };
}

/** Rencana target akhir sesuai fase permainan saat ini. */
export function getEndgamePlan(state: GameState): EndgamePlan {
  const phase = getEndgamePhase(state);
  if (phase === 'locked') {
    return {
      phase,
      headline: 'Target Akhir',
      note: 'Terbuka setelah seluruh fasilitas kos terpasang (Lantai 2, Blok B, Laundry, Fasad, Kolam, dll.).',
      goals: [],
      next: null,
    };
  }
  const claimed = ensureStoryProgress(state).claimedEndgameGoals ?? [];
  const goals = ENDGAME_GOALS.filter((g) => g.phase === phase).map((g) => buildStatus(state, g, claimed));
  const focus = phase === 'post_max' && paths.find(p => p.id === state.story?.legacyPath);
  if (focus) {
    const rank = (g: EndgameGoalStatus) => Number(!focus.goals.some(id => id === g.def.id));
    goals.sort((a, b) => rank(a) - rank(b));
  }
  const next = goals.find((g) => !g.claimed) ?? null;
  return {
    phase,
    headline: phase === 'post_max' ? 'Legenda Juragan Kos · Target Lanjutan' : 'Target Akhir · Setelah Semua Fasilitas',
    note:
      phase === 'post_max'
        ? 'Semua bab cerita sudah tuntas. Target ini tidak wajib — hanya tujuan bermain jangka panjang.'
        : 'Semua fasilitas sudah terbuka. Naikkan kualitas kos lewat target lanjutan ini (opsional).',
    goals,
    next,
  };
}

/** Label ringkas target berikutnya untuk petunjuk HUD. */
export function nextEndgameGoalLabel(state: GameState): string | null {
  const plan = getEndgamePlan(state);
  const next = plan.next;
  if (!next) return null;
  const goal = next.def;
  return `${goal.icon} ${goal.title} (${next.progress}/${goal.target} ${goal.unit}) — klaim di HP → Tugas`;
}

export interface EndgameClaimResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly goal?: EndgameGoalDef;
  readonly rewardRp: number;
  readonly costRp?: number;
  readonly ratingDelta: number;
  readonly reputation: number;
}

/** Klaim hadiah satu target akhir. Uang & reputasi langsung masuk, rating dikembalikan. */
export function claimEndgameGoal(state: GameState, id: EndgameGoalId): EndgameClaimResult {
  const plan = getEndgamePlan(state);
  const status = plan.goals.find((g) => g.def.id === id);
  const empty: EndgameClaimResult = { ok: false, rewardRp: 0, ratingDelta: 0, reputation: 0 };
  if (plan.phase === 'locked') {
    return { ...empty, reason: 'Target akhir belum terbuka — lengkapi seluruh fasilitas kos dulu.' };
  }
  if (!status) {
    return { ...empty, reason: 'Target ini bukan bagian dari fase permainan sekarang.' };
  }
  if (status.claimed) {
    return { ...empty, reason: 'Hadiah target ini sudah diklaim.' };
  }
  if (!status.done) {
    return {
      ...empty,
      reason: `Belum selesai (${status.progress}/${status.def.target} ${status.def.unit}).`,
    };
  }

  const cost = status.def.costRp ?? 0;
  if (cost > 0 && (!Number.isFinite(state.money) || state.money < cost)) {
    return { ...empty, reason: 'Kas belum cukup untuk mendanai proyek ini.' };
  }
  const sp = ensureStoryProgress(state);
  sp.claimedEndgameGoals ??= [];
  sp.claimedEndgameGoals.push(id);

  const def = status.def;
  state.money = (state.money ?? 0) + def.rewardBaseRp - cost;
  state.totalEarned = (state.totalEarned ?? 0) + def.rewardBaseRp;
  if (def.rewardReputation > 0) {
    state.reputation = Math.min(100, Math.round(state.reputation ?? 50) + def.rewardReputation);
  }

  return {
    ok: true,
    goal: def,
    rewardRp: def.rewardBaseRp,
    costRp: cost,
    ratingDelta: def.rewardRating,
    reputation: def.rewardReputation,
  };
}
