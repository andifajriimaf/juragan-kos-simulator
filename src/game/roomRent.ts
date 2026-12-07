import type { GameState, RoomState } from '../types';

export const MIN_CUSTOM_RENT_DELTA = -100_000;
export const MAX_CUSTOM_RENT_DELTA = 150_000;
export const MIN_EFFECTIVE_ROOM_RENT = 250_000;

export function clampCustomRentDelta(delta?: number): number {
  if (!Number.isFinite(delta)) return 0;
  return Math.max(MIN_CUSTOM_RENT_DELTA, Math.min(MAX_CUSTOM_RENT_DELTA, Math.round(delta!)));
}

export function computeEffectiveRoomRent(
  baseRent: number,
  tierMultiplier: number,
  markupPct: number,
  customDelta?: number
): number {
  const safeBase = Math.max(0, baseRent);
  const clampedMarkup = Math.max(-20, Math.min(25, markupPct || 0));
  const roundedBase = Math.round((safeBase * tierMultiplier * (1 + clampedMarkup / 100)) / 5_000) * 5_000;
  return Math.max(MIN_EFFECTIVE_ROOM_RENT, roundedBase + clampCustomRentDelta(customDelta));
}

export interface HudAlertSummary {
  hasProspective: boolean;
  hasOjol: boolean;
  complaintCount: number;
  dueCount: number;
  key: string;
}

export function computeHudAlerts(
  state: Pick<GameState, 'rooms' | 'prospectiveTenant' | 'ojolOrder'>
): HudAlertSummary {
  const complaintCount = state.rooms.filter(
    (r: RoomState) => Boolean((r.tenant?.complaint && !r.tenant.complaint.resolved) || r.lampBroken)
  ).length;
  const dueCount = state.rooms.filter(
    (r: RoomState) => Boolean(r.tenant && (r.tenant.rentStatus === 'due' || r.tenant.rentStatus === 'late'))
  ).length;
  const hasProspective = Boolean(state.prospectiveTenant);
  const hasOjol = Boolean(state.ojolOrder?.active && !state.ojolOrder.pickedUp);
  return {
    hasProspective,
    hasOjol,
    complaintCount,
    dueCount,
    key: `${hasProspective ? 1 : 0}|${hasOjol ? 1 : 0}|${complaintCount}|${dueCount}`,
  };
}
