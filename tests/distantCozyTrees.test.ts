import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildDistantCozyTrees, DistantCrowns } from '../src/world/distantCozyTrees.ts';
import { SeasonalFoliageSystem } from '../src/world/seasonalFoliageSystem.ts';
import { DAYS_PER_SEASON } from '../src/game/core/seasons.ts';

test('latar Cozy memakai dua batch, berubah warna dan pulih setelah hujan tanpa memindah batang', () => {
  const scene = new THREE.Scene();
  buildDistantCozyTrees(scene, [[-36, -24, 1.05], [26, -28, 1.05]]);
  const [bark, crowns] = scene.children;
  assert.equal(scene.children.length, 2);
  if (!(bark instanceof THREE.InstancedMesh) || !(crowns instanceof DistantCrowns)) throw Error('batch');
  assert.equal(crowns.count, 12);
  assert.equal(bark.count, 6);
  const triangles = (crowns.geometry.index!.count * crowns.count + bark.geometry.index!.count * bark.count) / 3;
  assert.ok(triangles <= 2 * 180);
  const system = new SeasonalFoliageSystem();
  system.init(scene);
  const trunk = bark.instanceMatrix.array.slice();
  const full = crowns.instanceMatrix.array.slice();
  const version = crowns.instanceMatrix.version;
  const colors = new Set<number>();
  const color = new THREE.Color();
  for (let i = 0; i < 4; i++) {
    system.update(1, 1, i * DAYS_PER_SEASON + 1, 'sunny', []);
    crowns.getColorAt(0, color);
    colors.add(color.getHex());
  }
  assert.equal(colors.size, 4);
  assert.deepEqual(crowns.instanceMatrix.array, full);
  system.update(1, 1, 1, 'rain', []);
  assert.deepEqual(crowns.instanceMatrix.array, full);
  assert.deepEqual(bark.instanceMatrix.array, trunk);
  assert.equal(crowns.instanceMatrix.version, version);
  system.dispose();
});
