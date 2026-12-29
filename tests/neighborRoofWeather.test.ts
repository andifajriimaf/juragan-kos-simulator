import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  attachNeighborCanopySnowCap,
  attachNeighborRoofSnowCap,
  updateNeighborRoofSnowCaps,
  type NeighborRoofSnowRefs,
} from '../src/world/snowDeco.ts';
import {
  attachNeighborHouseRunoff,
  createNeighborRoofRunoffRefs,
  updateNeighborRoofRunoff,
} from '../src/world/roofRunoff.ts';

test('tutup salju genteng & kanopi rumah seberang ikut parent, terangkat anti z-fighting, & hanya tampil saat salju', () => {
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.25, 4), new THREE.MeshStandardMaterial());
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.12, 1.55), new THREE.MeshStandardMaterial());
  const roofCap = attachNeighborRoofSnowCap(roof, 5.6, 2.25);
  const canopyCap = attachNeighborCanopySnowCap(canopy, 6.1, 1.45);

  assert.equal(roofCap.parent, roof, 'salju atap tetangga ikut parent genteng agar otomatis sembunyi saat occlusion');
  assert.equal(canopyCap.parent, canopy, 'salju kanopi tetangga ikut parent kanopi');
  assert.ok(roofCap.position.y >= 0.05, 'salju genteng terangkat cukup tinggi untuk mencegah z-fighting');
  assert.ok(canopyCap.position.y >= 0.08, 'salju kanopi terangkat di atas bidang kanopi');
  assert.equal(roofCap.visible, false);
  assert.equal(canopyCap.visible, false);

  const refs: NeighborRoofSnowRefs = { caps: [roofCap, canopyCap], lastVisible: false };
  updateNeighborRoofSnowCaps(refs, true);
  assert.equal(roofCap.visible, true);
  assert.equal(canopyCap.visible, true);
  updateNeighborRoofSnowCaps(refs, false);
  assert.equal(roofCap.visible, false);
  assert.equal(canopyCap.visible, false);
  updateNeighborRoofSnowCaps(null, true);
});

test('cucuran air hujan atap rumah seberang tampil & mengalir saat hujan lalu bersih saat kering', () => {
  const prevDoc = globalThis.document;
  (globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({
      width: 64,
      height: 64,
      getContext: () => ({
        fillStyle: '',
        fillRect: () => {},
      }),
    }),
  };
  try {
    const refs = createNeighborRoofRunoffRefs();
    const house = new THREE.Group();
    const runoffGroup = attachNeighborHouseRunoff(refs, house, 7.0, 3.5, 5.2);

    assert.equal(runoffGroup.parent, house);
    assert.equal(runoffGroup.children.length, 1);
    assert.ok(refs.material.forceSinglePass);
    assert.equal(runoffGroup.visible, false);
    assert.equal(refs.material.opacity, 0);

    const startOffsetY = refs.material.map?.offset.y ?? 0;
    updateNeighborRoofRunoff(refs, 0.1, true, true);
    assert.equal(runoffGroup.visible, true);
    assert.ok(refs.material.opacity > 0.3);
    assert.notEqual(refs.material.map?.offset.y, startOffsetY, 'tekstur cucuran mengalir saat hujan');

    updateNeighborRoofRunoff(refs, 0.1, false, true);
    assert.equal(runoffGroup.visible, false);
    assert.equal(refs.material.opacity, 0);
  } finally {
    (globalThis as unknown as { document: unknown }).document = prevDoc;
  }
});

test('environmentBuilder menandai material genteng & kanopi rumah seberang mutable serta mendaftarkannya ke rainWetExt', () => {
  const src = fs.readFileSync(path.resolve('src/world/environmentBuilder.ts'), 'utf8');
  assert.match(
    src,
    /const roofMat = host\.mat\(h\.roof,\s*0\.76,\s*roofTex,\s*true\);\s*\n\s*host\.addRainWetExt\?\.\(roofMat\);/,
    'genteng rumah seberang harus mutable=true dan didaftarkan ke addRainWetExt'
  );
  assert.match(
    src,
    /const hCanopyMat = host\.mat\(0xd5a888,\s*0\.76,\s*roofTex,\s*true\);\s*\n\s*host\.addRainWetExt\?\.\(hCanopyMat\);/,
    'kanopi teras rumah seberang harus mutable=true dan didaftarkan ke addRainWetExt'
  );
  assert.doesNotMatch(
    src,
    /attachNeighborRoofSnowCap\(roof,/,
    'genteng rumah seberang tidak memasang tutup salju'
  );
  assert.match(
    src,
    /attachNeighborHouseRunoff\(neighborRunoff,/,
    'rumah seberang harus dipasang cucuran air hujan'
  );
});
