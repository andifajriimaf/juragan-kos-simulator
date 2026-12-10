export interface RoadTrafficVehicle {
  kind: 'car' | 'mpv' | 'bike';
  group: { visible: boolean; position: { x: number } };
  laneZ: number;
  dir: 1 | -1;
  currentSpeed: number;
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

export function getPassingVehicleSound(
  vehicles: readonly RoadTrafficVehicle[],
  x: number,
  z: number
): { kind: 'motor' | 'car'; proximity: number } | null {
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
  return { kind: bestKind, proximity: Math.max(0.25, Math.min(1, 1 - bestDist / 14)) };
}

export function isVehicleNearRoadCrossing(
  vehicles: readonly RoadTrafficVehicle[],
  x: number,
  z: number
): boolean {
  if (z < 7.75 || z > 14.65) return false;
  for (const vehicle of vehicles) {
    if (!vehicle.group.visible) continue;
    const dx = x - vehicle.group.position.x;
    const aheadDist = vehicle.dir === 1 ? dx : -dx;
    const nearX = aheadDist > -3.4 && aheadDist < 6.2;
    const nearZ = Math.abs(vehicle.laneZ - z) < 2.25;
    if (nearX && nearZ) return true;
  }
  return false;
}
