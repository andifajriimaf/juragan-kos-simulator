// Event tamu jam malam: tamu hilang saat pagi, patroli acak jam 20:00 (peluang
// lebih kecil bila ada CCTV gerbang), & Kang Ujang menertibkan tamu tanpa izin
// saat jam tugas (06:00–23:00). Dipisah dari main.ts; host menyediakan state & aksi.

import type { GameState } from '../../types';
import { sfx } from '../../audio/index';

/** Bagian JuraganKosGame yang dibaca & ditulis event tamu jam malam. */
export interface NightGuestTickHost {
  readonly state: GameState;
  readonly world: {
    despawnNightGuestImmediate(): void;
    syncState(state: GameState): void;
    isStaffNearNightGuest(): boolean;
    playStaffGesture(gesture: 'shake', duration?: number): void;
    playNightGuestGesture(gesture: 'shake', duration?: number): void;
  };
  clampRating(delta: number): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  pushWaSimple(
    roomIndex: number,
    text: string,
    senderOverride?: { name: string; role: string }
  ): void;
  syncAndSave(): void;
}

export function tickNightGuestEventsState(
  host: NightGuestTickHost,
  prevHour: number,
  curHour: number
): void {
  // Tamu malam tidak boleh tersisa di pagi/siang hari (06:00-19:30)
  if (host.state.nightGuest.active && host.state.timeOfDay >= 6 && host.state.timeOfDay < 19.5) {
    host.state.nightGuest.active = false;
    host.world.despawnNightGuestImmediate();
  }

  // Night patrol event at 20:00 if tenants exist
  if (prevHour < 20 && curHour >= 20 && !host.state.nightGuest.active) {
    const occupied = host.state.rooms.filter((r) => r.tenant);
    const guestChance = host.state.upgrades.cctv_gerbang ? 0.25 : 0.6;
    if (occupied.length > 0 && Math.random() < guestChance) {
      const picked = occupied[Math.floor(Math.random() * occupied.length)];
      const pickedIdx = host.state.rooms.indexOf(picked);
      host.state.nightGuest = {
        active: true,
        roomIndex: Math.max(0, pickedIdx),
        name: 'Tamu Jam Malam',
      };
      sfx.playAlert();
      host.toast(`Patroli Malam: ada tamu mencurigakan di depan Kamar ${picked.id}!`, 'danger');
      host.world.syncState(host.state);
    }
  }

  // Kang Ujang automatically confronts & expels unauthorized night guests during duty hours (06:00-23:00)!
  if (
    host.state.staffHired &&
    host.state.nightGuest.active &&
    host.state.timeOfDay >= 6 &&
    host.state.timeOfDay < 23 &&
    host.world.isStaffNearNightGuest()
  ) {
    host.state.nightGuest.active = false;
    host.clampRating(0.15);
    sfx.playBell();
    host.world.playStaffGesture('shake', 1.1);
    host.world.playNightGuestGesture('shake', 1.1);
    host.toast('Kang Ujang berhasil menertibkan & memulangkan tamu jam malam! (+Rating)');
    // Aturan 5: kerja selesai dikabarkan sendiri lewat WA, tanpa disuruh.
    host.pushWaSimple(
      Math.max(0, host.state.nightGuest.roomIndex),
      'Juragan, tamu jam malam tanpa izin sudah saya tertibkan & pulangkan. Kos aman lagi 👍',
      { name: 'Kang Ujang', role: 'Penjaga & Kebersihan Kos' }
    );
    host.syncAndSave();
  }
}
