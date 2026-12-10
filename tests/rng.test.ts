import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSeededRandom, getSeedFromQuery, installSeededRandom } from '../src/game/core/rng.ts';

test('createSeededRandom deterministik dan hasilnya selalu 0..1', () => {
  const a = createSeededRandom(42);
  const b = createSeededRandom(42);
  const seqA = Array.from({ length: 25 }, () => a());
  const seqB = Array.from({ length: 25 }, () => b());
  assert.deepEqual(seqA, seqB);
  for (const value of seqA) assert.ok(value >= 0 && value < 1, `nilai ${value} di luar 0..1`);

  const lain = createSeededRandom(43);
  assert.notDeepEqual(Array.from({ length: 5 }, () => lain()), seqA.slice(0, 5));
});

test('getSeedFromQuery hanya menerima angka', () => {
  assert.equal(getSeedFromQuery('?seed=42'), 42);
  assert.equal(getSeedFromQuery('?seed=-7&x=1'), -7);
  assert.equal(getSeedFromQuery('?seed=abc'), null);
  assert.equal(getSeedFromQuery('?other=1'), null);
  assert.equal(getSeedFromQuery(''), null);
});

test('installSeededRandom mengganti sumber acak & seed sama menghasilkan urutan sama', () => {
  const satu = { random: () => 0.5 };
  const dua = { random: () => 0.5 };
  installSeededRandom(2026, satu);
  installSeededRandom(2026, dua);
  assert.equal(satu.random(), dua.random());
});
