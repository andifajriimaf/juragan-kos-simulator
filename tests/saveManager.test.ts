import { WebLocalStorageAdapter } from '../src/game/save/saveStorage.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEnvelope, unwrapStateJson, isPlausibleGameState, SaveManager, SLOT_META_INDEX_KEY } from '../src/game/save/saveManager.ts';
import { listSaveSlots, saveToSlot, readSlot, deleteSlot, SAVE_SLOT_KEYS } from '../src/game/save/saveSlots.ts';
import { SAVE_KEY } from '../src/game/save/saveBackup.ts';
import { createInitialState, CURRENT_SAVE_VERSION, migrateSave } from '../src/game/save/saveState.ts';

function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => { m.set(k, String(v)); },
    removeItem: (k: string) => { m.delete(k); },
    clear: () => m.clear(),
    length: m.size,
    key: (i: number) => [...m.keys()][i] ?? null,
  } as Storage;
}

test('envelope roundtrip dan toleransi format lama', () => {
  const env = parseEnvelope(JSON.stringify({ schemaVersion: 3, savedAt: 123, state: '{"day":2}' }));
  assert.equal(env?.state, '{"day":2}');
  assert.equal(parseEnvelope('{"day":2}'), null);
  assert.equal(unwrapStateJson('{"day":2}'), '{"day":2}');
  assert.equal(unwrapStateJson(null), null);
});

test('isPlausibleGameState menolak sampah, menerima save lawas tanpa floor/block', () => {
  assert.equal(isPlausibleGameState(null), false);
  assert.equal(isPlausibleGameState({ rooms: 'x' }), false);
  assert.equal(isPlausibleGameState({ rooms: [{ id: 'a' }] }), false);
  assert.equal(isPlausibleGameState({ rooms: [{ id: 101 }] }), true);
  assert.equal(isPlausibleGameState({ rooms: [{ id: 101, floor: 9 }] }), false);
  assert.equal(isPlausibleGameState({ rooms: [{ id: 101, tenant: 5 }] }), false);
});

test('SaveManager menulis envelope dan membaca kembali; rusak jatuh ke backup', () => {
  const storage = fakeStorage();
  const mgr = new SaveManager(storage);
  const state = createInitialState();
  const res = mgr.writeNow(state);
  assert.equal(res.ok, true);
  const raw = storage.getItem(SAVE_KEY)!;
  const env = parseEnvelope(raw);
  assert.ok(env);
  assert.equal(env.schemaVersion, CURRENT_SAVE_VERSION);
  const back = mgr.readStateJson();
  assert.ok(back);
  assert.equal(migrateSave(back)?.day, 1);
  // rusak di kunci utama -> backup yang valid dipakai
  storage.setItem('juragan_kos_save_backup_1', raw);
  storage.setItem(SAVE_KEY, '{rusak');
  const recovered = mgr.readStateJson();
  assert.ok(recovered);
  assert.equal(migrateSave(recovered)?.kosName, state.kosName);
});

test('migrateSave menerima envelope maupun JSON mentah format lama', () => {
  const state = createInitialState();
  const envelope = JSON.stringify({ schemaVersion: 3, savedAt: Date.now(), state: JSON.stringify(state) });
  assert.equal(migrateSave(envelope)?.day, 1);
  assert.equal(migrateSave(JSON.stringify(state))?.day, 1);
  assert.equal(migrateSave('{"rooms":42}'), null);
});

test('slot: metadata indeks dipakai tanpa parse payload; save/delete memperbarui indeks', () => {
  const storage = fakeStorage();
  const mgr = new SaveManager(storage);
  const state = createInitialState();
  state.day = 7;
  mgr.writeNow(state);
  assert.equal(saveToSlot(storage, 1, Date.now(), '  Catatan uji  '), true);
  const slots = listSaveSlots(storage);
  assert.equal(slots[0]?.day, 7);
  assert.equal(slots[0]?.note, 'Catatan uji');
  assert.ok(storage.getItem(SLOT_META_INDEX_KEY));
  // isi slot terbaca sebagai state mentah (envelope dibuka)
  const slotJson = readSlot(storage, 1);
  assert.ok(slotJson);
  assert.equal(migrateSave(slotJson!)?.day, 7);
  deleteSlot(storage, 1);
  assert.equal(listSaveSlots(storage)[0], null);
  assert.equal(storage.getItem(SAVE_SLOT_KEYS[0]), null);
});

test('slot lawas tanpa indeks tetap terbaca dan diindeks sekali', () => {
  const storage = fakeStorage();
  const legacy = JSON.stringify({ savedAt: 42, state: JSON.stringify({ kosName: 'Kos Lama', day: 3, rating: 4 }) });
  storage.setItem(SAVE_SLOT_KEYS[1], legacy);
  const slots = listSaveSlots(storage);
  assert.equal(slots[1]?.kosName, 'Kos Lama');
  assert.equal(slots[1]?.savedAt, 42);
  assert.ok(storage.getItem(SLOT_META_INDEX_KEY));
});

test('SaveManager mencoba ulang tulis yang gagal lalu melapor saat pulih', async () => {
  const map = new Map<string, string>();
  let failuresLeft = 2; // gagal saat tulis awal + setelah recovery kuota, berhasil di percobaan ulang
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (failuresLeft > 0) {
        failuresLeft -= 1;
        throw new Error('QUOTA_EXCEEDED');
      }
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
  let quotaErrors = 0;
  let recovered = 0;
  const mgr = new SaveManager(
    storage,
    undefined,
    () => {
      quotaErrors += 1;
    },
    { onRetrySucceeded: () => { recovered += 1; }, retryDelaysMs: [0] }
  );

  const res = mgr.writeNow(createInitialState('normal'));
  assert.equal(res.ok, false);
  assert.equal(quotaErrors, 1);
  assert.equal(recovered, 0);

  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(recovered, 1);
  assert.ok(map.get(SAVE_KEY), 'save harus tertulis setelah percobaan ulang berhasil');
});

test('save RAM saja tidak dianggap berhasil, termasuk slot manual', () => {
  const storage = new WebLocalStorageAdapter(null);
  const errors: string[] = [];
  const mgr = new SaveManager(storage, undefined, reason => errors.push(reason), { retryDelaysMs: [] });
  const res = mgr.writeNow(createInitialState());
  assert.deepEqual(res, { ok: false, reason: 'unavailable' });
  assert.deepEqual(errors, ['unavailable']);
  assert.ok(storage.getItem(SAVE_KEY), 'cadangan RAM tetap dapat diekspor');
  assert.equal(saveToSlot(storage, 1), false);
});

test('backup tetap dibaca jika baca kunci utama melempar', () => {
  const raw = JSON.stringify(createInitialState());
  const mgr = new SaveManager({
    getItem: key => { if (key === SAVE_KEY) throw Error('rusak'); return raw; },
    setItem: () => {},
    removeItem: () => {},
  });
  assert.equal(mgr.readStateJson(), raw);
});
