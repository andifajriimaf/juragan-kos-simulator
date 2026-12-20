// Keluhan spontan dari penghuni: tiap 65 detik di jam 9.5–18.5, bila sudah
// lewat 2 hari dari keluhan terakhir & tak ada keluhan aktif, satu kamar berpenghuni
// dapat keluhan acak + pesan WA + toast. Dipisah dari main.ts.

import type { GameState, TenantComplaint } from '../../types';
import { sfx } from '../../audio/index';
import { groundFloorFullyOccupied, isRoomFloorFull } from '../progressionRules';
import { isPreventiveMaintenanceActive } from '../core/preventiveMaintenance';
import { createRandomComplaintForRoom } from './complaints';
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
  host.spontaneousComplaintTimer -= dt;
  if (host.spontaneousComplaintTimer > 0) return;
  host.spontaneousComplaintTimer = 65;

  const sp = ensureStoryProgress(host.state);
  const daysSinceLast = host.state.day - (sp.lastComplaintDay ?? -99);
  if (daysSinceLast < 2) return;

  const hasAnyActive = host.state.rooms.some((r) => r.tenant?.complaint && !r.tenant.complaint.resolved);
  if (hasAnyActive) return;

  const candidates = host.state.rooms.filter((r) => r.tenant && (!r.tenant.complaint || r.tenant.complaint.resolved));
  if (candidates.length === 0) return;

  const targetRoom = candidates[Math.floor(Math.random() * candidates.length)];
  const targetIdx = host.state.rooms.indexOf(targetRoom);
  const occupiedRoomsCount = host.state.rooms.filter((r) => r.tenant !== null).length;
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
  if (cmp.kind === 'wifi_pro') {
    host.toast(
      `WA Baru dari ${targetRoom.tenant!.name} (K.${targetRoom.id}): WiFi lemot! Buka HP → WhatsApp → klik "Buka Toko" (Renovasi → Fasilitas → Router WiFi Fiber).`,
      'warn'
    );
  } else if (cmp.kind === 'rak_sepatu') {
    host.toast(
      `WA Baru dari ${targetRoom.tenant!.name} (K.${targetRoom.id}): Minta Rak Sepatu! Buka HP → WhatsApp → klik "Buka Toko" (Renovasi → Fasilitas → Rak Sepatu).`,
      'warn'
    );
  } else if (cmp.kind === 'ac') {
    host.toast(
      `WA Baru dari ${targetRoom.tenant!.name} (K.${targetRoom.id}): Minta upgrade AC (+Rp 260.000/10 hr sewa)! Cek HP → WhatsApp.`,
      'warn'
    );
  } else if (cmp.kind === 'kasur_mewah') {
    host.toast(
      `WA Baru dari ${targetRoom.tenant!.name} (K.${targetRoom.id}): Minta upgrade Kasur Springbed (+Rp 160.000/10 hr sewa)! Cek HP → WhatsApp.`,
      'warn'
    );
  } else {
    host.toast(`WA Baru dari ${targetRoom.tenant!.name} (Kamar ${targetRoom.id})! Ada keluhan kamar — cek HP Juragan.`, 'warn');
  }
  host.syncAndSave();
}
