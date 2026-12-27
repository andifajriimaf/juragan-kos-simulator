import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { COZY_TREE_URL, splitCozyTrees } from '../src/world/cozyTrees.ts';
import { SeasonalFoliageSystem } from '../src/world/seasonalFoliageSystem.ts';
import { DAYS_PER_SEASON } from '../src/game/core/seasons.ts';

async function kit() {
  const bytes = Uint8Array.from(readFileSync('public/' + COZY_TREE_URL, 'latin1'), c => c.charCodeAt(0));
  const model = await new GLTFLoader().parseAsync(bytes.buffer, '');
  return splitCozyTrees(model.scene);
}

function inspect(group: THREE.Group) {
  const names: string[] = [];
  let triangles = 0;
  group.traverseVisible((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.material.visible) return;
    assert.equal(obj.material.map, null);
    assert.equal(obj.material.vertexColors, true);
    assert.equal(obj.geometry.userData.shared, true);
    names.push(obj.material.name);
    triangles += obj.geometry.index.count / 3;
  });
  return { names, triangles };
}

test('Cozy V3: rotasi empat musim, salju paksa, pulih setelah hujan, maks 800 segitiga', async () => {
  const { common, pine } = await kit();
  const group = common[0];
  assert.equal(common.length, 3);
  const foliage = new SeasonalFoliageSystem();
  const trees = [{group, scale: 1}, {group: pine, scale: 1}];
  const seasons = ['spring','summer','autumn','winter'];
  for (const i of [0,1,2,3,0]) {
    foliage.update(0.016, 1, 1 + i * DAYS_PER_SEASON, 'sunny', trees);
    const oak = inspect(group);
    assert.deepEqual(oak.names, ['cozy_bark', i === 3 ? 'cozy_snow_cap' : 'cozy_leaf_' + seasons[i]]);
    assert.ok(oak.triangles <= 800 && oak.triangles >= 500);
    assert.equal(inspect(pine).names.includes('fir_snow_cap'), i === 3);
    assert.ok(inspect(pine).triangles <= 510);
  }
  foliage.update(0.016, 2, 1, 'snow', trees);
  assert.deepEqual(inspect(group).names, ['cozy_bark', 'cozy_snow_cap']);
  foliage.update(0.016, 3, 1, 'rain', trees);
  assert.deepEqual(inspect(group).names, ['cozy_bark', 'cozy_leaf_spring']);
  foliage.dispose();
});

test('Cozy V3: kit tidak lengkap ditolak agar loader menggunakan cadangan', () => {
  assert.throws(() => splitCozyTrees(new THREE.Group()), /Bagian pohon/);
});
