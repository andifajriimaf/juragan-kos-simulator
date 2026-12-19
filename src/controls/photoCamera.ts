// Kamera bebas Mode Foto: orbit di sekitar titik fokus + zoom jarak + geser
// fokus. Semua fungsi murni (tanpa DOM / Three.js) dan hanya menulis angka,
// jadi tidak ada alokasi baru di render loop.

export interface PhotoCameraState {
  active: boolean;
  /** Sudut orbit mengelilingi titik fokus (radian). */
  yaw: number;
  /** Kemiringan kamera ke atas (radian); 0 = sejajar tanah. */
  pitch: number;
  /** Jarak kamera ke titik fokus. */
  dist: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

export interface PhotoVec3 {
  x: number;
  y: number;
  z: number;
}

export const PHOTO_CAM_MIN_DIST = 2.4;
export const PHOTO_CAM_MAX_DIST = 24;
export const PHOTO_CAM_MIN_PITCH = 0.1;
export const PHOTO_CAM_MAX_PITCH = 1.42;
const TARGET_MIN_X = -15;
const TARGET_MAX_X = 39;
const TARGET_MIN_Z = -17;
const TARGET_MAX_Z = 26;
const TARGET_MIN_Y = 0.25;
const TARGET_MAX_Y = 11;

export function createPhotoCameraState(): PhotoCameraState {
  return { active: false, yaw: 0, pitch: 0.45, dist: 8, targetX: 0, targetY: 1.2, targetZ: 0 };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clampTarget(state: PhotoCameraState): void {
  state.targetX = clamp(state.targetX, TARGET_MIN_X, TARGET_MAX_X);
  state.targetY = clamp(state.targetY, TARGET_MIN_Y, TARGET_MAX_Y);
  state.targetZ = clamp(state.targetZ, TARGET_MIN_Z, TARGET_MAX_Z);
}

/** Mulai kamera bebas dari pose kamera sekarang supaya tampilan tidak melompat. */
export function beginPhotoCamera(
  state: PhotoCameraState,
  camX: number,
  camY: number,
  camZ: number,
  lookX: number,
  lookY: number,
  lookZ: number
): void {
  const dx = camX - lookX;
  const dy = camY - lookY;
  const dz = camZ - lookZ;
  const raw = Math.hypot(dx, dy, dz);
  const hasDist = raw > 0.001;
  const dist = clamp(hasDist ? raw : 8, PHOTO_CAM_MIN_DIST, PHOTO_CAM_MAX_DIST);
  state.targetX = lookX;
  state.targetY = lookY;
  state.targetZ = lookZ;
  state.yaw = Math.atan2(dx, dz);
  const rawPitch = Math.asin(clamp(hasDist ? dy / raw : 0.45, -1, 1));
  state.pitch = clamp(rawPitch, PHOTO_CAM_MIN_PITCH, PHOTO_CAM_MAX_PITCH);
  state.dist = dist;
  state.active = true;
  clampTarget(state);
}

/** Putar orbit kamera bebas (radian). */
export function orbitPhotoCamera(state: PhotoCameraState, dYaw: number, dPitch: number): void {
  if (!state.active) return;
  state.yaw += dYaw;
  state.pitch = clamp(state.pitch + dPitch, PHOTO_CAM_MIN_PITCH, PHOTO_CAM_MAX_PITCH);
}

/** Zoom jarak kamera: faktor > 1 menjauh, faktor < 1 mendekat. */
export function zoomPhotoCamera(state: PhotoCameraState, factor: number): void {
  if (!state.active || !Number.isFinite(factor) || factor <= 0) return;
  state.dist = clamp(state.dist * factor, PHOTO_CAM_MIN_DIST, PHOTO_CAM_MAX_DIST);
}

/** Geser titik fokus di bidang datar (right = kanan layar, forward = menjauhi kamera). */
export function panPhotoCamera(state: PhotoCameraState, right: number, forward: number): void {
  if (!state.active) return;
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  state.targetX += cosY * right - sinY * forward;
  state.targetZ += -sinY * right - cosY * forward;
  clampTarget(state);
}

/** Naik/turunkan titik fokus untuk mengatur sudut pengambilan. */
export function raisePhotoCamera(state: PhotoCameraState, amount: number): void {
  if (!state.active) return;
  state.targetY = clamp(state.targetY + amount, TARGET_MIN_Y, TARGET_MAX_Y);
}

/** Tulis posisi & titik pandang kamera bebas ke vektor scratch (tanpa alokasi). */
export function computePhotoCameraPose(state: PhotoCameraState, outPos: PhotoVec3, outLook: PhotoVec3): void {
  const sinP = Math.sin(state.pitch);
  const cosP = Math.cos(state.pitch);
  const horiz = cosP * state.dist;
  outPos.x = state.targetX + Math.sin(state.yaw) * horiz;
  outPos.y = state.targetY + sinP * state.dist;
  outPos.z = state.targetZ + Math.cos(state.yaw) * horiz;
  outLook.x = state.targetX;
  outLook.y = state.targetY;
  outLook.z = state.targetZ;
}
