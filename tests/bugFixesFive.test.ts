import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { GameState, WhatsAppMessage } from '../src/types.ts';
import { getWaQuickReplies } from '../src/ui/phone/whatsAppTab.ts';
import { steerAroundActors } from '../src/world/actorCollision.ts';
import { updateProspectiveFlowSystem, type ProspectiveFlowHost } from '../src/world/prospectiveFlowSystem.ts';
import { updateTenantRoamStep, type TenantRoamHost, type TenantRoamRoomVisual } from '../src/world/tenantRoamController.ts';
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
