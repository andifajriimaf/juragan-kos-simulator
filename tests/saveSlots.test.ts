import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAVE_KEY } from '../src/game/save/saveBackup.ts';
import {
  deleteSlot,
  listSaveSlots,
  readSlot,
  saveToSlot,
  SAVE_SLOT_COUNT,
  SAVE_SLOT_KEYS,
} from '../src/game/save/saveSlots.ts';

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    map,
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const stateJson = (day: number, kosName = 'Kos Melati', rating = 3.5) =>
  JSON.stringify({ kosName, day, rating, rooms: [] });

test('three slot keys are defined', () => {
  assert.equal(SAVE_SLOT_COUNT, 3);
  assert.equal(SAVE_SLOT_KEYS.length, 3);
});

test('saveToSlot copies the active save and listSaveSlots summarizes it', () => {
  const s = fakeStorage({ [SAVE_KEY]: stateJson(12, 'Kos Berkah', 4.25) });
  assert.equal(saveToSlot(s, 1, 111), true);
  const slots = listSaveSlots(s);
  assert.equal(slots[0]?.day, 12);
  assert.equal(slots[0]?.kosName, 'Kos Berkah');
  assert.equal(slots[0]?.rating, 4.25);
  assert.equal(slots[0]?.savedAt, 111);
  assert.equal(slots[1], null);
  assert.equal(slots[2], null);
});

test('saveToSlot fails when there is no active save', () => {
  const s = fakeStorage();
  assert.equal(saveToSlot(s, 1), false);
  assert.equal(listSaveSlots(s).every((x) => x === null), true);
});

test('readSlot returns the stored state without touching the active save', () => {
  const s = fakeStorage({ [SAVE_KEY]: stateJson(3) });
  saveToSlot(s, 2);
  s.setItem(SAVE_KEY, stateJson(99));
  const raw = readSlot(s, 2);
  assert.equal(JSON.parse(raw!).day, 3);
  assert.equal(JSON.parse(s.getItem(SAVE_KEY)!).day, 99);
});

test('legacy slot that stores a raw GameState still loads', () => {
  const s = fakeStorage({ [SAVE_SLOT_KEYS[2]]: stateJson(7, 'Kos Lama', 2.5) });
  const slots = listSaveSlots(s);
  assert.equal(slots[2]?.day, 7);
  assert.equal(JSON.parse(readSlot(s, 3)!).kosName, 'Kos Lama');
});

test('corrupt slot is reported as empty and invalid index is refused', () => {
  const s = fakeStorage({ [SAVE_SLOT_KEYS[0]]: '{rusak' });
  assert.equal(listSaveSlots(s)[0], null);
  assert.equal(readSlot(s, 1), null);
  assert.equal(saveToSlot(s, 9), false);
  assert.equal(readSlot(s, 0), null);
});

test('deleteSlot empties a slot', () => {
  const s = fakeStorage({ [SAVE_KEY]: stateJson(1) });
  saveToSlot(s, 3);
  assert.notEqual(listSaveSlots(s)[2], null);
  deleteSlot(s, 3);
  assert.equal(listSaveSlots(s)[2], null);
});

test('saveToSlot stores optional custom note and trims it cleanly', () => {
  const s = fakeStorage({ [SAVE_KEY]: stateJson(15, 'Kos Berkah', 4.6) });
  assert.equal(saveToSlot(s, 2, 222, '  Sebelum beli Blok B  '), true);
  const slot = listSaveSlots(s)[1];
  assert.equal(slot?.note, 'Sebelum beli Blok B');
  assert.equal(slot?.day, 15);
  assert.equal(saveToSlot(s, 2, 333, '   '), true);
  assert.equal(listSaveSlots(s)[1]?.note, undefined);
});
