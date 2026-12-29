import { LAKE_WATER_NORTH, LAKE_WATER_SOUTH } from '../../game/sideZone/lakeMapLayout.ts';
// Shared visible shoreline geometry and decoration placement. The gameplay
// lake boundary remains the original AABB; these are visual-only banks.
export const LAKE_MIN_X = 5.35;
export const LAKE_MAX_X = 32;
export const LAKE_MIN_Z = LAKE_WATER_NORTH;
export const LAKE_MAX_Z = LAKE_WATER_SOUTH;
export const LAKE_WATER_Y = 0.09;

export function westShoreX(z: number): number {
  return 5.86 + 0.38 * Math.sin(z * 0.57) + 0.16 * Math.cos(z * 1.25);
}
export function southShoreZ(x: number): number {
  return 3.05 + 0.22 * Math.sin(x * 0.8) + 0.13 * Math.cos(x * 1.7);
}
export function northShoreZ(x: number): number {
  return -24.45 + 0.22 * Math.sin(x * 0.8) + 0.13 * Math.cos(x * 1.7);
}
export function eastShoreX(z: number): number {
  return 30 + 0.85 * Math.sin(z * 0.39) + 0.35 * Math.cos(z * 0.87);
}
/** Positive in the water, negative on the land side of the nearest bank. */
export function shoreDistance(x: number, z: number): number {
  return Math.min(x - westShoreX(z),
    southShoreZ(x) - z, z - northShoreZ(x), eastShoreX(z) - x);
}
/** Near shore profile; foliage roots follow the new bank rather than old disks. */
export function lakePlantBaseY(x: number, z: number): number {
  const d = shoreDistance(x, z);
  if (d < -1 || d > 0.23) return d < 0 ? -0.04 : 0.01;
  if (d < -0.38) return 0.13 + (d + 1) * (0.09 / 0.62);
  if (d < 0) return 0.15 - d * (0.07 / 0.38);
  return 0.15 - d * (0.045 / 0.23);
}
