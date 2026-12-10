// Save slot (3 slot manual) di samping save aktif + ring backup otomatis.
// Slot hanya menyalin isi save aktif, jadi save aktif tetap satu sumber kebenaran.
// Bebas dependency agar bisa diuji dengan storage tiruan.

import { SAVE_KEY, type SaveStorage } from './saveBackup.ts';

export const SAVE_SLOT_KEYS = [
  'juragan_kos_slot_1',
  'juragan_kos_slot_2',
  'juragan_kos_slot_3',
] as const;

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

/** Info ringkas tiap slot; null kalau slot kosong atau isinya rusak. */
export function listSaveSlots(storage: SaveStorage): (SaveSlotInfo | null)[] {
  return SAVE_SLOT_KEYS.map((key, i) => {
    try {
      const raw = storage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { state?: string; savedAt?: number; note?: string } | Record<string, unknown>;
      // Format baru: { savedAt, note?, state: "<json GameState>" }. Format lama: GameState langsung.
      const stateJson =
        typeof (parsed as { state?: unknown }).state === 'string'
          ? ((parsed as { state: string }).state)
          : raw;
      const savedAt = typeof (parsed as { savedAt?: unknown }).savedAt === 'number'
        ? (parsed as { savedAt: number }).savedAt
        : 0;
      const rawNote = typeof (parsed as { note?: unknown }).note === 'string'
        ? (parsed as { note: string }).note.trim()
        : '';
      const state = JSON.parse(stateJson) as { kosName?: string; day?: number; rating?: number };
      if (!state || typeof state.day !== 'number') return null;
      return {
        index: i + 1,
        kosName: String(state.kosName || 'Kos Berkah'),
        day: state.day,
        rating: typeof state.rating === 'number' ? state.rating : 0,
        savedAt,
        ...(rawNote ? { note: rawNote } : {}),
      };
    } catch {
      return null;
    }
  });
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
    return true;
  } catch {
    return false;
  }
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
    if (typeof parsed.state === 'string') return parsed.state;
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
}
