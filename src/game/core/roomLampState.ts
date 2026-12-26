// Lamp repair is a single state transition, regardless of where it is requested.
import type { GameState, RoomState } from '../../types.ts';
import { ensureStoryProgress } from '../../story/story.ts';

export function roomLampNeedsRepair(room: RoomState): boolean {
  const complaint = room.tenant?.complaint;
  return Boolean(room.lampBroken || (complaint?.kind === 'mati_lampu' && !complaint.resolved));
}

export function repairRoomLamp(state: GameState, room: RoomState): boolean {
  if (!roomLampNeedsRepair(room)) return false;
  room.lampBroken = false;
  room.lampOn = true;
  const complaint = room.tenant?.complaint;
  if (complaint?.kind === 'mati_lampu' && !complaint.resolved) {
    complaint.resolved = true;
    ensureStoryProgress(state).complaintsResolvedCount += 1;
  }
  return true;
}
