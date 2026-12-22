// Preset kesulitan: mengubah modal awal, besar tagihan, dan peluang penghuni telat bayar.
// Bebas dependency supaya bisa diuji & dipakai di UI mana pun.

import type { GameState } from '../../types.ts';

export type DifficultyId = 'santai' | 'normal' | 'ketat';

export interface DifficultyPreset {
  id: DifficultyId;
  label: string;
  desc: string;
  /** Modal awal untuk game baru / reset. */
  startingMoney: number;
  /** Pengali tagihan tiap siklus 10 hari. */
  billMultiplier: number;
  /** Pengali peluang penghuni telat bayar. */
  lateChanceMultiplier: number;
  /** Rating awal kos. */
  startingRating: number;
  /** P4-44: pengali peluang event negatif acak (WiFi/lampu rusak & insiden). */
  negativeEventChanceMultiplier: number;
  /** P4-44: pengali dampak/biaya event negatif acak. */
  negativeEventImpactMultiplier: number;
  /** P4-44: pengali hadiah event positif acak (drama, event mingguan, festival). */
  positiveEventRewardMultiplier: number;
}

export const DIFFICULTY_PRESETS: Record<DifficultyId, DifficultyPreset> = {
  santai: {
    id: 'santai',
    label: 'Santai',
    desc: 'Modal awal lebih besar, tagihan ringan, penghuni jarang telat. Cocok buat main cerita tanpa tekanan.',
    startingMoney: 600_000,
    billMultiplier: 0.75,
    lateChanceMultiplier: 0.6,
    startingRating: 2.5,
    negativeEventChanceMultiplier: 0.7,
    negativeEventImpactMultiplier: 0.75,
    positiveEventRewardMultiplier: 1.15,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    desc: 'Keseimbangan standar game: modal pas-pasan, tagihan & penghuni telat apa adanya.',
    startingMoney: 350_000,
    billMultiplier: 1,
    lateChanceMultiplier: 1,
    startingRating: 2.0,
    negativeEventChanceMultiplier: 1,
    negativeEventImpactMultiplier: 1,
    positiveEventRewardMultiplier: 1,
  },
  ketat: {
    id: 'ketat',
    label: 'Ketat',
    desc: 'Modal tipis, tagihan lebih besar, penghuni lebih sering menunggak. Buat yang mau tantangan.',
    startingMoney: 200_000,
    billMultiplier: 1.25,
    lateChanceMultiplier: 1.4,
    startingRating: 1.6,
    negativeEventChanceMultiplier: 1.25,
    negativeEventImpactMultiplier: 1.35,
    positiveEventRewardMultiplier: 0.9,
  },
};

export const DIFFICULTY_ORDER: DifficultyId[] = ['santai', 'normal', 'ketat'];

export function isDifficultyId(value: unknown): value is DifficultyId {
  return value === 'santai' || value === 'normal' || value === 'ketat';
}

/** Preset aktif, default Normal untuk save lama yang belum punya field ini. */
export function getDifficulty(state: Pick<GameState, 'difficulty'>): DifficultyPreset {
  return isDifficultyId(state.difficulty) ? DIFFICULTY_PRESETS[state.difficulty] : DIFFICULTY_PRESETS.normal;
}

export function setDifficulty(state: Pick<GameState, 'difficulty'>, id: DifficultyId): DifficultyPreset {
  state.difficulty = id;
  return DIFFICULTY_PRESETS[id];
}

/** Peluang telat bayar setelah dikali preset (dijepit ke 0..0.95). */
export function scaleLateChance(chance: number, preset: DifficultyPreset): number {
  return Math.max(0, Math.min(0.95, chance * preset.lateChanceMultiplier));
}

export const DIFFICULTY_KEY = 'juragan_kos_difficulty_v1';

/** Kesulitan terpilih untuk game baru (tersimpan terpisah dari save). */
export function loadDifficultyPreference(storage?: Pick<Storage, 'getItem'>): DifficultyId {
  try {
    const raw = storage?.getItem(DIFFICULTY_KEY);
    if (isDifficultyId(raw)) return raw;
  } catch {
    // storage diblokir — pakai Normal
  }
  return 'normal';
}

export function saveDifficultyPreference(id: DifficultyId, storage?: Pick<Storage, 'setItem'>): void {
  try {
    storage?.setItem(DIFFICULTY_KEY, id);
  } catch {
    // abaikan
  }
}
