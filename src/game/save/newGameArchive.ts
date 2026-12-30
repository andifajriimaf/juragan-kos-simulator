import { SAVE_KEY, SAVE_SLOT_KEYS } from './saveBackup.ts';
import { isValidSaveState } from './saveCode.ts';
import { unwrapStateJson } from './saveManager.ts';
import { readSlot, saveToSlot } from './saveSlots.ts';
import { getSaveWriteFailures, type SaveStorageAdapter, type SaveStorage } from './saveStorage.ts';

// Periksa payload langsung. Slot rusak atau tanpa metadata tetap milik pemain.
export function firstFreeSlot(storage: SaveStorage): number {
  try {
    return SAVE_SLOT_KEYS.findIndex(key => storage.getItem(key) === null) + 1;
  } catch {
    return -1;
  }
}

export async function archiveBeforeNewGame(
  storage: SaveStorageAdapter, hasSave: boolean, slot: number,
): Promise<boolean> {
  try {
    const failures = getSaveWriteFailures();
    await storage.flushPendingWrites();
    const raw = storage.getItem(SAVE_KEY);
    if (!hasSave) return raw === null && failures === getSaveWriteFailures();
    if (!raw || slot < 1 || firstFreeSlot(storage) !== slot) return false;
    const json = unwrapStateJson(raw);
    if (!json || !isValidSaveState(JSON.parse(json))) return false;
    if (!saveToSlot(storage, slot, Date.now(), 'Sebelum Mulai Baru')) return false;
    await storage.flushPendingWrites();
    return failures === getSaveWriteFailures() && readSlot(storage, slot) === json
      && storage.getItem(SAVE_KEY) === raw;
  } catch {
    return false;
  }
}
