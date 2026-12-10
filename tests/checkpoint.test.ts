import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHECKPOINT_KEY,
  clearCheckpoint,
  readCheckpoint,
  stripLegacyCheckpoint,
  writeCheckpoint,
} from '../src/game/save/checkpoint.ts';

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

test('checkpoint ditulis di kunci sendiri, bukan di state', () => {
  const s = fakeStorage();
  writeCheckpoint(s, 4, '{"day":12}', 1000);
  const saved = readCheckpoint(s);
  assert.equal(saved?.level, 4);
  assert.equal(saved?.state, '{"day":12}');
  assert.equal(saved?.savedAt, 1000);
  assert.ok(s.getItem(CHECKPOINT_KEY));
});

test('checkpoint kosong / rusak dianggap tidak ada', () => {
  const s = fakeStorage();
  assert.equal(readCheckpoint(s), null);
  s.setItem(CHECKPOINT_KEY, '{bukan json');
  assert.equal(readCheckpoint(s), null);
  s.setItem(CHECKPOINT_KEY, JSON.stringify({ level: 'x', state: 1 }));
  assert.equal(readCheckpoint(s), null);
});

test('clearCheckpoint menghapus checkpoint', () => {
  const s = fakeStorage();
  writeCheckpoint(s, 2, '{}');
  clearCheckpoint(s);
  assert.equal(readCheckpoint(s), null);
});

test('stripLegacyCheckpoint membuang field checkpoint lama dari save', () => {
  const legacy = { kosName: 'Kos', chapterCheckpointJson: '{"a":1}', chapterCheckpointLevel: 3 };
  const clean = stripLegacyCheckpoint(legacy);
  assert.equal('chapterCheckpointJson' in clean, false);
  assert.equal('chapterCheckpointLevel' in clean, false);
  assert.equal(clean.kosName, 'Kos');
  // save yang sudah bersih dikembalikan apa adanya
  const already: { kosName: string; chapterCheckpointJson?: string; chapterCheckpointLevel?: number } = { kosName: 'Kos' };
  assert.equal(stripLegacyCheckpoint(already), already);
});
