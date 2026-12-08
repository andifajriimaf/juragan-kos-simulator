// Chapter checkpoint ("ulang dari awal bab" saat bangkrut).
// Disimpan di kunci localStorage sendiri supaya save utama tidak menyimpan
// salinan kedua seluruh state (dulu `chapterCheckpointJson` menempel di GameState
// sehingga ukuran save jadi ±2x).
// Bebas dependency agar bisa diuji dengan storage tiruan.

export const CHECKPOINT_KEY = 'juragan_kos_checkpoint_v1';

export interface CheckpointStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ChapterCheckpoint {
  level: number;
  savedAt: number;
  /** JSON GameState saat bab dimulai (tanpa field checkpoint). */
  state: string;
}

export function readCheckpoint(storage: CheckpointStorage): ChapterCheckpoint | null {
  try {
    const raw = storage.getItem(CHECKPOINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ChapterCheckpoint;
    if (!parsed || typeof parsed.level !== 'number' || typeof parsed.state !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCheckpoint(storage: CheckpointStorage, level: number, stateJson: string, savedAt = Date.now()): void {
  try {
    storage.setItem(CHECKPOINT_KEY, JSON.stringify({ level, savedAt, state: stateJson }));
  } catch {
    /* kuota penuh: checkpoint hanya bonus, jangan sampai mengganggu simpan utama */
  }
}

export function clearCheckpoint(storage: CheckpointStorage): void {
  try {
    storage.removeItem(CHECKPOINT_KEY);
  } catch {
    /* ignore */
  }
}

/** Hapus field checkpoint lama dari state (migrasi save versi sebelumnya). */
export function stripLegacyCheckpoint<T extends { chapterCheckpointJson?: string; chapterCheckpointLevel?: number }>(
  state: T
): T {
  if (state.chapterCheckpointJson === undefined && state.chapterCheckpointLevel === undefined) return state;
  const next = { ...state };
  delete next.chapterCheckpointJson;
  delete next.chapterCheckpointLevel;
  return next;
}
