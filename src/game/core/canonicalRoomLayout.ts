import type { GameState } from '../../types';

const ROOM_ORDER = [101, 102, 103, 201, 202, 203, 301, 302, 303, 401, 402, 403] as const;

/** Fast path only: malformed/legacy layouts still use the original reconciliation. */
export function canonicalRoomLayout(rooms: GameState['rooms'], upgrades: GameState['upgrades']): boolean {
  if (rooms.length !== 3 && rooms.length !== 6 && rooms.length !== 9 && rooms.length !== 12) return false;
  for (let i = 0; i < rooms.length; i++) if (rooms[i]?.id !== ROOM_ORDER[i]) return false;
  const required = upgrades.blok_b_lantai_2 ? 12 : upgrades.lahan_baru ? 9 : upgrades.lantai_2 ? 6 : 3;
  return rooms.length >= required;
}
