import type * as THREE from 'three';
import type { GameState } from '../types';
import type { MutablePoint } from './collision';

export type CameraMode = 'isometric' | 'third_person';
export type LaundryCamView = 'counter' | 'machines' | 'free';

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
  return (
    pos.x >= 18.08 &&
    pos.x <= 20.95 &&
    pos.z >= 0.08 &&
    pos.z <= 4.98
  );
}

/** Write the target camera position/look-at into `out` (laundry fixed views, isometric orbit, or third-person). */
export function computeDesiredCamera(view: CameraView, insideLaundry: boolean, out: CameraPose): CameraPose {
  const { pos, look } = out;
  if (insideLaundry) {
    if (view.laundryCamView === 'counter') {
      // Fixed Warteg-style serving camera in front of the machines (unobstructed view of counter & 3 customers!)
      pos.set(19.75, 1.72, 2.55);
      look.set(16.65, 1.22, 2.55);
      return out;
    }
    if (view.laundryCamView === 'machines') {
      // Positioned at the inner edge of the counter (clear of outside customers/umbrellas) with 58° interior FOV so all 3 Washer-Dryer towers fit cleanly!
      pos.set(17.95, 1.56, 2.55);
      look.set(20.42, 1.12, 2.55);
      return out;
    }
    // Free 360° orbit POV inside Laundry when player chooses 'Kamera Bebas'
    const dist = 3.1 * Math.max(0.45, Math.min(2.2, view.isoZoom));
    const pitch = Math.max(0.18, Math.min(1.15, view.isoPitch));
    const horiz = Math.cos(pitch) * dist;
    const height = Math.sin(pitch) * dist;
    const yawAngle = view.cameraMode === 'isometric' ? view.isoYaw : view.yaw;
    pos.set(
      view.playerPos.x + Math.sin(yawAngle) * horiz,
      Math.max(1.15, view.playerPos.y + 1.15 + height * 0.72),
      view.playerPos.z + Math.cos(yawAngle) * horiz
    );
    look.set(
      view.playerPos.x - Math.sin(yawAngle) * 1.45,
      view.playerPos.y + 1.25,
      view.playerPos.z - Math.cos(yawAngle) * 1.45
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
    Math.max(-11.5, Math.min(25.0, view.playerPos.x + sinY * cosP * dist + cosY * 0.25)),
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
