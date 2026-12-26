import type * as THREE from 'three';
import type { GameState } from '../types';
import type { MutablePoint } from './collision';
import { isOwnerRoomWalkBounds } from '../game/core/ownerRoom.ts';
import { isPointInsideLaundryInterior } from '../world/laundryBounds.ts';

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
  readonly customWalkBounds?: { readonly maxX: number } | null;
}

export interface CameraPose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

export function isInsideLaundryArea(pos: MutablePoint, state?: GameState): boolean {
  if (!state || !state.upgrades.lahan_baru || state.sideBusiness !== 'laundry') return false;
  return isPointInsideLaundryInterior(pos.x, pos.z, Boolean(state.upgrades.laundry_mewah));
}

/** Write the target camera position/look-at into `out` (normal isometric orbit or third-person). */
export function computeDesiredCamera(view: CameraView, insideLaundry: boolean, out: CameraPose): CameraPose {
  const { pos, look } = out;
  if (view.cameraMode === 'isometric') {
    const inRoom = view.playerPos.z < -3.35 || insideLaundry;
    // Cozy close-up dollhouse framing when inside a room or Laundry (same steady camera as kos rooms)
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
      view.playerPos.z + (inRoom && !insideLaundry ? -0.15 : 0)
    );
    return out;
  }

  // Third-person over-the-shoulder fallback (also supports zoom!)
  const inRoom = view.playerPos.z < -3.4 || insideLaundry;
  const dist = (inRoom ? 1.9 : 3.3) * Math.max(0.65, Math.min(1.6, view.isoZoom));
  const sinY = Math.sin(view.yaw);
  const cosY = Math.cos(view.yaw);
  const cosP = Math.cos(view.pitch);
  const sinP = Math.sin(view.pitch);
  // Ekspansi Rumah Juragan memerlukan ruang orbit ekstra di tepi kanan;
  // batas kamera luar rumah & zona lain tetap seperti sebelumnya.
  const maxCameraX = view.customWalkBounds && isOwnerRoomWalkBounds(view.customWalkBounds)
    ? Math.max(36, view.customWalkBounds.maxX + 3.5)
    : 36;
  pos.set(
    Math.max(-11.5, Math.min(maxCameraX, view.playerPos.x + sinY * cosP * dist + cosY * 0.25)),
    Math.max(
      view.playerPos.y + 0.9,
      Math.min(view.playerPos.y + (inRoom ? 2.85 : 6.2), view.playerPos.y + 1.55 - sinP * dist)
    ),
    Math.max(-14.0, Math.min(25.5, view.playerPos.z + cosY * cosP * dist - sinY * 0.25))
  );
  look.set(
    view.playerPos.x - sinY * 3.0,
    view.playerPos.y + 1.38 + Math.sin(view.pitch) * 2.0,
    view.playerPos.z - cosY * 3.0
  );
  return out;
}
