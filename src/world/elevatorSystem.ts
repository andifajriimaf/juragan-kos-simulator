// Animasi lift kaca: kabin meluncur halus antara Lantai 1 & 2, pintu menggeser
// terbuka saat Juragan atau penghuni berada di depannya. Dipisah dari KosWorld.

import type * as THREE from 'three';
import type { ElevatorDoorVisual } from './elevatorBuilder';
import type { RoomVisuals } from './KosWorld';

/** Bagian KosWorld yang dibaca & ditulis animasi lift. */
export interface ElevatorSystemHost {
  readonly scene: THREE.Scene;
  readonly rooms: ReadonlyArray<RoomVisuals>;
  readonly elevatorGroup: THREE.Group;
  readonly elevatorCabinGroup: THREE.Group | null;
  readonly elevatorTargetY: number;
  readonly elevatorDoors: ElevatorDoorVisual[];
  elevatorDoorHoldTimer: number;
}

export function updateElevatorSystem(host: ElevatorSystemHost, dt: number, playerPos: THREE.Vector3): void {
  // Smoothly glide luxury elevator cabin between Floor 1 & Floor 2 + slide doors open when Juragan or tenants use it
  if (host.elevatorCabinGroup && host.elevatorGroup.visible) {
    const diffY = host.elevatorTargetY - host.elevatorCabinGroup.position.y;
    if (Math.abs(diffY) > 0.005) {
      host.elevatorCabinGroup.position.y += diffY * Math.min(1, dt * 6.5);
    } else {
      host.elevatorCabinGroup.position.y = host.elevatorTargetY;
    }
    if (host.elevatorDoorHoldTimer > 0) {
      host.elevatorDoorHoldTimer = Math.max(0, host.elevatorDoorHoldTimer - dt);
    }
    const cabinY = host.elevatorCabinGroup.position.y;
    const cabinMoving = Math.abs(host.elevatorTargetY - cabinY) > 0.14;
    for (const ed of host.elevatorDoors) {
      const cabinAtFloor = !cabinMoving && Math.abs(cabinY - ed.baseY) < 0.16;
      let wantOpen = false;
      if (cabinAtFloor) {
        if (host.elevatorDoorHoldTimer > 0 && Math.abs(host.elevatorTargetY - ed.baseY) < 0.2) {
          wantOpen = true;
        } else if (
          Math.abs(playerPos.x - 7.25) < 1.35 &&
          playerPos.z < -2.35 &&
          playerPos.z > -4.35 &&
          Math.abs(playerPos.y - ed.baseY) < 0.8
        ) {
          wantOpen = true;
        } else {
          for (const rv of host.rooms) {
            const tPos = rv.tenantRig?.group.position;
            if (
              tPos &&
              rv.tenantRig?.group.parent === host.scene &&
              Math.abs(tPos.x - 7.25) < 1.25 &&
              tPos.z < -2.2 &&
              tPos.z > -4.55 &&
              Math.abs(tPos.y - ed.baseY) < 0.65
            ) {
              wantOpen = true;
              break;
            }
          }
        }
      }
      const targetOpen = wantOpen ? 1 : 0;
      ed.open += (targetOpen - ed.open) * Math.min(1, dt * 5.5);
      ed.doorL.position.x = -0.36 - ed.open * 0.44;
      ed.doorR.position.x = 0.36 + ed.open * 0.44;
    }
  }
}
