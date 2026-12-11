import * as THREE from 'three';
import type { GameState } from '../types';
import type { AnimatedFbxCharacter } from './QuaterniusCharacterLoader';

/** Waypoint patroli halaman Kang Ujang (dideklarasikan statis agar zero-allocation per frame). */
const STAFF_PATROL_WAYPOINTS: ReadonlyArray<readonly [number, number]> = [
  [-1.2, 4.4],
  [3.3, 3.6],
  [3.5, 0.9],
  [0.6, 0.85],
  [-1.4, 1.5],
];

export interface StaffSystemHost {
  readonly staffRig: AnimatedFbxCharacter | null;
  readonly nightGuestRig: AnimatedFbxCharacter | null;
  readonly rivalSomadRig: AnimatedFbxCharacter | null;
  readonly onRivalArrived?: ((stage: number) => void) | null;
  readonly laundryStaffRig: AnimatedFbxCharacter | null;
  readonly laundryStaffTargetX: number;
  readonly laundryStaffTargetZ: number;
  readonly laundryStaffFaceYaw: number;
  readonly laundryStaffCarry: 'none' | 'dirty' | 'clean';
  readonly laundryStaffBasketDirty: THREE.Object3D | null;
  readonly laundryStaffBasketClean: THREE.Object3D | null;
  readonly animFrameParity: number;
  staffWaitTimer: number;
  staffPatrolIdx: number;
  staffDirX: number;
  staffDirZ: number;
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

/** Mengupdate pergerakan & animasi Kang Ujang (penjaga kos), Rival Somad, dan Mbak Rini (staf laundry). */
export function updateStaffSystem(
  host: StaffSystemHost,
  dt: number,
  state: GameState,
  playerPos: THREE.Vector3
): void {
  // Kang Ujang: 06:00-17:30 patroli halaman; 17:30-23:00 jaga gerbang; 23:00-06:00 pulang.
  if (host.staffRig) {
    const staffOnDuty = state.timeOfDay >= 6 && state.timeOfDay < 23;
    host.staffRig.group.visible = staffOnDuty;
    if (staffOnDuty) {
      const sp = host.staffRig.group.position;
      let tx = sp.x;
      let tz = sp.z;
      let guardFaceYaw: number | null = null;
      let waiting = false;
      const chasingGuest = Boolean(state.nightGuest.active && host.nightGuestRig);

      if (chasingGuest && host.nightGuestRig) {
        const np = host.nightGuestRig.group.position;
        tx = np.x;
        tz = np.z + 0.9;
        host.staffWaitTimer = 0;
      } else if (state.timeOfDay >= 17.5) {
        tx = -2.3;
        tz = 5.35;
        guardFaceYaw = 0;
        host.staffWaitTimer = 0;
      } else {
        const [wx, wz] = STAFF_PATROL_WAYPOINTS[host.staffPatrolIdx % STAFF_PATROL_WAYPOINTS.length];
        tx = wx;
        tz = wz;
        const distToWp = Math.hypot(tx - sp.x, tz - sp.z);
        if (distToWp <= 0.22) {
          waiting = true;
          host.staffWaitTimer += dt;
          if (host.staffWaitTimer >= 2.4) {
            host.staffWaitTimer = 0;
            host.staffPatrolIdx = (host.staffPatrolIdx + 1) % STAFF_PATROL_WAYPOINTS.length;
            waiting = false;
          }
        }
      }

      const dx = tx - sp.x;
      const dz = tz - sp.z;
      const dStaff = Math.hypot(dx, dz);
      const speed = chasingGuest ? 2.25 : 1.28;
      const isMoving = !waiting && dStaff > 0.18;
      if (isMoving) {
        const { dirX, dirZ } = host.steerAroundActors(host.staffRig.group, sp, dx, dz, state, false);
        const blend = Math.min(1, dt * 6.5);
        host.staffDirX += (dirX - host.staffDirX) * blend;
        host.staffDirZ += (dirZ - host.staffDirZ) * blend;
        const dLen = Math.hypot(host.staffDirX, host.staffDirZ) || 1;
        const nx = host.staffDirX / dLen;
        const nz = host.staffDirZ / dLen;

        const step = Math.min(dStaff, dt * speed);
        sp.x += nx * step;
        sp.z += nz * step;
        sp.y = 0.02;
        host.resolveNpcColliderPushout(sp, state, false);

        const targetYaw = Math.atan2(nx, nz);
        let diff = targetYaw - host.staffRig.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        host.staffRig.group.rotation.y += diff * Math.min(1, dt * 6);
      } else if (guardFaceYaw !== null) {
        let diff = guardFaceYaw - host.staffRig.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        host.staffRig.group.rotation.y += diff * Math.min(1, dt * 5);
      }
      host.staffRig.setWalking(isMoving);
      host.staffRig.setUmbrella(state.weather === 'rain', 0x15803d);
      const staffDist = Math.hypot(
        host.staffRig.group.position.x - playerPos.x,
        host.staffRig.group.position.z - playerPos.z
      );
      if (staffDist < 15) {
        host.staffRig.update(dt);
      } else if (staffDist < 24 && host.animFrameParity === 0) {
        host.staffRig.update(dt * 2);
      }
    }
  }

  if (host.rivalSomadRig) {
    const somad = host.rivalSomadRig;
    somad.setUmbrella(state.weather === 'rain', 0x991b1b);
    const somadPos = somad.group.position;
    let somadArriving = false;
    if (somad.group.userData.rivalArriving) {
      // Walk in from the street to the gate spot (-1.15, 6.45), then stand facing the kos.
      const dx = -1.15 - somadPos.x;
      const dz = 6.45 - somadPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.18) {
        somadPos.set(-1.15, 0.02, 6.45);
        somad.group.rotation.y = Math.PI;
        somad.setWalking(false);
        somad.group.userData.rivalArriving = false;
        host.onRivalArrived?.(Number(somad.group.userData.rivalStage ?? 0));
      } else {
        const step = Math.min(dist, dt * 1.5);
        somadPos.x += (dx / dist) * step;
        somadPos.z += (dz / dist) * step;
        somad.group.rotation.y = Math.atan2(dx, dz);
        somad.setWalking(true);
        somadArriving = true;
      }
    }
    const rivalDist = Math.hypot(somadPos.x - playerPos.x, somadPos.z - playerPos.z);
    if (somadArriving || rivalDist < 15) {
      somad.update(dt);
    } else if (rivalDist < 24 && host.animFrameParity === 0) {
      somad.update(dt * 2);
    }
  }

  // Mbak Rini (Staf Penjaga Laundry): 08:00-18:00
  if (host.laundryStaffRig) {
    const laundryOpen = state.timeOfDay >= 8 && state.timeOfDay < 18;
    host.laundryStaffRig.group.visible = laundryOpen;
    if (laundryOpen) {
      const pos = host.laundryStaffRig.group.position;
      const dx = host.laundryStaffTargetX - pos.x;
      const dz = host.laundryStaffTargetZ - pos.z;
      const dist = Math.hypot(dx, dz);
      const moving = dist > 0.08;
      if (moving) {
        const step = Math.min(dist, 2.35 * dt);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        const moveYaw = Math.atan2(dx, dz);
        let diff = moveYaw - host.laundryStaffRig.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        host.laundryStaffRig.group.rotation.y += diff * Math.min(1, dt * 10);
      } else {
        let diff = host.laundryStaffFaceYaw - host.laundryStaffRig.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        host.laundryStaffRig.group.rotation.y += diff * Math.min(1, dt * 8);
      }
      host.laundryStaffRig.setWalking(moving);
      host.laundryStaffRig.setCarrying(host.laundryStaffCarry !== 'none');
      if (host.laundryStaffBasketDirty) {
        host.laundryStaffBasketDirty.visible = host.laundryStaffCarry === 'dirty';
      }
      if (host.laundryStaffBasketClean) {
        host.laundryStaffBasketClean.visible = host.laundryStaffCarry === 'clean';
      }
      const laundryStaffDist = Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z);
      if (laundryStaffDist < 15) {
        host.laundryStaffRig.update(dt);
      } else if (laundryStaffDist < 24 && host.animFrameParity === 0) {
        host.laundryStaffRig.update(dt * 2);
      }
    }
  }
}
