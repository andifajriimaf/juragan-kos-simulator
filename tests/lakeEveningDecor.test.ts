import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LakeEveningDecor, lakeEveningStrength } from '../src/world/sideZone/lakeEveningDecor.ts';
import { disposeObject3D } from '../src/world/disposeObject.ts';

test('lake lanterns fade smoothly through dusk, midnight and dawn', () => {
  assert.equal(lakeEveningStrength(12), 0);
  assert.equal(lakeEveningStrength(17), 0);
  assert.equal(lakeEveningStrength(18), 0.5);
  assert.equal(lakeEveningStrength(19), 1);
  assert.equal(lakeEveningStrength(0), 1);
  assert.equal(lakeEveningStrength(6), 0.5);
  assert.equal(lakeEveningStrength(7), 0);
  assert.equal(lakeEveningStrength(24), 1);
  assert.equal(lakeEveningStrength(NaN), 0);
});

test('one firefly batch uses existing buffers, no shadows, and only clear evening weather', () => {
  const decor = new LakeEveningDecor();
  const { points, lanternMaterial } = decor;
  assert.equal(points.visible, false);
  decor.update(0.016, 12);
  assert.equal(points.visible, false);
  assert.ok(lanternMaterial.emissiveIntensity < 0.1);
  decor.update(0.016, 21);
  assert.equal(points.visible, true);
  assert.ok(lanternMaterial.emissiveIntensity > 1);
  assert.equal(points.castShadow, false);
  assert.equal(points.material.depthWrite, false);
  const position = points.geometry.getAttribute('position');
  const color = points.geometry.getAttribute('color');
  assert.equal(position.count, 18);
  const old = Array.from(position.array);
  for (let i = 0; i < 600; i++) decor.update(0.016, 21);
  assert.equal(points.geometry.getAttribute('position'), position);
  assert.equal(points.geometry.getAttribute('color'), color);
  assert.notDeepEqual(Array.from(position.array), old);
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    assert.ok(points.geometry.boundingSphere?.containsPoint(v));
  }
  for (const weather of ['rain', 'cloudy'] as const) {
    decor.syncWeather(weather);
    decor.update(0.016, 21);
    assert.equal(points.visible, false);
    assert.ok(lanternMaterial.emissiveIntensity > 1);
  }
  decor.syncWeather('sunny');
  decor.update(0.016, 21);
  assert.equal(points.visible, true);
  decor.update(0.016, 8);
  assert.equal(points.visible, false);
  let released = 0;
  points.geometry.addEventListener('dispose', () => released++);
  points.material.addEventListener('dispose', () => released++);
  points.material.map?.addEventListener('dispose', () => released++);
  disposeObject3D(points);
  assert.equal(released, 3);
  lanternMaterial.dispose();
});
