// World Z increases southward. Keep the kos fence and the 7 m carriageway fixed in size.
export const SIDEWALK_WIDTH = 3.5;
export const NEAR_CURB_Z = 6.075 + SIDEWALK_WIDTH;
export const ROAD_CENTER_Z = NEAR_CURB_Z + 3.5;
export const FAR_CURB_Z = NEAR_CURB_Z + 7;
export const NEAR_WALK_Z = NEAR_CURB_Z - SIDEWALK_WIDTH / 2;
export const FAR_WALK_Z = FAR_CURB_Z + SIDEWALK_WIDTH / 2;
export const WALK_LIMIT_Z = FAR_CURB_Z + SIDEWALK_WIDTH - 0.325;
export const OJOL_LANE_Z = NEAR_CURB_Z + 0.73;
export const DEWI_SPAWN_Z = FAR_WALK_Z + 0.425;

// Preserve authored spacing for scenery and routes south of the original 1.65 m pavement.
export function southZ(originalZ: number): number {
  return originalZ + (SIDEWALK_WIDTH - 1.65);
}

export function isKosSidewalk(z: number): boolean {
  return (z >= 5.88 && z <= NEAR_CURB_Z + 0.1) ||
    (z >= FAR_CURB_Z - 0.04 && z <= FAR_CURB_Z + SIDEWALK_WIDTH + 0.03);
}
