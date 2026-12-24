import type { GameState, TenantData } from '../../types.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { addNpcAffinity, getTenantAffinityKey, getNpcAffinity } from '../../story/friendship.ts';
import { recordTenantDecision } from './tenantLoyalty.ts';

/** Commit a choice once; callers perform the validated monetary effects afterwards. */
export function completeSideStoryChoice(
  state: GameState, roomId: number, tenant: TenantData, storyId: string, choice: 'A' | 'B',
): boolean {
  const sp = ensureStoryProgress(state);
  const key = `${storyId}_${tenant.name}`;
  if (sp.completedSideStories.includes(key)) return false;
  sp.completedSideStories.push(key);
  (sp.sideStoryChoices ??= {})[key] = choice;
  if (choice === 'A') recordTenantDecision(state, roomId, tenant, 'dukung_cerita');
  addNpcAffinity(state, getTenantAffinityKey(tenant.name, roomId, state.day - (tenant.daysStayed ?? 0)), choice === 'A' ? 4 : 1);
  return true;
}

/** A failed arc stays failed, but the tenant can repair the relationship once. */
export function reconcileTenantArc(state: GameState, roomId: number, tenant: TenantData): boolean {
  if (!tenant.storyArcFailed || tenant.storyArcReconciled) return false;
  tenant.storyArcReconciled = true;
  recordTenantDecision(state, roomId, tenant, 'dukung_cerita');
  addNpcAffinity(state, getTenantAffinityKey(tenant.name, roomId, state.day - tenant.daysStayed), 5);
  return true;
}

export function completeTenantArcFollowup(state: GameState, roomId: number, tenant: TenantData): boolean {
  const key = getTenantAffinityKey(tenant.name, roomId, state.day - tenant.daysStayed);
  if (!tenant.storyArcDone || tenant.storyArcFollowupSeen || getNpcAffinity(state, key) < 100) return false;
  tenant.storyArcFollowupSeen = true;
  return true;
}
