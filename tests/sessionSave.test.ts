import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, loadState, migrateSave, SAVE_KEY } from '../src/game/save/saveState.ts';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

function withMockLocalStorage<T>(storage: Storage, fn: () => T): T {
  const g = globalThis as { localStorage?: Storage };
  const prev = g.localStorage;
  g.localStorage = storage;
  try {
    return fn();
  } finally {
    if (prev === undefined) {
      delete g.localStorage;
    } else {
      g.localStorage = prev;
    }
  }
}

/** Save lama (sebelum ada difficulty) dengan 3 kamar dan 2 penghuni. */
const SESSION_START = JSON.stringify({
  day: 1,
  money: 350_000,
  rating: 2,
  rooms: [
    { id: 101, furniture: { bed: 1 }, tenant: { name: 'Budi', job: 'Mahasiswa', nextBillDay: 11 } },
    { id: 102, furniture: { bed: 1 }, tenant: { name: 'Sari', job: 'Karyawati', nextBillDay: 11 } },
    { id: 103, furniture: {} },
  ],
});

test('sesi 40 hari tetap utuh setelah save/load berulang (alur autosave main.ts)', () => {
  const storage = createMemoryStorage();
  const first = migrateSave(SESSION_START);
  assert.ok(first);
  assert.equal(first.rooms.length, 3);
  let state: typeof first = first;

  let loads = 0;
  for (let step = 0; step < 40; step++) {
    state.day += 1;
    state.money = Math.max(0, state.money + 12_500);
    state.tenantsServed += 1;
    for (const room of state.rooms) {
      const tenant = room.tenant;
      if (!tenant) continue;
      tenant.satisfaction = Math.max(0, (tenant.satisfaction ?? 74) - 0.5);
      if (step % 10 === 0) tenant.missedPayments = (tenant.missedPayments ?? 0) + 1;
    }

    if (state.day % 5 === 0) {
      storage.setItem(SAVE_KEY, JSON.stringify(state));
      const loaded = withMockLocalStorage(storage, () => loadState());
      assert.ok(loaded, `save hari ${state.day} harus bisa dimuat lagi`);
      assert.equal(loaded.day, state.day);
      assert.equal(loaded.money, state.money);
      assert.equal(loaded.tenantsServed, state.tenantsServed);
      const key = (room: (typeof state.rooms)[number]) =>
        room.tenant ? `${room.tenant.name}|${room.tenant.satisfaction}|${room.tenant.missedPayments}` : '-';
      assert.deepEqual(loaded.rooms.map(key), state.rooms.map(key));
      assert.deepEqual(
        loaded.rooms.map((r) => r.id),
        [101, 102, 103]
      );
      state = loaded;
      loads += 1;
    }
  }

  assert.equal(state.day, 41);
  assert.ok(loads >= 8, `diharapkan minimal 8 siklus save/load, dapat ${loads}`);
});

test('save versi terbaru tidak berubah lagi setelah dua kali dimuat (migrasi cepat stabil)', () => {
  const once = migrateSave(JSON.stringify(createInitialState('ketat')));
  assert.ok(once);
  const twice = migrateSave(JSON.stringify(once));
  assert.ok(twice);
  const thrice = migrateSave(JSON.stringify(twice));
  assert.ok(thrice);
  assert.equal(JSON.stringify(thrice), JSON.stringify(twice));
  assert.equal(thrice.saveVersion, once.saveVersion);
  assert.equal(thrice.difficulty, 'ketat');
});
