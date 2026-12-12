// Matematika kamera-occlusion yang murni (tanpa THREE), supaya bisa diuji:
// sumbu samping dari kamera ke pemain, daftar offset ray, dan aturan mesh mana
// yang layak jadi penghalang pandangan.

export type RayOffset = readonly [side: number, dy: number];

/** 1 ray cepat di HP (hemat), 3 ray di desktop supaya pilar & dinding tidak menutupi. */
export function occlusionRayOffsets(isMobile: boolean): RayOffset[] {
  return isMobile
    ? [[0, 1.25]]
    : [
        [0, 1.2],
        [0.85, 1.35],
        [-0.85, 1.35],
      ];
}

/**
 * Sumbu "kanan" relatif terhadap arah kamera→pemain (di bidang XZ), dinormalisasi.
 * Dipakai untuk menggeser titik target ray ke kiri/kanan badan pemain.
 */
export function sideAxis(
  cameraPos: { x: number; z: number },
  playerPos: { x: number; z: number }
): { rx: number; rz: number } {
  const rightX = -(playerPos.z - cameraPos.z);
  const rightZ = playerPos.x - cameraPos.x;
  const len = Math.hypot(rightX, rightZ);
  // Kamera & pemain berimpit: tidak ada arah samping, pakai sumbu X sebagai fallback.
  if (len < 1e-6) return { rx: 1, rz: 0 };
  return { rx: rightX / len, rz: rightZ / len };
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
  offset: RayOffset
): { x: number; y: number; z: number } {
  const [offSide, dy] = offset;
  return {
    x: playerPos.x + side.rx * offSide,
    y: playerPos.y + dy,
    z: playerPos.z + side.rz * offSide,
  };
}
