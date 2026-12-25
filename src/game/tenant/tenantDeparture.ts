import type { GameState, RoomState } from '../../types.ts';
import { ensureStoryProgress } from '../../story/story.ts';

export type DepartureReason = 'diusir' | 'janji_dilanggar' | 'nunggak' | 'kepuasan_anjlok' | 'tarif_naik' | 'konflik_cerita';

/** A negative departure never qualifies for recommendation rewards. */
export function recordTenantDeparture(state: GameState, room: RoomState, reason: DepartureReason): void {
  const tenant = room.tenant;
  if (!tenant || state.testMode) return;
  const sp = ensureStoryProgress(state);
  const log = (sp.departures ??= []);
  log.push({ name: tenant.name, roomId: room.id, day: state.day, reason });
  if (log.length > 200) log.shift();
  if (sp.tenantRoster) delete sp.tenantRoster[String(room.id)];
  if (sp.tenantRosterDetails) delete sp.tenantRosterDetails[String(room.id)];
}
