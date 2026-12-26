import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { createInitialState } from '../src/game/save/saveState.ts';
import { getRoomCenterX } from '../src/game/tenant/tenantSchedule.ts';
import { updateAutoCloseDoorsState, type AutoCloseDoorsHost } from '../src/ui/autoCloseDoors.ts';
import { isPlayerOnZebraCross, isVehicleNearRoadCrossing } from '../src/world/roadTraffic.ts';
import {
  updateTrafficSystem,
  type TrafficUpdateContext,
  type TrafficVehicleEntity,
} from '../src/world/streetTrafficSystem.ts';
import { buildFastTravelSpots } from '../src/game/core/kosMap.ts';
import { LAUNDRY_BASIC_LOT, LAUNDRY_LOT } from '../src/world/laundryBounds.ts';
import {
  defaultGraphicsPresetForDevice,
  GRAPHICS_PRESET_ORDER,
  GRAPHICS_PRESETS,
  nextGraphicsPreset,
  parseGraphicsPreset,
} from '../src/game/core/graphicsPreset.ts';
import { RainParticles } from '../src/world/rainParticles.ts';
import {
  OCCLUSION_FADE_MIN_OPACITY,
  stepCameraOcclusionFade,
  type CameraOcclusionHost,
} from '../src/world/cameraOcclusionSystem.ts';

const ROOT = path.resolve('.');

test('auto-door: membuka pintu kamar kosong saat mendekat & menutup saat menjauh', () => {
  const state = createInitialState();
  state.rooms[0].tenant = null;
  state.rooms[0].doorOpen = false;

  let opened = 0;
  let closed = 0;
  const playerPos = { x: -4.2, y: 0, z: -2.4 };
  const host: AutoCloseDoorsHost = {
    state,
    playerPos,
    passedDoors: new Set(),
    onDoorOpened: () => {
      opened++;
    },
    onDoorClosed: () => {
      closed++;
    },
  };

  // Mendekat ke pintu kamar 1 (cx = -4.2, z = -3.5) -> jarak 1.1m (< 1.35m)
  updateAutoCloseDoorsState(host);
  assert.equal(state.rooms[0].doorOpen, true);
  assert.equal(opened, 1);
  assert.equal(closed, 0);

  // Menjauh dari pintu (> 1.75m setelah melewati pintu) -> otomatis menutup
  playerPos.z = -1.2;
  updateAutoCloseDoorsState(host);
  assert.equal(state.rooms[0].doorOpen, false);
  assert.equal(closed, 1);
});

test('auto-door: menghormati privasi kamar berpenghuni dari luar, tapi tetap membuka jika invitedIn', () => {
  const state = createInitialState();
  state.rooms[0].tenant = {
    id: 't-1',
    name: 'Budi',
    gender: 'male',
    job: 'Mahasiswa',
    personality: 'ramah',
    rentPaidDay: 1,
    satisfaction: 80,
    moveInDay: 1,
    rentDueDay: 7,
    avatarColor: 0x336699,
    shirtColor: 0x336699,
    pantsColor: 0x222222,
    hairColor: 0x111111,
    skinColor: 0xe0ac69,
  } as unknown as (typeof state.rooms)[0]['tenant'];
  state.rooms[0].doorOpen = false;
  state.rooms[0].invitedIn = false;

  const playerPos = { x: -4.2, y: 0, z: -2.5 };
  const host: AutoCloseDoorsHost = {
    state,
    playerPos,
    passedDoors: new Set(),
    onDoorOpened: () => {},
    onDoorClosed: () => {},
  };

  // Dari luar tanpa izin -> tidak otomatis terbuka
  updateAutoCloseDoorsState(host);
  assert.equal(state.rooms[0].doorOpen, false);

  // Sudah diizinkan masuk -> otomatis terbuka
  state.rooms[0].invitedIn = true;
  updateAutoCloseDoorsState(host);
  assert.equal(state.rooms[0].doorOpen, true);
});

test('auto-door: kamar mandi Blok B memakai posisi pintu z=-9.35 agar bisa keluar otomatis dari dalam', () => {
  const state = createInitialState();
  state.rooms.push({
    ...state.rooms[0],
    id: 7,
    block: 'B',
    floor: 1,
    tenant: null,
    bathDoorOpen: false,
  });
  const roomIdx = state.rooms.length - 1;
  // Pemain berada di dalam WC Blok B mendekati pintu di z = -9.35 (cx + 0.36)
  const playerPos = { x: getRoomCenterX(roomIdx) + 0.36, y: 0, z: -9.9 };
  const host: AutoCloseDoorsHost = {
    state,
    playerPos,
    passedDoors: new Set(),
    onDoorOpened: () => {},
    onDoorClosed: () => {},
  };

  updateAutoCloseDoorsState(host);
  assert.equal(state.rooms[roomIdx].bathDoorOpen, true);
});

test('auto-door: pintu Laundry tidak langsung terbuka ulang di titik keluar interaksi, tapi tetap buka saat mendekat ke kusen', () => {
  const state = createInitialState();
  state.upgrades.lahan_baru = true;
  state.sideBusiness = 'laundry';
  assert.ok(state.laundry);
  const laundry = state.laundry;
  laundry.doorOpen = false;

  const basicDoorCx = (LAUNDRY_BASIC_LOT.doorMinX + LAUNDRY_BASIC_LOT.doorMaxX) * 0.5;
  const playerPos = { x: basicDoorCx, y: 0, z: LAUNDRY_BASIC_LOT.doorZ - 0.95 };
  const host: AutoCloseDoorsHost = {
    state,
    playerPos,
    passedDoors: new Set(),
    onDoorOpened: () => {},
    onDoorClosed: () => {},
  };

  // Titik keluar interaksi Laundry standar (jarak 0.95m) -> tetap tertutup
  updateAutoCloseDoorsState(host);
  assert.equal(laundry.doorOpen, false);

  // Titik keluar interaksi Laundry mewah (jarak 1.25m) -> tetap tertutup
  state.upgrades.laundry_mewah = true;
  const luxDoorCx = (LAUNDRY_LOT.doorMinX + LAUNDRY_LOT.doorMaxX) * 0.5;
  playerPos.x = luxDoorCx;
  playerPos.z = LAUNDRY_LOT.doorZ + 1.25;
  updateAutoCloseDoorsState(host);
  assert.equal(laundry.doorOpen, false);

  // Berjalan mendekat langsung ke kusen (jarak 0.6m) -> otomatis terbuka
  playerPos.z = LAUNDRY_LOT.doorZ + 0.6;
  updateAutoCloseDoorsState(host);
  assert.equal(laundry.doorOpen, true);
});

test('zebra cross: isPlayerOnZebraCross & kendaraan berhenti ramah saat pemain menyeberang', () => {
  assert.equal(isPlayerOnZebraCross(0, 11), true);
  assert.equal(isPlayerOnZebraCross(1.8, 7.2), false);
  assert.equal(isPlayerOnZebraCross(1.8, 9.05), true);
  assert.equal(isPlayerOnZebraCross(5.0, 11), false);
  assert.equal(isPlayerOnZebraCross(0, 4.0), false);

  const vehicleGroup = new THREE.Group();
  vehicleGroup.position.set(-6.5, 0, 10.0);
  const vehicle: TrafficVehicleEntity = {
    kind: 'car',
    group: vehicleGroup,
    wheels: [],
    dir: 1,
    laneZ: 10.0,
    baseSpeed: 6.0,
    currentSpeed: 6.0,
    halfLen: 2.1,
    omelanSprite: null,
    omelanTimer: 0,
    lastOmelanIdx: -1,
  };

  const ctx: TrafficUpdateContext = {
    vehicles: [vehicle],
    activeOjolScooter: null,
    ojolHonkCooldown: 0,
    makeOmelanSprite: () => new THREE.Sprite(),
  };

  const playerOnZebra = new THREE.Vector3(0, 0, 10.2);
  for (let i = 0; i < 40; i++) {
    updateTrafficSystem(ctx, 0.05, playerOnZebra);
  }
  // Kendaraan melambat sampai berhenti ramah sebelum melewati tengah zebra cross
  assert.ok(vehicle.currentSpeed < 0.85, `diharapkan melambat/berhenti, aktual=${vehicle.currentSpeed}`);
  assert.ok(vehicle.group.position.x < 0, `kendaraan tidak boleh menabrak pemain di x=0, aktual=${vehicle.group.position.x}`);
  // Karena sudah berhenti ramah, pemain tidak dianggap terblokir saat menyeberang di zebra cross
  assert.equal(isVehicleNearRoadCrossing([vehicle], playerOnZebra.x, playerOnZebra.z), false);

  // Setelah pemain selesai menyeberang (di trotoar), kendaraan kembali melaju
  const playerOffZebra = new THREE.Vector3(0, 0, 5.0);
  for (let i = 0; i < 25; i++) {
    updateTrafficSystem(ctx, 0.05, playerOffZebra);
  }
  assert.ok(vehicle.currentSpeed > 3.0, `kendaraan harus kembali jalan, aktual=${vehicle.currentSpeed}`);

  // Kendaraan yang sudah melewati garis henti > 0.6m tetap mengerem jika pemain masih di depan bumper-nya
  vehicle.group.position.x = -3.8;
  vehicle.currentSpeed = 5.5;
  const playerLate = new THREE.Vector3(0.5, 0, 10.0);
  for (let i = 0; i < 25; i++) {
    updateTrafficSystem(ctx, 0.05, playerLate);
  }
  assert.ok(vehicle.currentSpeed < 0.85, `kendaraan telat lewat garis henti harus tetap mengerem, aktual=${vehicle.currentSpeed}`);

  // Kendaraan yang badannya sudah melintang di atas X pemain di zebra cross tidak mogok di tempat, melainkan tuntas melintas
  vehicle.group.position.x = -0.5;
  vehicle.currentSpeed = 4.5;
  for (let i = 0; i < 15; i++) {
    updateTrafficSystem(ctx, 0.05, playerLate);
  }
  assert.ok(vehicle.currentSpeed > 3.5, `kendaraan yang sudah melintang harus tuntas melintas, aktual=${vehicle.currentSpeed}`);
});

test('fast travel Peta Kos: 5 titik strategis (termasuk Pasar RT 04) tersedia dan Laundry terkunci sampai usaha dibuka', () => {
  const st = createInitialState();
  const initialSpots = buildFastTravelSpots(st);
  assert.deepEqual(
    initialSpots.map((s) => s.id),
    ['gerbang', 'lahan_kiri', 'pasar', 'laundry', 'warung_pecel']
  );
  assert.equal(initialSpots.find((s) => s.id === 'gerbang')?.unlocked, true);
  assert.equal(initialSpots.find((s) => s.id === 'lahan_kiri')?.unlocked, true);
  assert.equal(initialSpots.find((s) => s.id === 'pasar')?.unlocked, true);
  assert.equal(initialSpots.find((s) => s.id === 'pasar')?.zone, 'market');
  assert.equal(initialSpots.find((s) => s.id === 'warung_pecel')?.unlocked, true);
  assert.equal(initialSpots.find((s) => s.id === 'laundry')?.unlocked, false);

  st.upgrades.lahan_baru = true;
  st.sideBusiness = 'laundry';
  const unlockedSpots = buildFastTravelSpots(st);
  const laundryBasic = unlockedSpots.find((s) => s.id === 'laundry');
  assert.equal(laundryBasic?.unlocked, true);
  assert.equal(laundryBasic?.x, 19.2);

  st.upgrades.laundry_mewah = true;
  const laundryLux = buildFastTravelSpots(st).find((s) => s.id === 'laundry');
  assert.equal(laundryLux?.x, 26.75);
});

test('3 preset grafis: migrasi nilai lama, siklus preset, & urutan skala kualitas tanpa turunkan pixelRatio', () => {
  assert.deepEqual(GRAPHICS_PRESET_ORDER, ['hemat', 'standar', 'tinggi']);
  assert.equal(parseGraphicsPreset('lite', 'standar'), 'hemat');
  assert.equal(parseGraphicsPreset('standard', 'hemat'), 'standar');
  assert.equal(parseGraphicsPreset('tinggi', 'hemat'), 'tinggi');
  assert.equal(parseGraphicsPreset('tidak-valid', 'standar'), 'standar');
  assert.equal(nextGraphicsPreset('hemat'), 'standar');
  assert.equal(nextGraphicsPreset('standar'), 'tinggi');
  assert.equal(nextGraphicsPreset('tinggi'), 'hemat');
  assert.equal(defaultGraphicsPresetForDevice(true, true), 'hemat');
  assert.equal(defaultGraphicsPresetForDevice(false, true), 'standar');
  assert.equal(defaultGraphicsPresetForDevice(false, false), 'tinggi');

  const h = GRAPHICS_PRESETS.hemat;
  const s = GRAPHICS_PRESETS.standar;
  const t = GRAPHICS_PRESETS.tinggi;
  assert.equal(h.shadowsEnabled, false);
  assert.equal(s.shadowsEnabled, true);
  assert.equal(t.shadowsEnabled, true);
  assert.ok(h.weatherParticleScale < s.weatherParticleScale && s.weatherParticleScale < t.weatherParticleScale);
  assert.ok(h.cameraFar < s.cameraFar && s.cameraFar < t.cameraFar);
  assert.ok(h.roomCullDistSq < s.roomCullDistSq && s.roomCullDistSq < t.roomCullDistSq);

  // RainParticles.setDensityScale menyesuaikan drawRange tanpa alokasi buffer baru
  const rain = new RainParticles();
  const scene = new THREE.Scene();
  rain.build(scene, 100);
  const lines = rain.group.children[0] as THREE.LineSegments;
  rain.setDensityScale(0.45);
  rain.update(0.016, false);
  const lowCount = lines.geometry.drawRange.count;
  rain.setDensityScale(1.0);
  rain.update(0.016, false);
  const highCount = lines.geometry.drawRange.count;
  assert.ok(lowCount < highCount && lowCount >= 2);
});

test('InstancedMesh digunakan untuk objek statis berulang agar draw call turun', () => {
  const files = [
    'src/world/environmentBuilder.ts',
    'src/world/kosBuildingBuilder.ts',
    'src/world/floor2Builder.ts',
    'src/world/blockBBuilder.ts',
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(src.includes('new THREE.InstancedMesh'), `${rel} harus menggunakan THREE.InstancedMesh`);
  }
});

test('smooth camera occlusion: fade opasitas halus tanpa merusak material matCache bersama & pulih rapi', () => {
  const scene = new THREE.Scene();
  const sharedWallMat = new THREE.MeshStandardMaterial({ color: 0xdddddd });
  sharedWallMat.userData.shared = true;

  const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.2), sharedWallMat);
  wall.position.set(0, 1.5, -2);
  scene.add(wall);

  const otherWall = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.2), sharedWallMat);
  otherWall.position.set(12, 1.5, -2);
  scene.add(otherWall);

  scene.updateMatrixWorld(true);

  const host: CameraOcclusionHost = {
    scene,
    playerRoot: new THREE.Group(),
    rainGroup: new THREE.Group(),
    puddlesGroup: new THREE.Group(),
    snowGroup: null,
    snowCoverGroup: null,
    customPlantsGroup: new THREE.Group(),
    groundPlane: new THREE.Mesh(),
    isMobileGpu: false,
    occRaycaster: new THREE.Raycaster(),
    occDir: new THREE.Vector3(),
    occTarget: new THREE.Vector3(),
    occWorldPos: new THREE.Vector3(),
    lastOccCamPos: new THREE.Vector3(99, 99, 99),
    lastOccPlayerPos: new THREE.Vector3(99, 99, 99),
    occludingMeshes: new Set(),
    occlusionMissStreak: new Map(),
    occlusionCandidates: [],
    occlusionCandidatePos: new Float32Array(0),
    occFrameCount: 1,
    occlusionCacheDirty: true,
  };

  // Kamera di (0, 2, 3), pemain di (0, 0, -5) -> wall di z=-2 menghalangi
  const cam = new THREE.Vector3(0, 2, 3);
  const player = new THREE.Vector3(0, 0, -5);
  stepCameraOcclusionFade(host, cam, player);

  assert.equal(host.occludingMeshes.has(wall), true);
  assert.equal(wall.visible, true);
  assert.notEqual(wall.material, sharedWallMat);
  // Material shared dari matCache tidak ikut berubah (otherWall tetap solid 100%)
  assert.equal(sharedWallMat.opacity, 1);
  assert.equal(sharedWallMat.transparent, false);
  assert.equal(otherWall.material, sharedWallMat);

  // Setelah beberapa frame, opasitas wall turun mulus mendekati OCCLUSION_FADE_MIN_OPACITY
  for (let i = 0; i < 12; i++) {
    stepCameraOcclusionFade(host, cam, player);
  }
  const fadeMat = wall.material as THREE.Material;
  assert.ok(
    fadeMat.opacity <= OCCLUSION_FADE_MIN_OPACITY + 0.05,
    `diharapkan fade mendekati ${OCCLUSION_FADE_MIN_OPACITY}, aktual=${fadeMat.opacity}`
  );

  // Kamera pindah ke sisi yang tidak terhalang -> setelah 3 pass hysteresis + fade-in, material asli pulih
  const clearCam = new THREE.Vector3(0, 2, -3.2);
  for (let i = 0; i < 25; i++) {
    clearCam.x += 0.25;
    stepCameraOcclusionFade(host, clearCam, player);
  }
  assert.equal(host.occludingMeshes.has(wall), false);
  assert.equal(wall.material, sharedWallMat);
  assert.equal(wall.visible, true);
});
