import * as THREE from 'three';
import type { GameState } from '../types';
import { isStaffOnStrike } from '../game/economy/staffSalary';
import {
  isKosGuardOnDutyTime,
  KOS_GUARD_NIGHT_SHIFT_HOUR,
} from '../game/economy/businessHours.ts';
import { isRiniOnDuty } from '../game/core/laundryShop.ts';
import type { AnimatedFbxCharacter } from './QuaterniusCharacterLoader';

/** Waypoint patroli halaman Kang Ujang (lega dari kolam, kursi taman lama, tangga, & pagar; zero-allocation per frame). */
export const STAFF_PATROL_WAYPOINTS: ReadonlyArray<readonly [number, number]> = [
  [-1.0, 4.2],
  [2.6, 4.0],
  [2.8, 1.2],
  [0.4, 1.1],
  [-1.1, 1.8],
];

/** Posisi jaga gerbang sore-malam Kang Ujang (lega dari pagar depan z=5,65). */
export const STAFF_NIGHT_GUARD_POS: readonly [number, number] = [-2.1, 4.95];

export interface StaffSystemHost {
  readonly staffRig: AnimatedFbxCharacter | null;
  readonly nightGuestRig: AnimatedFbxCharacter | null;
  readonly rivalSomadRig: AnimatedFbxCharacter | null;
  departingRivalSomad: { rig: AnimatedFbxCharacter; dir: 1 | -1; laneZ: number } | null;
  removeDepartingRival(group: THREE.Object3D): void;
  readonly laundryStaffRig: AnimatedFbxCharacter | null;
  readonly laundryStaffTargetX: number;
  readonly laundryStaffTargetZ: number;
  readonly laundryStaffFaceYaw: number;
  readonly laundryStaffCarry: 'none' | 'dirty' | 'clean';
  readonly laundryStaffBasketDirty: THREE.Object3D | null;
  readonly laundryStaffBasketClean: THREE.Object3D | null;
  readonly animFrameParity: number;
  staffWaitTimer: number;
  staffStuckTimer: number;
  staffLastX: number;
  staffLastZ: number;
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
  // Kang Ujang: 06:00-17:30 patroli halaman; 17:30-23:00 jaga gerbang; 23:00-06:00 pulang (sembunyi saat mogok).
  if (host.staffRig) {
    const ujangStrike = isStaffOnStrike(state, 'ujang', state.day);
    const staffOnDuty = !ujangStrike && isKosGuardOnDutyTime(state.timeOfDay);
    host.staffRig.group.visible = staffOnDuty;
    if (staffOnDuty) {
      const sp = host.staffRig.group.position;
      let tx = sp.x;
      let tz = sp.z;
      let guardFaceYaw: number | null = null;
      let waiting = false;
      const chasingGuest = Boolean(state.nightGuest.active && host.nightGuestRig);
      const isPatrolling = !chasingGuest && state.timeOfDay < KOS_GUARD_NIGHT_SHIFT_HOUR;

      if (chasingGuest && host.nightGuestRig) {
        const np = host.nightGuestRig.group.position;
        tx = np.x;
        tz = np.z + 0.9;
        host.staffWaitTimer = 0;
        host.staffStuckTimer = 0;
      } else if (state.timeOfDay >= KOS_GUARD_NIGHT_SHIFT_HOUR) {
        tx = STAFF_NIGHT_GUARD_POS[0];
        tz = STAFF_NIGHT_GUARD_POS[1];
        guardFaceYaw = 0;
        host.staffWaitTimer = 0;
        host.staffStuckTimer = 0;
      } else {
        const [wx, wz] = STAFF_PATROL_WAYPOINTS[host.staffPatrolIdx % STAFF_PATROL_WAYPOINTS.length];
        tx = wx;
        tz = wz;
        const distToWp = Math.hypot(tx - sp.x, tz - sp.z);
        if (distToWp <= 0.28) {
          waiting = true;
          host.staffStuckTimer = 0;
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
      const isMoving = !waiting && dStaff > 0.2;
      if (isMoving) {
        const prevX = sp.x;
        const prevZ = sp.z;
        const { dirX, dirZ } = host.steerAroundActors(host.staffRig.group, sp, dx, dz, state, true);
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

        // Deteksi macet ringan: jika langkah efektif sangat kecil selama >= 1,6 detik saat patroli, lanjut ke waypoint berikutnya.
        if (isPatrolling) {
          const movedFromSample = Math.hypot(sp.x - host.staffLastX, sp.z - host.staffLastZ);
          const movedThisFrame = Math.hypot(sp.x - prevX, sp.z - prevZ);
          if (movedFromSample < 0.14 && movedThisFrame < dt * speed * 0.45) {
            host.staffStuckTimer += dt;
            if (host.staffStuckTimer >= 1.6) {
              host.staffStuckTimer = 0;
              host.staffWaitTimer = 0;
              host.staffPatrolIdx = (host.staffPatrolIdx + 1) % STAFF_PATROL_WAYPOINTS.length;
              host.staffLastX = sp.x;
              host.staffLastZ = sp.z;
            }
          } else {
            host.staffStuckTimer = 0;
            host.staffLastX = sp.x;
            host.staffLastZ = sp.z;
          }
        }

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
    host.rivalSomadRig.setUmbrella(state.weather === 'rain', 0x991b1b);
    const rivalDist = Math.hypot(
      host.rivalSomadRig.group.position.x - playerPos.x,
      host.rivalSomadRig.group.position.z - playerPos.z
    );
    if (rivalDist < 15) {
      host.rivalSomadRig.update(dt);
    } else if (rivalDist < 24 && host.animFrameParity === 0) {
      host.rivalSomadRig.update(dt * 2);
    }
  }

  // Juragan Somad selesai dialog di gerbang -> berbalik mulus & jalan pergi di trotoar depan sampai keluar layar.
  if (host.departingRivalSomad) {
    const dep = host.departingRivalSomad;
    const pos = dep.rig.group.position;
    dep.rig.setUmbrella(state.weather === 'rain', 0x991b1b);
    dep.rig.setWalking(true);
    const speed = 1.38;
    let targetYaw: number;
    if (pos.z < dep.laneZ - 0.06) {
      pos.z = Math.min(dep.laneZ, pos.z + speed * dt);
      targetYaw = 0;
    } else {
      pos.z = dep.laneZ;
      pos.x += dep.dir * speed * dt;
      targetYaw = dep.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    }
    let yawDiff = targetYaw - dep.rig.group.rotation.y;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    dep.rig.group.rotation.y += yawDiff * Math.min(1, dt * 8);
    dep.rig.update(dt);
    if (Math.abs(pos.x) > 24) {
      host.removeDepartingRival(dep.rig.group);
      host.departingRivalSomad = null;
    }
  }

  // Rini menunggu di konter saat papan masih TUTUP.
  if (host.laundryStaffRig) {
    const onDuty = isRiniOnDuty(state);
    host.laundryStaffRig.group.visible = onDuty;
    if (onDuty) {
      const pos = host.laundryStaffRig.group.position;
      let dx = host.laundryStaffTargetX - pos.x;
      let dz = host.laundryStaffTargetZ - pos.z;
      // Walk around the stain island before crossing between counter and washers.
      if (state.upgrades.laundry_mewah) {
        const north = host.laundryStaffTargetZ < -1.55;
        if (north ? pos.z > -2.25 : pos.z < -0.85) {
          const aisle = pos.x < 28.55 ? 26.78 : 30.32;
          dx = aisle - pos.x;
          dz = (Math.abs(dx) > 0.10 ? (north ? -0.82 : -2.28) : (north ? -2.35 : -0.65)) - pos.z;
        }
      }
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
