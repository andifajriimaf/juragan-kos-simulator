import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_GLOBAL_UPGRADES,
  clearAllSaveProgress,
  CORRUPT_SAVE_KEY,
  createDefaultUpgrades,
  createInitialState,
  CURRENT_SAVE_VERSION,
  GUIDE_STORAGE_KEYS,
  loadState,
  loadStateDetailed,
  migrateSave,
  SAVE_BACKUP_KEYS,
  SAVE_KEY,
} from '../src/game/save/saveState.ts';
import { CHECKPOINT_KEY, readCheckpoint } from '../src/game/save/checkpoint.ts';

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

test('createInitialState menghormati preset difficulty dan membuat 3 kamar awal', () => {
  const normal = createInitialState('normal');
  const santai = createInitialState('santai');
  const ketat = createInitialState('ketat');

  assert.equal(normal.saveVersion, CURRENT_SAVE_VERSION);
  assert.equal(normal.player.name, 'Pria');
  assert.equal(normal.rooms.length, 3);
  assert.equal(normal.difficulty, 'normal');
  assert.equal(santai.difficulty, 'santai');
  assert.equal(ketat.difficulty, 'ketat');
  assert.ok(santai.money > normal.money);
  assert.ok(normal.money > ketat.money);
});

test('migrateSave menolak JSON rusak atau save tanpa minimal 3 kamar', () => {
  assert.equal(migrateSave('{corrupt'), null);
  assert.equal(migrateSave('null'), null);
  assert.equal(migrateSave(JSON.stringify({ rooms: [] })), null);
  assert.equal(migrateSave(JSON.stringify({ rooms: [{ id: 101 }, { id: 102 }] })), null);
});

test('migrateSave melengkapi field legacy yang hilang dan menjalankan migrasi versi', () => {
  const legacyRaw = JSON.stringify({
    day: 12,
    money: 450_000,
    rating: 4.1,
    rooms: [
      {
        id: 101,
        wallPaint: 'warna_tidak_dikenal',
        furniture: { bed: 1 },
        tenant: {
          name: 'Budi',
          job: 'Mahasiswa',
          nextBillDay: 40,
        },
      },
      { id: 201 },
      { id: 401, floor: 1 },
    ],
  });

  const migrated = migrateSave(legacyRaw);
  assert.ok(migrated);
  assert.equal(migrated.saveVersion, CURRENT_SAVE_VERSION);
  assert.equal(migrated.difficulty, 'normal');
  assert.equal(migrated.kosName, 'Kos Berkah');
  assert.equal(migrated.sideBusiness, 'none');
  assert.ok(migrated.laundry);
  assert.equal(migrated.laundry.machines.length, 3);

  assert.equal(migrated.rooms[0].wallPaint, 'krem');
  assert.equal(migrated.rooms[0].floor, 1);
  assert.equal(migrated.rooms[0].block, 'A');
  assert.equal(migrated.rooms[1].floor, 2);
  assert.equal(migrated.rooms[1].block, 'A');
  // Migrasi v1->v2 memperbaiki kamar Blok B Lantai 2 (401) dari floor 1 -> 2
  assert.equal(migrated.rooms[2].floor, 2);
  assert.equal(migrated.rooms[2].block, 'B');

  const tenant = migrated.rooms[0].tenant;
  assert.ok(tenant);
  assert.equal(tenant.trait, 'ramah');
  assert.equal(tenant.satisfaction, 74);
  assert.ok(tenant.agreedRent > 0);
  assert.ok((tenant.depositPaid ?? 0) > 0);
  assert.equal(migrated.risk?.unpaidStaffSalary, 0);
});

test('loadState otomatis fallback ke backup jika save utama korup', () => {
  const storage = createMemoryStorage();
  const validState = createInitialState('santai');
  validState.day = 8;
  validState.kosName = 'Kos Cadangan';

  storage.setItem(SAVE_KEY, '{rusak-total');
  storage.setItem(SAVE_BACKUP_KEYS[0], JSON.stringify(validState));

  const loaded = withMockLocalStorage(storage, () => loadState());
  assert.ok(loaded);
  assert.equal(loaded.day, 8);
  assert.equal(loaded.kosName, 'Kos Cadangan');
  assert.equal(loaded.difficulty, 'santai');
});

test('loadStateDetailed melaporkan asal progres & mengarantina save rusak', () => {
  // Belum pernah ada save sama sekali.
  const empty = createMemoryStorage();
  assert.equal(loadStateDetailed(empty).source, 'none');

  // Save utama sehat.
  const primaryStorage = createMemoryStorage();
  primaryStorage.setItem(SAVE_KEY, JSON.stringify(createInitialState('normal')));
  const primary = loadStateDetailed(primaryStorage);
  assert.equal(primary.source, 'primary');
  assert.equal(primary.corruptRaw, null);

  // Save utama rusak -> cadangan dipakai & salinan mentahnya dikarantina.
  const backupStorage = createMemoryStorage();
  const healthy = createInitialState('santai');
  healthy.day = 9;
  backupStorage.setItem(SAVE_KEY, '{rusak-total');
  backupStorage.setItem(SAVE_BACKUP_KEYS[0], JSON.stringify(healthy));
  const fromBackup = loadStateDetailed(backupStorage);
  assert.equal(fromBackup.source, 'backup');
  assert.equal(fromBackup.state?.day, 9);
  assert.equal(fromBackup.corruptRaw, '{rusak-total');
  assert.equal(backupStorage.getItem(CORRUPT_SAVE_KEY), '{rusak-total');

  // Semua salinan rusak -> 'corrupt', bukan 'none' (dulu pemain diam-diam mulai dari nol).
  const allBad = createMemoryStorage();
  allBad.setItem(SAVE_KEY, '{rusak');
  for (const bk of SAVE_BACKUP_KEYS) allBad.setItem(bk, 'juga-rusak');
  const corrupt = loadStateDetailed(allBad);
  assert.equal(corrupt.state, null);
  assert.equal(corrupt.source, 'corrupt');
  assert.equal(allBad.getItem(CORRUPT_SAVE_KEY), '{rusak');
});

test('migrateSave mempertahankan field kamar dari save versi lebih baru', () => {
  const migrated = migrateSave(
    JSON.stringify({
      rooms: [
        { id: 101, futureField: 'jangan-hilang', roomMood: 7 },
        { id: 102 },
        { id: 103 },
      ],
    })
  );
  assert.ok(migrated);
  const room = migrated.rooms[0] as unknown as { futureField?: string; roomMood?: number };
  assert.equal(room.futureField, 'jangan-hilang');
  assert.equal(room.roomMood, 7);
});

test('migrateSave memulihkan furniturePos kamar yang valid & membuang yang rusak', () => {
  const migrated = migrateSave(
    JSON.stringify({
      rooms: [
        {
          id: 101,
          furniturePos: {
            kasur: { dx: 12, dz: -0.2, ry: 0.5 },
            ac: { dx: 'rusak', dz: 0, ry: 0 },
          },
        },
        { id: 102 },
        { id: 103 },
      ],
    })
  );
  assert.ok(migrated);
  assert.deepEqual(migrated.rooms[0].furniturePos, { kasur: { dx: 2.5, dz: -0.2, ry: 0.5 } });
  assert.equal(migrated.rooms[1].furniturePos, undefined);
});

test('loadState memindahkan chapterCheckpointJson lama ke kunci terpisah', () => {
  const storage = createMemoryStorage();
  const state = createInitialState('normal');
  state.chapterCheckpointLevel = 2;
  state.chapterCheckpointJson = JSON.stringify({ day: 5, money: 999_000 });
  storage.setItem(SAVE_KEY, JSON.stringify(state));

  const loaded = withMockLocalStorage(storage, () => loadState());
  assert.ok(loaded);
  assert.equal(loaded.chapterCheckpointJson, undefined);
  const cp = readCheckpoint(storage);
  assert.ok(cp);
  assert.equal(cp.level, 2);
});

test('clearAllSaveProgress membersihkan save utama, backup, checkpoint, dan semua kunci panduan', () => {
  const storage = createMemoryStorage();
  storage.setItem(SAVE_KEY, 'main');
  for (const bk of SAVE_BACKUP_KEYS) storage.setItem(bk, 'backup');
  storage.setItem(CHECKPOINT_KEY, 'cp');
  for (const gk of GUIDE_STORAGE_KEYS) storage.setItem(gk, '1');
  storage.setItem('unrelated_setting', 'keep-me');

  clearAllSaveProgress(storage);

  assert.equal(storage.getItem(SAVE_KEY), null);
  for (const bk of SAVE_BACKUP_KEYS) assert.equal(storage.getItem(bk), null);
  assert.equal(storage.getItem(CHECKPOINT_KEY), null);
  for (const gk of GUIDE_STORAGE_KEYS) assert.equal(storage.getItem(gk), null);
  assert.equal(storage.getItem('unrelated_setting'), 'keep-me');
});

test('createDefaultUpgrades mencakup seluruh 14 upgrade global dan menghormati overrides', () => {
  const allFalse = createDefaultUpgrades(false);
  assert.equal(Object.keys(allFalse).length, ALL_GLOBAL_UPGRADES.length);
  for (const key of ALL_GLOBAL_UPGRADES) {
    assert.equal(allFalse[key], false);
  }
  const testMode = createDefaultUpgrades(true, { laundry_mewah: false });
  assert.equal(testMode.wifi_pro, true);
  assert.equal(testMode.kolam_mewah, true);
  assert.equal(testMode.laundry_mewah, false);
});

test('phase 7 replayability fields survive loading a saved run', () => {
  const storage = createMemoryStorage();
  const state = createInitialState();
  state.runStats = { activeSeconds: 60, bestRating: 4, transactions: 10, trackingSinceDay: 1 };
  state.monthlyCare = { month: 1, qualifyingDays: 4, lastDay: 4, badges: 0 };
  storage.setItem(SAVE_KEY, JSON.stringify(state));
  const loaded = loadState(storage);
  assert.deepEqual(loaded?.runStats, state.runStats);
  assert.deepEqual(loaded?.monthlyCare, state.monthlyCare);
});
