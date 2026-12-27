import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { CozyTenantKit } from '../src/world/cozyTenantKit.ts';

function count(root: THREE.Group) {
  let triangles = 0;
  let meshes = 0;
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    meshes++;
    triangles += (obj.geometry.index?.count ?? obj.geometry.attributes.position.count) / 3;
    assert.equal(obj.castShadow, false);
  });
  return { triangles, meshes };
}

test('tenant frame, fan, AC and chair stay within the mobile budget with either bed', () => {
  const kit = new CozyTenantKit();
  for (const premium of [false, true]) {
    const root = new THREE.Group();
    kit.bed(root, premium, new THREE.MeshStandardMaterial());
    kit.fan(root);
    kit.chair(root);
    kit.aircon(root);
    const { triangles, meshes } = count(root);
    assert.ok(triangles <= 1100, String(triangles));
    assert.equal(meshes, 6);
  }
});

test('room fans share buffers but the blade pivots animate independently', () => {
  const kit = new CozyTenantKit();
  const a = new THREE.Group();
  const b = new THREE.Group();
  const first = kit.fan(a);
  const second = kit.fan(b);
  first.rotation.z = 1;
  assert.equal(second.rotation.z, 0);
  assert.equal(first.parent, a);
  const bladeA = first.children[0];
  const bladeB = second.children[0];
  assert.ok(bladeA instanceof THREE.Mesh && bladeB instanceof THREE.Mesh);
  assert.equal(bladeA.geometry, bladeB.geometry);
  assert.equal(bladeA.material, bladeB.material);
});
