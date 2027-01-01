import { isPointInsideLaundryInterior } from '../world/laundryBounds.ts';
import { isKosSidewalk } from '../game/core/streetLayout.ts';
import type { GameState } from '../types';
import type { MutablePoint } from './collision';

/** Keep the player on the 2nd-floor balcony/skybridge footprint. */
export function clampToUpperFloor(pos: MutablePoint, state: GameState) {
  // Strict Lantai 2 floor-footprint guard so player can NEVER walk onto thin air / float!
  if (pos.y > 1.8) {
    const hasLift = Boolean(state.upgrades.lift && state.upgrades.lahan_baru && state.upgrades.lantai_2);
    const maxFloor2X = state.upgrades.blok_b_lantai_2 ? 20.32 : hasLift ? 8.15 : 5.82;
    if (pos.x > maxFloor2X) pos.x = maxFloor2X;
    // Skybridge / Lift corridor between Blok A (x=5.82) & Blok B (x=8.55) stays on balcony strip
    if ((state.upgrades.blok_b_lantai_2 || hasLift) && pos.x > 5.85 && pos.x < 8.55) {
      pos.z = Math.max(-2.75, Math.min(-1.42, pos.z));
    }
    // Left edge of stair landing
    if (pos.x < -7.4) pos.x = -7.4;
    // Front railing of 2nd floor balcony (except staircase entrance at x <= -6.02)
    if (pos.x > -6.02 && pos.z > -1.42) {
      pos.z = -1.42;
    }
    // Back edge of stair landing (flush with rear safety railing at z = -3.54)
    if (pos.x < -5.85 && pos.z < -3.28) {
      pos.z = -3.28;
    }
  }
}

/** Stop the player clipping through the staircase side or under-stair corner; (curX, curZ) is the pre-move position. */
export function blockStairClipping(pos: MutablePoint, curX: number, curZ: number, state: GameState) {
  // Strict staircase side & under-stair corner anti-penetration!
  // On Floor 1, player can ONLY enter the stairs from the front bottom step (z > 1.35) and NEVER clip through the side or under-stair corner!
  if (state.upgrades.lantai_2) {
    const prevOnStairBand = curX <= -6.05 && curX >= -7.58 && curZ <= 1.65 && curZ >= -1.55;
    if (prevOnStairBand && pos.y > 0.22) {
      pos.x = Math.max(-7.38, Math.min(-6.32, pos.x));
    } else if (pos.y <= 0.35) {
      // Block entering the side or underneath the staircase footprint inside Kos yard (-8.0 <= x < -5.82, z between -2.55 and 1.32)
      // (harus dibatasi x >= -8.0 agar tidak memblokir gang kecil Lahan Usaha di x = -11.35..-9.05!)
      const insideUnderStair =
        pos.x < -5.82 &&
        pos.x >= -8.0 &&
        pos.z < 1.32 &&
        pos.z > -2.55;
      if (insideUnderStair) {
        const wasOutsideX = curX >= -5.82;
        const wasOutsideZ = curZ <= -2.55 || curZ >= 1.32;
        if (wasOutsideX) pos.x = curX;
        if (wasOutsideZ && !wasOutsideX) pos.z = curZ;
        if (!wasOutsideX && !wasOutsideZ) {
          pos.x = -5.82;
        }
      }
    }
  }
}

/** Floor height the player should ease toward: stairs, 2nd floor, veranda step, sidewalks. */
export function targetGroundY(pos: MutablePoint, isSitting: boolean, state: GameState): number {
  // Both laundry slabs are above street level, including the rear machine aisle.
  if (!isSitting && state.sideBusiness === 'laundry' &&
      isPointInsideLaundryInterior(pos.x, pos.z, Boolean(state.upgrades.laundry_mewah))) return 0.14;
  // Smooth elevation for Lantai 2 staircase + 2nd floor balcony + veranda step + BOTH raised sidewalks!
  const onSidewalk = isKosSidewalk(pos.z);
  const onBlockBVeranda = Boolean(state.upgrades.lahan_baru) && pos.x > 7.8 && pos.z < -1.1;
  const onLiftLobbyF1 =
    Boolean(state.upgrades.lift && state.upgrades.lahan_baru && state.upgrades.lantai_2) &&
    pos.x >= 5.75 &&
    pos.x <= 8.75 &&
    pos.z >= -4.2 &&
    pos.z <= -0.8;
  let targetGroundY = onBlockBVeranda ? 0.21 : onLiftLobbyF1 ? 0.1 : pos.z < -1.1 ? 0.14 : onSidewalk ? 0.13 : 0.0;
  if (isSitting) {
    targetGroundY = pos.y;
  } else if (state.upgrades.lantai_2) {
    const onStairs =
      pos.x <= -6.0 &&
      pos.x >= -7.65 &&
      pos.z <= 1.75 &&
      pos.z >= -1.65;
    if (onStairs) {
      const t = Math.max(0, Math.min(1, (1.65 - pos.z) / 3.0));
      targetGroundY = t * 3.32;
    } else if (
      pos.y > 1.8 &&
      pos.x <= (state.upgrades.blok_b_lantai_2 ? 20.6 : state.upgrades.lift && state.upgrades.lahan_baru ? 8.35 : 6.2) &&
      pos.x >= -7.65 &&
      pos.z <= -1.05
    ) {
      targetGroundY = Boolean(state.upgrades.blok_b_lantai_2) && pos.x > 7.8 ? 3.39 : 3.32;
    }
  }
  return targetGroundY;
}
