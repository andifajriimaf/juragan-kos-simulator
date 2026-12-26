import { getExitRoomBaseWaypoints, type TenantWaypoint } from './tenantWaypoints.ts';
import { getKolamSafeWaypoints } from './pondWaypoints.ts';
import { LAUNDRY_LOT } from './laundryBounds.ts';
import type { OwnerHouseTier } from '../game/core/ownerHouseProgress.ts';
import { isInsideOwnerRoomBounds } from '../game/core/ownerRoom.ts';

export interface RoofBoundsContext {
  blockBActive: boolean;
  sideBusiness?: string | null;
  laundryLuxury?: boolean;
  ownerHouseTier?: OwnerHouseTier;
}

/** Whether a world position is covered by a roof (so umbrellas are not needed). */
export function isUnderRoofInBounds(x: number, y: number, z: number, ctx: RoofBoundsContext): boolean {
  // Interior Rumah Juragan (kamar pribadi pemilik): beratap selama pemain berada di dalamnya.
  if (isInsideOwnerRoomBounds(x, z, ctx.ownerHouseTier)) return true;
  // Kos Blok A rooms + roofed porch/teras (overhang reaches z = -1.1)
  if (x >= -7.8 && x <= 6.8 && z >= -11.2 && z <= -1.1) return true;
  // Kos Blok B rooms + roofed porch/teras (VIP spa bathrooms extend to z = -12.68)
  if (ctx.blockBActive && x >= 7.8 && x <= 21.8 && z >= -12.8 && z <= -1.1) return true;
  // Floor 2 roofed corridor & connecting bridge
  if (y >= 2.2 && z <= -1.0) return true;
  // Dedicated Luxury Laundry building on the adjacent lot right next to Blok B (after `laundry_mewah`)
  if (
    ctx.blockBActive &&
    ctx.sideBusiness === 'laundry' &&
    ctx.laundryLuxury &&
    x >= LAUNDRY_LOT.roofMinX &&
    x <= LAUNDRY_LOT.roofMaxX &&
    z >= LAUNDRY_LOT.roofMinZ &&
    z <= LAUNDRY_LOT.roofMaxZ
  ) {
    return true;
  }
  // Classic front-of-Blok-B side business kiosk (Basic Laundry / Warung / Kios, x=19.65, z=2.55)
  if (
    ctx.blockBActive &&
    ctx.sideBusiness &&
    ctx.sideBusiness !== 'none' &&
    !(ctx.sideBusiness === 'laundry' && ctx.laundryLuxury) &&
    x >= 16.4 &&
    x <= 22.8 &&
    z >= -0.6 &&
    z <= 5.8
  ) {
    return true;
  }
  return false;
}

/** Append a pond detour only when the luxury pond is active. */
export function appendKolamSafeWaypoints(
  wps: TenantWaypoint[],
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  koiPondVisible: boolean
): void {
  if (!koiPondVisible) return;
  wps.push(...getKolamSafeWaypoints(fromX, fromZ, toX, toZ));
}

export interface ExitRoomWaypointContext {
  floor: 1 | 2;
  block: 'A' | 'B';
  centerX: number;
  floor2Y: number;
  elevatorVisible: boolean;
  koiPondVisible: boolean;
  tamanPondVisible?: boolean;
  random?: () => number;
}

/** Route from inside a room back out to a target spot, optionally around the koi pond. */
export function buildExitRoomWaypointsInRoom(
  spot: [number, number, number],
  ctx: ExitRoomWaypointContext
): TenantWaypoint[] {
  const random = ctx.random ?? Math.random;
  const useLift = ctx.floor === 2 && ctx.elevatorVisible && (ctx.block === 'B' || random() < 0.7);
  const wps = getExitRoomBaseWaypoints({
    floor: ctx.floor,
    block: ctx.block,
    centerX: ctx.centerX,
    floor2Y: ctx.floor2Y,
    useLift,
    destinationX: spot[0],
    tamanPondVisible: ctx.tamanPondVisible,
  });
  // If central Koi Pond is active, insert clean detour waypoints around pond + flank benches
  if (ctx.koiPondVisible && wps.length > 0) {
    const prev = wps[wps.length - 1];
    appendKolamSafeWaypoints(wps, prev.x, prev.z, spot[0], spot[1], true);
  }
  wps.push({ x: spot[0], y: 0.0, z: spot[1] });
  return wps;
}
