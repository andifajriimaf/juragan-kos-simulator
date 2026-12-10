import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeSaveCode, encodeSaveCode, isValidSaveState } from '../src/game/save/saveCode.ts';

const sample = {
  kosName: 'Kos Berkah',
  day: 12,
  money: 1_250_000,
  player: { name: 'Ibu Kos', gender: 'female' },
  rooms: [{ id: 101 }, { id: 102 }, { id: 103 }],
};

test('a save code round-trips, including non-ASCII text', () => {
  const state = { ...sample, kosName: 'Kos Mawar — Jl. Cempaka' };
  const decoded = decodeSaveCode(encodeSaveCode(state)) as typeof state;
  assert.deepEqual(decoded, state);
});

test('imported saves need rooms, day, money, and player', () => {
  assert.equal(isValidSaveState(sample), true);
  assert.equal(isValidSaveState({ ...sample, rooms: [] }), false);
  assert.equal(isValidSaveState({ ...sample, rooms: undefined }), false);
  assert.equal(isValidSaveState({ ...sample, player: undefined }), false);
  assert.equal(isValidSaveState({ ...sample, day: 0 }), false);
  assert.equal(isValidSaveState({ ...sample, money: Number.NaN }), false);
  assert.equal(isValidSaveState(null), false);
  assert.equal(isValidSaveState('bukan save'), false);
});

test('truncated or garbage codes throw instead of returning junk', () => {
  const code = encodeSaveCode(sample);
  assert.throws(() => decodeSaveCode(code.slice(0, Math.floor(code.length / 2))));
  assert.throws(() => decodeSaveCode('bukan-base64-json'));
  assert.throws(() => decodeSaveCode(''));
});
