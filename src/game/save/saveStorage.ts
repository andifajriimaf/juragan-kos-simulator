/**
 * Abstraksi penyimpanan save lintas platform (Web/GitHub Pages + Native Capacitor Android/iOS)
 * serta hook opsional `CloudSaveProvider` (siap sambung Google Play Games / iCloud di fase rilis store).
 *
 * - Di browser / GitHub Pages: otomatis memakai `WebLocalStorageAdapter` (100% kompatibel save lama).
 * - Di aplikasi native Capacitor: otomatis memakai `CapacitorFilesystemStorageAdapter` yang menyimpan
 *   salinan tahan eviction ke `Directory.Data/koskita-saves/` sambil menjaga baca/tulis sinkron via cache.
 */

import { CHECKPOINT_KEY } from './checkpoint.ts';

export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Write went to RAM only; callers must not report durable success. */
export class SaveStorageUnavailableError extends Error {}

export interface SaveStorageAdapter extends SaveStorage {
  readonly kind: 'web' | 'capacitor';
  hydrate(): Promise<void>;
  flushPendingWrites(): Promise<void>;
}

/** Kegagalan tulis/hapus di adapter yang tidak bisa dilempar ke pemanggil (tulis native asinkron). */
export interface SaveWriteErrorInfo {
  readonly key: string;
  readonly operation: 'write' | 'delete';
  readonly error: unknown;
}

let writeFailures = 0;
export function getSaveWriteFailures(): number { return writeFailures; }

let activeWriteErrorHandler: ((info: SaveWriteErrorInfo) => void) | null = null;

/**
 * Daftarkan pelapor kegagalan tulis adapter (dipakai `main.ts` untuk memberi tahu pemain
 * saat berkas save native gagal ditulis). `null` mengembalikan ke mode diam.
 */
export function setSaveWriteErrorHandler(handler: ((info: SaveWriteErrorInfo) => void) | null): void {
  activeWriteErrorHandler = handler;
}

/** Teruskan kegagalan tulis ke penangan aktif; tidak pernah melempar agar alur simpan tetap jalan. */
export function reportSaveWriteError(info: SaveWriteErrorInfo): void {
  writeFailures++;
  try {
    activeWriteErrorHandler?.(info);
  } catch {
    /* penangan UI yang gagal tidak boleh menggagalkan penyimpanan */
  }
}

/** Snapshot netral untuk sinkronisasi cloud opsional (Google Play Games / iCloud). */
export interface CloudSaveSnapshot {
  readonly key: string;
  readonly payload: string;
  readonly updatedAt: number;
  readonly source?: string;
}

/** Hook opsional penyedia Cloud Save tanpa mengubah alur save lokal saat ini. */
export interface CloudSaveProvider {
  readonly id: string;
  isAvailable(): Promise<boolean>;
  upload(snapshot: CloudSaveSnapshot): Promise<boolean>;
  download(key: string): Promise<CloudSaveSnapshot | null>;
  delete?(key: string): Promise<boolean>;
}

/** Subset minimal API `@capacitor/filesystem` yang dibutuhkan adapter (mudah di-mock di unit test). */
export interface CapacitorFilesystemBridge {
  readFile(options: { path: string; directory: string; encoding: string }): Promise<{ data: string | Blob }>;
  writeFile(options: {
    path: string;
    data: string;
    directory: string;
    encoding: string;
    recursive?: boolean;
  }): Promise<unknown>;
  deleteFile(options: { path: string; directory: string }): Promise<unknown>;
  readdir(options: { path: string; directory: string }): Promise<{ files: ReadonlyArray<string | { name: string }> }>;
  mkdir?(options: { path: string; directory: string; recursive?: boolean }): Promise<unknown>;
}

interface CapacitorGlobalLike {
  isNativePlatform?: () => boolean;
}

const NATIVE_SAVE_DIR = 'koskita-saves';
const NATIVE_DIRECTORY_DATA = 'DATA';
const NATIVE_ENCODING_UTF8 = 'utf8';

/** Kunci save inti yang ikut disinkronkan saat migrasi awal dari localStorage ke Directory.Data. */
export const KNOWN_SAVE_KEYS = [
  'juragan_kos_save_v1',
  'juragan_kos_save_backup_1',
  'juragan_kos_save_backup_2',
  'juragan_kos_save_backup_3',
  'juragan_kos_slot_1',
  'juragan_kos_slot_2',
  'juragan_kos_slot_3',
  'juragan_kos_slot_meta_v1',
  CHECKPOINT_KEY,
] as const;

/** Deteksi ringan apakah game berjalan di dalam wrapper native Capacitor (Android/iOS). */
export function isCapacitorNativePlatform(globalObj: unknown = globalThis): boolean {
  try {
    const cap = (globalObj as { Capacitor?: CapacitorGlobalLike } | null)?.Capacitor;
    return typeof cap?.isNativePlatform === 'function' && cap.isNativePlatform() === true;
  } catch {
    return false;
  }
}

function getSafeBrowserLocalStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Storage diblokir (private mode / restricted WebView)
  }
  return null;
}

function keyToFileName(key: string): string {
  return `${encodeURIComponent(key)}.json`;
}

function fileNameToKey(fileName: string): string | null {
  if (!fileName.endsWith('.json')) return null;
  try {
    return decodeURIComponent(fileName.slice(0, -5));
  } catch {
    return null;
  }
}

/** Baca `savedAt` dari envelope SaveManager / wrapper slot untuk mencegah file lama menimpa salinan lebih baru. */
function extractSavedAt(raw: string | null): number {
  if (!raw) return 0;
  try {
    const parsed = JSON.parse(raw) as { savedAt?: unknown };
    return typeof parsed?.savedAt === 'number' && Number.isFinite(parsed.savedAt) ? parsed.savedAt : 0;
  } catch {
    return 0;
  }
}

/**
 * Adapter default untuk browser & GitHub Pages.
 * Membungkus `localStorage` dengan fallback memori aman bila storage diblokir oleh WebView.
 */
export class WebLocalStorageAdapter implements SaveStorageAdapter {
  readonly kind = 'web' as const;
  private readonly explicitStorage: Storage | null | undefined;
  private readonly memoryFallback = new Map<string, string>();
  private readonly volatileKeys = new Set<string>();

  constructor(storage?: Storage | null) {
    this.explicitStorage = storage;
  }

  private resolveStorage(): Storage | null {
    return this.explicitStorage === undefined ? getSafeBrowserLocalStorage() : this.explicitStorage;
  }

  getItem(key: string): string | null {
    if (this.volatileKeys.has(key)) return this.memoryFallback.get(key) ?? null;
    const storage = this.resolveStorage();
    if (storage) {
      try {
        const val = storage.getItem(key);
        if (val !== null) return val;
      } catch {
        // Fallback ke memori
      }
    }
    return this.memoryFallback.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.memoryFallback.set(key, value);
    const storage = this.resolveStorage();
    this.volatileKeys.add(key);
    if (!storage) throw new SaveStorageUnavailableError('Penyimpanan browser tidak tersedia');
    // Biarkan error kuota naik ke pemanggil (SaveManager punya recovery kuota).
    storage.setItem(key, value);
    this.volatileKeys.delete(key);
  }

  removeItem(key: string): void {
    this.memoryFallback.delete(key);
    this.volatileKeys.delete(key);
    const storage = this.resolveStorage();
    if (storage) {
      try {
        storage.removeItem(key);
      } catch {
        // Abaikan jika storage diblokir
      }
    }
  }

  async hydrate(): Promise<void> {
    // Web localStorage sudah sinkron, tidak perlu hidrasi asinkron.
  }

  async flushPendingWrites(): Promise<void> {
    // Semua tulis di WebLocalStorageAdapter sudah sinkron.
  }
}

async function loadCapacitorFilesystemBridge(): Promise<CapacitorFilesystemBridge | null> {
  try {
    const mod = await import('@capacitor/filesystem');
    if (mod && mod.Filesystem) {
      return mod.Filesystem as unknown as CapacitorFilesystemBridge;
    }
  } catch {
    // Tidak tersedia di lingkungan non-Capacitor
  }
  return null;
}

/**
 * Adapter native Capacitor (Android/iOS):
 * - Baca/tulis tetap sinkron via cache memori + cerminan best-effort `localStorage`.
 * - Setiap perubahan langsung diantrekan secara berurutan ke `Directory.Data/koskita-saves/`
 *   agar progres pemain tidak pernah hilang akibat iOS WKWebView storage eviction.
 */
export class CapacitorFilesystemStorageAdapter implements SaveStorageAdapter {
  readonly kind = 'capacitor' as const;
  private readonly cache = new Map<string, string>();
  private readonly fallbackStorage: Storage | null;
  private bridgePromise: Promise<CapacitorFilesystemBridge | null> | null = null;
  private readonly explicitBridge: CapacitorFilesystemBridge | null;
  private readonly keyChains = new Map<string, Promise<void>>();
  private dirReady = false;
  private hydrated = false;

  constructor(options?: {
    filesystem?: CapacitorFilesystemBridge | null;
    fallbackStorage?: Storage | null;
  }) {
    this.explicitBridge = options?.filesystem ?? null;
    this.fallbackStorage =
      options?.fallbackStorage === undefined ? getSafeBrowserLocalStorage() : options.fallbackStorage;
  }

  private getBridge(): Promise<CapacitorFilesystemBridge | null> {
    if (this.explicitBridge) return Promise.resolve(this.explicitBridge);
    if (!this.bridgePromise) {
      this.bridgePromise = loadCapacitorFilesystemBridge();
    }
    return this.bridgePromise;
  }

  private async ensureDir(fs: CapacitorFilesystemBridge): Promise<void> {
    if (this.dirReady) return;
    if (typeof fs.mkdir === 'function') {
      try {
        await fs.mkdir({
          path: NATIVE_SAVE_DIR,
          directory: NATIVE_DIRECTORY_DATA,
          recursive: true,
        });
      } catch {
        // Direktori mungkin sudah ada
      }
    }
    this.dirReady = true;
  }

  private enqueueKeyOp(key: string, operation: 'write' | 'delete', op: () => Promise<void>): void {
    const prev = this.keyChains.get(key) ?? Promise.resolve();
    const next = prev
      .catch(() => {})
      .then(op)
      .catch((error: unknown) => {
        // Dulu kegagalan ditelan diam-diam: berkas di Directory.Data bisa tertinggal
        // sementara UI tetap bilang "tersimpan". Sekarang dilaporkan ke penangan aktif.
        reportSaveWriteError({ key, operation, error });
      });
    this.keyChains.set(key, next);
  }

  getItem(key: string): string | null {
    if (this.cache.has(key)) {
      return this.cache.get(key) ?? null;
    }
    if (this.fallbackStorage) {
      try {
        const val = this.fallbackStorage.getItem(key);
        if (val !== null) {
          this.cache.set(key, val);
          return val;
        }
      } catch {
        // Abaikan jika fallback storage diblokir
      }
    }
    return null;
  }

  setItem(key: string, value: string): void {
    this.cache.set(key, value);
    if (this.fallbackStorage) {
      try {
        this.fallbackStorage.setItem(key, value);
      } catch {
        // Tetap aman: salinan utama disimpan ke Directory.Data
      }
    }
    this.enqueueKeyOp(key, 'write', async () => {
      const fs = await this.getBridge();
      if (!fs) return;
      await this.ensureDir(fs);
      await fs.writeFile({
        path: `${NATIVE_SAVE_DIR}/${keyToFileName(key)}`,
        data: value,
        directory: NATIVE_DIRECTORY_DATA,
        encoding: NATIVE_ENCODING_UTF8,
        recursive: true,
      });
    });
  }

  removeItem(key: string): void {
    this.cache.delete(key);
    if (this.fallbackStorage) {
      try {
        this.fallbackStorage.removeItem(key);
      } catch {
        // Abaikan error fallback
      }
    }
    this.enqueueKeyOp(key, 'delete', async () => {
      const fs = await this.getBridge();
      if (!fs) return;
      await fs.deleteFile({
        path: `${NATIVE_SAVE_DIR}/${keyToFileName(key)}`,
        directory: NATIVE_DIRECTORY_DATA,
      });
    });
  }

  /** Muat seluruh berkas save dari `Directory.Data` ke cache (& pulihkan cerminan localStorage). */
  async hydrate(): Promise<void> {
    if (this.hydrated) return;
    this.hydrated = true;
    const fs = await this.getBridge();
    if (!fs) return;
    await this.ensureDir(fs);

    let loadedAny = false;
    try {
      const listing = await fs.readdir({
        path: NATIVE_SAVE_DIR,
        directory: NATIVE_DIRECTORY_DATA,
      });
      for (const entry of listing.files) {
        const name = typeof entry === 'string' ? entry : entry.name;
        const key = fileNameToKey(name);
        if (!key) continue;
        try {
          const read = await fs.readFile({
            path: `${NATIVE_SAVE_DIR}/${name}`,
            directory: NATIVE_DIRECTORY_DATA,
            encoding: NATIVE_ENCODING_UTF8,
          });
          if (typeof read.data === 'string') {
            loadedAny = true;
            let fallbackVal: string | null = null;
            if (this.fallbackStorage) {
              try {
                fallbackVal = this.fallbackStorage.getItem(key);
              } catch {
                fallbackVal = null;
              }
            }
            const nativeTs = extractSavedAt(read.data);
            const fallbackTs = extractSavedAt(fallbackVal);
            if (fallbackVal !== null && fallbackTs > nativeTs) {
              // Salinan browser-storage lebih baru (mis. tulis native sebelumnya gagal): pertahankan & sinkronkan ulang ke Directory.Data.
              this.setItem(key, fallbackVal);
            } else {
              this.cache.set(key, read.data);
              if (this.fallbackStorage) {
                try {
                  this.fallbackStorage.setItem(key, read.data);
                } catch {
                  // Abaikan bila kuota WebView terbatas
                }
              }
            }
          }
        } catch {
          // Lewati berkas yang rusak agar berkas lain tetap dimuat
        }
      }
    } catch {
      // Direktori kosong / belum pernah ditulis
    }

    // Migrasi otomatis satu arah: bila Directory.Data masih kosong tetapi localStorage sudah punya save lama.
    if (!loadedAny && this.fallbackStorage) {
      for (const key of KNOWN_SAVE_KEYS) {
        try {
          const legacy = this.fallbackStorage.getItem(key);
          if (legacy !== null) {
            this.setItem(key, legacy);
          }
        } catch {
          // Abaikan error baca fallback
        }
      }
      await this.flushPendingWrites();
    }
  }

  /** Tunggu seluruh antrean tulis/hapus ke `Directory.Data` selesai (dipakai saat masuk background). */
  async flushPendingWrites(): Promise<void> {
    await Promise.all(Array.from(this.keyChains.values()));
  }
}

let activeSaveStorage: SaveStorageAdapter | null = null;
let activeCloudProvider: CloudSaveProvider | null = null;

/** Pilih adapter otomatis: Capacitor Filesystem di native, WebLocalStorage di browser/GitHub Pages. */
export function createDefaultSaveStorage(): SaveStorageAdapter {
  if (isCapacitorNativePlatform()) {
    return new CapacitorFilesystemStorageAdapter();
  }
  return new WebLocalStorageAdapter();
}

export function getDefaultSaveStorage(): SaveStorageAdapter {
  if (!activeSaveStorage) {
    activeSaveStorage = createDefaultSaveStorage();
  }
  return activeSaveStorage;
}

/** Override adapter aktif (berguna untuk bootstrap native khusus atau unit test). */
export function setDefaultSaveStorage(adapter: SaveStorageAdapter | null): void {
  activeSaveStorage = adapter;
}

/** Hidrasi cache save native saat boot; aman & no-op cepat di web. */
export async function hydrateDefaultSaveStorage(): Promise<void> {
  await getDefaultSaveStorage().hydrate();
}

/** Daftarkan penyedia Cloud Save opsional (Google Play Games / iCloud). */
export function registerCloudSaveProvider(provider: CloudSaveProvider | null): void {
  activeCloudProvider = provider;
}

export function getCloudSaveProvider(): CloudSaveProvider | null {
  return activeCloudProvider;
}

/** Unggah payload ke Cloud Save jika penyedia terdaftar & tersedia; aman no-op bila belum dikonfigurasi. */
export async function syncKeyToCloud(key: string, payload: string, source = 'local'): Promise<boolean> {
  const provider = activeCloudProvider;
  if (!provider) return false;
  try {
    if (!(await provider.isAvailable())) return false;
    return await provider.upload({
      key,
      payload,
      updatedAt: Date.now(),
      source,
    });
  } catch {
    return false;
  }
}

/** Ambil snapshot dari Cloud Save jika penyedia terdaftar & tersedia. */
export async function pullKeyFromCloud(key: string): Promise<CloudSaveSnapshot | null> {
  const provider = activeCloudProvider;
  if (!provider) return null;
  try {
    if (!(await provider.isAvailable())) return null;
    return await provider.download(key);
  } catch {
    return null;
  }
}
