// Save slot (3 slot manual) di samping save aktif + ring backup otomatis.
// Slot hanya menyalin isi save aktif, jadi save aktif tetap satu sumber kebenaran.
// Bebas dependency agar bisa diuji dengan storage tiruan.

import { SAVE_KEY, SAVE_SLOT_KEYS, type SaveStorage } from './saveBackup.ts';
import { readSlotMetaIndex, unwrapStateJson, writeSlotMetaIndex } from './saveManager.ts';

export { SAVE_SLOT_KEYS } from './saveBackup.ts';

export const SAVE_SLOT_COUNT = SAVE_SLOT_KEYS.length;

export interface SaveSlotInfo {
  /** 1..3 */
  index: number;
  kosName: string;
  day: number;
  rating: number;
  savedAt: number;
  /** Nama / catatan opsional buatan pemain (mis. "Sebelum beli Blok B"). */
  note?: string;
}

/** Ringkasan ringan tiap slot dari indeks metadata; payload HANYA di-parse sekali untuk slot lawas (lalu diindeks). */
export function listSaveSlots(storage: SaveStorage): (SaveSlotInfo | null)[] {
  const meta = readSlotMetaIndex(storage);
  let indexDirty = false;
  const result = SAVE_SLOT_KEYS.map((key, i) => {
    if (meta[i]) {
      // Indeks ada — tidak perlu menyentuh payload sama sekali.
      return meta[i];
    }
    try {
      const raw = storage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { state?: string; savedAt?: number; note?: string } | Record<string, unknown>;
      const noteRaw = typeof (parsed as { note?: unknown }).note === 'string' ? (parsed as { note: string }).note.trim() : '';
      const savedAt = typeof (parsed as { savedAt?: unknown }).savedAt === 'number'
        ? (parsed as { savedAt: number }).savedAt
        : 0;
      // Wrapper slot lama { savedAt, note?, state } atau envelope SaveManager langsung.
      const innerState = typeof (parsed as { state?: unknown }).state === 'string'
        ? unwrapStateJson((parsed as { state: string }).state) ?? (parsed as { state: string }).state
        : unwrapStateJson(raw) ?? raw;
      const stateJson = innerState;
      const state = JSON.parse(stateJson) as { kosName?: string; day?: number; rating?: number };
      if (!state || typeof state.day !== 'number') return null;
      const info: SaveSlotInfo = {
        index: i + 1,
        kosName: String(state.kosName || 'Kos Berkah'),
        day: state.day,
        rating: typeof state.rating === 'number' ? state.rating : 0,
        savedAt,
        ...(noteRaw ? { note: noteRaw } : {}),
      };
      meta[i] = info;
      indexDirty = true;
      return info;
    } catch {
      return null;
    }
  });
  if (indexDirty) writeSlotMetaIndex(storage, result);
  return result;
}

/** Perbarui satu entri indeks metadata slot (dipakai saveToSlot/deleteSlot). */
function patchSlotMeta(storage: SaveStorage, index: number, info: SaveSlotInfo | null): void {
  const meta = readSlotMetaIndex(storage);
  const at = index - 1;
  if (at < 0 || at >= SAVE_SLOT_KEYS.length) return;
  meta[at] = info;
  writeSlotMetaIndex(storage, meta);
}

/** Salin save aktif ke slot. Mengembalikan false kalau belum ada save aktif. */
export function saveToSlot(storage: SaveStorage, index: number, savedAt = Date.now(), note?: string): boolean {
  const key = SAVE_SLOT_KEYS[index - 1];
  if (!key) return false;
  const current = storage.getItem(SAVE_KEY);
  if (!current) return false;
  const cleanNote = typeof note === 'string' ? note.trim().slice(0, 40) : '';
  try {
    const payload = cleanNote ? { savedAt, note: cleanNote, state: current } : { savedAt, state: current };
    storage.setItem(key, JSON.stringify(payload));
  } catch {
    return false;
  }
  // Perbarui indeks metadata dari save yang baru saja disalin (parse sekali, saat simpan saja).
  try {
    const state = JSON.parse(unwrapStateJson(current) ?? current) as { kosName?: string; day?: number; rating?: number };
    if (state && typeof state.day === 'number') {
      patchSlotMeta(storage, index, {
        index,
        kosName: String(state.kosName || 'Kos Berkah'),
        day: state.day,
        rating: typeof state.rating === 'number' ? state.rating : 0,
        savedAt,
        ...(cleanNote ? { note: cleanNote } : {}),
      });
    }
  } catch { /* payload tetap tersimpan; indeks menyusul saat listSaveSlots berikutnya */ }
  return true;
}

/**
 * Ambil isi slot untuk dimuat. Save aktif TIDAK ditimpa di sini —
 * pemanggil yang mem-backup lalu menulis ke SAVE_KEY.
 */
export function readSlot(storage: SaveStorage, index: number): string | null {
  const key = SAVE_SLOT_KEYS[index - 1];
  if (!key) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { state?: unknown };
    // Envelope SaveManager / format slot lama sama-sama membungkus state sebagai string.
    if (typeof parsed.state === 'string') {
      return unwrapStateJson(parsed.state) ?? parsed.state;
    }
    // Format lama: isi slot adalah GameState langsung.
    return raw;
  } catch {
    return null;
  }
}

export function deleteSlot(storage: SaveStorage, index: number): void {
  const key = SAVE_SLOT_KEYS[index - 1];
  if (!key) return;
  try {
    storage.removeItem(key);
  } catch {
    /* ignore */
  }
  patchSlotMeta(storage, index, null);
}
