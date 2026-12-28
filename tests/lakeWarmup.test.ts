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
  scene.add(action, rain, rings, fixed);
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
  assert.equal(ring.visible, false);
  assert.deepEqual(scissor.toArray(), [1, 2, 3, 4]);
  assert.deepEqual([enabled, action.visible, rain.visible, rings.visible, fixed.frustumCulled, rod.frustumCulled],
    [false, false, false, false, false, true]);
});
