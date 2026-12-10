import * as THREE from 'three';
import type { GameState } from '../types.ts';
import type { AABB } from './KosWorld.ts';

export interface ActorPosition {
  obj: THREE.Object3D;
  x: number;
  y: number;
  z: number;
}

/** Prevent tenant/staff/visitor NPCs from walking through benches, tables, koi ponds, pillars, gazebo, or warung. */
export function resolveNpcColliderPushout(
  pos: THREE.Vector3,
  colliders: AABB[],
  state: GameState,
  _skipBench = false
): void {
  if (pos.y > 1.8) return; // Ground-floor yard & veranda props only (never blocks stairs/balcony)
  const r = 0.34;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.floor === 2) continue;
    if (c.maxZ < -2.75) continue; // Keep room interiors & doorways unobstructed for tenant pathing
    if (c.requireNoBlockB && state.upgrades.lahan_baru) continue;
    if (c.requireBlockB && !state.upgrades.lahan_baru) continue;
    if (c.requireTaman && (!state.upgrades.taman_mewah || state.upgrades.kolam_mewah)) continue;
    if (c.requireFasadMewah && !state.upgrades.fasad_mewah) continue;
    if (c.requireGazebo && !state.yardDecor?.gazebo_taman) continue;
    if (c.requireKolamMewah && !state.upgrades.kolam_mewah) continue;
    if (c.requireNoKolamMewah && state.upgrades.kolam_mewah) continue;
    if (c.requireLaundry && state.sideBusiness !== 'laundry') continue;
    if (c.isLaundryDoor && state.laundry?.doorOpen) continue;
    // Never pinch NPCs against yard/poolside benches (benches still collide for the player, while NPCs route cleanly around them!)
    if (c.minZ >= 3.5 && c.maxZ <= 4.7 && c.minX >= -5.5 && c.maxX <= -3.1) continue;
    if (c.requireKolamMewah && c.maxX - c.minX < 1.2) continue;
    const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const dSq = dx * dx + dz * dz;
    if (dSq < r * r) {
      if (dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const push = r - d;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
      } else {
        const toL = Math.abs(pos.x - c.minX);
        const toR = Math.abs(c.maxX - pos.x);
        const toT = Math.abs(pos.z - c.minZ);
        const toB = Math.abs(c.maxZ - pos.z);
        const m = Math.min(toL, toR, toT, toB);
        if (m === toL) pos.x = c.minX - r;
        else if (m === toR) pos.x = c.maxX + r;
        else if (m === toT) pos.z = c.minZ - r;
        else pos.z = c.maxZ + r;
      }
    }
  }
}

/** Solid circle-vs-circle pushout so Ibu Kos / Bapak Kos never walks through or clips into any NPC. */
export function resolvePlayerActorCollisions(
  playerPos: THREE.Vector3,
  actorPositions: ActorPosition[],
  playerRoot: THREE.Object3D
): void {
  const px = playerPos.x;
  const py = playerPos.y;
  const pz = playerPos.z;
  const minDist = 0.62;
  let nx = px;
  let nz = pz;
  for (let i = 1; i < actorPositions.length; i++) {
    const a = actorPositions[i];
    if (Math.abs(a.y - py) > 1.2) continue;
    const dx = nx - a.x;
    const dz = nz - a.z;
    const d = Math.hypot(dx, dz);
    if (d < minDist) {
      if (d > 0.001) {
        const push = minDist - d;
        nx += (dx / d) * push;
        nz += (dz / d) * push;
      } else {
        nz += minDist;
      }
    }
  }
  if (nx !== px || nz !== pz) {
    playerPos.x = nx;
    playerPos.z = nz;
    playerRoot.position.x = nx;
    playerRoot.position.z = nz;
  }
}

/** AABB for a character at a position; narrower inside doorways so nobody gets wedged. */
export function characterColliderAabb(pos: THREE.Vector3): AABB {
  const inDoorway = pos.z > -4.05 && pos.z < -2.85;
  const half = inDoorway ? 0.16 : 0.28;
  return {
    minX: pos.x - half,
    maxX: pos.x + half,
    minZ: pos.z - half,
    maxZ: pos.z + half,
    floor: pos.y > 1.8 ? 2 : 1,
  };
}
