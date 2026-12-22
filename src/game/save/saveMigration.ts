import type { GameState } from '../../types.ts';

/**
 * Versi skema save saat ini.
 * - v0: save paling awal tanpa `saveVersion`.
 * - v1: save dengan `saveVersion: 1` (pra-pisah flag mogok staf & Blok B Lt.2).
 * - v2: normalisasi lantai Blok B Lt.2 (401–403), pisah flag mogok staf + tunggakan gaji,
 *       & stempel eksplisit `saveVersion = 2`.
 * - v3: kanopi motor dihapus dari katalog dekor; uang pembeliannya dikembalikan ke save lama.
 * - v4: nama default pemain "Pemilik Pria/Wanita" dinormalkan menjadi "Pria/Wanita".
 */
export const CURRENT_SAVE_VERSION = 4;

/** Harga Kanopi Parkiran Motor yang dulu ada di katalog dekor (dikembalikan saat migrasi v3). */
export const MOTOR_CANOPY_REFUND = 550_000;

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

  if (fromVersion < 3) {
    // v2 -> v3: Kanopi Parkiran Motor dihapus dari katalog. Pemain yang sudah membelinya
    // dulu tidak boleh rugi, jadi uangnya dikembalikan sekali saat save dimigrasikan.
    const legacyDecor = state.yardDecor as Partial<Record<string, boolean>> | undefined;
    if (legacyDecor?.motor_canopy) {
      delete legacyDecor.motor_canopy;
      state.money = (state.money ?? 0) + MOTOR_CANOPY_REFUND;
    }
  }

  if (fromVersion < 4) {
    // v3 -> v4: buang kata "Pemilik" dari nama default lama. Nama pilihan pemain dibiarkan.
    if (state.player?.name === 'Pemilik Pria') state.player.name = 'Pria';
    else if (state.player?.name === 'Pemilik Wanita') state.player.name = 'Wanita';
  }

  // Pertahankan versi lebih tinggi jika save berasal dari build lebih baru
  state.saveVersion = Math.max(fromVersion, CURRENT_SAVE_VERSION);
  return state;
}
