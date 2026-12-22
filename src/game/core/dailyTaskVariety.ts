// Variasi tugas harian (P4-01..P4-05): rotasi varian harian dari 4 aktivitas
// (sapu, siram, kopi, paket), tugas tambahan sesuai level & fasilitas yang
// dimiliki, pilihan fokus pemain, evaluasi waktu kosong saat menunggu
// penghuni/pelanggan, dan tantangan harian late game.
// Murni tanpa DOM/Three.js supaya bisa di-unit-test & dipakai ulang di UI.

import type { DailyTaskFocusId, GameState } from '../../types.ts';
import type { DailyTaskId } from './dailyTaskList.ts';
import { LAUNDRY_CLOSE_HOUR, LAUNDRY_OPEN_HOUR, roomHasBed } from '../../data/data.ts';
import { isLaundryOpenTime } from '../economy/businessHours.ts';
import {
  PROSPECTIVE_ARRIVAL_END_HOUR,
  PROSPECTIVE_ARRIVAL_START_HOUR,
  PROSPECTIVE_INTRO_START_HOUR,
} from './gameClockTick.ts';

/** Field state yang dibaca modul variasi tugas (semua opsional agar save lama aman). */
export type DailyTaskPlanState = Partial<
  Pick<
    GameState,
    | 'timeOfDay'
    | 'dailyChores'
    | 'dailyTaskFocus'
    | 'dailyTaskChallenge'
    | 'upgrades'
    | 'sideBusiness'
    | 'laundry'
    | 'story'
    | 'hasPetCat'
    | 'hasPetDog'
    | 'petCatPettedDay'
    | 'petDogPettedDay'
    | 'rooms'
    | 'prospectiveTenant'
    | 'prospectiveArrivedHour'
    | 'prospectiveArrivedDay'
    | 'tenantsServed'
    | 'ojolOrder'
    | 'testMode'
  >
>;

/** State minimal untuk semua perhitungan variasi tugas harian. */
export type DailyTaskVarietyState = Pick<GameState, 'day'> & DailyTaskPlanState;

const ACTIVITY_SALT: Readonly<Record<DailyTaskId, number>> = {
  sweep: 0x51ed27,
  water: 0x2f9b13,
  coffee: 0x7c3aed,
  package: 0x9e3779,
};

const CHALLENGE_SALT = 0x4a7c15;

function safeDay(day: number): number {
  return Number.isFinite(day) ? Math.max(1, Math.floor(day)) : 1;
}

function clampHour(hour: number): number {
  if (!Number.isFinite(hour)) return 0;
  return Math.max(0, Math.min(24, hour));
}

/** Hash deterministik harian (tanpa Math.random) supaya pilihan varian stabil per hari. */
function hashDay(day: number, salt: number): number {
  let h = (Math.imul(safeDay(day), 2654435761) + salt) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Format sisa waktu in-game (jam) menjadi teks pendek, mis. "2 j 15 mnt". */
export function formatWaitDuration(hours: number): string {
  const totalMin = Math.max(0, Math.round((Number.isFinite(hours) ? hours : 0) * 60));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h <= 0) return `${m} mnt`;
  if (m <= 0) return `${h} j`;
  return `${h} j ${m} mnt`;
}

// ── P4-01: rotasi varian harian dari 4 aktivitas ────────────────────────────

export interface DailyTaskVariantDef {
  readonly id: string;
  readonly activity: DailyTaskId;
  readonly icon: string;
  readonly title: string;
  /** Teks syarat varian (dipakai di baris tugas). */
  readonly hint: string;
  /** Bonus hadiah tambahan (%) bila syarat varian terpenuhi (0 = tanpa bonus). */
  readonly bonusPct: number;
  /** Batas jam (0..24) agar bonus berlaku, mis. 10 = sebelum 10.00; 0 = tanpa batas waktu. */
  readonly bonusBeforeHour: number;
}

export const DAILY_TASK_VARIANTS: Readonly<Record<DailyTaskId, readonly DailyTaskVariantDef[]>> = {
  sweep: [
    {
      id: 'sweep_pagi',
      activity: 'sweep',
      icon: '🧹',
      title: 'Sapu Halaman',
      hint: 'Ketuk di sini atau sapu halaman pagi (sebelum 14.00)',
      bonusPct: 0,
      bonusBeforeHour: 0,
    },
    {
      id: 'sweep_kilat',
      activity: 'sweep',
      icon: '🧹',
      title: 'Sapu Kilat Pagi',
      hint: 'Sapu halaman sebelum 14.00 · bonus +25% bila sebelum 10.00',
      bonusPct: 25,
      bonusBeforeHour: 10,
    },
    {
      id: 'sweep_tuntas',
      activity: 'sweep',
      icon: '🧹',
      title: 'Sapu Tuntas Halaman',
      hint: 'Sapu halaman sebelum 14.00 · bonus +20% bila sebelum 12.00',
      bonusPct: 20,
      bonusBeforeHour: 12,
    },
    {
      id: 'sweep_teras',
      activity: 'sweep',
      icon: '🧹',
      title: 'Sapu Teras & Halaman',
      hint: 'Sapu halaman & teras sebelum 14.00 · bonus +15% bila sebelum 13.00',
      bonusPct: 15,
      bonusBeforeHour: 13,
    },
  ],
  water: [
    {
      id: 'water_sore',
      activity: 'water',
      icon: '🌿',
      title: 'Siram Tanaman',
      hint: 'Ketuk di sini atau siram tanaman sore (≥14.00)',
      bonusPct: 0,
      bonusBeforeHour: 0,
    },
    {
      id: 'water_segar',
      activity: 'water',
      icon: '🌿',
      title: 'Siram Segar Sore',
      hint: 'Siram tanaman sore (≥14.00) · bonus +20% bila sebelum 16.00',
      bonusPct: 20,
      bonusBeforeHour: 16,
    },
    {
      id: 'water_teras',
      activity: 'water',
      icon: '🌿',
      title: 'Siram & Rapikan Teras',
      hint: 'Siram tanaman sore (≥14.00) · bonus +25% bila sebelum 18.00',
      bonusPct: 25,
      bonusBeforeHour: 18,
    },
    {
      id: 'water_sejuk',
      activity: 'water',
      icon: '🌿',
      title: 'Siram Segar Sore',
      hint: 'Siram tanaman sore (≥14.00) · bonus +15% bila sebelum 17.00',
      bonusPct: 15,
      bonusBeforeHour: 17,
    },
  ],
  coffee: [
    {
      id: 'coffee_hangat',
      activity: 'coffee',
      icon: '☕',
      title: 'Seduh Kopi',
      hint: 'Traktir 1 kopi hangat ke penghuni lewat Kamar Kos',
      bonusPct: 0,
      bonusBeforeHour: 0,
    },
    {
      id: 'coffee_ramah',
      activity: 'coffee',
      icon: '☕',
      title: 'Kopi Ramah',
      hint: 'Traktir kopi hangat · bonus +25% kepuasan & rating',
      bonusPct: 25,
      bonusBeforeHour: 0,
    },
    {
      id: 'coffee_sore',
      activity: 'coffee',
      icon: '☕',
      title: 'Kopi Sore Hangat',
      hint: 'Traktir kopi hangat sebelum 18.00 · bonus +20%',
      bonusPct: 20,
      bonusBeforeHour: 18,
    },
    {
      id: 'coffee_pagi',
      activity: 'coffee',
      icon: '☕',
      title: 'Kopi Pagi Penghuni',
      hint: 'Traktir kopi hangat sebelum 12.00 · bonus +25%',
      bonusPct: 25,
      bonusBeforeHour: 12,
    },
  ],
  package: [
    {
      id: 'package_biasa',
      activity: 'package',
      icon: '📦',
      title: 'Antar Paket',
      hint: 'Tunggu paket Ojol/COD di gerbang, ambil, lalu antar ke kamar penghuni',
      bonusPct: 0,
      bonusBeforeHour: 0,
    },
    {
      id: 'package_kilat',
      activity: 'package',
      icon: '📦',
      title: 'Antar Paket Kilat',
      hint: 'Antar paket Ojol/COD · bonus +25% bila sebelum 18.00',
      bonusPct: 25,
      bonusBeforeHour: 18,
    },
    {
      id: 'package_titip',
      activity: 'package',
      icon: '📦',
      title: 'Titip Paket di Pintu',
      hint: 'Antar paket Ojol/COD · bonus +20% bila sebelum 20.00',
      bonusPct: 20,
      bonusBeforeHour: 20,
    },
    {
      id: 'package_sore',
      activity: 'package',
      icon: '📦',
      title: 'Antar Paket Sore',
      hint: 'Antar paket Ojol/COD · bonus +20% bila sebelum 19.00',
      bonusPct: 20,
      bonusBeforeHour: 19,
    },
  ],
};

/** Varian tugas hari ini untuk satu aktivitas (deterministik dari nomor hari). */
export function getDailyTaskVariant(activity: DailyTaskId, day: number): DailyTaskVariantDef {
  const pool = DAILY_TASK_VARIANTS[activity];
  const idx = hashDay(day, ACTIVITY_SALT[activity]) % pool.length;
  return pool[idx];
}

// ── P4-03: pilihan fokus target aktivitas harian ────────────────────────────

export interface DailyTaskFocusOption {
  readonly id: DailyTaskFocusId;
  readonly icon: string;
  readonly label: string;
  readonly hint: string;
  readonly boostedActivities: readonly DailyTaskId[];
  readonly bonusPct: number;
}

export const DAILY_TASK_FOCUS_OPTIONS: readonly DailyTaskFocusOption[] = [
  {
    id: 'seimbang',
    icon: '⚖️',
    label: 'Seimbang',
    hint: 'Tanpa bonus fokus — semua aktivitas harian berjalan biasa',
    boostedActivities: [],
    bonusPct: 0,
  },
  {
    id: 'bersih',
    icon: '🧹',
    label: 'Bersih & Rapi',
    hint: 'Bonus +30% hadiah untuk Sapu Halaman & Siram Tanaman hari ini',
    boostedActivities: ['sweep', 'water'],
    bonusPct: 30,
  },
  {
    id: 'sosial',
    icon: '🤝',
    label: 'Sosial & Ramah',
    hint: 'Bonus +30% untuk Traktir Kopi & Antar Paket hari ini',
    boostedActivities: ['coffee', 'package'],
    bonusPct: 30,
  },
];

export function isDailyTaskFocusId(value: unknown): value is DailyTaskFocusId {
  return value === 'seimbang' || value === 'bersih' || value === 'sosial';
}

export function getDailyTaskFocusOption(id: DailyTaskFocusId): DailyTaskFocusOption {
  for (let i = 0; i < DAILY_TASK_FOCUS_OPTIONS.length; i++) {
    if (DAILY_TASK_FOCUS_OPTIONS[i].id === id) return DAILY_TASK_FOCUS_OPTIONS[i];
  }
  return DAILY_TASK_FOCUS_OPTIONS[0];
}

type DailyTaskFocusState = Pick<GameState, 'day'> & Partial<Pick<GameState, 'dailyTaskFocus'>>;

/** Fokus target aktivitas hari ini (default 'seimbang'; pilihan kemarin otomatis reset). */
export function getDailyTaskFocus(state: DailyTaskFocusState): DailyTaskFocusId {
  const saved = state.dailyTaskFocus;
  if (!saved || saved.day !== safeDay(state.day)) return 'seimbang';
  return isDailyTaskFocusId(saved.focusId) ? saved.focusId : 'seimbang';
}

/** Simpan pilihan fokus target aktivitas harian pemain (tanpa biaya, bisa diganti). */
export function setDailyTaskFocus(state: DailyTaskFocusState, focusId: DailyTaskFocusId): boolean {
  if (!isDailyTaskFocusId(focusId)) return false;
  state.dailyTaskFocus = { day: safeDay(state.day), focusId };
  return true;
}

/** Bonus persen dari fokus pemain untuk aktivitas tertentu (0 bila tidak di-boost). */
export function getDailyTaskFocusBonusPct(state: DailyTaskFocusState, activity: DailyTaskId): number {
  const opt = getDailyTaskFocusOption(getDailyTaskFocus(state));
  return opt.boostedActivities.includes(activity) ? opt.bonusPct : 0;
}

// ── Level & bonus tugas ─────────────────────────────────────────────────────

export const DAILY_TASK_MAX_LEVEL = 100;
/** Level minimal tantangan aktivitas harian late game (bab 6 ke atas). */
export const DAILY_CHALLENGE_MIN_LEVEL = 6;

/** Level pemain versi ringan dari bab cerita yang sudah diklaim (tanpa memutasi state). */
export function getDailyTaskLevel(state: Partial<Pick<GameState, 'story' | 'testMode'>>): number {
  if (state.testMode) return Math.max(DAILY_CHALLENGE_MIN_LEVEL, 10);
  const claimed = state.story?.claimedChapters;
  const count = Array.isArray(claimed) ? claimed.length : 0;
  return Math.max(1, Math.min(DAILY_TASK_MAX_LEVEL, count + 1));
}

/**
 * Total bonus persen hadiah tugas hari ini untuk satu aktivitas:
 * bonus varian harian (bila syarat jam terpenuhi) + bonus fokus pemain.
 */
export function getDailyTaskBonusPct(state: DailyTaskVarietyState, activity: DailyTaskId): number {
  const day = safeDay(state.day);
  const hour = clampHour(state.timeOfDay ?? 24);
  const variant = getDailyTaskVariant(activity, day);
  let pct = 0;
  if (variant.bonusPct > 0 && (variant.bonusBeforeHour <= 0 || hour < variant.bonusBeforeHour)) {
    pct += variant.bonusPct;
  }
  pct += getDailyTaskFocusBonusPct(state, activity);
  return pct;
}

// ── P4-02: tugas tambahan sesuai level & fasilitas ──────────────────────────

export type DailyExtraTaskId = 'laundry' | 'dispenser' | 'pet' | 'street';
export type DailyTaskAnyId = DailyTaskId | DailyExtraTaskId;

export interface DailyExtraTaskItem {
  readonly id: DailyExtraTaskId;
  readonly icon: string;
  readonly title: string;
  readonly hint: string;
  readonly done: boolean;
}

/**
 * Tugas tambahan yang hanya muncul bila fasilitas atau level pemain sudah cukup.
 * Semua dibaca dari field state yang sudah tersimpan (save lama tetap aman).
 */
export function buildDailyExtraTasks(state: DailyTaskVarietyState): DailyExtraTaskItem[] {
  const day = safeDay(state.day);
  const chores = state.dailyChores && state.dailyChores.day === day ? state.dailyChores : undefined;
  const upgrades = state.upgrades;
  const level = getDailyTaskLevel(state);
  const out: DailyExtraTaskItem[] = [];

  // 1) Laundry Kiloan (fasilitas: Blok B + usaha Laundry sudah dibuka).
  if (upgrades?.lahan_baru && state.sideBusiness === 'laundry') {
    const served = Math.max(0, Math.floor(state.laundry?.todayCustomersServed ?? 0));
    out.push({
      id: 'laundry',
      icon: '🧺',
      title: 'Layani Laundry',
      hint: served > 0 ? 'Pelanggan laundry sudah dilayani hari ini ✓' : 'Layani minimal 1 pelanggan di Laundry hari ini',
      done: served > 0,
    });
  }

  // 2) Dispenser Galon Bersama (fasilitas: upgrade dispenser_bersama).
  if (upgrades?.dispenser_bersama) {
    const done = Boolean(chores?.galonRefilled);
    out.push({
      id: 'dispenser',
      icon: '💧',
      title: 'Isi Galon Bersama',
      hint: done ? 'Galon bersama sudah penuh hari ini ✓' : 'Isi ulang galon bersama di Kios Teras (ketuk dispenser)',
      done,
    });
  }

  // 3) Peliharaan kucing/anjing (fasilitas: hewan peliharaan diadopsi).
  const hasCat = Boolean(state.hasPetCat);
  const hasDog = Boolean(state.hasPetDog);
  if (hasCat || hasDog) {
    const done =
      (hasCat && state.petCatPettedDay === day) || (hasDog && state.petDogPettedDay === day);
    out.push({
      id: 'pet',
      icon: '🐾',
      title: 'Main dengan Peliharaan',
      hint: done
        ? 'Peliharaan sudah disayang hari ini ✓'
        : 'Elus & ajak main kucing/anjing peliharaanmu hari ini',
      done,
    });
  }

  // 4) Bantu warga sekitar (terbuka mulai level 3).
  if (level >= 3) {
    const helped = (chores?.streetHelpCount ?? 0) > 0 || (chores?.helpedStreetNpcIds?.length ?? 0) > 0;
    out.push({
      id: 'street',
      icon: '🤝',
      title: 'Bantu Warga RT 04',
      hint: helped
        ? 'Warga sekitar sudah dibantu hari ini ✓'
        : 'Sapa & bantu 1 warga di jalan/trotoar (tip +Rp 15.000)',
      done: helped,
    });
  }

  return out;
}

/** Apakah id tugas termasuk tugas tambahan (bukan 4 aktivitas inti)? */
export function isDailyExtraTaskId(value: unknown): value is DailyExtraTaskId {
  return value === 'laundry' || value === 'dispenser' || value === 'pet' || value === 'street';
}

// ── P4-05: tantangan aktivitas harian late game ─────────────────────────────

export type DailyChallengeId = 'rajin_5' | 'kopi_2' | 'warga_3' | 'jual_3';

export interface DailyChallengeDef {
  readonly id: DailyChallengeId;
  readonly icon: string;
  readonly title: string;
  readonly desc: string;
  readonly target: number;
  /** Hadiah uang dasar (ikut skala level saat diklaim). */
  readonly rewardBaseRp: number;
  readonly rewardRating: number;
}

export const DAILY_CHALLENGE_IDS: readonly DailyChallengeId[] = ['rajin_5', 'kopi_2', 'warga_3', 'jual_3'];

export const DAILY_CHALLENGE_CATALOG: Readonly<Record<DailyChallengeId, DailyChallengeDef>> = {
  rajin_5: {
    id: 'rajin_5',
    icon: '🔥',
    title: 'Rajin 5 Aktivitas',
    desc: 'Selesaikan 5 aktivitas harian apa saja hari ini (sapu, siram, kopi, laundry, dll.)',
    target: 5,
    rewardBaseRp: 30_000,
    rewardRating: 0.15,
  },
  kopi_2: {
    id: 'kopi_2',
    icon: '☕',
    title: 'Traktir 2 Kopi',
    desc: 'Traktir 2 penghuni kopi hangat hari ini',
    target: 2,
    rewardBaseRp: 25_000,
    rewardRating: 0.12,
  },
  warga_3: {
    id: 'warga_3',
    icon: '🤝',
    title: 'Bantu 3 Warga',
    desc: 'Bantu 3 warga sekitar RT 04 hari ini',
    target: 3,
    rewardBaseRp: 35_000,
    rewardRating: 0.15,
  },
  jual_3: {
    id: 'jual_3',
    icon: '🏪',
    title: 'Jual 3 Galon/Token',
    desc: 'Jual 3 galon atau token listrik di Kios Teras hari ini',
    target: 3,
    rewardBaseRp: 25_000,
    rewardRating: 0.1,
  },
};

export interface DailyChallengeInfo {
  readonly def: DailyChallengeDef;
  readonly progress: number;
  readonly done: boolean;
  readonly claimed: boolean;
  /** Kunci isi — berubah saat progres/klaim tantangan berubah. */
  readonly key: string;
}

function challengeProgress(def: DailyChallengeDef, state: DailyTaskVarietyState, day: number): number {
  const chores = state.dailyChores && state.dailyChores.day === day ? state.dailyChores : undefined;
  switch (def.id) {
    case 'rajin_5':
      return Math.max(0, Math.floor(chores?.comboCount ?? 0));
    case 'kopi_2':
      return Math.max(0, Math.floor(chores?.coffeeSoldCount ?? 0));
    case 'warga_3':
      return Math.max(0, Math.floor(chores?.streetHelpCount ?? 0));
    case 'jual_3':
      return Math.max(0, Math.floor((chores?.galonSoldCount ?? 0) + (chores?.tokenSoldCount ?? 0)));
    default:
      return 0;
  }
}

/** Tantangan harian late game hari ini (null bila pemain belum mencapai level late game). */
export function getDailyTaskChallenge(state: DailyTaskVarietyState): DailyChallengeInfo | null {
  if (getDailyTaskLevel(state) < DAILY_CHALLENGE_MIN_LEVEL) return null;
  const day = safeDay(state.day);
  const def = DAILY_CHALLENGE_CATALOG[DAILY_CHALLENGE_IDS[hashDay(day, CHALLENGE_SALT) % DAILY_CHALLENGE_IDS.length]];
  const rawProgress = challengeProgress(def, state, day);
  const progress = Math.min(def.target, rawProgress);
  const claimed = state.dailyTaskChallenge?.day === day && state.dailyTaskChallenge.claimed === true;
  return {
    def,
    progress,
    done: progress >= def.target,
    claimed,
    key: `challenge:${day}:${def.id}:${progress}:${claimed ? 1 : 0}`,
  };
}

/** Tandai hadiah tantangan harian hari ini sudah diklaim (sekali per hari). */
export function markDailyTaskChallengeClaimed(
  state: Pick<GameState, 'day'> & Partial<Pick<GameState, 'dailyTaskChallenge'>>
): void {
  state.dailyTaskChallenge = { day: safeDay(state.day), claimed: true };
}

// ── P4-04: evaluasi waktu kosong saat menunggu penghuni / pelanggan ─────────

export type IdleWaitKind =
  | 'prospective_gate'
  | 'laundry_open'
  | 'prospective_window'
  | 'prospective_before'
  | 'rent_payment';

export interface IdleWaitInfo {
  readonly active: boolean;
  readonly kind: IdleWaitKind | null;
  /** Sisa waktu jendela tunggu (jam in-game). */
  readonly hoursLeft: number;
  readonly title: string;
  readonly detail: string;
  /** Saran aktivitas yang masih bisa dikerjakan saat menunggu. */
  readonly suggestions: readonly string[];
  readonly key: string;
}

function pendingTaskLabels(state: DailyTaskVarietyState, day: number, hour: number): string[] {
  const chores = state.dailyChores && state.dailyChores.day === day ? state.dailyChores : undefined;
  const labels: string[] = [];
  if (!chores?.sweptMorning && hour < 14) labels.push('Sapu halaman');
  if (!chores?.wateredAfternoon && hour >= 14) labels.push('Siram tanaman');
  if ((chores?.coffeeSoldCount ?? 0) <= 0 && (state.rooms ?? []).some((r) => Boolean(r.tenant))) {
    labels.push('Traktir kopi');
  }
  if (!chores?.codDelivered && state.ojolOrder?.active) labels.push('Antar paket');
  const extras = buildDailyExtraTasks(state);
  for (let i = 0; i < extras.length && labels.length < 5; i++) {
    if (!extras[i].done) labels.push(extras[i].title);
  }
  return labels;
}

/**
 * Nilai "waktu kosong" pemain saat menunggu calon penghuni di gerbang,
 * menunggu calon penghuni datang, atau menunggu pelanggan Laundry.
 * Memberi tahu sisa waktu & aktivitas yang masih bisa dikerjakan sambil menunggu.
 */
export function evaluateIdleWait(state: DailyTaskVarietyState): IdleWaitInfo {
  const day = safeDay(state.day);
  const hour = clampHour(state.timeOfDay ?? 0);
  const suggestions = pendingTaskLabels(state, day, hour);
  const suggestionText = suggestions.length > 0 ? ` Sambil menunggu: ${suggestions.join(', ')}.` : '';
  const idleNone: IdleWaitInfo = {
    active: false,
    kind: null,
    hoursLeft: 0,
    title: '',
    detail: '',
    suggestions,
    key: 'idle:none',
  };

  // 1) Calon penghuni sudah menunggu di gerbang (batas 3 jam sebelum pulang).
  const prospect = state.prospectiveTenant;
  if (prospect) {
    const arrivedDay = typeof state.prospectiveArrivedDay === 'number' ? state.prospectiveArrivedDay : day;
    const arrivedHour = typeof state.prospectiveArrivedHour === 'number' ? state.prospectiveArrivedHour : hour;
    const waited = Math.max(0, (day - arrivedDay) * 24 + (hour - arrivedHour));
    const left = Math.max(0, 3 - waited);
    if (left > 0) {
      const urgent = left <= 1;
      return {
        active: true,
        kind: 'prospective_gate',
        hoursLeft: left,
        title: `⏳ Calon penghuni menunggu · sisa ${formatWaitDuration(left)}`,
        detail: urgent
          ? `⚡ ${prospect.name} hampir pulang! Sambut sekarang di gerbang sebelum batas 3 jam.${suggestionText}`
          : `${prospect.name} menunggu di gerbang — sambut sebelum batas 3 jam.${suggestionText}`,
        suggestions,
        key: `idle:gate:${day}:${Math.ceil(left * 4)}:${suggestions.length}`,
      };
    }
  }

  // 2) Laundry buka tapi belum ada pelanggan — tunggu pelanggan datang.
  const laundryOpen =
    Boolean(state.upgrades?.lahan_baru) &&
    state.sideBusiness === 'laundry' &&
    !state.laundry?.manuallyClosed &&
    isLaundryOpenTime(hour);
  if (laundryOpen) {
    const machines = state.laundry?.machines ?? [];
    let busy = false;
    for (let i = 0; i < machines.length; i++) {
      const status = machines[i].status;
      if (status !== 'idle' && status !== 'done') {
        busy = true;
        break;
      }
    }
    const waitingCustomers = state.laundry?.customers.length ?? 0;
    if (!busy && waitingCustomers === 0) {
      const hoursLeft = Math.max(0, LAUNDRY_CLOSE_HOUR - hour);
      return {
        active: true,
        kind: 'laundry_open',
        hoursLeft,
        title: `⏳ Menunggu pelanggan Laundry · buka ${formatWaitDuration(hoursLeft)} lagi`,
        detail: `Laundry buka ${LAUNDRY_OPEN_HOUR}.00–${LAUNDRY_CLOSE_HOUR}.00 — pelanggan datang bertahap.${suggestionText}`,
        suggestions,
        key: `idle:laundry:${day}:${Math.ceil(hoursLeft * 4)}:${suggestions.length}`,
      };
    }
  }

  // 3) Menunggu calon penghuni datang (hanya bila ada kamar berkasur siap huni).
  const hasReadyRoom = (state.rooms ?? []).some((r) => !r.tenant && roomHasBed(r));
  if (!prospect && hasReadyRoom) {
    const intro = day <= 1 || (state.tenantsServed ?? 0) === 0;
    const startHour = intro ? PROSPECTIVE_INTRO_START_HOUR : PROSPECTIVE_ARRIVAL_START_HOUR;
    const endHour = PROSPECTIVE_ARRIVAL_END_HOUR;
    if (hour < startHour) {
      const hoursLeft = startHour - hour;
      return {
        active: true,
        kind: 'prospective_before',
        hoursLeft,
        title: `⏳ Waktu kosong ${formatWaitDuration(hoursLeft)}`,
        detail: `Calon penghuni mulai datang ${startHour}.00.${suggestionText}`,
        suggestions,
        key: `idle:soon:${day}:${startHour}:${Math.ceil(hoursLeft * 4)}:${suggestions.length}`,
      };
    }
    if (hour < endHour) {
      const hoursLeft = endHour - hour;
      return {
        active: true,
        kind: 'prospective_window',
        hoursLeft,
        title: `⏳ Menunggu calon penghuni · sisa ${formatWaitDuration(hoursLeft)}`,
        detail: `Calon penghuni bisa datang kapan saja sampai ${endHour}.00 — sambil menunggu jangan diam saja.${suggestionText}`,
        suggestions,
        key: `idle:window:${day}:${Math.ceil(hoursLeft * 4)}:${suggestions.length}`,
      };
    }
    const hoursLeft = Math.max(0, 24 - hour) + PROSPECTIVE_ARRIVAL_START_HOUR;
    return {
      active: true,
      kind: 'prospective_before',
      hoursLeft,
      title: `⏳ Waktu kosong ${formatWaitDuration(hoursLeft)}`,
      detail: `Calon penghuni mulai datang besok ${PROSPECTIVE_ARRIVAL_START_HOUR}.00.${suggestionText}`,
      suggestions,
      key: `idle:tomorrow:${day}:${Math.ceil(hoursLeft * 4)}:${suggestions.length}`,
    };
  }

  // 4) B-16: menunggu pembayaran sewa (menunggak / janji bayar / jatuh tempo ≤1 hari).
  for (const room of state.rooms ?? []) {
    const t = room.tenant;
    if (!t) continue;
    let statusText = '';
    let daysLeft: number | null = null;
    if (t.rentStatus === 'late' || (t.missedPayments ?? 0) > 0) {
      statusText = 'menunggak';
      daysLeft =
        typeof t.politePayDay === 'number' && t.politePayDay >= day
          ? t.politePayDay - day
          : null;
    } else if (t.rentStatus === 'due') {
      statusText = 'jatuh tempo';
      daysLeft = 0;
    } else if (typeof t.politePayDay === 'number' && t.politePayDay >= day) {
      statusText = 'janji bayar';
      daysLeft = t.politePayDay - day;
    } else if (
      typeof t.nextBillDay === 'number' &&
      t.nextBillDay >= day &&
      t.nextBillDay - day <= 1
    ) {
      statusText = 'jatuh tempo';
      daysLeft = t.nextBillDay - day;
    }
    if (!statusText) continue;
    const remainText = daysLeft !== null ? ` · ${daysLeft} hari lagi` : '';
    return {
      active: true,
      kind: 'rent_payment',
      hoursLeft: daysLeft !== null ? daysLeft * 24 : 0,
      title: `⏳ Menunggu pembayaran sewa ${t.name} (Kamar ${room.id})`,
      detail: `Status ${statusText}${remainText} — sambil menunggu jangan diam saja.${suggestionText}`,
      suggestions,
      key: `idle:rent:${day}:${room.id}:${daysLeft ?? 0}:${suggestions.length}`,
    };
  }

  return idleNone;
}
