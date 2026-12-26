import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { updateMobilePerfState, type MobilePerfHost } from '../src/world/mobilePerfSystem.ts';
import { WeatherSkySystem, type WeatherSkyHost } from '../src/world/weatherSkySystem.ts';
import type { RoomVisuals } from '../src/world/KosWorld.ts';

function makeRoomStub(centerX: number, baseY: number, ceilingIntensity: number, bathIntensity: number): {
  room: RoomVisuals;
  bedGroup: THREE.Group;
} {
  const bedGroup = new THREE.Group();
  bedGroup.userData.installed = true;
  bedGroup.visible = true;

  const ceilingLight = new THREE.PointLight(0xffe9bd, ceilingIntensity, 7.5);
  ceilingLight.position.set(centerX, baseY + 2.7, -5.5);
  const bathLight = new THREE.PointLight(0xfffbeb, bathIntensity, 5.2);
  bathLight.position.set(centerX, baseY + 2.5, -8.5);

  const room = {
    centerX,
    baseY,
    ceilingLight,
    bathLight,
    furnitureMeshes: { bed: bedGroup },
  } as unknown as RoomVisuals;

  return { room, bedGroup };
}

test('mobilePerfSystem menjaga PointLight.visible tetap true dan mengatur intensity saja', () => {
  const { room } = makeRoomStub(0, 0, 0.75, 0.55);
  const mobileRoomLight = new THREE.PointLight(0xffe9bd, 0, 7.5);
  const mobileBathLight = new THREE.PointLight(0xfffbeb, 0, 5.2);
  const host: MobilePerfHost = {
    buDewiRig: null,
    animFrameParity: 0,
    isMobileGpu: true,
    isAndroidGpu: false,
    mobileCullFrame: 0,
    rooms: [room],
    mobileRoomLight,
    mobileBathLight,
  };

  // Dekat kamar -> lampu menyala & tetap visible=true
  updateMobilePerfState(host, 1 / 60, new THREE.Vector3(0, 0, -4));
  assert.equal(mobileRoomLight.visible, true);
  assert.equal(mobileBathLight.visible, true);
  assert.equal(mobileRoomLight.intensity, 0.75);
  assert.equal(mobileBathLight.intensity, 0.55);

  // Jauh dari kamar -> intensity=0 tetapi visible tetap true (cegah shader recompile)
  updateMobilePerfState(host, 1 / 60, new THREE.Vector3(25, 0, 10));
  assert.equal(mobileRoomLight.visible, true);
  assert.equal(mobileBathLight.visible, true);
  assert.equal(mobileRoomLight.intensity, 0);
  assert.equal(mobileBathLight.intensity, 0);
});

test('mobilePerfSystem men-throttle culling interior kamar di iOS (tiap 3 frame) dan Android (tiap 4 frame)', () => {
  const { room, bedGroup } = makeRoomStub(0, 0, 0, 0);
  const host: MobilePerfHost = {
    buDewiRig: null,
    animFrameParity: 0,
    isMobileGpu: true,
    isAndroidGpu: false,
    mobileCullFrame: 0,
    rooms: [room],
    mobileRoomLight: null,
    mobileBathLight: null,
  };

  // Frame 1 (jauh): langsung di-cull
  updateMobilePerfState(host, 1 / 60, new THREE.Vector3(30, 0, 10));
  assert.equal(bedGroup.visible, false);

  // Frame 2 & 3 (dekat): di-skip karena throttle iOS 3 frame
  updateMobilePerfState(host, 1 / 60, new THREE.Vector3(0, 0, -5));
  assert.equal(bedGroup.visible, false);
  updateMobilePerfState(host, 1 / 60, new THREE.Vector3(0, 0, -5));
  assert.equal(bedGroup.visible, false);

  // Frame 4 (dekat): culling jalan lagi -> tampil
  updateMobilePerfState(host, 1 / 60, new THREE.Vector3(0, 0, -5));
  assert.equal(bedGroup.visible, true);
});

test('mobilePerfSystem menghormati interiorCulled (pintu tertutup) dan tidak menghidupkan furnitur lagi', () => {
  const { room, bedGroup } = makeRoomStub(0, 0, 0, 0);
  room.interiorCulled = true;
  bedGroup.visible = false;
  const host: MobilePerfHost = {
    buDewiRig: null,
    animFrameParity: 0,
    isMobileGpu: true,
    isAndroidGpu: true,
    mobileCullFrame: 0,
    rooms: [room],
    mobileRoomLight: null,
    mobileBathLight: null,
  };

  // Beberapa siklus cull (Android tiap 4 frame) di dekat kamar: furnitur tetap tersembunyi.
  for (let f = 0; f < 9; f++) {
    updateMobilePerfState(host, 1 / 60, new THREE.Vector3(0, 0, -5));
  }
  assert.equal(bedGroup.visible, false);

  // Pintu dibuka (interiorCulled=false) & pemain dekat -> furnitur tampil lagi.
  room.interiorCulled = false;
  for (let f = 0; f < 9; f++) {
    updateMobilePerfState(host, 1 / 60, new THREE.Vector3(0, 0, -5));
  }
  assert.equal(bedGroup.visible, true);

  // Pemain menjauh -> tetap di-cull oleh jarak.
  for (let f = 0; f < 9; f++) {
    updateMobilePerfState(host, 1 / 60, new THREE.Vector3(40, 0, 10));
  }
  assert.equal(bedGroup.visible, false);
});

test('weatherSkySystem menjaga porchLights dan streetLight tetap visible=true saat siang maupun malam', () => {
  const porchLight = new THREE.PointLight(0xffb85c, 0, 20, 1);
  const streetLight = new THREE.PointLight(0xffcf77, 0, 24, 1);
  const host = {
    scene: new THREE.Scene(),
    sunLight: new THREE.DirectionalLight(),
    hemiLight: new THREE.HemisphereLight(),
    ambientLight: new THREE.AmbientLight(),
    fillLight: new THREE.DirectionalLight(),
    porchLights: [porchLight],
    streetLight,
    nightLampHalos: { set: () => {} },
    cozyWindowMats: [],
    porchBulbMats: [],
    roofEdgeLights: null,
    gardenLamps: null,
    skyDomeMat: null,
    markShadowDirty: () => {},
  } as unknown as WeatherSkyHost;

  const system = new WeatherSkySystem();

  // Siang hari: intensity = 0, visible tetap true
  system.updateDayNightLighting(host, 12, false, 'sunny');
  assert.equal(porchLight.visible, true);
  assert.equal(streetLight.visible, true);
  assert.equal(porchLight.intensity, 0);
  assert.equal(streetLight.intensity, 0);

  // Malam hari: intensity > 0, visible tetap true
  system.updateDayNightLighting(host, 21, false, 'sunny');
  assert.equal(porchLight.visible, true);
  assert.equal(streetLight.visible, true);
  assert.ok(porchLight.intensity > 0);
  assert.ok(streetLight.intensity > 0);
});
