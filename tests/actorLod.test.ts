import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { attachActorLod } from '../src/world/characters/actorLod.ts';

test('actor LOD keeps original rig up close, shares vertices and releases reduced indices', async () => {
  await MeshoptDecoder.ready;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(parser => ({
    name: 'geometry-only',
    async beforeRoot() {
      for (const mesh of parser.json.meshes) {
        for (const primitive of mesh.primitives) delete primitive.material;
      }
    },
  }));
  const camera = new THREE.PerspectiveCamera();
  let requests = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async path => {
    requests++;
    return new Response(Uint8Array.from(readFileSync('public/' + path)));
  };
  try {
    let count = 0;
    for (const folder of ['characters', 'npcs', 'warga', 'smooth', 'pets', 'market-v4']) {
      for (const { name: file } of readdirSync('public/models/' + folder, { withFileTypes: true })) {
        if (!file.endsWith('.glb') || file === 'shops.glb') continue;
        const path = './models/' + folder + '/' + file;
        const bytes = readFileSync('public/' + path);
        const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
        const skins: THREE.SkinnedMesh[] = [];
        scene.traverse(node => {
          if (node instanceof THREE.SkinnedMesh) skins.push(node);
        });
        const near = skins.map(s => s.geometry);
        const root = new THREE.Group();
        const lod = attachActorLod(root, scene, path + '?v=4');
        assert.ok(lod, file);
        root.add(scene);
        const move = (distance: number) => {
          camera.position.z = distance;
          camera.updateMatrixWorld();
          lod.update(camera);
        };
        move(3);
        assert.equal(requests, count);
        move(16);
        assert.equal(skins[0].geometry, near[0]);
        await new Promise(resolve => setTimeout(resolve, 0));
        move(16);
        const far = skins.map(s => s.geometry);
        const total = (list: THREE.BufferGeometry[]) => list.reduce((sum, g) => sum + g.index!.count, 0);
        assert.ok(total(far) < total(near) * 0.65, file);
        move(folder === 'pets' ? 7 : 10);
        skins.forEach((skin, i) => {
          assert.equal(skin.geometry, far[i]);
          assert.equal(far[i].attributes.position, near[i].attributes.position);
          assert.equal(far[i].attributes.skinWeight, near[i].attributes.skinWeight);
        });
        move(3);
        skins.forEach((skin, i) => assert.equal(skin.geometry, near[i]));
        let disposed = 0;
        far.forEach(g => g.addEventListener('dispose', () => disposed++));
        near.forEach(g => g.dispose());
        assert.equal(disposed, far.length);
        count++;
      }
    }
    assert.ok(count >= 43);
  } finally {
    globalThis.fetch = original;
  }
});

test('unavailable or stale distant geometry keeps the full model and avoids repeated requests', async () => {
  let requests = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async path => {
    requests++;
    return new Response(new Uint8Array(16));
  };
  try {
    const root = new THREE.Group();
    const model = new THREE.Group();
    const geo = new THREE.BoxGeometry();
    const skin = new THREE.SkinnedMesh(geo);
    model.add(skin);
    const lod = attachActorLod(root, model, './models/npcs/sari.glb');
    assert.ok(lod);
    const camera = new THREE.PerspectiveCamera();
    camera.position.z = 14;
    camera.updateMatrixWorld();
    camera.zoom = 2;
    lod.update(camera);
    assert.equal(requests, 0);
    camera.zoom = 1;
    lod.update(camera);
    await new Promise(resolve => setTimeout(resolve, 0));
    lod.update(camera);
    assert.equal(requests, 1);
    assert.equal(skin.geometry, geo);
    geo.dispose();
  } finally {
    globalThis.fetch = original;
  }
});
