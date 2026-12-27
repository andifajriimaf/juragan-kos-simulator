import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { batchRoomFurniture } from '../src/world/ownerHouseBatch.ts';

// Compare every indexed vertex attribute in drawing order within each material.
function snapshot(root: THREE.Group) {
  const result = new Map<string, number[]>();
  for (const mesh of root.children) {
    assert.ok(mesh instanceof THREE.Mesh);
    const geometry: THREE.BufferGeometry = mesh.geometry;
    const key = mesh.material.uuid;
    const values = result.get(key) ?? [];
    result.set(key, values);
    const attributes = Object.keys(geometry.attributes).sort().map(k => geometry.getAttribute(k));
    const count = geometry.index?.count ?? geometry.attributes.position.count;
    for (let i = 0; i < count; i++) {
      const vertex = geometry.index?.getX(i) ?? i;
      for (const a of attributes) {
        for (let j = 0; j < a.itemSize; j++) values.push(a.getComponent(vertex, j));
      }
    }
  }
  return result;
}

for (const [name, expected] of [['ac', 5], ['bed', 8], ['basin', 8]] as const) {
  test('batch furniture GLB ' + name, async () => {
    const bytes = readFileSync('public/models/props/' + name + '.glb');
    // Node has no image decoder. Retain material identity with placeholder maps.
    const loader = new GLTFLoader().register(() => ({
      name: 'testTextures', loadTexture: async () => new THREE.Texture(),
    }));
    const { scene } = await loader.parseAsync(new Uint8Array(bytes).buffer, '');
    const before = snapshot(scene);
    const cover = scene.getObjectByName('Plane001');
    batchRoomFurniture(scene);
    assert.equal(scene.children.length, expected);
    assert.deepEqual(snapshot(scene), before);
    if (name === 'bed') {
      assert.ok(cover);
      assert.equal(scene.getObjectByName('Plane001'), cover);
    }
  });
}
