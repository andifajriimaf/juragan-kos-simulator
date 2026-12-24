import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { GameState } from '../src/types.ts';
import type { AnimatedFbxCharacter } from '../src/world/QuaterniusCharacterLoader.ts';
import {
  updateTenantRoamStep,
  type TenantRoamHost,
  type TenantRoamRoomVisual,
} from '../src/world/tenantRoamController.ts';

function fakeRig(x: number, y: number, z: number): { rig: AnimatedFbxCharacter; walking: () => boolean } {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  let walking = false;
  const rig = {
    group,
    isSitting: false,
    setWalking: (v: boolean) => {
      walking = v;
    },
    setSitting: () => {},
    update: () => {},
  } as unknown as AnimatedFbxCharacter;
  return { rig, walking: () => walking };
}

function makeHost(scene: THREE.Scene, rv: TenantRoamRoomVisual): TenantRoamHost {
  const host: TenantRoamHost = {
    scene,
    rooms: [rv],
    elevatorGroup: new THREE.Group(),
    kolamMewahGroup: new THREE.Group(),
    secondFloorGroup: new THREE.Group(),
    blockBGroup: new THREE.Group(),
    blockBSecondFloorGroup: new THREE.Group(),
    floor2Y: 3.28,
    npcAvoidTurn: new WeakMap(),
    setElevatorTargetY: () => {},
    pushKolamSafeWaypoints: () => {},
    buildExitRoomWaypoints: () => [],
    collectOccupiedBenchSeats: () => [],
    steerAroundActors: (_o, _p, dx, dz) => {
      const len = Math.hypot(dx, dz) || 1;
      return { dirX: dx / len, dirZ: dz / len };
    },
    resolveNpcColliderPushout: () => {},
  };
  host.kolamMewahGroup.visible = false;
  host.elevatorGroup.visible = false;
  return host;
}

function makeYardState(lahanBaru: boolean): GameState {
  return {
    timeOfDay: 10,
    upgrades: { kolam_mewah: false, lahan_baru: lahanBaru },
    yardDecor: {},
  } as unknown as GameState;
}

test('penghuni sampai ke spot teras beratap (y lantai 0.145) dan berhenti berjalan di tempat', () => {
  const scene = new THREE.Scene();
  const { rig, walking } = fakeRig(-4, 0.145, -5.05);
  scene.add(rig.group);
  const rv: TenantRoamRoomVisual = {
    floor: 1,
    block: 'A',
    centerX: -4,
    baseY: 0,
    door: { targetAngle: 0 },
    tenantRig: rig,
    tenantRoam: {
      mode: 'returning_yard',
      waypoints: [
        { x: -4, y: 0.08, z: -1.95 },
        { x: -3.35, y: 0, z: -1.85 },
      ],
      wpIdx: 0,
      timer: 30,
      faceYaw: 0,
      doorAutoClose: false,
    },
  };
  const host = makeHost(scene, rv);
  const st = makeYardState(false);
  const rState = { tenant: { activity: 'chatting_yard' } } as unknown as GameState['rooms'][number];

  for (let i = 0; i < 200; i++) updateTenantRoamStep(host, rv, 0, rState, st, 0.05);

  assert.equal(rv.tenantRoam?.mode, 'hangout');
  assert.equal(walking(), false);
  assert.ok(Math.abs(rig.group.position.x + 3.35) < 0.05, `x=${rig.group.position.x}`);
  assert.ok(Math.abs(rig.group.position.z + 1.85) < 0.05, `z=${rig.group.position.z}`);
  assert.ok(Math.abs(rig.group.position.y - 0.145) < 0.001, `y=${rig.group.position.y}`);
});

test('penghuni lantai 2 melewati waypoint lobi lift (y=0) dan lanjut ke halaman tanpa macet', () => {
  const scene = new THREE.Scene();
  const { rig, walking } = fakeRig(7.25, 0.16, -3.95);
  scene.add(rig.group);
  const rv: TenantRoamRoomVisual = {
    floor: 2,
    block: 'A',
    centerX: 4,
    baseY: 3.28,
    door: { targetAngle: 0 },
    tenantRig: rig,
    tenantRoam: {
      mode: 'returning_yard',
      waypoints: [
        { x: 7.25, y: 0, z: -2.25 },
        { x: 11.4, y: 0, z: 0.55 },
        { x: 12.4, y: 0, z: 4.45 },
      ],
      wpIdx: 0,
      timer: 30,
      faceYaw: 0,
      doorAutoClose: false,
    },
  };
  const host = makeHost(scene, rv);
  const st = makeYardState(true);
  const rState = { tenant: { activity: 'chatting_yard' } } as unknown as GameState['rooms'][number];

  for (let i = 0; i < 400; i++) updateTenantRoamStep(host, rv, 0, rState, st, 0.05);

  assert.equal(rv.tenantRoam?.mode, 'hangout');
  assert.equal(walking(), false);
  assert.ok(Math.abs(rig.group.position.x - 12.4) < 0.05, `x=${rig.group.position.x}`);
  assert.ok(Math.abs(rig.group.position.z - 4.45) < 0.05, `z=${rig.group.position.z}`);
});


test('F6-13/15: penghuni menghadap teman di dekatnya dan tidak mengulang gestur berturut-turut', () => {
  const scene = new THREE.Scene();
  const gestures: string[] = [];
  const first = fakeRig(0, 0, 0).rig;
  first.playGesture = (gesture) => { gestures.push(gesture); };
  const second = fakeRig(2, 0, 0).rig;
  const rv: TenantRoamRoomVisual = {
    floor: 1, block: 'A', centerX: 0, baseY: 0, door: {targetAngle: 0}, tenantRig: first,
    tenantRoam: {mode: 'hangout', waypoints: [], wpIdx: 0, timer: 60, faceYaw: 0, doorAutoClose: false, gestureCooldown: 0},
  };
  const other: TenantRoamRoomVisual = {...rv, tenantRig: second, tenantRoam: {...rv.tenantRoam!}};
  const host = {...makeHost(scene, rv), rooms: [rv, other]};
  const st = {...makeYardState(false), day: 1};
  const room = {tenant: {activity: 'chatting_yard'}} as GameState['rooms'][number];
  updateTenantRoamStep(host, rv, 0, room, st, 0.25);
  assert.ok(Math.abs(first.group.rotation.y - Math.PI / 2) < 0.01);
  rv.tenantRoam!.gestureCooldown = 0;
  updateTenantRoamStep(host, rv, 0, room, st, 0.25);
  assert.equal(gestures.length, 2);
  assert.notEqual(gestures[0], gestures[1]);
  // Lantai lain bukan peer walau koordinat horizontal berdekatan.
  second.group.position.y = 3.28;
  updateTenantRoamStep(host, rv, 0, room, st, 0.25);
  assert.equal(first.group.rotation.y, 0);
});
