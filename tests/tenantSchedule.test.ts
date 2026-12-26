import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRoomCenterX, ROOM_CENTER_XS, updateTenantActivities } from '../src/game/tenant/tenantSchedule.ts';
import type { GameState } from '../src/types.ts';
import { getTenantRoutineProfile } from "../src/game/tenant/tenantPersonality.ts";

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

test('yard tenants are strictly capped at max 2 (Blok A) and max 3 (with Blok B) even with 12 rooms full', () => {
  const names = [
    'Sari', 'Budi', 'Rina', 'Andi', 'Dina', 'Fajar',
    'Clarissa', 'Dimas', 'Ucok', 'Tono', 'Laras', 'Bagas',
  ];
  const yardActs = new Set(['garden_bench', 'chatting_yard', 'shopping_kios', 'strolling_yard']);
  for (const hasBlockB of [false, true]) {
    const cap = hasBlockB ? 3 : 2;
    for (const hour of [9.0, 11.5, 14.0, 17.0, 18.5]) {
      const st = mockScheduleState(hour, names);
      st.upgrades.lahan_baru = hasBlockB;
      st.upgrades.kolam_mewah = hasBlockB;
      st.sideBusiness = 'none';
      updateTenantActivities(st);
      const inYard = st.rooms.filter((r) => r.tenant && yardActs.has(r.tenant.activity ?? '')).length;
      assert.ok(inYard <= cap, `Expected <= ${cap} in yard at ${hour}:00 (Blok B=${hasBlockB}), got ${inYard}`);
    }
  }
});

test('outdoor yard tenants return to in_room at 20:30 so the yard stays quiet at night', () => {
  const st = mockScheduleState(20.5, ['Sari', 'Budi', 'Rina']);
  st.rooms[0].tenant!.activity = 'chatting_yard';
  st.rooms[1].tenant!.activity = 'garden_bench';
  updateTenantActivities(st);
  for (const r of st.rooms) {
    assert.equal(r.tenant?.activity, 'in_room');
  }
});

test('F6-14: hujan dan salju menahan kegiatan halaman tanpa membatalkan jadwal kerja', () => {
  for (const weather of ['rain', 'snow'] as const) {
    for (const hour of [8, 12, 17, 19]) {
      const dry = mockScheduleState(hour, ['Sari','Rina','Budi','Dina','Fajar','Laras']);
      const wet = { ...structuredClone(dry), weather };
      updateTenantActivities(dry);
      updateTenantActivities(wet);
      for (let i = 0; i < wet.rooms.length; i++) {
        const activity = wet.rooms[i].tenant?.activity;
        assert.ok(activity !== 'garden_bench' && activity !== 'chatting_yard' && activity !== 'shopping_kios');
        if (dry.rooms[i].tenant?.activity === 'out') assert.equal(activity, 'out');
      }
    }
  }
});

test('professions with late return hours stay out past 16:00 on work days', () => {
  const st = mockScheduleState(15.9, ['Budi']);
  const tenant = st.rooms[0].tenant;
  assert.ok(tenant);
  tenant.archetype = 'karyawan';
  tenant.trait = 'rapi';
  const profile = getTenantRoutineProfile(tenant);
  assert.ok(profile.returnHour > 16);
  let workDays = 0;
  for (let day = 1; day <= 30; day++) {
    st.day = day;
    st.timeOfDay = 15.9;
    updateTenantActivities(st);
    if (tenant.activity !== 'out') continue;
    workDays++;
    st.timeOfDay = (16 + profile.returnHour) / 2;
    updateTenantActivities(st);
    assert.equal(tenant.activity, 'out');
    st.timeOfDay = profile.returnHour;
    updateTenantActivities(st);
    assert.notEqual(tenant.activity, 'out');
  }
  assert.ok(workDays > 0);
});

test('restored sleeping tenants close an already open door without an activity transition', () => {
  const st = mockScheduleState(22, ['Sari']);
  const tenant = st.rooms[0].tenant;
  assert.ok(tenant);
  tenant.activity = 'sleeping';
  assert.equal(updateTenantActivities(st), true);
  assert.equal(st.rooms[0].doorOpen, false);
  assert.equal(updateTenantActivities(st), false);
});
