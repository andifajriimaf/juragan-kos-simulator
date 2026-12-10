// Modal backup save di layar utama: salin kode save (export) & muat dari kode
// (import). Dipindah dari `main.ts` supaya modal punya modul sendiri dan tidak
// menambah baris kelas game loop. Perilakunya tidak diubah.

import type { GameState } from '../../types.ts';
import { decodeSaveCode, encodeSaveCode, isValidSaveState } from '../../game/save/saveCode.ts';
import { SAVE_KEY, loadState } from '../../game/save/saveState.ts';
import { rotateBackup } from '../../game/save/saveBackup.ts';
import { sfx } from '../../audio/index.ts';

/** Bagian `JuraganKosGame` yang dipakai modal backup save. */
export interface SaveModalHost {
  currentState(): GameState;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  openModal(title: string, html: string): void;
  closeModal(): void;
  /** Pasang save hasil import ke game (state, tampilan pemain, nama kos, autosave). */
  applyLoadedSave(state: GameState): void;
}

/** Modal "Backup / Salin Kode Save": kode save yang bisa disalin ke Catatan/WA. */
export function openExportSaveModal(host: SaveModalHost): void {
  let code = '';
  try {
    code = encodeSaveCode(host.currentState());
  } catch {
    host.toast('Gagal membuat kode backup save.', 'danger');
    return;
  }
  host.openModal(
    'Backup / Salin Kode Save',
    `
        <div class="dialog-bubble">
          Salin kode di bawah ini lalu simpan di Catatan/WA. Kamu bisa memakainya untuk memulihkan progres di HP atau browser lain lewat <b>Muat Save (Import)</b>.
        </div>
        <textarea id="ta-export-save" readonly rows="5" style="width:100%; font-family:monospace; font-size:11px; padding:8px; border-radius:10px; border:1px solid #d6d3d1; margin:8px 0;">${code}</textarea>
        <div class="btn-row">
          <button id="btn-copy-save-code" class="btn-primary">Salin ke Clipboard</button>
          <button id="btn-close-export" class="btn-secondary">Tutup</button>
        </div>
      `
  );
  document.getElementById('btn-copy-save-code')?.addEventListener('click', async () => {
    const ta = document.getElementById('ta-export-save') as HTMLTextAreaElement | null;
    if (ta) {
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
    }
    try {
      await navigator.clipboard.writeText(code);
      sfx.playCash();
      host.toast('Kode backup save berhasil disalin!');
    } catch {
      document.execCommand('copy');
      sfx.playClick();
      host.toast('Kode dipilih — tekan Salin / Copy di perangkatmu.');
    }
  });
  document.getElementById('btn-close-export')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
  });
}

/** Modal "Muat Save (Import Backup)": tempel kode save lalu pulihkan progres. */
export function openImportSaveModal(host: SaveModalHost): void {
  host.openModal(
    'Muat Save (Import Backup)',
    `
        <div class="dialog-bubble">
          Tempelkan kode backup save yang pernah kamu salin sebelumnya untuk memulihkan progres kosanmu.
        </div>
        <textarea id="ta-import-save" rows="5" placeholder="Tempel kode backup save di sini..." style="width:100%; font-family:monospace; font-size:11px; padding:8px; border-radius:10px; border:1px solid #d6d3d1; margin:8px 0;"></textarea>
        <div class="btn-row">
          <button id="btn-apply-import-save" class="btn-success">Muat Progres Save</button>
          <button id="btn-cancel-import" class="btn-secondary">Batal</button>
        </div>
      `
  );
  document.getElementById('btn-apply-import-save')?.addEventListener('click', () => {
    const raw = ((document.getElementById('ta-import-save') as HTMLTextAreaElement | null)?.value || '').trim();
    if (!raw) {
      host.toast('Tempelkan kode backup save dulu.', 'warn');
      return;
    }
    try {
      const parsed = decodeSaveCode(raw) as GameState;
      if (!isValidSaveState(parsed)) {
        throw new Error('invalid');
      }
      // Simpan progres sekarang ke ring backup dulu, supaya salah tempel masih bisa dipulihkan.
      rotateBackup(localStorage);
      localStorage.setItem(SAVE_KEY, JSON.stringify(parsed));
      const loaded = loadState();
      if (!loaded) throw new Error('invalid');
      host.applyLoadedSave(loaded);
      sfx.playCash();
      host.closeModal();
      host.toast(`Save "${loaded.kosName}" (Hari ${loaded.day}) berhasil dimuat!`);
    } catch {
      sfx.playAlert();
      host.toast('Kode save tidak valid atau terpotong. Pastikan menyalin seluruh kodenya.', 'danger');
    }
  });
  document.getElementById('btn-cancel-import')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
  });
}
