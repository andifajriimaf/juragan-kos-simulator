import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveBeforeNewGame, firstFreeSlot } from '../src/game/save/newGameArchive.ts';
import { SAVE_KEY, SAVE_SLOT_KEYS } from '../src/game/save/saveBackup.ts';
import { readSlot } from '../src/game/save/saveSlots.ts';
import { reportSaveWriteError, type SaveStorageAdapter } from '../src/game/save/saveStorage.ts';

const raw = JSON.stringify({ day: 12, rooms: [{},{},{}], money: 500, player: {}, kosName: 'Melati' });
function fixture(): SaveStorageAdapter {
  const data = new Map([[String(SAVE_KEY), raw]]);
  return {
    kind: 'web', async hydrate() {}, async flushPendingWrites() {},
    getItem: k => data.get(k) ?? null,
    setItem(k,v) { data.set(k,v); },
    removeItem(k) { data.delete(k); },
  };
}

test('first game needs no archive', async () => {
  const s = fixture();
  s.removeItem(SAVE_KEY);
  assert.ok(await archiveBeforeNewGame(s, false, 1));
  assert.equal(firstFreeSlot(s), 1);
  assert.equal(await archiveBeforeNewGame(s, true, 1), false);
});

test('keep occupied slot even without metadata and verify copy in slot 2', async () => {
  const s = fixture();
  s.setItem(SAVE_SLOT_KEYS[0], 'legacy');
  assert.equal(firstFreeSlot(s), 2);
  assert.ok(await archiveBeforeNewGame(s, true, 2));
  assert.equal(readSlot(s, 2), raw);
  assert.equal(s.getItem(SAVE_SLOT_KEYS[0]), 'legacy');
  assert.equal(s.getItem(SAVE_KEY), raw);
});

test('full or newly occupied slot stops replacement', async () => {
  const s = fixture();
  for (const k of SAVE_SLOT_KEYS) s.setItem(k, 'occupied');
  assert.equal(firstFreeSlot(s), 0);
  assert.equal(await archiveBeforeNewGame(s, true, 1), false);
  for (const k of SAVE_SLOT_KEYS) assert.equal(s.getItem(k), 'occupied');
});

for (const mode of ['quota', 'corrupt', 'native', 'lost']) {
  test('block new game on ' + mode, async () => {
    const s = fixture();
    if (mode === 'quota') s.setItem = () => { throw Error('quota'); };
    if (mode === 'corrupt') s.setItem(SAVE_KEY,'bad');
    if (mode === 'lost') s.setItem = () => {};
    if (mode === 'native') s.flushPendingWrites = async () => {
      if (s.getItem(SAVE_SLOT_KEYS[0])) reportSaveWriteError({ key: SAVE_SLOT_KEYS[0], operation: 'write', error: Error() });
    };
    assert.equal(await archiveBeforeNewGame(s, true, 1), false);
    assert.equal(s.getItem(SAVE_KEY), mode === 'corrupt' ? 'bad' : raw);
  });
}
