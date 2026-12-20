/**
 * Siklus hidup native Capacitor (Android Play Store & iOS App Store):
 * 1. Mengunci orientasi layar ke landscape native (`@capacitor/screen-orientation`).
 * 2. Auto-save, auto-pause game, & mute/suspend audio saat aplikasi masuk background (`appStateChange`),
 *    lalu auto-resume rapi saat pemain kembali ke aplikasi.
 * 3. Menangani tombol Back hardware Android: tutup dialog / modal / HP yang terbuka dulu,
 *    lalu tampilkan modal konfirmasi keluar in-game (bukan `window.confirm`) sebelum `App.exitApp()`.
 *
 * Aman 100% di web / GitHub Pages: seluruh modul native hanya dimuat saat `isCapacitorNativePlatform()` aktif.
 */
import { isCapacitorNativePlatform } from '../game/save/saveStorage.ts';

export interface CapacitorListenerHandle {
  remove(): Promise<void> | void;
}

export interface CapacitorNativeBridge {
  lockLandscape(): Promise<void>;
  addAppStateChangeListener(cb: (state: { isActive: boolean }) => void): Promise<CapacitorListenerHandle>;
  addBackButtonListener(cb: () => void): Promise<CapacitorListenerHandle>;
  exitApp(): Promise<void>;
}

export interface CapacitorLifecycleHost {
  readonly started: boolean;
  readonly dialogueVisible: boolean;
  readonly modalOpen: boolean;
  readonly phoneVisible: boolean;
  closeDialogue(): void;
  closeModal(): void;
  closePhone(): void;
  openExitConfirmModal(onConfirmExit: () => void): void;
  flushSaveNow(): void;
  flushNativeStorage?(): Promise<void>;
  pauseForBackground(): void;
  resumeFromBackground(): void;
}

export interface CapacitorLifecycleHandle {
  readonly active: boolean;
  lockLandscape(): Promise<void>;
  dispose(): Promise<void>;
}

export type BackButtonAction = 'dialogue' | 'modal' | 'phone' | 'exit_prompt';

/**
 * Urutan prioritas tombol Back Android:
 * tutup Dialog -> tutup Modal -> tutup HP Juragan -> buka modal konfirmasi keluar in-game.
 */
export function handleAndroidBackButton(
  host: CapacitorLifecycleHost,
  onConfirmExit: () => void
): BackButtonAction {
  if (host.dialogueVisible) {
    host.closeDialogue();
    return 'dialogue';
  }
  if (host.modalOpen) {
    host.closeModal();
    return 'modal';
  }
  if (host.phoneVisible) {
    host.closePhone();
    return 'phone';
  }
  host.openExitConfirmModal(onConfirmExit);
  return 'exit_prompt';
}

async function createRuntimeCapacitorBridge(): Promise<CapacitorNativeBridge | null> {
  try {
    const [appMod, orientMod] = await Promise.all([
      import('@capacitor/app'),
      import('@capacitor/screen-orientation'),
    ]);
    const App = appMod.App;
    const ScreenOrientation = orientMod.ScreenOrientation;
    return {
      async lockLandscape() {
        await ScreenOrientation.lock({ orientation: 'landscape' });
      },
      async addAppStateChangeListener(cb) {
        return await App.addListener('appStateChange', cb);
      },
      async addBackButtonListener(cb) {
        return await App.addListener('backButton', () => cb());
      },
      async exitApp() {
        await App.exitApp();
      },
    };
  } catch {
    return null;
  }
}

const NOOP_HANDLE: CapacitorLifecycleHandle = {
  active: false,
  async lockLandscape() {},
  async dispose() {},
};

/**
 * Inisialisasi lifecycle native Capacitor.
 * Di web / GitHub Pages langsung mengembalikan no-op handle tanpa memuat plugin native.
 */
export async function initCapacitorLifecycle(
  host: CapacitorLifecycleHost,
  options?: { bridge?: CapacitorNativeBridge | null; forceActive?: boolean }
): Promise<CapacitorLifecycleHandle> {
  const shouldActivate = options?.forceActive ?? isCapacitorNativePlatform();
  if (!shouldActivate) return NOOP_HANDLE;

  const bridge = options?.bridge !== undefined ? options.bridge : await createRuntimeCapacitorBridge();
  if (!bridge) return NOOP_HANDLE;

  const listeners: CapacitorListenerHandle[] = [];
  let disposed = false;

  const lockLandscape = async (): Promise<void> => {
    try {
      await bridge.lockLandscape();
    } catch {
      // Sebagian tablet / mode split-screen menolak orientation lock — tetap lanjut normal.
    }
  };

  await lockLandscape();

  try {
    const stateHandle = await bridge.addAppStateChangeListener(({ isActive }) => {
      if (disposed) return;
      if (!isActive) {
        if (host.started) {
          host.flushSaveNow();
        }
        void host.flushNativeStorage?.();
        host.pauseForBackground();
      } else {
        host.resumeFromBackground();
      }
    });
    listeners.push(stateHandle);
  } catch {
    // Abaikan jika plugin App tidak mendukung event ini
  }

  try {
    const backHandle = await bridge.addBackButtonListener(() => {
      if (disposed) return;
      handleAndroidBackButton(host, () => {
        if (host.started) {
          host.flushSaveNow();
        }
        const flushPromise = host.flushNativeStorage ? host.flushNativeStorage() : Promise.resolve();
        void flushPromise.catch(() => {}).finally(() => {
          void bridge.exitApp().catch(() => {});
        });
      });
    });
    listeners.push(backHandle);
  } catch {
    // Abaikan jika platform bukan Android (mis. iOS)
  }

  return {
    active: true,
    lockLandscape,
    async dispose() {
      if (disposed) return;
      disposed = true;
      for (const h of listeners) {
        try {
          await h.remove();
        } catch {
          // Abaikan error pelepasan listener
        }
      }
      listeners.length = 0;
    },
  };
}
