import { LAKE_ROAD_NORTH_EDGE, LAKE_ROAD_SOUTH_EDGE, PIER_RAMP_LENGTH } from './lakeMapLayout.ts';

// Boardwalk joins both roads; only the end ramps provide access.
export const PIER_WEST = 6.88;
export const PIER_EAST = 9.18;
export const PIER_NORTH = LAKE_ROAD_NORTH_EDGE;
export const PIER_SOUTH = LAKE_ROAD_SOUTH_EDGE;
export const PIER_DECK_NORTH = PIER_NORTH + PIER_RAMP_LENGTH;
export const PIER_DECK_SOUTH = PIER_SOUTH - PIER_RAMP_LENGTH;

export function onLongDeck(x: number, z: number): boolean {
  return x >= PIER_WEST && x <= PIER_EAST && z >= PIER_DECK_NORTH && z <= PIER_DECK_SOUTH;
}

export function fishingWaterX(frozen: boolean): number {
  return PIER_EAST + (frozen ? 1.15 : 2.35);
}
