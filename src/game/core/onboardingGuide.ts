// Panduan onboarding lanjutan (UX-03/08/09/10/12/13): tutorial penghuni pertama,
// penjelasan siklus sewa 10 hari & utang, panduan kontekstual fitur baru terbuka,
// dan hadiah menuntaskan tutorial. Semua kondisi murni dari parameter + storage
// (tanpa DOM/Three.js) supaya mudah diuji lewat `node:test`.

import type { GameState } from '../../types.ts';
import { BILLING_CYCLE_DAYS, ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { roomHasBed } from '../../data/data.ts';
import {
  canBuildBlockBFloor2,
  canBuildFloor2,
  canHireKosGuard,
  canOpenBlockB,
  canOpenLaundry,
  canUseKosTheme,
} from '../progressionRules.ts';

/** Storage minimal yang dipakai panduan (cukup `getItem`/`setItem`). */
export interface GuideStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** localStorage browser, atau null saat berjalan di Node/test tanpa DOM. */
export function defaultGuideStorage(): GuideStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export const FIRST_TENANT_TUTORIAL_KEY = 'juragan_kos_first_tenant_tutorial_v1';
export const RENT_CYCLE_GUIDE_KEY = 'juragan_kos_rent_cycle_guide_v1';
export const DEBT_GUIDE_MINUS_KEY = 'juragan_kos_debt_minus_guide_v1';
export const DEBT_GUIDE_LOAN_KEY = 'juragan_kos_debt_loan_guide_v1';
export const FEATURE_GUIDES_SEEN_KEY = 'juragan_kos_feature_guides_v1';
export const TUTORIAL_REWARD_KEY = 'juragan_kos_tutorial_reward_v1';
export const DAY1_COMPLETE_REWARD_KEY = 'juragan_kos_day1_reward_v1';
/** Penanda Panduan HP selesai (ditulis oleh `markPhoneTourDismissed` di `homeTab.ts`). */
export const PHONE_TOUR_DONE_KEY = 'juragan_kos_phone_tour_v1';
/** Penanda tur HUD selesai/terlewati (ditulis oleh `startHudOnboardingTour` di `main.ts`). */
export const HUD_TOUR_DONE_KEY = 'juragan_kos_hud_tour_v2';

/** Semua kunci storage panduan onboarding — ikut dihapus saat pemain mulai baru. */
export const ONBOARDING_GUIDE_KEYS = [
  FIRST_TENANT_TUTORIAL_KEY,
  RENT_CYCLE_GUIDE_KEY,
  DEBT_GUIDE_MINUS_KEY,
  DEBT_GUIDE_LOAN_KEY,
  FEATURE_GUIDES_SEEN_KEY,
  TUTORIAL_REWARD_KEY,
  DAY1_COMPLETE_REWARD_KEY,
] as const;

function readFlag(storage: GuideStorage | null | undefined, key: string): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeFlag(storage: GuideStorage | null | undefined, key: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, '1');
  } catch {
    // abaikan jika storage penuh/diblokir
  }
}

// ── 1) Tutorial penghuni pertama (UX-08) ─────────────────────────────────────

export type FirstTenantTutorialStage = 'idle' | 'greet' | 'place' | 'done';

export function getFirstTenantTutorialStage(
  storage: GuideStorage | null | undefined
): FirstTenantTutorialStage {
  if (!storage) return 'idle';
  try {
    const raw = storage.getItem(FIRST_TENANT_TUTORIAL_KEY);
    if (raw === 'greet' || raw === 'place' || raw === 'done') return raw;
    return 'idle';
  } catch {
    return 'idle';
  }
}

export function setFirstTenantTutorialStage(
  storage: GuideStorage | null | undefined,
  stage: FirstTenantTutorialStage
): void {
  if (!storage) return;
  try {
    storage.setItem(FIRST_TENANT_TUTORIAL_KEY, stage);
  } catch {
    // abaikan
  }
}

/** Sudah ada penghuni pertama yang menempati kamar? */
export function hasFirstTenant(state: GameState): boolean {
  if (state.tenantsServed > 0) return true;
  const rooms = state.rooms;
  for (let i = 0; i < rooms.length; i++) {
    if (rooms[i].tenant !== null) return true;
  }
  return false;
}

/** Nomor kamar kosong yang sudah punya kasur (siap ditempati calon penghuni). */
export function readyRoomIds(state: GameState): number[] {
  return state.rooms.filter((r) => !r.tenant && roomHasBed(r)).map((r) => r.id);
}

/** Mulai tutorial saat calon penghuni pertama sudah menunggu di gerbang. */
export function shouldStartFirstTenantTutorial(
  state: GameState,
  stage: FirstTenantTutorialStage
): boolean {
  return stage === 'idle' && !hasFirstTenant(state) && state.prospectiveTenant !== null;
}

export interface FirstTenantGuideCard {
  step: string;
  title: string;
  desc: string;
  actionLabel: string;
}

/** Isi kartu tutorial penghuni pertama untuk tiap langkah. */
export function firstTenantTutorialCard(
  stage: 'greet' | 'place',
  readyRooms: number[]
): FirstTenantGuideCard {
  if (stage === 'greet') {
    return {
      step: 'Panduan Penghuni Pertama (1/2)',
      title: 'Siapkan kamar & sambut calon penghuni',
      desc:
        'Calon anak kos sudah menunggu di gerbang depan (datang jam 08.00–20.00). Lengkapi dulu 1 furnitur kamar (HP → Toko Online atau Pasar RT 04 → Toko Furnitur), lalu dekati & ketuk dia untuk wawancara singkat.',
      actionLabel: 'Siap!',
    };
  }
  const roomText =
    readyRooms.length > 0
      ? `Kamar ${readyRooms.join(', ')} sudah ada kasurnya`
      : 'pilih kamar yang sudah ada kasurnya';
  return {
    step: 'Panduan Penghuni Pertama (2/2)',
    title: 'Tempatkan penghuni pertama',
    desc: `Di obrolan calon penghuni, pilih "Tempatkan di Kamar ..." (${roomText}), lalu pilih kontrak sewanya. Uang sewa langsung masuk ke m-Banking!`,
    actionLabel: 'Mengerti',
  };
}

// ── 2) Penjelasan siklus sewa 10 hari (UX-09) ───────────────────────────────

export function shouldShowRentCycleGuide(
  state: GameState,
  storage: GuideStorage | null | undefined
): boolean {
  if (readFlag(storage, RENT_CYCLE_GUIDE_KEY)) return false;
  return hasFirstTenant(state);
}

export function markRentCycleGuideSeen(storage: GuideStorage | null | undefined): void {
  writeFlag(storage, RENT_CYCLE_GUIDE_KEY);
}

export function rentCycleFacts(): {
  cycleDays: number;
  firstDueDay: number;
  nextDueDay: number;
} {
  const cycleDays = BILLING_CYCLE_DAYS;
  // Tagihan jatuh tempo di hari ke-11, 21, 31, ... (satu siklus setelah hari pertama).
  return { cycleDays, firstDueDay: cycleDays + 1, nextDueDay: cycleDays * 2 + 1 };
}

// ── 3) Penjelasan uang habis & utang (UX-10) ─────────────────────────────────

export type DebtGuideKind = 'minus' | 'loan';

export function shouldShowDebtGuide(
  state: GameState,
  kind: DebtGuideKind,
  storage: GuideStorage | null | undefined
): boolean {
  const key = kind === 'minus' ? DEBT_GUIDE_MINUS_KEY : DEBT_GUIDE_LOAN_KEY;
  if (readFlag(storage, key)) return false;
  if (kind === 'minus') return state.money < 0;
  return (state.risk?.loanBalance ?? 0) > 0;
}

export function markDebtGuideSeen(
  storage: GuideStorage | null | undefined,
  kind: DebtGuideKind
): void {
  writeFlag(storage, kind === 'minus' ? DEBT_GUIDE_MINUS_KEY : DEBT_GUIDE_LOAN_KEY);
}

export function debtGuideFacts(): {
  bankInterestPct: number;
  sharkInterestPct: number;
  criticalDays: number;
  powerCutDays: number;
} {
  return {
    bankInterestPct: Math.round(ECONOMY_CONFIG.debt.bankMonthlyInterestRate * 100),
    sharkInterestPct: Math.round(ECONOMY_CONFIG.debt.sharkMonthlyInterestRate * 100),
    criticalDays: ECONOMY_CONFIG.debt.criticalDebtDays,
    powerCutDays: ECONOMY_CONFIG.debt.powerCutDaysOnMinus,
  };
}

// ── 4) Panduan kontekstual fitur baru terbuka (UX-13) ───────────────────────

export type FeatureGuideId =
  | 'lantai_2'
  | 'lahan_baru'
  | 'blok_b_lantai_2'
  | 'staf'
  | 'laundry'
  | 'tema';

export type FeatureGuideAction = 'renovasi' | 'staf' | 'side_business';

export interface FeatureGuideDef {
  id: FeatureGuideId;
  title: string;
  desc: string;
  actionLabel: string;
  action: FeatureGuideAction;
}

export const FEATURE_GUIDES: readonly FeatureGuideDef[] = [
  {
    id: 'lantai_2',
    title: 'Lantai 2 Blok A terbuka!',
    desc: 'Kamar 101–103 sudah penuh & lengkap. Buka HP → Renovasi atau Pasar RT 04 → Toko Cat, Dekor & Material untuk bangun Lantai 2 Blok A (3 kamar baru: 201–203) dan naikkan pemasukan.',
    actionLabel: 'Buka Renovasi',
    action: 'renovasi',
  },
  {
    id: 'lahan_baru',
    title: 'Lahan Blok B terbuka!',
    desc: 'Lantai 2 Blok A sudah penuh. Buka HP → Renovasi atau Pasar RT 04 → Toko Cat, Dekor & Material untuk membeli Lahan Blok B dan membangun 3 kamar baru (301–303).',
    actionLabel: 'Buka Renovasi',
    action: 'renovasi',
  },
  {
    id: 'blok_b_lantai_2',
    title: 'Lantai 2 Blok B terbuka!',
    desc: 'Kamar 301–303 sudah penuh. Bangun Lantai 2 Blok B (kamar 401–403) plus jembatan penghubung di HP → Renovasi.',
    actionLabel: 'Buka Renovasi',
    action: 'renovasi',
  },
  {
    id: 'staf',
    title: 'Staf Kos bisa direkrut!',
    desc: 'Kamar 301–303 penuh, Kang Ujang siap menjaga kebersihan & keamanan kos. Rekrut dia di HP → Staf Kos.',
    actionLabel: 'Buka Staf Kos',
    action: 'staf',
  },
  {
    id: 'laundry',
    title: 'Laundry Kiloan terbuka!',
    desc: 'Blok B & Kang Ujang sudah siap. Buka usaha Laundry Kiloan untuk pemasukan harian tambahan dari warga sekitar. Ketuk papan di pintu untuk mulai menerima pesanan.',
    actionLabel: 'Buka Laundry',
    action: 'side_business',
  },
  {
    id: 'tema',
    title: 'Tema Fasad Kos terbuka!',
    desc: 'Kamar 201–203 sudah penuh. Ganti tema fasad kos lewat HP → Renovasi → Tema Kos atau Pasar RT 04 → Toko Cat, Dekor & Material untuk menaikkan sewa kamar.',
    actionLabel: 'Buka Renovasi',
    action: 'renovasi',
  },
];

/** Fitur ini baru saja terbuka (syaratnya terpenuhi) dan belum dipakai/dibeli? */
export function isFeatureGuideAvailable(state: GameState, id: FeatureGuideId): boolean {
  switch (id) {
    case 'lantai_2':
      return !state.upgrades.lantai_2 && canBuildFloor2(state);
    case 'lahan_baru':
      return !state.upgrades.lahan_baru && canOpenBlockB(state);
    case 'blok_b_lantai_2':
      return !state.upgrades.blok_b_lantai_2 && canBuildBlockBFloor2(state);
    case 'staf':
      return !state.staffHired && canHireKosGuard(state);
    case 'laundry':
      return state.sideBusiness !== 'laundry' && canOpenLaundry(state);
    case 'tema':
      return (
        canUseKosTheme(state) &&
        (state.kosTheme ?? 'klasik') === 'klasik' &&
        !(state.unlockedThemes ?? []).some((t) => t !== 'klasik')
      );
  }
}

const EMPTY_SEEN_GUIDES: FeatureGuideId[] = [];
const seenGuidesCache = new WeakMap<GuideStorage, { raw: string | null; ids: FeatureGuideId[] }>();

export function getSeenFeatureGuides(
  storage: GuideStorage | null | undefined
): FeatureGuideId[] {
  if (!storage) return EMPTY_SEEN_GUIDES;
  let raw: string | null = null;
  try {
    raw = storage.getItem(FEATURE_GUIDES_SEEN_KEY);
  } catch {
    return EMPTY_SEEN_GUIDES;
  }
  const cached = seenGuidesCache.get(storage);
  if (cached && cached.raw === raw) return cached.ids;
  let ids: FeatureGuideId[] = EMPTY_SEEN_GUIDES;
  if (raw) {
    try {
      const arr: unknown = JSON.parse(raw);
      if (Array.isArray(arr)) {
        ids = arr.filter(
          (x): x is FeatureGuideId =>
            typeof x === 'string' && FEATURE_GUIDES.some((g) => g.id === x)
        );
      }
    } catch {
      ids = EMPTY_SEEN_GUIDES;
    }
  }
  seenGuidesCache.set(storage, { raw, ids });
  return ids;
}

export function markFeatureGuideSeen(
  storage: GuideStorage | null | undefined,
  id: FeatureGuideId
): void {
  if (!storage) return;
  try {
    const seen = getSeenFeatureGuides(storage).slice();
    if (!seen.includes(id)) seen.push(id);
    storage.setItem(FEATURE_GUIDES_SEEN_KEY, JSON.stringify(seen));
  } catch {
    // abaikan
  }
}

/** Panduan fitur berikutnya yang siap ditampilkan (maks. satu per waktu). */
export function nextPendingFeatureGuide(
  state: GameState,
  storage: GuideStorage | null | undefined
): FeatureGuideDef | null {
  const seen = getSeenFeatureGuides(storage);
  if (seen.length >= FEATURE_GUIDES.length) return null;
  for (let i = 0; i < FEATURE_GUIDES.length; i++) {
    const def = FEATURE_GUIDES[i];
    if (seen.includes(def.id)) continue;
    if (isFeatureGuideAvailable(state, def.id)) return def;
  }
  return null;
}

// ── 5) Hadiah menuntaskan tutorial (UX-12) ────────────────────────────────────

export const TUTORIAL_REWARD_MONEY = 25_000;
export const TUTORIAL_REWARD_ENERGY = 20;

export function isTutorialRewardClaimed(storage: GuideStorage | null | undefined): boolean {
  return readFlag(storage, TUTORIAL_REWARD_KEY);
}

/** Panduan HP selesai dituntaskan pemain (bukan dilewati) — key ditulis saat selesai. */
export function hasCompletedPhoneTour(storage: GuideStorage | null | undefined): boolean {
  return readFlag(storage, PHONE_TOUR_DONE_KEY);
}

/**
 * Berikan hadiah sekali saja setelah menuntaskan tur HUD/HP.
 * Mengembalikan `{ granted: false }` jika sudah pernah diklaim.
 */
export function claimTutorialReward(
  state: GameState,
  storage: GuideStorage | null | undefined
): { granted: boolean; money: number; energy: number } {
  if (!storage || readFlag(storage, TUTORIAL_REWARD_KEY)) {
    return { granted: false, money: 0, energy: 0 };
  }
  writeFlag(storage, TUTORIAL_REWARD_KEY);
  state.money += TUTORIAL_REWARD_MONEY;
  state.energy = Math.min(100, (state.energy ?? 100) + TUTORIAL_REWARD_ENERGY);
  return { granted: true, money: TUTORIAL_REWARD_MONEY, energy: TUTORIAL_REWARD_ENERGY };
}

/** Tur HUD sudah pernah ditutup/dilewati? (dipakai untuk cek cepat, bukan hadiah). */
export function hasSeenHudTour(storage: GuideStorage | null | undefined): boolean {
  return readFlag(storage, HUD_TOUR_DONE_KEY);
}

// ── 6) Hadiah menyelesaikan Hari 1 (alur 10 menit pertama) ────────────────────

export const DAY1_REWARD_MONEY = 30_000;
export const DAY1_REWARD_ENERGY = 15;

export function isDay1CompletionRewardClaimed(
  storage: GuideStorage | null | undefined
): boolean {
  return readFlag(storage, DAY1_COMPLETE_REWARD_KEY);
}

/** Hari 1 sudah selesai (hari berganti ke Hari 2) dan hadiahnya belum pernah diklaim. */
export function shouldAwardDay1CompletionReward(
  state: GameState,
  storage: GuideStorage | null | undefined
): boolean {
  return state.day >= 2 && !readFlag(storage, DAY1_COMPLETE_REWARD_KEY);
}

/**
 * Berikan hadiah kecil sekali saja saat pemain menyelesaikan Hari 1.
 * Mengembalikan `{ granted: false }` jika sudah pernah diklaim.
 */
export function claimDay1CompletionReward(
  state: GameState,
  storage: GuideStorage | null | undefined
): { granted: boolean; money: number; energy: number } {
  if (!shouldAwardDay1CompletionReward(state, storage)) {
    return { granted: false, money: 0, energy: 0 };
  }
  writeFlag(storage, DAY1_COMPLETE_REWARD_KEY);
  state.money += DAY1_REWARD_MONEY;
  state.energy = Math.min(100, (state.energy ?? 100) + DAY1_REWARD_ENERGY);
  return { granted: true, money: DAY1_REWARD_MONEY, energy: DAY1_REWARD_ENERGY };
}
