// Aturan tidur & energi harian (Item #7: kurangi dead time & longgarkan energi).
// Pure logic tanpa DOM/Three.js agar mudah diuji unit test.

import type { GameState } from '../../types.ts';

/** Jam paling awal pemain boleh memilih istirahat/tidur lebih awal (dengan konfirmasi). */
export const EARLY_SLEEP_HOUR = 18;

/** Jam tidur reguler tanpa perlu konfirmasi tidur lebih awal. */
export const NORMAL_SLEEP_HOUR = 21;

/** Jam batas pagi sebelum siklus tidur dianggap malam sebelumnya. */
export const SLEEP_CUTOFF_MORNING_HOUR = 5;

/**
 * Pengurangan energi saat berlari keliling kos (% per detik).
 * Dilonggarkan dari 2.1%/dtk menjadi 1.35%/dtk agar jalan/keliling kos terasa lebih santai.
 */
export const SPRINT_ENERGY_DRAIN_PER_SEC = 1.35;

/** Ambang minimum energi saat berlari (tidak pernah menguras sampai 0%). */
export const SPRINT_ENERGY_FLOOR = 8;

/** Apakah Juragan sudah boleh tidur di kasur Rumah Juragan pada jam/energi saat ini. */
export function canSleepNow(timeOfDay: number, energy = 100, testMode = false): boolean {
  return (
    timeOfDay >= EARLY_SLEEP_HOUR ||
    timeOfDay < SLEEP_CUTOFF_MORNING_HOUR ||
    energy <= 0 ||
    Boolean(testMode)
  );
}

/**
 * True jika pemain memilih tidur pada jendela istirahat awal (18.00–20.59) saat energi masih > 0
 * dan bukan Mode Tes — sehingga perlu konfirmasi singkat agar tidak sengaja melewati malam.
 */
export function needsEarlySleepConfirmation(
  timeOfDay: number,
  energy = 100,
  testMode = false
): boolean {
  if (testMode || energy <= 0) return false;
  return timeOfDay >= EARLY_SLEEP_HOUR && timeOfDay < NORMAL_SLEEP_HOUR;
}

/** Hitung energi baru setelah berlari selama `dt` detik. */
export function computeSprintEnergyAfter(currentEnergy: number, dt: number): number {
  const safeEnergy = Number.isFinite(currentEnergy) ? currentEnergy : 100;
  const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
  return Math.max(SPRINT_ENERGY_FLOOR, safeEnergy - safeDt * SPRINT_ENERGY_DRAIN_PER_SEC);
}

/**
 * True jika usaha Laundry masih memiliki cucian/pelanggan aktif yang belum selesai
 * (pelanggan menunggu, cucian sedang dipegang, atau mesin masih berjalan/menunggu diambil).
 */
export function hasActiveLaundryWork(state: GameState): boolean {
  if (state.sideBusiness !== 'laundry') return false;
  const laundry = state.laundry;
  if (!laundry) return false;
  if (laundry.held != null) return true;
  if (Array.isArray(laundry.customers) && laundry.customers.length > 0) return true;
  if (Array.isArray(laundry.machines) && laundry.machines.some((m) => m.status !== 'idle')) {
    return true;
  }
  return false;
}
