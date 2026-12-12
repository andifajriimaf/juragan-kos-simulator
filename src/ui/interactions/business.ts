// Interaksi usaha sampingan di dunia: papan usaha (Laundry/Warung), pelanggan &
// mesin Laundry, pintu masuk ruang Laundry, warung tenda Bu Dewi, dan pelanggan
// warung. Dipindah dari `performInteraction` di `main.ts` supaya tiap kelompok
// interaksi punya modul sendiri; teks & efeknya tidak diubah.

import type { GameState } from '../../types.ts';
import type { LaundryCamView } from '../../controls/camera.ts';
import { sfx } from '../../audio/index.ts';
import { LAUNDRY_LOT } from '../../world/laundryBounds.ts';

/** Bagian `JuraganKosGame` yang dipakai interaksi usaha sampingan. */
export interface BusinessInteractionHost {
  currentState(): GameState;
  ensureLaundry(): NonNullable<GameState['laundry']>;
  isInsideLaundry(): boolean;
  setLaundryDoorOpen(open: boolean): void;
  setLaundryCamView(view: LaundryCamView): void;
  setPlayerPos(x: number, y: number, z: number): void;
  setFacingYaw(yaw: number): void;
  clearWalkTarget(): void;
  updateLaundryServeBar(): void;
  openLaundryPanelModal(): void;
  openSideBusinessModal(): void;
  openBuDewiWarungModal(): void;
  handleLaundryCustomerInteract(slotIdx: number): void;
  handleLaundryMachineInteract(machineIdx: number): void;
  handleWarungCustomerInteract(slotIdx: number): void;
  spendEnergy(amount: number): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
}

/** Papan usaha sampingan: buka panel Laundry atau modal pilih usaha. */
export function performSideBusinessInteraction(host: BusinessInteractionHost): void {
  sfx.playClick();
  if (host.currentState().sideBusiness === 'laundry') {
    host.openLaundryPanelModal();
  } else {
    host.openSideBusinessModal();
  }
}

/** Pelanggan Laundry di konter: terima pakaian atau kasir. */
export function performLaundryCustomerInteraction(host: BusinessInteractionHost, slotIdx: number): void {
  host.handleLaundryCustomerInteract(slotIdx);
}

/** Mesin cuci / pengering Laundry. */
export function performLaundryMachineInteraction(host: BusinessInteractionHost, machineIdx: number): void {
  host.handleLaundryMachineInteract(machineIdx);
}

/** Pintu ruang Laundry: masuk ke dalam toko atau keluar & tutup pintu. */
export function performLaundryDoorInteraction(host: BusinessInteractionHost): void {
  const currentlyInside = host.isInsideLaundry();
  const doorCx = (LAUNDRY_LOT.doorMinX + LAUNDRY_LOT.doorMaxX) * 0.5;
  if (!currentlyInside) {
    host.setLaundryDoorOpen(true);
    sfx.playDoor(true);
    host.setLaundryCamView('overview');
    host.setPlayerPos(doorCx, 0, LAUNDRY_LOT.doorZ - 1.15);
    host.setFacingYaw(Math.PI);
    host.clearWalkTarget();
    host.syncAndSave();
    host.updateLaundryServeBar();
    host.toast('Masuk ke ruang Laundry! Siap melayani pelanggan.');
  } else {
    host.setLaundryDoorOpen(false);
    sfx.playDoor(false);
    host.setLaundryCamView('overview');
    host.setPlayerPos(doorCx, 0, LAUNDRY_LOT.doorZ + 1.25);
    host.setFacingYaw(0);
    host.clearWalkTarget();
    host.syncAndSave();
    host.updateLaundryServeBar();
    host.toast('Keluar & pintu masuk Laundry ditutup.');
  }
}

/** Warung Tenda Pecel & Sate: buka panel jajan Bu Dewi. */
export function performWarungTendaInteraction(host: BusinessInteractionHost): void {
  sfx.playClick();
  host.openBuDewiWarungModal();
}

/** Pelanggan warung: makan waktu (energi) lalu layani di kasir. */
export function performWarungCustomerInteraction(host: BusinessInteractionHost, slotIdx: number): void {
  host.spendEnergy(3);
  host.handleWarungCustomerInteract(slotIdx);
}
