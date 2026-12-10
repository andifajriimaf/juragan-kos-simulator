import type { GameState, TenantActivity } from '../../types.ts';

/** Center X coordinates for all 12 rooms (Blok A Lt.1 101-103, Blok A Lt.2 201-203, Blok B Lt.1 301-303, Blok B Lt.2 401-403). */
export const ROOM_CENTER_XS: readonly number[] = [
  -4.0, 0, 4.0,
  -4.0, 0, 4.0,
  10.5, 14.5, 18.5,
  10.5, 14.5, 18.5,
];

export function getRoomCenterX(roomIdx: number): number {
  return ROOM_CENTER_XS[roomIdx] ?? 0;
}

function tenantRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Updates each occupied room's tenant activity according to deterministic per-day,
 * per-tenant staggered schedules (no synchronized group exits, no new outdoor exits
 * near bedtime >= 20:15). Returns true if any tenant activity changed.
 */
export function updateTenantActivities(
  state: Pick<GameState, 'timeOfDay' | 'day' | 'rooms' | 'upgrades' | 'sideBusiness'>
): boolean {
  const h = state.timeOfDay;
  const day = state.day;
  let benchCount = 0;
  const maxBenchSitters = state.upgrades.kolam_mewah ? 3 : 2;
  let chattingCount = 0;
  let shoppingCount = 0;
  let changed = false;

  state.rooms.forEach((room, idx) => {
    const t = room.tenant;
    if (!t) return;
    const prev: TenantActivity = t.activity || 'in_room';
    let nameHash = 0;
    for (let i = 0; i < t.name.length; i++) {
      nameHash = (nameHash * 31 + t.name.charCodeAt(i)) | 0;
    }
    const baseSeed = day * 97 + idx * 31 + (Math.abs(nameHash) % 53);

    const wakeHour = 6.15 + tenantRand(baseSeed + 1) * 2.1; // 06:09 .. 08:21
    const sleepHour = 21.15 + tenantRand(baseSeed + 2) * 0.45; // 21:09 .. 21:36
    const phaseOffset = tenantRand(baseSeed + 3) * 1.8;
    const slot = Math.floor((h + phaseOffset) / 2.4);
    const roll = tenantRand(baseSeed + slot * 19 + 7);
    const isNearBedtime = h >= 20.25;

    const isJustMovedIn =
      t.movedInDay === day &&
      t.movedInHour !== undefined &&
      h >= t.movedInHour &&
      h < t.movedInHour + 2.5;

    let next: TenantActivity = prev;
    if (h >= sleepHour || (h < wakeHour && !isJustMovedIn)) {
      next = 'sleeping';
    } else if (isJustMovedIn) {
      next = 'in_room';
    } else if (isNearBedtime) {
      if (prev === 'in_room' || prev === 'sleeping' || prev === 'out') {
        next = 'in_room';
      } else {
        next = prev;
      }
    } else if (
      h >= 8.5 + tenantRand(baseSeed + 4) * 1.5 &&
      h < 13.5 + tenantRand(baseSeed + 5) * 1.5 &&
      tenantRand(baseSeed + 6) < 0.24
    ) {
      next = 'out';
    } else if (
      shoppingCount < 2 &&
      state.upgrades.lahan_baru &&
      state.sideBusiness === 'warung' &&
      roll < 0.22
    ) {
      next = 'shopping_kios';
      shoppingCount++;
    } else if (benchCount < maxBenchSitters && roll < (h >= 16.0 ? 0.56 : 0.42)) {
      next = 'garden_bench';
      benchCount++;
    } else if (chattingCount < (h >= 16.5 ? 3 : 2) && roll < (h >= 16.5 ? 0.82 : 0.68)) {
      next = 'chatting_yard';
      chattingCount++;
    } else if (h >= 13.0 && h < 15.8 && roll > 0.84) {
      next = 'sleeping';
    } else {
      next = 'in_room';
    }

    if (next !== prev) {
      t.activity = next;
      if (next === 'sleeping') {
        room.doorOpen = false;
      }
      changed = true;
    }
  });

  return changed;
}
