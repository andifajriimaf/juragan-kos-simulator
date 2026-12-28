import { nextColliderIndex } from './staticColliderIndex.ts';
import * as THREE from 'three';
import type { GameState } from '../types.ts';
import type { AABB } from './KosWorld.ts';
import { chooseObstacleTurnSign } from './tenantRoam.ts';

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
  const hasKolamMewah = Boolean(state.upgrades.kolam_mewah && state.upgrades.lahan_baru);
  for (let i = nextColliderIndex(colliders, pos.x, pos.z, r, 0); i < colliders.length;
    i = nextColliderIndex(colliders, pos.x, pos.z, r, i + 1)) {
    const c = colliders[i];
    if (c.floor === 2) continue;
    if (c.maxZ < -2.75) continue; // Keep room interiors & doorways unobstructed for tenant pathing
    if (c.requireNoBlockB && state.upgrades.lahan_baru) continue;
    if (c.requireBlockB && !state.upgrades.lahan_baru) continue;
    if (c.requireLift && (!state.upgrades.lahan_baru || !state.upgrades.lantai_2 || !state.upgrades.lift)) continue;
    if (c.requireTaman && (!state.upgrades.taman_mewah || hasKolamMewah)) continue;
    if (c.requireFasadMewah && !state.upgrades.fasad_mewah) continue;
    if (c.requireGazebo && !state.yardDecor?.gazebo_taman) continue;
    if (c.requireKolamMewah && !hasKolamMewah) continue;
    if (c.requireNoKolamMewah && hasKolamMewah) continue;
    if (c.requireNoLantai2 && state.upgrades.lantai_2) continue;
    if (c.requireLaundry && state.sideBusiness !== 'laundry') continue;
    if (c.requireBasicLaundry && (state.sideBusiness !== 'laundry' || state.upgrades.laundry_mewah)) continue;
    if (c.requireLuxLaundry && (state.sideBusiness !== 'laundry' || !state.upgrades.laundry_mewah)) continue;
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
  const minDistSq = minDist * minDist;
  let nx = px;
  let nz = pz;
  for (let i = 1; i < actorPositions.length; i++) {
    const a = actorPositions[i];
    if (Math.abs(a.y - py) > 1.2) continue;
    const dx = nx - a.x;
    const dz = nz - a.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDistSq) {
      if (dSq > 1e-6) {
        const d = Math.sqrt(dSq);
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

export interface SteerOptions {
  actorPositions: ActorPosition[];
  colliders: AABB[];
  koiPondVisible: boolean;
  npcAvoidTurn: WeakMap<THREE.Object3D, { sign: 1 | -1; expiresAt: number }>;
  state?: GameState;
  skipBench?: boolean;
  /** Objek pemain — diabaikan saat NPC menghindari aktor agar NPC tidak pernah terdorong/bergeser oleh pemain. */
  playerObj?: THREE.Object3D;
}

export interface SteerResult {
  dirX: number;
  dirZ: number;
}

function setSteerResult(out: SteerResult | undefined, dirX: number, dirZ: number): SteerResult {
  if (!out) return { dirX, dirZ };
  out.dirX = dirX;
  out.dirZ = dirZ;
  return out;
}

/** Steer an NPC around actors, static props and the koi pond, returning a normalized direction. */
export function steerAroundActors(
  selfObj: THREE.Object3D,
  pos: THREE.Vector3,
  goalDx: number,
  goalDz: number,
  opts: SteerOptions,
  out?: SteerResult
): SteerResult {
  const { actorPositions, colliders, koiPondVisible, npcAvoidTurn, state, skipBench = false, playerObj } = opts;
  const len = Math.hypot(goalDx, goalDz);
  if (len < 0.001) return setSteerResult(out, 0, 0);
  const fx = goalDx / len;
  const fz = goalDz / len;
  let steerX = 0;
  let steerZ = 0;
  for (let i = 0; i < actorPositions.length; i++) {
    const a = actorPositions[i];
    if (a.obj === selfObj) continue;
    if (playerObj && a.obj === playerObj) continue;
    if (skipBench) continue; // Approaching a reserved bench seat: never bounce off seated neighbors!
    if (Math.abs(a.y - pos.y) > 1.2) continue;
    const ox = a.x - pos.x;
    const oz = a.z - pos.z;
    const d = Math.hypot(ox, oz);
    if (d < 0.001 || d > 1.55) continue;
    const dot = (ox * fx + oz * fz) / d;
    if (d < 0.78 || dot > 0.12) {
      // Cross product determines whether obstacle is to the right or left -> sidestep smoothly around!
      const cross = fx * oz - fz * ox;
      const sideX = cross >= 0 ? fz : -fz;
      const sideZ = cross >= 0 ? -fx : fx;
      const closeness = 1 - Math.min(1, d / 1.55);
      const w = closeness * closeness * 2.1 + (d < 0.7 ? 0.9 : 0.35);
      steerX += sideX * w;
      steerZ += sideZ * w;
      if (d < 0.65) {
        steerX -= (ox / d) * 0.75;
        steerZ -= (oz / d) * 0.75;
      }
    }
  }
  // Steer NPCs smoothly around static ground-floor props (benches, chairs, ponds, gazebo, pillars, warung) so they curve around instead of walking in place!
  if (state && pos.y < 1.8) {
    const lookX = pos.x + fx * 0.85;
    const lookZ = pos.z + fz * 0.85;
    const hasKolamMewah = Boolean(state.upgrades.kolam_mewah && state.upgrades.lahan_baru);
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.floor === 2 || c.maxZ < -2.75) continue;
      if (c.requireNoBlockB && state.upgrades.lahan_baru) continue;
      if (c.requireBlockB && !state.upgrades.lahan_baru) continue;
      if (c.requireLift && (!state.upgrades.lahan_baru || !state.upgrades.lantai_2 || !state.upgrades.lift)) continue;
      if (c.requireTaman && (!state.upgrades.taman_mewah || hasKolamMewah)) continue;
      if (c.requireFasadMewah && !state.upgrades.fasad_mewah) continue;
      if (c.requireGazebo && !state.yardDecor?.gazebo_taman) continue;
      if (c.requireKolamMewah && !hasKolamMewah) continue;
      if (c.requireNoKolamMewah && hasKolamMewah) continue;
      if (c.requireNoLantai2 && state.upgrades.lantai_2) continue;
      if (c.requireLaundry && state.sideBusiness !== 'laundry') continue;
    if (c.requireBasicLaundry && (state.sideBusiness !== 'laundry' || state.upgrades.laundry_mewah)) continue;
    if (c.requireLuxLaundry && (state.sideBusiness !== 'laundry' || !state.upgrades.laundry_mewah)) continue;
      if (c.isLaundryDoor && state.laundry?.doorOpen) continue;
      if (skipBench && c.minZ >= 3.5 && c.maxZ <= 4.7 && c.minX >= -5.5 && c.maxX <= -3.1) continue;
      if (skipBench && c.requireKolamMewah && c.maxX - c.minX < 1.2) continue;

      const clX = Math.max(c.minX, Math.min(lookX, c.maxX));
      const clZ = Math.max(c.minZ, Math.min(lookZ, c.maxZ));
      const ld = Math.hypot(lookX - clX, lookZ - clZ);
      const curClX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const curClZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const cd = Math.hypot(pos.x - curClX, pos.z - curClZ);

      if (ld < 0.72 || cd < 0.70) {
        const cx = (c.minX + c.maxX) * 0.5;
        const cz = (c.minZ + c.maxZ) * 0.5;
        // Use true surface normal from closest box edge (fallback to center) so rectangular benches/pillars/planters push cleanly outward
        const nx = cd > 0.001 ? (pos.x - curClX) / cd : (pos.x - cx) / (Math.hypot(pos.x - cx, pos.z - cz) || 1);
        const nz = cd > 0.001 ? (pos.z - curClZ) / cd : (pos.z - cz) / (Math.hypot(pos.x - cx, pos.z - cz) || 1);
        // If goal direction already points cleanly away from this obstacle, do NOT keep orbiting it (prevents pillar/post circling!)
        const movingAway = fx * nx + fz * nz;
        if (movingAway > 0.25 && ld >= cd) continue;
        const t1x = -nz;
        const t1z = nx;
        const t2x = nz;
        const t2z = -nx;
        const dot1 = t1x * fx + t1z * fz;
        const dot2 = t2x * fx + t2z * fz;
        const sideBias = (pos.x - cx) * t1x + (pos.z - cz) * t1z;
        const nowMs = performance.now();
        const prevTurn = npcAvoidTurn.get(selfObj);
        const lockedSign = prevTurn && prevTurn.expiresAt > nowMs ? prevTurn.sign : undefined;
        const turnSign = chooseObstacleTurnSign(dot1, dot2, sideBias, lockedSign);
        // Lock turn direction for 1.4s so the NPC commits to curving cleanly around the obstacle (never left-right shuffling!)
        if (prevTurn) {
          prevTurn.sign = turnSign;
          prevTurn.expiresAt = nowMs + 1400;
        } else {
          npcAvoidTurn.set(selfObj, { sign: turnSign, expiresAt: nowMs + 1400 });
        }
        const tanX = turnSign === 1 ? t1x : t2x;
        const tanZ = turnSign === 1 ? t1z : t2z;
        if (cd < 0.56 && movingAway < 0.15) {
          // Very close to obstacle and still heading into it: decisively turn along the edge instead of pushing nose in
          const outX = tanX * 0.88 + nx * 0.47;
          const outZ = tanZ * 0.88 + nz * 0.47;
          const oLen = Math.hypot(outX, outZ) || 1;
          return setSteerResult(out, outX / oLen, outZ / oLen);
        }
        const urgency = cd < 0.64 ? 3.2 : 2.0;
        steerX += tanX * urgency + nx * (cd < 0.58 ? 1.35 : 0.5);
        steerZ += tanZ * urgency + nz * (cd < 0.58 ? 1.35 : 0.5);
      }
    }
  }

  // Steer NPCs smoothly around the compact central luxury koi pond without stuttering (tangent matches travel direction!)
  if (koiPondVisible && !skipBench && pos.y < 1.8) {
    const px = 7.45 - pos.x;
    const pz = 1.65 - pos.z;
    const pd = Math.hypot(px, pz);
    if (pd > 0.001 && pd < 2.65) {
      const outX = -px / pd;
      const outZ = -pz / pd;
      const movingAwayFromPond = fx * outX + fz * outZ;
      if (movingAwayFromPond <= 0.2 || pd < 2.15) {
        // Pick whichever tangent (CW or CCW) aligns with the NPC's intended forward direction so it NEVER fights itself!
        let tangX = -outZ;
        let tangZ = outX;
        if (tangX * fx + tangZ * fz < 0) {
          tangX = -tangX;
          tangZ = -tangZ;
        }
        const tRamp = 1 - pd / 2.65;
        const pushTang = movingAwayFromPond > 0.2 ? 0 : tRamp * 1.75;
        const pushOut = pd < 2.25 ? ((2.25 - pd) / 0.45) * 1.9 : 0;
        steerX += tangX * pushTang + outX * pushOut;
        steerZ += tangZ * pushTang + outZ * pushOut;
      }
    }
  }
  const rx = fx + steerX;
  const rz = fz + steerZ;
  const rLen = Math.hypot(rx, rz);
  if (rLen < 0.001) return setSteerResult(out, fx, fz);
  return setSteerResult(out, rx / rLen, rz / rLen);
}
