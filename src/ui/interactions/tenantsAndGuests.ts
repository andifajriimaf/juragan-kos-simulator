// Interaksi orang di dunia: calon penghuni di gerbang, anak kos di kamarnya,
// tamu jam malam di teras, dan kasur untuk tidur. Dipindah dari
// `performInteraction` di `main.ts` supaya tiap kelompok interaksi punya modul
// sendiri; teks & efeknya tidak diubah.

import type { GameState } from '../../types.ts';
import { sfx } from '../../audio/index.ts';

/** Bagian `JuraganKosGame` yang dipakai interaksi calon penghuni & anak kos. */
export interface TenantsAndGuestsHost {
  currentState(): GameState;
  /** Hadapkan model calon penghuni ke arah pemain sebelum dialog. */
  faceProspectiveTowardPlayer(): void;
  playPlayerGesture(gesture: 'wave' | 'shake' | 'nod', duration?: number): void;
  playProspectGesture(gesture: 'wave', duration?: number): void;
  playTenantGesture(roomIndex: number, gesture: 'shake' | 'wave' | 'nod', duration?: number): void;
  playNightGuestGesture(gesture: 'shake', duration?: number): void;
  spawnPlayerFeedback(kind: 'sparkle'): void;
  /** Tandai penghuni kamar ini sedang diajak bicara (menghadap pemain). */
  setTalkingTenantRoom(roomIndex: number): void;
  openProspectiveModal(): void;
  openTenantModal(roomIndex: number): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction'): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
  startSleepSequence(): void;
}

/** Calon penghuni di gerbang: sapa lalu buka obrolan calon anak kos. */
export function performProspectiveInteraction(host: TenantsAndGuestsHost): void {
  if (!host.currentState().prospectiveTenant) return;
  sfx.playClick();
  host.faceProspectiveTowardPlayer();
  host.playPlayerGesture('wave', 1.1);
  host.playProspectGesture('wave', 1.25);
  host.openProspectiveModal();
}

const lastTenantGesture = new Map<number, 'wave' | 'nod' | 'shake'>();

function pickTenantGesture(roomIndex: number, hasUnresolvedComplaint: boolean, mood: number): 'wave' | 'nod' | 'shake' {
  const options: ('wave' | 'nod' | 'shake')[] = hasUnresolvedComplaint
    ? ['shake', 'nod', 'shake']
    : mood < 45
      ? ['nod', 'shake']
      : mood > 80
        ? ['wave', 'nod', 'wave']
        : ['wave', 'nod'];
  const last = lastTenantGesture.get(roomIndex);
  const pool = options.filter((g) => g !== last);
  const picked = (pool.length > 0 ? pool : options)[roomIndex % (pool.length > 0 ? pool.length : options.length)] ?? 'wave';
  lastTenantGesture.set(roomIndex, picked);
  return picked;
}

/** Anak kos di kamarnya: sapa lalu buka obrolan penghuni. */
export function performTenantInteraction(host: TenantsAndGuestsHost, roomIndex: number): void {
  const room = host.currentState().rooms[roomIndex];
  if (!room || !room.tenant) return;
  sfx.playClick();
  host.setTalkingTenantRoom(roomIndex);
  const hasUnresolvedComplaint = Boolean(room.tenant.complaint && !room.tenant.complaint.resolved);
  const concerned = hasUnresolvedComplaint || room.tenant.rentStatus === 'late' || !!room.lampBroken ||
    !!(host.currentState().wifiBroken && room.tenant.wifiSensitive);
  host.playPlayerGesture(concerned || (room.tenant.satisfaction ?? 74) < 45 ? 'nod' : 'wave', 1.0);
  host.playTenantGesture(roomIndex, pickTenantGesture(roomIndex, concerned, room.tenant.satisfaction ?? 74), 1.2);
  host.openTenantModal(roomIndex);
}

/** Tamu jam malam di teras: tegur & suruh pulang (Rating naik). */
export function performNightGuestInteraction(host: TenantsAndGuestsHost): void {
  host.currentState().nightGuest.active = false;
  host.clampRating(0.2);
  sfx.playBell();
  host.playPlayerGesture('shake', 1.1);
  host.playNightGuestGesture('shake', 1.1);
  host.spawnPlayerFeedback('sparkle');
  host.toast('Tamu jam malam berhasil ditegur & pulang! Keamanan kos terjaga (+Rating).');
  host.syncAndSave();
}

/** Kasur: mulai urutan tidur (bila belum di rumah, Juragan jalan pulang dulu ke Rumah Juragan). */
export function performBedSleepInteraction(host: TenantsAndGuestsHost): void {
  sfx.playClick();
  host.startSleepSequence();
}
