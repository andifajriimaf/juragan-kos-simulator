import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildRoofEdgeLights, updateRoofEdgeLights } from '../src/world/roofEdgeLights.ts';

test('fixture lampu tepi atap dibuat sekali, berbagi material, dan menempel di grup atap', () => {
  const roofGroup = new THREE.Group();
  const refs = buildRoofEdgeLights(roofGroup, false);

  assert.equal(refs.group.parent, roofGroup);
  assert.equal(refs.group.name, 'kos-roof-edge-lights');
  const housings = refs.group.getObjectByName('kos-roof-edge-lamp-housings') as THREE.InstancedMesh;
  const bulbs = refs.group.getObjectByName('kos-roof-edge-lamp-bulbs') as THREE.InstancedMesh;
  assert.ok(housings instanceof THREE.InstancedMesh);
  assert.ok(bulbs instanceof THREE.InstancedMesh);
  assert.equal(housings.count, 5);
  assert.equal(bulbs.count, 5);
  assert.equal(bulbs.material, refs.bulbMat);
  assert.equal(housings.instanceMatrix.usage, THREE.StaticDrawUsage);
  assert.equal(bulbs.instanceMatrix.usage, THREE.StaticDrawUsage);
  assert.equal(refs.lights.length, 2);
  assert.equal(refs.bulbMat.emissiveIntensity, 0);
  for (const pl of refs.lights) {
    assert.equal(pl.visible, true);
    assert.equal(pl.intensity, 0);
  }

  // Di HP cukup satu titik cahaya (hemat GPU), fixture tetap 5.
  const mobile = buildRoofEdgeLights(new THREE.Group(), true);
  assert.equal(mobile.lights.length, 1);
});

test('lampu tepi atap menyala saat senja/malam & hujan, dan redup saat siang cerah', () => {
  const roofGroup = new THREE.Group();
  const refs = buildRoofEdgeLights(roofGroup, false);
  const material = refs.bulbMat;
  const childCount = refs.group.children.length;

  // Siang cerah: cozyGlow 0 & lampu mati — tepi atap tetap kalem (visible tetap true agar tidak recompile shader).
  updateRoofEdgeLights(refs, { cozyGlow: 0, bulbGlow: 0.35, nightLampIntensity: 0 });
  assert.equal(refs.bulbMat.emissiveIntensity, 0);
  for (const pl of refs.lights) {
    assert.equal(pl.visible, true);
    assert.equal(pl.intensity, 0);
  }

  // Malam: menyala hangat.
  updateRoofEdgeLights(refs, { cozyGlow: 0.58, bulbGlow: 1.22, nightLampIntensity: 8.5 });
  assert.ok(refs.bulbMat.emissiveIntensity > 0.5);
  for (const pl of refs.lights) {
    assert.equal(pl.visible, true);
    assert.ok(pl.intensity > 0);
  }

  // Hujan siang: tetap menyala.
  updateRoofEdgeLights(refs, { cozyGlow: 0.48, bulbGlow: 1.22, nightLampIntensity: 4.2 });
  assert.ok(refs.bulbMat.emissiveIntensity > 0);
  for (const pl of refs.lights) assert.ok(pl.intensity > 0);

  // Siang cerah lagi: kembali redup.
  updateRoofEdgeLights(refs, { cozyGlow: 0, bulbGlow: 0.35, nightLampIntensity: 0 });
  assert.equal(refs.bulbMat.emissiveIntensity, 0);
  for (const pl of refs.lights) {
    assert.equal(pl.visible, true);
    assert.equal(pl.intensity, 0);
  }

  // Tidak membuat objek/material baru tiap update.
  assert.equal(refs.bulbMat, material);
  assert.equal(refs.group.children.length, childCount);
  assert.doesNotThrow(() =>
    updateRoofEdgeLights(null, { cozyGlow: 0.58, bulbGlow: 1.22, nightLampIntensity: 8.5 })
  );
});

test('fixture naik mengikuti atap saat Lantai 2 dibuka', () => {
  const roofGroup = new THREE.Group();
  const refs = buildRoofEdgeLights(roofGroup, false);
  const bulbs = refs.group.getObjectByName('kos-roof-edge-lamp-bulbs') as THREE.InstancedMesh;
  roofGroup.position.y = 3.18;
  roofGroup.updateMatrixWorld(true);
  const matrix = new THREE.Matrix4();
  bulbs.getMatrixAt(0, matrix);
  const position = new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(roofGroup.matrixWorld);
  assert.ok(Math.abs(position.y - (3.05 + 3.18)) < 0.001);
  assert.ok(Math.abs(position.x + 5.2) < 0.001);
});
