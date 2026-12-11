import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRoomCenterX, ROOM_CENTER_XS, updateTenantActivities } from '../src/game/tenant/tenantSchedule.ts';
import type { GameState } from '../src/types.ts';

function mockScheduleState(timeOfDay: number, names: string[]): Pick<GameState, 'timeOfDay' | 'day' | 'rooms' | 'upgrades' | 'sideBusiness'> {
  return {
    timeOfDay,
    day: 5,
    sideBusiness: 'none',
    upgrades: { kolam_mewah: false, lahan_baru: false } as GameState['upgrades'],
    rooms: names.map((name, i) => ({
      id: 101 + i,
      floor: i < 3 ? 1 : 2,
      doorOpen: true,
      tenant: { name, activity: 'in_room' },
    })) as unknown as GameState['rooms'],
  };
}

test('getRoomCenterX covers all 12 rooms including Blok B floor 2 (401-403)', () => {
  assert.equal(ROOM_CENTER_XS.length, 12);
  assert.equal(getRoomCenterX(9), 10.5);
  assert.equal(getRoomCenterX(10), 14.5);
  assert.equal(getRoomCenterX(11), 18.5);
});

test('tenants already in_room do not head outdoors near bedtime (>= 20:15)', () => {
  const st = mockScheduleState(20.5, ['Sari', 'Budi', 'Rina', 'Andi', 'Dina']);
  updateTenantActivities(st);
  for (const r of st.rooms) {
    assert.equal(r.tenant?.activity, 'in_room');
  }
});

test('tenants sleep and close their doors late at night', () => {
  const st = mockScheduleState(22.0, ['Sari', 'Budi', 'Rina']);
  const changed = updateTenantActivities(st);
  assert.equal(changed, true);
  for (const r of st.rooms) {
    assert.equal(r.tenant?.activity, 'sleeping');
    assert.equal(r.doorOpen, false);
  }
});

test('newly moved-in tenants stay in_room unpacking instead of vanishing out immediately', () => {
  const st = mockScheduleState(10.0, ['Sari', 'Budi', 'Rina', 'Andi', 'Dina', 'Fajar']);
  for (const r of st.rooms) {
    if (r.tenant) {
      r.tenant.movedInDay = st.day;
      r.tenant.movedInHour = 9.5;
    }
  }
  updateTenantActivities(st);
  for (const r of st.rooms) {
    assert.equal(r.tenant?.activity, 'in_room');
  }
});
