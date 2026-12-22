// Aturan & evaluasi Tantangan Mingguan (P4-53):
// - P4-53: tantangan mingguan untuk pemain late game (level ≥ 6) mendapat target
//   lebih besar (skala bertahap hingga 2×) & hadiah uang lebih besar (hingga 3×).
//   Pemain awal tetap memakai target & hadiah dasar.
// Modul murni tanpa DOM/Three.js supaya mudah diuji & dipakai ulang.

import type { GameState, WeeklyChallengeState } from '../../types.ts';

export const WEEKLY_CHALLENGE_LATE_GAME_LEVEL = 6;
export const WEEKLY_CHALLENGE_MAX_LEVEL = 100;
/** Tambahan skala target per level setelah late game (level 6 = +10%, level 15 = +100%). */
export const WEEKLY_CHALLENGE_TARGET_STEP_PER_LEVEL = 0.1;
export const WEEKLY_CHALLENGE_MAX_TARGET_MULTIPLIER = 2;
/** Tambahan skala hadiah uang per level (level 6 = ×1,5, maks ×3). */
export const WEEKLY_CHALLENGE_REWARD_STEP_PER_LEVEL = 0.1;
export const WEEKLY_CHALLENGE_MAX_REWARD_MULTIPLIER = 3;

export interface WeeklyChallengeDef {
  readonly kind: WeeklyChallengeState['kind'];
  readonly title: string;
  readonly target: number;
  readonly rewardMoney: number;
  readonly rewardRating: number;
}

export const WEEKLY_CHALLENGE_POOL: readonly WeeklyChallengeDef[] = [
  {
    kind: 'repair_or_clean',
    title: 'Juragan Rajin: Perbaiki / Bersihkan 4× minggu ini',
    target: 4,
    rewardMoney: 55_000,
    rewardRating: 0.1,
  },
  {
    kind: 'collect_rent',
    title: 'Tagih Sewa Tepat Waktu 3× minggu ini',
    target: 3,
    rewardMoney: 65_000,
    rewardRating: 0.12,
  },
  {
    kind: 'resolve_drama',
    title: 'Mediator Andal: Selesaikan 2 Drama Anak Kos',
    target: 2,
    rewardMoney: 75_000,
    rewardRating: 0.15,
  },
  {
    kind: 'jastip_warung',
    title: 'Sahabat Malam: Antar 2× Titipan Warung Bu Dewi',
    target: 2,
    rewardMoney: 50_000,
    rewardRating: 0.1,
  },
];

export interface WeeklyChallengeScaling {
  readonly level: number;
  readonly isLateGame: boolean;
  readonly targetMultiplier: number;
  readonly rewardMultiplier: number;
}

function safeDay(day: number): number {
  return Math.max(1, Math.floor(Number.isFinite(day) ? day : 1));
}

function formatThousands(amount: number): string {
  return String(Math.max(0, Math.round(amount))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatRating(rating: number): string {
  return rating.toFixed(2).replace('.', ',');
}

/** Nomor minggu tantangan berdasarkan hari in-game (hari 1–7 = minggu 1). */
export function getWeeklyChallengeWeek(day: number): number {
  return Math.floor((safeDay(day) - 1) / 7) + 1;
}

/** Level pemain versi ringan dari bab yang sudah diklaim (tanpa memutasi state). */
export function getWeeklyChallengeLevel(state: Partial<Pick<GameState, 'story' | 'testMode'>>): number {
  if (state.testMode) return Math.max(WEEKLY_CHALLENGE_LATE_GAME_LEVEL, 10);
  const claimed = Array.isArray(state.story?.claimedChapters) ? state.story.claimedChapters.length : 0;
  return Math.max(1, Math.min(WEEKLY_CHALLENGE_MAX_LEVEL, claimed + 1));
}

/** P4-53: skala target & hadiah tantangan mingguan sesuai level (late game mulai level 6). */
export function getWeeklyChallengeScaling(
  state: Partial<Pick<GameState, 'story' | 'testMode'>>
): WeeklyChallengeScaling {
  const level = getWeeklyChallengeLevel(state);
  const isLateGame = level >= WEEKLY_CHALLENGE_LATE_GAME_LEVEL;
  const targetMultiplier = isLateGame
    ? Math.min(
        WEEKLY_CHALLENGE_MAX_TARGET_MULTIPLIER,
        1 + (level - (WEEKLY_CHALLENGE_LATE_GAME_LEVEL - 1)) * WEEKLY_CHALLENGE_TARGET_STEP_PER_LEVEL
      )
    : 1;
  const rewardMultiplier = Math.min(
    WEEKLY_CHALLENGE_MAX_REWARD_MULTIPLIER,
    1 + (level - 1) * WEEKLY_CHALLENGE_REWARD_STEP_PER_LEVEL
  );
  return {
    level,
    isLateGame,
    targetMultiplier: Math.round(targetMultiplier * 100) / 100,
    rewardMultiplier: Math.round(rewardMultiplier * 100) / 100,
  };
}

/** Tantangan dasar untuk minggu berjalan (dipilih bergilir dari katalog). */
export function pickWeeklyChallengeDef(day: number): WeeklyChallengeDef {
  const week = getWeeklyChallengeWeek(day);
  return WEEKLY_CHALLENGE_POOL[(week - 1) % WEEKLY_CHALLENGE_POOL.length];
}

/** Bangun state tantangan mingguan baru yang sudah diskalakan sesuai level pemain. */
export function buildWeeklyChallengeState(
  state: Pick<GameState, 'day' | 'story' | 'testMode'>,
  def: WeeklyChallengeDef = pickWeeklyChallengeDef(state.day)
): WeeklyChallengeState {
  const week = getWeeklyChallengeWeek(state.day);
  const scaling = getWeeklyChallengeScaling(state);
  const target = Math.max(def.target, Math.ceil(def.target * scaling.targetMultiplier));
  const rewardMoney = Math.max(
    1_000,
    Math.round((def.rewardMoney * scaling.rewardMultiplier) / 500) * 500
  );
  return {
    week,
    kind: def.kind,
    title: def.title,
    target,
    progress: 0,
    rewardMoney,
    rewardRating: def.rewardRating,
    rewardLabel: `Rp ${formatThousands(rewardMoney)} + ${formatRating(def.rewardRating)}★`,
    claimed: false,
  };
}

/**
 * Pastikan tantangan mingguan minggu berjalan ada (buat baru bila minggu berganti).
 * Dipanggil saat ganti hari & sebelum merekam progres.
 */
export function ensureWeeklyChallengeState(
  state: Pick<GameState, 'day' | 'story' | 'testMode' | 'weeklyChallenge'>
): WeeklyChallengeState {
  const week = getWeeklyChallengeWeek(state.day);
  if (!state.weeklyChallenge || state.weeklyChallenge.week !== week) {
    state.weeklyChallenge = buildWeeklyChallengeState(state);
  }
  return state.weeklyChallenge;
}

export type WeeklyChallengeLateVerdict =
  | 'belum_ada'
  | 'perlu_diperbarui'
  | 'sesuai'
  | 'terlalu_ringan'
  | 'terlalu_berat';

export interface WeeklyChallengeLateEval {
  readonly level: number;
  readonly isLateGame: boolean;
  readonly scaling: WeeklyChallengeScaling;
  readonly expected: WeeklyChallengeState;
  readonly current: WeeklyChallengeState | null;
  readonly verdict: WeeklyChallengeLateVerdict;
  readonly summary: string;
  readonly advice: string;
}

/**
 * P4-53: evaluasi tantangan mingguan untuk pemain late game.
 * Memeriksa apakah target & hadiah tantangan aktif sudah sesuai skala level sekarang.
 */
export function evaluateWeeklyChallengeLateGame(
  state: GameState,
  wc?: WeeklyChallengeState | null
): WeeklyChallengeLateEval {
  const scaling = getWeeklyChallengeScaling(state);
  const expected = buildWeeklyChallengeState(state);
  const current = wc === undefined ? state.weeklyChallenge ?? null : wc;
  let verdict: WeeklyChallengeLateVerdict = 'belum_ada';
  if (current) {
    if (current.week !== expected.week) verdict = 'perlu_diperbarui';
    else if (current.target < expected.target) verdict = 'terlalu_ringan';
    else if (current.target > expected.target) verdict = 'terlalu_berat';
    else verdict = 'sesuai';
  }
  const tierLabel = scaling.isLateGame ? 'late game' : 'tahap awal';
  const summary = current
    ? `Level ${scaling.level} (${tierLabel}) · target ${current.progress}/${current.target} (ideal ${expected.target}) · hadiah ${current.rewardLabel} (ideal ${expected.rewardLabel}).`
    : `Level ${scaling.level} (${tierLabel}) · belum ada tantangan mingguan aktif (ideal target ${expected.target}, ${expected.rewardLabel}).`;
  const advice =
    verdict === 'sesuai'
      ? scaling.isLateGame
        ? 'Tantangan mingguan sudah diskalakan untuk pemain late game (target & hadiah naik).'
        : 'Tantangan mingguan masih tahap awal — skala late game mulai level 6.'
      : verdict === 'terlalu_ringan'
        ? 'Target lebih ringan dari skala level sekarang — pemain late game butuh tantangan lebih besar.'
        : verdict === 'terlalu_berat'
          ? 'Target lebih berat dari skala level pemain sekarang.'
          : verdict === 'perlu_diperbarui'
            ? 'Tantangan minggu ini belum diperbarui — selesaikan ganti hari untuk tantangan baru.'
            : 'Tantangan mingguan muncul setelah ganti hari pertama.';
  return {
    level: scaling.level,
    isLateGame: scaling.isLateGame,
    scaling,
    expected,
    current,
    verdict,
    summary,
    advice,
  };
}
