// Interaksi area luar: duduk di kursi taman/gazebo (sambil ngobrol dengan anak
// kos yang duduk di sebelah), lift Lantai 1 ⇄ Lantai 2, dan kurir Ojol yang
// mengantar paket ke gerbang. Dipindah dari `performInteraction` di `main.ts`
// supaya tiap kelompok interaksi punya modul sendiri; semua posisi duduk, syarat
// lift, dan teksnya tidak diubah.

import type { GameState, InteractableInfo } from '../../types.ts';
import { FLOOR2_Y } from '../../world/KosWorld.ts';
import { pickAvailableSideSeat } from '../../world/tenantRoam.ts';
import { sfx } from '../../audio/index.ts';

/** Bagian `JuraganKosGame` yang dipakai interaksi kursi taman, lift, & kurir. */
export interface OutdoorHost {
  currentState(): GameState;
  /** Posisi pemain saat ini (untuk memilih sisi kursi & tahu lantai lift). */
  playerXZ(): { x: number; y: number; z: number };
  isSitting(): boolean;
  standUp(): void;
  /** Dudukkan pemain di kursi (x, y, z, rotasi). */
  sitAt(x: number, y: number, z: number, rot: number): void;
  teleportTo(x: number, y: number, z: number, rot: number): void;
  setPlayerSitting(sitting: boolean): void;
  /** Kursi yang sedang dipakai / dipesan anak kos. */
  getOccupiedBenchSeats(): [number, number, number][];
  /** Anak kos yang duduk persis di sebelah posisi ini. */
  findSeatedTenantNear(x: number, z: number): number | null;
  /** Arahkan lift ke lantai tujuan (1 / 2). */
  setElevatorTargetFloor(floor: 1 | 2): void;
  isOjolReadyForPickup(): boolean;
  playPlayerGesture(gesture: 'nod', duration?: number): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
}

/** Kursi taman / gazebo / kursi tepi kolam: duduk, ngobrol, atau berdiri. */
export function performBenchInteraction(host: OutdoorHost, target: InteractableInfo): void {
  sfx.playClick();
  if (host.isSitting()) {
    host.standUp();
    host.setPlayerSitting(false);
    host.toast('Berdiri dari kursi taman.');
    return;
  }
  // Pick one of the 2 side seats (matching NPC bench slots), NEVER overlapping a seated tenant!
  const pPos = host.playerXZ();
  const occupiedSeats = host.getOccupiedBenchSeats();
  const pickSideSeat = (a: [number, number, number], b: [number, number, number]) =>
    pickAvailableSideSeat(pPos.x, pPos.z, a, b, occupiedSeats);
  let seat: [number, number, number] | null;
  let seatY = 0.0;
  let seatToast = 'Duduk santai di kursi tepi kolam. Tekan E/klik lagi atau gerakkan joystick untuk berdiri.';
  if (target.id === 'gazebo_taman') {
    seat = pickSideSeat([-5.15, 3.62, Math.PI], [-5.15, 1.98, 0]);
    seatY = 0.24;
    seatToast = 'Duduk santai di Gazebo Taman. Tekan E/klik lagi atau gerakkan joystick untuk berdiri.';
  } else if (target.id === 'garden_bench_pond_l') {
    seat = pickSideSeat([4.48, 1.25, Math.PI / 2], [4.48, 2.05, Math.PI / 2]);
  } else if (target.id === 'garden_bench_pond_r') {
    seat = pickSideSeat([10.42, 1.25, -Math.PI / 2], [10.42, 2.05, -Math.PI / 2]);
  } else if (host.currentState().upgrades.kolam_mewah) {
    seat = pickSideSeat([4.48, 1.25, Math.PI / 2], [4.48, 2.05, Math.PI / 2]);
  } else {
    seat = pickSideSeat([-4.68, 3.22, Math.PI], [-3.92, 3.22, Math.PI]);
  }
  if (!seat) {
    sfx.playAlert();
    host.toast('Kursi sedang penuh dipakai anak kos! Tunggu ada sisi yang kosong ya.', 'warn');
    return;
  }
  // Sitting is only possible from the front of the bench — clicking it from behind
  // (direct raycast click) is rejected with a direction instead of teleporting the player.
  {
    const dx = pPos.x - seat[0];
    const dz = pPos.z - seat[1];
    const distC = Math.hypot(dx, dz);
    if (distC > 0.55) {
      const dot = (dx / distC) * Math.sin(seat[2]) + (dz / distC) * Math.cos(seat[2]);
      if (dot < -0.08) {
        sfx.playAlert();
        host.toast('Itu belakang kursi — keliling ke depannya dulu ya!', 'warn');
        return;
      }
    }
  }
  host.sitAt(seat[0], seatY, seat[1], seat[2]);
  host.setPlayerSitting(true);
  const companionIdx = host.findSeatedTenantNear(seat[0], seat[1]);
  const companion = companionIdx !== null ? host.currentState().rooms[companionIdx]?.tenant : null;
  if (companion) {
    const h = host.currentState().timeOfDay;
    const greet =
      h < 11
        ? 'Pagi Juragan! Adem banget duduk santai di sini.'
        : h < 15
          ? 'Siang Juragan, istirahat sebentar dulu ya!'
          : h < 18.5
            ? 'Sore Juragan, anginnya sejuk banget di sini!'
            : 'Malam Juragan, enak banget santai bareng di teras!';
    host.toast(`💬 ${companion.name}: "${greet}"`);
  } else {
    host.toast(seatToast);
  }
}

/** Lift Lantai 1 ⇄ Lantai 2 (butuh Lantai 2 & Blok B terbuka). */
export function performElevatorInteraction(host: OutdoorHost, target: InteractableInfo): void {
  const st = host.currentState();
  if (!st.upgrades.lantai_2 || !st.upgrades.lahan_baru) return;
  const goingUp = target.id === 'elevator_f1' || host.playerXZ().y < 1.8;
  sfx.playCash();
  host.setPlayerSitting(false);
  if (goingUp) {
    host.setElevatorTargetFloor(2);
    const destX = st.upgrades.blok_b_lantai_2 ? 7.25 : 5.45;
    host.teleportTo(destX, FLOOR2_Y, -2.15, 0);
    host.toast('Ding! Lift tiba di Lantai 2.');
  } else {
    host.setElevatorTargetFloor(1);
    host.teleportTo(7.25, 0, -2.2, 0);
    host.toast('Ding! Lift tiba di Lantai 1.');
  }
}

/** Kurir Ojol di gerbang: ambil paket setelah ojol siap. */
export function performOjolCourierInteraction(host: OutdoorHost): void {
  const order = host.currentState().ojolOrder;
  if (!order || !order.active || order.pickedUp) return;
  if (!host.isOjolReadyForPickup()) {
    sfx.playAlert();
    host.toast('Tunggu ojol turun dari motor & buka bagasi belakang dulu ya!', 'warn');
    return;
  }
  if (order && order.active && !order.pickedUp) {
    order.pickedUp = true;
    order.placedAtDoor = false;
    order.notifiedViaWa = false;
    const room = host.currentState().rooms[order.roomIndex];
    sfx.playPlace();
    host.playPlayerGesture('nod', 0.8);
    host.toast(
      `${order.itemLabel} untuk ${order.tenantName} (Kamar ${room?.id ?? ''}) sudah di tanganmu! Antar ke Kamar ${room?.id ?? ''} (atau taruh di depan pintunya).`
    );
    host.syncAndSave();
  }
}
