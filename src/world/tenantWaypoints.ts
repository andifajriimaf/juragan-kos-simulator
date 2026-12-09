export interface TenantWaypoint {
  x: number;
  y: number;
  z: number;
}

const STAIR_X = -6.82;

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
