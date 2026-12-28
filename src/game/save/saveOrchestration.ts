import type { SaveFailureReason } from './saveManager.ts';

// Orkestrasi simpan: debounce tulis sinkron, mode tes in-memory, backup, dan
// catatan jam simpan terakhir di menu Pause. Dipindah dari `main.ts`.

export interface SaveOrchestrationHost {
  readonly testMode: boolean;
  /** Jangan menulis autosave untuk preview title sebelum run dikonfirmasi. */
  canPersist?: () => boolean;
  readonly elPauseSaveNote: HTMLElement | null;
  /** Pemain sedang menekan gerak/joystick — tulis save ditunda agar tidak memotong frame. */
  readonly isPlayerBusy?: boolean;
  /** Pergantian hari sedang berjalan bertahap — tulis save ditunda agar state setengah jadi tidak tersimpan. */
  isDayAdvancing?: () => boolean;
  /** Backup cepat sebelum envelope SaveManager ditulis. */
  backup(): void;
  /** Tulis save sekarang; `ok: false` berarti penyimpanan penuh/gagal. */
  writeNow(): { ok: boolean; reason?: SaveFailureReason };
  /** Batalkan tulis tertunda SaveManager (dipakai Mode Tes). */
  cancelPending(): void;
  /** Umumkan jam simpan terakhir ke bagian lain orkestrator. */
  onSaved(clockText: string): void;
}

export interface SaveOrchestrator {
  /** Debounce 220 ms supaya aksi beruntun tidak membekukan frame HP. */
  save(): void;
  /** Tulis save langsung tanpa menunggu debounce. */
  flushSaveNow(): boolean;
  /** Batalkan debounce dan retry saat game dibuang. */
  dispose(): void;
}

/** Selama pemain menekan gerak, tulis save ditunda paling lama selama ini agar progres tidak tertahan. */
const MAX_DEFER_MS = 4000;

export function createSaveOrchestrator(host: SaveOrchestrationHost): SaveOrchestrator {
  let debounceTimer: number | null = null;
  /** First pending request, including repeated debounce requests. */
  let pendingSince: number | null = null;
  let disposed = false;

  const markSavedNow = (): void => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const clockText = `${hh}.${mm}`;
    host.onSaved(clockText);
    if (host.elPauseSaveNote) {
      host.elPauseSaveNote.textContent = `Tersimpan otomatis · terakhir pukul ${clockText}. Dimuat lagi di tempat yang sama.`;
    }
  };

  const flushSaveNow = (): boolean => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    pendingSince = null;
    if (disposed || host.canPersist?.() === false) {
      host.cancelPending();
      return false;
    }
    // Mode Tes runs in-memory only so it NEVER overwrites the player's real progress save!
    if (host.testMode) {
      host.cancelPending();
      if (host.elPauseSaveNote) {
        host.elPauseSaveNote.textContent = 'Mode Tes aktif · progres aslimu tetap aman (tidak tertimpa).';
      }
      return false;
    }
    // Ring backup dulu (lapis terakhir bila HP mati di tengah tulis), lalu envelope SaveManager.
    // Kuota penuh ditangani SaveManager dengan mengosongkan log error lalu mencoba sekali lagi.
    host.backup();
    const result = host.writeNow();
    if (result.ok) {
      markSavedNow();
      return true;
    } else if (host.elPauseSaveNote) {
      host.elPauseSaveNote.textContent = result.reason === 'unavailable'
        ? 'Penyimpanan browser tidak tersedia — progres sementara di memori. Ekspor save sebelum menutup game.'
        : 'Peringatan: gagal menyimpan ke penyimpanan browser (kuota penuh).';
    }
    return false;
  };

  /**
   * Tulis save yang tidak mendesak. Saat pemain sedang bergerak, serialisasi state
   * (ratusan KB) bisa memotong frame, jadi ditunda sampai dia berhenti — dengan batas
   * `MAX_DEFER_MS` supaya progres tidak pernah tertahan terlalu lama.
   */
  const flushWhenIdle = (): void => {
    const dayAdvancing = host.isDayAdvancing?.() ?? false;
    if (host.isPlayerBusy || dayAdvancing) {
      const remaining = MAX_DEFER_MS - (Date.now() - (pendingSince ?? Date.now()));
      if (remaining > 0) {
        if (debounceTimer !== null) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          debounceTimer = null;
          flushWhenIdle();
        }, Math.min(400, remaining));
        return;
      }
    }
    flushSaveNow();
  };

  const save = (): void => {
    if (disposed || host.canPersist?.() === false) return;
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
    }
    const now = Date.now();
    pendingSince ??= now;
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      flushWhenIdle();
    }, Math.max(0, Math.min(220, MAX_DEFER_MS - (now - pendingSince))));
  };

  const dispose = (): void => {
    disposed = true;
    pendingSince = null;
    if (debounceTimer !== null) clearTimeout(debounceTimer);
    debounceTimer = null;
    host.cancelPending();
  };

  return { save, flushSaveNow, dispose };
}
