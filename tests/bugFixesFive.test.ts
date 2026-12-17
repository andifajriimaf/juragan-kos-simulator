import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { GameState, WhatsAppMessage } from '../src/types.ts';
import { getWaQuickReplies } from '../src/ui/phone/whatsAppTab.ts';
import { steerAroundActors } from '../src/world/actorCollision.ts';
import { updateProspectiveFlowSystem, type ProspectiveFlowHost } from '../src/world/prospectiveFlowSystem.ts';
import { updateTenantRoamStep, type TenantRoamHost, type TenantRoamRoomVisual } from '../src/world/tenantRoamController.ts';
import { getCalendarDate, getWeekdayForDate, renderCalendarTab } from '../src/ui/phone/calendarTab.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import type { AnimatedFbxCharacter } from '../src/world/QuaterniusCharacterLoader.ts';

function fakeRig(x: number, y: number, z: number): AnimatedFbxCharacter {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  return {
    group,
    isSitting: false,
    setWalking: () => {},
    setSitting: () => {},
    update: () => {},
  } as unknown as AnimatedFbxCharacter;
}

function waMsg(text: string, complaintId?: string): WhatsAppMessage {
  return {
    id: 'm1',
    roomIndex: 0,
    roomId: 101,
    senderName: 'Budi',
    senderRole: 'Anak Kos',
    avatarUrl: '',
    text,
    day: 2,
    timeLabel: '09:00',
    read: false,
    complaintId,
  };
}

test('WA quick replies adapt to complaint, rent, thanks, and general info messages', () => {
  const complaintReplies = getWaQuickReplies(waMsg('AC kamar bocor juragan', 'c1'));
  assert.equal(complaintReplies.length, 3);
  assert.match(complaintReplies[0], /cek|bereskan/i);

  const rentReplies = getWaQuickReplies(waMsg('Sudah saya transfer sewa bulan ini ya'));
  assert.equal(rentReplies.length, 3);
  assert.match(rentReplies[0], /makasih/i);

  const thanksReplies = getWaQuickReplies(waMsg('Makasih ya pak paketnya sudah saya terima'));
  assert.equal(thanksReplies.length, 3);
  assert.match(thanksReplies[0], /Sama-sama/i);

  const parcelTipReplies = getWaQuickReplies(
    waMsg('Makasih banyak Juragan! Paket Belanja Online (Kurir) di depan pintu sudah saya ambil masuk ke Kamar 103. Ini saya transfer tip Rp 6.500 ya!')
  );
  assert.equal(parcelTipReplies.length, 3);
  assert.match(parcelTipReplies[0], /Sama-sama|tip/i);
  assert.doesNotMatch(parcelTipReplies.join(' '), /tepat waktu/i);

  const refundReplies = getWaQuickReplies(
    waMsg('Juragan, Paket Belanja Online (Kurir) saya udah diambil dari kurir kok nggak dianter ke kamar sampai > 3 jam?! Saya minta ganti rugi Rp 85.000 ya 😠')
  );
  assert.equal(refundReplies.length, 3);
  assert.match(refundReplies[0], /maaf/i);
  assert.doesNotMatch(refundReplies[0], /sama-sama/i);

  const lateRentTalkReplies = getWaQuickReplies(
    waMsg('Juragan, maaf banget... kiriman ortu buat bayar kos bulan ini telat 3 hari karena proyek skripsi. Boleh minta jeda sebentar ya? 🙏')
  );
  assert.equal(lateRentTalkReplies.length, 3);
  assert.match(lateRentTalkReplies[0], /jeda/i);
  assert.match(lateRentTalkReplies[2], /ketentuan awal/i);
  assert.doesNotMatch(lateRentTalkReplies[0], /ganti rugi/i);

  const farewellReplies = getWaQuickReplies(
    waMsg('Waduh berat banget buat kantong saya Juragan 😅 Saya lanjut sampai siklus tagihan ini selesai dulu, habis itu saya pamit pindah ya. Makasih selama ini 🙏')
  );
  assert.equal(farewellReplies.length, 3);
  assert.match(farewellReplies[0], /sukses|terima kasih/i);
  assert.doesNotMatch(farewellReplies[1], /tepat waktu/i);

  const thesisReplies = getWaQuickReplies(
    waMsg('Juragan! Besok saya sidang skripsi jam 8 pagi, deg-degan banget. Boleh minta doa & kopi hangat?')
  );
  assert.equal(thesisReplies.length, 3);
  assert.match(thesisReplies[0], /semangat|doakan/i);

  const gradReplies = getWaQuickReplies(
    waMsg('JURAGAN!! Saya LULUS sidang skripsi! Mau traktir anak kos di teras kos, Juragan wajib datang ya!')
  );
  assert.equal(gradReplies.length, 3);
  assert.match(gradReplies[0], /selamat/i);

  const missedFoodReplies = getWaQuickReplies(
    waMsg('Gapapa Juragan, kayaknya lagi sibuk ya. Saya sudah masak mie aja buat makan malam hehe.')
  );
  assert.equal(missedFoodReplies.length, 3);
  assert.match(missedFoodReplies[0], /maaf/i);
  assert.doesNotMatch(missedFoodReplies[0], /makasih infonya/i);

  const infoReplies = getWaQuickReplies(waMsg('Hari ini saya pulang agak sore ya'));
  assert.equal(infoReplies.length, 3);
  assert.match(infoReplies[0], /infonya/i);
});

test('steering ignores playerObj so NPCs are never pushed or shifted by the player', () => {
  const playerObj = new THREE.Object3D();
  const npcObj = new THREE.Object3D();
  const dir = steerAroundActors(npcObj, new THREE.Vector3(0, 0, 0), 1, 0, {
    actorPositions: [{ obj: playerObj, x: 0.4, y: 0, z: 0 }],
    colliders: [],
    koiPondVisible: false,
    npcAvoidTurn: new WeakMap(),
    playerObj,
  });
  assert.ok(Math.abs(dir.dirX - 1) < 1e-9);
  assert.ok(Math.abs(dir.dirZ) < 1e-9);
});

test('rejected prospective tenant always exits through front gate onto sidewalk (z=6.92), never behind kos', () => {
  const rig = fakeRig(1.45, 0.02, 3.85);
  const scene = new THREE.Scene();
  scene.add(rig.group);
  const host: ProspectiveFlowHost = {
    scene,
    rooms: [],
    prospectiveRig: null,
    nightGuestRig: null,
    prospectivePhase: 'waiting',
    movingInTenant: null,
    departingProspective: { rig, stage: 0, exitX: 22.0 },
    // Simulate worst-case deflection trying to push NPC backward (-z)
    steerAroundActors: () => ({ dirX: 0.2, dirZ: -0.98 }),
    resolveNpcColliderPushout: () => {},
  };
  const st = { rooms: [] } as unknown as GameState;

  let minZ = rig.group.position.z;
  for (let i = 0; i < 160 && host.departingProspective; i++) {
    updateProspectiveFlowSystem(host, 0.1, st);
    if (rig.group.position.z < minZ) minZ = rig.group.position.z;
  }
  assert.ok(minZ >= 3.4, `departing prospective walked behind kos (minZ=${minZ})`);
  assert.equal(host.departingProspective, null, 'departing prospective should finish exiting along sidewalk');
  assert.ok(Math.abs(rig.group.position.z - 6.92) < 0.4, `expected sidewalk exit z≈6.92, got ${rig.group.position.z}`);
});

test('nighttime tenant roam never walks out the gate and redirects back to room for all blocks', () => {
  const scene = new THREE.Scene();
  const rig = fakeRig(12.5, 0, 3.5);
  const rv: TenantRoamRoomVisual = {
    floor: 2,
    block: 'B',
    centerX: 14.5,
    baseY: 3.15,
    door: { targetAngle: 0 },
    tenantRig: rig,
    tenantRoam: {
      mode: 'walking_out_gate',
      waypoints: [{ x: 0, y: 0, z: 7.4 }],
      wpIdx: 0,
      timer: 0,
      faceYaw: 0,
      doorAutoClose: false,
    },
  };
  const host: TenantRoamHost = {
    scene,
    rooms: [rv],
    elevatorGroup: new THREE.Group(),
    kolamMewahGroup: new THREE.Group(),
    secondFloorGroup: new THREE.Group(),
    blockBGroup: new THREE.Group(),
    blockBSecondFloorGroup: new THREE.Group(),
    floor2Y: 3.15,
    npcAvoidTurn: new WeakMap(),
    setElevatorTargetY: () => {},
    pushKolamSafeWaypoints: () => {},
    buildExitRoomWaypoints: () => [],
    collectOccupiedBenchSeats: () => [],
    steerAroundActors: (_o, _p, dx, dz) => {
      const l = Math.hypot(dx, dz) || 1;
      return { dirX: dx / l, dirZ: dz / l };
    },
    resolveNpcColliderPushout: () => {},
  };
  host.elevatorGroup.visible = false;
  const st = { timeOfDay: 22.0, upgrades: { kolam_mewah: false, lahan_baru: true } } as unknown as GameState;
  const rState = { tenant: { activity: 'sleeping' } } as unknown as GameState['rooms'][number];

  updateTenantRoamStep(host, rv, 0, rState, st, 0.1);
  assert.equal(rv.tenantRoam?.mode, 'walking_to_room');
  assert.equal(rv.tenantRoam?.returningForActivity, 'sleeping');
});

test('calendar shows Indonesian weekday names aligned with Malam Minggu (Sabtu) & Kerja Bakti (Minggu)', () => {
  assert.equal(getWeekdayForDate(1).dayName, 'Senin');
  assert.equal(getWeekdayForDate(6).dayName, 'Sabtu');
  assert.equal(getWeekdayForDate(7).dayName, 'Minggu');
  const cal6 = getCalendarDate(6);
  assert.equal(cal6.dayName, 'Sabtu');
  assert.equal(cal6.dayShort, 'Sab');

  const st = createInitialState();
  st.day = 6;
  const out = renderCalendarTab(st, 6);
  assert.match(out.html, /class="cal-weekdays"/);
  assert.match(out.html, />Sen</);
  assert.match(out.html, />Min</);
  assert.match(out.html, /Sabtu, 6 Januari/);
});

test('night guest walks smoothly from outer sidewalk through front gate to room porch', () => {
  const st = createInitialState();
  const rig = fakeRig(17.5, 0.13, 6.92);
  let walking = true;
  rig.setWalking = (v: boolean) => {
    walking = v;
  };

  const host: ProspectiveFlowHost = {
    scene: new THREE.Scene(),
    rooms: [],
    prospectiveRig: null,
    nightGuestRig: rig,
    nightGuestArrival: { stage: 0, targetX: 1.5, targetZ: -2.2 },
    prospectivePhase: 'waiting',
    movingInTenant: null,
    departingProspective: null,
    steerAroundActors(_obj, _pos, dx, dz) {
      const len = Math.hypot(dx, dz) || 1;
      return { dirX: dx / len, dirZ: dz / len };
    },
    resolveNpcColliderPushout() {},
  };

  let passedGate = false;
  for (let i = 0; i < 400 && host.nightGuestArrival !== null; i++) {
    updateProspectiveFlowSystem(host, 0.1, st);
    if (Math.abs(rig.group.position.x - 0.2) < 0.6 && rig.group.position.z > 4.0 && rig.group.position.z < 7.1) {
      passedGate = true;
    }
  }

  assert.equal(host.nightGuestArrival, null, 'night guest finishes arrival');
  assert.equal(passedGate, true, 'night guest enters through front gate from sidewalk');
  assert.equal(walking, false, 'night guest stops walking at room porch');
  assert.ok(Math.abs(rig.group.position.x - 1.5) < 0.05);
  assert.ok(Math.abs(rig.group.position.z - -2.2) < 0.05);
});
