import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import {
  activeActorCount,
  approachStreetCrowdLevelsInto,
  computeStreetCrowdLevels,
  computeStreetCrowdLevelsInto,
  isPedestrianNight,
  STREET_CROWD_BLEND_RATE,
  STREET_MIN_ACTORS,
  type StreetCrowdLevels,
} from '../src/world/streetCrowdSchedule.ts';
import { GRAPHICS_PRESETS } from '../src/game/core/graphicsPreset.ts';
import { computeKosLiveliness } from '../src/world/kosLiveliness.ts';
import { WorldAtmosphereFx } from '../src/world/atmosphereFx.ts';
import { syncGardenButterflyLiveliness, type ButterflyRef } from '../src/world/gardenLifeSystem.ts';
import {
  updateStreetWalkersSystem,
  updateTrafficSystem,
  type StreetWalkerEntity,
  type TrafficUpdateContext,
  type TrafficVehicleEntity,
} from '../src/world/streetTrafficSystem.ts';
import { createInitialState } from '../src/game/save/saveState.ts';

const ROOT = resolve('.');

test('keramaian jalan: ramai saat jam berangkat/pulang kerja, lengang dini hari', () => {
  const rushMorning = computeStreetCrowdLevels(7.5);
  const rushEvening = computeStreetCrowdLevels(17.0);
  const midday = computeStreetCrowdLevels(12);
  const night = computeStreetCrowdLevels(1.5);

  assert.equal(rushMorning.phase, 'morning_rush');
  assert.equal(rushEvening.phase, 'evening_rush');
  assert.equal(midday.phase, 'midday');
  assert.equal(night.phase, 'late_night');

  assert.equal(rushMorning.pedestrianDensity, 0.75);
  assert.ok(rushEvening.pedestrianDensity < midday.pedestrianDensity);
  assert.ok(rushEvening.trafficDensity < 1 && rushEvening.trafficDensity > midday.trafficDensity);
  assert.equal(rushMorning.trafficDensity, 1);
  assert.ok(midday.pedestrianDensity < rushMorning.pedestrianDensity);
  assert.ok(night.pedestrianDensity < midday.pedestrianDensity);
  assert.ok(night.trafficDensity < midday.trafficDensity);
  // Jalan lengang → kendaraan yang lewat melaju lebih kencang daripada saat macet.
  assert.ok(night.trafficSpeedMultiplier > rushMorning.trafficSpeedMultiplier);
});

test('hujan mengurangi keramaian jalan tetapi trotoar tetap aktif siang hari', () => {
  const dry = computeStreetCrowdLevels(12, false);
  const wet = computeStreetCrowdLevels(12, true);
  assert.ok(wet.pedestrianDensity < dry.pedestrianDensity);
  assert.ok(wet.trafficDensity < dry.trafficDensity);
  assert.ok(wet.pedestrianDensity > 0);
  assert.ok(activeActorCount(4, wet.pedestrianDensity) >= STREET_MIN_ACTORS);
});

test('malam makin larut: trotoar kosong dan kendaraan makin sepi', () => {
  const hours = [19, 20.5, 22, 23.5];
  const levels = hours.map((h) => computeStreetCrowdLevels(h));
  assert.deepEqual(
    levels.map((l) => l.phase),
    ['evening', 'evening', 'late_night', 'late_night']
  );
  for (let i = 1; i < levels.length; i++) {
    assert.ok(levels[i].trafficDensity < levels[i - 1].trafficDensity, 'kepadatan kendaraan turun bertahap');
    assert.equal(levels[i].pedestrianDensity, 0);
    assert.ok(levels[i].trafficSpeedMultiplier > levels[i - 1].trafficSpeedMultiplier, 'jalan makin lengang → laju naik');
  }

  const makeVehicle = (i: number): TrafficVehicleEntity => {
    const group = new THREE.Group();
    const forward = i < 3;
    const laneZ = forward ? 9.45 : 12.95;
    group.position.set(forward ? -400 : 400, 0, laneZ);
    group.visible = false;
    return {
      group,
      wheels: [],
      dir: forward ? 1 : -1,
      baseSpeed: 5,
      currentSpeed: 0,
      laneZ,
      halfLen: 2.25,
      kind: 'car',
      omelanSprite: null,
      omelanTimer: 0,
      lastOmelanIdx: -1,
    };
  };
  const activeVehiclesAt = (hour: number, maxVehicles: number): number => {
    const vehicles = Array.from({ length: 6 }, (_, i) => makeVehicle(i));
    const ctx: TrafficUpdateContext = {
      vehicles,
      activeOjolScooter: null,
      ojolHonkCooldown: 0,
      makeOmelanSprite: () => new THREE.Sprite(),
      onTrafficHonk: null,
    };
    const density = computeStreetCrowdLevels(hour).trafficDensity;
    updateTrafficSystem(ctx, 0.1, new THREE.Vector3(0, 0, 0), density, 1, maxVehicles);
    return vehicles.filter((v) => v.group.visible).length;
  };

  // Preset Standar (maks 4 kendaraan): 3 → 2 → 1 → 0 sepanjang malam.
  assert.deepEqual(
    hours.map((h) => activeVehiclesAt(h, 4)),
    [3, 2, 1, 0]
  );
  // Preset Hemat (maks 2 kendaraan) juga ikut menyusut, bukan tertahan di 2 terus.
  assert.deepEqual(
    hours.map((h) => activeVehiclesAt(h, 2)),
    [2, 2, 1, 0]
  );
});

test('activeActorCount bisa mengizinkan 0 aktor untuk jalan raya yang benar-benar lengang', () => {
  assert.equal(activeActorCount(6, 0.02, Number.POSITIVE_INFINITY, 0), 0);
  assert.equal(activeActorCount(6, 1, 2, 0), 2);
  assert.equal(activeActorCount(6, 0.5, Number.POSITIVE_INFINITY, 1), 3);
});

test('computeStreetCrowdLevelsInto mengisi objek yang ada tanpa membuat objek baru', () => {
  const target: StreetCrowdLevels = {
    phase: 'midday',
    pedestrianDensity: 1,
    trafficDensity: 1,
    trafficSpeedMultiplier: 1,
  };
  const filled = computeStreetCrowdLevelsInto(target, 17.5, true);
  assert.equal(filled, target, 'mengembalikan objek yang sama (tanpa alokasi)');
  assert.equal(target.phase, 'evening_rush');
  assert.ok(target.pedestrianDensity < 1, 'hujan sore mengurangi keramaian');

  const result = computeStreetCrowdLevels(Number.NaN);
  assert.equal(result.phase, 'midday', 'jam tidak valid jatuh ke siang');
  // Nilai non-finite tidak menghasilkan NaN di tingkat keramaian.
  assert.ok(Number.isFinite(result.pedestrianDensity));
  assert.ok(Number.isFinite(result.trafficSpeedMultiplier));
});

test('activeActorCount menyisakan satu aktor hanya saat aktif & tunduk pada batas atas', () => {
  assert.equal(activeActorCount(4, 1), 4);
  assert.equal(activeActorCount(4, 0), 0);
  assert.equal(activeActorCount(4, 0.01), STREET_MIN_ACTORS);
  assert.equal(activeActorCount(4, 2), 4, 'keramaian > 1 tetap ditahan di jumlah slot');
  assert.equal(activeActorCount(0, 1), 0);
  assert.equal(activeActorCount(6, 0.5), 3);
  assert.equal(activeActorCount(6, Number.NaN), 6);
  // Batas preset grafis (mis. Hemat) menahan jumlah aktor walau keramaian penuh.
  assert.equal(activeActorCount(4, 1, 2), 2);
  assert.equal(activeActorCount(4, 0.25, 2), 1);
  assert.equal(activeActorCount(4, 1, 0), 0);
  assert.equal(activeActorCount(4, 1, Number.NaN), 4, 'batas tidak valid diabaikan');
});

test('F6-11: kepadatan kendaraan & NPC berpindah halus saat jam atau cuaca berubah', () => {
  const current: StreetCrowdLevels = {
    phase: 'midday',
    pedestrianDensity: 0.5,
    trafficDensity: 0.5,
    trafficSpeedMultiplier: 1,
  };
  const target = computeStreetCrowdLevels(7.5, false); // morning rush: 0.75 / 1 / 0.9
  assert.ok(STREET_CROWD_BLEND_RATE > 0);

  // Satu frame tidak boleh melompat langsung ke target.
  approachStreetCrowdLevelsInto(current, target, 0.016);
  assert.ok(current.pedestrianDensity > 0.5 && current.pedestrianDensity < 0.6);
  assert.ok(current.trafficSpeedMultiplier < 1 && current.trafficSpeedMultiplier > 0.9);

  // Setelah beberapa detik, kepadatan mendekati target dengan halus.
  for (let i = 0; i < 600; i++) approachStreetCrowdLevelsInto(current, target, 1 / 60);
  assert.ok(Math.abs(current.pedestrianDensity - target.pedestrianDensity) < 1e-6);
  assert.ok(Math.abs(current.trafficDensity - target.trafficDensity) < 1e-6);
  assert.ok(Math.abs(current.trafficSpeedMultiplier - target.trafficSpeedMultiplier) < 1e-6);
  assert.equal(current.phase, target.phase);

  // dt tidak valid & nilai rusak tetap aman tanpa NaN.
  const broken: StreetCrowdLevels = {
    phase: 'midday',
    pedestrianDensity: Number.NaN,
    trafficDensity: 0.4,
    trafficSpeedMultiplier: Number.NaN,
  };
  approachStreetCrowdLevelsInto(broken, target, 0.016);
  assert.ok(Number.isFinite(broken.pedestrianDensity));
  assert.ok(Number.isFinite(broken.trafficSpeedMultiplier));
  const before = broken.trafficDensity;
  approachStreetCrowdLevelsInto(broken, target, 0);
  assert.equal(broken.trafficDensity, before);
});

test('pejalan kaki diparkir di luar layar saat jalan sepi dan masuk lagi dari ujung trotoar', () => {
  const makeWalker = (id: string, x: number, dir: 1 | -1): StreetWalkerEntity => {
    const group = new THREE.Group();
    group.position.set(x, 0.12, 16.0);
    return {
      id,
      rig: {
        group,
        setWalking: () => {},
        update: () => {},
      } as unknown as StreetWalkerEntity['rig'],
      dir,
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
  const ctx = {
    walkers: [makeWalker('w1', 28.4, 1), makeWalker('w2', -28.4, -1)],
    talkingStreetNpcId: null,
    animFrameParity: 0,
    buDewiPresent: false,
    rotateStreetWalker: () => {},
  };
  const state = createInitialState();
  state.timeOfDay = 17; // sore: hanya satu warga yang aktif

  // Slot ke-2 melewati batas trotoar → diparkir di luar layar, bukan berbalik lagi.
  updateStreetWalkersSystem(ctx, 0.1, state, new THREE.Vector3(0, 0, 0), 0.25);
  assert.equal(ctx.walkers[0].rig.group.visible, true);
  assert.equal(ctx.walkers[1].rig.group.visible, false);

  const player = new THREE.Vector3();
  const first = ctx.walkers[0];
  const late = makeWalker('late', -29, 1);
  late.rig.group.visible = false;
  const loading = { ...ctx, walkers: [late, first] };
  updateStreetWalkersSystem(loading, 0.1, state, player, 0.25);
  assert.equal(late.rig.group.visible, false, 'model yang baru siap tidak menambah warga di atas batas sore');
  state.timeOfDay = 18;
  const levels = computeStreetCrowdLevels(17);
  approachStreetCrowdLevelsInto(levels, computeStreetCrowdLevels(18), 1 / 60);
  assert.equal(levels.pedestrianDensity, 0);
  updateStreetWalkersSystem(ctx, 0.1, state, player, levels.pedestrianDensity);
  assert.ok(first.rig.group.visible, 'warga terakhir masih boleh menyelesaikan lintasan');
  first.rig.group.position.x = 28;
  updateStreetWalkersSystem(ctx, 0.1, state, player, levels.pedestrianDensity);
  assert.equal(first.rig.group.visible, false, 'tidak berputar lagi setelah pukul 18');

  // Simulasikan lompatan waktu dengan kepadatan lama dan pembeli yang belum pulang.
  first.rig.group.visible = true;
  first.pecelPhase = 'waiting';
  first.kresekMesh.visible = true;
  state.timeOfDay = 19;
  updateStreetWalkersSystem({ ...ctx, talkingStreetNpcId: first.id }, 0.1, state, player, 1);
  assert.ok(first.rig.group.visible, 'dialog yang sedang berlangsung tetap aman');
  updateStreetWalkersSystem(ctx, 0.1, state, player, 1);
  assert.ok(ctx.walkers.every(w => !w.rig.group.visible));
  assert.equal(first.pecelPhase, 'walk');
  assert.equal(first.kresekMesh.visible, false);
  state.timeOfDay = 1.5;
  updateStreetWalkersSystem(ctx, 0.1, state, player, 1);
  assert.ok(ctx.walkers.every(w => !w.rig.group.visible));

  // Jalan kembali ramai → warga yang diparkir masuk dari ujung trotoar.
  state.timeOfDay = 7;
  updateStreetWalkersSystem(ctx, 0.1, state, player, computeStreetCrowdLevels(7).pedestrianDensity);
  assert.equal(ctx.walkers[1].rig.group.visible, true);
  assert.ok(ctx.walkers[1].rig.group.position.x > 28, 'masuk dari ujung trotoar, bukan muncul di tengah');
  assert.equal(ctx.walkers[1].spawnT < 1, true);
});

test('liveliness kos: makin terisi & makin berkembang, halaman makin hidup', () => {
  const sepi = computeKosLiveliness({
    totalRooms: 6,
    occupiedRooms: 0,
    hasGarden: false,
    hasSecondFloor: false,
    hasBlockB: false,
    hasSideBusiness: false,
  });
  const penuh = computeKosLiveliness({
    totalRooms: 6,
    occupiedRooms: 6,
    hasGarden: true,
    hasSecondFloor: true,
    hasBlockB: true,
    hasSideBusiness: true,
  });
  const setengah = computeKosLiveliness({
    totalRooms: 6,
    occupiedRooms: 3,
    hasGarden: false,
    hasSecondFloor: false,
    hasBlockB: false,
    hasSideBusiness: false,
  });

  assert.ok(sepi.nightLifeScale > 0, 'kos kosong tetap punya sedikit suasana');
  assert.ok(penuh.nightLifeScale > setengah.nightLifeScale);
  assert.ok(setengah.nightLifeScale > sepi.nightLifeScale);
  assert.equal(penuh.nightLifeScale, 1, 'skala ditahan maksimal 1');
  assert.equal(sepi.gardenLifeScale, 0, 'tanpa taman/kolam tidak ada kupu-kupu');
  assert.ok(penuh.gardenLifeScale > 0);
  // Data rusak tidak menghasilkan NaN.
  const rusak = computeKosLiveliness({
    totalRooms: Number.NaN,
    occupiedRooms: 99,
    hasGarden: true,
    hasSecondFloor: false,
    hasBlockB: false,
    hasSideBusiness: false,
  });
  assert.ok(Number.isFinite(rusak.nightLifeScale) && Number.isFinite(rusak.gardenLifeScale));
});

test('WorldAtmosphereFx.setLiveliness menskala pool kunang-kunang & burung tanpa objek baru', () => {
  const scene = new THREE.Scene();
  const fx = new WorldAtmosphereFx(scene);
  const childCount = scene.children.length;
  const fireflyBase = fx.getActiveFireflyCount();
  const birdBase = fx.getActiveBirdCount();

  fx.setLiveliness(0);
  assert.ok(fx.getActiveFireflyCount() < fireflyBase);
  assert.ok(fx.getActiveBirdCount() < birdBase);

  fx.setLiveliness(1);
  assert.ok(fx.getActiveFireflyCount() > fireflyBase);
  assert.ok(fx.getActiveBirdCount() > birdBase);
  assert.equal(scene.children.length, childCount, 'tidak boleh menambah objek ke scene');

  // Nilai aneh tetap aman dan tidak keluar dari batas pool.
  fx.setLiveliness(Number.NaN);
  const odd = fx.getActiveFireflyCount();
  assert.ok(odd >= 12 && odd <= 20, `jumlah kunang-kunang harus tetap di dalam pool, aktual=${odd}`);

  fx.dispose();
  assert.equal(scene.children.length, 0);
});

test('syncGardenButterflyLiveliness hanya menulis visibilitas saat skala berubah', () => {
  const makeButterfly = (): ButterflyRef => ({
    group: new THREE.Object3D(),
    wingL: new THREE.Mesh(),
    wingR: new THREE.Mesh(),
    centerX: 0,
    centerZ: 0,
    radius: 0.6,
    speed: 1,
    phase: 0,
  });
  const butterflies = [makeButterfly(), makeButterfly(), makeButterfly(), makeButterfly()];
  const first = syncGardenButterflyLiveliness(butterflies, 1, -1);
  assert.equal(first, 1);
  assert.deepEqual(
    butterflies.map((b) => b.group.visible),
    [true, true, true, true]
  );
  // Skala turun → hanya sebagian kupu-kupu yang tampil.
  syncGardenButterflyLiveliness(butterflies, 0.25, first);
  assert.deepEqual(
    butterflies.map((b) => b.group.visible),
    [true, false, false, false]
  );
  // Perubahan kecil di bawah ambang cache tidak menulis ulang apa pun.
  const cached = syncGardenButterflyLiveliness(butterflies, 0.26, 0.25);
  assert.equal(cached, 0.25);
});

test('KosWorld & WeatherSkySystem menyambungkan bulan, bintang, keramaian, & liveliness', () => {
  const kosWorldSrc = readFileSync(resolve(ROOT, 'src/world/KosWorld.ts'), 'utf8');
  assert.ok(kosWorldSrc.includes('moonDir: { value: new THREE.Vector3('));
  assert.ok(kosWorldSrc.includes('starTwist: { value: new THREE.Vector2('));
  assert.ok(kosWorldSrc.includes('uniform vec3 moonDir;') && kosWorldSrc.includes('uniform vec2 starTwist;'));
  assert.ok(kosWorldSrc.includes('computeStreetCrowdLevelsInto(this.streetCrowdTargets'));
  assert.ok(kosWorldSrc.includes('approachStreetCrowdLevelsInto(this.streetCrowdLevels, this.streetCrowdTargets'));
  assert.ok(kosWorldSrc.includes('this.streetCrowdLevels.pedestrianDensity'));
  assert.ok(kosWorldSrc.includes('this.streetCrowdLevels.trafficDensity'));
  assert.ok(
    kosWorldSrc.includes('GRAPHICS_PRESETS[this.graphicsPreset].maxStreetWalkers'),
    'keramaian pejalan kaki wajib dibatasi preset grafis'
  );
  assert.ok(
    kosWorldSrc.includes('GRAPHICS_PRESETS[this.graphicsPreset].maxTrafficVehicles'),
    'keramaian kendaraan wajib dibatasi preset grafis'
  );
  assert.ok(kosWorldSrc.includes('this.atmosphereFx.setLiveliness(liveliness.nightLifeScale)'));
  assert.ok(kosWorldSrc.includes('syncGardenButterflyLiveliness('));

  const skySrc = readFileSync(resolve(ROOT, 'src/world/weatherSkySystem.ts'), 'utf8');
  assert.ok(skySrc.includes('host.skyDomeMat.uniforms.moonDir'));
  assert.ok(skySrc.includes('host.skyDomeMat.uniforms.starTwist'));

  const trafficSrc = readFileSync(resolve(ROOT, 'src/world/streetTrafficSystem.ts'), 'utf8');
  assert.ok(trafficSrc.includes('activeActorCount(walkers.length, pedestrianDensity, maxWalkers)'));
  assert.ok(trafficSrc.includes('activeActorCount(total, density, maxVehicles, 0)'));
  assert.ok(trafficSrc.includes('markActiveVehicles(vehicles, trafficDensity, activeVehicleScratch, maxVehicles)'));
  assert.equal(/\bany\b/.test(trafficSrc), false, 'tidak boleh memakai any');
});

test('F6-07: efek visual (partikel, atmosfer, feedback) sinkron dengan preset grafis', () => {
  const hemat = GRAPHICS_PRESETS.hemat.weatherParticleScale;
  const tinggi = GRAPHICS_PRESETS.tinggi.weatherParticleScale;
  assert.ok(hemat < tinggi);

  const scene = new THREE.Scene();
  const fx = new WorldAtmosphereFx(scene);
  fx.setLiveliness(1);
  const fullFireflies = fx.getActiveFireflyCount();
  const fullBirds = fx.getActiveBirdCount();
  fx.setPresetScale(hemat);
  assert.ok(fx.getActiveFireflyCount() < fullFireflies, 'preset Hemat mengurangi kunang-kunang');
  assert.ok(fx.getActiveBirdCount() < fullBirds, 'preset Hemat mengurangi burung');
  fx.setPresetScale(tinggi);
  assert.equal(fx.getActiveFireflyCount(), fullFireflies);
  assert.equal(fx.getActiveBirdCount(), fullBirds);
  fx.setPresetScale(Number.NaN);
  assert.ok(fx.getActiveFireflyCount() >= 12 && fx.getActiveFireflyCount() <= 20);
  fx.dispose();

  const kosWorldSrc = readFileSync(resolve(ROOT, 'src/world/KosWorld.ts'), 'utf8');
  assert.ok(kosWorldSrc.includes('this.fxPresetScale = cfg.weatherParticleScale'));
  assert.ok(kosWorldSrc.includes('this.rain.setDensityScale(cfg.weatherParticleScale)'));
  assert.ok(kosWorldSrc.includes('this.applyPresetScaledLiveliness()'));
  assert.ok(kosWorldSrc.includes('this.atmosphereFx.setPresetScale(this.fxPresetScale)'));
  assert.ok(kosWorldSrc.includes('this.feedback.spawn(this.scene, pos, kind, this.isMobileGpu, this.fxPresetScale)'));
  assert.ok(
    kosWorldSrc.includes('this.feedback.spawn(this.scene, this.playerRoot.position, kind, this.isMobileGpu, this.fxPresetScale)')
  );
  assert.ok(kosWorldSrc.includes('get weatherFxEnabled() { return self.weatherFxEnabled; }'));

  const skySrc = readFileSync(resolve(ROOT, 'src/world/weatherSkySystem.ts'), 'utf8');
  assert.ok(skySrc.includes('host.weatherFxEnabled !== false'));
  assert.ok(!skySrc.includes('host.snowGeo.drawRange.count'));
});

test('jadwal kos dan pasar mengurangi pejalan sejak siang sampai kosong semalaman', () => {
  const hours = [5.49, 5.5, 7, 9, 15.99, 16, 17.99, 18, 19, 22, 23.5, 0, 4, 24];
  const counts = (rain: boolean, cap = 4) => hours.map(hour =>
    activeActorCount(4, computeStreetCrowdLevels(hour, rain).pedestrianDensity, cap)
  );
  assert.deepEqual(counts(false), [0, 1, 3, 2, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(counts(true),  [0, 1, 2, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(counts(false, GRAPHICS_PRESETS.hemat.maxStreetWalkers),
    [0, 1, 2, 2, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(isPedestrianNight(18.99), false);
  assert.equal(isPedestrianNight(19), true);
  assert.equal(isPedestrianNight(5.49), true);
  assert.equal(isPedestrianNight(5.5), false);
});
