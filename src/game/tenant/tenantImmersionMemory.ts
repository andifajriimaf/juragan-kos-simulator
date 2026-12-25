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
