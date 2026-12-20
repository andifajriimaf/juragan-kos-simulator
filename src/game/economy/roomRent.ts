import type { GameState, RoomState } from '../../types';
import { getMaxRoomRent } from '../../data/data.ts';
import { isStaffOnStrike } from './staffSalary.ts';

export const MIN_CUSTOM_RENT_DELTA = -100_000;
export const MAX_CUSTOM_RENT_DELTA = 150_000;
export const MIN_EFFECTIVE_ROOM_RENT = 250_000;

export function getRoomBlock(room: Pick<RoomState, 'id' | 'block'>): 'A' | 'B' {
  return room.block === 'B' || room.id >= 300 ? 'B' : 'A';
}

export function clampCustomRentDelta(delta?: number): number {
  if (!Number.isFinite(delta)) return 0;
  return Math.max(MIN_CUSTOM_RENT_DELTA, Math.min(MAX_CUSTOM_RENT_DELTA, Math.round(delta!)));
}

export function computeEffectiveRoomRent(
  baseRent: number,
  tierMultiplier: number,
  markupPct: number,
  customDelta?: number,
  block?: 'A' | 'B'
): number {
  const safeBase = Math.max(0, baseRent);
  const clampedMarkup = Math.max(-20, Math.min(25, markupPct || 0));
  const roundedBase = Math.round((safeBase * tierMultiplier * (1 + clampedMarkup / 100)) / 5_000) * 5_000;
  return Math.min(
    getMaxRoomRent(block),
    Math.max(MIN_EFFECTIVE_ROOM_RENT, roundedBase + clampCustomRentDelta(customDelta))
  );
}

export interface HudAlertSummary {
  hasProspective: boolean;
  hasOjol: boolean;
  hasRival: boolean;
  buDewiStatus: 'none' | 'buy' | 'deliver' | 'wa';
  complaintCount: number;
  brokenLampCount: number;
  dueCount: number;
  staffStrikeCount: number;
  laundryDoneCount: number;
  laundryWaitingCount: number;
  key: string;
}

export function isRivalSomadAtGate(
  state: Pick<GameState, 'story' | 'upgrades' | 'rating'>
): boolean {
  if (state.story?.kosMelatiBought) return false;
  const claimedCnt = state.story?.claimedChapters?.length ?? 0;
  const somadStage = state.story?.rivalSomadStage ?? 0;
  return (
    (somadStage === 0 && claimedCnt >= 2) ||
    (somadStage === 1 && (claimedCnt >= 5 || Boolean(state.upgrades?.lahan_baru))) ||
    (somadStage === 2 && claimedCnt >= 6 && (state.rating ?? 0) >= 4.25)
  );
}

export function computeHudAlerts(
  state: Pick<GameState, 'rooms' | 'prospectiveTenant' | 'ojolOrder'> &
    Partial<
      Pick<
        GameState,
        'story' | 'upgrades' | 'rating' | 'buDewiOrder' | 'day' | 'risk' | 'staffHired' | 'laundryStaffHired' | 'laundry'
      >
    >
): HudAlertSummary {
  const complaintCount = state.rooms.filter(
    (r: RoomState) => Boolean(r.tenant?.complaint && !r.tenant.complaint.resolved)
  ).length;
  const brokenLampCount = state.rooms.filter((r: RoomState) => Boolean(r.lampBroken)).length;
  const dueCount = state.rooms.filter(
    (r: RoomState) => Boolean(r.tenant && (r.tenant.rentStatus === 'due' || r.tenant.rentStatus === 'late'))
  ).length;
  const hasProspective = Boolean(state.prospectiveTenant);
  const hasOjol = Boolean(state.ojolOrder?.active && !state.ojolOrder.pickedUp);
  const hasRival = isRivalSomadAtGate({
    story: state.story,
    upgrades: state.upgrades ?? ({} as GameState['upgrades']),
    rating: state.rating ?? 0,
  });
  const bd = state.buDewiOrder;
  const buDewiStatus: HudAlertSummary['buDewiStatus'] =
    !bd || bd.status === 'pending_wa'
      ? 'none'
      : !bd.pickedUp
        ? 'buy'
        : !bd.placedAtDoor
          ? 'deliver'
          : !bd.notifiedViaWa
            ? 'wa'
            : 'none';
  let staffStrikeCount = 0;
  if (typeof state.day === 'number' && state.risk) {
    const strikeState = { risk: state.risk };
    if (state.staffHired && isStaffOnStrike(strikeState, 'ujang', state.day)) staffStrikeCount += 1;
    if (state.laundryStaffHired && isStaffOnStrike(strikeState, 'rini', state.day)) staffStrikeCount += 1;
  }
  let laundryDoneCount = 0;
  let laundryWaitingCount = 0;
  if (state.laundry) {
    for (let i = 0; i < state.laundry.machines.length; i++) {
      if (state.laundry.machines[i].status === 'done') laundryDoneCount += 1;
    }
    for (let i = 0; i < state.laundry.customers.length; i++) {
      const cStatus = state.laundry.customers[i].status;
      if (cStatus === 'waiting_dropoff' || cStatus === 'waiting_pickup') {
        laundryWaitingCount += 1;
      }
    }
  }
  const baseKey = `${hasProspective ? 1 : 0}|${hasOjol ? 1 : 0}|${hasRival ? 1 : 0}|${buDewiStatus}|${complaintCount}|${brokenLampCount}|${dueCount}|${staffStrikeCount}`;
  const laundryKeySuffix =
    laundryDoneCount > 0 || laundryWaitingCount > 0 ? `|L${laundryDoneCount}:${laundryWaitingCount}` : '';
  return {
    hasProspective,
    hasOjol,
    hasRival,
    buDewiStatus,
    complaintCount,
    brokenLampCount,
    dueCount,
    staffStrikeCount,
    laundryDoneCount,
    laundryWaitingCount,
    key: `${baseKey}${laundryKeySuffix}`,
  };
}
