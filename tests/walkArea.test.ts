import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampWalkArea, WALK_AREA } from '../src/world/walkArea.ts';

test('clampWalkArea menjaga target tetap di area jalan & tidak menembus batas luar', () => {
  assert.deepEqual(clampWalkArea(0, 2, false), { x: 0, z: 2 });
  // Di luar batas X/Z dunia: X dipotong ke batas, lalu karena X di luar petak kos,
  // Z diturunkan ke jalan (roadZ) supaya pemain tidak berhenti di pagar.
  assert.deepEqual(clampWalkArea(-999, 0, true), { x: WALK_AREA.minX, z: WALK_AREA.roadZ });
  assert.deepEqual(clampWalkArea(999, 0, true), { x: WALK_AREA.maxX, z: WALK_AREA.roadZ });
  assert.deepEqual(clampWalkArea(0, -999, true), { x: 0, z: WALK_AREA.minZ });
  assert.deepEqual(clampWalkArea(0, 999, true), { x: 0, z: WALK_AREA.maxZ });
});

test('sebelum Lahan Blok B dibeli, target ke arah Blok B diturunkan ke jalan (z = 6.35)', () => {
  // Tap ke taman/Blok B (x jauh di kanan petak) harus mendarat di jalan, bukan di dalam petak
  assert.equal(clampWalkArea(15, 0, false).z, WALK_AREA.roadZ);
  assert.equal(clampWalkArea(15, 0, false).x, 15);
  // Setelah dibeli, target yang sama boleh masuk Blok B
  assert.deepEqual(clampWalkArea(15, 0, true), { x: 15, z: 0 });
  // Di jalan (z >= 6.35) tidak diubah walau x jauh
  assert.deepEqual(clampWalkArea(15, 8, false), { x: 15, z: 8 });
});
