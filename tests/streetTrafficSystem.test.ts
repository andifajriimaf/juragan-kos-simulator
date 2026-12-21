import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  updateStreetWalkersSystem,
  updateTrafficSystem,
  type StreetWalkerEntity,
  type TrafficUpdateContext,
  type TrafficVehicleEntity,
} from '../src/world/streetTrafficSystem.ts';
import { createInitialState } from '../src/game/save/saveState.ts';

function makeVehicle(overrides: Partial<TrafficVehicleEntity> = {}): TrafficVehicleEntity {
  const group = new THREE.Group();
  group.position.set(0, 0, 12.1);
  return {
    group,
    wheels: [],
    dir: 1,
    baseSpeed: 6,
    currentSpeed: 6,
    laneZ: 12.1,
    halfLen: 1.9,
    kind: 'car',
    omelanSprite: null,
    omelanTimer: 0,
    lastOmelanIdx: -1,
    ...overrides,
  };
}

test('traffic vehicle advances along road and rotates wheels when clear', () => {
  const wheel = new THREE.Object3D();
  const v = makeVehicle({ wheels: [wheel], dir: 1, baseSpeed: 5, currentSpeed: 5 });
  const ctx: TrafficUpdateContext = {
    vehicles: [v],
    activeOjolScooter: null,
    ojolHonkCooldown: 0,
    makeOmelanSprite: () => new THREE.Sprite(),
    onTrafficHonk: null,
  };

  updateTrafficSystem(ctx, 0.5, new THREE.Vector3(0, 0, 0));
  assert.ok(v.group.position.x > 2, 'vehicle should move forward in +x direction');
  assert.ok(wheel.rotation.z !== 0, 'wheel should spin while moving');
});

test('traffic vehicle brakes and shows omelan when player stands directly in its lane ahead', () => {
  const v = makeVehicle({ dir: 1, baseSpeed: 6, currentSpeed: 6, laneZ: 12.1 });
  v.group.position.set(0, 0, 12.1);
  const ctx: TrafficUpdateContext = {
    vehicles: [v],
    activeOjolScooter: null,
    ojolHonkCooldown: 0,
    makeOmelanSprite: () => new THREE.Sprite(),
    onTrafficHonk: null,
  };

  updateTrafficSystem(ctx, 0.25, new THREE.Vector3(3.0, 0, 12.1));
  assert.ok(v.currentSpeed < 6, 'vehicle should brake for player in lane');
  assert.ok(v.omelanSprite !== null, 'omelan speech bubble should appear');
});

test('traffic vehicle honks and arms cooldown when Ojol scooter blocks its lane', () => {
  const v = makeVehicle({ dir: 1, baseSpeed: 6, currentSpeed: 0.1, laneZ: 12.1, kind: 'car' });
  v.group.position.set(0, 0, 12.1);
  const ojolScooter = new THREE.Group();
  ojolScooter.position.set(3.2, 0, 12.1);
  const honks: string[] = [];
  const ctx: TrafficUpdateContext = {
    vehicles: [v],
    activeOjolScooter: ojolScooter,
    ojolHonkCooldown: 0,
    makeOmelanSprite: () => new THREE.Sprite(),
    onTrafficHonk: (kind) => honks.push(kind),
  };

  const nextCooldown = updateTrafficSystem(ctx, 0.2, new THREE.Vector3(0, 0, 6.0));
  assert.equal(honks.length, 1);
  assert.equal(honks[0], 'car');
  assert.ok(nextCooldown > 0, 'honk cooldown should be armed');
  assert.ok(v.omelanSprite !== null, 'ojol block omelan should appear');
});

test('traffic vehicle wraps around at road boundary', () => {
  const v = makeVehicle({ dir: 1, baseSpeed: 10, currentSpeed: 10 });
  v.group.position.set(47.5, 0, 12.1);
  const ctx: TrafficUpdateContext = {
    vehicles: [v],
    activeOjolScooter: null,
    ojolHonkCooldown: 0,
    makeOmelanSprite: () => new THREE.Sprite(),
    onTrafficHonk: null,
  };

  updateTrafficSystem(ctx, 0.2, new THREE.Vector3(0, 0, 0));
  assert.ok(v.group.position.x <= -78, 'vehicle should wrap to <= -78 after passing +48');
});

test('street walker leaving warung frees the slot for a later walker in the same frame', () => {
  const makeWalker = (id: string, x: number, phase: StreetWalkerEntity['pecelPhase'], timer = 0): StreetWalkerEntity => {
    const group = new THREE.Group();
    group.position.set(x, 0.12, 16.0);
    return {
      id,
      rig: {
        group,
        setWalking: () => {},
        update: () => {},
      } as unknown as StreetWalkerEntity['rig'],
      dir: 1,
      speed: 1.5,
      laneZ: 16.0,
      zOffset: 0,
      spawnT: 1,
      pecelPhase: phase,
      pecelTimer: timer,
      pecelCooldown: 0,
      kresekMesh: new THREE.Object3D(),
      umbrellaColor: 0x0ea5e9,
    };
  };

  const leaving = makeWalker('w1', 4.7, 'waiting', 3.15);
  const passing = makeWalker('w2', 5.1, 'walk', 0);
  const state = createInitialState();
  state.timeOfDay = 19;

  updateStreetWalkersSystem(
    {
      walkers: [leaving, passing],
      talkingStreetNpcId: null,
      animFrameParity: 0,
      buDewiPresent: true,
      rotateStreetWalker: () => {},
    },
    0.1,
    state,
    new THREE.Vector3(0, 0, 0)
  );

  assert.equal(leaving.pecelPhase, 'from_warung');
  assert.equal(passing.pecelPhase, 'to_warung');
});

test('pejalan kaki tidak mampir beli di Warung Bu Dewi sebelum Bu Dewi sampai di warung', () => {
  const makeWalker = (id: string, x: number, phase: StreetWalkerEntity['pecelPhase']): StreetWalkerEntity => {
    const group = new THREE.Group();
    group.position.set(x, 0.12, 16.0);
    const kresek = new THREE.Object3D();
    kresek.visible = false;
    return {
      id,
      rig: {
        group,
        setWalking: () => {},
        update: () => {},
      } as unknown as StreetWalkerEntity['rig'],
      dir: 1,
      speed: 1.5,
      laneZ: 16.0,
      zOffset: 0,
      spawnT: 1,
      pecelPhase: phase,
      pecelTimer: 0,
      pecelCooldown: 0,
      kresekMesh: kresek,
      umbrellaColor: 0x0ea5e9,
    };
  };

  const passing = makeWalker('w1', 4.7, 'walk');
  const approaching = makeWalker('w2', 4.7, 'to_warung');
  approaching.rig.group.position.z = 17.1; // sudah setengah jalan menuju tenda warung
  const state = createInitialState();
  state.timeOfDay = 17.05; // jam buka, tapi Bu Dewi masih berjalan ke warung

  updateStreetWalkersSystem(
    {
      walkers: [passing, approaching],
      talkingStreetNpcId: null,
      animFrameParity: 0,
      buDewiPresent: false,
      rotateStreetWalker: () => {},
    },
    0.1,
    state,
    new THREE.Vector3(0, 0, 0)
  );

  assert.equal(passing.pecelPhase, 'walk');
  assert.equal(approaching.pecelPhase, 'from_warung');
  assert.equal(passing.kresekMesh.visible, false);
  assert.equal(approaching.kresekMesh.visible, false);
});
