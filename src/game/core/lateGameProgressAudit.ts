import { formatWeeklyChallengeTitle, getCurrentWeeklyChallenge } from './weeklyChallengeRules.ts';
// Audit progresi akhir permainan (B-17, B-19, B-20):
// - B-17: kecepatan perkembangan level & pembukaan fitur (laju bab per hari,
//   fitur yang siap/terkunci, perkiraan hari menuju level maksimal).
// - B-19: kekayaan aktivitas setelah seluruh kamar & usaha terbuka.
// - B-20: target pencapaian jangka panjang setelah level maksimal (Legenda).
// Murni tanpa DOM/Three.js; semua angka dari state & modul produksi.

import type { GameState } from '../../types.ts';
import { MAX_STORY_LEVEL } from '../../story/story.ts';
import { getEndgamePlan } from './endgameGoals.ts';
import {
  blockBFloor2MissingRequirements,
  blockBMissingRequirements,
  canBuildBlockBFloor2,
  canBuildFloor2,
  canBuildLift,
  canHireKosGuard,
  canOpenBlockB,
  canOpenLaundry,
  canUseKosTheme,
  floor2MissingRequirements,
  fasadMewahMissingRequirements,
  kosGuardMissingRequirements,
  liftMissingRequirements,
} from '../progressionRules.ts';
import { getDailyTaskLevel } from './dailyTaskVariety.ts';
import {
  LATE_GAME_INVESTMENT_IDS,
  isInvestmentGoalCompleted,
} from '../economy/lateGameInvestment.ts';

// ── B-17: kecepatan level & pembukaan fitur ──────────────────────────────────

export type UnlockPaceStatus = 'terbuka' | 'siap' | 'terkunci';

export interface UnlockPaceRow {
  readonly id: string;
  readonly icon: string;
  readonly label: string;
  readonly status: UnlockPaceStatus;
  readonly requirement: string;
}

export interface LevelUnlockPacingAudit {
  readonly level: number;
  readonly maxLevel: number;
  readonly claimedChapters: number;
  readonly avgDaysPerLevel: number;
  readonly remainingLevels: number;
  readonly estimatedDaysToMax: number;
  readonly unlocks: readonly UnlockPaceRow[];
  readonly nextUnlock: UnlockPaceRow | null;
  readonly verdict: 'cepat' | 'wajar' | 'lambat';
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

function reqText(list: readonly string[], fallback: string): string {
  return list.length > 0 ? list.join('; ') : fallback;
}

function unlockRow(
  id: string,
  icon: string,
  label: string,
  unlocked: boolean,
  ready: boolean,
  missing: string
): UnlockPaceRow {
  const status: UnlockPaceStatus = unlocked ? 'terbuka' : ready ? 'siap' : 'terkunci';
  return {
    id,
    icon,
    label,
    status,
    requirement: unlocked
      ? 'Sudah terbuka'
      : ready
        ? 'Syarat lengkap — siap dibuka sekarang'
        : missing,
  };
}

/** B-17: evaluasi kecepatan level & kesiapan fitur-fitur yang belum terbuka. */
export function evaluateLevelUnlockPacing(state: GameState): LevelUnlockPacingAudit {
  const claimedChapters = Array.isArray(state.story?.claimedChapters)
    ? Math.min(MAX_STORY_LEVEL, state.story.claimedChapters.length)
    : 0;
  const level = Math.max(1, Math.min(MAX_STORY_LEVEL, claimedChapters + 1));
  const day = Math.max(1, Math.floor(Number.isFinite(state.day) ? state.day : 1));
  const avgDaysPerLevel =
    claimedChapters > 0 ? Math.round((day / claimedChapters) * 10) / 10 : 0;
  const remainingLevels = Math.max(0, MAX_STORY_LEVEL - claimedChapters);
  const estimatedDaysToMax =
    avgDaysPerLevel > 0 ? Math.round(avgDaysPerLevel * remainingLevels) : 0;

  const themeUnlocked =
    Boolean(state.kosTheme && state.kosTheme !== 'klasik') ||
    Boolean((state.unlockedThemes ?? []).some((t) => t !== 'klasik'));
  const laundryUnlocked = state.sideBusiness === 'laundry';
  const laundryReady = canOpenLaundry(state);
  let laundryMissing = 'Sudah terbuka';
  if (!laundryUnlocked && !laundryReady) {
    const miss: string[] = [];
    if (!state.upgrades?.lahan_baru) miss.push('Beli Lahan Blok B');
    else if (!state.staffHired) miss.push(...kosGuardMissingRequirements(state));
    else miss.push('Penuhi kamar 301–303');
    laundryMissing = miss.join('; ');
  }

  const unlocks: UnlockPaceRow[] = [
    unlockRow(
      'lantai_2',
      '🏗️',
      'Lantai 2 Blok A',
      Boolean(state.upgrades?.lantai_2),
      canBuildFloor2(state),
      reqText(floor2MissingRequirements(state), 'Penuhi kamar 101–103 & lengkapi 5 kebutuhan pokok')
    ),
    unlockRow(
      'lahan_baru',
      '🧱',
      'Lahan Blok B',
      Boolean(state.upgrades?.lahan_baru),
      canOpenBlockB(state),
      reqText(blockBMissingRequirements(state), 'Bangun Lantai 2 & penuhi kamar 201–203')
    ),
    unlockRow(
      'blok_b_lantai_2',
      '🏢',
      'Lantai 2 Blok B',
      Boolean(state.upgrades?.blok_b_lantai_2),
      canBuildBlockBFloor2(state),
      reqText(blockBFloor2MissingRequirements(state), 'Penuhi kamar 301–303 & lengkapi kebutuhan pokok')
    ),
    unlockRow(
      'staf',
      '🧹',
      'Rekrut Kang Ujang',
      Boolean(state.staffHired),
      canHireKosGuard(state),
      reqText(kosGuardMissingRequirements(state), 'Beli Lahan Blok B & penuhi kamar 301–303')
    ),
    unlockRow(
      'laundry',
      '🧺',
      'Usaha Laundry Kiloan',
      laundryUnlocked,
      laundryReady,
      laundryMissing
    ),
    unlockRow(
      'tema',
      '🏠',
      'Tema Fasad Kos',
      themeUnlocked,
      canUseKosTheme(state),
      reqText(fasadMewahMissingRequirements(state), 'Bangun Lantai 2 & penuhi kamar 201–203')
    ),
    unlockRow(
      'lift',
      '🛗',
      'Lift Antar Lantai',
      Boolean(state.upgrades?.lift),
      canBuildLift(state),
      reqText(liftMissingRequirements(state), 'Bangun Lantai 2 Blok B & isi minimal 1 kamar 401–403')
    ),
  ];

  let unlockedCount = 0;
  let nextUnlock: UnlockPaceRow | null = null;
  for (const row of unlocks) {
    if (row.status === 'terbuka') unlockedCount += 1;
    else if (!nextUnlock) nextUnlock = row;
  }

  let verdict: LevelUnlockPacingAudit['verdict'];
  if (claimedChapters === 0 || remainingLevels === 0) verdict = 'wajar';
  else if (avgDaysPerLevel <= 3) verdict = 'cepat';
  else if (avgDaysPerLevel <= 7) verdict = 'wajar';
  else verdict = 'lambat';

  const summary = `Level ${level}/${MAX_STORY_LEVEL} · ${claimedChapters} bab selesai · rata-rata ${avgDaysPerLevel} hari/bab${
    estimatedDaysToMax > 0 ? ` · perkiraan ${estimatedDaysToMax} hari ke level maksimal` : ''
  } · ${unlockedCount}/${unlocks.length} fitur terbuka.`;

  const paceNote =
    verdict === 'lambat'
      ? 'Progres bab terasa lambat — fokus selesaikan misi bab aktif & klaim hadiahnya tiap hari. '
      : verdict === 'cepat'
        ? 'Progres level cepat — pastikan fasilitas kamar ikut siap sebelum mengejar bab berikutnya. '
        : '';
  const advice = nextUnlock
    ? `${paceNote}Fitur berikutnya: ${nextUnlock.icon} ${nextUnlock.label} (${
        nextUnlock.status === 'siap' ? 'siap dibuka sekarang' : nextUnlock.requirement
      }).`
    : `${paceNote}Semua fitur utama sudah terbuka — lanjutkan ke target akhir & usaha sampingan.`;

  return {
    level,
    maxLevel: MAX_STORY_LEVEL,
    claimedChapters,
    avgDaysPerLevel,
    remainingLevels,
    estimatedDaysToMax,
    unlocks,
    nextUnlock,
    verdict,
    summary,
    advice,
    key: `unlockpace:${day}:${level}:${claimedChapters}:${unlockedCount}:${nextUnlock?.id ?? 'all'}:${verdict}`,
  };
}

// ── B-19: kekayaan aktivitas setelah semua kamar & usaha terbuka ─────────────

export interface LateGameActivityRow {
  readonly id: string;
  readonly icon: string;
  readonly label: string;
  readonly unlocked: boolean;
  readonly note: string;
}

export interface LateGameActivitiesAudit {
  readonly allRoomsOpen: boolean;
  readonly allBusinessesOpen: boolean;
  readonly unlockedCount: number;
  readonly total: number;
  readonly rows: readonly LateGameActivityRow[];
  readonly verdict: 'sepi' | 'cukup' | 'kaya';
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** B-19: daftar aktivitas jangka panjang yang terbuka setelah kos berkembang penuh. */
export function evaluateLateGameActivities(state: GameState): LateGameActivitiesAudit {
  const plan = getEndgamePlan(state);
  const claimedChapters = Array.isArray(state.story?.claimedChapters)
    ? state.story.claimedChapters.length
    : 0;
  const roomsOpen = (state.rooms ?? []).length >= 12;
  const businessesOpen = state.sideBusiness === 'laundry';
  const lateInvestmentDone = LATE_GAME_INVESTMENT_IDS.filter((id) =>
    isInvestmentGoalCompleted(state, id)
  ).length;
  const lateInvestmentUnlocked =
    (state.money ?? 0) >= 1_000_000 ||
    lateInvestmentDone > 0 ||
    Boolean(state.lateGameInvestment?.activeGoalId);
  const wc = getCurrentWeeklyChallenge(state);
  const dailyLevel = getDailyTaskLevel(state);
  const accreditationTier = Math.max(0, Math.floor(state.accreditation?.tier ?? 0));
  const branchCount = Math.max(1, Math.floor(state.branchCount ?? 1));

  const rows: LateGameActivityRow[] = [
    {
      id: 'endgame',
      icon: '🏆',
      label: 'Target Akhir & Target Lanjutan',
      unlocked: plan.phase !== 'locked',
      note:
        plan.phase === 'locked'
          ? 'Terbuka setelah semua fasilitas kos terpasang.'
          : `${plan.goals.length} target tersedia · ${plan.goals.filter((g) => g.claimed).length} diklaim`,
    },
    {
      id: 'legend_targets',
      icon: '🏛️',
      label: 'Target Legenda Pasca Level Maksimal',
      unlocked: plan.phase === 'post_max',
      note:
        plan.phase === 'post_max'
          ? `${plan.goals.length} pencapaian jangka panjang tersedia`
          : `Terbuka setelah ${MAX_STORY_LEVEL} bab cerita tuntas (${claimedChapters}/${MAX_STORY_LEVEL}).`,
    },
    {
      id: 'late_investment',
      icon: '🏦',
      label: 'Investasi Akhir (Reksa Kos, Renovasi Megah, Dana Abadi)',
      unlocked: lateInvestmentUnlocked,
      note: lateInvestmentUnlocked
        ? `${lateInvestmentDone}/${LATE_GAME_INVESTMENT_IDS.length} target selesai · mulai dari Rp 1.000.000`
        : 'Butuh kas ≥ Rp 1.000.000 untuk mulai setor target investasi akhir.',
    },
    {
      id: 'weekly_challenge',
      icon: '🎯',
      label: 'Tantangan Mingguan',
      unlocked: Boolean(wc),
      note: wc
        ? `${formatWeeklyChallengeTitle(wc)} (${wc.progress}/${wc.target})${wc.dynamicReason ? ` · ⚡ ${wc.dynamicReason}` : ''}`
        : 'Muncul otomatis saat ganti hari pertama.',
    },
    {
      id: 'daily_challenge',
      icon: '🔥',
      label: 'Tantangan Aktivitas Harian',
      unlocked: dailyLevel >= 6,
      note:
        dailyLevel >= 6
          ? 'Tersedia tiap hari dengan hadiah tambahan & progres harian.'
          : `Terbuka di level 6 (sekarang level ${dailyLevel}).`,
    },
    {
      id: 'community_order',
      icon: '📣',
      label: 'Pesanan Komunitas RT 04',
      unlocked: Boolean(state.upgrades?.lahan_baru) || Boolean(state.leftLotGarden),
      note:
        Boolean(state.upgrades?.lahan_baru) || Boolean(state.leftLotGarden)
          ? 'Kirim sayur/ikan dari Tas untuk hadiah uang, reputasi, & bibit.'
          : 'Terbuka setelah Lahan Blok B / kebun Lahan Kiri aktif.',
    },
    {
      id: 'garden',
      icon: '🌱',
      label: 'Kebun Sayur Lahan Kiri',
      unlocked: Boolean(state.leftLotGarden),
      note: Boolean(state.leftLotGarden)
        ? 'Tanam, rawat, panen, & setor hasil ke Kotak Kirim.'
        : 'Buka Lahan Kiri untuk mulai berkebun.',
    },
    {
      id: 'fishing',
      icon: '🎣',
      label: 'Memancing Danau Lahan Kiri',
      unlocked: Boolean(state.leftLotFishing),
      note: Boolean(state.leftLotFishing)
        ? 'Pancing ikan untuk koleksi, pesanan komunitas, & Warung.'
        : 'Buka Lahan Kiri untuk memancing di danau.',
    },
    {
      id: 'laundry',
      icon: '🧺',
      label: 'Usaha Laundry Kiloan',
      unlocked: businessesOpen,
      note: businessesOpen
        ? 'Layani pelanggan, antrean, & upgrade Laundry Mewah.'
        : 'Bangun Laundry di Blok B untuk pemasukan usaha sampingan.',
    },
    {
      id: 'accreditation',
      icon: '🏅',
      label: 'Akreditasi Kos Teladan Pak RT Hendra',
      unlocked: state.day >= 14 || Boolean(state.accreditation),
      note:
        state.day >= 14 || Boolean(state.accreditation)
          ? `Tingkat akreditasi ${accreditationTier}/4 · inspeksi tiap 14 hari.`
          : 'Inspeksi pertama Pak RT Hendra mulai Hari 14.',
    },
    {
      id: 'prestige',
      icon: '🏢',
      label: 'Cabang Prestige',
      unlocked: branchCount > 1 || claimedChapters >= MAX_STORY_LEVEL,
      note:
        branchCount > 1 || claimedChapters >= MAX_STORY_LEVEL
          ? `Cabang ke-${branchCount} · bonus modal awal terbatas & koleksi prestasi.`
          : 'Terbuka setelah ending sukses, Blok B, dan rating 4,8★.',
    },
  ];

  let unlockedCount = 0;
  for (const row of rows) if (row.unlocked) unlockedCount += 1;

  const verdict: LateGameActivitiesAudit['verdict'] =
    roomsOpen && businessesOpen && unlockedCount >= 6
      ? 'kaya'
      : roomsOpen || unlockedCount >= 3
        ? 'cukup'
        : 'sepi';

  const summary = `Aktivitas akhir: ${unlockedCount}/${rows.length} terbuka${roomsOpen ? ' · semua kamar (12) terbuka' : ''}${businessesOpen ? ' · usaha Laundry terbuka' : ''}.`;

  const advice =
    verdict === 'kaya'
      ? 'Semua kamar & usaha sudah terbuka — nikmati target akhir, investasi, tantangan mingguan, pesanan komunitas, kebun, memancing, & Cabang Prestige.'
      : verdict === 'cukup'
        ? 'Beberapa aktivitas akhir sudah terbuka — coba pesanan komunitas, tantangan mingguan, atau investasi akhir untuk menambah variasi.'
        : 'Selesaikan ekspansi kamar & buka Laundry dulu — setelah itu target akhir, investasi, & tantangan mingguan menanti.';

  return {
    allRoomsOpen: roomsOpen,
    allBusinessesOpen: businessesOpen,
    unlockedCount,
    total: rows.length,
    rows,
    verdict,
    summary,
    advice,
    key: `lategame:${state.day}:${unlockedCount}:${rows.filter((r) => r.unlocked).map((r) => r.id).join(',')}:${verdict}`,
  };
}

// ── B-20: target pencapaian jangka panjang setelah level maksimal ────────────

export interface PostMaxAchievementRow {
  readonly id: string;
  readonly icon: string;
  readonly title: string;
  readonly desc: string;
  readonly progress: number;
  readonly target: number;
  readonly unit: string;
  readonly percent: number;
  readonly done: boolean;
  readonly claimed: boolean;
}

export interface PostMaxAchievementsAudit {
  readonly active: boolean;
  readonly total: number;
  readonly done: number;
  readonly claimed: number;
  readonly rows: readonly PostMaxAchievementRow[];
  readonly nextId: string | null;
  readonly nextTitle: string | null;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** B-20: target pencapaian jangka panjang setelah 100 bab cerita tuntas. */
export function evaluatePostMaxAchievements(state: GameState): PostMaxAchievementsAudit {
  const plan = getEndgamePlan(state);
  const active = plan.phase === 'post_max';
  const claimedChapters = Array.isArray(state.story?.claimedChapters)
    ? Math.min(MAX_STORY_LEVEL, state.story.claimedChapters.length)
    : 0;

  const rows: PostMaxAchievementRow[] = active
    ? plan.goals.map((g) => ({
        id: g.def.id,
        icon: g.def.icon,
        title: g.def.title,
        desc: g.def.desc,
        progress: g.progress,
        target: g.def.target,
        unit: g.def.unit,
        percent: g.percent,
        done: g.done,
        claimed: g.claimed,
      }))
    : [];

  let done = 0;
  let claimed = 0;
  for (const row of rows) {
    if (row.done) done += 1;
    if (row.claimed) claimed += 1;
  }
  const next = active ? plan.next : null;
  const nextId = next ? next.def.id : null;
  const nextTitle = next ? next.def.title : null;

  const summary = active
    ? `Target pasca level maksimal: ${done}/${rows.length} selesai · ${claimed} hadiah diklaim${
        nextTitle ? ` · berikutnya: ${nextTitle}` : ' · semua tuntas'
      }.`
    : `Target jangka panjang pasca level maksimal terbuka setelah semua ${MAX_STORY_LEVEL} bab cerita tuntas (progres ${claimedChapters}/${MAX_STORY_LEVEL}).`;

  const advice = active
    ? next
      ? `Kejar target ${next.def.icon} ${next.def.title} — ${next.def.desc}`
      : 'Semua target jangka panjang selesai — klaim hadiah yang tersisa atau mulai Cabang Prestige berikutnya.'
    : 'Selesaikan bab cerita & klaim hadiahnya; target Legenda (omset 500 juta, 100 penghuni, reputasi 100, akreditasi 4, Cabang Prestige ke-2) menanti setelah level maksimal.';

  return {
    active,
    total: rows.length,
    done,
    claimed,
    rows,
    nextId,
    nextTitle,
    summary,
    advice,
    key: `postmax:${state.day}:${plan.phase}:${done}:${claimed}:${nextId ?? 'x'}`,
  };
}
