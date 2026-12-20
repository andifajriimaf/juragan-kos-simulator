import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildGardenLamps, updateGardenLamps } from '../src/world/gardenLamps.ts';

test('lampu taman dibuat sekali, berbagi material & geometri, dan ditempatkan di halaman', () => {
  const scene = new THREE.Scene();
  const refs = buildGardenLamps(scene, false);

  assert.equal(refs.group.parent, scene);
  assert.equal(refs.group.name, 'kos-garden-lamps');
  const glass = refs.group.getObjectByName('kos-garden-lamp-glass') as THREE.InstancedMesh;
  assert.ok(glass instanceof THREE.InstancedMesh);
  assert.equal(glass.count, 4);
  assert.equal(glass.material, refs.bulbMat);
  assert.equal(glass.instanceMatrix.usage, THREE.StaticDrawUsage);
  assert.equal(refs.bulbMat.emissiveIntensity, 0);
  assert.equal(refs.lights.length, 2);
  for (const pl of refs.lights) {
    assert.equal(pl.visible, true);
    assert.equal(pl.intensity, 0);
  }

  // Semua tiang berada di halaman depan (x -7.55..7.35, z -3.75..5.55).
  const matrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  for (let i = 0; i < glass.count; i++) {
    glass.getMatrixAt(i, matrix);
    pos.setFromMatrixPosition(matrix);
    assert.ok(pos.x >= -7.55 && pos.x <= 7.35, `x tiang ${i} di halaman: ${pos.x}`);
    assert.ok(pos.z >= -3.75 && pos.z <= 5.55, `z tiang ${i} di halaman: ${pos.z}`);
  }

  // Di HP cukup satu titik cahaya (hemat GPU), tiang tetap 4.
  const mobile = buildGardenLamps(new THREE.Scene(), true);
  assert.equal(mobile.lights.length, 1);
  assert.equal((mobile.group.getObjectByName('kos-garden-lamp-glass') as THREE.InstancedMesh).count, 4);
});

test('lampu taman menyala saat senja/malam & hujan, dan redup saat siang cerah', () => {
  const refs = buildGardenLamps(new THREE.Scene(), false);
  const material = refs.bulbMat;
  const childCount = refs.group.children.length;

  // Siang cerah: tidak ada glow & intensity=0 (visible tetap true agar tidak recompile shader).
  updateGardenLamps(refs, { cozyGlow: 0, bulbGlow: 0.35, nightLampIntensity: 0 });
  assert.equal(refs.bulbMat.emissiveIntensity, 0);
  for (const pl of refs.lights) {
    assert.equal(pl.visible, true);
    assert.equal(pl.intensity, 0);
  }

  // Senja awal: intensitas lampu mulai naik pelan sebelum cozyGlow penuh.
  updateGardenLamps(refs, { cozyGlow: 0, bulbGlow: 1.22, nightLampIntensity: 1.6 });
  assert.ok(refs.bulbMat.emissiveIntensity > 0);
  for (const pl of refs.lights) assert.ok(pl.intensity > 0);

  // Malam: menyala hangat.
  updateGardenLamps(refs, { cozyGlow: 0.58, bulbGlow: 1.22, nightLampIntensity: 8.5 });
  assert.ok(refs.bulbMat.emissiveIntensity > 0.5);
  for (const pl of refs.lights) {
    assert.equal(pl.visible, true);
    assert.ok(pl.intensity > 0);
  }

  // Hujan siang: tetap menyala.
  updateGardenLamps(refs, { cozyGlow: 0.48, bulbGlow: 1.22, nightLampIntensity: 4.2 });
  assert.ok(refs.bulbMat.emissiveIntensity > 0);
  for (const pl of refs.lights) assert.ok(pl.intensity > 0);

  // Siang cerah lagi: kembali redup.
  updateGardenLamps(refs, { cozyGlow: 0, bulbGlow: 0.35, nightLampIntensity: 0 });
  assert.equal(refs.bulbMat.emissiveIntensity, 0);
  for (const pl of refs.lights) {
    assert.equal(pl.visible, true);
    assert.equal(pl.intensity, 0);
  }

  // Tidak membuat objek/material baru tiap update.
  assert.equal(refs.bulbMat, material);
  assert.equal(refs.group.children.length, childCount);
  assert.doesNotThrow(() =>
    updateGardenLamps(null, { cozyGlow: 0.58, bulbGlow: 1.22, nightLampIntensity: 8.5 })
  );
});
