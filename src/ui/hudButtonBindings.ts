// Binding tombol HUD utama & menu Pause (Kamera, Foto, Tidur, Laundry, modal).
// Dipindah dari `main.ts` supaya orkestrator tidak lagi memegang wiring DOM.
// Perilaku, urutan listener, dan teks toast tidak diubah.

import { sfx } from '../audio/index.ts';
import { LAUNDRY_BASIC_LOT, LAUNDRY_LOT } from '../world/laundryBounds';
import type { LaundryCamView } from '../controls/camera';
import { applyHudModeToBody, setHudMode } from './settings/hudMode.ts';

/** Kemampuan orkestrator yang dipakai binding HUD & Pause. */
export interface HudBindingsHost {
  readonly started: boolean;
  readonly modalOpen: boolean;
  readonly pakRtIntroLocked: boolean;
  readonly cameraPanelOpen: boolean;
  readonly isTestMode: boolean;
  readonly hasMewahLaundry: boolean;
  readonly elTouchSprint: HTMLButtonElement | null;
  readonly elPauseOverlay: HTMLElement;
  readonly elModalBack: HTMLElement | null;
  readonly elModalBackdrop: HTMLElement;

  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  openPhone(): void;
  openRooms?: () => void;
  openBagModal?: () => void;
  openFastTravelMap?: () => void;
  setCameraPanelOpen(open: boolean): void;
  toggleCameraMode(): 'third_person' | 'isometric';
  togglePhotoMode(): void;
  exitPhotoMode(): void;
  startSleepSequence(): void;
  openPauseMenu(): void;
  closePauseMenu(): void;
  toggleSprintLock(): boolean;
  setSprintLockedVisual(locked: boolean): void;
  updateLaundryServeBar(): void;
  setLaundryCamView(view: LaundryCamView, facingYaw?: number): void;
  movePlayerTo(x: number, z: number, facingYaw: number): void;
  clearWalkTarget(): void;
  handleLaundryCustomerInteract(index: number, fromDialogue: boolean): void;
  handleLaundryMachineInteract(index: number, fromDialogue: boolean): void;
  save(): void;
  closeModal(): void;
  openSettingsModal(tab?: 'save'): void;
  openHelpModal(): void;
  returnToMainMenu(): void;
  setModalBackToPause(value: boolean): void;
}

/** Binding tombol HUD utama: HP, kamera, foto, tidur, lari, pause, bar laundry. */
export function bindMainHudButtons(host: HudBindingsHost): void {
  document.getElementById('btn-phone')!.addEventListener('click', () => {
    if (host.pakRtIntroLocked) return;
    sfx.playClick();
    host.openPhone();
  });

  document.getElementById('btn-hud-bag')?.addEventListener('click', () => {
    if (host.pakRtIntroLocked) return;
    sfx.playClick();
    host.openBagModal?.();
  });

  document.getElementById('hud-zone-badge')?.addEventListener('click', () => {
    if (host.pakRtIntroLocked) return;
    sfx.playClick();
    host.openFastTravelMap?.();
  });

  document.getElementById('hud-rooms-pill')?.addEventListener('click', () => {
    if (host.pakRtIntroLocked) return;
    sfx.playClick();
    if (host.openRooms) host.openRooms();
    else host.openPhone();
  });

  document.getElementById('btn-hud-show')?.addEventListener('click', () => {
    if (host.pakRtIntroLocked) return;
    sfx.playClick();
    setHudMode('lengkap', localStorage);
    applyHudModeToBody('lengkap', document.body.classList);
    host.toast('HUD ditampilkan lagi.', 'ok');
  });

  document.getElementById('btn-cam-menu')?.addEventListener('click', () => {
    if (host.pakRtIntroLocked) return;
    sfx.playClick();
    host.setCameraPanelOpen(!host.cameraPanelOpen);
  });

  document.getElementById('btn-cam')!.addEventListener('click', () => {
    if (host.pakRtIntroLocked) return;
    sfx.playClick();
    const mode = host.toggleCameraMode();
    host.toast(mode === 'isometric' ? 'Kamera: Diorama Isometrik' : 'Kamera: Third-Person Dekat');
  });

  document.getElementById('btn-hud-photo')?.addEventListener('click', () => {
    if (host.pakRtIntroLocked) return;
    sfx.playClick();
    host.togglePhotoMode();
  });

  document.getElementById('btn-exit-photo-mode')?.addEventListener('click', () => {
    sfx.playClick();
    host.exitPhotoMode();
  });

  const elTouchSprint = host.elTouchSprint;
  if (elTouchSprint) {
    elTouchSprint.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    elTouchSprint.addEventListener('click', (e) => {
      e.stopPropagation();
      if (host.pakRtIntroLocked) return;
      sfx.playClick();
      const active = host.toggleSprintLock();
      host.setSprintLockedVisual(active);
      elTouchSprint.classList.toggle('active', active);
      elTouchSprint.textContent = active ? '🏃 Lari: ON' : '🏃 Lari';
    });
  }

  document.getElementById('btn-sleep')!.addEventListener('click', () => {
    if (host.pakRtIntroLocked) return;
    sfx.playClick();
    host.startSleepSequence();
  });

  document.getElementById('btn-settings')!.addEventListener('click', () => {
    if (host.pakRtIntroLocked) return;
    sfx.playClick();
    host.openPauseMenu();
  });

  document.getElementById('laundry-serve-bar')?.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement)?.closest('button') as HTMLButtonElement | null;
    if (!target) return;
    if (target.dataset.lbarView) {
      sfx.playClick();
      const v = target.dataset.lbarView as LaundryCamView;
      if (v === 'machines') host.setLaundryCamView(v, Math.PI);
      else if (v === 'counter') host.setLaundryCamView(v, 0);
      else if (v === 'ironing') host.setLaundryCamView(v, Math.PI / 2);
      else host.setLaundryCamView(v);
      host.updateLaundryServeBar();
      return;
    }
    if (target.dataset.lbarExit) {
      sfx.playClick();
      if (host.hasMewahLaundry) {
        host.movePlayerTo(LAUNDRY_LOT.centerX - 1.65, LAUNDRY_LOT.doorZ + 1.25, 0);
      } else {
        host.movePlayerTo(
          (LAUNDRY_BASIC_LOT.doorMinX + LAUNDRY_BASIC_LOT.doorMaxX) * 0.5,
          LAUNDRY_BASIC_LOT.doorZ - 0.95,
          Math.PI
        );
      }
      host.clearWalkTarget();
      host.updateLaundryServeBar();
      return;
    }
    if (target.dataset.lbarCust !== undefined) {
      host.handleLaundryCustomerInteract(Number(target.dataset.lbarCust), false);
      host.updateLaundryServeBar();
      return;
    }
    if (target.dataset.lbarMach !== undefined) {
      host.handleLaundryMachineInteract(Number(target.dataset.lbarMach), false);
      host.updateLaundryServeBar();
    }
  });
}

/** Binding tombol menu Pause & modal (Lanjut, Simpan, Panduan, Pengaturan, Menu Utama). */
export function bindPauseMenuButtons(host: HudBindingsHost): void {
  const pauseMuteBtn = document.getElementById('btn-pause-mute');
  pauseMuteBtn?.addEventListener('click', () => {
    const nextMuted = !sfx.settings.muted;
    sfx.updateSettings({ muted: nextMuted });
    if (pauseMuteBtn) {
      pauseMuteBtn.textContent = nextMuted ? '🔇' : '🔊';
      pauseMuteBtn.classList.toggle('muted', nextMuted);
      pauseMuteBtn.setAttribute('aria-pressed', String(nextMuted));
    }
    if (!nextMuted) sfx.playClick();
    host.toast(nextMuted ? 'Audio dibisukan.' : 'Audio dinyalakan kembali.');
  });

  document.getElementById('btn-pause-resume')?.addEventListener('click', () => {
    sfx.playClick();
    host.closePauseMenu();
  });
  document.getElementById('btn-pause-save')?.addEventListener('click', () => {
    sfx.playClick();
    if (host.isTestMode) {
      host.toast('Mode Tes aktif — progres tes tidak menimpa save asli.', 'warn');
      return;
    }
    host.save();
    host.closePauseMenu();
    host.setModalBackToPause(true);
    host.openSettingsModal('save');
  });
  document.getElementById('btn-pause-exit-test')?.addEventListener('click', () => {
    sfx.playClick();
    window.location.reload();
  });
  document.getElementById('btn-pause-guide')?.addEventListener('click', () => {
    sfx.playClick();
    host.closePauseMenu();
    host.setModalBackToPause(true);
    host.openHelpModal();
  });
  document.getElementById('btn-pause-settings')?.addEventListener('click', () => {
    sfx.playClick();
    host.closePauseMenu();
    host.setModalBackToPause(true);
    host.openSettingsModal();
  });
  host.elModalBack?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
    host.openPauseMenu();
  });
  document.getElementById('btn-pause-mainmenu')?.addEventListener('click', () => {
    sfx.playClick();
    host.save();
    host.elPauseOverlay.classList.add('hidden');
    host.returnToMainMenu();
  });
  host.elPauseOverlay?.addEventListener('click', (e) => {
    if (e.target === host.elPauseOverlay) {
      sfx.playClick();
      host.closePauseMenu();
    }
  });

  document.getElementById('modal-close')!.addEventListener('click', () => {
    if (host.pakRtIntroLocked) {
      host.toast('Selesaikan obrolan dengan Pak RT dulu ya!', 'warn');
      return;
    }
    sfx.playClick();
    host.closeModal();
  });

  host.elModalBackdrop.addEventListener('click', (e) => {
    if (host.pakRtIntroLocked) return;
    if (e.target === host.elModalBackdrop) host.closeModal();
  });
}
