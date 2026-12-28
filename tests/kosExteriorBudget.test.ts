import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KosTreeBatches } from '../src/world/kosTreeBatches.ts';
import { selectCozyLeaves } from '../src/world/cozyTrees.ts';
import { buildCozyDispenser } from '../src/world/cozyDispenser.ts';
import { setRigBounds } from '../src/world/rigBounds.ts';
import { batchBuildingBoxes, refreshBoxBatch } from '../src/world/buildingBoxBatch.ts';

test('perimeter trees keep per-tree culling, wind, seasonal layers and offscreen shadows', () => {
  const scene = new THREE.Scene();
  const before = scene.onBeforeRender;
  const trees = new KosTreeBatches(scene);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 60);
  const geometry = new THREE.BoxGeometry();
  const mounts = [-6, 6].map(z => {
    const root = new THREE.Group();
    root.position.z = z;
    const leaf = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name: 'cozy_leaf_summer' }));
    leaf.castShadow = true;
    const snow = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name: 'cozy_snow_cap' }));
    snow.visible = false;
    scene.add(root.add(leaf, snow));
    return { root, leaf, snow };
  });
  trees.add(mounts.map(m => m.root));
  const leaves = scene.getObjectByName('kos-tree-cozy_leaf_summer');
  const caps = scene.getObjectByName('kos-tree-cozy_snow_cap');
  assert.ok(leaves instanceof THREE.InstancedMesh && caps instanceof THREE.InstancedMesh);
  assert.ok(mounts.every(m => !m.root.visible));
  mounts[0].leaf.rotation.z = 0.035;
  scene.updateMatrixWorld();
  trees.sync(camera, true);
  const actual = new THREE.Matrix4();
  leaves.getMatrixAt(0, actual);
  assert.ok(Math.abs(actual.elements[1] - Math.sin(0.035)) < 1e-6);
  assert.equal(leaves.count, 1);
  assert.equal(caps.visible, false);
  Reflect.apply(leaves.onBeforeShadow, leaves, []);
  assert.equal(leaves.count, 2);
  Reflect.apply(leaves.onAfterShadow, leaves, []);
  assert.equal(leaves.count, 1);
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  trees.sync(camera, false);
  leaves.getMatrixAt(0, actual);
  assert.equal(actual.elements[14], 6);
  for (const { leaf, snow } of mounts) {
    selectCozyLeaves(leaf.material, 'winter', false);
    snow.visible = false;
  }
  trees.sync(camera, false);
  assert.equal(leaves.visible, true);
  assert.equal(caps.visible, false);
  trees.dispose();
  assert.equal(scene.onBeforeRender, before);
});

test('legacy tree fallbacks stay visible and unbatched', () => {
  const scene = new THREE.Scene();
  const mount = new THREE.Group().add(new THREE.Mesh());
  scene.add(mount);
  const trees = new KosTreeBatches(scene);
  trees.add([mount]);
  assert.ok(mount.visible);
  assert.equal(scene.children.length, 1);
  trees.dispose();
});

test('seated street rider follows the bike through a camera turn', () => {
  const bike = new THREE.Group();
  const rider = new THREE.Group();
  const skin = new THREE.SkinnedMesh();
  skin.frustumCulled = false;
  rider.position.set(-0.215, 0.39, 0);
  rider.rotation.set(0.1, Math.PI / 2, 0);
  bike.add(rider.add(skin));
  setRigBounds(rider, 1.68);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 60);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  for (const z of [-10, 10, -10]) {
    bike.position.z = z;
    bike.rotation.y += Math.PI;
    bike.updateMatrixWorld();
    assert.equal(frustum.intersectsObject(skin), z < 0);
    assert.ok(skin.frustumCulled && rider.visible && bike.visible);
  }
});

test('floor shells revert to individual walls while cut away and leave glass independent', () => {
  const floor = new THREE.Group();
  const material = new THREE.MeshStandardMaterial();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.2), material);
  const glass = new THREE.Mesh(wall.geometry, new THREE.MeshStandardMaterial({ transparent: true }));
  floor.add(wall, wall.clone(), glass);
  batchBuildingBoxes(floor);
  const batch = floor.children.find(o => o instanceof THREE.InstancedMesh);
  assert.ok(batch && batch.visible && !wall.parent?.visible);
  assert.equal(glass.parent, floor);
  wall.visible = false;
  refreshBoxBatch(wall);
  assert.ok(!batch.visible && wall.parent?.visible);
  wall.visible = true;
  refreshBoxBatch(wall);
  assert.ok(batch.visible && !wall.parent?.visible);
});

test('galon uses only three draws, one small label and a translucent jug', t => {
  const ctx = new Proxy({}, { get: () => () => undefined });
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: { createElement: () => ({ getContext: () => ctx }) },
  });
  t.after(() => { Reflect.deleteProperty(globalThis, 'document'); });
  const root = new THREE.Group();
  buildCozyDispenser(root);
  const meshes = root.children.filter(o => o instanceof THREE.Mesh);
  assert.equal(meshes.length, 3);
  assert.ok(meshes.every(m => !Array.isArray(m.material)));
  assert.equal(meshes.filter(m => m.material.transparent).length, 1);
  assert.equal(meshes.filter(m => m.material.map).length, 1);
  assert.ok(meshes.reduce((sum, m) => sum + m.geometry.index.count / 3, 0) <= 500);
  const bounds = new THREE.Box3().setFromObject(root);
  assert.ok(bounds.min.y >= -0.001 && bounds.max.y < 1.56 && bounds.max.z <= 0.26);
});
