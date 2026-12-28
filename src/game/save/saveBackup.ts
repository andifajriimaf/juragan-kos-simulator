// Rotating save backups: if the main save is ever corrupted mid-write, the last good copies survive.
// Kept dependency-free so it can be unit-tested with any storage implementation.
import { getDefaultSaveStorage, type SaveStorage } from './saveStorage.ts';

export type { SaveStorage };

export const SAVE_KEY = 'juragan_kos_save_v1';
export const SAVE_SLOT_KEYS = [
  'juragan_kos_slot_1',
  'juragan_kos_slot_2',
  'juragan_kos_slot_3',
] as const;

export const SAVE_BACKUP_KEYS = [
  'juragan_kos_save_backup_1',
  'juragan_kos_save_backup_2',
  'juragan_kos_save_backup_3',
] as const;

/** Pure backup-ring rotation, usable with any storage for testing. */
export function rotateBackup(storage: SaveStorage) {
  const current = storage.getItem(SAVE_KEY);
  if (!current) return;
  rotateCurrentBackup(storage, current);
}

function rotateCurrentBackup(storage: SaveStorage, current: string): void {
  for (let i = SAVE_BACKUP_KEYS.length - 1; i > 0; i--) {
    const prev = storage.getItem(SAVE_BACKUP_KEYS[i - 1]);
    if (prev) storage.setItem(SAVE_BACKUP_KEYS[i], prev);
    else storage.removeItem(SAVE_BACKUP_KEYS[i]);
  }
  storage.setItem(SAVE_BACKUP_KEYS[0], current);
}

/** Shift the current save into the backup ring before overwriting it. Throttled to once a minute. */
let lastBackupAt = 0;
export function backupCurrentSave(storage: SaveStorage = getDefaultSaveStorage()) {
  try {
    const now = Date.now();
    if (now - lastBackupAt < 60_000) return;
    const current = storage.getItem(SAVE_KEY);
    if (!current) return;
    lastBackupAt = now;
    // The existing save can be hundreds of KB. Read it once rather than
    // fetching the full synchronous localStorage value twice in this frame.
    rotateCurrentBackup(storage, current);
  } catch {
    /* storage full or unavailable: saving the main copy still has priority */
  }
}
