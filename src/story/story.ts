import { matchesStyle } from '../game/economy/roomStyle.ts';
import type { GameState, NamedArcId, StoryProgress, TenantData } from '../types';
import { ECONOMY_CONFIG } from '../data/economyConfig.ts';
import {
  EARLY_MASTER_BEATS,
  LATE_MASTER_BEATS,
} from './masterBeats.ts';
import { masterNarratives } from './masterNarratives.ts';
import { TRAIT_LABELS } from './traits.ts';
import { CHARACTER_ARCS } from './arcs.ts';
import { CORE_LEVELS, EXPANSION_LEVELS } from './coreLevels.ts';
import { withChapterRewardFloor } from '../game/core/chapterDifficulty.ts';
import { countYardDecorAndPlants } from '../game/core/shopPurchaseProgress.ts';

export interface StoryMission {
  id: string;
  label: string;
  progressText: (state: GameState) => string;
  isDone: (state: GameState) => boolean;
}

export interface StoryChapter {
  id: number;
  title: string;
  narrative: string;
  objectiveLabel: string;
  rewardMoney: number;
  rewardRating: number;
  missions: StoryMission[];
  isComplete: (state: GameState) => boolean;
}

export interface SideStoryDef {
  id: string;
  title: string;
  triggerRoles?: string[]; // optional filter on archetypeLabel
  requiresCompleted?: string; // optional prerequisite side-story ID for multi-part story arcs!
  requiresChoice?: 'A' | 'B';
  /** C-29: minimal hari tinggal agar cerita pribadi penghuni lama terbuka (default 0). */
  minDaysStayed?: number;
  intro: (tenantName: string, roomId: number) => string;
  optionA: {
    label: string;
    sublabel: string;
    cost?: number;
    rewardMoney?: number;
    rewardRating: number;
    outcome: (tenantName: string) => string;
  };
  optionB: {
    label: string;
    sublabel: string;
    rewardMoney?: number;
    rewardRating: number;
    outcome: (tenantName: string) => string;
  };
}

export function ensureStoryProgress(state: GameState): StoryProgress {
  if (!state.story) {
    state.story = {
      prologueSeen: false,
      claimedChapters: [],
      completedSideStories: [],
      complaintsResolvedCount: 0,
      rentsCollectedCount: 0,
      completedCharacterArcs: [],
      failedCharacterArcs: [],
      spawnedNamedTenants: [],
      completedDilemmas: [],
      seenWeeklyEvents: [],
    };
  }
  state.story.completedCharacterArcs ??= [];
  state.story.failedCharacterArcs ??= [];
  state.story.spawnedNamedTenants ??= [];
  state.story.completedDilemmas ??= [];
  state.story.seenWeeklyEvents ??= [];
  state.story.seenEndings ??= [];
  state.story.tenantRoster ??= {};
  state.story.alumni ??= [];
  state.story.missionDoneLatch ??= [];
  state.story.claimedEndgameGoals ??= [];
  state.story.recentDramaKinds ??= [];
  state.story.tenantDecisionLog ??= [];
  return state.story;
}

export const MAX_STORY_LEVEL = 100;

export function makeChapter(def: Omit<StoryChapter, 'isComplete'>): StoryChapter {
  return {
    ...def,
    isComplete: (st) => def.missions.every((m) => m.isDone(st)),
  };
}

// CORE_LEVELS (Level 1–15) beserta helper hasAnyRenovation sudah dipindah ke
// `./coreLevels.ts`. Isinya tidak diubah, hanya pindah file.

// Beat Master Level 16–100 (judul tier, narasi, EARLY_MASTER_BEATS & LATE_MASTER_BEATS)
// sudah dipindah ke `./masterBeats.ts`.

function addMoneyMissions(level: number, objective: string, out: StoryMission[]): void {
  const omsetMatch = objective.match(/omset\s+Rp\s*(\d+(?:[.,]\d+)?)\s*juta/i);
  if (omsetMatch) {
    const jt = Number(omsetMatch[1].replace(',', '.'));
    const target = Math.round(jt * 1_000_000);
    out.push({
      id: `l${level}_income`,
      label: `Capai total omset Rp ${jt} juta`,
      progressText: (st) => `${Math.min(jt, st.totalEarned / 1_000_000).toFixed(1)}/${jt}jt`,
      isDone: (st) => st.totalEarned >= target,
    });
  }

  const cashMatch = objective.match(/dana\s+Rp\s*(\d+(?:[.,]\d+)?)\s*juta/i);
  if (cashMatch) {
    const jt = Number(cashMatch[1].replace(',', '.'));
    const target = Math.round(jt * 1_000_000);
    out.push({
      id: `l${level}_cash`,
      label: `Siapkan saldo kas Rp ${jt} juta`,
      progressText: (st) => `${Math.min(jt, Math.max(0, st.money) / 1_000_000).toFixed(1)}/${jt}jt`,
      isDone: (st) => st.money >= target,
    });
  }

  const ratingMatch = objective.match(/Rating\s+(\d+(?:[.,]\d+)?)/i);
  if (ratingMatch) {
    const targetRating = Number(ratingMatch[1].replace(',', '.'));
    out.push({
      id: `l${level}_rating`,
      label: `Capai Rating kos minimal ${targetRating.toFixed(1)}★`,
      progressText: (st) => `${Math.min(targetRating, st.rating).toFixed(1)}/${targetRating.toFixed(1)}★`,
      isDone: (st) => Number(st.rating.toFixed(1)) >= targetRating,
    });
  }
}

function addFacilityMissions(level: number, objective: string, lower: string, out: StoryMission[]): void {
  const decorMatch = objective.match(/(\d+)\s+dekor/i);
  const decorCount = decorMatch ? Number(decorMatch[1]) : lower.includes('dekor halaman') ? 1 : 0;
  if (decorCount > 0) {
    const getDecor = (st: GameState) => countYardDecorAndPlants(st);
    out.push({
      id: `l${level}_decor`,
      label: `Beli/pasang minimal ${decorCount} dekor/tanaman halaman (HP → Renovasi → Taman & Hiasan atau Pasar RT 04 → Toko Cat, Dekor & Material)`,
      progressText: (st) => `${Math.min(decorCount, getDecor(st))}/${decorCount}`,
      isDone: (st) => getDecor(st) >= decorCount,
    });
  }

  if (lower.includes('rapikan fasad')) {
    const isDone = (st: GameState) =>
      Boolean(
        st.bannerInstalled ||
          (st.exteriorPaint && st.exteriorPaint !== 'default') ||
          (st.kosTheme && st.kosTheme !== 'klasik') ||
          st.upgrades.fasad_mewah
      );
    out.push({
      id: `l${level}_facade`,
      label: 'Rapikan fasad depan (pasang spanduk pagar / cat luar / Tema Kos / Fasad Mewah di HP → Renovasi atau Pasar RT 04 → Toko Cat, Dekor & Material)',
      progressText: (st) => (isDone(st) ? '1/1' : '0/1'),
      isDone,
    });
  }

  if (lower.includes('fasad mewah')) {
    const isDone = (st: GameState) => Boolean(st.upgrades.fasad_mewah);
    out.push({
      id: `l${level}_fasad_mewah`,
      label: 'Pasang upgrade Fasad Mewah kos (HP → Renovasi → Cat & Fasad atau Pasar RT 04 → Toko Cat, Dekor & Material)',
      progressText: (st) => (isDone(st) ? '1/1' : '0/1'),
      isDone,
    });
  }

  const sharedFacMatch = objective.match(/(\d+)\s+fasilitas\s+bersama/i);
  if (sharedFacMatch) {
    const count = Number(sharedFacMatch[1]);
    const sharedKeys = [
      'rak_sepatu',
      'dispenser_bersama',
      'jemuran_bersama',
      'wifi_pro',
      'cctv_gerbang',
      'talang_air',
      'mcb_baru',
      'taman_mewah',
      'kolam_mewah',
      'laundry_mewah',
    ] as const;
    const getSharedCount = (st: GameState) =>
      sharedKeys.filter((k) => Boolean(st.upgrades[k])).length;
    out.push({
      id: `l${level}_shared_facilities`,
      label: `Pasang minimal ${count} fasilitas bersama (HP → Renovasi → Fasilitas atau Pasar RT 04 → Toko Elektronik / Toko Cat, Dekor & Material)`,
      progressText: (st) => `${Math.min(count, getSharedCount(st))}/${count}`,
      isDone: (st) => getSharedCount(st) >= count,
    });
  }

  if (lower.includes('bersihkan')) {
    out.push({
      id: `l${level}_clean`,
      label: 'Bersihkan semua sampah di kosan (dekati & klik tumpukan sampah)',
      progressText: (st) => {
        const active = st.trashSpots.filter((s) => s.active).length;
        return active === 0 ? 'Bersih' : `Sisa ${active}`;
      },
      isDone: (st) => st.trashSpots.filter((s) => s.active).length === 0,
    });
  }
}

function addSocialMissions(level: number, objective: string, lower: string, out: StoryMission[]): void {
  const satMatch = objective.match(/kepuasan(?:\s+rata-rata)?\s+(\d+)%/i);
  if (satMatch) {
    const pct = Number(satMatch[1]);
    const avgSat = (st: GameState) => {
      const occ = st.rooms.filter((r) => r.tenant !== null);
      if (occ.length === 0) return 0;
      return Math.round(occ.reduce((s, r) => s + (r.tenant!.satisfaction ?? 74), 0) / occ.length);
    };
    out.push({
      id: `l${level}_satisfaction`,
      label: `Jaga kepuasan rata-rata penghuni ≥ ${pct}%`,
      progressText: (st) => `${avgSat(st)}%/${pct}%`,
      isDone: (st) => avgSat(st) >= pct,
    });
  }

  const alumniMatch = objective.match(/(\d+)\s+alumni/i);
  if (alumniMatch) {
    const count = Number(alumniMatch[1]);
    out.push({
      id: `l${level}_alumni`,
      label: `Miliki minimal ${count} alumni kos`,
      progressText: (st) => `${Math.min(count, ensureStoryProgress(st).alumni?.length ?? 0)}/${count}`,
      isDone: (st) => (ensureStoryProgress(st).alumni?.length ?? 0) >= count,
    });
  }

  if (lower.includes('rekrut penjaga kos')) {
    const isDone = (st: GameState) => Boolean(st.staffHired);
    out.push({
      id: `l${level}_guard_staff`,
      label: 'Rekrut penjaga kos Kang Ujang (HP → Staf Kos)',
      progressText: (st) => (st.staffHired ? '1/1' : '0/1'),
      isDone,
    });
  } else if (lower.includes('rekrut staf')) {
    const isDone = (st: GameState) => Boolean(st.staffHired && st.laundryStaffHired);
    out.push({
      id: `l${level}_staff`,
      label: 'Rekrut kedua staf — Kang Ujang & Mbak Rini (HP → Staf Kos)',
      progressText: (st) => `${(st.staffHired ? 1 : 0) + (st.laundryStaffHired ? 1 : 0)}/2`,
      isDone,
    });
  }

  const reputationMatch = objective.match(/reputasi\s+(\d+)/i);
  if (reputationMatch) {
    const targetRep = Number(reputationMatch[1]);
    out.push({
      id: `l${level}_reputation`,
      label: `Capai Reputasi Juragan minimal ${targetRep}`,
      progressText: (st) => `${Math.min(targetRep, Math.round(st.reputation ?? 50))}/${targetRep}`,
      isDone: (st) => Math.round(st.reputation ?? 50) >= targetRep,
    });
  }

  const harvestMatch = objective.match(/panen\s+(\d+)\s+sayur/i);
  if (harvestMatch) {
    const count = Number(harvestMatch[1]);
    out.push({
      id: `l${level}_harvest`,
      label: `Panen total ${count} sayur di Kebun Juragan di belakang kos`,
      progressText: (st) => `${Math.min(count, st.leftLotGarden?.totalHarvested ?? 0)}/${count}`,
      isDone: (st) => (st.leftLotGarden?.totalHarvested ?? 0) >= count,
    });
  }

  const fishingMatch = objective.match(/pancing\s+(\d+)\s+ikan/i);
  if (fishingMatch) {
    const count = Number(fishingMatch[1]);
    out.push({
      id: `l${level}_fishing`,
      label: `Pancing total ${count} ikan di Danau`,
      progressText: (st) => `${Math.min(count, st.leftLotFishing?.totalCaught ?? 0)}/${count}`,
      isDone: (st) => (st.leftLotFishing?.totalCaught ?? 0) >= count,
    });
  }

  const shippingMatch = objective.match(/setor\s+(\d+)(?:\s+hasil)?\s+ke\s+kotak\s+kirim/i);
  if (shippingMatch) {
    const count = Number(shippingMatch[1]);
    out.push({
      id: `l${level}_shipping`,
      label: `Setor total ${count} hasil panen/mancing ke Kotak Kirim di area Kebun & Danau`,
      progressText: (st) => `${Math.min(count, st.leftLotShippingBin?.totalShippedCount ?? 0)}/${count}`,
      isDone: (st) => (st.leftLotShippingBin?.totalShippedCount ?? 0) >= count,
    });
  }

  const giftMatch = objective.match(/beri\s+(\d+)\s+bingkisan/i);
  if (giftMatch) {
    const count = Number(giftMatch[1]);
    const getGifted = (st: GameState) => Object.keys(ensureStoryProgress(st).lastGiftDayByNpc ?? {}).length;
    out.push({
      id: `l${level}_gifts`,
      label: `Beri bingkisan ke minimal ${count} warga/penghuni RT 04`,
      progressText: (st) => `${Math.min(count, getGifted(st))}/${count}`,
      isDone: (st) => getGifted(st) >= count,
    });
  }

  const heartMatch = objective.match(/buka\s+(\d+)\s+heart\s+event/i);
  if (heartMatch) {
    const count = Number(heartMatch[1]);
    out.push({
      id: `l${level}_hearts`,
      label: `Buka minimal ${count} Heart Event kedekatan warga/penghuni`,
      progressText: (st) => `${Math.min(count, ensureStoryProgress(st).seenHeartEvents?.length ?? 0)}/${count}`,
      isDone: (st) => (ensureStoryProgress(st).seenHeartEvents?.length ?? 0) >= count,
    });
  }

  const festivalMatch = objective.match(/ikuti\s+(\d+)\s+festival\s+musiman/i);
  if (festivalMatch) {
    const count = Number(festivalMatch[1]);
    out.push({
      id: `l${level}_festivals`,
      label: `Ikuti minimal ${count} Festival Musiman RT 04`,
      progressText: (st) => `${Math.min(count, ensureStoryProgress(st).seenSeasonalFestivals?.length ?? 0)}/${count}`,
      isDone: (st) => (ensureStoryProgress(st).seenSeasonalFestivals?.length ?? 0) >= count,
    });
  }

  const servedMatch = objective.match(/(\d+)\s+pelanggan/i);
  if (servedMatch) {
    const count = Number(servedMatch[1]);
    const getServed = (st: GameState) => {
      const sp = ensureStoryProgress(st);
      const laundryTotal = Math.max(sp.laundryServedCount ?? 0, st.laundry?.todayCustomersServed ?? 0);
      return (sp.warungServedCount ?? 0) + laundryTotal;
    };
    out.push({
      id: `l${level}_served`,
      label: `Layani total ${count} pelanggan Laundry`,
      progressText: (st) => `${Math.min(count, getServed(st))}/${count}`,
      isDone: (st) => getServed(st) >= count,
    });
  }

  const complaintMatch = objective.match(/(\d+)\s+(?:perbaikan|keluhan)/i);
  if (complaintMatch) {
    const count = Number(complaintMatch[1]);
    out.push({
      id: `l${level}_complaints`,
      label: `Selesaikan total ${count} keluhan/perbaikan`,
      progressText: (st) => `${Math.min(count, ensureStoryProgress(st).complaintsResolvedCount)}/${count}`,
      isDone: (st) => ensureStoryProgress(st).complaintsResolvedCount >= count,
    });
  }

  const communityMatch = objective.match(/selesaikan\s+(\d+)\s+kegiatan\s+warga/i);
  if (communityMatch) {
    const count = Number(communityMatch[1]);
    const getCommunity = (st: GameState) => {
      const sp = ensureStoryProgress(st);
      return (sp.passersbyGreetedCount ?? 0) + (sp.communityEventsDone ?? 0);
    };
    out.push({
      id: `l${level}_community`,
      label: `Sapa warga / ikut kerja bakti total ${count}×`,
      progressText: (st) => `${Math.min(count, getCommunity(st))}/${count}`,
      isDone: (st) => getCommunity(st) >= count,
    });
  } else {
    const greetMatch = objective.match(/sapa\s+(\d+)\s+warga/i);
    if (greetMatch) {
      const count = Number(greetMatch[1]);
      out.push({
        id: `l${level}_greet`,
        label: `Sapa/bantu total ${count} warga sekitar`,
        progressText: (st) => `${Math.min(count, ensureStoryProgress(st).passersbyGreetedCount ?? 0)}/${count}`,
        isDone: (st) => (ensureStoryProgress(st).passersbyGreetedCount ?? 0) >= count,
      });
    }
  }

  const refillMatch = objective.match(/isi\s+ulang\s+(\d+)\s+kamar/i);
  if (refillMatch) {
    const extra = Number(refillMatch[1]);
    const targetServed = 12 + extra;
    out.push({
      id: `l${level}_refill`,
      label: `Isi ulang kamar (total ${targetServed} penghuni dilayani)`,
      progressText: (st) => `${Math.min(targetServed, st.tenantsServed)}/${targetServed}`,
      isDone: (st) => st.tenantsServed >= targetServed,
    });
  } else {
    const tenantMatch = objective.match(/(?:minimal\s+|isi\s+|pertahankan\s+|&\s*)(\d+)\s+(?:penghuni|kamar)/i);
    if (tenantMatch) {
      const count = Math.min(12, Number(tenantMatch[1]));
      // Objective bisa berarti "isi kamar kosong" atau "pertahankan penghuni" — misinya
      // "minimal N kamar terisi", jadi tetap masuk akal untuk dua-duanya.
      out.push({
        id: `l${level}_tenants`,
        label: `Pastikan minimal ${count} kamar terisi penghuni`,
        progressText: (st) => `${Math.min(count, st.rooms.filter((r) => r.tenant !== null).length)}/${count}`,
        isDone: (st) => st.rooms.filter((r) => r.tenant !== null).length >= count,
      });
    } else {
      const prospectMatch = objective.match(/(?:sambut|layani)\s+(\d+)\s+(?:calon\s+)?penghuni/i);
      if (prospectMatch) {
        const count = Number(prospectMatch[1]);
        out.push({
          id: `l${level}_prospects`,
          label: `Terima/layani total ${count} penghuni di kos`,
          progressText: (st) => `${Math.min(count, st.tenantsServed)}/${count}`,
          isDone: (st) => st.tenantsServed >= count,
        });
      }
    }
  }
}

export function buildBeatMissions(level: number, objective: string): StoryMission[] {
  const out: StoryMission[] = [];
  const lower = objective.toLowerCase();

  addMoneyMissions(level, objective, out);
  addFacilityMissions(level, objective, lower, out);
  addSocialMissions(level, objective, lower, out);
  return out;
}

function buildMasterLevel(level: number): StoryChapter {
  const step = Math.max(1, level - CORE_LEVELS.length);
  const beat = EARLY_MASTER_BEATS[level] ?? LATE_MASTER_BEATS[level];
  const [name, narrative] = beat ? [beat.title, beat.narrative] : masterNarratives[level]!;
  const title = `Level ${level}: ${name}`;

  // Smooth monotonic income curve: Lv.16..40 (Rp 6jt -> 38jt), Lv.41..80 (Rp 40jt -> 85jt), Lv.81..100 (Rp 86jt -> 100jt)
  const targetIncome =
    level <= 40
      ? Math.round(6 + ((level - 16) / 24) * 32) * 1_000_000
      : level <= 80
        ? Math.round(40 + ((level - 41) / 39) * 44) * 1_000_000
        : Math.round(85 + ((level - 80) / 20) * 15) * 1_000_000;
  const lateStep = Math.max(0, level - 40);
  const targetGreets = 16 + Math.floor(lateStep * 1.6);
  const targetServed = 40 + Math.floor(lateStep * 2.2);
  const targetComplaints = 8 + Math.ceil(lateStep * 0.45);
  const targetDays = 24 + Math.floor(lateStep * 1.8);
  const maxCapacityForLevel = level < 20 ? 6 : level < 40 ? 9 : 12;
  const targetTenants = Math.min(maxCapacityForLevel, level < 40 ? 8 : 10 + Math.floor(lateStep / 20));
  const targetHarvest = Math.min(40, 12 + Math.floor(lateStep * 0.48));
  const targetFish = Math.min(24, 6 + Math.floor(lateStep * 0.3));
  const targetShipped = Math.min(30, 8 + Math.floor(lateStep * 0.38));
  const targetReputation = Math.min(92, 74 + Math.floor(lateStep * 0.3));
  const targetHearts = Math.min(6, 2 + Math.floor(lateStep / 14));
  const targetFestivals = Math.min(4, 2 + Math.floor(lateStep / 24));

  const mIncome: StoryMission = {
    id: `l${level}_income`,
    label: `Capai total omset Rp ${(targetIncome / 1_000_000).toFixed(1).replace('.0', '')} juta`,
    progressText: (st) =>
      `${Math.min(targetIncome / 1_000_000, st.totalEarned / 1_000_000).toFixed(1)}/${(targetIncome / 1_000_000).toFixed(1)}jt`,
    isDone: (st) => st.totalEarned >= targetIncome,
  };
  const mHarvest: StoryMission = {
    id: `l${level}_harvest`,
    label: `Panen total ${targetHarvest} sayur di Kebun Juragan di belakang kos`,
    progressText: (st) => `${Math.min(targetHarvest, st.leftLotGarden?.totalHarvested ?? 0)}/${targetHarvest}`,
    isDone: (st) => (st.leftLotGarden?.totalHarvested ?? 0) >= targetHarvest,
  };
  const mFish: StoryMission = {
    id: `l${level}_fishing`,
    label: `Pancing total ${targetFish} ikan di Danau`,
    progressText: (st) => `${Math.min(targetFish, st.leftLotFishing?.totalCaught ?? 0)}/${targetFish}`,
    isDone: (st) => (st.leftLotFishing?.totalCaught ?? 0) >= targetFish,
  };
  const mShip: StoryMission = {
    id: `l${level}_shipping`,
    label: `Setor total ${targetShipped} hasil panen/mancing ke Kotak Kirim`,
    progressText: (st) => `${Math.min(targetShipped, st.leftLotShippingBin?.totalShippedCount ?? 0)}/${targetShipped}`,
    isDone: (st) => (st.leftLotShippingBin?.totalShippedCount ?? 0) >= targetShipped,
  };
  const mReputation: StoryMission = {
    id: `l${level}_reputation`,
    label: `Capai Reputasi Juragan minimal ${targetReputation}`,
    progressText: (st) => `${Math.min(targetReputation, Math.round(st.reputation ?? 50))}/${targetReputation}`,
    isDone: (st) => Math.round(st.reputation ?? 50) >= targetReputation,
  };
  const mHearts: StoryMission = {
    id: `l${level}_hearts`,
    label: `Buka minimal ${targetHearts} Heart Event kedekatan warga/penghuni`,
    progressText: (st) => `${Math.min(targetHearts, ensureStoryProgress(st).seenHeartEvents?.length ?? 0)}/${targetHearts}`,
    isDone: (st) => (ensureStoryProgress(st).seenHeartEvents?.length ?? 0) >= targetHearts,
  };
  const mFestivals: StoryMission = {
    id: `l${level}_festivals`,
    label: `Ikuti minimal ${targetFestivals} Festival Musiman RT 04`,
    progressText: (st) => `${Math.min(targetFestivals, ensureStoryProgress(st).seenSeasonalFestivals?.length ?? 0)}/${targetFestivals}`,
    isDone: (st) => (ensureStoryProgress(st).seenSeasonalFestivals?.length ?? 0) >= targetFestivals,
  };
  const mGreet: StoryMission = {
    id: `l${level}_greet`,
    label: `Sapa total ${targetGreets} warga yang lewat di depan kos`,
    progressText: (st) => `${Math.min(targetGreets, ensureStoryProgress(st).passersbyGreetedCount ?? 0)}/${targetGreets}`,
    isDone: (st) => (ensureStoryProgress(st).passersbyGreetedCount ?? 0) >= targetGreets,
  };
  const mServed: StoryMission = {
    id: `l${level}_served`,
    label: `Layani total ${targetServed} pelanggan Laundry`,
    progressText: (st) => {
      const sp = ensureStoryProgress(st);
      const served =
        (sp.warungServedCount ?? 0) +
        Math.max(sp.laundryServedCount ?? 0, st.laundry?.todayCustomersServed ?? 0);
      return `${Math.min(targetServed, served)}/${targetServed}`;
    },
    isDone: (st) => {
      const sp = ensureStoryProgress(st);
      const served =
        (sp.warungServedCount ?? 0) +
        Math.max(sp.laundryServedCount ?? 0, st.laundry?.todayCustomersServed ?? 0);
      return served >= targetServed;
    },
  };
  const mComplaints: StoryMission = {
    id: `l${level}_complaints`,
    label: `Selesaikan total ${targetComplaints} keluhan/perbaikan`,
    progressText: (st) => `${Math.min(targetComplaints, ensureStoryProgress(st).complaintsResolvedCount)}/${targetComplaints}`,
    isDone: (st) => ensureStoryProgress(st).complaintsResolvedCount >= targetComplaints,
  };
  const mTenants: StoryMission = {
    id: `l${level}_tenants`,
    label: `Pertahankan minimal ${targetTenants} penghuni aktif`,
    progressText: (st) => `${Math.min(targetTenants, st.rooms.filter((r) => r.tenant !== null).length)}/${targetTenants}`,
    isDone: (st) => st.rooms.filter((r) => r.tenant !== null).length >= targetTenants,
  };
  const mDays: StoryMission = {
    id: `l${level}_days`,
    label: `Kelola kosan hingga Hari ke-${targetDays}`,
    progressText: (st) => `Hari ${Math.min(targetDays, st.day)}/${targetDays}`,
    isDone: (st) => st.day >= targetDays,
  };

  // Variasi rotasi 6 pola untuk Master Level 41–100 (ekonomi, kebun, mancing, Kotak Kirim, reputasi, Heart Event, Festival)
  const variedMissions: StoryMission[] = (() => {
    switch (level % 6) {
      case 0:
        return [mIncome, mHarvest, mTenants];
      case 1:
        return [mFish, mReputation, mGreet];
      case 2:
        return [mIncome, mShip, mServed];
      case 3:
        return [mHearts, mComplaints, mDays];
      case 4:
        return [mIncome, mFestivals, mTenants];
      default:
        return [mHarvest, mFish, mReputation];
    }
  })();

  const beatMissions = beat ? buildBeatMissions(level, beat.objective) : [];
  const cycle = Math.floor((level - 41) / 6);
  const menus = level >= 41 && cycle % 2 === 0;
  const alternate = level < 41 ? undefined : menus
    ? (variedMissions.includes(mHarvest) ? mHarvest : mFish)
    : (variedMissions.includes(mTenants) ? mTenants : mReputation);
  const skillTarget = (menus ? 4 : 5) + Math.floor(cycle / 2);
  // Alternate routes only for rotating objectives. Retain the original IDs for saved progress.
  const missions = beatMissions.length > 0 ? beatMissions : variedMissions.map((mission) => {
    if (mission === alternate) {
      const target = skillTarget;
      const count = (st: GameState) => menus ? (st.cookedRecipes?.length ?? 0) :
        st.rooms.filter(r => r.tenant && (r.tenant.satisfaction ?? 0) >= 85).length;
      return {
        ...mission,
        label: mission.label + ' atau ' + (menus ? `masak ${target} resep berbeda di rumah` :
          `jaga kepuasan ${target} penghuni minimal 85%`),
        progressText: (st: GameState) => mission.progressText(st) + ' atau ' + Math.min(target, count(st)) + '/' + target,
        isDone: (st: GameState) => mission.isDone(st) || count(st) >= target,
      };
    }
    if (mission !== mDays && mission !== mServed && mission !== mGreet && mission !== mShip) return mission;
    const cooking = mission === mDays || mission === mShip;
    const target = cooking ? 2 + Math.floor(lateStep / 5) : 2 + Math.floor(lateStep / 10);
    const count = (st: GameState) => cooking ? st.warungSpecialCount ?? 0 :
      st.rooms.filter(matchesStyle).length;
    return {
      ...mission,
      label: mission.label + (cooking ? ' atau suplai ' + target + ' menu harian Bu Dewi' :
        ' atau sesuaikan konsep ' + target + ' kamar dengan penghuni'),
      progressText: (st: GameState) => mission.progressText(st) + ' atau ' + Math.min(target, count(st)) + '/' + target,
      isDone: (st: GameState) => mission.isDone(st) || count(st) >= target,
    };
  });

  const summaries = [
    `Omzet Rp ${targetIncome / 1_000_000} juta · ${targetHarvest} panen · ${targetTenants} penghuni`,
    `${targetFish} ikan · reputasi ${targetReputation} · sapa warga atau sesuaikan kamar`,
    `Omzet Rp ${targetIncome / 1_000_000} juta · kiriman atau menu · laundry atau konsep kamar`,
    `${targetHearts} Heart Event · ${targetComplaints} perbaikan · hari ke-${targetDays} atau menu Bu Dewi`,
    `Omzet Rp ${targetIncome / 1_000_000} juta · ${targetFestivals} festival · ${targetTenants} penghuni`,
    `${targetHarvest} panen · ${targetFish} ikan · reputasi ${targetReputation}`,
  ];
  if (alternate && variedMissions.includes(alternate)) {
    const before = alternate === mFish ? `${targetFish} ikan` : alternate === mHarvest ? `${targetHarvest} panen`
      : alternate === mTenants ? `${targetTenants} penghuni` : `reputasi ${targetReputation}`;
    const option = menus ? `${skillTarget} resep` : `${skillTarget} puas`;
    summaries[level % 6] = summaries[level % 6].replace(before, before + ' atau ' + option);
  }
  const rewardMoney = 300_000 + Math.min(2_500_000, step * 50_000);
  return makeChapter({
    id: level,
    title,
    narrative,
    objectiveLabel: beat?.objective ?? summaries[level % 6],
    rewardMoney,
    rewardRating: 0.1,
    missions,
  });
}

export const STORY_CHAPTERS: StoryChapter[] = [
  ...CORE_LEVELS,
  ...Array.from({ length: MAX_STORY_LEVEL - CORE_LEVELS.length }, (_, idx) =>
    buildMasterLevel(CORE_LEVELS.length + 1 + idx)
  ),
]
  .map((ch) => EXPANSION_LEVELS[ch.id] ?? ch)
  // P4-19: hadiah bab tidak boleh jauh lebih kecil dari biaya wajib misinya.
  .map((ch) => withChapterRewardFloor(ch));

export function getActiveChapter(state: GameState): StoryChapter | null {
  const sp = ensureStoryProgress(state);
  return STORY_CHAPTERS.find((c) => !sp.claimedChapters.includes(c.id)) ?? null;
}

export function getCurrentPlayerLevel(state: GameState): number {
  const active = getActiveChapter(state);
  return active ? active.id : MAX_STORY_LEVEL;
}

// TENANT_SIDE_STORIES sudah dipindah ke `./sideStories.ts`.

// StoryMilestoneDef & STORY_MILESTONES sudah dipindah ke `./milestones.ts`.

// getDailyVillageGossip sudah dipindah ke `./gossip.ts`.


// AchievementDef & ACHIEVEMENTS sudah dipindah ke `./achievements.ts`.


export function getRivalStats(state: GameState) {
  const playerOccupied = state.rooms.filter((r) => r.tenant !== null).length;
  const activeChapter = getCurrentPlayerLevel(state);
  const kosMelatiActive = activeChapter >= ECONOMY_CONFIG.kosMelati.startChapter || state.day >= 4;
  const reputation = Math.max(0, Math.min(100, state.reputation ?? 60));
  const competing = state.day >= 8 && !state.story?.kosMelatiBought;
  const strongPlayer = competing && state.rating >= 4 && playerOccupied >= 2;
  const rivalRating = Math.min(
    ECONOMY_CONFIG.kosMelati.ratingMax,
    +(ECONOMY_CONFIG.kosMelati.ratingStart + Math.min(state.day, 22) * 0.045 + (strongPlayer ? 0.15 : 0)).toFixed(2)
  );
  const rivalOccupied = Math.max(1, Math.min(6, 2 + Math.floor(state.day / 4) + (competing && reputation < 40 ? 1 : competing && reputation >= 80 ? -1 : 0)));
  const rivalRent = Math.round(ECONOMY_CONFIG.kosMelati.baseCheapRent * (strongPlayer ? 0.95 : 1));
  const rivalScore = Math.round(rivalRating * 20 + rivalOccupied * 12);
  const playerScore = Math.round(
    state.rating * 20 +
      playerOccupied * 12 +
      (state.upgrades.lantai_2 ? 10 : 0) +
      (state.upgrades.lahan_baru ? 15 : 0) +
      ((state.story?.completedCharacterArcs?.length ?? 0) * 6)
  );
  const bought = Boolean(state.story?.kosMelatiBought);
  const defeated = bought || Boolean(state.story?.kosMelatiDefeated) || (kosMelatiActive && playerScore > rivalScore && state.rating >= rivalRating);
  return {
    rivalName: 'Bu Melati & Juragan Somad',
    rivalKosName: 'Kos Melati (Seberang)',
    kosMelatiActive,
    rivalRent,
    rivalRating,
    rivalOccupied,
    rivalScore,
    playerOccupied,
    playerScore,
    bought,
    defeated,
    isWinning: bought || playerScore >= rivalScore,
  };
}

// TRAIT_LABELS sudah dipindah ke `./traits.ts`.

// CHARACTER_ARCS (tokoh bernama + arc 3 langkah) sudah dipindah ke `./arcs.ts`.
const NAMED_ARC_PRESETS: Record<
    NamedArcId,
    {
      gender: 'male' | 'female';
      archetype: TenantData['archetype'];
      bio: string;
      wishSummary: string;
      preferredFurniture: TenantData['preferredFurniture'];
      excuse: string;
      shirtColor: number;
      pantsColor: number;
      skinColor: number;
      hairColor: number;
      hasHijab: boolean;
      hasCap: boolean;
      needsAC: boolean;
      wifiSensitive: boolean;
      messiness: number;
    }
  > = {
    dimas: {
      gender: 'male',
      archetype: 'mahasiswa',
      bio: 'Mahasiswa semester akhir pejuang skripsi. Ramah, rajin, tapi kadang kiriman dari kampung agak telat.',
      wishSummary: 'Butuh kamar tenang buat nugas skripsi (Meja Belajar sangat membantu!)',
      preferredFurniture: ['kasur', 'meja'],
      excuse: 'Kiriman dari orang tua telat 2 hari Juragan, lagi kebut revisi skripsi...',
      shirtColor: 0x3b82f6,
      pantsColor: 0x1e293b,
      skinColor: 0xe6b89c,
      hairColor: 0x1c1917,
      hasHijab: false,
      hasCap: false,
      needsAC: false,
      wifiSensitive: true,
      messiness: 0.25,
    },
    sari: {
      gender: 'female',
      archetype: 'karyawan',
      bio: 'Karyawati kantoran yang super rapi dan disiplin. Butuh kamar hening dan nyaman untuk istirahat & meeting.',
      wishSummary: 'Cari kamar rapi, tenang, dan kalau bisa ada AC / Kipas',
      preferredFurniture: ['kasur', 'lemari', 'kipas'],
      excuse: 'Payroll kantor lagi mundur sehari Juragan, besok pasti langsung transfer.',
      shirtColor: 0xec4899,
      pantsColor: 0x334155,
      skinColor: 0xf1c27d,
      hairColor: 0x292524,
      hasHijab: true,
      hasCap: false,
      needsAC: false,
      wifiSensitive: true,
      messiness: 0.1,
    },
    ucok: {
      gender: 'male',
      archetype: 'anak_rantau',
      bio: 'Driver ojol pekerja keras asal Medan. Suaranya lantang & sering pulang malam, tapi setia kawan!',
      wishSummary: 'Butuh kamar praktis & parkiran motor aman buat narik ojol',
      preferredFurniture: ['kasur', 'kipas'],
      excuse: 'Orderan lagi anyep minggu ini Bos, kasih waktu bentar ya!',
      shirtColor: 0x16a34a,
      pantsColor: 0x1e293b,
      skinColor: 0xc68642,
      hairColor: 0x171717,
      hasHijab: false,
      hasCap: true,
      needsAC: false,
      wifiSensitive: false,
      messiness: 0.45,
    },
    rina_tono: {
      gender: 'female',
      archetype: 'wfh',
      bio: 'Pasangan muda baru menikah yang merantau kerja. Kadang agak berantakan & emosian kalau capek, tapi hatinya baik.',
      wishSummary: 'Cari kamar nyaman buat berdua (Kasur & Lemari)',
      preferredFurniture: ['kasur', 'lemari'],
      excuse: 'Baru kepake buat cicilan motor Juragan, dua hari lagi gajian cair kok.',
      shirtColor: 0xf59e0b,
      pantsColor: 0x334155,
      skinColor: 0xe0ac69,
      hairColor: 0x1f2937,
      hasHijab: true,
      hasCap: false,
      needsAC: false,
      wifiSensitive: false,
      messiness: 0.55,
    },
    mbah_darmi: {
      gender: 'female',
      archetype: 'anak_rantau',
      bio: 'Nenek pensiunan yang ramah dan jago masak masakan Jawa. Butuh kamar Lantai 1 karena lutut tidak kuat tangga.',
      wishSummary: 'WAJIB Kamar Lantai 1 (lutut tidak kuat naik tangga) · Suka berbagi masakan',
      preferredFurniture: ['kasur', 'kipas'],
      excuse: 'Uang pensiun Mbah baru bisa diambil besok pagi di kantor pos ya Nak.',
      shirtColor: 0x8b5cf6,
      pantsColor: 0x3f3f46,
      skinColor: 0xd9a074,
      hairColor: 0x9ca3af,
      hasHijab: true,
      hasCap: false,
      needsAC: false,
      wifiSensitive: false,
      messiness: 0.08,
    },
    bayu: {
      gender: 'male',
      archetype: 'mahasiswa',
      bio: 'Mahasiswa baru rantau dari luar kota. Ramah, antusias, tapi masih bingung soal kos & lingkungan barunya.',
      wishSummary: 'Cari kamar dekat kampus dengan meja belajar & WiFi lancar',
      preferredFurniture: ['kasur', 'meja', 'kipas'],
      excuse: 'Kiriman dari orang tua baru masuk besok Juragan, sabar ya!',
      shirtColor: 0x0ea5e9,
      pantsColor: 0x1e293b,
      skinColor: 0xe6b89c,
      hairColor: 0x1c1917,
      hasHijab: false,
      hasCap: true,
      needsAC: false,
      wifiSensitive: true,
      messiness: 0.35,
    },
    anggita: {
      gender: 'female',
      archetype: 'karyawan',
      bio: 'Karyawati yang baru pindah tugas ke kantor dekat kos. Rapi, disiplin, dan butuh kamar tenang untuk lembur.',
      wishSummary: 'Cari kamar rapi & tenang, kalau bisa ada AC / WiFi Pro',
      preferredFurniture: ['kasur', 'lemari', 'ac'],
      excuse: 'Payroll kantor baru cair tanggal 5 Juragan, saya transfer tepat waktu.',
      shirtColor: 0x8b5cf6,
      pantsColor: 0x334155,
      skinColor: 0xf1c27d,
      hairColor: 0x292524,
      hasHijab: true,
      hasCap: false,
      needsAC: true,
      wifiSensitive: true,
      messiness: 0.12,
    },
    fajar: {
      gender: 'male',
      archetype: 'mahasiswa',
      bio: 'Mahasiswa akhir yang sedang kejar deadline skripsi. Rapi, fokus, dan butuh kamar paling tenang.',
      wishSummary: 'Butuh kamar tenang + meja belajar buat nugas skripsi',
      preferredFurniture: ['kasur', 'meja'],
      excuse: 'Kiriman orang tua telat 2 hari Juragan, lagi kebut revisi bab 4.',
      shirtColor: 0x3b82f6,
      pantsColor: 0x334155,
      skinColor: 0xe6b89c,
      hairColor: 0x1c1917,
      hasHijab: false,
      hasCap: true,
      needsAC: false,
      wifiSensitive: true,
      messiness: 0.15,
    },
    lintang: {
      gender: 'female',
      archetype: 'kreator',
      bio: 'Kreator konten yang ramah dan kreatif. Sering bikin video di area kos, butuh tempat estetik & izin penghuni.',
      wishSummary: 'Cari kamar terang & estetik buat bikin konten, WiFi lancar',
      preferredFurniture: ['kasur', 'meja', 'kipas'],
      excuse: 'Pendapatan konten baru cair besok Juragan, aman kok.',
      shirtColor: 0xec4899,
      pantsColor: 0x1e293b,
      skinColor: 0xf1c27d,
      hairColor: 0x292524,
      hasHijab: true,
      hasCap: false,
      needsAC: false,
      wifiSensitive: true,
      messiness: 0.3,
    },
  };

export function createNamedArcTenant(arcId: NamedArcId, availableRents?: number[]): TenantData {
  const def = CHARACTER_ARCS[arcId];
  const baseRent =
    availableRents && availableRents.length > 0
      ? Math.min(...availableRents)
      : arcId === 'sari'
      ? 600_000
      : 260_000;
  const p = NAMED_ARC_PRESETS[arcId];
  return {
    id: `named_${arcId}_${Date.now()}`,
    name: def.name,
    gender: p.gender,
    archetype: p.archetype,
    archetypeLabel: `${def.roleLabel} · ${TRAIT_LABELS[def.trait].label}`,
    bio: p.bio,
    wishSummary: p.wishSummary,
    preferredFurniture: [...p.preferredFurniture],
    excuse: p.excuse,
    dailyBudget: Math.max(250_000, baseRent + 80_000),
    shirtColor: p.shirtColor,
    pantsColor: p.pantsColor,
    skinColor: p.skinColor,
    hairColor: p.hairColor,
    hasHijab: p.hasHijab,
    hasCap: p.hasCap,
    needsAC: p.needsAC,
    wifiSensitive: p.wifiSensitive,
    messiness: p.messiness,
    lateChance: ECONOMY_CONFIG.rentAndArrears.traitLateChance[def.trait],
    trait: def.trait,
    satisfaction: 78,
    lastSatisfactionDelta: 0,
    rentStatus: 'paid',
    daysStayed: 0,
    missedPayments: 0,
    agreedRent: 0,
    matchScore: 0,
    storyArcId: arcId,
    storyArcStep: 0,
    storyArcDone: false,
  };
}

export function pickNextNamedArcForChapter(state: GameState): NamedArcId | null {
  const sp = ensureStoryProgress(state);
  const level = getCurrentPlayerLevel(state);
  const existingArcs = new Set<string>([
    ...(sp.spawnedNamedTenants ?? []),
    ...(sp.completedCharacterArcs ?? []),
    ...state.rooms.map((r) => r.tenant?.storyArcId).filter((x): x is NamedArcId => Boolean(x)),
  ]);
  const order: NamedArcId[] = [
    'dimas',
    'sari',
    'ucok',
    'rina_tono',
    'mbah_darmi',
    'bayu',
    'anggita',
    'fajar',
    'lintang',
  ];
  const dayUnlockByArc: Record<NamedArcId, number> = {
    dimas: 1,
    sari: 2,
    ucok: 3,
    rina_tono: 4,
    mbah_darmi: 6,
    bayu: 8,
    anggita: 10,
    fajar: 12,
    lintang: 14,
  };
  for (const id of order) {
    if (existingArcs.has(id)) continue;
    const def = CHARACTER_ARCS[id];
    const dayUnlock = dayUnlockByArc[id];
    if (level >= def.unlockChapter || state.day >= dayUnlock || state.testMode) {
      // Mbah Darmi needs an empty floor 1 room
      if (id === 'mbah_darmi' && !state.rooms.some((r) => !r.tenant && r.floor === 1)) continue;
      return id;
    }
  }
  return null;
}

// ============================================================================
// 2) KARTU DILEMA dipindah ke ./dilemmas.ts (DILEMMA_CARDS)
// ============================================================================

// ============================================================================
// 3) EVENT MINGGUAN dipindah ke ./events.ts (WEEKLY_EVENTS)
// ============================================================================

// ============================================================================
// 4) TARGET BESOK & CLIFFHANGER RINGKASAN MALAM + ENDING BAB 6
// ============================================================================

// getTomorrowTargets & getNightCliffhanger sudah dipindah ke `./hints.ts`.


// ============================================================================
// ENDING (getEndingSummary, ENDING_CATALOG, recordEndingIfNeeded) dipindah ke ./endings.ts
// ============================================================================

// ============================================================================
// 6) ALUMNI KOS (deteksi penghuni pindah lewat snapshot per kamar)
// ============================================================================

/**
 * Bandingkan snapshot penghuni per kamar dengan kondisi sekarang.
 * Penghuni yang hilang dari kamar dicatat sebagai alumni.
 * Mengembalikan alumni baru (atau null).
 */
export function syncAlumni(state: GameState): import('../types').AlumniEntry | null {
  if (state.testMode) return null;
  const sp = ensureStoryProgress(state);
  const roster = (sp.tenantRoster ??= {});
  const details = (sp.tenantRosterDetails ??= {});
  const alumni = (sp.alumni ??= []);
  let newest: import('../types').AlumniEntry | null = null;
  for (const room of state.rooms) {
    const key = String(room.id);
    const tenant = room.tenant;
    const prevRaw = roster[key] ?? null;
    const [prevName, prevArchetype] = prevRaw ? prevRaw.split('|') : [null, 'anak_kos'];
    const previous = details[key];
    const replaced = previous?.id && tenant?.id ? previous.id !== tenant.id : prevName !== tenant?.name;
    if (prevName && replaced) {
      if (previous && (previous.satisfaction < 60 || previous.relationship < 50)) {
        const departed = (sp.departures ??= []);
        departed.push({ name: prevName, roomId: room.id, day: state.day, reason: 'hubungan_rendah' });
        if (departed.length > 200) departed.shift();
      } else {
        const entry: import('../types').AlumniEntry = {
          name: prevName, roomId: room.id, day: state.day, archetype: prevArchetype || 'anak_kos',
          relationship: previous?.relationship, reason: previous ? 'pindah_baik' : 'tidak_diketahui',
        };
        alumni.push(entry);
        if (alumni.length > 200) alumni.shift();
        newest = entry;
      }
    }
    if (tenant) {
      roster[key] = `${tenant.name}|${tenant.archetype || 'anak_kos'}`;
      details[key] = { id: tenant.id, relationship: tenant.loyalty ?? 50, satisfaction: tenant.satisfaction ?? 80 };
    } else {
      delete roster[key];
      delete details[key];
    }
  }
  return newest;
}
