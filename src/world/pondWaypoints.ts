import type { TenantWaypoint } from './tenantWaypoints';

/** Returns a south-corridor detour when a route crosses the active central pond area. */
export function getKolamSafeWaypoints(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number
): TenantWaypoint[] {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const steps = 10;
  let crosses = false;
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const sx = fromX + dx * t;
    const sz = fromZ + dz * t;
    if (sx > 3.95 && sx < 10.95 && sz > -0.45 && sz < 3.75) {
      crosses = true;
      break;
    }
  }
  if (!crosses) return [];

  // The south walkway stays clear of the porch pillars and dispenser.
  const corridorZ = 4.45;
  if ((fromX < 3.95 && toX > 10.95) || (fromX > 10.95 && toX < 3.95)) {
    const firstX = fromX < toX ? 3.45 : 11.45;
    const secondX = fromX < toX ? 11.45 : 3.45;
    return [
      { x: firstX, y: 0, z: corridorZ },
      { x: secondX, y: 0, z: corridorZ },
    ];
  }

  const midX = Math.max(3.45, Math.min(11.45, (fromX + toX) * 0.5));
  return [{ x: midX, y: 0, z: corridorZ }];
}
