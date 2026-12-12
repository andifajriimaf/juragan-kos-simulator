import type * as THREE from 'three';
import type { GameState } from '../types';
import type { MutablePoint } from './collision';
import { isPointInsideLaundryInterior, LAUNDRY_LOT } from '../world/laundryBounds.ts';

export type CameraMode = 'isometric' | 'third_person';
export type LaundryCamView = 'overview' | 'counter' | 'machines' | 'ironing' | 'free';

const ISO_BASE_DIST = 14.5;

/** Camera inputs read from PlayerControls each frame. */
export interface CameraView {
  readonly playerPos: THREE.Vector3;
  readonly cameraMode: CameraMode;
  readonly isoZoom: number;
  readonly isoYaw: number;
  readonly isoPitch: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly laundryCamView: LaundryCamView;
}

export interface CameraPose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

export function isInsideLaundryArea(pos: MutablePoint, state?: GameState): boolean {
  if (!state || !state.upgrades.lahan_baru || state.sideBusiness !== 'laundry') return false;
  return isPointInsideLaundryInterior(pos.x, pos.z);
}

/** Write the target camera position/look-at into `out` (laundry fixed views, isometric orbit, or third-person). */
export function computeDesiredCamera(view: CameraView, insideLaundry: boolean, out: CameraPose): CameraPose {
  const { pos, look } = out;
  if (insideLaundry) {
    const cx = LAUNDRY_LOT.centerX;
    const cz = LAUNDRY_LOT.centerZ;
    if (view.laundryCamView === 'overview') {
      // Cozy isometric diorama angle framing the entire Laundry interior (front-left looking across counter, washers, & Setrika Uap!)
      pos.set(cx - 4.4, 6.2, cz + 6.9);
      look.set(cx + 0.35, 0.95, cz - 0.55);
      return out;
    }
    if (view.laundryCamView === 'counter') {
      // Serving view from behind the counter facing the cashier desk & customer queue
      pos.set(cx - 0.1, 2.35, cz - 1.55);
      look.set(cx - 0.1, 1.05, cz + 2.35);
      return out;
    }
    if (view.laundryCamView === 'machines') {
      // Clear view of the stacked Washer-Dryer bank & "Layanan Laundry Kilat" signage
      pos.set(cx + 0.35, 2.05, cz + 0.25);
      look.set(cx + 0.35, 1.25, cz - 3.3);
      return out;
    }
    if (view.laundryCamView === 'ironing') {
      // Clear view of the "Setrika Uap" steam-press stations & hanging clothes
      pos.set(cx + 0.65, 2.1, cz + 0.25);
      look.set(cx + 4.4, 1.25, cz - 0.95);
      return out;
    }
    // Mode otomatis di dalam Laundry: kamera halus mengikuti Juragan sambil tetap memperlihatkan isi toko!
    const focusX = view.playerPos.x * 0.55 + cx * 0.45;
    const focusZ = view.playerPos.z * 0.55 + cz * 0.45;
    const dist = 5.4 * Math.max(0.55, Math.min(1.65, view.isoZoom));
    const pitch = Math.max(0.45, Math.min(0.95, view.isoPitch));
    const horiz = Math.cos(pitch) * dist;
    const height = Math.sin(pitch) * dist;
    const yawAngle = view.cameraMode === 'isometric' ? view.isoYaw : view.yaw;
    pos.set(
      focusX + Math.sin(yawAngle) * horiz,
      Math.max(1.8, view.playerPos.y + height),
      focusZ + Math.cos(yawAngle) * horiz
    );
    look.set(
      focusX,
      view.playerPos.y + 0.95,
      focusZ - 0.35
    );
    return out;
  }
  if (view.cameraMode === 'isometric') {
    const inRoom = view.playerPos.z < -3.35;
    // Cozy close-up dollhouse framing when inside a room (like Warung Life / Indonesian life-sim!)
    const dist = ISO_BASE_DIST * view.isoZoom * (inRoom ? 0.56 : 1.0);
    const pitch = inRoom ? Math.max(0.58, Math.min(0.88, view.isoPitch)) : view.isoPitch;
    const horiz = Math.cos(pitch) * dist;
    const height = Math.sin(pitch) * dist;
    pos.set(
      view.playerPos.x + Math.sin(view.isoYaw) * horiz,
      view.playerPos.y + height,
      view.playerPos.z + Math.cos(view.isoYaw) * horiz
    );
    look.set(
      view.playerPos.x,
      view.playerPos.y + (inRoom ? 0.85 : 1.0),
      view.playerPos.z + (inRoom ? -0.15 : 0)
    );
    return out;
  }

  // Third-person over-the-shoulder fallback (also supports zoom!)
  const inRoom = view.playerPos.z < -3.4;
  const dist = (inRoom ? 1.9 : 3.3) * Math.max(0.65, Math.min(1.6, view.isoZoom));
  const sinY = Math.sin(view.yaw);
  const cosY = Math.cos(view.yaw);
  const cosP = Math.cos(view.pitch);
  const sinP = Math.sin(view.pitch);
  pos.set(
    Math.max(-11.5, Math.min(36.0, view.playerPos.x + sinY * cosP * dist + cosY * 0.25)),
    Math.max(0.9, Math.min(inRoom ? 2.85 : 6.2, view.playerPos.y + 1.55 - sinP * dist)),
    Math.max(-14.0, Math.min(25.5, view.playerPos.z + cosY * cosP * dist - sinY * 0.25))
  );
  look.set(
    view.playerPos.x - sinY * 3.0,
    view.playerPos.y + 1.38 + Math.sin(view.pitch) * 2.0,
    view.playerPos.z - cosY * 3.0
  );
  return out;
}
