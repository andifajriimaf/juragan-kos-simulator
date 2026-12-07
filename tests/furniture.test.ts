import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_FURNITURE_TYPES,
  createEmptyFurniture,
  migrateFurniture,
} from '../src/game/furniture.ts';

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
