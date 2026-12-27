import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setMarketRigBounds } from '../src/world/sideZone/marketRigBounds.ts';
import { batchRigidChildren } from '../src/world/rigidBatches.ts';
import { createPalmUmbrellaMesh, disposeHandPropTextures } from '../src/world/handPropMeshes.ts';

test('market rig can leave the camera and return without hiding its hitbox', () => {
  const root = new THREE.Group();
  const hit = new THREE.Mesh();
  const skin = new THREE.SkinnedMesh();
  skin.frustumCulled = false;
  skin.scale.setScalar(0.01);
  skin.position.set(0.1, -0.2, 0);
  root.add(hit, skin);
  setMarketRigBounds(root, 1.7);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 40);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  for (const [x, expected] of [[20, false], [3.5, true], [0, true]] as const) {
    root.position.set(x, -0.85, -5);
    root.updateMatrixWorld();
    assert.equal(frustum.intersectsObject(skin), expected);
    assert.ok(root.visible && hit.visible && skin.frustumCulled);
  }
});

test('market gate batches preserve instance positions, shadow flags and material boundaries', () => {
  const root = new THREE.Group();
  const geometry = new THREE.BoxGeometry();
  const mat = new THREE.MeshStandardMaterial();
  const parts = new THREE.InstancedMesh(geometry, mat, 2);
  parts.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-3, 0, 0));
  parts.setMatrixAt(1, new THREE.Matrix4().makeTranslation(3, 0, 0));
  parts.position.y = 2;
  const shadow = new THREE.Mesh(geometry, mat);
  shadow.castShadow = true;
  const different = new THREE.Mesh(geometry, mat.clone());
  root.add(parts, new THREE.Mesh(geometry, mat), shadow, different);
  const before = new THREE.Box3().setFromObject(root);
  batchRigidChildren(root);
  assert.equal(root.children.length, 3);
  assert.ok(root.children.includes(shadow) && root.children.includes(different));
  assert.ok(before.equals(new THREE.Box3().setFromObject(root)));
});

test('folded and open palm umbrellas retain all triangles, textures and joint transforms', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true,
    value: { createElement: () => ({ getContext: () => null }) } });
  try {
    const original = createPalmUmbrellaMesh(0x339966);
    const merged = createPalmUmbrellaMesh(0x339966, true);
    function stats(group: THREE.Group) {
      let triangles = 0, calls = 0;
      group.traverse(m => {
        if (m instanceof THREE.Mesh) {
          triangles += (m.geometry.index?.count ?? m.geometry.attributes.position.count)/3;
          calls++;
        }
      });
      return { triangles, calls };
    }
    assert.equal(stats(merged.group).triangles, stats(original.group).triangles);
    assert.equal(stats(merged.group).calls, 6);
    assert.equal(merged.canopyMat.bumpMap, original.canopyMat.bumpMap);
    for (const lift of [0, 0.85, 1]) {
      original.setLift(lift);
      merged.setLift(lift);
      const a = new THREE.Box3().setFromObject(original.group, true);
      const b = new THREE.Box3().setFromObject(merged.group, true);
      assert.ok(a.min.distanceTo(b.min) + a.max.distanceTo(b.max) < 1e-5);
    }
  } finally {
    disposeHandPropTextures();
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});
