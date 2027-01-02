import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createInitialState } from '../src/game/save/saveState.ts';
import { recordTenantDecision } from '../src/game/tenant/tenantLoyalty.ts';
import { getTenantRoutineProfile } from '../src/game/tenant/tenantPersonality.ts';
import { updateTenantActivities } from '../src/game/tenant/tenantSchedule.ts';
import { YardGreetings } from '../src/game/tenant/yardGreeting.ts';
import { nearbyResident, type TenantRoamRoomVisual } from '../src/world/tenantRoamController.ts';
import type { TenantData } from '../src/types.ts';

function occupied() {
  const state = createInitialState('normal');
  state.timeOfDay = 9;
  state.rooms[0].tenant = { name: 'Sari', activity: 'chatting_yard', archetype: 'mahasiswa' } as TenantData;
  state.rooms[1].tenant = { name: 'Bayu', activity: 'out', archetype: 'karyawan' } as TenantData;
  return state;
}

test('Sapaan mengingat keputusan setelah muat ulang, dibatasi per orang dan lintas penghuni', () => {
  const state = occupied();
  recordTenantDecision(state, state.rooms[0].id, state.rooms[0].tenant!, 'kasih_tempo');
  const loaded = JSON.parse(JSON.stringify(state));
  const greetings = new YardGreetings();
  assert.match(greetings.take(loaded, 1, 0, false)!, /kasih waktu/);
  assert.equal(greetings.take(loaded, 5, 1, true), undefined);
  assert.match(greetings.take(loaded, 46, 1, true)!, /kerja/);
  assert.equal(greetings.take(loaded, 100, 0, false), undefined);
  loaded.day += 4;
  loaded.timeOfDay = 21;
  assert.equal(greetings.take(loaded, 150, 0, false), undefined);
  loaded.timeOfDay = 8;
  assert.match(greetings.take(loaded, 160, 0, false)!, /tugas/);
});

test('Sapaan hanya untuk penghuni terlihat di dekat pemain, di luar kamar dan di lantai yang sama', () => {
  const rooms = [2, 1, 0.4, 0.2].map((x, i) => ({
    tenantRig: { group: { visible: i !== 2, position: new Vector3(x, i === 3 ? 3 : 0, 0) } },
    tenantRoam: { mode: i === 1 ? 'walking_out_gate' : 'hangout' },
  })) as unknown as TenantRoamRoomVisual[];
  assert.equal(nearbyResident(rooms, new Vector3()), 1);
  assert.equal(nearbyResident(rooms, new Vector3(8, 0, 0)), -1);
  assert.equal(nearbyResident(rooms, new Vector3(0, 3, 0)), -1);
  assert.equal(nearbyResident(rooms, new Vector3(0, 0, -4)), -1);
});

test('Jam kerja pecahan diikuti tanpa mengacak ulang halaman atau mengganggu pesanan', () => {
  const state = occupied();
  const worker = state.rooms[1].tenant!;
  const profile = getTenantRoutineProfile(worker);
  let trips = 0;
  for (state.day = 1; state.day <= 30; state.day++) {
    worker.activity = 'in_room';
    state.timeOfDay = profile.departHour - 0.01;
    updateTenantActivities(state, true);
    assert.equal(worker.activity, 'in_room');
    state.timeOfDay = profile.departHour;
    const trip = updateTenantActivities(state, true);
    if (trip) {
      trips++;
      assert.equal(worker.activity, 'out');
      assert.equal(updateTenantActivities(state, true), false);
      state.timeOfDay = profile.returnHour;
      state.rooms[0].tenant!.activity = 'waiting_ojol';
      updateTenantActivities(state, true);
      assert.equal(worker.activity, 'in_room');
      assert.equal(state.rooms[0].tenant!.activity, 'waiting_ojol');
    }
  }
  assert.ok(trips > 0);
});
