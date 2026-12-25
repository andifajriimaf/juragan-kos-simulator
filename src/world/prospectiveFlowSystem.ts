import * as THREE from 'three';
import type { GameState } from '../types';
import type { AnimatedFbxCharacter } from './QuaterniusCharacterLoader';
import { removeAndDispose } from './disposeObject.ts';
import { isInStairwayCorridor } from './tenantWaypoints.ts';
import { clampFrontSidewalkZ } from './walkArea.ts';

export type ProspectivePhase = 'arriving_sidewalk' | 'arriving_gate' | 'waiting';

export interface MovingInTenantState {
  rig: AnimatedFbxCharacter;
  roomIndex: number;
  waypoints: { x: number; y: number; z: number }[];
  wpIdx: number;
  elapsedSec: number;
}

export interface DepartingProspectiveState {
  rig: AnimatedFbxCharacter;
  stage: number;
  exitX: number;
}

export interface NightGuestArrivalState {
  stage: 0 | 1 | 2;
  targetX: number;
  targetZ: number;
}

export interface ProspectiveRoomSlot {
  door: { targetAngle: number };
  tenantRig: AnimatedFbxCharacter | null;
}

export interface ProspectiveFlowHost {
  readonly scene: THREE.Scene;
  readonly rooms: ReadonlyArray<ProspectiveRoomSlot>;
  readonly prospectiveRig: AnimatedFbxCharacter | null;
  readonly nightGuestRig: AnimatedFbxCharacter | null;
  nightGuestArrival?: NightGuestArrivalState | null;
  prospectivePhase: ProspectivePhase;
  movingInTenant: MovingInTenantState | null;
  departingProspective: DepartingProspectiveState | null;
  steerAroundActors(
    selfObj: THREE.Object3D,
    pos: THREE.Vector3,
    dx: number,
    dz: number,
    state: GameState,
    allowBenchOverlap: boolean
  ): { dirX: number; dirZ: number };
  resolveNpcColliderPushout(pos: THREE.Vector3, state: GameState, isFloor2: boolean): void;
}

/** Mengupdate alur animasi calon penghuni datang, penghuni baru masuk kamar, calon penghuni ditolak pulang, & tamu malam. */
export function updateProspectiveFlowSystem(
  host: ProspectiveFlowHost,
  dt: number,
  state: GameState
): void {
  // 1. Arriving prospective tenant: outer sidewalk -> gate -> waiting spot
  if (host.prospectiveRig) {
    const pr = host.prospectiveRig;
    if (host.prospectivePhase !== 'waiting') {
      const pos = pr.group.position;
      const tx = host.prospectivePhase === 'arriving_sidewalk' ? 0.35 : 1.45;
      const tz = host.prospectivePhase === 'arriving_sidewalk' ? 6.92 : 3.85;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.28) {
        if (host.prospectivePhase === 'arriving_sidewalk') {
          host.prospectivePhase = 'arriving_gate';
        } else {
          host.prospectivePhase = 'waiting';
          pos.set(1.45, 0.02, 3.85);
          pr.group.rotation.y = Math.PI * 0.88;
          pr.setWalking(false);
          pr.playGesture?.('wave', 1.2);
        }
      } else {
        const step = Math.min(dist, dt * 2.15);
        const { dirX, dirZ } = host.steerAroundActors(pr.group, pos, dx, dz, state, false);
        pos.x += dirX * step;
        pos.z += dirZ * step;
        pos.y = pos.z >= 6.02 ? 0.13 : 0.02;
        host.resolveNpcColliderPushout(pos, state, false);
        // Calon penghuni tetap di trotoar saat menghampiri gerbang — tidak memotong pagar lahan.
        pos.z = clampFrontSidewalkZ(pos.x, pos.z);
        pr.group.rotation.y = Math.atan2(dirX, dirZ);
        pr.setWalking(true);
      }
    }
    pr.update(dt);
  }

  // 2. Newly accepted tenant walking into their new room
  if (host.movingInTenant) {
    const mt = host.movingInTenant;
    mt.elapsedSec += dt;
    const wp = mt.waypoints[mt.wpIdx];
    const pos = mt.rig.group.position;
    const dx = wp.x - pos.x;
    const dy = wp.y - pos.y;
    const dz = wp.z - pos.z;
    const dist = Math.hypot(dx, dy, dz);
    const targetRv = host.rooms[mt.roomIndex];
    const targetRoomState = state.rooms[mt.roomIndex];
    if (targetRv && mt.wpIdx >= mt.waypoints.length - 1) {
      targetRv.door.targetAngle = Math.PI * 0.55;
    }
    if (mt.elapsedSec > 26) {
      host.scene.remove(mt.rig.group);
      if (targetRv) {
        targetRv.door.targetAngle = targetRoomState?.doorOpen ? Math.PI * 0.55 : 0;
        if (targetRv.tenantRig) targetRv.tenantRig.group.visible = true;
      }
      host.movingInTenant = null;
    } else if (dist < 0.28) {
      mt.wpIdx += 1;
      if (mt.wpIdx >= mt.waypoints.length) {
        host.scene.remove(mt.rig.group);
        if (targetRv) {
          targetRv.door.targetAngle = targetRoomState?.doorOpen ? Math.PI * 0.55 : 0;
          if (targetRv.tenantRig) targetRv.tenantRig.group.visible = true;
        }
        host.movingInTenant = null;
      }
    } else {
      const step = Math.min(dist, dt * 2.25);
      const horiz = Math.hypot(dx, dz);
      if (horiz > 0.05) {
        const onStairsOrBalcony = isInStairwayCorridor(pos.x, pos.y, pos.z, wp.x, wp.y, wp.z);
        let dirX: number;
        let dirZ: number;
        if (onStairsOrBalcony) {
          dirX = dx / horiz;
          dirZ = dz / horiz;
        } else {
          const steered = host.steerAroundActors(mt.rig.group, pos, dx, dz, state, false);
          dirX = steered.dirX;
          dirZ = steered.dirZ;
        }
        const horizStep = (horiz / dist) * step;
        pos.x += dirX * horizStep;
        pos.z += dirZ * horizStep;
        if (!onStairsOrBalcony) {
          host.resolveNpcColliderPushout(pos, state, false);
        }
        pos.y += (dy / dist) * step;
        mt.rig.group.rotation.y = Math.atan2(dirX, dirZ);
      } else {
        pos.y += (dy / dist) * step;
      }
      mt.rig.setWalking(true);
      mt.rig.update(dt);
    }
  }

  // 3. Rejected prospective tenant walking back out through the front gate and down the front sidewalk
  if (host.departingProspective) {
    const dp = host.departingProspective;
    const pos = dp.rig.group.position;
    if (dp.stage === 0 && pos.z >= 4.75) {
      dp.stage = 1;
    }
    if (dp.stage === 1 && pos.z >= 6.65) {
      dp.stage = 2;
    }
    const tx = dp.stage < 2 ? 0.2 : dp.exitX;
    const tz = dp.stage === 0 ? 4.95 : 6.92;
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.35) {
      if (dp.stage < 2) {
        dp.stage += 1;
      } else {
        removeAndDispose(host.scene, dp.rig.group);
        host.departingProspective = null;
      }
    } else {
      const step = Math.min(dist, dt * 2.1);
      let dirX: number;
      let dirZ: number;
      if (dp.stage === 2) {
        // Sudah di trotoar depan: jalan lurus menyusuri trotoar tanpa berbelok balik ke halaman/belakang kos
        dirX = dx / dist;
        dirZ = dz / dist;
      } else {
        const steered = host.steerAroundActors(dp.rig.group, pos, dx, dz, state, false);
        dirX = steered.dirX;
        dirZ = steered.dirZ;
        // Jangan pernah terbelok mundur ke belakang kos saat keluar lewat gerbang depan!
        if (dz > 0.1 && dirZ < 0.35) {
          dirZ = 0.65;
          const nLen = Math.hypot(dirX, dirZ) || 1;
          dirX /= nLen;
          dirZ /= nLen;
        }
      }
      pos.x += dirX * step;
      pos.z += dirZ * step;
      if (dp.stage < 2 && pos.z < 3.4) {
        pos.z = 3.4;
      }
      pos.z = clampFrontSidewalkZ(pos.x, pos.z);
      pos.y = pos.z >= 6.02 ? 0.13 : 0.02;
      dp.rig.group.rotation.y = Math.atan2(dirX, dirZ);
      dp.rig.setWalking(true);
      dp.rig.update(dt);
    }
  }

  // 4. Night guest walks in from the outer sidewalk -> front gate -> target room porch (no pop-in!)
  if (host.nightGuestRig) {
    const ng = host.nightGuestRig;
    const arr = host.nightGuestArrival;
    if (arr) {
      const pos = ng.group.position;
      const tx = arr.stage < 2 ? 0.2 : arr.targetX;
      const tz = arr.stage === 0 ? 6.92 : arr.stage === 1 ? 4.35 : arr.targetZ;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.28) {
        if (arr.stage === 0) {
          arr.stage = 1;
        } else if (arr.stage === 1) {
          arr.stage = 2;
        } else {
          pos.set(arr.targetX, 0.14, arr.targetZ);
          ng.group.rotation.y = Math.PI;
          ng.setWalking(false);
          host.nightGuestArrival = null;
        }
      } else {
        const step = Math.min(dist, dt * 1.95);
        let sDirX: number;
        let sDirZ: number;
        if (arr.stage === 0) {
          sDirX = dx / dist;
          sDirZ = dz / dist;
        } else {
          const steered = host.steerAroundActors(ng.group, pos, dx, dz, state, false);
          sDirX = steered.dirX;
          sDirZ = steered.dirZ;
        }
        pos.x += sDirX * step;
        pos.z += sDirZ * step;
        pos.z = clampFrontSidewalkZ(pos.x, pos.z);
        pos.y = pos.z >= 6.02 ? 0.13 : pos.z <= -1.4 ? 0.14 : 0.02;
        if (arr.stage > 0) {
          host.resolveNpcColliderPushout(pos, state, false);
        }
        ng.group.rotation.y = Math.atan2(sDirX, sDirZ);
        ng.setWalking(true);
      }
    }
    ng.update(dt);
  }
}
