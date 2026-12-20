// Orkestrasi simpan: debounce tulis sinkron, mode tes in-memory, backup, dan
// catatan jam simpan terakhir di menu Pause. Dipindah dari `main.ts`.

export interface SaveOrchestrationHost {
  readonly testMode: boolean;
  readonly elPauseSaveNote: HTMLElement | null;
  /** Backup cepat sebelum envelope SaveManager ditulis. */
  backup(): void;
  /** Tulis save sekarang; `ok: false` berarti penyimpanan penuh/gagal. */
  writeNow(): { ok: boolean };
  /** Batalkan tulis tertunda SaveManager (dipakai Mode Tes). */
  cancelPending(): void;
  /** Umumkan jam simpan terakhir ke bagian lain orkestrator. */
  onSaved(clockText: string): void;
}

export interface SaveOrchestrator {
  /** Debounce 220 ms supaya aksi beruntun tidak membekukan frame HP. */
  save(): void;
  /** Tulis save langsung tanpa menunggu debounce. */
  flushSaveNow(): void;
}

export function createSaveOrchestrator(host: SaveOrchestrationHost): SaveOrchestrator {
  let debounceTimer: number | null = null;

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

  const flushSaveNow = (): void => {
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    // Mode Tes runs in-memory only so it NEVER overwrites the player's real progress save!
    if (host.testMode) {
      host.cancelPending();
      if (host.elPauseSaveNote) {
        host.elPauseSaveNote.textContent = 'Mode Tes aktif · progres aslimu tetap aman (tidak tertimpa).';
      }
      return;
    }
    // Ring backup dulu (lapis terakhir bila HP mati di tengah tulis), lalu envelope SaveManager.
    // Kuota penuh ditangani SaveManager dengan mengosongkan log error lalu mencoba sekali lagi.
    host.backup();
    const result = host.writeNow();
    if (result.ok) {
      markSavedNow();
    } else if (host.elPauseSaveNote) {
      host.elPauseSaveNote.textContent = 'Peringatan: gagal menyimpan ke penyimpanan browser (kuota penuh).';
    }
  };

  const save = (): void => {
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      flushSaveNow();
    }, 220);
  };

  return { save, flushSaveNow };
}
