// Normalisasi memori immersion saat memuat save lama maupun save JSON yang rusak.
import type { GameState } from '../../types.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { listHomeFacilities } from './tenantReactionRules.ts';
import { TENANT_LINE_MEMORY, tenantLineMemoryKey } from './tenantDialogueRotation.ts';

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

export function normalizeTenantImmersionMemory(state: GameState): void {
  if (!state.story || typeof state.story !== 'object' || Array.isArray(state.story)) state.story = undefined;
  const story = ensureStoryProgress(state);
  const validDay = (day?: number): day is number =>
    typeof day === 'number' && Number.isSafeInteger(day) && day > 0 && day <= state.day;
  if (!validDay(story.lastKosMomentDay)) delete story.lastKosMomentDay;
  if (!validDay(story.lastVisitDay)) delete story.lastVisitDay;
  if (story.kosMoments !== undefined) {
    story.kosMoments = Array.isArray(story.kosMoments) ? story.kosMoments.filter(m =>
      validDay(m?.day) && typeof m.sender === 'string' && typeof m.text === 'string' &&
      m.sender.length <= 100 && m.text.length <= 500).slice(-8) : [];
  }
  if (story.kosFriends !== undefined) {
    story.kosFriends = Array.isArray(story.kosFriends) ? story.kosFriends.filter(b =>
      validDay(b?.since) && typeof b.a === 'string' && typeof b.b === 'string' &&
      [0, 1, 2].includes(b.stage)).slice(0, state.rooms.length) : [];
  }
  let pending = false;
  story.alumni = Array.isArray(story.alumni) ? story.alumni.filter(a =>
    typeof a?.name === 'string' && Number.isSafeInteger(a.roomId) && Number.isSafeInteger(a.day)).slice(-200) : [];
  for (const person of story.alumni) {
    const visit = person.visit;
    if (!visit) continue;
    if ((visit.kind !== 'reuni' && visit.kind !== 'berbagi') || typeof visit.completed !== 'boolean' ||
        !Number.isSafeInteger(visit.day) || visit.day <= person.day || visit.day > state.day + 1 ||
        (!visit.completed && (pending || person.reason !== 'pindah_baik' || (person.relationship ?? 0) < 50))) {
      delete person.visit;
    } else if (!visit.completed) pending = true;
  }
  // Upgrade yang sudah dimiliki sebelum fitur ini dipasang bukan upgrade baru.
  const facilities: unknown = story.seenFacilityReactions;
  story.seenFacilityReactions = Array.isArray(facilities)
    ? [...new Set(facilities.filter((v): v is string => typeof v === 'string' && v.length <= 100))].slice(0, 128)
    : listHomeFacilities(state);

  const defects = record(story.roomDefectSignatures);
  const days = record(story.tenantReactionDayByKey);
  const recent = record(story.recentTenantLines);
  const validDefects: Record<string, string> = {};
  const validDays: Record<string, number> = {};
  const validRecent: Record<string, string[]> = {};
  for (const room of state.rooms) {
    if (!room.tenant) continue;
    const roomKey = String(room.id);
    const sig = defects[roomKey];
    if (typeof sig === 'string' && sig.length <= 80) validDefects[roomKey] = sig;
    const day = days['room:' + roomKey];
    if (typeof day === 'number' && Number.isSafeInteger(day) && day >= 0 && day <= state.day) validDays['room:' + roomKey] = day;
    const key = tenantLineMemoryKey(room.id, room.tenant.name);
    const entries = recent[key];
    if (Array.isArray(entries)) {
      validRecent[key] = [...new Set(entries.filter((v): v is string => typeof v === 'string' && v.length <= 500))].slice(-TENANT_LINE_MEMORY);
    }
  }
  const yardDay = days.yard;
  if (typeof yardDay === 'number' && Number.isSafeInteger(yardDay) && yardDay >= 0 && yardDay <= state.day) validDays.yard = yardDay;
  story.roomDefectSignatures = validDefects;
  story.tenantReactionDayByKey = validDays;
  story.recentTenantLines = validRecent;
}
