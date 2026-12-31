import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import capacitorConfig from '../capacitor.config.ts';
import {
  handleAndroidBackButton,
  initCapacitorLifecycle,
  type CapacitorLifecycleHost,
  type CapacitorNativeBridge,
} from '../src/native/capacitorLifecycle.ts';

function createMockHost(overrides?: Partial<CapacitorLifecycleHost>): {
  host: CapacitorLifecycleHost;
  calls: string[];
  confirmExitTrigger: () => void;
} {
  const calls: string[] = [];
  let pendingExit: (() => void) | null = null;
  const host: CapacitorLifecycleHost = {
    started: true,
    dialogueVisible: false,
    modalOpen: false,
    phoneVisible: false,
    closeDialogue: () => calls.push('closeDialogue'),
    closeModal: () => calls.push('closeModal'),
    closePhone: () => calls.push('closePhone'),
    openExitConfirmModal: (onConfirm) => {
      calls.push('openExitConfirmModal');
      pendingExit = onConfirm;
    },
    flushSaveNow: () => calls.push('flushSaveNow'),
    flushNativeStorage: async () => {
      calls.push('flushNativeStorage');
    },
    pauseForBackground: () => calls.push('pauseForBackground'),
    resumeFromBackground: () => calls.push('resumeFromBackground'),
    ...overrides,
  };
  return {
    host,
    calls,
    confirmExitTrigger: () => pendingExit?.(),
  };
}

test('capacitor.config.ts: appId, appName, webDir dist & offline bundle valid', () => {
  assert.equal(capacitorConfig.appId, 'id.koskita.simulator');
  assert.equal(capacitorConfig.appName, 'Juragan Kampung');
  assert.equal(capacitorConfig.webDir, 'dist');
  assert.equal(capacitorConfig.server?.androidScheme, 'https');
  assert.equal(capacitorConfig.server?.cleartext, false);
});

test('initCapacitorLifecycle: no-op aman di web (bukan Capacitor native)', async () => {
  const { host } = createMockHost();
  const handle = await initCapacitorLifecycle(host);
  assert.equal(handle.active, false);
  await handle.lockLandscape();
  await handle.dispose();
});

test('handleAndroidBackButton: tutup dialog -> modal -> HP -> lalu buka modal konfirmasi keluar in-game', () => {
  const d = createMockHost({ dialogueVisible: true, modalOpen: true, phoneVisible: true });
  assert.equal(handleAndroidBackButton(d.host, () => {}), 'dialogue');
  assert.deepEqual(d.calls, ['closeDialogue']);

  const m = createMockHost({ modalOpen: true, phoneVisible: true });
  assert.equal(handleAndroidBackButton(m.host, () => {}), 'modal');
  assert.deepEqual(m.calls, ['closeModal']);

  const p = createMockHost({ phoneVisible: true });
  assert.equal(handleAndroidBackButton(p.host, () => {}), 'phone');
  assert.deepEqual(p.calls, ['closePhone']);

  const e = createMockHost();
  let exited = false;
  assert.equal(
    handleAndroidBackButton(e.host, () => {
      exited = true;
    }),
    'exit_prompt'
  );
  assert.deepEqual(e.calls, ['openExitConfirmModal']);
  assert.equal(exited, false);
  e.confirmExitTrigger();
  assert.equal(exited, true);
});

test('initCapacitorLifecycle (native): lock landscape, auto-pause/mute background, back exitApp, & dispose', async () => {
  let lockCount = 0;
  let exitCount = 0;
  let removedCount = 0;
  const listeners: {
    stateCb: ((s: { isActive: boolean }) => void) | null;
    backCb: (() => void) | null;
  } = { stateCb: null, backCb: null };

  const bridge: CapacitorNativeBridge = {
    async lockLandscape() {
      lockCount += 1;
    },
    async addAppStateChangeListener(cb) {
      listeners.stateCb = cb;
      return {
        remove() {
          removedCount += 1;
        },
      };
    },
    async addBackButtonListener(cb) {
      listeners.backCb = cb;
      return {
        remove() {
          removedCount += 1;
        },
      };
    },
    async exitApp() {
      exitCount += 1;
    },
  };

  const { host, calls, confirmExitTrigger } = createMockHost();
  const handle = await initCapacitorLifecycle(host, { bridge, forceActive: true });
  assert.equal(handle.active, true);
  assert.equal(lockCount, 1);

  // Masuk background -> flush save + flush storage native + pause audio/game.
  listeners.stateCb?.({ isActive: false });
  assert.ok(calls.includes('flushSaveNow'));
  assert.ok(calls.includes('flushNativeStorage'));
  assert.ok(calls.includes('pauseForBackground'));

  // Kembali ke foreground -> resume audio/game.
  listeners.stateCb?.({ isActive: true });
  assert.ok(calls.includes('resumeFromBackground'));

  // Tekan tombol Back saat tidak ada overlay -> buka modal keluar in-game -> konfirmasi -> flush & exitApp().
  listeners.backCb?.();
  assert.ok(calls.includes('openExitConfirmModal'));
  assert.equal(exitCount, 0);
  confirmExitTrigger();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(exitCount, 1);

  await handle.dispose();
  assert.equal(removedCount, 2);

  // Saat masih di title screen (started = false), background maupun keluar lewat Back TIDAK boleh menulis autosave.
  const titleListeners: {
    stateCb: ((s: { isActive: boolean }) => void) | null;
    backCb: (() => void) | null;
  } = { stateCb: null, backCb: null };
  const titleBridge: CapacitorNativeBridge = {
    async lockLandscape() {},
    async addAppStateChangeListener(cb) {
      titleListeners.stateCb = cb;
      return { async remove() {} };
    },
    async addBackButtonListener(cb) {
      titleListeners.backCb = cb;
      return { async remove() {} };
    },
    async exitApp() {
      exitCount += 1;
    },
  };
  const titleMock = createMockHost({ started: false });
  const titleHandle = await initCapacitorLifecycle(titleMock.host, { bridge: titleBridge, forceActive: true });
  titleListeners.stateCb?.({ isActive: false });
  titleListeners.backCb?.();
  titleMock.confirmExitTrigger();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(titleMock.calls.includes('flushSaveNow'), false);
  await titleHandle.dispose();
});

test('F6-06: dispose() membersihkan timer indikator autosave', () => {
  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  const disposeStart = mainSrc.indexOf('public dispose(): void');
  assert.ok(disposeStart !== -1);
  // Buka sampai kurung penutup metode supaya tahan penambahan baris cleanup.
  const brace = mainSrc.indexOf('{', disposeStart);
  let depth = 1;
  let end = brace + 1;
  while (depth > 0 && end < mainSrc.length) {
    if (mainSrc[end] === '{') depth++;
    else if (mainSrc[end] === '}') depth--;
    end++;
  }
  const disposeBlock = mainSrc.slice(disposeStart, end);
  assert.ok(disposeBlock.includes('window.clearTimeout(this.autosaveDotTimer)'));
  assert.ok(disposeBlock.includes('this.autosaveDotTimer = null'));
});
