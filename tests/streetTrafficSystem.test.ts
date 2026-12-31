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
import { computeStreetCrowdLevels } from '../src/world/streetCrowdSchedule.ts';
import { MARKET_TRAFFIC_PROFILE, STREET_TRAFFIC_PROFILE } from '../src/world/roadTraffic.ts';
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
  state.timeOfDay = 17.5;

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

test('F6-01: kendaraan aktif yang terparkir muncul kembali & kendaraan nonaktif tetap terparkir', () => {
  const active = makeVehicle({ dir: 1, laneZ: 9.45 });
  const inactive = makeVehicle({ dir: 1, laneZ: 9.45 });
  active.group.position.set(-400, 0, 9.45);
  inactive.group.position.set(-400, 0, 9.45);
  active.group.visible = false;
  inactive.group.visible = false;
  const ctx: TrafficUpdateContext = {
    vehicles: [active, inactive],
    activeOjolScooter: null,
    ojolHonkCooldown: 0,
    makeOmelanSprite: () => new THREE.Sprite(),
    onTrafficHonk: null,
  };

  // Keramaian 0.5 → satu dari dua kendaraan searah masih aktif (indeks 0).
  updateTrafficSystem(ctx, 0.1, new THREE.Vector3(0, 0, 0), 0.5);

  assert.equal(active.group.visible, true, 'kendaraan aktif masuk lagi dari ujung jalan');
  assert.ok(active.group.position.x < -70, 'posisi awal dari ujung jalan yang jauh');
  assert.equal(inactive.group.visible, false, 'kendaraan nonaktif tetap terparkir');
});

test('F6-02: batas kendaraan preset grafis Hemat membatasi keramaian kedua arah lajur', () => {
  const forwardA = makeVehicle({ dir: 1, laneZ: 9.45 });
  const forwardB = makeVehicle({ dir: 1, laneZ: 9.45 });
  const backwardA = makeVehicle({ dir: -1, laneZ: 12.95 });
  const backwardB = makeVehicle({ dir: -1, laneZ: 12.95 });
  forwardA.group.position.set(47.9, 0, 9.45);
  forwardB.group.position.set(47.9, 0, 9.45);
  backwardA.group.position.set(-47.9, 0, 12.95);
  backwardB.group.position.set(-47.9, 0, 12.95);
  const ctx: TrafficUpdateContext = {
    vehicles: [forwardA, forwardB, backwardA, backwardB],
    activeOjolScooter: null,
    ojolHonkCooldown: 0,
    makeOmelanSprite: () => new THREE.Sprite(),
    onTrafficHonk: null,
  };

  // Preset Hemat: maksimal 2 kendaraan → satu kendaraan per arah lajur.
  updateTrafficSystem(ctx, 0.1, new THREE.Vector3(0, 0, 0), 1, 1, 2);

  assert.equal(forwardA.group.visible, true);
  assert.ok(forwardA.group.position.x <= -78, 'kendaraan aktif arah +x berputar ke ujung jauh');
  assert.equal(forwardB.group.visible, false, 'kendaraan kedua arah +x melebihi batas preset');
  assert.equal(backwardA.group.visible, true);
  assert.ok(backwardA.group.position.x >= 78, 'kendaraan aktif arah -x berputar ke ujung jauh');
  assert.equal(backwardB.group.visible, false, 'kendaraan kedua arah -x melebihi batas preset');
});

test('F6-02: batas NPC preset grafis Hemat menahan jumlah pejalan kaki', () => {
  const makeWalker = (id: string, x: number): StreetWalkerEntity => {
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
      pecelPhase: 'walk',
      pecelTimer: 0,
      pecelCooldown: 0,
      kresekMesh: new THREE.Object3D(),
      umbrellaColor: 0x0ea5e9,
    };
  };
  const w0 = makeWalker('w0', 28.4);
  const w1 = makeWalker('w1', 28.4);
  const state = createInitialState();
  state.timeOfDay = 12;

  // Dua pejalan kaki di ujung trotoar, tetapi preset Hemat hanya mengizinkan 1 NPC.
  updateStreetWalkersSystem(
    {
      walkers: [w0, w1],
      talkingStreetNpcId: null,
      animFrameParity: 0,
      buDewiPresent: false,
      rotateStreetWalker: () => {},
    },
    0.1,
    state,
    new THREE.Vector3(0, 0, 0),
    1,
    1
  );

  assert.equal(w0.rig.group.visible, true, 'slot aktif tetap berjalan & berputar normal');
  assert.equal(w0.rig.group.position.x, -28);
  assert.equal(w1.rig.group.visible, false, 'slot di atas batas preset Hemat diparkir');
});

test('F6-02: pergantian preset dengan kendaraan masih melintas tidak melampaui cap Hemat', () => {
  const vehicles = Array.from({ length: 6 }, (_, i) => {
    const v = makeVehicle({ dir: i < 3 ? 1 : -1, laneZ: i < 3 ? 9.45 : 12.95 });
    v.group.position.set([-24, -6, 14, 26, 8, -12][i], 0, v.laneZ);
    v.group.visible = i < 2; // state setelah setGraphicsPreset('hemat')
    return v;
  });
  const ctx: TrafficUpdateContext = { vehicles, activeOjolScooter: null, ojolHonkCooldown: 0, makeOmelanSprite: () => new THREE.Sprite() };
  updateTrafficSystem(ctx, 0.016, new THREE.Vector3(), 1, 1, 2);
  assert.equal(vehicles.filter(v => v.group.visible).length, 2);
  vehicles[1].group.position.x = 49; // keluar layar, slot tersedia
  updateTrafficSystem(ctx, 0.1, new THREE.Vector3(), 1, 1, 2);
  updateTrafficSystem(ctx, 0.1, new THREE.Vector3(), 1, 1, 2);
  assert.equal(vehicles.filter(v => v.group.visible).length, 2);
  assert.ok(vehicles[3].group.visible, 'lajur sebaliknya mendapat slot ketika tersedia');
});

test('kendaraan Pasar RT 04 mengikuti aturan KosKita: rem + omelan, zebra cross, & putar di ujung pasar', () => {
  // 1) Rem mendadak + balon omelan saat Juragan berdiri di lajur pasar (z = 9.65).
  const braking = makeVehicle({ dir: 1, laneZ: 9.65, baseSpeed: 5, currentSpeed: 5 });
  braking.group.position.set(0, 0, 9.65);
  const ctx: TrafficUpdateContext = {
    vehicles: [braking],
    activeOjolScooter: null,
    ojolHonkCooldown: 0,
    makeOmelanSprite: () => new THREE.Sprite(),
    onTrafficHonk: null,
  };
  updateTrafficSystem(ctx, 0.25, { x: 3.0, z: 9.65 }, 1, 1, Number.POSITIVE_INFINITY, MARKET_TRAFFIC_PROFILE);
  assert.ok(braking.currentSpeed < 5, 'mobil pasar mengerem untuk Juragan di lajurnya');
  assert.ok(braking.omelanSprite !== null, 'balon omelan supir muncul seperti di jalan kos');

  // 2) Berhenti ramah sebelum zebra cross pasar saat Juragan menyeberang di x = 0.
  const zebra = makeVehicle({ dir: 1, laneZ: 9.65, baseSpeed: 5, currentSpeed: 5, halfLen: 2.25 });
  zebra.group.position.set(-6.5, 0, 9.65);
  const zebraCtx: TrafficUpdateContext = {
    vehicles: [zebra],
    activeOjolScooter: null,
    ojolHonkCooldown: 0,
    makeOmelanSprite: () => new THREE.Sprite(),
    onTrafficHonk: null,
  };
  for (let i = 0; i < 40; i++) {
    updateTrafficSystem(zebraCtx, 0.05, { x: 0, z: 11 }, 1, 1, Number.POSITIVE_INFINITY, MARKET_TRAFFIC_PROFILE);
  }
  assert.ok(zebra.currentSpeed < 0.85, `mobil pasar harus melambat/berhenti di zebra cross, aktual=${zebra.currentSpeed}`);
  assert.ok(zebra.group.position.x < 0, 'mobil pasar tidak menabrak Juragan di zebra cross');

  // 3) Kendaraan pasar berputar di ujung jalan pasar (±32), bukan batas jalan kos (±48).
  const wrap = makeVehicle({ dir: 1, laneZ: 9.65, baseSpeed: 5, currentSpeed: 5 });
  wrap.group.position.set(31.9, 0, 9.65);
  const wrapCtx: TrafficUpdateContext = {
    vehicles: [wrap],
    activeOjolScooter: null,
    ojolHonkCooldown: 0,
    makeOmelanSprite: () => new THREE.Sprite(),
    onTrafficHonk: null,
  };
  updateTrafficSystem(wrapCtx, 0.1, { x: 0, z: 0 }, 1, 1, Number.POSITIVE_INFINITY, MARKET_TRAFFIC_PROFILE);
  assert.equal(wrap.group.position.x, -32);
});

test('roda Cozy mengikuti jarak tempuh dan berhenti ketika kendaraan diam', () => {
  for (const dir of [1, -1] as const) {
    for (const radius of [0.258, 0.382]) {
      const wheel = new THREE.Object3D();
      wheel.userData.radiansPerMeter = 1 / radius;
      const v = makeVehicle({ wheels: [wheel], dir });
      const ctx: TrafficUpdateContext = {
        vehicles: [v], activeOjolScooter: null, ojolHonkCooldown: 0,
        makeOmelanSprite: () => new THREE.Sprite(), onTrafficHonk: null,
      };
      updateTrafficSystem(ctx, 0.1, { x: 32, z: 0 });
      const angle = wheel.rotation.z;
      assert.ok(Math.abs(angle + Math.abs(v.group.position.x) / radius) < 1e-8);
      v.currentSpeed = 0;
      updateTrafficSystem(ctx, 0.1, { x: v.group.position.x + dir * 3, z: v.laneZ });
      assert.equal(wheel.rotation.z, angle);
    }
  }
});

test('dua kendaraan Kos dan Pasar makin jarang melintas hingga jalan kosong malam hari', () => {
  for (const road of [STREET_TRAFFIC_PROFILE, MARKET_TRAFFIC_PROFILE]) {
    const vehicles = [makeVehicle(), makeVehicle({ dir: -1 })];
    const ctx: TrafficUpdateContext = {
      initialPlacement: true, vehicles, activeOjolScooter: null, ojolHonkCooldown: 0,
      makeOmelanSprite: () => new THREE.Sprite(),
    };
    const step = (hour: number) => updateTrafficSystem(
      ctx, 0.1, { x: 0, z: -50 }, computeStreetCrowdLevels(hour).trafficDensity, 1, 2, road
    );
    step(17);
    step(18);
    assert.ok(vehicles.every(v => v.group.visible), 'selesaikan perjalanan saat kepadatan turun');
    for (const hour of [18, 19, 20, 21]) {
      for (const v of vehicles) if (v.group.visible) v.group.position.x = road.wrapX * v.dir;
      step(hour);
      assert.ok(vehicles.every(v => !v.group.visible && v.currentSpeed === 0));
      let ticks = 0;
      while (!vehicles[0].group.visible && ticks < 210) {
        step(hour);
        ticks++;
      }
      assert.ok(ticks > (hour - 18) * 50 && ticks < (hour - 17) * 50);
      assert.equal(vehicles[1].group.visible, false);
    }
    vehicles[0].group.position.x = road.wrapX;
    for (let i = 0; i < 400; i++) step(22);
    assert.ok(vehicles.every(v => !v.group.visible));
    step(8);
    assert.ok(vehicles.every(v => v.group.visible));
    ctx.initialPlacement = true;
    step(0);
    assert.ok(vehicles.every(v => !v.group.visible && Math.abs(v.group.position.x) === road.parkedX));
  }
});
