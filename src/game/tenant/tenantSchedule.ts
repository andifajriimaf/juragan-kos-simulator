import type { GameState, TenantActivity } from '../../types.ts';
import { getTenantRoutineProfile } from './tenantPersonality.ts';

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

function isBadWeather(weather: GameState['weather'] | undefined): boolean {
  return weather === 'rain';
}

/**
 * Updates each occupied room's tenant activity according to deterministic per-day,
 * per-tenant staggered schedules (no synchronized group exits, no new outdoor exits
 * near bedtime >= 20:15). Rain/snow reduces optional outdoor routines.
 * Returns true if any tenant activity changed.
 */
export function updateTenantActivities(
  state: Pick<GameState, 'timeOfDay' | 'day' | 'rooms' | 'upgrades' | 'sideBusiness'> & { weather?: GameState['weather'] },
  commuteOnly = false
): boolean {
  const h = state.timeOfDay;
  const day = state.day;
  const badWeather = isBadWeather(state.weather);
  const hasLuxuryYard = Boolean(state.upgrades.taman_mewah || state.upgrades.kolam_mewah);
  const maxYardTenants = badWeather ? 0 : (state.upgrades.lahan_baru ? 3 : 2);
  const maxBenchSitters = badWeather ? 0 : (state.upgrades.kolam_mewah || state.upgrades.taman_mewah ? 2 : 1);
  let yardCount = 0;
  let benchCount = 0;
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
    // C-22: profil profesi + sifat memperkaya jam rutinitas & peluang aktivitas.
    const routine = t.archetype || t.trait ? getTenantRoutineProfile(t) : null;

    const wakeHour = routine ? routine.wakeHour : 6.15 + tenantRand(baseSeed + 1) * 1.85; // 06:09 .. 08:00
    const sleepHour = routine ? routine.sleepHour : 21.15 + tenantRand(baseSeed + 2) * 0.45; // 21:09 .. 21:36
    const phaseOffset = tenantRand(baseSeed + 3) * 1.8;
    const slot = Math.floor((h + phaseOffset) / 2.4);
    const roll = tenantRand(baseSeed + slot * 19 + 7);
    const isNearBedtime = h >= 20.25;
    const isEveningPeak = h >= 16.0 && h < 19.75;

    const isJustMovedIn =
      t.movedInDay === day &&
      t.movedInHour !== undefined &&
      h >= t.movedInHour &&
      h < t.movedInHour + 2.5;

    const departHour = routine ? routine.departHour : 7.5 + tenantRand(baseSeed + 4) * 2.3; // 07:30 .. 09:48
    const returnHour = routine ? routine.returnHour : 13.5 + tenantRand(baseSeed + 5) * 2.5; // 13:30 .. 16:00
    const outChance = routine ? routine.outChance : 0.38;
    const mealTime = (h >= 11.5 && h < 13.5) || (h >= 17 && h < 19);
    const ateFavorite = t.lastFavoriteMealDay === day;
    const shopChance = (routine ? routine.shopChance : 0.18) + (mealTime ? 0.12 : 0);
    const benchChance = routine ? routine.benchChance : 0.36;
    const chatChance = routine ? routine.chatChance : 0.54;
    const outWindowOpen = h >= departHour && h < returnHour;

    const commuting = outWindowOpen && tenantRand(baseSeed + 6) < outChance;
    // Between hourly rolls only change work/school trips. Never reroll the yard or interrupt a delivery.
    if (commuteOnly) {
      if (prev === 'waiting_ojol' || isJustMovedIn || h < wakeHour || h >= sleepHour) return;
      if (commuting !== (prev === 'out')) {
        t.activity = commuting ? 'out' : 'in_room';
        changed = true;
      }
      return;
    }

    let next: TenantActivity = prev;
    if (h >= sleepHour || (h < wakeHour && !isJustMovedIn)) {
      next = 'sleeping';
    } else if (isJustMovedIn) {
      next = 'in_room';
    } else if (isNearBedtime) {
      if (badWeather || h >= 20.5 || prev === 'in_room' || prev === 'sleeping' || prev === 'out') {
        next = 'in_room';
      } else {
        next = prev;
      }
    } else if (commuting) {
      // Jadwal kerja/kuliah tetap dihormati; hanya aktivitas opsional di taman dibatasi.
      next = 'out';
    } else if (prev === 'out') {
      next = 'in_room';
    } else if (
      !badWeather &&
      yardCount < maxYardTenants &&
      !ateFavorite && shoppingCount < 1 &&
      state.upgrades.lahan_baru &&
      roll < (isEveningPeak ? Math.max(0.28, shopChance) : shopChance)
    ) {
      next = 'shopping_kios';
      shoppingCount++;
      yardCount++;
    } else if (
      yardCount < maxYardTenants &&
      benchCount < maxBenchSitters &&
      roll < (isEveningPeak ? (hasLuxuryYard ? 0.78 : Math.max(0.56, benchChance)) : benchChance)
    ) {
      next = 'garden_bench';
      benchCount++;
      yardCount++;
    } else if (
      !badWeather &&
      yardCount < maxYardTenants &&
      chattingCount < (isEveningPeak ? (hasLuxuryYard ? 3 : 2) : 1) &&
      roll < (isEveningPeak ? (hasLuxuryYard ? 0.94 : Math.max(0.78, chatChance)) : chatChance)
    ) {
      // A solitary stroll suits quieter residents. Keep space for a conversation partner.
      next = t.trait !== 'ramah' && chattingCount === 0 && tenantRand(baseSeed + slot + 13) < 0.35
        ? 'strolling_yard' : 'chatting_yard';
      chattingCount++;
      yardCount++;
    } else if (badWeather && yardCount < maxYardTenants && h >= 16.0 && h < 20.0 && roll < Math.min(0.22, chatChance * 0.35)) {
      // Hujan/salju: ngobrol singkat di teras/koridor (tetap dekat kamar), bukan di halaman.
      next = 'chatting_yard';
      chattingCount++;
      yardCount++;
    } else if (h >= 13.0 && h < 15.8 && roll > 0.84) {
      next = 'sleeping';
    } else {
      next = 'in_room';
    }

    if (next !== prev) {
      t.activity = next;
      changed = true;
    }
    if (next === 'sleeping' && room.doorOpen) {
      room.doorOpen = false;
      changed = true;
    }
  });

  return changed;
}
