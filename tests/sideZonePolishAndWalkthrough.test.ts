import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  applyGraphicsPresetToScene,
  disposeSideZoneGpuExtras,
  SIDE_ZONE_IDLE_DISPOSE_HEMAT_MS,
  SIDE_ZONE_IDLE_DISPOSE_MOBILE_MS,
  SideZoneIdleDisposer,
  SideZoneLightOcclusion,
  type ActiveZoneId,
} from '../src/world/sideZone/sideZonePerf.ts';
import {
  createPortalFloorMarker,
  PORTAL_SPAWN_COOLDOWN_SEC,
  PORTAL_WALKTHROUGH_DWELL_SEC,
  pulsePortalFloorMarker,
  ZonePortalWalkthroughTracker,
  ZONE_PORTAL_BOXES,
} from '../src/world/zonePortalWalkthrough.ts';
import { playActionJuice, triggerActionHaptic } from '../src/ui/hud/actionJuice.ts';

test('ZonePortalWalkthroughTracker memicu pindah zona setelah dwell & melindungi dari bounce-back lewat cooldown', () => {
  const tracker = new ZonePortalWalkthroughTracker();

  // Di luar kotak portal -> tidak memicu
  assert.equal(tracker.update(0.5, 'kos', 0, 0, true), null);

  // Masuk mulut gang kerikil Kos -> Lahan Usaha (-10.2, -4.6)
  assert.equal(tracker.update(0.2, 'kos', -10.2, -4.6, true), null);
  assert.ok(tracker.getDwellProgress() > 0.4 && tracker.getDwellProgress() < 1);

  // Melewati ambang dwell -> memicu transisi ke left_lot & otomatis arm spawn cooldown
  assert.equal(tracker.update(PORTAL_WALKTHROUGH_DWELL_SEC, 'kos', -10.2, -4.6, true), 'left_lot');
  assert.ok(tracker.getCooldownRemaining() >= PORTAL_SPAWN_COOLDOWN_SEC - 0.01);

  // Selama cooldown aktif di zona tujuan (bahkan di dalam kotak portal pulang), TIDAK boleh mental balik
  assert.equal(tracker.update(1.0, 'left_lot', 12.2, 6.25, true), null);
  assert.equal(tracker.update(1.0, 'left_lot', 12.2, 6.25, true), null);

  // Setelah cooldown habis + dwell penuh -> bisa pulang ke Kos
  assert.equal(tracker.update(0.5, 'left_lot', 12.2, 6.25, true), null);
  assert.equal(tracker.update(PORTAL_WALKTHROUGH_DWELL_SEC + 0.02, 'left_lot', 12.2, 6.25, true), 'kos');
});

test('ZonePortalWalkthroughTracker menghubungkan gang Pasar & gapura barat Lahan Kiri ke pasar', () => {
  // Gapura kecil atas kebun sudah dihapus, jadi area bekas mulut gang tidak lagi memicu pindah zona.
  const fromGardenTop = new ZonePortalWalkthroughTracker();
  assert.equal(fromGardenTop.update(PORTAL_WALKTHROUGH_DWELL_SEC, 'left_lot', -1.8, -4.8, true), null);

  const fromMarket = new ZonePortalWalkthroughTracker();
  assert.equal(fromMarket.update(PORTAL_WALKTHROUGH_DWELL_SEC, 'market', -10.4, -4.7, true), 'left_lot');

  // Gapura barat jalan Lahan Kiri (← PASAR) juga menembus ke pasar lewat gang kecil.
  const fromWestRoad = new ZonePortalWalkthroughTracker();
  assert.equal(fromWestRoad.update(PORTAL_WALKTHROUGH_DWELL_SEC, 'left_lot', 12.25, -29.2, true), 'market');
});

test('ZonePortalWalkthroughTracker mendukung gapura Pasar RT 04 & reset dwell saat modal terbuka', () => {
  const tracker = new ZonePortalWalkthroughTracker();

  // Masuk gapura Pasar di ujung jalan kanan Kos (34.4, 6.25)
  assert.equal(tracker.update(0.25, 'kos', 34.4, 6.25, true), null);
  // Modal terbuka (canTrigger = false) -> dwell di-reset
  assert.equal(tracker.update(0.25, 'kos', 34.4, 6.25, false), null);
  assert.equal(tracker.getDwellProgress(), 0);

  // Kembali aktif -> butuh dwell penuh lagi
  assert.equal(tracker.update(0.2, 'kos', 34.4, 6.25, true), null);
  assert.equal(tracker.update(0.25, 'kos', 34.4, 6.25, true), 'market');
});

test('gapura Pasar bisa dilewati dari sisi kanan maupun kiri (trotoar, jalan, & seberang)', () => {
  // Masuk Pasar dari Kos: mulut trotoar, tengah jalan, & trotoar seberang.
  for (const z of [6.25, 11.0, 16.5]) {
    const fromKos = new ZonePortalWalkthroughTracker();
    assert.equal(fromKos.update(PORTAL_WALKTHROUGH_DWELL_SEC, 'kos', 34.4, z, true), 'market');
  }
  // Pulang ke Kos dari Pasar: trotoar utara, tengah jalan, & trotoar selatan.
  for (const z of [6.1, 11.0, 16.0]) {
    const fromMarket = new ZonePortalWalkthroughTracker();
    assert.equal(fromMarket.update(PORTAL_WALKTHROUGH_DWELL_SEC, 'market', -21.75, z, true), 'kos');
  }
});

test('pita portal sempit & semua titik spawn aman di luar pita portal pulang (anti mental balik)', () => {
  const spawns: ReadonlyArray<{ zone: ActiveZoneId; x: number; z: number }> = [
    { zone: 'kos', x: -10.2, z: 4.4 }, // pulang dari Lahan Kiri (gang samping)
    { zone: 'kos', x: 33.5, z: 6.25 }, // pulang dari Pasar (ujung jalan kanan)
    { zone: 'left_lot', x: 11.4, z: 6.25 }, // masuk dari Kos (default)
    { zone: 'left_lot', x: 10.6, z: -29.2 }, // pulang dari gang Pasar (lake_top)
    { zone: 'market', x: -18.8, z: 6.1 }, // masuk dari Kos (default)
    { zone: 'market', x: -10.4, z: -3.2 }, // masuk dari gapura barat Lahan Kiri
  ];
  for (const spawn of spawns) {
    for (const box of ZONE_PORTAL_BOXES) {
      if (box.fromZone !== spawn.zone) continue;
      const inside =
        spawn.x >= box.minX && spawn.x <= box.maxX && spawn.z >= box.minZ && spawn.z <= box.maxZ;
      assert.equal(
        inside,
        false,
        `spawn ${spawn.zone} (${spawn.x}, ${spawn.z}) tidak boleh di dalam pita portal ${box.id}`
      );
    }
  }
  // Setiap pita portal wajib tipis (kedalaman <= 1,8 m) supaya hanya terpicu tepat di ambang.
  for (const box of ZONE_PORTAL_BOXES) {
    const depth = Math.min(box.maxX - box.minX, box.maxZ - box.minZ);
    assert.ok(depth <= 1.8, `${box.id} terlalu lebar (kedalaman ${depth.toFixed(2)} m)`);
  }
});

test('cooldown portal tidak berkurang saat pemain terkunci (transisi/modal)', () => {
  const tracker = new ZonePortalWalkthroughTracker();
  assert.equal(tracker.update(PORTAL_WALKTHROUGH_DWELL_SEC, 'kos', -10.2, -4.6, true), 'left_lot');
  // Selama transisi (canTrigger = false) cooldown tetap penuh.
  assert.equal(tracker.update(1.5, 'left_lot', 0, 0, false), null);
  assert.ok(tracker.getCooldownRemaining() >= PORTAL_SPAWN_COOLDOWN_SEC - 0.01);
  // Begitu pemain bisa berjalan lagi, cooldown baru mulai berkurang.
  assert.equal(tracker.update(0.5, 'left_lot', 0, 0, true), null);
  assert.ok(tracker.getCooldownRemaining() <= PORTAL_SPAWN_COOLDOWN_SEC - 0.5 + 0.01);
});

test('createPortalFloorMarker memakai polygonOffset & noOcclusion agar bebas z-fighting & occlusion', () => {
  const marker = createPortalFloorMarker(12.15, 0.05, 6.25, Math.PI / 2, 0xfbbf24);
  assert.equal(marker.group.userData.noOcclusion, true);
  assert.equal(marker.material.polygonOffset, true);
  assert.equal(marker.material.depthWrite, false);
  pulsePortalFloorMarker(marker, 1.25);
  assert.ok(marker.material.opacity >= 0.44 && marker.material.opacity <= 0.68);
});

test('applyGraphicsPresetToScene menyinkronkan shadow, normalBias, fog, envMap, & drawRange partikel', () => {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xbce0f7, 34, 96);

  const sun = new THREE.DirectionalLight(0xffffff, 1.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0;
  scene.add(sun);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(300 * 3), 3));
  const rain = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.14 }));
  scene.add(rain);

  const fakeEnv = new THREE.Texture();

  // Preset Hemat: shadow off, partikel 45%, fog pendek, envMap dimatikan
  applyGraphicsPresetToScene(scene, 'hemat', fakeEnv);
  assert.equal(sun.castShadow, false);
  assert.equal(rain.geometry.drawRange.count, Math.round(300 * 0.45));
  assert.equal((scene.fog as THREE.Fog).far, 62);
  assert.equal(scene.environment, null);

  // Preset Tinggi: shadow on 2048px, normalBias >= 0.025, partikel 100%, envMap aktif
  applyGraphicsPresetToScene(scene, 'tinggi', fakeEnv);
  assert.equal(sun.castShadow, true);
  assert.equal(sun.shadow.mapSize.x, 2048);
  assert.ok(sun.shadow.normalBias >= 0.025);
  assert.equal(rain.geometry.drawRange.count, 300);
  assert.equal(scene.environment, fakeEnv);
  // Match the KosWorld 1024px mobile shadow cap; no 2048px side-zone render target.
  applyGraphicsPresetToScene(scene, 'tinggi', fakeEnv, true);
  assert.equal(sun.shadow.mapSize.x, 1024);
});

test('SideZoneIdleDisposer hanya men-dispose zona samping yang idle di preset hemat / mobile saat di Kos', () => {
  const disposer = new SideZoneIdleDisposer();
  const t0 = 1_000_000;
  disposer.touch('left_lot', t0);
  disposer.touch('market', t0);

  // Sedang berada di left_lot -> jangan dispose
  assert.equal(disposer.shouldDispose('left_lot', 'left_lot', 'hemat', true, t0 + 120_000), false);
  // Desktop preset standar/tinggi -> jangan dispose
  assert.equal(disposer.shouldDispose('left_lot', 'kos', 'standar', false, t0 + 300_000), false);
  assert.equal(disposer.shouldDispose('market', 'kos', 'tinggi', false, t0 + 300_000), false);

  // Preset hemat di Kos -> dispose setelah 60 detik
  assert.equal(disposer.shouldDispose('left_lot', 'kos', 'hemat', false, t0 + SIDE_ZONE_IDLE_DISPOSE_HEMAT_MS - 1), false);
  assert.equal(disposer.shouldDispose('left_lot', 'kos', 'hemat', false, t0 + SIDE_ZONE_IDLE_DISPOSE_HEMAT_MS), true);

  // Mobile preset standar di Kos -> dispose setelah 150 detik
  assert.equal(disposer.shouldDispose('market', 'kos', 'standar', true, t0 + SIDE_ZONE_IDLE_DISPOSE_MOBILE_MS - 1), false);
  assert.equal(disposer.shouldDispose('market', 'kos', 'standar', true, t0 + SIDE_ZONE_IDLE_DISPOSE_MOBILE_MS), true);

  disposer.clear('left_lot');
  assert.equal(disposer.shouldDispose('left_lot', 'kos', 'hemat', true, t0 + 999_999), false);
});

test('SideZoneLightOcclusion memudarkan atap/pohon penghalang tanpa mengubah material asli & pulih bersih', () => {
  const scene = new THREE.Scene();
  const playerRoot = new THREE.Group();
  scene.add(playerRoot);

  const sharedMat = new THREE.MeshStandardMaterial({ color: 0x336633 });
  sharedMat.userData.shared = true;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3, 2.5, 3), sharedMat);
  canopy.position.set(0, 2.2, 3);
  scene.add(canopy);

  const occ = new SideZoneLightOcclusion();
  const playerPos = new THREE.Vector3(0, 0, 0);
  const camPos = new THREE.Vector3(0, 3.2, 7);

  // Jalankan beberapa frame agar interval raycast & fade berjalan
  for (let i = 0; i < 6; i++) {
    occ.update(scene, playerRoot, playerPos, camPos, false);
  }
  assert.notEqual(canopy.material, sharedMat, 'harus memakai klon material fade');
  assert.equal(sharedMat.transparent, false, 'material bersama tidak boleh dimutasi');
  assert.ok((canopy.material as THREE.Material).opacity < 1);

  occ.restoreAll();
  assert.equal(canopy.material, sharedMat, 'material asli harus pulih');
  // Simulasikan kunjungan ke zona kedua sehingga cachedScene berpindah, lalu clearForScene zona pertama
  const secondScene = new THREE.Scene();
  occ.update(secondScene, playerRoot, playerPos, camPos, false);
  occ.clearForScene(scene);
  // The second scene has no candidates, so no later raycast clears old hits.
  assert.equal(occ['hitsScratch'].length, 0, 'raycast masih menahan mesh zona lama');
  assert.equal(occ['filtered'].length, 0, 'filter masih menahan mesh zona lama');
  assert.equal(canopy.userData.__sideOccFadeMat, undefined, 'klon material fade harus di-dispose walau bukan cachedScene');
});

test('disposeSideZoneGpuExtras melepaskan shadow.map lampu & buffer InstancedMesh sebelum unload zona', () => {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  let shadowDisposed = false;
  sun.shadow.map = {
    dispose: () => {
      shadowDisposed = true;
    },
  } as unknown as THREE.WebGLRenderTarget;
  scene.add(sun);

  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 4);
  let instDisposed = false;
  const origDispose = inst.dispose.bind(inst);
  inst.dispose = () => {
    instDisposed = true;
    origDispose();
  };
  scene.add(inst);

  disposeSideZoneGpuExtras(scene);
  assert.equal(shadowDisposed, true);
  assert.equal(sun.shadow.map, null);
  assert.equal(instDisposed, true);
});

test('playActionJuice & triggerActionHaptic aman di lingkungan tanpa DOM/vibrate', () => {
  let burstCalled = false;
  playActionJuice({
    text: '+Rp 250.000',
    tone: 'money',
    onBurst: () => {
      burstCalled = true;
    },
  });
  assert.equal(burstCalled, true);
  assert.equal(triggerActionHaptic(15), false);
});
