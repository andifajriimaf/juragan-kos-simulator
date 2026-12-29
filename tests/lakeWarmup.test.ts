import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { warmLakeDraws } from '../src/world/sideZone/lakeWarmup.ts';

test('lake warmup restores visibility, culling, scissor and pending shadows after render failure', () => {
  const scene = new THREE.Scene();
  const action = new THREE.Group();
  action.name = 'left_lot_fishing_action';
  const rain = new THREE.Points();
  const rings = new THREE.Group();
  rings.name = 'lake_rain_ripples';
  action.visible = rain.visible = rings.visible = false;
  const rod = new THREE.Mesh();
  const ring = new THREE.Mesh(new THREE.RingGeometry());
  ring.visible = false;
  action.add(rod, ring);
  const fixed = new THREE.Mesh();
  fixed.frustumCulled = false;
  const batch = new THREE.Mesh();
  batch.visible = false;
  rings.add(batch);
  fixed.layers.enable(2);
  const leaves = new THREE.MeshStandardMaterial({name: 'cozy_leaf_summer', side: THREE.DoubleSide});
  const tree = new THREE.Mesh(new THREE.BoxGeometry(), leaves);
  scene.add(action, rain, rings, fixed, tree);
  const scissor = new THREE.Vector4(1, 2, 3, 4);
  let enabled = false;
  let calls = 0;
  const renderer = {
    shadowMap: { autoUpdate: false, needsUpdate: true },
    getRenderTarget: () => null,
    getScissor: (v: THREE.Vector4) => v.copy(scissor),
    getScissorTest: () => enabled,
    setScissorTest: (value: boolean) => { enabled = value; },
    setScissor: (x: THREE.Vector4 | number, y = 0, w = 0, h = 0) => {
      if (typeof x === 'number') scissor.set(x, y, w, h);
      else scissor.copy(x);
    },
    render: () => {
      calls++;
      assert.equal(fixed.layers.mask, 0);
      assert.ok(batch.visible && !batch.frustumCulled);
      assert.ok(tree.material.transparent && !tree.material.depthWrite);
      assert.notEqual(tree.material, leaves);
      assert.ok(action.visible && ring.visible && rain.visible && rings.visible && enabled);
      assert.equal(rod.frustumCulled, false);
      assert.deepEqual(scissor.toArray(), [0, 0, 0, 0]);
      throw new Error('simulated GL failure');
    },
  };
  const run = () => warmLakeDraws(renderer, scene, new THREE.PerspectiveCamera(), rain);
  run();
  assert.equal(calls, 0);
  renderer.shadowMap.needsUpdate = false;
  assert.throws(run, /simulated GL failure/);
  assert.equal(calls, 1);
  assert.equal(fixed.layers.mask, 5);
  assert.equal(tree.material, leaves);
  assert.equal(leaves.transparent, false);
  assert.equal(batch.visible, false);
  assert.equal(batch.frustumCulled, true);
  assert.equal(ring.visible, false);
  assert.deepEqual(scissor.toArray(), [1, 2, 3, 4]);
  assert.deepEqual([enabled, action.visible, rain.visible, rings.visible, fixed.frustumCulled, rod.frustumCulled],
    [false, false, false, false, false, true]);
});

test('shared dock plank scaled on Z preserves ramp geometry, normals and UVs', async () => {
  const {lakeDeckBoard} = await import('../src/world/sideZone/lakeCozyDock.ts');
  const {PIER_RAMP_LENGTH} = await import('../src/game/sideZone/lakeMapLayout.ts');
  const depth = PIER_RAMP_LENGTH / 5 - .009;
  const before = lakeDeckBoard(2.3, .07, .33);
  const after = before.clone().scale(1, 1, depth / .33);
  after.computeBoundingBox();
  assert.ok(after.boundingBox);
  assert.ok(Math.abs(after.boundingBox.max.z - after.boundingBox.min.z - depth) < 1e-6);
  assert.deepEqual(after.getAttribute('uv').array,before.getAttribute('uv').array);
  const normals=after.getAttribute('normal');
  for(let i=0;i<normals.count;i++) assert.ok(Math.abs(Math.hypot(normals.getX(i),normals.getY(i),normals.getZ(i))-1)<1e-6);
  before.dispose();
  after.dispose();
});
