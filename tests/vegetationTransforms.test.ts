import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cacheVegetationTransforms } from '../src/world/vegetationTransforms.ts';
import { SeasonalFoliageSystem } from '../src/world/seasonalFoliageSystem.ts';
import { getSeasonForDay } from '../src/game/core/seasons.ts';

test('vegetasi statis mengikuti induk tanpa menghitung ulang matriks lokal', () => {
  const parent = new THREE.Group();
  const root = new THREE.Group();
  const leaf = new THREE.Mesh();
  root.add(leaf);
  root.scale.setScalar(1.25);
  root.rotation.y = 0.72;
  leaf.position.set(1, 2, 3);
  const reference = root.clone();
  parent.add(root, reference);
  cacheVegetationTransforms(root, false);
  let updates = 0;
  root.traverse(node => {
    const update = node.updateMatrix.bind(node);
    node.updateMatrix = () => { updates++; update(); };
  });
  for (let i = 0; i < 60; i++) {
    parent.rotation.y = i / 60;
    root.visible = i % 2 === 0;
    parent.updateMatrixWorld();
    assert.deepEqual(leaf.matrixWorld.elements, reference.children[0].matrixWorld.elements);
  }
  assert.equal(updates, 0);
});

test('angin kos mempertahankan rotasi, posisi dan urutan Euler asli', () => {
  const group = new THREE.Group();
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  leaf.rotation.set(0, 0.8, 0, 'YXZ');
  group.add(leaf);
  cacheVegetationTransforms(group, true);
  const system = new SeasonalFoliageSystem();
  const reference = leaf.clone();
  const season = getSeasonForDay(1);
  for (const weather of ['sunny', 'rain'] as const) {
    const rain = weather === 'rain';
    const amp = season.windAmp * (rain ? 1.9 : 1);
    const freq = season.windSpeed * (rain ? 1.45 : 1);
    for (let t = 0; t < 3; t += 0.25) {
      system.update(0.25, t, 1, weather, [{ group, scale: 1 }]);
      group.updateMatrixWorld();
      const wave = Math.sin(t * freq);
      const wave2 = Math.cos(t * (freq * 0.77));
      reference.rotation.z = wave * amp;
      reference.rotation.x = wave2 * (amp * 0.55);
      reference.position.x = (rain ? 0.025 : 0) + wave * (amp * 1.4);
      reference.position.z = wave2 * (amp * 0.9);
      reference.updateMatrixWorld();
      assert.deepEqual(leaf.matrixWorld.elements, reference.matrixWorld.elements);
    }
  }
});
