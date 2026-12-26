import { NEAR_CURB_Z, FAR_CURB_Z } from '../game/core/streetLayout.ts';
// Logika gerak pemain yang sebelumnya inline di PlayerControls: jalan keluar
// (cutscene akhir), jalan manual (WASD/joystick/tap-to-walk), tabrakan & clamp
// area. State tetap dipegang PlayerControls lewat host interface di bawah, dan
// tiap fungsi hanya menulis angka/vektor scratch supaya render loop bebas alokasi.

import type * as THREE from 'three';
import type { AABB } from '../world/KosWorld';
import type { GameState } from '../types';
import { clampPlayerPosition } from '../world/walkArea';
import { resolvePlayerCollisions } from './collision';
import { blockStairClipping, clampToUpperFloor } from './floorGuards';
import type { CameraMode, LaundryCamView } from './camera';
import { updateCameraAutoAlign, type CameraAutoAlignHost } from './cameraAutoAlign';

const clampScratch = { x: 0, z: 0 };

export interface MoveVelocity {
  vx: number;
  vz: number;
  movingSpeed: number;
}

/** Bagian PlayerControls yang dibaca & ditulis logika gerak. */
export interface PlayerMovementHost extends CameraAutoAlignHost {
  readonly keys: ReadonlySet<string>;
  readonly cameraMode: CameraMode;
  readonly moveSpeed: number;
  readonly playerRadius: number;
  readonly playerPos: THREE.Vector3;
  readonly laundryCamView: LaundryCamView;
  readonly canSprint: boolean;
  readonly hasBlockB: boolean;
  readonly hasLaundryLot: boolean;
  readonly customWalkBounds?: { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number } | null;
  readonly customGroundY?: ((x: number, z: number) => number) | null;
  readonly onWalkState: (walking: boolean) => void;
  isSitting: boolean;
  isSprinting: boolean;
  sprintLocked: boolean;
  joyX: number;
  joyY: number;
  walkTarget: THREE.Vector3 | null;
  charFacingYaw: number;
  lastTrafficWarnTime: number;
  departureWaypoints: { x: number; z: number }[];
  onDepartureDone: (() => void) | null;
  standUp(): void;
  isInsideLaundry(state?: GameState): boolean;
}

/**
 * Jalan keluar mengikuti waypoint satu per satu. Mengembalikan `true` saat
 * waypoint terakhir tercapai & callback selesai dipanggil — pemanggil berhenti
 * memperbarui frame itu (sama seperti `return` sebelumnya).
 */
export function advanceDepartureWalk(host: PlayerMovementHost, dt: number, out: MoveVelocity): boolean {
  const wp = host.departureWaypoints[0];
  const dx = wp.x - host.playerPos.x;
  const dz = wp.z - host.playerPos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.35) {
    host.departureWaypoints.shift();
    if (host.departureWaypoints.length === 0 && host.onDepartureDone) {
      const cb = host.onDepartureDone;
      host.onDepartureDone = null;
      host.onWalkState(false);
      cb();
      return true;
    }
  } else {
    const step = Math.min(dist, host.moveSpeed * 1.15 * dt);
    out.vx = (dx / dist) * step;
    out.vz = (dz / dist) * step;
    host.playerPos.x += out.vx;
    host.playerPos.z += out.vz;
    out.movingSpeed = 1;
    const targetFacing = Math.atan2(out.vx, out.vz);
    let diff = targetFacing - host.charFacingYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    host.charFacingYaw += diff * Math.min(1, dt * 13);
  }
  return false;
}

/** Kecepatan gerak manual frame ini (WASD/panah/joystick) atau tap-to-walk; ditulis ke `out`. */
export function computeManualMoveVelocity(
  host: PlayerMovementHost,
  dt: number,
  state: GameState,
  out: MoveVelocity
): MoveVelocity {
  out.vx = 0;
  out.vz = 0;
  out.movingSpeed = 0;
  let forward = 0;
  let strafe = 0;
  if (host.keys.has('KeyW') || host.keys.has('ArrowUp')) forward += 1;
  if (host.keys.has('KeyS') || host.keys.has('ArrowDown')) forward -= 1;
  if (host.keys.has('KeyD') || (host.cameraMode === 'isometric' && host.keys.has('ArrowRight'))) strafe += 1;
  if (host.keys.has('KeyA') || (host.cameraMode === 'isometric' && host.keys.has('ArrowLeft'))) strafe -= 1;

  updateCameraAutoAlign(host, dt);
  forward -= host.joyY;
  strafe += host.joyX;

  // PUBG-style Auto-Sprint lock: hands-free forward run when idle, or sprint in any 360° direction you steer!
  if (host.sprintLocked) {
    const pullBackIn3p =
      host.cameraMode !== 'isometric' &&
      (forward < -0.25 || host.keys.has('KeyS') || host.keys.has('ArrowDown'));
    if (!host.canSprint || pullBackIn3p) {
      host.sprintLocked = false;
    } else if (Math.hypot(forward, strafe) < 0.08) {
      forward = 1;
    }
  }

  const shiftHeld = host.keys.has('ShiftLeft') || host.keys.has('ShiftRight');
  const wantsSprint = host.canSprint && !host.isSitting && (shiftHeld || host.sprintLocked);

  const inputLen = Math.hypot(forward, strafe);
  if (inputLen > 0.05) {
    host.standUp();
    host.walkTarget = null;
    if (inputLen > 1) {
      forward /= inputLen;
      strafe /= inputLen;
    }
    const activeSpeed = wantsSprint ? host.moveSpeed * 1.38 : host.moveSpeed;
    host.isSprinting = wantsSprint;
    if (host.isInsideLaundry(state) && host.laundryCamView !== 'free') {
      // Align WASD / joystick directly to the active Laundry camera angle
      let fwdX = 0;
      let fwdZ = -1;
      if (host.laundryCamView === 'overview') {
        fwdX = 0.54;
        fwdZ = -0.84;
      } else if (host.laundryCamView === 'counter') {
        fwdX = 0;
        fwdZ = 1;
      } else if (host.laundryCamView === 'machines') {
        fwdX = 0;
        fwdZ = -1;
      } else if (host.laundryCamView === 'ironing') {
        fwdX = 1;
        fwdZ = 0;
      }
      const rightX = -fwdZ;
      const rightZ = fwdX;
      out.vx = (fwdX * forward + rightX * strafe) * activeSpeed * dt;
      out.vz = (fwdZ * forward + rightZ * strafe) * activeSpeed * dt;
    } else if (host.cameraMode === 'isometric') {
      // Move aligned to current rotated isometric camera yaw (works inside Laundry 360° POV too!)
      const fwdX = -Math.sin(host.isoYaw);
      const fwdZ = -Math.cos(host.isoYaw);
      const rightX = -fwdZ;
      const rightZ = fwdX;
      out.vx = (fwdX * forward + rightX * strafe) * activeSpeed * dt;
      out.vz = (fwdZ * forward + rightZ * strafe) * activeSpeed * dt;
    } else {
      const sin = Math.sin(host.yaw);
      const cos = Math.cos(host.yaw);
      out.vx = (-sin * forward + cos * strafe) * activeSpeed * dt;
      out.vz = (-cos * forward - sin * strafe) * activeSpeed * dt;
    }
    out.movingSpeed = Math.min(1, inputLen);
  } else if (host.walkTarget) {
    // Click/Tap-to-walk smoothly!
    const dx = host.walkTarget.x - host.playerPos.x;
    const dz = host.walkTarget.z - host.playerPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) {
      host.walkTarget = null;
      host.isSprinting = false;
    } else {
      const activeSpeed = wantsSprint ? host.moveSpeed * 1.38 : host.moveSpeed;
      host.isSprinting = wantsSprint;
      const step = Math.min(dist, activeSpeed * dt);
      out.vx = (dx / dist) * step;
      out.vz = (dz / dist) * step;
      out.movingSpeed = 1;
    }
  } else {
    host.isSprinting = false;
  }
  return out;
}

/** Terapkan langkah gerak ke posisi pemain: tabrakan, clamp area, lantai atas, lalu hadap badan. */
export function applyPlayerMovement(
  host: PlayerMovementHost,
  dt: number,
  elapsed: number,
  colliders: AABB[],
  state: GameState,
  vx: number,
  vz: number,
  movingSpeed: number,
  isTrafficBlocking?: (x: number, z: number) => boolean,
  onTrafficWarning?: () => void
): void {
  if (movingSpeed <= 0.02) return;
  const curX = host.playerPos.x;
  const curZ = host.playerPos.z;
  const nextX = curX + vx;
  const nextZ = curZ + vz;
  // Let Juragan step onto the road so approaching vehicles brake & shout omelan, while solid vehicle AABBs block walking through any car/motorbike!
  if (
    isTrafficBlocking &&
    nextZ >= NEAR_CURB_Z &&
    nextZ <= FAR_CURB_Z &&
    isTrafficBlocking(nextX, nextZ) &&
    elapsed - host.lastTrafficWarnTime > 2.6
  ) {
    host.lastTrafficWarnTime = elapsed;
    onTrafficWarning?.();
  }
  host.playerPos.x = nextX;
  host.playerPos.z = nextZ;
  resolvePlayerCollisions(host.playerPos, host.playerRadius, colliders, state, !host.customWalkBounds);

  if (host.customWalkBounds) {
    const b = host.customWalkBounds;
    host.playerPos.x = Math.max(b.minX, Math.min(b.maxX, host.playerPos.x));
    host.playerPos.z = Math.max(b.minZ, Math.min(b.maxZ, host.playerPos.z));
    if (!host.customGroundY) {
      host.playerPos.y = 0;
    }
  } else {
    const walk = clampPlayerPosition(
      host.playerPos.x,
      host.playerPos.z,
      curZ,
      host.hasBlockB,
      host.hasLaundryLot,
      clampScratch
    );
    host.playerPos.x = walk.x;
    host.playerPos.z = walk.z;

    clampToUpperFloor(host.playerPos, state);
  }

  // Cancel tap-to-walk if collision or world/balcony boundary stopped forward progress (prevents walking in place)
  if (host.walkTarget) {
    const movedDist = Math.hypot(host.playerPos.x - curX, host.playerPos.z - curZ);
    const intendedDist = Math.hypot(vx, vz);
    if (intendedDist > 0.001 && movedDist < intendedDist * 0.15) {
      host.walkTarget = null;
    }
  }

  if (!host.customWalkBounds) {
    blockStairClipping(host.playerPos, curX, curZ, state);
  }

  const targetFacing = Math.atan2(vx, vz);
  let diff = targetFacing - host.charFacingYaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  host.charFacingYaw += diff * Math.min(1, dt * 13);
}
