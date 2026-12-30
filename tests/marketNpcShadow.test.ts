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

test('idle camera follows moving shadows and reuses scheduled player passes', () => {
  const shadows = new MarketNpcShadow();
  shadows.begin(new PerspectiveCamera(60, 1, 0.1, 100));
  const walker = new Group();
  walker.position.z = -10;
  const draw = () => {
    shadows.reset();
    shadows.prepare(walker, true);
    shadows.restore();
  };
  draw();
  let passes = 0;
  for (let i = 0; i < 60; i++) {
    walker.position.x += 1.3 / 60;
    if (shadows.prepare(walker, false)) {
      passes++;
      draw();
    }
  }
  assert.equal(passes, 3);
  walker.position.x += 0.3;
  draw();
  walker.position.x += 0.15;
  assert.equal(shadows.prepare(walker, false), false);
  walker.position.x = -25;
  assert.equal(shadows.prepare(walker, false), true);
  draw();
  for (let i = 0; i < 10; i++) {
    walker.position.x += 0.5;
    assert.equal(shadows.prepare(walker, false), false);
  }
});

test('late arrivals, shop hours and umbrella changes invalidate visible shadows once', () => {
  const shadows = new MarketNpcShadow();
  shadows.begin(new PerspectiveCamera(60, 1, 0.1, 100));
  const seller = new Group();
  seller.position.z = -10;
  function checkRefresh() {
    assert.equal(shadows.prepare(seller, false), true);
    shadows.reset();
    shadows.prepare(seller, true);
    shadows.restore();
    assert.equal(shadows.prepare(seller, false), false);
  }
  checkRefresh();
  seller.position.z -= 0.5; // Turn from the sidewalk toward the door.
  checkRefresh();
  shadows.invalidateRain();
  checkRefresh();
  seller.visible = false;
  checkRefresh();
  shadows.invalidateRain();
  assert.equal(shadows.prepare(seller, false), false);
  seller.visible = true;
  checkRefresh();
});

test('defer a walker outside both shadow footprints and clear its trail on camera return', () => {
  const shadows = new MarketNpcShadow();
  const camera = new PerspectiveCamera(60, 1, 0.1, 100);
  const walker = new Group();
  walker.position.z = -12;
  shadows.begin(camera);
  shadows.prepare(walker, true);
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  shadows.begin(camera);
  walker.position.x = 20;
  assert.equal(shadows.prepare(walker, false), false);
  // The old footprint still lies in the original view.
  camera.rotation.y = 0;
  camera.updateMatrixWorld();
  shadows.begin(camera);
  assert.equal(shadows.prepare(walker, false), true);
});
