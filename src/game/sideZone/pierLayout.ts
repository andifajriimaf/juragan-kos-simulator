// The boardwalk is separate from garden progression.
export const PIER_WEST = 6.88;
export const PIER_EAST = 9.18;
export const PIER_NORTH = -19.9;
export const PIER_SOUTH = 2.25;

export function onLongDeck(x: number, z: number): boolean {
  return x >= PIER_WEST && x <= PIER_EAST && z >= PIER_NORTH && z <= PIER_SOUTH;
}
export function fishingWaterX(frozen: boolean): number {
  return PIER_EAST + (frozen ? 1.15 : 2.35);
}
