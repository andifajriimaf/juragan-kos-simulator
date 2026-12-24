import type { FurnitureSlot, OwnerRoomState } from '../../types.ts';

export const FURNITURE_SLOTS: readonly FurnitureSlot[] = ['bed', 'desk', 'wardrobe', 'rug', 'cooling'];

const DEFAULT_EQUIPPED: Record<FurnitureSlot, string | null> = {
  bed: 'basic_bed',
  desk: 'basic_desk',
  wardrobe: null,
  rug: null,
  cooling: 'basic_fan',
};

const DEFAULT_OWNED_IDS = ['basic_bed', 'basic_desk', 'basic_fan'] as const;

/** World placement for the interior room (far from the yard so exterior can be hidden cleanly). */
export const OWNER_ROOM_ORIGIN_X = 60;
export const OWNER_ROOM_ORIGIN_Z = 0;
export const OWNER_ROOM_WALK_BOUNDS = {
  minX: OWNER_ROOM_ORIGIN_X - 3.15,
  maxX: OWNER_ROOM_ORIGIN_X + 3.15,
  minZ: OWNER_ROOM_ORIGIN_Z - 2.35,
  maxZ: OWNER_ROOM_ORIGIN_Z + 2.35,
} as const;
export const OWNER_ROOM_ENTRY = {
  x: OWNER_ROOM_ORIGIN_X,
  y: 0,
  z: OWNER_ROOM_ORIGIN_Z + 1.35,
  facingYaw: Math.PI,
} as const;
export const OWNER_ROOM_EXTERIOR_SPAWN = {
  x: -5.52,
  y: 0,
  z: -2.35,
  facingYaw: 0,
} as const;
export const EXTERIOR_OWNER_DOOR_POS = { x: -5.52, y: 1.08, z: -3.36 } as const;

export function isInsideOwnerRoomBounds(x: number, z: number): boolean {
  const b = OWNER_ROOM_WALK_BOUNDS;
  return x >= b.minX - 0.5 && x <= b.maxX + 0.5 && z >= b.minZ - 0.5 && z <= b.maxZ + 0.5;
}

export function createDefaultOwnerRoomState(): OwnerRoomState {
  return {
    ownedFurnitureIds: [...DEFAULT_OWNED_IDS],
    equippedItems: { ...DEFAULT_EQUIPPED },
  };
}

/** Normalize legacy/partial save data into a strict, JSON-safe OwnerRoomState. */
export function normalizeOwnerRoomState(raw: unknown): OwnerRoomState {
  const defaults = createDefaultOwnerRoomState();
  if (!raw || typeof raw !== 'object') return defaults;
  const src = raw as { ownedFurnitureIds?: unknown; equippedItems?: unknown };

  const owned = Array.isArray(src.ownedFurnitureIds)
    ? src.ownedFurnitureIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : [];
  const equippedSrc =
    src.equippedItems && typeof src.equippedItems === 'object'
      ? (src.equippedItems as Record<string, unknown>)
      : null;
  const equipped = { ...defaults.equippedItems };
  for (const slot of FURNITURE_SLOTS) {
    if (!equippedSrc || !Object.prototype.hasOwnProperty.call(equippedSrc, slot)) continue;
    const value = equippedSrc[slot];
    equipped[slot] = typeof value === 'string' && value.length > 0 ? value : null;
  }
  const ownedFurnitureIds = [...new Set([...defaults.ownedFurnitureIds, ...owned])];
  return { ownedFurnitureIds, equippedItems: equipped };
}
