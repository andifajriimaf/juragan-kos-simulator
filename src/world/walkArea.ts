import { NEAR_CURB_Z, WALK_LIMIT_Z } from '../game/core/streetLayout.ts';
// Batas area jalan yang sah — satu sumber kebenaran untuk tap-to-walk (PlayerControls.setWalkTarget)
// dan clamp per-frame. Murni (tanpa THREE) supaya bisa diuji.
import { EXTERIOR_OWNER_DOOR_POS } from '../game/core/ownerRoom.ts';
import { LAUNDRY_LOT } from './laundryBounds.ts';

export const WALK_AREA = {
  minX: -32.8,
  maxX: 34.8,
  minZ: -12.35,
  maxZ: WALK_LIMIT_Z,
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
 * Jalur aman NPC di trotoar depan kos: di selatan pagar "TANAH DIJUAL" (z=6.02) & tiang lampu
 * (z=6.41), di utara kanstin jalan. Celah gerbang depan (|x| <= 1.6) tetap bebas agar penghuni
 * dan tamu bisa masuk/keluar halaman tanpa terhalang.
 */
export const FRONT_SIDEWALK_LANE = {
  minZ: 6.5,
  maxZ: NEAR_CURB_Z - 0.325,
  gateHalfWidthX: 1.6,
} as const;

/**
 * Batasi Z aktor yang sedang berada di trotoar depan ke jalur amannya.
 * Posisi di celah gerbang, di dalam halaman (z < 6), di jalan aspal (z > NEAR_CURB_Z), atau di seberang
 * jalan dibiarkan apa adanya supaya rute masuk/keluar halaman tidak terganggu.
 */
export function clampFrontSidewalkZ(x: number, z: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return z;
  if (Math.abs(x) <= FRONT_SIDEWALK_LANE.gateHalfWidthX) return z;
  if (z < 6.0 || z > NEAR_CURB_Z) return z;
  return Math.max(FRONT_SIDEWALK_LANE.minZ, Math.min(FRONT_SIDEWALK_LANE.maxZ, z));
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
/** Titik berhenti di depan gerbang Rumah Juragan (seberang jalan, masih di dalam batas jalan). */
const OWNER_HOME_STOP_X = EXTERIOR_OWNER_DOOR_POS.x;
const OWNER_HOME_STOP_Z = EXTERIOR_OWNER_DOOR_POS.z - 0.75;

/**
 * Bangun rute jalan pulang saat tidur menuju gerbang Rumah Juragan di seberang jalan:
 * - Jika pemain sudah di luar halaman kos (trotoar/jalan, z >= roadZ - 0.15),
 *   langsung melangkah menuju gerbang Rumah Juragan.
 * - Jika di dalam kos, turun tangga (bila di Lt.2) lalu keluar melewati gerbang depan
 *   dan menyeberang ke gerbang Rumah Juragan.
 */
export function buildDepartureWaypoints(x: number, y: number, z: number): DepartureWaypoint[] {
  const homeStop: DepartureWaypoint = { x: OWNER_HOME_STOP_X, z: OWNER_HOME_STOP_Z };
  if (isInsideLahanUsahaAlley(x, z)) {
    const startX = Math.max(LAHAN_USAHA_ALLEY.minX, Math.min(LAHAN_USAHA_ALLEY.maxX, x));
    return [{ x: startX, z: SIDEWALK_DEPARTURE_Z }, homeStop];
  }
  if (z >= WALK_AREA.roadZ - 0.15) {
    return [homeStop];
  }
  const waypoints: DepartureWaypoint[] = [];
  if (y > 1.8) {
    waypoints.push({ x: -6.85, z: -1.6 });
    waypoints.push({ x: -6.85, z: 1.8 });
  }
  waypoints.push({ x: 0, z: 3.8 });
  waypoints.push({ x: 0, z: SIDEWALK_DEPARTURE_Z });
  waypoints.push(homeStop);
  return waypoints;
}
