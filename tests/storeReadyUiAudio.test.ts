import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isJoystickZoneX, shouldStartPinchZoom } from '../src/controls/touchInput.ts';
import {
  applyControlHandednessToBody,
  getControlHandedness,
  getHapticsEnabled,
  setControlHandedness,
  setHapticsEnabled,
  triggerHaptic,
} from '../src/ui/settings/touchControlsPref.ts';
import { AudioCore } from '../src/audio/core.ts';
import { renderSettingsModalHtml } from '../src/ui/settings/settingsContent.ts';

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

test('Item #4: tidak ada window.prompt atau window.confirm di settingsModal.ts & titleScreen.ts', () => {
  const settingsSrc = readFileSync(resolve('src/ui/modals/settingsModal.ts'), 'utf8');
  const titleSrc = readFileSync(resolve('src/ui/titleScreen.ts'), 'utf8');
  assert.equal(/window\.(prompt|confirm)\s*\(/.test(settingsSrc), false);
  assert.equal(/window\.(prompt|confirm)\s*\(/.test(titleSrc), false);
  assert.ok(settingsSrc.includes('btn-slot-note-confirm'));
  assert.ok(settingsSrc.includes('btn-slot-del-confirm'));
  assert.ok(titleSrc.includes('btn-title-del-confirm'));
});

test('Item #3 & #4 CSS: safe-area, target sentuh >=44px, filter Kamar Kos, & nowrap tombol tour', () => {
  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.ok(css.includes('#modal-overlay {\n  padding: max(12px, env(safe-area-inset-top))'));
  assert.ok(css.includes('.shop-help-btn {\n  min-width: 44px !important;\n  min-height: 44px !important;'));
  assert.ok(css.includes('.phone-rooms-body .room-filter-row {\n  min-height: 44px;'));
  assert.ok(css.includes('.phone-tour-actions button,\n.hud-tour-actions button,\n.phone-ctx-tip-btn {\n  white-space: nowrap;'));
  assert.ok(css.includes('body.controls-left-handed #touch-sprint-btn'));
  assert.ok(css.includes('body.controls-left-handed #touch-interact-btn'));
});

test('Item #5: AudioCore memiliki auto-resume mobile & SFX baru terpasang di modal terkait', () => {
  const core = new AudioCore();
  assert.doesNotThrow(() => core.resumeIfNeeded());
  let resumedCount = 0;
  core.ctx = {
    state: 'suspended',
    resume: () => {
      resumedCount += 1;
      return Promise.resolve();
    },
  } as unknown as AudioContext;
  // Saat game sedang pause, auto-resume tidak boleh menyalakan AudioContext (ambience hujan/salju tetap senyap).
  core.gamePaused = true;
  core.resumeIfNeeded();
  assert.equal(resumedCount, 0);
  core.gamePaused = false;
  core.resumeIfNeeded();
  assert.equal(resumedCount, 1);
  core.ctx = null;
  const coreSrc = readFileSync(resolve('src/audio/core.ts'), 'utf8');
  assert.ok(coreSrc.includes("'visibilitychange'"));
  assert.ok(coreSrc.includes("'pageshow'"));
  assert.ok(coreSrc.includes("'focus'"));
  assert.ok(readFileSync(resolve('src/ui/modals/wateringMinigame.ts'), 'utf8').includes('sfx.playWaterPlant()'));
  assert.ok(readFileSync(resolve('src/ui/modals/leftLotGardenModal.ts'), 'utf8').includes('sfx.playWaterPlant()'));
  assert.ok(readFileSync(resolve('src/ui/modals/leftLotShippingBinModal.ts'), 'utf8').includes('sfx.playShippingBox()'));
  assert.ok(readFileSync(resolve('src/ui/modals/leftLotBagModal.ts'), 'utf8').includes('sfx.playShippingBox()'));
  assert.ok(readFileSync(resolve('src/ui/modals/storyChaptersModal.ts'), 'utf8').includes('sfx.playLevelUp()'));
});

test('Item #9: pinch 2 jari berurutan di sisi kiri, walk+orbit lintas sisi, haptik, & tangan kiri/kanan', () => {
  // Pinch 2 jari berurutan di sisi kiri sebelum joystick aktif diseret -> mulai pinch!
  assert.equal(
    shouldStartPinchZoom([{ x: 100, w: 844 }, { x: 220, w: 844 }], 1, false, false, 'right'),
    true
  );
  // Bila joystick sudah aktif diseret, 2 jari tidak membajak joystick meski jempol melewati garis tengah ke sisi kamera.
  assert.equal(
    shouldStartPinchZoom([{ x: 100, w: 844 }, { x: 220, w: 844 }], 1, false, true, 'right'),
    false
  );
  assert.equal(
    shouldStartPinchZoom([{ x: 520, w: 844 }, { x: 680, w: 844 }], 1, false, true, 'right'),
    false
  );
  // 1 jari kiri + 1 jari kanan -> tetap jalan + orbit bersamaan (bukan pinch).
  assert.equal(
    shouldStartPinchZoom([{ x: 120, w: 844 }, { x: 640, w: 844 }], null, false, false, 'right'),
    false
  );
  // Mode tangan kiri membalik zona joystick ke sisi kanan layar.
  assert.equal(isJoystickZoneX(120, 844, 'right'), true);
  assert.equal(isJoystickZoneX(120, 844, 'left'), false);
  assert.equal(isJoystickZoneX(700, 844, 'left'), true);

  const storage = makeMockStorage();
  assert.equal(getHapticsEnabled(storage), true);
  setHapticsEnabled(false, storage);
  assert.equal(getHapticsEnabled(storage), false);
  assert.doesNotThrow(() => triggerHaptic('tap', storage));

  assert.equal(getControlHandedness(storage), 'right');
  setControlHandedness('left', storage);
  assert.equal(getControlHandedness(storage), 'left');
  const classes = new Set<string>();
  applyControlHandednessToBody('left', {
    toggle: (token: string, force?: boolean) => {
      if (force) classes.add(token);
      else classes.delete(token);
      return classes.has(token);
    },
  });
  assert.equal(classes.has('controls-left-handed'), true);

  // Pengaturan merender kontrol Haptik & Tata Letak Kontrol di tab Kos.
  const html = renderSettingsModalHtml({
    activeTab: 'kos',
    audio: { master: 0.8, sfx: 0.85, bgm: 0.45, muted: false },
    kosName: 'Kos Berkah',
    cameraMode: 'isometric',
    graphicsLite: false,
    branchCount: 1,
    rating: 4.2,
    hasLandUpgrade: false,
    hapticsEnabled: true,
    handedness: 'left',
  });
  assert.ok(html.includes('btn-haptics-on'));
  assert.ok(html.includes('btn-hand-left'));
});
