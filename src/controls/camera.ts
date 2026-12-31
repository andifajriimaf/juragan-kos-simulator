import type * as THREE from 'three';
import type { CameraDistancePreset, GameState } from '../types';
import type { MutablePoint } from './collision';
import { isOwnerRoomWalkBounds, OWNER_ROOM_HALF_WIDTH, OWNER_ROOM_HALF_DEPTH, OWNER_ROOM_WALK_BOUNDS } from '../game/core/ownerRoom.ts';
import { isPointInsideLaundryInterior } from '../world/laundryBounds.ts';

export type CameraMode = 'isometric' | 'third_person';
export type LaundryCamView = 'overview' | 'counter' | 'machines' | 'ironing' | 'rack' | 'free';

const ISO_BASE_DIST = 14.5;
const WIDE_ZOOM_START = 1;
const WIDE_ZOOM_END = 1.85;
const ROOM_CAMERA_HALF_FOV = 35 * Math.PI / 360;
const FRAME_MARGIN = 0.9;
const ROOM_HALF_HEIGHT = 1.5;

// Distance required by a perspective view of the room's bounding box.
// Support functions find the furthest corner in each frustum direction,
// without constructing vectors, boxes or arrays per frame.
function boxSupport(x: number, y: number, z: number, halfWidth: number, halfDepth: number): number {
  return Math.abs(x) * halfWidth + Math.abs(y) * ROOM_HALF_HEIGHT + Math.abs(z) * halfDepth;
}

function ownerWideDistance(halfWidth: number, halfDepth: number, yaw: number, pitch: number, aspect: number): number {
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  const sp = Math.sin(pitch), cp = Math.cos(pitch);
  const x = sx * cp, z = sz * cp;
  const v = 1 / (Math.tan(ROOM_CAMERA_HALF_FOV) * FRAME_MARGIN);
  const h = v / Math.max(1, aspect);
  return Math.max(
    boxSupport(x - sx * sp * v, sp + cp * v, z - sz * sp * v, halfWidth, halfDepth),
    boxSupport(x + sx * sp * v, sp - cp * v, z + sz * sp * v, halfWidth, halfDepth),
    boxSupport(x + sz * h, sp, z - sx * h, halfWidth, halfDepth),
    boxSupport(x - sz * h, sp, z + sx * h, halfWidth, halfDepth),
  );
}

/** Camera inputs read from PlayerControls each frame. */
export interface CameraView {
  readonly playerPos: THREE.Vector3;
  readonly cameraMode: CameraMode;
  readonly camera?: { readonly aspect: number };
  readonly isoZoom: number;
  readonly isoYaw: number;
  readonly isoPitch: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly laundryCamView: LaundryCamView;
  readonly customWalkBounds?: { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number } | null;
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
  const bounds = view.customWalkBounds;
  const ownerBounds = bounds && isOwnerRoomWalkBounds(bounds) ? bounds : null;
  // The lake and market reuse negative Z coordinates for outdoor paths.
  const outsideKos = bounds != null && !ownerBounds;
  if (view.cameraMode === 'isometric') {
    const inRoom = !outsideKos && (view.playerPos.z < -3.35 || insideLaundry);
    // Cozy close-up dollhouse framing when inside a room or Laundry (same steady camera as kos rooms)
    // Wide shots shift from the player toward the room centre; close shots
    // still follow the player. Remap the full gesture range without a dead zone.
    const wide = ownerBounds ? Math.max(0, Math.min(1,
      (view.isoZoom - WIDE_ZOOM_START) / (WIDE_ZOOM_END - WIDE_ZOOM_START))) : 0;
    const pitch = inRoom ? Math.max(0.58, Math.min(0.88, view.isoPitch)) : view.isoPitch;
    const base = ISO_BASE_DIST * (inRoom ? 0.56 : 1.0);
    const maxDistance = ownerBounds && wide > 0
      ? ownerWideDistance(OWNER_ROOM_HALF_WIDTH + (ownerBounds.maxX - OWNER_ROOM_WALK_BOUNDS.maxX) / 2,
        OWNER_ROOM_HALF_DEPTH + (OWNER_ROOM_WALK_BOUNDS.minZ - ownerBounds.minZ) / 2,
        view.isoYaw, pitch, view.camera?.aspect ?? 16 / 9)
      : 0;
    const dist = wide > 0 ? base + wide * (Math.max(base, maxDistance) - base) : base * view.isoZoom;
    const focusX = ownerBounds ? view.playerPos.x + ((ownerBounds.minX + ownerBounds.maxX) / 2 - view.playerPos.x) * wide : view.playerPos.x;
    const focusZ = ownerBounds ? view.playerPos.z + ((ownerBounds.minZ + ownerBounds.maxZ) / 2 - view.playerPos.z) * wide : view.playerPos.z;
    const horiz = Math.cos(pitch) * dist;
    const height = Math.sin(pitch) * dist;
    pos.set(
      focusX + Math.sin(view.isoYaw) * horiz,
      view.playerPos.y + height + wide * ROOM_HALF_HEIGHT,
      focusZ + Math.cos(view.isoYaw) * horiz
    );
    look.set(
      focusX,
      view.playerPos.y + (inRoom ? 0.85 : 1.0) + wide * (ROOM_HALF_HEIGHT - 0.85),
      focusZ + (inRoom && !insideLaundry ? -0.15 * (1 - wide) : 0)
    );
    return out;
  }

  // Third-person over-the-shoulder fallback (also supports zoom!)
  const inRoom = !outsideKos && (view.playerPos.z < -3.4 || insideLaundry);
  const dist = (inRoom ? 1.9 : 3.3) * Math.max(0.65, Math.min(1.6, view.isoZoom));
  const sinY = Math.sin(view.yaw);
  const cosY = Math.cos(view.yaw);
  const cosP = Math.cos(view.pitch);
  const sinP = Math.sin(view.pitch);
  // Side-zone limits constrain feet, not the orbit. Clamping to the path
  // puts the eye in front of the player on the north pier and west pavement.
  const x = view.playerPos.x + sinY * cosP * dist + cosY * 0.25;
  const z = view.playerPos.z + cosY * cosP * dist - sinY * 0.25;
  const maxCameraX = ownerBounds ? Math.max(36, ownerBounds.maxX + 3.5) : 36;
  pos.set(
    outsideKos ? x : Math.max(-11.5, Math.min(maxCameraX, x)),
    Math.max(
      view.playerPos.y + 0.9,
      Math.min(view.playerPos.y + (inRoom ? 2.85 : 6.2), view.playerPos.y + 1.55 - sinP * dist)
    ),
    outsideKos || ownerBounds ? z : Math.max(-14, Math.min(25.5, z))
  );
  look.set(
    view.playerPos.x - sinY * 3.0,
    view.playerPos.y + 1.38 + Math.sin(view.pitch) * 2.0,
    view.playerPos.z - cosY * 3.0
  );
  return out;
}

/** Reset hanya saat melintasi gapura jalan raya. Orbit dari sisi jalan
 * menjaga garis pandang di samping atap, termasuk pada zoom lebar. */
export function alignStreetEntryCamera(view: {
  isoYaw: number;
  isoPitch: number;
  yaw: number;
  pitch: number;
  cancelAutoCamera(): void;
  cameraPreset: CameraDistancePreset;
  setCameraPreset(preset: CameraDistancePreset, instant: boolean): void;
}, destination: 'market' | 'kos'): void {
  const side = destination === 'market' ? -1 : 1;
  view.cancelAutoCamera();
  view.setCameraPreset(view.cameraPreset, true);
  view.isoYaw = side * 0.22;
  view.isoPitch = 0.92;
  view.yaw = side * Math.PI / 2;
  view.pitch = -0.16;
}
