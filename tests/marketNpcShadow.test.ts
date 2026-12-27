import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, PerspectiveCamera, SkinnedMesh, Vector3 } from 'three';
import { MarketNpcShadow } from '../src/world/sideZone/marketNpcShadow.ts';

test('keeps an offscreen caster whose projected shadow reaches the view', () => {
  const shadows = new MarketNpcShadow();
  const camera = new PerspectiveCamera(60, 1, 0.1, 100);
  shadows.begin(camera);
  assert.equal(shadows.intersects(new Vector3(0, 0, -10)), true);
  assert.equal(shadows.intersects(new Vector3(10, 0, -10)), true);
  assert.equal(shadows.intersects(new Vector3(20, 0, -10)), false);
});

test('camera turn requests a refresh and only original casters are restored', () => {
  const shadows = new MarketNpcShadow();
  const camera = new PerspectiveCamera(60, 1, 0.1, 100);
  const group = new Group();
  group.position.z = 12;
  const body = new SkinnedMesh();
  const accessory = new SkinnedMesh();
  body.castShadow = true;
  group.add(body, accessory);
  shadows.begin(camera);
  shadows.prepare(group, true);
  assert.equal(body.castShadow, false);
  shadows.restore();
  assert.equal(body.castShadow, true);
  assert.equal(accessory.castShadow, false);
  assert.equal(shadows.prepare(group, false), false);
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  shadows.begin(camera);
  assert.equal(shadows.prepare(group, false), true);
  shadows.reset();
  shadows.prepare(group, true);
  assert.equal(body.castShadow, true);
  assert.equal(shadows.prepare(group, false), false);
});
