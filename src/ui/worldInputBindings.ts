// Binding klik dunia 3D, tombol sentuh (interact/tanam), dan pintasan keyboard.
// Interaksi dunia diblokir ketika overlay atau panduan mengambil alih input.

import * as THREE from 'three';
import type { InteractableInfo } from '../types.ts';
import { sfx } from '../audio/index.ts';
import { closeLeftLotFishingOverlay, isLeftLotFishingOverlayOpen } from './modals/leftLotFishingModal.ts';

export interface WorldInputBindingsHost {
  readonly started: boolean;
  readonly modalOpen: boolean;
  readonly dialogueVisible: boolean;
  readonly pakRtIntroLocked: boolean;
  readonly hudTourActive: boolean;
  readonly photoModeActive: boolean;
  readonly playerActivityActive: boolean;
  readonly currentTarget: InteractableInfo | null;
  readonly elTouchInteract: HTMLElement;
  readonly btnPlaceCarriedPlant: HTMLElement;
  readonly btnCancelCarriedPlant: HTMLElement;
  readonly elPauseOverlay: HTMLElement;
  readonly canvasEl: HTMLCanvasElement;
  readonly camera: THREE.PerspectiveCamera;
  readonly raycaster: THREE.Raycaster;
  readonly rayNdc: THREE.Vector2;
  readonly rayWorldPos: THREE.Vector3;
  readonly interactables: THREE.Object3D[];
  readonly isCameraModeIsometric: boolean;
  readonly wasDragging: boolean;
  readonly playerPos: THREE.Vector3;
  readonly uiAbortSignal: AbortSignal;
  readonly phoneVisible: boolean;

  toggleCameraMode(): 'isometric' | 'third_person';
  performInteraction(info: InteractableInfo): void;
  isInteractableSkipped(info: InteractableInfo): boolean;
  /** Cari objek interaktif dalam radius jari (mode sentuh, UX-50); null di desktop. */
  pickTouchInteractableAt?(clientX: number, clientY: number): InteractableInfo | null;
  exitPhotoMode(): void;
  closePauseMenu(): void;
  closeModal(): void;
  openPauseMenu(): void;
  openShopModal(): void;
  closePhone(): void;
  openPhone(): void;
  openRoomsModal(): void;
  toast(msg: string): void;
  placeCarriedPlant(): void;
  cancelCarryingPlant(): void;
}

function isWorldInteractionBlocked(host: WorldInputBindingsHost): boolean {
  return !host.started || host.modalOpen || host.dialogueVisible || host.playerActivityActive ||
    host.pakRtIntroLocked || host.hudTourActive || host.photoModeActive ||
    host.phoneVisible || !host.elPauseOverlay.classList.contains('hidden');
}

function isEditingText(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  return !!element && (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' ||
    element.tagName === 'SELECT' || element.isContentEditable);
}

export function bindWorldClick(host: WorldInputBindingsHost): void {
  // Click / Tap on 3D world: interact directly or walk to clicked ground point!
  host.canvasEl.addEventListener('click', (e) => {
    if (isWorldInteractionBlocked(host) || host.wasDragging) return;

    if (host.isCameraModeIsometric) {
      const rect = host.canvasEl.getBoundingClientRect();
      const isRot = document.body.classList.contains('auto-landscape-rotated');
      const ndc = host.rayNdc.set(
        isRot
          ? ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1
          : ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
        isRot
          ? ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
          : -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
      );
      host.raycaster.setFromCamera(ndc, host.camera);
      host.raycaster.far = 45;

      // 1. Did user click an interactable object directly?
      const objHits = host.raycaster.intersectObjects(host.interactables, true);
      for (const hit of objHits) {
        let visible = true;
        let cur: THREE.Object3D | null = hit.object;
        while (cur) {
          if (!cur.visible) {
            visible = false;
            break;
          }
          cur = cur.parent;
        }
        if (!visible) continue;
        const info = hit.object.userData.interactable as InteractableInfo | undefined;
        if (info && !host.isInteractableSkipped(info)) {
          hit.object.getWorldPosition(host.rayWorldPos);
          const dist = Math.hypot(
            host.rayWorldPos.x - host.playerPos.x,
            host.rayWorldPos.z - host.playerPos.z
          );
          const dy = Math.abs(host.rayWorldPos.y - (host.playerPos.y + 0.9));
          const maxDist =
            info.kind === 'garden_bench' ||
            info.kind === 'elevator' ||
            info.kind === 'side_business' ||
            info.kind === 'laundry_customer' ||
            info.kind === 'laundry_machine' ||
            info.kind === 'laundry_stain_board' ||
            info.kind === 'laundry_ironing' ||
            info.kind === 'street_npc'
              ? 5.5
              : 3.6;
          if (dist <= maxDist && dy <= 2.2) {
            // Pintu depan bisa menutupi kucing dari sudut kamera isometrik.
            const nearby = info.kind === 'owner_room_exit'
              ? host.pickTouchInteractableAt?.(e.clientX, e.clientY) : null;
            host.performInteraction(nearby?.kind === 'pet_cat' ? nearby : info);
          }
          return;
        }
      }

      // Tap-to-walk dihapus — pergerakan karakter murni lewat joystick / WASD
      // Fallback mode sentuh: objek kecil (saklar/router/papan) tetap kena walau jari meleset.
      const nearbyPick = host.pickTouchInteractableAt?.(e.clientX, e.clientY) ?? null;
      if (nearbyPick) {
        host.performInteraction(nearbyPick);
      }
      return;
    }

    // Mode sentuh: utamakan objek yang jatuh di dekat jari, lalu target raycast depan.
    const picked = host.pickTouchInteractableAt?.(e.clientX, e.clientY) ?? null;
    if (picked) {
      host.performInteraction(picked);
      return;
    }
    if (host.currentTarget) {
      host.performInteraction(host.currentTarget);
    }
  }, { signal: host.uiAbortSignal });
}

export function bindTouchButtons(host: WorldInputBindingsHost): void {
  // Touch interact button
  host.elTouchInteract.addEventListener('click', () => {
    if (host.currentTarget && !isWorldInteractionBlocked(host)) {
      host.performInteraction(host.currentTarget);
    }
  }, { signal: host.uiAbortSignal });
  host.btnPlaceCarriedPlant.addEventListener('click', () => {
    if (!isWorldInteractionBlocked(host)) host.placeCarriedPlant();
  }, { signal: host.uiAbortSignal });
  host.btnCancelCarriedPlant.addEventListener('click', () => {
    if (!isWorldInteractionBlocked(host)) host.cancelCarryingPlant();
  }, { signal: host.uiAbortSignal });
}

export function bindKeyboardShortcuts(host: WorldInputBindingsHost): void {
  // Keyboard shortcuts
  window.addEventListener(
    'keydown',
    (e) => {
      if (!host.started || host.pakRtIntroLocked || e.repeat || e.isComposing) return;
      if (e.code !== 'Escape' && isEditingText(e.target)) return;
      // Panduan Awal: HUD hanya disorot, semua shortcut HUD ditahan sampai tur selesai.
      if (host.hudTourActive) return;
      if (host.photoModeActive) {
        // Saat Mode Foto hanya Esc yang aktif (kamera bebas pakai drag + WASD/Q/E).
        if (e.code === 'Escape') {
          sfx.playClick();
          host.exitPhotoMode();
        }
        return;
      }
      // Hanya tutup lapisan teratas. Esc saat mancing tidak sekaligus membuka jeda.
      if ((e.code === 'Escape' || e.code === 'KeyX') && isLeftLotFishingOverlayOpen() &&
          !host.modalOpen && !host.dialogueVisible && !host.phoneVisible && host.elPauseOverlay.classList.contains('hidden')) {
        e.preventDefault();
        closeLeftLotFishingOverlay();
        return;
      }
      if (e.code === 'Escape') {
        if (!host.elPauseOverlay.classList.contains('hidden')) {
          host.closePauseMenu();
          return;
        }
        if (host.modalOpen || host.dialogueVisible) {
          host.closeModal();
          return;
        }
        host.openPauseMenu();
        return;
      }
      if (e.code === 'KeyB') {
        if (host.modalOpen) host.closeModal();
        else host.openShopModal();
        return;
      }
      if (e.code === 'KeyP') {
        if (host.phoneVisible) host.closePhone();
        else host.openPhone();
        return;
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        if (host.modalOpen) host.closeModal();
        else host.openRoomsModal();
        return;
      }
      if (e.code === 'KeyV' && !isWorldInteractionBlocked(host)) {
        sfx.playClick();
        const mode = host.toggleCameraMode();
        host.toast(mode === 'isometric' ? 'Kamera: Diorama Isometrik' : 'Kamera: Third-Person Dekat');
        return;
      }
      if ((e.code === 'KeyE' || e.code === 'KeyF') && !isWorldInteractionBlocked(host) && host.currentTarget) {
        host.performInteraction(host.currentTarget);
      }
    },
    { signal: host.uiAbortSignal }
  );
}
