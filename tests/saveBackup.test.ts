import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rotateBackup, SAVE_BACKUP_KEYS, SAVE_KEY } from '../src/game/save/saveBackup.ts';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

test('nothing happens when there is no current save', () => {
  const s = memoryStorage();
  rotateBackup(s);
  assert.equal(s.map.size, 0);
});

test('each rotation shifts older saves down the ring', () => {
  const s = memoryStorage();
  for (const v of ['a', 'b', 'c', 'd']) {
    s.setItem(SAVE_KEY, v);
    rotateBackup(s);
  }
  assert.equal(s.getItem(SAVE_BACKUP_KEYS[0]), 'd');
  assert.equal(s.getItem(SAVE_BACKUP_KEYS[1]), 'c');
  assert.equal(s.getItem(SAVE_BACKUP_KEYS[2]), 'b');
});

test('existing backups are left alone when there is no main save', () => {
  const s = memoryStorage();
  s.setItem(SAVE_BACKUP_KEYS[1], 'old');
  rotateBackup(s);
  assert.equal(s.getItem(SAVE_BACKUP_KEYS[0]), null);
  assert.equal(s.getItem(SAVE_BACKUP_KEYS[1]), 'old');
});
