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
  return isPointInsideLaundryInterior(pos.x, pos.z, Boolean(state.upgrades.laundry_mewah));
}

/** Write the target camera position/look-at into `out` (laundry fixed views, isometric orbit, or third-person). */
export function computeDesiredCamera(view: CameraView, insideLaundry: boolean, out: CameraPose): CameraPose {
  const { pos, look } = out;
  if (insideLaundry) {
    const isLux = view.playerPos.x > 22.0;
    if (isLux) {
      const cx = LAUNDRY_LOT.centerX;
      const cz = LAUNDRY_LOT.centerZ;
      if (view.laundryCamView === 'overview') {
        pos.set(cx - 4.4, 6.2, cz + 6.9);
        look.set(cx + 0.35, 0.95, cz - 0.55);
        return out;
      }
      if (view.laundryCamView === 'counter') {
        pos.set(cx + 0.15, 2.15, cz - 0.85);
        look.set(cx + 0.15, 1.15, cz + 1.85);
        return out;
      }
      if (view.laundryCamView === 'machines') {
        pos.set(cx + 0.35, 2.05, cz + 0.25);
        look.set(cx + 0.35, 1.25, cz - 3.3);
        return out;
      }
      if (view.laundryCamView === 'ironing') {
        pos.set(cx + 0.65, 2.1, cz + 0.25);
        look.set(cx + 4.4, 1.25, cz - 0.95);
        return out;
      }
    } else {
      // Classic front-of-Blok-B Laundry kiosk (cx = 19.65, cz = 2.55, facing -X toward Blok B yard)
      if (view.laundryCamView === 'counter') {
        pos.set(20.1, 2.05, 2.55);
        look.set(16.5, 1.15, 2.55);
        return out;
      }
      if (view.laundryCamView === 'machines') {
        pos.set(18.55, 1.95, 2.55);
        look.set(21.0, 1.15, 2.55);
        return out;
      }
      if (view.laundryCamView === 'ironing') {
        pos.set(18.75, 1.95, 3.6);
        look.set(20.6, 1.05, 4.4);
        return out;
      }
    }
    // Mode kamera bebas ('free'): langsung ikuti posisi & putaran kamera Juragan dari dekat!
  }
  if (view.cameraMode === 'isometric') {
    const inRoom = view.playerPos.z < -3.35;
    // Cozy close-up framing when inside Laundry (free camera) or a kos room so camera follows Juragan closely
    const dist = insideLaundry
      ? Math.max(3.1, Math.min(6.2, ISO_BASE_DIST * view.isoZoom * 0.34))
      : ISO_BASE_DIST * view.isoZoom * (inRoom ? 0.56 : 1.0);
    const pitch = insideLaundry
      ? Math.max(0.42, Math.min(0.76, view.isoPitch))
      : inRoom
        ? Math.max(0.58, Math.min(0.88, view.isoPitch))
        : view.isoPitch;
    const horiz = Math.cos(pitch) * dist;
    const height = Math.sin(pitch) * dist;
    pos.set(
      view.playerPos.x + Math.sin(view.isoYaw) * horiz,
      view.playerPos.y + height,
      view.playerPos.z + Math.cos(view.isoYaw) * horiz
    );
    look.set(
      view.playerPos.x,
      view.playerPos.y + (insideLaundry ? 1.05 : inRoom ? 0.85 : 1.0),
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
