// Penanda arah tugas 3D (quest waypoint): pilih target tiap 0,25 detik lalu
// ayunkan naik-turun tiap frame tanpa alokasi. Dipisah dari KosWorld; host
// membaca & menulis state penanda yang sama.

import type * as THREE from 'three';
import type { GameState } from '../types';

export interface QuestMarkerHost {
  readonly questMarker: THREE.Object3D | null;
  readonly rooms: ReadonlyArray<{ centerX: number; baseY: number }>;
  questTargetTimer: number;
  cachedQuestTarget: { x: number; y: number; z: number } | null;
}

/** Perbarui posisi & visibilitas penanda tugas (scan target dibatasi 4 Hz, ayunan tetap halus). */
export function updateQuestMarkerSystem(
  host: QuestMarkerHost,
  dt: number,
  elapsed: number,
  state: GameState
): void {
  if (!host.questMarker) return;
  host.questTargetTimer -= dt;
  if (host.questTargetTimer <= 0) {
    host.questTargetTimer = 0.25;
    let target: { x: number; y: number; z: number } | null = null;
    const activeTrash = state.trashSpots.find((t) => t.active);
    const brokenRoomIdx = state.rooms.findIndex((r) => r.lampBroken);
    const claimedChaps = state.story?.claimedChapters ?? [];
    const isEarlyTutorial = !claimedChaps.includes(1);
    const bannerUnlocked = state.tenantsServed > 0 || state.rooms.some((r) => r.tenant !== null);
    const hasEmptyRoomForBanner = state.rooms.some((r) => !r.tenant);

    if (state.ojolOrder?.active && state.ojolOrder.pickedUp && !state.ojolOrder.placedAtDoor) {
      const rv = host.rooms[state.ojolOrder.roomIndex];
      if (rv) target = { x: rv.centerX, y: rv.baseY + 2.55, z: -3.15 };
    } else if (state.buDewiOrder && state.buDewiOrder.pickedUp && !state.buDewiOrder.placedAtDoor) {
      const rv = host.rooms[state.buDewiOrder.roomIndex];
      if (rv) target = { x: rv.centerX, y: rv.baseY + 2.55, z: -3.15 };
    } else if (isEarlyTutorial && activeTrash) {
      target = { x: activeTrash.x, y: 1.25, z: activeTrash.z };
    } else if (isEarlyTutorial && brokenRoomIdx >= 0 && host.rooms[brokenRoomIdx]) {
      const rv = host.rooms[brokenRoomIdx];
      target = { x: rv.centerX + 0.72, y: rv.baseY + 2.35, z: -3.2 };
    } else if (isEarlyTutorial && state.prospectiveTenant) {
      target = { x: 1.45, y: 2.45, z: 3.85 };
    } else if (!claimedChaps.includes(2) && bannerUnlocked && !state.bannerInstalled && hasEmptyRoomForBanner) {
      target = { x: -3.6, y: 2.05, z: 5.75 };
    }
    host.cachedQuestTarget = target;
  }
  if (host.cachedQuestTarget) {
    host.questMarker.visible = true;
    host.questMarker.position.set(
      host.cachedQuestTarget.x,
      host.cachedQuestTarget.y + Math.sin(elapsed * 4.2) * 0.16,
      host.cachedQuestTarget.z
    );
    host.questMarker.rotation.y = elapsed * 2.2;
  } else {
    host.questMarker.visible = false;
  }
}
