export interface TenantWaypoint {
  x: number;
  y: number;
  z: number;
}

const STAIR_X = -6.82;

/** True when an actor is entering, climbing, or exiting the narrow left exterior staircase (x ≈ -6.82). */
export function isInStairwayCorridor(
  posX: number,
  posY: number,
  posZ: number,
  wpX: number,
  wpY: number,
  wpZ: number
): boolean {
  if (posY > 0.2 || wpY > 0.2) return true;
  const headingToStairBase = Math.abs(wpX - STAIR_X) < 0.55 && wpZ >= -2.4 && wpZ <= 2.35;
  const nearStairZone = Math.abs(posX - STAIR_X) < 1.35 && posZ >= -2.5 && posZ <= 3.1;
  return headingToStairBase && nearStairZone;
}

/** Shared ground-to-floor-2 route over the exterior staircase. */
export function getStairwayUpWaypoints(floor2Y: number, groundY = 0): TenantWaypoint[] {
  return [
    { x: STAIR_X, y: groundY, z: 2.05 },
    { x: STAIR_X, y: 0.24, z: 1.5 },
    { x: STAIR_X, y: 3.24, z: -1.3 },
    { x: STAIR_X, y: floor2Y, z: -2.22 },
  ];
}

/** Shared floor-2-to-ground route, in reverse staircase order. */
export function getStairwayDownWaypoints(floor2Y: number): TenantWaypoint[] {
  return [
    { x: STAIR_X, y: floor2Y, z: -2.22 },
    { x: STAIR_X, y: 3.24, z: -1.3 },
    { x: STAIR_X, y: 0.24, z: 1.5 },
    { x: STAIR_X, y: 0, z: 2.05 },
  ];
}

/** Shared connector point where the Blok A balcony meets the Blok B skybridge. */
export function getSkybridgeJunctionWaypoint(floor2Y: number): TenantWaypoint {
  return { x: 7.25, y: floor2Y, z: -2.22 };
}



export interface ExitRoomWaypointInput {
  floor: 1 | 2;
  block: 'A' | 'B';
  centerX: number;
  floor2Y: number;
  useLift: boolean;
  destinationX: number;
  tamanPondVisible?: boolean;
}

/** Builds the fixed part of a room-exit route; lift selection stays with the caller. */
export function getExitRoomBaseWaypoints(input: ExitRoomWaypointInput): TenantWaypoint[] {
  const { floor, block, centerX, floor2Y, useLift, destinationX, tamanPondVisible } = input;
  const wps: TenantWaypoint[] = [];
  if (floor === 2) {
    wps.push({ x: centerX, y: floor2Y, z: -2.22 });
    if (useLift) {
      wps.push(getSkybridgeJunctionWaypoint(floor2Y));
      wps.push({ x: 7.25, y: floor2Y, z: -3.95 });
      wps.push({ x: 7.25, y: 0.16, z: -3.95 });
      wps.push({ x: 7.25, y: 0, z: -2.25 });
      wps.push({ x: destinationX >= 7.25 ? 11.4 : 2.95, y: 0, z: 0.55 });
    } else {
      if (block === 'B') wps.push(getSkybridgeJunctionWaypoint(floor2Y));
      wps.push(...getStairwayDownWaypoints(floor2Y));
    }
  } else {
    wps.push({ x: centerX, y: 0.08, z: -1.95 });
    if (block === 'A' && centerX < -2.0 && tamanPondVisible) {
      wps.push({ x: 0.0, y: 0.08, z: -1.95 });
      wps.push({ x: 0.0, y: 0.0, z: -0.4 });
    }
    if (block === 'B') wps.push({ x: 11.8, y: 0, z: -0.35 });
  }
  return wps;
}
