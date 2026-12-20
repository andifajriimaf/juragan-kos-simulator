import type { AABB } from '../world/KosWorld';
import type { GameState } from '../types';

/** PLN concrete utility pole positions along the street (KosWorld buildStreetLifeWorld). */
const PLN_POLE_XS = [-24, -8.5, 9.2, 26];
const PLN_POLE_Z = 7.55;

export interface MutablePoint {
  x: number;
  y: number;
  z: number;
}

/** Push the player circle out of every active AABB collider (and the koi pond); returns true on any contact. */
export function resolvePlayerCollisions(
  pos: MutablePoint,
  radius: number,
  colliders: AABB[],
  state: GameState,
  includeKosProps = true
): boolean {
  // Sleek circle-vs-AABB depenetration (2 passes) so Juragan glides smoothly around furniture & corners and NEVER gets stuck!
  const r = Math.min(radius, 0.25);
  const playerFloor: 1 | 2 = pos.y > 1.8 ? 2 : 1;
  let hadCollision = false;

  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      const hasKolamMewah = Boolean(state.upgrades.kolam_mewah && state.upgrades.lahan_baru);
      if (c.requireNoBlockB && state.upgrades.lahan_baru) continue;
      if (c.requireBlockB && !state.upgrades.lahan_baru) continue;
      if (c.requireLift && (!state.upgrades.lahan_baru || !state.upgrades.lantai_2 || !state.upgrades.lift)) continue;
      if (c.requireTaman && (!state.upgrades.taman_mewah || hasKolamMewah)) continue;
      if (c.requireFasadMewah && !state.upgrades.fasad_mewah) continue;
      if (c.requireGazebo && !state.yardDecor?.gazebo_taman) continue;
      if (c.requireKolamMewah && !hasKolamMewah) continue;
      if (c.requireNoKolamMewah && hasKolamMewah) continue;
      if (c.requireLaundry && (!state.upgrades.lahan_baru || state.sideBusiness !== 'laundry')) continue;
      if (c.requireBasicLaundry && (!state.upgrades.lahan_baru || state.sideBusiness !== 'laundry' || state.upgrades.laundry_mewah)) continue;
      if (c.requireLuxLaundry && (!state.upgrades.lahan_baru || state.sideBusiness !== 'laundry' || !state.upgrades.laundry_mewah)) continue;
      if (c.isLaundryDoor && state.laundry?.doorOpen) continue;
      if (c.floor && c.floor !== playerFloor) continue;
      if (c.doorRoomIndex !== undefined && state.rooms[c.doorRoomIndex]?.doorOpen) continue;
      if (c.bathDoorRoomIndex !== undefined && state.rooms[c.bathDoorRoomIndex]?.bathDoorOpen) continue;
      if (c.furnitureRoomIndex !== undefined && c.furnitureTypes) {
        const room = state.rooms[c.furnitureRoomIndex];
        if (!room || !c.furnitureTypes.some((ft) => room.furniture[ft])) continue;
      }

      const px = pos.x;
      const pz = pos.z;
      const closestX = Math.max(c.minX, Math.min(px, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pz, c.maxZ));
      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < r * r) {
        hadCollision = true;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = r - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          // Player center is inside the AABB — push out along the shortest axis so they can NEVER be trapped!
          const toLeft = Math.abs(px - c.minX);
          const toRight = Math.abs(c.maxX - px);
          const toTop = Math.abs(pz - c.minZ);
          const toBottom = Math.abs(c.maxZ - pz);
          const minPen = Math.min(toLeft, toRight, toTop, toBottom);
          if (minPen === toLeft) pos.x = c.minX - r;
          else if (minPen === toRight) pos.x = c.maxX + r;
          else if (minPen === toTop) pos.z = c.minZ - r;
          else pos.z = c.maxZ + r;
        }
      }
    }
    // Hard circular push-out for the PLN utility poles along the street (mirrors
    // KosWorld poleXs/poleZ; pole radius up to 0.16) so the player walks around them.
    if (includeKosProps && playerFloor === 1) {
      for (let pi = 0; pi < PLN_POLE_XS.length; pi++) {
        const dxP = pos.x - PLN_POLE_XS[pi];
        const dzP = pos.z - PLN_POLE_Z;
        const distP = Math.hypot(dxP, dzP);
        const minDistP = 0.26 + r;
        if (distP < minDistP) {
          const nxP = distP > 0.001 ? dxP / distP : 0;
          const nzP = distP > 0.001 ? dzP / distP : 1;
          pos.x = PLN_POLE_XS[pi] + nxP * minDistP;
          pos.z = PLN_POLE_Z + nzP * minDistP;
          hadCollision = true;
        }
      }
    }
    // Hard circular push-out for Central Luxury Koi Pond (cx=7.45, cz=1.65, radius=2.55) so player can never clip inside
    if (includeKosProps && playerFloor === 1 && state.upgrades.kolam_mewah && state.upgrades.lahan_baru) {
      const dxK = pos.x - 7.45;
      const dzK = pos.z - 1.65;
      const distK = Math.hypot(dxK, dzK);
      const minDistK = 2.55 + r;
      if (distK < minDistK) {
        const nxK = distK > 0.001 ? dxK / distK : 0;
        const nzK = distK > 0.001 ? dzK / distK : 1;
        pos.x = 7.45 + nxK * minDistK;
        pos.z = 1.65 + nzK * minDistK;
        hadCollision = true;
      }
    }
  }
  return hadCollision;
}
