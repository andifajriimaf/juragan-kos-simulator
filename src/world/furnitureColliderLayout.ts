import type { FurniturePlacement, FurnitureType, RoomState } from '../types.ts';

interface BoundsXZ {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface PivotXZ { x: number; z: number }

/** Shared bed/desk colliders must follow the visible variant, not a hidden basic item. */
export function updateFurnitureColliderBounds(
  out: BoundsXZ,
  base: BoundsXZ,
  types: readonly FurnitureType[],
  installed: RoomState['furniture'],
  placements: RoomState['furniturePos'],
  pivots: Partial<Record<FurnitureType, PivotXZ>>
): void {
  let active: FurnitureType | undefined;
  // Shared slots list basic then premium (the premium mesh hides the basic one).
  for (let i = types.length - 1; i >= 0; i--) {
    if (installed[types[i]]) {
      active = types[i];
      break;
    }
  }
  const p: FurniturePlacement | undefined = active ? placements?.[active] : undefined;
  if (!p) {
    out.minX = base.minX;
    out.maxX = base.maxX;
    out.minZ = base.minZ;
    out.maxZ = base.maxZ;
    return;
  }
  const cx = (base.minX + base.maxX) * 0.5;
  const cz = (base.minZ + base.maxZ) * 0.5;
  const hx = (base.maxX - base.minX) * 0.5;
  const hz = (base.maxZ - base.minZ) * 0.5;
  const pivot = active ? pivots[active] : undefined;
  const px = pivot?.x ?? cx;
  const pz = pivot?.z ?? cz;
  const cos = Math.cos(p.ry);
  const sin = Math.sin(p.ry);
  // Three.js yaw rotates +X toward -Z. Rotate around the mesh's actual pivot.
  const dx = cx - px;
  const dz = cz - pz;
  const ncx = px + dx * cos + dz * sin + p.dx;
  const ncz = pz - dx * sin + dz * cos + p.dz;
  const halfX = Math.abs(cos) * hx + Math.abs(sin) * hz;
  const halfZ = Math.abs(sin) * hx + Math.abs(cos) * hz;
  out.minX = ncx - halfX;
  out.maxX = ncx + halfX;
  out.minZ = ncz - halfZ;
  out.maxZ = ncz + halfZ;
}
