// Interaksi usaha sampingan di dunia: papan usaha (Laundry), pelanggan & mesin
// Laundry, pintu masuk ruang Laundry, dan warung tenda Bu Dewi (tempat beli
// makanan / antar titipan kresek, bukan usaha Juragan). Dipindah dari
// `performInteraction` di `main.ts` supaya tiap kelompok interaksi punya modul
// sendiri; teks & efeknya tidak diubah.

import { closeLaundryShop, openLaundryShop } from '../../game/core/laundryShop.ts';
import { formatRp } from '../../data/data.ts';
import type { GameState } from '../../types.ts';
import type { LaundryCamView } from '../../controls/camera.ts';
import { sfx } from '../../audio/index.ts';
import { LAUNDRY_BASIC_LOT, LAUNDRY_LOT } from '../../world/laundryBounds.ts';
import { launchLaundryIronMinigame, launchLaundryStainMinigame } from '../modals/laundryMinigames.ts';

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
  openRiniWa(): void;
  openSideBusinessModal(): void;
  openBuDewiWarungModal(): void;
  handleLaundryCustomerInteract(slotIdx: number): void;
  handleLaundryMachineInteract(machineIdx: number): void;
  readonly modalOpen: boolean;
  openModal(title: string, bodyHtml: string): void;
  closeModal(): void;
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

/** Papan di samping pintu. Keluar-masuk ruangan tidak mengubah status usaha. */
export function performLaundrySignInteraction(host: BusinessInteractionHost): void {
  if (host.currentState().sideBusiness !== 'laundry') return;
  if (host.currentState().laundryStaffHired) {
    host.openRiniWa();
    return;
  }
  const laundry = host.ensureLaundry();
  if (laundry.acceptingOrders) {
    closeLaundryShop(laundry);
    const pending = laundry.customers.length;
    host.toast(`Laundry tutup · ${laundry.todayCustomersServed} pelanggan · ${formatRp(laundry.todayRevenue)}` +
      (pending ? ` · ${pending} cucian masih diproses` : ''));
  } else {
    openLaundryShop(laundry);
    host.toast('Laundry buka! Pelanggan akan datang bertahap.');
  }
  sfx.playDoor(Boolean(laundry.doorOpen));
  host.syncAndSave();
}

/** Pelanggan Laundry di konter: terima pakaian atau kasir. */
export function performLaundryCustomerInteraction(host: BusinessInteractionHost, slotIdx: number): void {
  host.handleLaundryCustomerInteract(slotIdx);
}

/** Mesin cuci / pengering Laundry. */
export function performLaundryMachineInteraction(host: BusinessInteractionHost, machineIdx: number): void {
  host.handleLaundryMachineInteract(machineIdx);
}

/** Papan Pengamatan Noda: bersihkan noda pakaian kotor memakai 4 botol pembersih warna. */
export function performLaundryStainBoardInteraction(host: BusinessInteractionHost): void {
  const laundry = host.ensureLaundry();
  const held = laundry.held;
  if (!held) {
    sfx.playAlert();
    host.toast('Terima dulu pakaian kotor dari pelanggan di konter untuk diperiksa nodanya!', 'warn');
    return;
  }
  if (held.clean) {
    host.toast(
      held.ironed === false
        ? `Pakaian ${held.customerName} sudah bersih! Bawa ke Meja Setrika Uap sebelah kanan.`
        : `Pakaian ${held.customerName} sudah bersih & rapi — serahkan ke pelanggan di konter!`
    );
    return;
  }
  if (held.stainCleaned) {
    host.toast(`Noda pakaian ${held.customerName} sudah bersih! Masukkan ke Mesin Cuci yang kosong.`);
    return;
  }
  sfx.playClick();
  launchLaundryStainMinigame(host, held.customerName, (manual) => {
    held.stainCleaned = true;
    if (manual) held.stainBonus = true;
    host.toast(
      manual
        ? `Noda pakaian ${held.customerName} kinclong (+Rp 2.000 tip)! Sekarang masukkan ke Mesin Cuci.`
        : `Noda pakaian ${held.customerName} selesai dicek — masukkan ke Mesin Cuci!`
    );
    host.syncAndSave();
    host.updateLaundryServeBar();
  });
}

/** Meja Setrika Uap: setrika pakaian kering sampai licin 100% sebelum diserahkan ke kasir. */
export function performLaundryIroningInteraction(host: BusinessInteractionHost): void {
  const laundry = host.ensureLaundry();
  const held = laundry.held;
  if (!held) {
    sfx.playClick();
    host.toast('Ambil dulu pakaian kering dari mesin pengering untuk disetrika di sini!');
    return;
  }
  if (!held.clean) {
    sfx.playAlert();
    host.toast(
      held.stainCleaned === false
        ? `Pakaian ${held.customerName} masih kotor! Cek noda dulu di Papan Cek Noda lalu cuci di mesin.`
        : `Pakaian ${held.customerName} masih kotor! Cuci & keringkan dulu di Mesin Cuci.`,
      'warn'
    );
    return;
  }
  if (held.ironed) {
    host.toast(`Pakaian ${held.customerName} sudah licin & rapi! Serahkan kembali ke pelanggan di konter.`);
    return;
  }
  sfx.playClick();
  host.setLaundryCamView('ironing');
  launchLaundryIronMinigame(host, held.customerName, (manual) => {
    held.ironed = true;
    if (manual) held.ironBonus = true;
    host.setLaundryCamView('free');
    host.toast(
      manual
        ? `Kemeja ${held.customerName} licin & wangi (+Rp 2.000 tip)! Serahkan ke pelanggan di konter.`
        : `Pakaian ${held.customerName} selesai disetrika — serahkan ke pelanggan di konter!`
    );
    host.syncAndSave();
    host.updateLaundryServeBar();
  });
}

/** Pintu ruang Laundry: masuk ke dalam toko atau keluar & tutup pintu. */
export function performLaundryDoorInteraction(host: BusinessInteractionHost): void {
  const currentlyInside = host.isInsideLaundry();
  const isLux = Boolean(host.currentState().upgrades.laundry_mewah);
  if (isLux) {
    const doorCx = (LAUNDRY_LOT.doorMinX + LAUNDRY_LOT.doorMaxX) * 0.5;
    if (!currentlyInside) {
      host.setLaundryDoorOpen(true);
      sfx.playDoor(true);
      host.setLaundryCamView('free');
      host.setPlayerPos(LAUNDRY_LOT.centerX + 0.15, 0, LAUNDRY_LOT.centerZ - 0.25);
      host.setFacingYaw(0);
      host.clearWalkTarget();
      host.syncAndSave();
      host.updateLaundryServeBar();
      host.toast(host.ensureLaundry().acceptingOrders ? 'Tap pelanggan untuk menerima cucian.' : host.currentState().laundryStaffHired ? 'Laundry tutup. Cek WA Mbak Rini.' : 'Toko tutup. Ketuk papan di sebelah pintu untuk buka.');
    } else {
      host.setLaundryDoorOpen(false);
      sfx.playDoor(false);
      host.setLaundryCamView('free');
      host.setPlayerPos(doorCx, 0, LAUNDRY_LOT.doorZ + 1.25);
      host.setFacingYaw(0);
      host.clearWalkTarget();
      host.syncAndSave();
      host.updateLaundryServeBar();
      host.toast('Keluar & pintu masuk Laundry ditutup.');
    }
    return;
  }
  const basicDoorCx = (LAUNDRY_BASIC_LOT.doorMinX + LAUNDRY_BASIC_LOT.doorMaxX) * 0.5;
  if (!currentlyInside) {
    host.setLaundryDoorOpen(true);
    sfx.playDoor(true);
    host.setLaundryCamView('free');
    host.setPlayerPos(LAUNDRY_BASIC_LOT.staffHomeX, 0, LAUNDRY_BASIC_LOT.staffHomeZ);
    host.setFacingYaw(-Math.PI / 2);
    host.clearWalkTarget();
    host.syncAndSave();
    host.updateLaundryServeBar();
    host.toast(host.ensureLaundry().acceptingOrders ? 'Tap pelanggan untuk menerima cucian.' : host.currentState().laundryStaffHired ? 'Laundry tutup. Cek WA Mbak Rini.' : 'Toko tutup. Ketuk papan di sebelah pintu untuk buka.');
  } else {
    host.setLaundryDoorOpen(false);
    sfx.playDoor(false);
    host.setLaundryCamView('free');
    host.setPlayerPos(basicDoorCx, 0, LAUNDRY_BASIC_LOT.doorZ - 0.95);
    host.setFacingYaw(Math.PI);
    host.clearWalkTarget();
    host.syncAndSave();
    host.updateLaundryServeBar();
    host.toast('Keluar & pintu kios Laundry ditutup.');
  }
}

/** Warung Tenda Pecel & Sate: buka panel jajan Bu Dewi (beli makanan / ambil titipan kresek). */
export function performWarungTendaInteraction(host: BusinessInteractionHost): void {
  sfx.playClick();
  host.openBuDewiWarungModal();
}
