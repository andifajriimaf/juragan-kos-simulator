// SaveManager: envelope aman + validasi unknown + metadata slot ringan, di atas sistem save lama.
// GameState/migrasi/backup ring TIDAKdiganti — hanya cara tulis/baca dan indeks metadata slot.
import { SAVE_KEY, SAVE_BACKUP_KEYS, SAVE_SLOT_KEYS, type SaveStorage } from './saveBackup.ts';
import { getDefaultSaveStorage } from './saveStorage.ts';
import type { SaveSlotInfo } from './saveSlots.ts';
import { CURRENT_SAVE_VERSION } from './saveMigration.ts';
import type { GameState } from '../../types.ts';

export interface SaveEnvelope {
  schemaVersion: number;
  savedAt: number;
  state: string;
}

export const SLOT_META_INDEX_KEY = 'juragan_kos_slot_meta_v1';
export const SLOT_COUNT = SAVE_SLOT_KEYS.length;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Parse envelope { schemaVersion, savedAt, state }; null untuk format lama/data rusak. */
export function parseEnvelope(raw: string | null): SaveEnvelope | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (typeof parsed.state !== 'string') return null;
    if (!isFiniteNumber(parsed.schemaVersion) || !isFiniteNumber(parsed.savedAt)) return null;
    return { schemaVersion: parsed.schemaVersion, savedAt: parsed.savedAt, state: parsed.state };
  } catch {
    return null;
  }
}

/** State JSON mentah dari envelope / format lama. */
export function unwrapStateJson(raw: string | null): string | null {
  if (!raw) return null;
  const env = parseEnvelope(raw);
  return env ? env.state : raw;
}

/**
 * Validasi ringan atas unknown hasil JSON.parse. Longgar untuk save lawas:
 * floor/block boleh belum ada (migrasi akan mengisinya), tapi bila ada harus valid.
 */
export function isPlausibleGameState(v: unknown): v is GameState {
  if (!isRecord(v)) return false;
  if (!Array.isArray(v.rooms) || v.rooms.length === 0) return false;
  for (const r of v.rooms as unknown[]) {
    if (!isRecord(r) || !isFiniteNumber(r.id)) return false;
    if (r.floor !== undefined && r.floor !== 1 && r.floor !== 2) return false;
    if (r.block !== undefined && r.block !== 'A' && r.block !== 'B') return false;
    if (r.furniture !== undefined && r.furniture !== null && !isRecord(r.furniture)) return false;
    if (r.tenant !== null && r.tenant !== undefined && !isRecord(r.tenant)) return false;
  }
  if (v.laundry !== undefined && v.laundry !== null) {
    if (!isRecord(v.laundry)) return false;
    if (v.laundry.machines !== undefined && !Array.isArray(v.laundry.machines)) return false;
  }
  return true;
}

export type SaveWriteResult =
  | { ok: true; savedAt: number }
  | { ok: false; reason: 'quota' | 'unavailable' };

/** Jeda percobaan ulang setelah tulis gagal (1 dtk, 4 dtk, 10 dtk) sebelum menyerah. */
export const SAVE_RETRY_DELAYS_MS = [1_000, 4_000, 10_000] as const;

export interface SaveManagerOptions {
  /** Dipanggil sekali saat percobaan ulang berhasil (mis. untuk menghapus peringatan gagal simpan). */
  onRetrySucceeded?: () => void;
  /** Override jeda retry (dipakai unit test agar tidak menunggu detik nyata). */
  retryDelaysMs?: readonly number[];
}

/** setTimeout yang tidak menahan proses Node tetap hidup saat dijalankan di unit test. */
function scheduleUnrefedTimeout(fn: () => void, delay: number): ReturnType<typeof setTimeout> {
  const timer = setTimeout(fn, delay);
  const maybeUnref = timer as unknown as { unref?: () => void };
  maybeUnref.unref?.();
  return timer;
}

/** Indeks metadata slot: ringkasan ringan tanpa mem-parse payload. */
export function readSlotMetaIndex(storage: SaveStorage): (SaveSlotInfo | null)[] {
  const empty: (SaveSlotInfo | null)[] = Array.from({ length: SLOT_COUNT }, () => null);
  try {
    const raw = storage.getItem(SLOT_META_INDEX_KEY);
    if (!raw) return empty;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return empty;
    return empty.map((_, i) => {
      const m: unknown = parsed[i];
      if (!isRecord(m) || !isFiniteNumber(m.day) || !isFiniteNumber(m.savedAt)) return null;
      return {
        index: i + 1,
        kosName: typeof m.kosName === 'string' ? m.kosName : 'Kos Berkah',
        day: m.day,
        rating: isFiniteNumber(m.rating) ? m.rating : 0,
        savedAt: m.savedAt,
        ...(typeof m.note === 'string' && m.note.trim() ? { note: m.note.trim().slice(0, 40) } : {}),
      };
    });
  } catch {
    return empty;
  }
}

export function writeSlotMetaIndex(storage: SaveStorage, meta: (SaveSlotInfo | null)[]): void {
  try {
    storage.setItem(SLOT_META_INDEX_KEY, JSON.stringify(meta.map((m) => (m ? {
      kosName: m.kosName, day: m.day, rating: m.rating, savedAt: m.savedAt, ...(m.note ? { note: m.note } : {}),
    } : null))));
  } catch { /* metadata gagal tidak boleh menggagalkan penyimpanan payload */ }
}

export class SaveManager {
  private storage: SaveStorage;
  private onQuotaRecover?: () => void;
  private onQuotaError?: () => void;
  private onRetrySucceeded?: () => void;
  private readonly retryDelaysMs: readonly number[];
  private debounceTimer: number | null = null;
  private dirty = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryAttempts = 0;
  private pendingRaw: string | null = null;

  constructor(
    storage: SaveStorage = getDefaultSaveStorage(),
    onQuotaRecover?: () => void,
    onQuotaError?: () => void,
    options?: SaveManagerOptions
  ) {
    this.storage = storage;
    this.onQuotaRecover = onQuotaRecover;
    this.onQuotaError = onQuotaError;
    this.onRetrySucceeded = options?.onRetrySucceeded;
    this.retryDelaysMs = options?.retryDelaysMs ?? SAVE_RETRY_DELAYS_MS;
  }

  /** Serialize -> envelope -> storage. Hanya dari milestone/lifecycle, tidak per-frame. */
  writeNow(state: GameState): SaveWriteResult {
    this.clearDebounce();
    // Tulis baru selalu mengalahkan percobaan ulang payload lama (isinya sudah basi).
    this.clearRetry();
    const savedAt = Date.now();
    const raw = JSON.stringify({
      schemaVersion: CURRENT_SAVE_VERSION, savedAt, state: JSON.stringify(state),
    } satisfies SaveEnvelope);
    try {
      this.storage.setItem(SAVE_KEY, raw);
      this.dirty = false;
      return { ok: true, savedAt };
    } catch {
      try {
        this.onQuotaRecover?.();
        this.storage.setItem(SAVE_KEY, raw);
        this.dirty = false;
        return { ok: true, savedAt };
      } catch {
        this.onQuotaError?.();
        // Kuota bisa pulih sendiri (mis. cache browser dibersihkan): coba lagi dengan jeda naik.
        this.scheduleRetry(raw);
        return { ok: false, reason: 'quota' };
      }
    }
  }

  /** Jadwalkan percobaan tulis ulang pertama untuk payload yang baru gagal. */
  private scheduleRetry(raw: string): void {
    if (this.retryTimer !== null) return;
    this.pendingRaw = raw;
    this.retryAttempts = 0;
    this.queueRetry();
  }

  private queueRetry(): void {
    const delay = this.retryDelaysMs[this.retryAttempts];
    const raw = this.pendingRaw;
    if (delay === undefined || raw === null) {
      this.clearRetry();
      return;
    }
    this.retryTimer = scheduleUnrefedTimeout(() => {
      this.retryTimer = null;
      if (this.pendingRaw === null) return;
      try {
        this.storage.setItem(SAVE_KEY, this.pendingRaw);
        this.clearRetry();
        this.onRetrySucceeded?.();
      } catch {
        this.retryAttempts += 1;
        this.queueRetry();
      }
    }, delay);
  }

  private clearRetry(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.pendingRaw = null;
    this.retryAttempts = 0;
  }

  /** Auto-save event-driven dengan debounce 220ms (pengganti timer manual di main.ts). */
  scheduleSave(getState: () => GameState): void {
    this.dirty = true;
    this.clearDebounce();
    this.debounceTimer = window.setTimeout(() => {
      this.debounceTimer = null;
      this.writeNow(getState());
    }, 220);
  }

  /** Flush sinkron untuk visibilitychange/pagehide. */
  flushNow(getState: () => GameState): SaveWriteResult {
    if (!this.dirty) {
      this.clearDebounce();
      return { ok: true, savedAt: Date.now() };
    }
    return this.writeNow(getState());
  }

  cancelPending(): void {
    this.clearDebounce();
    this.clearRetry();
    this.dirty = false;
  }

  private clearDebounce(): void {
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  /** Baca state JSON utama, jatuh ke backup berurutan bila rusak. */
  readStateJson(): string | null {
    for (const key of [SAVE_KEY, ...SAVE_BACKUP_KEYS]) {
      let raw: string | null = null;
      try { raw = this.storage.getItem(key); } catch { return null; }
      if (!raw) continue;
      const stateJson = unwrapStateJson(raw);
      if (!stateJson) continue;
      let parsed: unknown;
      try { parsed = JSON.parse(stateJson); } catch { continue; }
      if (isPlausibleGameState(parsed)) return stateJson;
    }
    return null;
  }
}
