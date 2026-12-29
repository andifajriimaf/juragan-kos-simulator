// Blueprint V7. X increases east, Z increases south; all units are metres.
export const LAKE_ROAD_WIDTH = 5.6;
export const LAKE_ROAD_NORTH_Z = -29.2;
export const LAKE_ROAD_SOUTH_Z = 7.8;
export const LAKE_ROAD_NORTH_EDGE = -26.4;
export const LAKE_ROAD_SOUTH_EDGE = 5;
export const LAKE_WALK_BOUNDS = { minX: -12.8, maxX: 12.8, minZ: -31.7, maxZ: 10.3 } as const;
export const LAKE_GATE_X = 13.5;
export const LAKE_MARKET_SPAWN = { x: 10.6, z: LAKE_ROAD_NORTH_Z } as const;
export const LAKE_KOS_SPAWN = { x: 11.4, z: 6.25 } as const;
export const FIELD_WEST_X = -12.4;
export const FIELD_EAST_X = 5.05;
export const FIELD_CENTER_X = -3.65;
export const FIELD_PATH_WIDTH = 2.2;
export const FIELD_GATE_LEFT = FIELD_CENTER_X - FIELD_PATH_WIDTH / 2;
export const FIELD_GATE_RIGHT = FIELD_CENTER_X + FIELD_PATH_WIDTH / 2;
export const FIELD_FRONT_Z = 4.65;
export const FIELD_REAR_Z = -10.875;
export const SALE_LOT = {
  minX: FIELD_WEST_X, maxX: FIELD_EAST_X,
  minZ: LAKE_ROAD_NORTH_EDGE, maxZ: FIELD_REAR_Z,
} as const;
export const LAKE_WATER_NORTH = -25.3;
export const LAKE_WATER_SOUTH = 3.75;
export const PIER_RAMP_LENGTH = 1.1;
export const GARDEN_PUMP = { x: -8.45, z: 2.38 } as const;
export const GARDEN_FENCE_END = -10.8;
export const LAKE_SHIPPING_BIN = { x: FIELD_GATE_LEFT - .9, z: FIELD_FRONT_Z - .55, yaw: 35 * Math.PI / 180 } as const;
