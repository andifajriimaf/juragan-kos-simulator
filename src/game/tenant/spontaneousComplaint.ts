// Keluhan spontan dari penghuni: tiap ±50–65 detik di jam 9.5–18.5, satu kamar
// berpenghuni bisa dapat keluhan acak + pesan WA + toast.
// P4-23/P4-24: slot keluhan mengikuti jumlah penghuni (lihat `complaintCapacity`),
// jadi satu keluhan aktif tidak lagi memblokir seluruh kos; tetap maksimal 1 keluhan
// baru per hari permainan. Dipisah dari main.ts.

import type { GameState, TenantComplaint } from '../../types';
import { sfx } from '../../audio/index';
import { groundFloorFullyOccupied, isRoomFloorFull } from '../progressionRules';
import { isPreventiveMaintenanceActive } from '../core/preventiveMaintenance';
import { createRandomComplaintForRoom } from './complaints';
import {
  canSpawnComplaint,
  complaintCandidates,
  complaintCapacity,
  complaintCheckIntervalSec,
} from './complaintCapacity';
import { ensureStoryProgress, getCurrentPlayerLevel } from '../../story/story';

/** Bagian JuraganKosGame yang dibaca & ditulis tick keluhan spontan. */
export interface SpontaneousComplaintHost {
  readonly state: GameState;
  spontaneousComplaintTimer: number;
  pushWaComplaint(roomIndex: number, complaint: TenantComplaint): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
}

export function tickSpontaneousComplaintState(host: SpontaneousComplaintHost, dt: number): void {
  if (host.state.timeOfDay < 9.5 || host.state.timeOfDay > 18.5) return;
  let occupiedRoomsCount = 0;
  for (let i = 0; i < host.state.rooms.length; i++) {
    if (host.state.rooms[i].tenant !== null) occupiedRoomsCount += 1;
  }
  if (occupiedRoomsCount === 0) return;

  host.spontaneousComplaintTimer -= dt;
  if (host.spontaneousComplaintTimer > 0) return;
  host.spontaneousComplaintTimer = complaintCheckIntervalSec(occupiedRoomsCount);

  const sp = ensureStoryProgress(host.state);
  // P4-24: maksimal 1 keluhan baru per hari, walau slot masih tersedia.
  if ((sp.lastComplaintDay ?? -99) === host.state.day) return;

  // P4-23: boleh ada beberapa keluhan aktif sekaligus sesuai kapasitas kos.
  if (!canSpawnComplaint(host.state.rooms)) return;

  const candidates = complaintCandidates(host.state.rooms);
  if (candidates.length === 0) return;

  const targetRoom = candidates[Math.floor(Math.random() * candidates.length)];
  const targetIdx = host.state.rooms.indexOf(targetRoom);
  const cmp = createRandomComplaintForRoom(
    targetRoom,
    host.state.day,
    Math.random,
    getCurrentPlayerLevel(host.state),
    {
      blockAFull: groundFloorFullyOccupied(host.state),
      floorFull: isRoomFloorFull(host.state, targetRoom),
      hasWifiPro: Boolean(host.state.upgrades.wifi_pro),
      hasRakSepatu: Boolean(host.state.upgrades.rak_sepatu),
      occupiedCount: occupiedRoomsCount,
      preventiveActive: isPreventiveMaintenanceActive(host.state),
    }
  );
  targetRoom.tenant!.complaint = cmp;
  sp.lastComplaintDay = host.state.day;
  host.pushWaComplaint(targetIdx, cmp);
  sfx.playBell();
  const slotsNote =
    complaintCapacity(occupiedRoomsCount) > 1
      ? ` (${Math.min(complaintCapacity(occupiedRoomsCount), occupiedRoomsCount)} slot keluhan untuk ${occupiedRoomsCount} penghuni)`
      : '';
  if (cmp.kind === 'wifi_pro') {
    host.toast(
      `WA Baru dari ${targetRoom.tenant!.name} (K.${targetRoom.id}): WiFi lemot! Buka HP → WhatsApp → klik "Buka Toko" (Renovasi → Fasilitas → Router WiFi Fiber).${slotsNote}`,
      'warn'
    );
  } else if (cmp.kind === 'rak_sepatu') {
    host.toast(
      `WA Baru dari ${targetRoom.tenant!.name} (K.${targetRoom.id}): Minta Rak Sepatu! Buka HP → WhatsApp → klik "Buka Toko" (Renovasi → Fasilitas → Rak Sepatu).${slotsNote}`,
      'warn'
    );
  } else if (cmp.kind === 'ac') {
    host.toast(
      `WA Baru dari ${targetRoom.tenant!.name} (K.${targetRoom.id}): Minta upgrade AC (+Rp 260.000/10 hr sewa)! Cek HP → WhatsApp.${slotsNote}`,
      'warn'
    );
  } else if (cmp.kind === 'kasur_mewah') {
    host.toast(
      `WA Baru dari ${targetRoom.tenant!.name} (K.${targetRoom.id}): Minta upgrade Kasur Springbed (+Rp 160.000/10 hr sewa)! Cek HP → WhatsApp.${slotsNote}`,
      'warn'
    );
  } else {
    host.toast(`WA Baru dari ${targetRoom.tenant!.name} (Kamar ${targetRoom.id})! Ada keluhan kamar — cek HP Juragan.${slotsNote}`, 'warn');
  }
  host.syncAndSave();
}

