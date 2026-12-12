// Modal "Buku Panduan Juragan": tab Kontrol / Alur / Etika / Ekspansi + tombol
// putar ulang tur HUD. Dipindah dari `main.ts` supaya modal punya modul sendiri;
// isi tabnya tetap dari `src/ui/help/helpContent.ts`.

import { renderHelpModalHtml, type HelpTab } from '../help/helpContent.ts';
import type { SettingsTab } from '../settings/settingsContent.ts';
import { sfx } from '../../audio/index.ts';

/** Bagian `JuraganKosGame` yang dipakai modal panduan. */
export interface HelpModalHost {
  elModalBody: HTMLElement;
  openModal(title: string, html: string): void;
  closeModal(): void;
  getHelpTab(): HelpTab;
  setHelpTab(tab: HelpTab): void;
  startHudOnboardingTour(force?: boolean): void;
  /** Kembali ke Pengaturan (tab Save & Panduan) — pintu masuk utama buku panduan. */
  openSettingsModal(tab?: SettingsTab): void;
}

/** Buka buku panduan pada tab tertentu (default: tab terakhir yang dipilih). */
export function openHelpModal(host: HelpModalHost, tab?: HelpTab): void {
  if (tab) host.setHelpTab(tab);
  const active = host.getHelpTab();

  host.openModal('Buku Panduan Juragan', renderHelpModalHtml(active));

  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-help-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.playClick();
      openHelpModal(host, btn.dataset.helpTab as HelpTab);
    });
  });

  document.getElementById('btn-help-back-settings')?.addEventListener('click', () => {
    sfx.playClick();
    host.openSettingsModal('save');
  });

  document.getElementById('btn-help-replay-tour')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
    host.startHudOnboardingTour(true);
  });
}
