import type { GameState } from '../types.ts';

/**
 * Versi skema save saat ini.
 * - v0: save paling awal tanpa `saveVersion`.
 * - v1: save dengan `saveVersion: 1` (pra-pisah flag mogok staf & Blok B Lt.2).
 * - v2: normalisasi lantai Blok B Lt.2 (401–403), pisah flag mogok staf + tunggakan gaji,
 *       & stempel eksplisit `saveVersion = 2`.
 */
export const CURRENT_SAVE_VERSION = 2;

export function detectSaveVersion(raw: { saveVersion?: unknown } | null | undefined): number {
  const v = raw?.saveVersion;
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
    return Math.floor(v);
  }
  return 0;
}

/**
 * Jalankan langkah migrasi terversi secara berurutan (v0 -> v1 -> v2) pada state yang sudah
 * lolos normalisasi bentuk dasar. Pure function agar mudah diuji dan aman untuk save lama.
 */
export function applyVersionedSaveMigrations(state: GameState, fromVersion: number): GameState {
  if (fromVersion < 2) {
    // v1 -> v2: pastikan kamar Blok B Lt.2 (401–403) punya floor = 2 & block = 'B'
    for (const room of state.rooms) {
      if (room.id >= 400 && room.id < 500) {
        room.floor = 2;
        room.block = 'B';
      }
    }
    // v1 -> v2: pastikan tunggakan gaji staf terinisialisasi eksplisit
    if (state.risk && state.risk.unpaidStaffSalary === undefined) {
      state.risk.unpaidStaffSalary = 0;
    }
  }

  // Pertahankan versi lebih tinggi jika save berasal dari build lebih baru
  state.saveVersion = Math.max(fromVersion, CURRENT_SAVE_VERSION);
  return state;
}
