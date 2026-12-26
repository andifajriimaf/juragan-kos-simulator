import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_FURNITURE_TYPES,
  createEmptyFurniture,
  migrateFurniture,
  normalizeFurniturePos,
} from '../src/game/core/furniture.ts';
import { FURNITURE_CATALOG } from '../src/data/data.ts';

test('legacy array saves mark owned furniture as true', () => {
  const f = migrateFurniture(['kasur', 'ac', 'tidak_ada']);
  assert.equal(f.kasur, true);
  assert.equal(f.ac, true);
  assert.equal(f.kipas, false);
  for (const k of ALL_FURNITURE_TYPES) assert.equal(typeof f[k], 'boolean');
});

test('record saves are converted to booleans', () => {
  const f = migrateFurniture({ kasur: true, meja: 1, ac: 0 });
  assert.equal(f.kasur, true);
  assert.equal(f.meja, true);
  assert.equal(f.ac, false);
});

test('unknown or missing data falls back to an empty set', () => {
  for (const raw of [null, undefined, 42, 'x', {}]) {
    const f = migrateFurniture(raw);
    for (const k of ALL_FURNITURE_TYPES) assert.equal(f[k], false);
  }
});

test('createEmptyFurniture can include a basic bed', () => {
  assert.equal(createEmptyFurniture().kasur, false);
  assert.equal(createEmptyFurniture(true).kasur, true);
});

test('setiap furnitur di katalog punya entri di ALL_FURNITURE_TYPES & createEmptyFurniture', () => {
  const empty = createEmptyFurniture();
  for (const item of FURNITURE_CATALOG) {
    assert.ok(
      ALL_FURNITURE_TYPES.includes(item.id),
      `furnitur "${item.id}" ada di katalog tapi tidak di ALL_FURNITURE_TYPES`
    );
    assert.equal(
      typeof empty[item.id],
      'boolean',
      `furnitur "${item.id}" tidak ada di createEmptyFurniture`
    );
  }
});

test('normalizeFurniturePos memvalidasi, membatasi, & membuang data tata letak rusak', () => {
  for (const raw of [null, undefined, 42, 'x', [], {}]) {
    assert.equal(normalizeFurniturePos(raw), undefined);
  }
  const out = normalizeFurniturePos({
    kasur: { dx: 9, dz: -9, ry: 7 },
    meja: { dx: 0.5, dz: -0.25, ry: 0.1 },
    ac: { dx: 'rusak', dz: 0, ry: 0 },
    entri_aneh: { dx: 1, dz: 1, ry: 1 },
  });
  assert.ok(out);
  assert.deepEqual(out.kasur, { dx: 2.5, dz: -3.5, ry: Math.PI });
  assert.deepEqual(out.meja, { dx: 0.5, dz: -0.25, ry: 0.1 });
  assert.equal(out.ac, undefined);
  assert.equal((out as Record<string, unknown>).entri_aneh, undefined);
});
