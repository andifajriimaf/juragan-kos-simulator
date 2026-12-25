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

/** Pusat horizontal lift (sumbu X dunia). */
const LIFT_CENTER_X = 7.25;
/**
 * Zona pemicu pintu untuk Juragan: seluruh apron lobi Lt.1 & skybridge Lt.2
 * (termasuk titik mendarat lift di z = -2.2 supaya pintu tetap terbuka saat keluar/masuk).
 */
const PLAYER_TRIGGER_FRONT_Z = -0.75;
const PLAYER_TRIGGER_BACK_Z = -4.35;
const PLAYER_TRIGGER_HALF_WIDTH = 1.35;
const PLAYER_TRIGGER_Y_TOLERANCE = 0.8;
/** Zona pemicu pintu untuk penghuni di depan/dalam kabin lift. */
const TENANT_TRIGGER_FRONT_Z = -2.2;
const TENANT_TRIGGER_BACK_Z = -4.55;
const TENANT_TRIGGER_HALF_WIDTH = 1.25;
const TENANT_TRIGGER_Y_TOLERANCE = 0.65;
/**
 * Penghuni menggerakkan kabin mengikuti posisi badannya, lalu berhenti beberapa
 * sentimeter sebelum lantai (mis. targetY ≈ 0.3). Snap ke lantai terdekat agar
 * kabin benar-benar berhenti di lantai itu dan pintunya terbuka.
 */
const FLOOR_SNAP_TOLERANCE_Y = 0.4;
const CABIN_ARRIVE_EPS_Y = 0.005;
const CABIN_MOVING_THRESHOLD_Y = 0.14;
const DOOR_AT_FLOOR_EPS_Y = 0.16;
const HOLD_TARGET_AT_FLOOR_EPS_Y = 0.2;
const CABIN_GLIDE_SPEED = 6.5;
const DOOR_SLIDE_SPEED = 5.5;

function snapElevatorTargetY(targetY: number, doors: ReadonlyArray<ElevatorDoorVisual>): number {
  for (const ed of doors) {
    if (Math.abs(targetY - ed.baseY) < FLOOR_SNAP_TOLERANCE_Y) return ed.baseY;
  }
  return targetY;
}

function isTenantAtLiftDoor(tPos: THREE.Vector3, baseY: number): boolean {
  return (
    Math.abs(tPos.x - LIFT_CENTER_X) < TENANT_TRIGGER_HALF_WIDTH &&
    tPos.z < TENANT_TRIGGER_FRONT_Z &&
    tPos.z > TENANT_TRIGGER_BACK_Z &&
    Math.abs(tPos.y - baseY) < TENANT_TRIGGER_Y_TOLERANCE
  );
}

export function updateElevatorSystem(host: ElevatorSystemHost, dt: number, playerPos: THREE.Vector3): void {
  // Smoothly glide luxury elevator cabin between Floor 1 & Floor 2 + slide doors open when Juragan or tenants use it
  if (host.elevatorCabinGroup && host.elevatorGroup.visible) {
    const targetY = snapElevatorTargetY(host.elevatorTargetY, host.elevatorDoors);
    const diffY = targetY - host.elevatorCabinGroup.position.y;
    if (Math.abs(diffY) > CABIN_ARRIVE_EPS_Y) {
      host.elevatorCabinGroup.position.y += diffY * Math.min(1, dt * CABIN_GLIDE_SPEED);
    } else {
      host.elevatorCabinGroup.position.y = targetY;
    }
    if (host.elevatorDoorHoldTimer > 0) {
      host.elevatorDoorHoldTimer = Math.max(0, host.elevatorDoorHoldTimer - dt);
    }
    const cabinY = host.elevatorCabinGroup.position.y;
    const cabinMoving = Math.abs(targetY - cabinY) > CABIN_MOVING_THRESHOLD_Y;
    for (const ed of host.elevatorDoors) {
      const cabinAtFloor = !cabinMoving && Math.abs(cabinY - ed.baseY) < DOOR_AT_FLOOR_EPS_Y;
      let wantOpen = false;
      if (cabinAtFloor) {
        if (host.elevatorDoorHoldTimer > 0 && Math.abs(targetY - ed.baseY) < HOLD_TARGET_AT_FLOOR_EPS_Y) {
          wantOpen = true;
        } else if (
          Math.abs(playerPos.x - LIFT_CENTER_X) < PLAYER_TRIGGER_HALF_WIDTH &&
          playerPos.z < PLAYER_TRIGGER_FRONT_Z &&
          playerPos.z > PLAYER_TRIGGER_BACK_Z &&
          Math.abs(playerPos.y - ed.baseY) < PLAYER_TRIGGER_Y_TOLERANCE
        ) {
          wantOpen = true;
        } else {
          for (const rv of host.rooms) {
            const tPos = rv.tenantRig?.group.position;
            if (tPos && rv.tenantRig?.group.parent === host.scene && isTenantAtLiftDoor(tPos, ed.baseY)) {
              wantOpen = true;
              break;
            }
          }
        }
      }
      const targetOpen = wantOpen ? 1 : 0;
      ed.open += (targetOpen - ed.open) * Math.min(1, dt * DOOR_SLIDE_SPEED);
      ed.doorL.position.x = -0.36 - ed.open * 0.44;
      ed.doorR.position.x = 0.36 + ed.open * 0.44;
    }
  }
}
