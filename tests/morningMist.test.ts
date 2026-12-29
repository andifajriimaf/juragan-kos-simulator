import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  computeMorningMist,
  computeLighting,
  MORNING_MIST_END_HOUR,
  MORNING_MIST_SKY_HEX,
  MORNING_MIST_START_HOUR,
} from '../src/world/lighting.ts';
import { WeatherSkySystem, type WeatherSkyHost } from '../src/world/weatherSkySystem.ts';

function makeLightingHost(): { host: WeatherSkyHost; uniforms: Record<string, { value: unknown }> } {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x9bd6f2, 28, 78);
  const uniforms: Record<string, { value: unknown }> = {
    topColor: { value: new THREE.Color(0x3a8fd8) },
    horizonColor: { value: new THREE.Color(0xffe9cf) },
    sunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52) },
    sunStrength: { value: 1 },
    lightningDir: { value: new THREE.Vector3(0, 1, 0) },
    lightningPower: { value: 0 },
  };
  const host = {
    scene,
    skyDomeMat: { uniforms },
    sunLight: new THREE.DirectionalLight(),
    hemiLight: new THREE.HemisphereLight(),
    ambientLight: new THREE.AmbientLight(),
    fillLight: new THREE.DirectionalLight(),
    porchLights: [],
    streetLight: new THREE.PointLight(),
    nightLampHalos: { set: () => {} },
    cozyWindowMats: [],
    porchBulbMats: [],
    roofEdgeLights: null,
    gardenLamps: null,
    markShadowDirty: () => {},
  } as unknown as WeatherSkyHost;
  return { host, uniforms };
}

test('kabut pagi hanya 05.00–07.30 saat cerah, memuncak pagi & memudar halus', () => {
  assert.equal(MORNING_MIST_START_HOUR, 5);
  assert.equal(MORNING_MIST_END_HOUR, 7.5);
  assert.equal(computeMorningMist(4.99), 0);
  assert.equal(computeMorningMist(5), 0);
  assert.equal(computeMorningMist(7.5), 0);
  assert.equal(computeMorningMist(7.6), 0);
  assert.equal(computeMorningMist(12), 0);

  const riseMid = computeMorningMist(5.375);
  assert.ok(Math.abs(riseMid - 0.5) < 1e-9, 'naik halus di tengah 05.00–05.45');
  assert.equal(computeMorningMist(5.75), 1);
  assert.equal(computeMorningMist(6), 1);
  assert.equal(computeMorningMist(6.5), 1);
  const fadeMid = computeMorningMist(7);
  assert.ok(Math.abs(fadeMid - 0.5) < 1e-9, 'memudar halus di tengah 06.30–07.30');
  const late = computeMorningMist(7.3);
  assert.ok(late > 0 && late < fadeMid, 'mendekati nol di ujung 07.30');
  assert.ok(computeMorningMist(6) > computeMorningMist(5.2));
  assert.ok(computeMorningMist(6) > computeMorningMist(7.2));

  // Jam berputar 24 jam tetap membaca pagi dengan benar.
  assert.equal(computeMorningMist(29.25), computeMorningMist(5.25));
  assert.equal(computeMorningMist(-1), 0);

  // Hujan atau salju: kabut pagi tidak muncul.
  assert.equal(computeMorningMist(6, 'rain'), 0);
  assert.equal(computeMorningMist(6, 'cloudy'), 0);
  assert.equal(computeMorningMist(6, 'sunny'), 1);
});

test('kabut pagi mendekatkan fog & memucatkan langit lalu normal lagi siang atau hujan/salju', () => {
  const morning = makeLightingHost();
  const sys = new WeatherSkySystem();
  sys.updateDayNightLighting(morning.host, 6, false, 'sunny');
  const light6 = computeLighting(6, false);
  const fog = morning.host.scene.fog as THREE.Fog;
  assert.ok(Math.abs(fog.near - light6.fogNear * (1 - 0.45)) < 1e-9, 'fog pagi lebih dekat');
  assert.ok(Math.abs(fog.far - light6.fogFar * (1 - 0.38)) < 1e-9, 'jarak pandang pagi lebih pendek');
  assert.ok(fog.near < light6.fogNear && fog.far < light6.fogFar);

  // Langit & horizon lebih pucat dari warna dasar pagi.
  const mist = new THREE.Color(MORNING_MIST_SKY_HEX);
  const expectedTop = new THREE.Color(0x63a4de).lerp(mist, 0.32);
  const expectedHorizon = new THREE.Color(0xffe1b8).lerp(mist, 0.5);
  const top = morning.uniforms.topColor.value as THREE.Color;
  const horizon = morning.uniforms.horizonColor.value as THREE.Color;
  assert.ok(Math.abs(top.r - expectedTop.r) + Math.abs(top.g - expectedTop.g) + Math.abs(top.b - expectedTop.b) < 1e-6);
  assert.ok(
    Math.abs(horizon.r - expectedHorizon.r) +
      Math.abs(horizon.g - expectedHorizon.g) +
      Math.abs(horizon.b - expectedHorizon.b) <
      1e-6
  );

  // Siang cerah: fog & langit kembali normal tanpa kabut.
  sys.updateDayNightLighting(morning.host, 12, false, 'sunny');
  const light12 = computeLighting(12, false);
  assert.ok(Math.abs(fog.near - light12.fogNear) < 1e-9);
  assert.ok(Math.abs(fog.far - light12.fogFar) < 1e-9);
  const topNoon = morning.uniforms.topColor.value as THREE.Color;
  assert.ok(Math.abs(topNoon.r - 0x3a / 255) < 0.01 || topNoon.getHex() === 0x3a8fd9);

  // Hujan di pagi hari: kabut pagi mati, fog mengikuti hujan biasa.
  sys.updateDayNightLighting(morning.host, 6, true, 'rain');
  const lightRain = computeLighting(6, true);
  assert.ok(Math.abs(fog.near - lightRain.fogNear) < 1e-9);
  assert.ok(Math.abs(fog.far - lightRain.fogFar) < 1e-9);

  // Salju di pagi hari (isRaining tetap false): kabut pagi mati, fog mengikuti fog salju biasa.
  sys.updateDayNightLighting(morning.host, 6, false, 'cloudy');
  const lightSnow = computeLighting(6, false, true);
  assert.ok(Math.abs(fog.near - lightSnow.fogNear) < 1e-9);
  assert.ok(Math.abs(fog.far - lightSnow.fogFar) < 1e-9);
});

test('owner room backdrop stays neutral while detached outdoor fog tracks weather', () => {
  const { host } = makeLightingHost();
  const outdoorFog = new THREE.Fog(0x9bd6f2, 28, 78);
  const backdrop = new THREE.Color(0xe5ddcf);
  host.scene.background = backdrop;
  host.scene.fog = null;
  const sys = new WeatherSkySystem();
  const indoors = { ...host, outdoorVisualsVisible: false, outdoorFog };
  sys.updateDayNightLighting(indoors, 6, true, 'rain');
  assert.equal(host.scene.background, backdrop);
  assert.equal(host.scene.fog, null);
  assert.equal(outdoorFog.near, computeLighting(6, true).fogNear);
  sys.updateDayNightLighting(indoors, 12, false, 'sunny');
  assert.equal(host.scene.background, backdrop);
  assert.equal(outdoorFog.near, computeLighting(12, false).fogNear);
  host.scene.fog = outdoorFog;
  sys.updateDayNightLighting({ ...host, outdoorFog }, 18, false, 'sunny');
  assert.equal(host.scene.background, sys.currentSky);
});
