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

function getPoolDef(kind: WeeklyChallengeState['kind']): WeeklyChallengeDef {
  for (let i = 0; i < WEEKLY_CHALLENGE_POOL.length; i++) {
    if (WEEKLY_CHALLENGE_POOL[i].kind === kind) return WEEKLY_CHALLENGE_POOL[i];
  }
  return OUTDOOR.find(d => d.kind === kind) ?? WEEKLY_CHALLENGE_POOL[0];
}

export interface WeeklyChallengeDynamicPick {
  readonly def: WeeklyChallengeDef;
  readonly dynamic: boolean;
  readonly reason: string;
}

type WeeklyDynamicState = Pick<GameState, 'day' | 'story' | 'testMode'> &
  Partial<Pick<GameState, 'rooms'>>;

/**
 * B-18: pilih tantangan mingguan yang dinamis mengikuti kondisi kos —
 * penghuni menunggak → tagih sewa; keluhan/kepuasan rendah → bersihkan & perbaiki;
 * drama baru → damaikan. Bila kondisi kos biasa, pakai rotasi mingguan.
 */
export function pickDynamicWeeklyChallengeDef(
  state: WeeklyDynamicState
): WeeklyChallengeDynamicPick {
  let lateCount = 0;
  let openComplaints = 0;
  let lowSatisfaction = 0;
  for (const room of state.rooms ?? []) {
    const t = room.tenant;
    if (!t) continue;
    if (t.rentStatus === 'late' || (t.missedPayments ?? 0) > 0) lateCount += 1;
    if (t.complaint && !t.complaint.resolved) openComplaints += 1;
    if ((t.satisfaction ?? 72) < 60) lowSatisfaction += 1;
  }
  const day = Math.max(1, Math.floor(Number.isFinite(state.day) ? state.day : 1));
  const recentDrama = (state.story?.recentDramaKinds ?? []).filter(
    (d) => day - d.day <= 10
  ).length;

  if (lateCount >= 1) {
    return {
      def: getPoolDef('collect_rent'),
      dynamic: true,
      reason: `${lateCount} penghuni menunggak — fokus tagih sewa tepat waktu.`,
    };
  }
  if (openComplaints + lowSatisfaction >= 2) {
    return {
      def: getPoolDef('repair_or_clean'),
      dynamic: true,
      reason: `${openComplaints} keluhan & ${lowSatisfaction} penghuni kurang puas — fokus perbaiki & bersihkan.`,
    };
  }
  if (recentDrama >= 1) {
    return {
      def: getPoolDef('resolve_drama'),
      dynamic: true,
      reason: `${recentDrama} drama baru — fokus damaikan penghuni.`,
    };
  }
  return {
    def: pickWeeklyChallengeDef(state.day),
    dynamic: false,
    reason: `Rotasi mingguan #${getWeeklyChallengeWeek(state.day)}.`,
  };
}

/** Pakai target tersimpan, termasuk save lama yang masih memakai judul dasar. */
export function formatWeeklyChallengeTitle(challenge: Pick<WeeklyChallengeState, 'title' | 'target'>): string {
  return challenge.title.replace(/\b\d+(?=×|\s+Drama\b)/, String(challenge.target));
}

export function getCurrentWeeklyChallenge(state: Pick<GameState, 'day' | 'weeklyChallenge'>): WeeklyChallengeState | null {
  const wc = state.weeklyChallenge;
  return wc?.week === getWeeklyChallengeWeek(state.day) ? wc : null;
}

/** Bangun state tantangan mingguan baru yang sudah diskalakan sesuai level pemain. */
export function buildWeeklyChallengeState(
  state: WeeklyDynamicState,
  def?: WeeklyChallengeDef
): WeeklyChallengeState {
  const picked: WeeklyChallengeDynamicPick = def
    ? { def, dynamic: false, reason: 'Pilihan manual.' }
    : pickDynamicWeeklyChallengeDef(state);
  const chosen = picked.def;
  const week = getWeeklyChallengeWeek(state.day);
  const scaling = getWeeklyChallengeScaling(state);
  const target = Math.max(chosen.target, Math.ceil(chosen.target * scaling.targetMultiplier));
  const rewardMoney = Math.max(
    1_000,
    Math.round((chosen.rewardMoney * scaling.rewardMultiplier) / 500) * 500
  );
  const base: WeeklyChallengeState = {
    week,
    kind: chosen.kind,
    title: formatWeeklyChallengeTitle({ title: picked.dynamic ? `⚡ ${chosen.title}` : chosen.title, target }),
    target,
    progress: 0,
    rewardMoney,
    rewardRating: chosen.rewardRating,
    rewardLabel: `Rp ${formatThousands(rewardMoney)} + ${formatRating(chosen.rewardRating)}★`,
    claimed: false,
  };
  return picked.dynamic ? { ...base, dynamic: true, dynamicReason: picked.reason } : base;
}

/**
 * Pastikan tantangan mingguan minggu berjalan ada (buat baru bila minggu berganti).
 * Dipanggil saat ganti hari & sebelum merekam progres.
 */
export function ensureWeeklyChallengeState(
  state: Pick<GameState, 'day' | 'story' | 'testMode' | 'weeklyChallenge'> &
    Partial<Pick<GameState, 'rooms'>>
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
  const current = wc === undefined ? state.weeklyChallenge ?? null : wc;
  const expected = buildWeeklyChallengeState(state, current?.week === getWeeklyChallengeWeek(state.day) ? getPoolDef(current.kind) : undefined);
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

// ── B-18: evaluasi tantangan mingguan dinamis ────────────────────────────────

export type WeeklyChallengeDynamismVerdict = 'dinamis' | 'perlu_pembaruan' | 'rotasi';

export interface WeeklyChallengeDynamismReport {
  readonly suggestion: WeeklyChallengeDynamicPick;
  readonly currentKind: WeeklyChallengeState['kind'] | null;
  readonly currentDynamic: boolean;
  readonly verdict: WeeklyChallengeDynamismVerdict;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/**
 * B-18: bandingkan tantangan mingguan aktif dengan kondisi kos sekarang.
 * Tantangan dinamis dipilih dari kondisi nyata (tunggakan, keluhan, drama),
 * bukan hanya rotasi mingguan.
 */
export function evaluateWeeklyChallengeDynamism(state: GameState): WeeklyChallengeDynamismReport {
  const week = getWeeklyChallengeWeek(state.day);
  const suggestion = pickDynamicWeeklyChallengeDef(state);
  const current = getCurrentWeeklyChallenge(state);
  const currentKind = current ? current.kind : null;
  const currentDynamic = Boolean(current?.dynamic);
  const sameWeek = Boolean(current && current.week === week);
  let verdict: WeeklyChallengeDynamismVerdict = 'rotasi';
  if (sameWeek && current && current.kind === suggestion.def.kind && suggestion.dynamic) {
    verdict = 'dinamis';
  } else if (
    suggestion.dynamic &&
    (!sameWeek || !current || current.kind !== suggestion.def.kind)
  ) {
    verdict = 'perlu_pembaruan';
  }
  const currentText = current
    ? `aktif: ${formatWeeklyChallengeTitle(current)} (${current.progress}/${current.target})${currentDynamic ? ' ⚡ dinamis' : ''}`
    : 'belum ada tantangan aktif';
  const summary = `Minggu #${week} · ${currentText} · saran: ${suggestion.def.title} (${suggestion.reason})`;
  const advice =
    verdict === 'dinamis'
      ? 'Tantangan mingguan sudah dinamis mengikuti kondisi kos — selesaikan targetnya untuk hadiah.'
      : verdict === 'perlu_pembaruan'
        ? `Kondisi kos berubah: ${suggestion.reason} Tantangan "${suggestion.def.title}" akan dipilih pada minggu berikutnya.`
        : 'Tantangan mingguan memakai rotasi biasa — kondisi kos belum memicu tantangan khusus.';
  return {
    suggestion,
    currentKind,
    currentDynamic,
    verdict,
    summary,
    advice,
    key: `weeklydyn:${state.day}:${week}:${suggestion.def.kind}:${suggestion.dynamic ? 1 : 0}:${currentKind ?? '-'}`,
  };
}

// Hanya ditawarkan setelah aktivitas pertama, tidak masuk rotasi otomatis.
const OUTDOOR: readonly WeeklyChallengeDef[] = [
  { kind: 'lake_fish', title: 'Pemancing Danau · Tarik ikan 4×', target: 4, rewardMoney: 55_000, rewardRating: 0.1 },
  { kind: 'garden_crop', title: 'Kebun Subur · Panen tanaman 3×', target: 3, rewardMoney: 55_000, rewardRating: 0.1 },
];

export function weeklyAlternatives(st: GameState): WeeklyChallengeState[] {
  const active = getCurrentWeeklyChallenge(st);
  if (active && (active.claimed || active.progress !== 0 || OUTDOOR.some(d => d.kind === active.kind))) return [];
  return OUTDOOR.filter(d => d.kind === 'lake_fish'
    ? (st.leftLotFishing?.totalCaught ?? 0) > 0
    : (st.leftLotGarden?.totalHarvested ?? 0) > 0
  ).map(def => buildWeeklyChallengeState(st, def));
}

export function chooseWeeklyAlternative(st: GameState, kind: string, week: number): boolean {
  const choice = weeklyAlternatives(st).find(c => c.kind === kind && c.week === week);
  if (!choice) return false;
  st.weeklyChallenge = choice;
  return true;
}

export function recordOutdoorActivity(st: GameState, kind: 'lake_fish' | 'garden_crop') {
  (st.lastOutdoorDay ??= {})[kind] = st.day;
  const active = getCurrentWeeklyChallenge(st);
  if (active?.kind === kind && !active.claimed && active.progress < active.target) active.progress++;
}
