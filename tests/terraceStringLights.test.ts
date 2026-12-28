import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildTerraceStringLights,
  computeBulbTwinkle,
  computeTerraceStringLightsLevel,
  isTerraceStringLightsHour,
  STRING_LIGHTS_RAIN_DIM,
  STRING_LIGHTS_TWINKLE_BASE,
  TERRACE_STRING_LIGHTS_BULB_COUNT,
  TERRACE_STRING_LIGHTS_X_MAX,
  TERRACE_STRING_LIGHTS_X_MIN,
  terraceStringLightsYAt,
  updateTerraceStringLights,
} from '../src/world/terraceStringLights.ts';

test('lampu teras menyala malam 18.30–05.30, redup saat hujan, dan padam siang', () => {
  assert.equal(isTerraceStringLightsHour(20), true);
  assert.equal(isTerraceStringLightsHour(23), true);
  assert.equal(isTerraceStringLightsHour(4), true);
  assert.equal(isTerraceStringLightsHour(18.5), true);
  assert.equal(isTerraceStringLightsHour(5.4), true);
  assert.equal(isTerraceStringLightsHour(5.5), false);
  assert.equal(isTerraceStringLightsHour(12), false);
  assert.equal(isTerraceStringLightsHour(18.4), false);

  assert.equal(computeTerraceStringLightsLevel(12), 0);
  assert.equal(computeTerraceStringLightsLevel(20), 1);
  assert.equal(computeTerraceStringLightsLevel(23), 1);
  assert.equal(computeTerraceStringLightsLevel(4), 1);
  assert.equal(computeTerraceStringLightsLevel(5), 1);
  assert.equal(computeTerraceStringLightsLevel(18.5), 0);
  assert.equal(computeTerraceStringLightsLevel(19), 1);
  const rise = computeTerraceStringLightsLevel(18.75);
  assert.ok(Math.abs(rise - 0.5) < 1e-9, 'naik halus 18.30–19.00');
  const fade = computeTerraceStringLightsLevel(5.25);
  assert.ok(Math.abs(fade - 0.5) < 1e-9, 'memudar halus 05.00–05.30');
  assert.ok(computeTerraceStringLightsLevel(5.1) > computeTerraceStringLightsLevel(5.4));
  assert.ok(computeTerraceStringLightsLevel(18.7) > computeTerraceStringLightsLevel(18.55));

  // Hujan: lebih redup; salju tidak diminta redup.
  assert.ok(Math.abs(computeTerraceStringLightsLevel(20, 'rain') - STRING_LIGHTS_RAIN_DIM) < 1e-9);
  assert.ok(computeTerraceStringLightsLevel(20, 'rain') < computeTerraceStringLightsLevel(20, 'sunny'));
  assert.equal(computeTerraceStringLightsLevel(12, 'rain'), 0);
  assert.equal(computeTerraceStringLightsLevel(20, 'cloudy'), 1);
});

test('kedipan bohlam pelan memakai sinus waktu & lengkungan kawat menggantung lembut', () => {
  assert.ok(Math.abs(computeBulbTwinkle(0, 0) - STRING_LIGHTS_TWINKLE_BASE) < 1e-9);
  const peakT = Math.PI / (2 * 1.8);
  assert.ok(Math.abs(computeBulbTwinkle(peakT, 0) - 1) < 1e-9);
  for (let i = 0; i < 5; i++) {
    for (let t = 0; t < 10; t += 0.7) {
      const b = computeBulbTwinkle(t, i);
      assert.ok(b >= 0.47 && b <= 1.001, 'kecerahan kedip tetap dalam rentang wajar');
    }
  }
  assert.notEqual(computeBulbTwinkle(1, 0), computeBulbTwinkle(1, 1));
  assert.notEqual(computeBulbTwinkle(2, 0), computeBulbTwinkle(4, 0));

  const leftY = terraceStringLightsYAt(TERRACE_STRING_LIGHTS_X_MIN);
  const rightY = terraceStringLightsYAt(TERRACE_STRING_LIGHTS_X_MAX);
  const midX = (TERRACE_STRING_LIGHTS_X_MIN + TERRACE_STRING_LIGHTS_X_MAX) / 2;
  const swagMidX = TERRACE_STRING_LIGHTS_X_MIN + (TERRACE_STRING_LIGHTS_X_MAX - TERRACE_STRING_LIGHTS_X_MIN) * 0.1;
  const swagMidY = terraceStringLightsYAt(swagMidX);
  assert.ok(Math.abs(leftY - rightY) < 1e-9);
  assert.ok(swagMidY < leftY - 0.1, 'kawat menggantung ke bawah di tengah lengkungan');
  assert.ok(terraceStringLightsYAt(midX) <= leftY);
});

test('untaian lampu memakai satu geometri & material bohlam bersama, lalu redup/padam dari waktu yang ada', () => {
  const roof = new THREE.Group();
  const refs = buildTerraceStringLights(roof);
  assert.equal(refs.group.parent, roof);
  assert.equal(refs.group.name, 'kos-terrace-string-lights');
  assert.equal(refs.bulbs.count, TERRACE_STRING_LIGHTS_BULB_COUNT);
  assert.equal(refs.bulbs.material, refs.bulbMat, 'semua bohlam berbagi satu material');
  assert.ok(refs.wire instanceof THREE.Line);
  assert.ok(refs.colorArr !== null && refs.colorArr.length === TERRACE_STRING_LIGHTS_BULB_COUNT * 3);
  assert.equal(refs.lastLit, false);

  const arr = refs.colorArr!;
  const offR = arr[0];
  const offG = arr[1];
  const offB = arr[2];
  const warm = refs.warmColor;

  // Siang hari: padam, buffer tidak berubah & tidak ditulis ulang tiap frame.
  updateTerraceStringLights(refs, 10, 12, 'sunny');
  assert.equal(refs.lastLit, false);
  assert.equal(arr[0], offR);
  assert.equal(arr[1], offG);
  assert.equal(arr[2], offB);

  // Malam cerah: bohlam menyala hangat dengan kedipan berbeda per bohlam.
  updateTerraceStringLights(refs, 10, 20, 'sunny');
  assert.equal(refs.lastLit, true);
  assert.ok(arr[0] > offR && arr[1] > offG);
  assert.ok(arr[0] <= warm.r && arr[1] <= warm.g && arr[2] <= warm.b);
  assert.notEqual(arr[0], arr[3], 'bohlam berdampingan berkedip beda fase');
  const sunnyR = arr[0];
  const sunnyG = arr[1];
  const sunnyB = arr[2];

  // Kedipan berubah pelan mengikuti elapsed.
  updateTerraceStringLights(refs, 11.2, 20, 'sunny');
  assert.notEqual(arr[0], sunnyR);

  // Malam hujan: lebih redup dari malam cerah.
  updateTerraceStringLights(refs, 10, 20, 'rain');
  assert.ok(arr[0] < sunnyR && arr[1] < sunnyG && arr[2] < sunnyB);
  assert.ok(arr[0] > offR, 'tetap menyala walau hujan');

  // Pagi lagi: padam total.
  updateTerraceStringLights(refs, 12, 12, 'sunny');
  assert.equal(refs.lastLit, false);
  assert.ok(Math.abs(arr[0] - offR) < 1e-9);
  assert.ok(Math.abs(arr[1] - offG) < 1e-9);
  assert.ok(Math.abs(arr[2] - offB) < 1e-9);

  // Aman tanpa refs.
  updateTerraceStringLights(null, 0, 20, 'sunny');
});
