import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampCustomRentDelta,
  computeEffectiveRoomRent,
  computeHudAlerts,
  MAX_CUSTOM_RENT_DELTA,
  MIN_CUSTOM_RENT_DELTA,
  MIN_EFFECTIVE_ROOM_RENT,
} from '../src/game/economy/roomRent.ts';
import type { RoomState } from '../src/types.ts';

test('clampCustomRentDelta clamps out-of-range and invalid values', () => {
  assert.equal(clampCustomRentDelta(undefined), 0);
  assert.equal(clampCustomRentDelta(Number.NaN), 0);
  assert.equal(clampCustomRentDelta(-500_000), MIN_CUSTOM_RENT_DELTA);
  assert.equal(clampCustomRentDelta(500_000), MAX_CUSTOM_RENT_DELTA);
  assert.equal(clampCustomRentDelta(25_000), 25_000);
});

test('computeEffectiveRoomRent applies tier, markup, rounding, custom delta, and floor', () => {
  assert.equal(computeEffectiveRoomRent(400_000, 1.0, 0, 0), 400_000);
  assert.equal(computeEffectiveRoomRent(400_000, 1.0, 10, 25_000), 465_000);
  assert.equal(computeEffectiveRoomRent(300_000, 1.0, -20, -100_000), MIN_EFFECTIVE_ROOM_RENT);
});

test('computeHudAlerts counts active complaints, broken lamps, due rent, gate, and ojol', () => {
  const rooms = [
    {
      id: 101,
      lampBroken: true,
      tenant: { rentStatus: 'due', complaint: null },
    },
    {
      id: 102,
      lampBroken: false,
      tenant: { rentStatus: 'late', complaint: { resolved: false } },
    },
    {
      id: 103,
      lampBroken: false,
      tenant: { rentStatus: 'paid', complaint: { resolved: true } },
    },
  ] as unknown as RoomState[];

  const summary = computeHudAlerts({
    rooms,
    prospectiveTenant: { name: 'Vina' } as any,
    ojolOrder: { active: true, pickedUp: false } as any,
    story: { claimedChapters: [1, 2], rivalSomadStage: 0 } as any,
  });
  assert.equal(summary.hasProspective, true);
  assert.equal(summary.hasOjol, true);
  assert.equal(summary.hasRival, true);
  assert.equal(summary.buDewiStatus, 'none');
  assert.equal(summary.complaintCount, 1);
  assert.equal(summary.brokenLampCount, 1);
  assert.equal(summary.dueCount, 2);
  assert.equal(summary.staffStrikeCount, 0);
  assert.equal(summary.key, '1|1|1|none|1|1|2|0');
});
