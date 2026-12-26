import { NEAR_CURB_Z, OJOL_LANE_Z } from '../game/core/streetLayout.ts';
import * as THREE from 'three';
import { removeAndDispose } from './disposeObject';
import type { AnimatedFbxCharacter } from './QuaterniusCharacterLoader';
import type { TrafficVehicleEntity } from './streetTrafficSystem';

export type OjolPhase = 'riding_in' | 'dismount_bag' | 'walk_gate' | 'walk_spot' | 'waiting';

/**
 * Rider group Y while seated on the courier scooter. The courier scooter's seat top is
 * at y=0.79 (KosWorld.buildOjolScooter); the hip joint sits ~9 cm above the buttocks
 * surface and the sitting pose lowers the rig by 0.34, so group Y 0.33 puts the rider's
 * weight on the seat. Feet reach the footboard via the sitting thigh tilt in riggedNpc.
 */
export const OJOL_RIDER_SEAT_Y = 0.33;

export interface OjolScooterVisual {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  bagLid: THREE.Object3D;
}

export interface DepartingOjolState {
  rig: AnimatedFbxCharacter;
  scooter: OjolScooterVisual | null;
  stage: number;
  exitX: number;
}

export interface OjolSystemHost {
  readonly scene: THREE.Scene;
  readonly playerPos: THREE.Vector3;
  readonly trafficVehicles: readonly TrafficVehicleEntity[];
  readonly ojolRig: AnimatedFbxCharacter | null;
  readonly ojolScooter: OjolScooterVisual | null;
  readonly ojolPkgBox: THREE.Object3D | null;
  ojolPhase: OjolPhase;
  ojolPhaseTimer: number;
  departingOjol: DepartingOjolState | null;
  readonly onOjolParked: (() => void) | null;
}

/** Keep the walking courier from passing through the player: slide him around their radius. */
function avoidPlayerPassThrough(host: OjolSystemHost, pos: THREE.Vector3): void {
  const dx = pos.x - host.playerPos.x;
  const dz = pos.z - host.playerPos.z;
  const minD = 0.5;
  const dSq = dx * dx + dz * dz;
  if (dSq >= minD * minD || Math.abs(pos.y - host.playerPos.y) > 1.2) return;
  const d = Math.sqrt(dSq);
  if (d > 0.001) {
    pos.x = host.playerPos.x + (dx / d) * minD;
    pos.z = host.playerPos.z + (dz / d) * minD;
  } else {
    pos.x = host.playerPos.x + minD;
  }
}

/** Memperbarui animasi kurir Ojol (datang, parkir, antar paket, & pulang). */
export function updateOjolSystem(host: OjolSystemHost, dt: number): void {
  // Animate Ojol courier: ride scooter to front gate -> park & dismount -> open rear bag & take package -> walk inside gate -> wait!
  if (host.ojolRig) {
    const oj = host.ojolRig;
    const sc = host.ojolScooter;
    const parkX = -1.35;
    const parkZ = NEAR_CURB_Z + 0.26;
    const laneZ = OJOL_LANE_Z;
    if (host.ojolPhase === 'riding_in' && sc) {
      updateOjolRidingIn(host, oj, sc, parkX, parkZ, laneZ, dt);
    } else if (host.ojolPhase === 'dismount_bag') {
      updateOjolDismountBag(host, oj, sc, dt);
    } else if (host.ojolPhase === 'walk_gate' || host.ojolPhase === 'walk_spot') {
      updateOjolWalkGate(host, oj, dt);
    }
    // The rig must update in EVERY phase: sitting blend, walk cycle and gestures freeze
    // otherwise (standing "flying" on the bike while riding, frozen idle while waiting).
    oj.update(dt);
  }

  // Animate departing Ojol courier: walk back out gate -> return to parked scooter -> remount -> ride away!
  // NOTE: intentionally outside the ojolRig block — after pickup ojolRig is null and the
  // departing rig (same character) must keep updating on its own.
  if (host.departingOjol) {
    updateDepartingOjol(host, dt);
  }
}

function updateOjolRidingIn(host: OjolSystemHost, oj: NonNullable<OjolSystemHost['ojolRig']>, sc: NonNullable<OjolSystemHost['ojolScooter']>, parkX: number, parkZ: number, laneZ: number, dt: number): void {
      const dx = parkX - sc.group.position.x;
      const dist = Math.abs(dx);
      const targetZ = dist < 4.5 ? parkZ : laneZ;
      if (dist < 0.25) {
        sc.group.position.set(parkX, 0.02, parkZ);
        sc.group.rotation.y = Math.PI / 2;
        // Dismount onto the sidewalk right beside the rear delivery bag!
        oj.setSitting(false);
        oj.setRiding?.(false);
        oj.setWalking(false);
        oj.group.position.set(parkX - 0.55, 0.13, NEAR_CURB_Z - 0.6);
        oj.group.rotation.y = 0; // Face the rear delivery bag (+Z)
        oj.playGesture?.('repair', 1.0);
        host.ojolPhase = 'dismount_bag';
        host.ojolPhaseTimer = 1.05;
        host.onOjolParked?.();
      } else {
        // Yield to any visible traffic vehicle directly ahead in the north lane so Ojol never clips through cars!
        let ojolBlocked = false;
        for (const tv of host.trafficVehicles) {
          if (!tv.group.visible || tv.dir !== 1) continue;
          const gapAhead = (tv.group.position.x - sc.group.position.x) - (tv.halfLen + 1.15);
          if (gapAhead > -0.6 && gapAhead < 3.0 && Math.abs(tv.laneZ - sc.group.position.z) < 1.6) {
            ojolBlocked = true;
            break;
          }
        }
        const dir = dx >= 0 ? 1 : -1;
        // Stop for the player standing in the scooter's path instead of riding through them.
        const pp = host.playerPos;
        const aheadX = (pp.x - sc.group.position.x) * dir;
        const playerAhead = Math.abs(pp.z - sc.group.position.z) < 0.7 && aheadX > 0 && aheadX < 1.4 && Math.abs(pp.y - sc.group.position.y) < 1.2;
        const speed = ojolBlocked || playerAhead ? 0 : Math.min(dist, dt * 6.8);
        const baseYaw = dir >= 0 ? Math.PI / 2 : -Math.PI / 2;
        if (speed > 0.001) {
          const prevZ = sc.group.position.z;
          sc.group.position.x += dir * speed;
          sc.group.position.z += (targetZ - sc.group.position.z) * Math.min(1, dt * 2.4);
          const dzStep = sc.group.position.z - prevZ;
          const rawHeading = Math.atan2(dir * speed, dzStep);
          const deltaYaw = Math.max(-0.26, Math.min(0.26, rawHeading - baseYaw));
          sc.group.rotation.y += (baseYaw + deltaYaw - sc.group.rotation.y) * Math.min(1, dt * 8);
          for (const w of sc.wheels) w.rotation.x += speed * 3.5;
        } else {
          sc.group.rotation.y += (baseYaw - sc.group.rotation.y) * Math.min(1, dt * 6);
        }
        oj.group.position.set(sc.group.position.x - dir * 0.14, OJOL_RIDER_SEAT_Y, sc.group.position.z);
        oj.group.rotation.y = sc.group.rotation.y;
        oj.setSitting(true);
        oj.setRiding?.(true);
        oj.setWalking(false);
      }
}

function updateOjolDismountBag(host: OjolSystemHost, oj: NonNullable<OjolSystemHost['ojolRig']>, sc: NonNullable<OjolSystemHost['ojolScooter']> | null, dt: number): void {
      host.ojolPhaseTimer -= dt;
      // Open rear bag lid while reaching inside, then close it after pulling out the package!
      if (sc) {
        const targetLid = host.ojolPhaseTimer > 0.28 ? -1.2 : 0;
        sc.bagLid.rotation.x += (targetLid - sc.bagLid.rotation.x) * Math.min(1, dt * 10);
      }
      if (host.ojolPhaseTimer <= 0.35 && host.ojolPkgBox && !host.ojolPkgBox.visible) {
        host.ojolPkgBox.visible = true;
        oj.setCarrying(true);
      }
      if (host.ojolPhaseTimer <= 0) {
        if (sc) sc.bagLid.rotation.x = 0;
        host.ojolPhase = 'walk_gate';
      }
}

function updateOjolWalkGate(host: OjolSystemHost, oj: NonNullable<OjolSystemHost['ojolRig']>, dt: number): void {
      const pos = oj.group.position;
      const tx = host.ojolPhase === 'walk_gate' ? -0.35 : -1.15;
      const tz = host.ojolPhase === 'walk_gate' ? 6.72 : 4.35;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const dist = Math.hypot(dx, dz);
      avoidPlayerPassThrough(host, pos);
      if (dist < 0.26) {
        if (host.ojolPhase === 'walk_gate') {
          host.ojolPhase = 'walk_spot';
        } else {
          host.ojolPhase = 'waiting';
          pos.set(-1.15, 0.02, 4.35);
          oj.group.rotation.y = Math.PI * 0.92;
          oj.setWalking(false);
          oj.playGesture?.('wave', 1.15);
        }
      } else {
        const step = Math.min(dist, dt * 2.35);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        avoidPlayerPassThrough(host, pos);
        pos.y = pos.z >= 6.02 ? 0.13 : 0.02;
        oj.group.rotation.y = Math.atan2(dx, dz);
        oj.setWalking(true);
      }
}

function updateDepartingOjol(host: OjolSystemHost, dt: number): void {
    const doj = host.departingOjol;
    if (!doj) return;
    const pos = doj.rig.group.position;
    const sc = doj.scooter;
    if (doj.stage === 0 || doj.stage === 1) {
      const tx = doj.stage === 0 ? -0.35 : -1.9;
      const tz = doj.stage === 0 ? 6.85 : NEAR_CURB_Z - 0.6;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.3) {
        if (doj.stage === 0) {
          doj.stage = 1;
        } else if (sc) {
          // Mount back onto the scooter!
          doj.stage = 2;
          const dir = doj.exitX >= sc.group.position.x ? 1 : -1;
          const faceYaw = dir >= 0 ? Math.PI / 2 : -Math.PI / 2;
          sc.group.rotation.y = faceYaw;
          doj.rig.setWalking(false);
          doj.rig.setSitting(true);
          doj.rig.setRiding?.(true);
          doj.rig.group.position.set(sc.group.position.x - dir * 0.14, OJOL_RIDER_SEAT_Y, sc.group.position.z);
          doj.rig.group.rotation.y = faceYaw;
        } else {
          removeAndDispose(host.scene, doj.rig.group);
          host.departingOjol = null;
        }
      } else {
        const step = Math.min(dist, dt * 2.3);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        avoidPlayerPassThrough(host, pos);
        pos.y = pos.z >= 6.02 ? 0.13 : 0.02;
        doj.rig.group.rotation.y = Math.atan2(dx, dz);
        doj.rig.setWalking(true);
      }
      doj.rig.update(dt);
    } else if (doj.stage === 2 && sc) {
      const dx = doj.exitX - sc.group.position.x;
      const dist = Math.abs(dx);
      if (dist < 0.5) {
        removeAndDispose(host.scene, doj.rig.group);
        removeAndDispose(host.scene, sc.group);
        host.departingOjol = null;
      } else {
        const dir = dx >= 0 ? 1 : -1;
        const baseYaw = dir >= 0 ? Math.PI / 2 : -Math.PI / 2;
        let ojolBlocked = false;
        for (const tv of host.trafficVehicles) {
          if (!tv.group.visible || tv.dir !== dir) continue;
          const ahead = dir === 1 ? tv.group.position.x - sc.group.position.x : sc.group.position.x - tv.group.position.x;
          const gapAhead = ahead - (tv.halfLen + 1.15);
          if (gapAhead > -0.6 && gapAhead < 3.0 && Math.abs(tv.laneZ - sc.group.position.z) < 1.6) {
            ojolBlocked = true;
            break;
          }
        }
        const pp2 = host.playerPos;
        const aheadX2 = (pp2.x - sc.group.position.x) * dir;
        const playerAhead2 = Math.abs(pp2.z - sc.group.position.z) < 0.7 && aheadX2 > 0 && aheadX2 < 1.4 && Math.abs(pp2.y - sc.group.position.y) < 1.2;
        const speed = ojolBlocked || playerAhead2 ? 0 : Math.min(dist, dt * 7.2);
        if (speed > 0.001) {
          const prevZ = sc.group.position.z;
          sc.group.position.x += dir * speed;
          // Smoothly merge from roadside curb back into the asphalt road lane.
          sc.group.position.z += (OJOL_LANE_Z - sc.group.position.z) * Math.min(1, dt * 2.2);
          const rawHeading = Math.atan2(dir * speed, sc.group.position.z - prevZ);
          const deltaYaw = Math.max(-0.26, Math.min(0.26, rawHeading - baseYaw));
          sc.group.rotation.y += (baseYaw + deltaYaw - sc.group.rotation.y) * Math.min(1, dt * 8);
          for (const w of sc.wheels) w.rotation.x += speed * 3.6;
        } else {
          sc.group.rotation.y += (baseYaw - sc.group.rotation.y) * Math.min(1, dt * 6);
        }
        doj.rig.group.position.set(sc.group.position.x - dir * 0.14, OJOL_RIDER_SEAT_Y, sc.group.position.z);
        doj.rig.group.rotation.y = sc.group.rotation.y;
        doj.rig.setSitting(true);
        doj.rig.update(dt);
      }
    }
  }


