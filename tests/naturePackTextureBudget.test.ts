import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { applyGltfTextureBudget, computeBudgetedTextureSize } from '../src/world/gltfTextureBudget.ts';

test('computeBudgetedTextureSize menjaga rasio & membatasi sisi terpanjang', () => {
  assert.deepEqual(computeBudgetedTextureSize(2048, 2048, 512), { width: 512, height: 512 });
  assert.deepEqual(computeBudgetedTextureSize(2048, 1024, 512), { width: 512, height: 256 });
  assert.deepEqual(computeBudgetedTextureSize(1024, 1024, 0), { width: 1024, height: 1024 });
  assert.deepEqual(computeBudgetedTextureSize(256, 256, 512), { width: 256, height: 256 });
  assert.deepEqual(computeBudgetedTextureSize(Number.NaN, 0, 512), { width: 1, height: 1 });
});

test('kit pohon nature-pack berbagi template & menerapkan anggaran tekstur di semua zona', () => {
  const kit = readFileSync(resolve('src/world/naturePackTrees.ts'), 'utf8');
  assert.match(kit, /applyGltfTextureBudget\(gltf\.scene, undefined, externalGltfTextureSources/);
  assert.match(kit, /sharedTemplatesPromise/);
  assert.match(kit, /geometry\.userData\.shared = true/);

  const props = readFileSync(resolve('src/world/realisticPropsLoader.ts'), 'utf8');
  assert.match(props, /loadKosTreeTemplates\(loader\)/);
  assert.match(props, /COMMON_TREE_MODEL_URLS/);
  assert.match(props, /PINE_TREE_MODEL_URL/);

  const lake = readFileSync(resolve('src/world/sideZone/leftLotTrees.ts'), 'utf8');
  assert.match(lake, /loadKosTreeTemplates\(loader\)/);

  const market = readFileSync(resolve('src/world/sideZone/marketScene.ts'), 'utf8');
  assert.match(market, /loadKosTreeTemplates\(loader, false\)/);
});

test('embedded faces with identical names remain distinct across GLTF loads', () => {
  const a = new THREE.Texture(); a.name = 'uv0';
  const b = new THREE.Texture(); b.name = 'uv0';
  const m1 = new THREE.MeshStandardMaterial({ map: a });
  const m2 = new THREE.MeshStandardMaterial({ map: b });
  applyGltfTextureBudget(new THREE.Mesh(new THREE.BoxGeometry(), m1), 512);
  applyGltfTextureBudget(new THREE.Mesh(new THREE.BoxGeometry(), m2), 512);
  assert.equal(m1.map, a);
  assert.equal(m2.map, b);
  assert.notEqual(m1.map, m2.map);
});

test('external image cache shares same URI only with identical sampling settings', () => {
  const uri = new Map([['Leaves', 'https://example.test/nature/Leaves.png']]);
  function load(colorSpace: THREE.ColorSpace, sources = uri) {
    const tex = new THREE.Texture(); tex.name = 'Leaves'; tex.colorSpace = colorSpace;
    const mat = new THREE.MeshStandardMaterial({map: tex});
    applyGltfTextureBudget(new THREE.Mesh(new THREE.BoxGeometry(), mat), 512, sources);
    return mat.map;
  }
  const first = load(THREE.SRGBColorSpace);
  assert.equal(load(THREE.SRGBColorSpace), first);
  assert.notEqual(load(THREE.NoColorSpace), first);
  assert.notEqual(load(THREE.SRGBColorSpace, new Map([['Leaves','https://example.test/other/Leaves.png']])), first);
});
