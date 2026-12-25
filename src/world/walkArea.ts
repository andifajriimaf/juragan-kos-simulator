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
} as const;

export const LAHAN_USAHA_ALLEY = {
  minX: -11.35,
  maxX: -9.05,
  minZ: -6.2,
  maxZ: 6.35,
  centerX: -10.2,
} as const;

function isInsideLahanUsahaAlley(x: number, z: number): boolean {
  return (
    x >= LAHAN_USAHA_ALLEY.minX &&
    x <= LAHAN_USAHA_ALLEY.maxX &&
    z >= LAHAN_USAHA_ALLEY.minZ &&
    z <= LAHAN_USAHA_ALLEY.maxZ
  );
}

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
  if (isInsideLahanUsahaAlley(clampedX, clampedZ)) {
    return { x: clampedX, z: clampedZ };
  }
  if (hasLaundryLot && isInsideLaundryLotFootprint(clampedX, clampedZ)) {
    return { x: clampedX, z: clampedZ };
  }
  const yardMaxX = hasBlockB ? WALK_AREA.yardMaxXWithBlockB : WALK_AREA.yardMaxXWithoutBlockB;
  if ((clampedX < WALK_AREA.yardMinX || clampedX > yardMaxX) && clampedZ < WALK_AREA.roadZ) {
    clampedZ = WALK_AREA.roadZ;
  }
  return { x: clampedX, z: clampedZ };
}

export interface WalkPoint {
  x: number;
  z: number;
}

function finishClamp(out: WalkPoint | undefined, x: number, z: number): WalkPoint {
  if (!out) return { x, z };
  out.x = x;
  out.z = z;
  return out;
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
  hasLaundryLot = false,
  out?: WalkPoint
): WalkPoint {
  let clampedX = Math.max(WALK_AREA.minX, Math.min(WALK_AREA.maxX, x));
  let clampedZ = Math.max(WALK_AREA.minZ, Math.min(WALK_AREA.maxZ, z));
  if (isInsideLahanUsahaAlley(clampedX, clampedZ)) {
    return finishClamp(out, clampedX, clampedZ);
  }
  if (hasLaundryLot && isInsideLaundryLotFootprint(clampedX, clampedZ)) {
    return finishClamp(out, clampedX, clampedZ);
  }
  const yardMaxX = hasBlockB ? WALK_AREA.yardMaxXWithBlockB : WALK_AREA.yardMaxXWithoutBlockB;
  if ((clampedX < WALK_AREA.yardMinX || clampedX > yardMaxX) && clampedZ < WALK_AREA.roadZ) {
    const nearAlleyWall =
      prevZ < WALK_AREA.roadZ &&
      clampedX >= LAHAN_USAHA_ALLEY.minX - 0.85 &&
      clampedX <= LAHAN_USAHA_ALLEY.maxX + 0.85;
    if (nearAlleyWall) {
      clampedX = Math.max(LAHAN_USAHA_ALLEY.minX, Math.min(LAHAN_USAHA_ALLEY.maxX, clampedX));
      clampedZ = Math.max(LAHAN_USAHA_ALLEY.minZ, clampedZ);
      return finishClamp(out, clampedX, clampedZ);
    }
    const nearYardSideWall = clampedX >= WALK_AREA.yardMinX - 0.85 && clampedX <= yardMaxX + 0.85;
    if (prevZ < WALK_AREA.roadZ && nearYardSideWall) {
      if (hasLaundryLot && clampedX >= LAUNDRY_LOT.lotMinX - 0.6) {
        clampedX = Math.max(LAUNDRY_LOT.lotMinX, Math.min(LAUNDRY_LOT.lotMaxX, clampedX));
        clampedZ = Math.max(LAUNDRY_LOT.lotMinZ, clampedZ);
      } else {
        // Sudah di dalam halaman: tahan di tembok samping (kiri/kanan), jangan teleport ke depan!
        clampedX = Math.max(WALK_AREA.yardMinX, Math.min(yardMaxX, clampedX));
      }
    } else {
      // Dari jalan/trotoar depan (termasuk jika terdorong NPC): tahan di batas trotoar, jangan pernah pental X ke kos!
      clampedZ = WALK_AREA.roadZ;
    }
  }
  return finishClamp(out, clampedX, clampedZ);
}

export interface DepartureWaypoint {
  x: number;
  z: number;
}

const SIDEWALK_DEPARTURE_Z = 7.2;
const SIDEWALK_DEPARTURE_STEP = 4.5;

/**
 * Bangun rute jalan pulang saat klik Tidur:
 * - Jika pemain sudah di luar halaman kos (trotoar/jalan, z >= roadZ - 0.15),
 *   langsung melangkah ke garis trotoar terdekat lalu meninggalkan trotoar ke arah ujung terdekat
 *   (tidak pernah berbalik masuk halaman kos / menembus pagar).
 * - Jika di dalam kos, turun tangga (bila di Lt.2) lalu keluar melewati gerbang depan.
 */
export function buildDepartureWaypoints(x: number, y: number, z: number): DepartureWaypoint[] {
  if (isInsideLahanUsahaAlley(x, z)) {
    const startX = Math.max(LAHAN_USAHA_ALLEY.minX, Math.min(LAHAN_USAHA_ALLEY.maxX, x));
    const exitX = Math.max(WALK_AREA.minX, startX - SIDEWALK_DEPARTURE_STEP);
    return [
      { x: startX, z: SIDEWALK_DEPARTURE_Z },
      { x: exitX, z: SIDEWALK_DEPARTURE_Z },
    ];
  }

  if (z >= WALK_AREA.roadZ - 0.15) {
    const waypoints: DepartureWaypoint[] = [];
    const startX = Math.max(WALK_AREA.minX, Math.min(WALK_AREA.maxX, x));
    if (Math.abs(z - SIDEWALK_DEPARTURE_Z) > 0.35) {
      waypoints.push({ x: startX, z: SIDEWALK_DEPARTURE_Z });
    }
    const exitDir = startX < 0 ? -1 : 1;
    const exitX = Math.max(
      WALK_AREA.minX,
      Math.min(WALK_AREA.maxX, startX + exitDir * SIDEWALK_DEPARTURE_STEP)
    );
    waypoints.push({ x: exitX, z: SIDEWALK_DEPARTURE_Z });
    return waypoints;
  }

  const waypoints: DepartureWaypoint[] = [];
  if (y > 1.8) {
    waypoints.push({ x: -6.85, z: -1.6 });
    waypoints.push({ x: -6.85, z: 1.8 });
  }
  waypoints.push({ x: 0, z: 3.8 });
  waypoints.push({ x: 0, z: SIDEWALK_DEPARTURE_Z });
  waypoints.push({ x: SIDEWALK_DEPARTURE_STEP, z: SIDEWALK_DEPARTURE_Z });
  return waypoints;
}
