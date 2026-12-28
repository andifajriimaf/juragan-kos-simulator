import type { AABB } from './KosWorld.ts';

// Index immutable map bounds only. Moving vehicles, editable furniture and
// other dynamic suffix colliders keep the original linear path.
const CELL_SIZE = 4;
const MAX_RADIUS = 0.34;
const MAX_CELLS_PER_BOX = 4096;

class StaticColliderIndex {
  readonly columns = new Map<number, Map<number, number[]>>();
  readonly count: number;
  valid = true;
  readonly source: readonly AABB[];

  constructor(source: readonly AABB[]) {
    this.source = source;
    this.count = source.length;
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
      const x0 = Math.floor((c.minX - MAX_RADIUS) / CELL_SIZE);
      const x1 = Math.floor((c.maxX + MAX_RADIUS) / CELL_SIZE);
      const z0 = Math.floor((c.minZ - MAX_RADIUS) / CELL_SIZE);
      const z1 = Math.floor((c.maxZ + MAX_RADIUS) / CELL_SIZE);
      if (![x0, x1, z0, z1].every(Number.isFinite) || x1 < x0 || z1 < z0 ||
          (x1 - x0 + 1) * (z1 - z0 + 1) > MAX_CELLS_PER_BOX) {
        this.valid = false;
        this.columns.clear();
        return;
      }
      for (let x = x0; x <= x1; x++) {
        let column = this.columns.get(x);
        if (!column) this.columns.set(x, column = new Map());
        for (let z = z0; z <= z1; z++) {
          let cell = column.get(z);
          if (!cell) column.set(z, cell = []);
          cell.push(i);
        }
      }
    }
  }

  next(x: number, z: number, start: number): number {
    const indices = this.columns.get(Math.floor(x / CELL_SIZE))?.get(Math.floor(z / CELL_SIZE));
    if (!indices) return this.count;
    // Ascending source indices preserve the original collision resolution
    // order. Re-query using the current position after each pushout, so
    // a push into a neighbouring cell cannot skip the next collider.
    let lo = 0, hi = indices.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (indices[mid] < start) lo = mid + 1;
      else hi = mid;
    }
    return indices[lo] ?? this.count;
  }
}

const sourceIndices = new WeakMap<readonly AABB[], StaticColliderIndex>();
const boundIndices = new WeakMap<readonly AABB[], StaticColliderIndex>();

/** Register an immutable/append-only static prefix; suffix remains dynamic.
 * Rebuild if world construction appends boxes. Callers must not register
 * arrays whose existing bounds may move in-place. */
export function bindStaticColliderPrefix(source: readonly AABB[], target: readonly AABB[] = source): void {
  let index = sourceIndices.get(source);
  if (!index || index.count !== source.length) {
    index = new StaticColliderIndex(source);
    sourceIndices.set(source, index);
  }
  if (boundIndices.get(target) !== index) boundIndices.set(target, index);
}

/** Seal the current immutable prefix before a zone starts appending/removing
 * dynamic boxes. The snapshot is a shallow list, not copies of collider bounds. */
export function sealStaticColliderPrefix(colliders: readonly AABB[]): void {
  bindStaticColliderPrefix(colliders.slice(), colliders);
}

export function nextColliderIndex(colliders: readonly AABB[], x: number, z: number, radius: number, start: number): number {
  const index = boundIndices.get(colliders);
  if (!index || !index.valid || radius > MAX_RADIUS || radius < 0 ||
      !Number.isFinite(x) || !Number.isFinite(z) || index.count !== index.source.length ||
      index.count > colliders.length || start >= index.count) return start;
  return index.next(x, z, start);
}
