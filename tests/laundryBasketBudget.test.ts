import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BoxGeometryCache } from '../src/world/geometryCache.ts';
import { buildLaundryBasketMesh, type LaundryBasketMeshHost } from '../src/world/laundryBasketMesh.ts';
import { removeAndDispose } from '../src/world/disposeObject.ts';

function setup() {
  const boxes = new BoxGeometryCache();
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const host: LaundryBasketMeshHost = {
    mat(color, roughness) {
      const key = [color, roughness].join('/');
      const cached = materials.get(key);
      if (cached) return cached;
      const mat = new THREE.MeshStandardMaterial({ color, roughness });
      mat.userData.shared = true;
      materials.set(key, mat);
      return mat;
    },
    addBox(w, h, d, x, y, z, material, parent) {
      const box = new THREE.Mesh(boxes.get(w, h, d), material);
      box.position.set(x, y, z);
      box.receiveShadow = true;
      parent?.add(box);
      return box;
    },
  };
  function dispose() {
    boxes.dispose();
    for (const mat of materials.values()) mat.dispose();
  }
  return { host, boxes, materials, dispose };
}

test('dirty and folded laundry keep every triangle, shadow flags and two layers of clear wrap', () => {
  const { host, dispose } = setup();
  for (const clean of [false, true]) {
    for (let count = 1; count <= 4; count++) {
      const basket = buildLaundryBasketMesh(host, clean, count);
      const opacity: number[] = [];
      let draws = 0, triangles = 0, receiving = 0;
      basket.traverseVisible(mesh => {
        if (!(mesh instanceof THREE.Mesh)) return;
        assert.ok(mesh.material instanceof THREE.MeshStandardMaterial);
        assert.equal(mesh.castShadow, false);
        if (mesh.material.transparent) opacity.push(mesh.material.opacity);
        const n = (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
        draws++;
        triangles += n;
        if (mesh.receiveShadow) receiving += n;
      });
      assert.equal(triangles, clean ? 324 + 48 * count : 752 + 160 * count);
      assert.equal(receiving, clean ? 36 + 48 * count : 24);
      assert.equal(draws, (clean ? 6 : 5) + count);
      assert.deepEqual(opacity, clean ? [0.38, 0.52] : []);
      removeAndDispose(null, basket);
    }
  }
  dispose();
});

test('exchanging a basket frees its batches without disposing shared boxes or clothing materials', () => {
  const { host, boxes, materials, dispose } = setup();
  const customer = new THREE.Group();
  const dirty = buildLaundryBasketMesh(host, false, 4);
  const clean = buildLaundryBasketMesh(host, true, 4);
  customer.add(dirty);
  let released = 0, shared = 0;
  dirty.traverse(mesh => {
    if (mesh instanceof THREE.Mesh) mesh.geometry.addEventListener('dispose', () => released++);
  });
  for (const mat of materials.values()) mat.addEventListener('dispose', () => shared++);
  boxes.get(0.032, 0.052, 0.095).addEventListener('dispose', () => shared++);
  removeAndDispose(customer, dirty);
  customer.add(clean);
  assert.equal(released, 9);
  assert.equal(dirty.parent, null);
  removeAndDispose(null, customer);
  assert.equal(shared, 0);
  dispose();
  assert.equal(shared, materials.size + 1);
});
