import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CapacitorFilesystemStorageAdapter,
  WebLocalStorageAdapter,
  SaveStorageUnavailableError,
  getCloudSaveProvider,
  getDefaultSaveStorage,
  isCapacitorNativePlatform,
  pullKeyFromCloud,
  registerCloudSaveProvider,
  setDefaultSaveStorage,
  setSaveWriteErrorHandler,
  syncKeyToCloud,
  type CapacitorFilesystemBridge,
  type CloudSaveProvider,
  type CloudSaveSnapshot,
  type SaveWriteErrorInfo,
} from '../src/game/save/saveStorage.ts';
import { SAVE_KEY } from '../src/game/save/saveBackup.ts';

function makeMockStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

function makeMockFilesystem(): {
  bridge: CapacitorFilesystemBridge;
  files: Map<string, string>;
} {
  const files = new Map<string, string>();
  const bridge: CapacitorFilesystemBridge = {
    async mkdir() {
      return {};
    },
    async writeFile({ path, data }) {
      files.set(path, data);
      return { uri: path };
    },
    async readFile({ path }) {
      const data = files.get(path);
      if (data === undefined) throw new Error('ENOENT');
      return { data };
    },
    async deleteFile({ path }) {
      files.delete(path);
      return {};
    },
    async readdir({ path }) {
      const prefix = `${path}/`;
      const names = Array.from(files.keys())
        .filter((k) => k.startsWith(prefix))
        .map((k) => ({ name: k.slice(prefix.length) }));
      return { files: names };
    },
  };
  return { bridge, files };
}

test('WebLocalStorageAdapter: baca/tulis/hapus kompatibel localStorage & aman tanpa Storage', async () => {
  const raw = makeMockStorage();
  const web = new WebLocalStorageAdapter(raw);
  assert.equal(web.kind, 'web');
  web.setItem(SAVE_KEY, '{"day":3}');
  assert.equal(web.getItem(SAVE_KEY), '{"day":3}');
  assert.equal(raw.getItem(SAVE_KEY), '{"day":3}');
  web.removeItem(SAVE_KEY);
  assert.equal(web.getItem(SAVE_KEY), null);
  await web.hydrate();
  await web.flushPendingWrites();

  // Tanpa Storage (mis. private mode / Node headless) tetap jalan lewat memori fallback.
  const memOnly = new WebLocalStorageAdapter(null);
  assert.throws(() => memOnly.setItem('k', 'v'), SaveStorageUnavailableError);
  assert.equal(memOnly.getItem('k'), 'v');
  memOnly.removeItem('k');
  assert.equal(memOnly.getItem('k'), null);
});

test('CapacitorFilesystemStorageAdapter: persist ke Directory.Data, tahan iOS eviction, & migrasi save lama', async () => {
  const { bridge, files } = makeMockFilesystem();
  const fallback = makeMockStorage();
  const adapter = new CapacitorFilesystemStorageAdapter({
    filesystem: bridge,
    fallbackStorage: fallback,
  });
  assert.equal(adapter.kind, 'capacitor');

  adapter.setItem(SAVE_KEY, '{"day":12,"money":500000}');
  assert.equal(adapter.getItem(SAVE_KEY), '{"day":12,"money":500000}');
  await adapter.flushPendingWrites();
  assert.equal(files.get(`koskita-saves/${encodeURIComponent(SAVE_KEY)}.json`), '{"day":12,"money":500000}');

  // Simulasi iOS WKWebView menghapus localStorage: adapter baru tetap memulihkan dari Directory.Data saat hydrate().
  const wipedLocalStorage = makeMockStorage();
  const recovered = new CapacitorFilesystemStorageAdapter({
    filesystem: bridge,
    fallbackStorage: wipedLocalStorage,
  });
  await recovered.hydrate();
  assert.equal(recovered.getItem(SAVE_KEY), '{"day":12,"money":500000}');
  assert.equal(wipedLocalStorage.getItem(SAVE_KEY), '{"day":12,"money":500000}');

  // Hapus key juga menghapus berkas di Directory.Data.
  recovered.removeItem(SAVE_KEY);
  await recovered.flushPendingWrites();
  assert.equal(recovered.getItem(SAVE_KEY), null);
  assert.equal(files.has(`koskita-saves/${encodeURIComponent(SAVE_KEY)}.json`), false);

  // Bila tulis native sempat gagal sehingga localStorage lebih baru, hydrate() tidak boleh rollback ke file lama.
  const staleFs = makeMockFilesystem();
  staleFs.files.set(
    `koskita-saves/${encodeURIComponent(SAVE_KEY)}.json`,
    JSON.stringify({ schemaVersion: 3, savedAt: 1000, state: '{"day":2}' })
  );
  const newerLocal = makeMockStorage();
  const newerRaw = JSON.stringify({ schemaVersion: 3, savedAt: 5000, state: '{"day":8}' });
  newerLocal.setItem(SAVE_KEY, newerRaw);
  const guarded = new CapacitorFilesystemStorageAdapter({
    filesystem: staleFs.bridge,
    fallbackStorage: newerLocal,
  });
  await guarded.hydrate();
  await guarded.flushPendingWrites();
  assert.equal(guarded.getItem(SAVE_KEY), newerRaw);
  assert.equal(staleFs.files.get(`koskita-saves/${encodeURIComponent(SAVE_KEY)}.json`), newerRaw);

  // Migrasi satu arah: Directory.Data kosong tetapi localStorage lama punya save.
  const legacyStorage = makeMockStorage();
  legacyStorage.setItem(SAVE_KEY, '{"day":5}');
  const freshFs = makeMockFilesystem();
  const migrated = new CapacitorFilesystemStorageAdapter({
    filesystem: freshFs.bridge,
    fallbackStorage: legacyStorage,
  });
  await migrated.hydrate();
  assert.equal(freshFs.files.get(`koskita-saves/${encodeURIComponent(SAVE_KEY)}.json`), '{"day":5}');
});

test('CapacitorFilesystemStorageAdapter melaporkan kegagalan tulis native, bukan menelannya', async () => {
  const failingBridge: CapacitorFilesystemBridge = {
    async mkdir() {
      return {};
    },
    async writeFile() {
      throw new Error('disk penuh');
    },
    async readFile() {
      throw new Error('ENOENT');
    },
    async deleteFile() {
      throw new Error('ENOENT');
    },
    async readdir() {
      return { files: [] };
    },
  };
  const reported: SaveWriteErrorInfo[] = [];
  setSaveWriteErrorHandler((info) => {
    reported.push(info);
  });
  try {
    const adapter = new CapacitorFilesystemStorageAdapter({
      filesystem: failingBridge,
      fallbackStorage: makeMockStorage(),
    });
    adapter.setItem(SAVE_KEY, '{"day":1}');
    await adapter.flushPendingWrites();
    assert.equal(reported.length, 1);
    assert.equal(reported[0]?.key, SAVE_KEY);
    assert.equal(reported[0]?.operation, 'write');
  } finally {
    setSaveWriteErrorHandler(null);
  }
});

test('isCapacitorNativePlatform & default storage singleton', () => {
  assert.equal(isCapacitorNativePlatform({}), false);
  assert.equal(isCapacitorNativePlatform({ Capacitor: { isNativePlatform: () => false } }), false);
  assert.equal(isCapacitorNativePlatform({ Capacitor: { isNativePlatform: () => true } }), true);

  const custom = new WebLocalStorageAdapter(makeMockStorage());
  try {
    setDefaultSaveStorage(custom);
    assert.equal(getDefaultSaveStorage(), custom);
  } finally {
    setDefaultSaveStorage(null);
  }
});

test('CloudSaveProvider: hook opsional aman no-op saat kosong & sinkron saat terdaftar', async () => {
  try {
    registerCloudSaveProvider(null);
    assert.equal(getCloudSaveProvider(), null);
    assert.equal(await syncKeyToCloud(SAVE_KEY, '{"day":1}'), false);
    assert.equal(await pullKeyFromCloud(SAVE_KEY), null);

    const cloudStore = new Map<string, CloudSaveSnapshot>();
    const mockCloud: CloudSaveProvider = {
      id: 'mock-play-games',
      async isAvailable() {
        return true;
      },
      async upload(snapshot) {
        cloudStore.set(snapshot.key, snapshot);
        return true;
      },
      async download(key) {
        return cloudStore.get(key) ?? null;
      },
    };
    registerCloudSaveProvider(mockCloud);
    assert.equal(await syncKeyToCloud(SAVE_KEY, '{"day":9}', 'android'), true);
    const pulled = await pullKeyFromCloud(SAVE_KEY);
    assert.ok(pulled);
    assert.equal(pulled.payload, '{"day":9}');
    assert.equal(pulled.source, 'android');
  } finally {
    registerCloudSaveProvider(null);
  }
});

test('write gagal menjaga versi terbaru di RAM, lalu retry benar-benar menulis versi itu', () => {
  const raw = makeMockStorage();
  const web = new WebLocalStorageAdapter(raw);
  web.setItem(SAVE_KEY, 'old');
  const realSet = raw.setItem;
  raw.setItem = () => { throw Error('quota'); };
  assert.throws(() => web.setItem(SAVE_KEY, 'new'));
  assert.equal(raw.getItem(SAVE_KEY), 'old');
  assert.equal(web.getItem(SAVE_KEY), 'new');
  raw.setItem = realSet;
  web.setItem(SAVE_KEY, 'new');
  assert.equal(raw.getItem(SAVE_KEY), 'new');
});
