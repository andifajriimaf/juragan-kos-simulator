// Batas area jalan yang sah — satu sumber kebenaran untuk tap-to-walk (PlayerControls.setWalkTarget)
// dan clamp per-frame. Murni (tanpa THREE) supaya bisa diuji.

export const WALK_AREA = {
  minX: -32.8,
  maxX: 34.8,
  minZ: -12.35,
  maxZ: 17.9,
  yardMinX: -7.55,
  yardMaxXWithBlockB: 21.0,
  yardMaxXWithoutBlockB: 7.35,
  yardMaxZ: 5.55,
  frontWallZ: -3.75,
  outsideFrontWallZ: -3.25,
  roadZ: 6.35,
} as const;

/**
 * Clamp tujuan/posisi ke area jalan yang sah.
 * Di luar petak kos (Blok A/B) pemain diturunkan ke jalan (z >= roadZ) supaya tidak
 * berhenti di batas pagar sambil tetap beranimasi jalan.
 */
export function clampWalkArea(x: number, z: number, hasBlockB: boolean): { x: number; z: number } {
  const clampedX = Math.max(WALK_AREA.minX, Math.min(WALK_AREA.maxX, x));
  let clampedZ = Math.max(WALK_AREA.minZ, Math.min(WALK_AREA.maxZ, z));
  const yardMaxX = hasBlockB ? WALK_AREA.yardMaxXWithBlockB : WALK_AREA.yardMaxXWithoutBlockB;
  if ((clampedX < WALK_AREA.yardMinX || clampedX > yardMaxX) && clampedZ < WALK_AREA.roadZ) {
    clampedZ = WALK_AREA.roadZ;
  }
  return { x: clampedX, z: clampedZ };
}
