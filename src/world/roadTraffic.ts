import { NEAR_CURB_Z, FAR_CURB_Z } from '../game/core/streetLayout.ts';
export interface RoadTrafficVehicle {
  kind: 'car' | 'mpv' | 'bike';
  group: { visible: boolean; position: { x: number } };
  laneZ: number;
  dir: 1 | -1;
  currentSpeed: number;
}

/** Setengah lebar zona zebra cross di depan gerbang kos (x = 0, lebar marka 2.8m + margin ramah). */
export const ZEBRA_CROSS_HALF_X = 2.15;

/** Posisi pemain yang dibutuhkan mesin lalu lintas (cukup x & z). */
export interface TrafficPlayerPosition {
  readonly x: number;
  readonly z: number;
}

/** Aturan batas jalan tempat kendaraan berputar & masuk kembali (dipakai bersama KosKita & Pasar). */
export interface TrafficRoadProfile {
  /** Batas |x| tempat kendaraan keluar layar lalu masuk lagi dari ujung seberang. */
  readonly wrapX: number;
  /** Jarak dari pusat jalan saat kendaraan aktif masuk kembali. */
  readonly respawnFarX: number;
  /** Rentang acak tambahan posisi masuk kembali (0 = selalu dari tepi yang sama). */
  readonly respawnSpreadX: number;
  /** Jarak antar-slot saat beberapa kendaraan aktif masuk kembali bersamaan. */
  readonly respawnStaggerX: number;
  /** Posisi |x| jauh untuk kendaraan yang diparkir di luar layar saat jalan lengang. */
  readonly parkedX: number;
}

/** Jalan raya depan KosKita: kendaraan berputar di ±48 dan masuk kembali dari ujung yang jauh. */
export const STREET_TRAFFIC_PROFILE: TrafficRoadProfile = {
  wrapX: 48,
  respawnFarX: 78,
  respawnSpreadX: 52,
  respawnStaggerX: 22,
  parkedX: 400,
};

/** Jalan Pasar RT 04 (56 m): kendaraan berputar di ujung jalan pasar, ±32. */
export const MARKET_TRAFFIC_PROFILE: TrafficRoadProfile = {
  wrapX: 32,
  respawnFarX: 32,
  respawnSpreadX: 0,
  respawnStaggerX: 0,
  parkedX: 400,
};

/** True bila posisi pemain berada di area penyeberangan zebra cross (termasuk tepi trotoar masuk). */
export function isPlayerOnZebraCross(x: number, z: number): boolean {
  return Math.abs(x) <= ZEBRA_CROSS_HALF_X && z >= NEAR_CURB_Z - 0.87 && z <= FAR_CURB_Z + 0.63;
}

export function getNearestRoadVehicleKind(
  vehicles: readonly RoadTrafficVehicle[],
  x: number,
  z: number
): 'motor' | 'car' | null {
  let bestDist = Infinity;
  let bestKind: 'motor' | 'car' | null = null;
  for (const vehicle of vehicles) {
    if (!vehicle.group.visible) continue;
    const dist = Math.hypot(vehicle.group.position.x - x, vehicle.laneZ - z);
    if (dist < 10.5 && dist < bestDist) {
      bestDist = dist;
      bestKind = vehicle.kind === 'bike' ? 'motor' : 'car';
    }
  }
  return bestKind;
}

export interface PassingVehicleSound {
  kind: 'motor' | 'car';
  proximity: number;
}

export function getPassingVehicleSound(
  vehicles: readonly RoadTrafficVehicle[],
  x: number,
  z: number,
  out?: PassingVehicleSound
): PassingVehicleSound | null {
  let bestDist = Infinity;
  let bestKind: 'motor' | 'car' | null = null;
  for (const vehicle of vehicles) {
    if (!vehicle.group.visible || vehicle.currentSpeed < 1.2) continue;
    const dist = Math.hypot(vehicle.group.position.x - x, vehicle.laneZ - z);
    if (dist < 13.5 && dist < bestDist) {
      bestDist = dist;
      bestKind = vehicle.kind === 'bike' ? 'motor' : 'car';
    }
  }
  if (!bestKind) return null;
  const proximity = Math.max(0.25, Math.min(1, 1 - bestDist / 14));
  if (out) {
    out.kind = bestKind;
    out.proximity = proximity;
    return out;
  }
  return { kind: bestKind, proximity };
}

export function isVehicleNearRoadCrossing(
  vehicles: readonly RoadTrafficVehicle[],
  x: number,
  z: number
): boolean {
  if (z < NEAR_CURB_Z || z > FAR_CURB_Z) return false;
  const onZebra = isPlayerOnZebraCross(x, z);
  for (const vehicle of vehicles) {
    if (!vehicle.group.visible) continue;
    // Di zebra cross, kendaraan yang sudah melambat/berhenti ramah tidak boleh mendorong/menahan pemain.
    if (onZebra && vehicle.currentSpeed < 0.85) continue;
    const dx = x - vehicle.group.position.x;
    const aheadDist = vehicle.dir === 1 ? dx : -dx;
    const nearX = aheadDist > -3.4 && aheadDist < 6.2;
    const nearZ = Math.abs(vehicle.laneZ - z) < 2.25;
    if (nearX && nearZ) return true;
  }
  return false;
}
