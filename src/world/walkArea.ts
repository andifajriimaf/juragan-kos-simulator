// Batas area jalan yang sah — satu sumber kebenaran untuk tap-to-walk (PlayerControls.setWalkTarget)
// dan clamp per-frame. Murni (tanpa THREE) supaya bisa diuji.
import { LAUNDRY_LOT } from './laundryBounds.ts';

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
  /** North edge of the widened kos-side sidewalk: at/behind it the player is OUTSIDE the
   *  yard (free to walk the sidewalk), even though z is still below roadZ. */
  sidewalkNorthZ: 4.72,
} as const;

function isInsideLaundryLotFootprint(x: number, z: number): boolean {
  return (
    x >= LAUNDRY_LOT.lotMinX &&
    x <= LAUNDRY_LOT.lotMaxX &&
    z >= LAUNDRY_LOT.lotMinZ &&
    z <= LAUNDRY_LOT.lotMaxZ
  );
}

/**
 * Clamp tujuan/posisi ke area jalan yang sah.
 * Di luar petak kos (Blok A/B) — kecuali di lahan Laundry sebelah kanan Blok B jika sudah aktif —
 * pemain diturunkan ke jalan (z >= roadZ) supaya tidak berhenti di batas pagar sambil tetap beranimasi jalan.
 */
export function clampWalkArea(
  x: number,
  z: number,
  hasBlockB: boolean,
  hasLaundryLot = false
): { x: number; z: number } {
  const clampedX = Math.max(WALK_AREA.minX, Math.min(WALK_AREA.maxX, x));
  let clampedZ = Math.max(WALK_AREA.minZ, Math.min(WALK_AREA.maxZ, z));
  if (hasLaundryLot && isInsideLaundryLotFootprint(clampedX, clampedZ)) {
    return { x: clampedX, z: clampedZ };
  }
  const yardMaxX = hasBlockB ? WALK_AREA.yardMaxXWithBlockB : WALK_AREA.yardMaxXWithoutBlockB;
  if ((clampedX < WALK_AREA.yardMinX || clampedX > yardMaxX) && clampedZ < WALK_AREA.sidewalkNorthZ) {
    clampedZ = WALK_AREA.roadZ;
  }
  return { x: clampedX, z: clampedZ };
}

/**
 * Clamp posisi berjalan per-frame agar pemain yang berada di dalam halaman tertahan di tembok
 * samping (clamp X, tidak pernah teleport ke depan), sedangkan pemain di jalan tidak
 * bisa masuk ke lahan samping yang belum dibeli (clamp Z ke roadZ).
 */
export function clampPlayerPosition(
  x: number,
  z: number,
  prevZ: number,
  hasBlockB: boolean,
  hasLaundryLot = false
): { x: number; z: number } {
  let clampedX = Math.max(WALK_AREA.minX, Math.min(WALK_AREA.maxX, x));
  let clampedZ = Math.max(WALK_AREA.minZ, Math.min(WALK_AREA.maxZ, z));
  if (hasLaundryLot && isInsideLaundryLotFootprint(clampedX, clampedZ)) {
    return { x: clampedX, z: clampedZ };
  }
  const yardMaxX = hasBlockB ? WALK_AREA.yardMaxXWithBlockB : WALK_AREA.yardMaxXWithoutBlockB;
  if ((clampedX < WALK_AREA.yardMinX || clampedX > yardMaxX) && clampedZ < WALK_AREA.roadZ) {
    if (prevZ < WALK_AREA.sidewalkNorthZ) {
      if (hasLaundryLot && clampedX >= LAUNDRY_LOT.lotMinX - 0.6) {
        clampedX = Math.max(LAUNDRY_LOT.lotMinX, Math.min(LAUNDRY_LOT.lotMaxX, clampedX));
        clampedZ = Math.max(LAUNDRY_LOT.lotMinZ, clampedZ);
      } else if (clampedX >= WALK_AREA.yardMinX - 0.6 && clampedX <= yardMaxX + 0.6) {
        // Selangkah keluar dari dalam halaman: tahan di tembok samping (kiri/kanan),
        // jangan teleport ke depan! Pemain yang memang sudah jauh di luar (rumput lahan
        // samping) tidak diseret masuk — pagar lahannya sendiri yang menahan lewat collider.
        clampedX = Math.max(WALK_AREA.yardMinX, Math.min(yardMaxX, clampedX));
      }
    } else if (prevZ >= WALK_AREA.roadZ) {
      // Dari jalan depan: tahan di batas jalan, jangan masuk lahan samping yang belum dibeli.
      // (prevZ di antara tepi utara trotoar dan roadZ = sedang jalan di trotoar lebar: bebas.)
      clampedZ = WALK_AREA.roadZ;
    }
  }
  return { x: clampedX, z: clampedZ };
}
