import type { MutablePoint } from './collision.ts';
import type { AABB } from '../world/KosWorld';
import type { GameState } from '../types';
import { resolvePlayerCollisions } from './collision.ts';

interface WalkBounds { minX: number; maxX: number; minZ: number; maxZ: number }

export function isFinitePosition(p: MutablePoint): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
}

/** Last safe coordinates are scoped to the current map/room, never another scene. */
export class SafePlayerPosition {
  private readonly safe = { x: 0, y: 0, z: 2.8 };
  private readonly probe = { x: 0, y: 0, z: 0 };
  private scope: WalkBounds | null = null;
  private valid = true;
  private checkAfter = 0;
  private overlapTime = 0;

  reset(p: MutablePoint, scope: WalkBounds | null): void {
    this.scope = scope;
    this.valid = isFinitePosition(p);
    if (this.valid) Object.assign(this.safe, p);
    this.checkAfter = 0;
    this.overlapTime = 0;
  }

  /** Call before camera math; recover NaN immediately, not via collision loop. */
  recoverInvalid(p: MutablePoint, scope: WalkBounds | null): boolean {
    if (isFinitePosition(p)) {
      if (this.scope !== scope) this.reset(p, scope);
      return false;
    }
    if (this.valid && this.scope === scope) Object.assign(p, this.safe);
    else if (scope) {
      p.x = (scope.minX + scope.maxX) / 2;
      p.y = 0;
      p.z = (scope.minZ + scope.maxZ) / 2;
    } else {
      p.x = 0; p.y = 0; p.z = 2.8;
    }
    this.reset(p, scope);
    return true;
  }

  /** Only persistent real overlap is recovered; normal wall contact never teleports. */
  check(p: MutablePoint, scope: WalkBounds | null, colliders: AABB[], state: GameState, radius: number, dt: number): boolean {
    if (this.recoverInvalid(p, scope)) return true;
    this.checkAfter += dt;
    if (this.checkAfter < 0.4) return false;
    const elapsed = this.checkAfter;
    this.checkAfter = 0;
    Object.assign(this.probe, p);
    resolvePlayerCollisions(this.probe, radius, colliders, state, !scope);
    const overlap = Math.hypot(this.probe.x - p.x, this.probe.z - p.z) > 0.09;
    if (!overlap) {
      Object.assign(this.safe, p);
      this.valid = true;
      this.overlapTime = 0;
      return false;
    }
    this.overlapTime += elapsed;
    if (this.overlapTime < 1.6 || !this.valid || Math.abs(this.safe.y - p.y) > 1.2) return false;
    // Revalidate the old spot because a door/obstacle may have moved since it was recorded.
    Object.assign(this.probe, this.safe);
    resolvePlayerCollisions(this.probe, radius, colliders, state, !scope);
    if (Math.hypot(this.probe.x - this.safe.x, this.probe.z - this.safe.z) > 0.09) return false;
    if (scope && (this.safe.x < scope.minX || this.safe.x > scope.maxX || this.safe.z < scope.minZ || this.safe.z > scope.maxZ)) return false;
    Object.assign(p, this.safe);
    this.overlapTime = 0;
    return true;
  }
}
