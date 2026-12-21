// Matematika kamera-occlusion yang murni (tanpa THREE), supaya bisa diuji:
// sumbu samping dari kamera ke pemain, daftar offset ray, dan aturan mesh mana
// yang layak jadi penghalang pandangan.

export type RayOffset = readonly [side: number, dy: number];

const MOBILE_RAY_OFFSETS: readonly RayOffset[] = [[0, 1.25]];
const DESKTOP_RAY_OFFSETS: readonly RayOffset[] = [
  [0, 1.2],
  [0.85, 1.35],
  [-0.85, 1.35],
];

/** 1 ray cepat di HP (hemat), 3 ray di desktop supaya pilar & dinding tidak menutupi. */
export function occlusionRayOffsets(isMobile: boolean): readonly RayOffset[] {
  return isMobile ? MOBILE_RAY_OFFSETS : DESKTOP_RAY_OFFSETS;
}

/**
 * Sumbu "kanan" relatif terhadap arah kamera→pemain (di bidang XZ), dinormalisasi.
 * Dipakai untuk menggeser titik target ray ke kiri/kanan badan pemain.
 */
export function sideAxis(
  cameraPos: { x: number; z: number },
  playerPos: { x: number; z: number },
  out?: { rx: number; rz: number }
): { rx: number; rz: number } {
  const rightX = -(playerPos.z - cameraPos.z);
  const rightZ = playerPos.x - cameraPos.x;
  const len = Math.hypot(rightX, rightZ);
  // Kamera & pemain berimpit: tidak ada arah samping, pakai sumbu X sebagai fallback.
  const rx = len < 1e-6 ? 1 : rightX / len;
  const rz = len < 1e-6 ? 0 : rightZ / len;
  if (out) {
    out.rx = rx;
    out.rz = rz;
    return out;
  }
  return { rx, rz };
}

export interface OccluderBoxInfo {
  width: number;
  height: number;
  depth: number;
  x: number;
  z: number;
}

/** Batas area diorama yang masih dipedulikan untuk occlusion (termasuk seberang jalan). */
export const OCCLUDER_BOUNDS = { minX: -24, maxX: 26, minZ: -12, maxZ: 26 } as const;

/** Ukuran kotak minimum agar sebuah mesh dianggap penghalang pandangan. */
export const OCCLUDER_MIN_DIM = 0.65;

/** Apakah mesh kotak ini layak jadi kandidat occluder (cukup besar & di dalam area). */
export function isOccluderCandidate(box: OccluderBoxInfo): boolean {
  const maxDim = Math.max(box.width, box.height, box.depth);
  if (maxDim < OCCLUDER_MIN_DIM) return false;
  const b = OCCLUDER_BOUNDS;
  return box.x >= b.minX && box.x <= b.maxX && box.z >= b.minZ && box.z <= b.maxZ;
}

/** Titik target ray untuk satu offset, dari posisi pemain dan sumbu samping. */
export function rayTarget(
  playerPos: { x: number; y: number; z: number },
  side: { rx: number; rz: number },
  offset: RayOffset,
  out?: { x: number; y: number; z: number }
): { x: number; y: number; z: number } {
  const [offSide, dy] = offset;
  const x = playerPos.x + side.rx * offSide;
  const y = playerPos.y + dy;
  const z = playerPos.z + side.rz * offSide;
  if (out) {
    out.x = x;
    out.y = y;
    out.z = z;
    return out;
  }
  return { x, y, z };
}

/** Jarak minimum kamera dari pemain saat ditarik menjauh dari tembok (meter). */
export const CAMERA_WALL_MIN_DIST = 1.6;
/** Jarak aman kamera di depan tembok setelah ditarik (meter). */
export const CAMERA_WALL_MARGIN = 0.35;

/**
 * Hitung seberapa jauh kamera harus ditarik mendekati pemain agar tidak menembus tembok.
 * `wallHitDist` = jarak dari kamera ke tembok terdekat di raycast kamera→pemain.
 */
export function cameraWallClampPull(
  camDist: number,
  wallHitDist: number,
  margin = CAMERA_WALL_MARGIN,
  minDist = CAMERA_WALL_MIN_DIST
): number {
  if (!Number.isFinite(wallHitDist) || wallHitDist < 0) return 0;
  if (!Number.isFinite(camDist) || camDist <= minDist) return 0;
  const wanted = wallHitDist + margin;
  const maxPull = camDist - minDist;
  return Math.max(0, Math.min(wanted, maxPull));
}
