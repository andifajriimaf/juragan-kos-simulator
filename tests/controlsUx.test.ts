import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import {
  CAMERA_WALL_MARGIN,
  CAMERA_WALL_MIN_DIST,
  cameraWallClampPull,
} from '../src/world/occlusion.ts';
import {
  applyCameraWallClamp,
  type CameraOcclusionHost,
} from '../src/world/cameraOcclusionSystem.ts';
import { computeFixedJoystickOrigin, FIXED_JOYSTICK_MARGIN } from '../src/controls/touchInput.ts';
import {
  getCameraInvertY,
  getJoystickMode,
  scaleCameraPitchDelta,
  scaleCameraYawDelta,
  setCameraInvertY,
  setJoystickMode,
} from '../src/ui/settings/touchControlsPref.ts';
import {
  CONTROL_BUTTON_SIZE_ORDER,
  CONTROL_BUTTON_SIZES,
  applyControlButtonSizeToBody,
  getControlButtonSizeId,
  setControlButtonSize,
} from '../src/ui/settings/controlButtonSize.ts';
import { renderSettingsModalHtml } from '../src/ui/settings/settingsContent.ts';

function makeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  } as unknown as Storage;
}

function makeClassList(): {
  classes: Set<string>;
  remove(...names: string[]): void;
  add(...names: string[]): void;
} {
  const classes = new Set<string>();
  return {
    classes,
    remove: (...names: string[]) => {
      for (const n of names) classes.delete(n);
    },
    add: (...names: string[]) => {
      for (const n of names) classes.add(n);
    },
  };
}

test('cameraWallClampPull menarik kamera secukupnya dan tidak lebih dekat dari batas minimum', () => {
  assert.equal(cameraWallClampPull(10, Number.POSITIVE_INFINITY), 0);
  assert.equal(cameraWallClampPull(10, 6), 6 + CAMERA_WALL_MARGIN);
  // Tembok sangat dekat: berhenti di jarak minimum kamera.
  assert.equal(cameraWallClampPull(10, 9.9), 10 - CAMERA_WALL_MIN_DIST);
  // Sudah lebih dekat dari minimum → tidak ditarik.
  assert.equal(cameraWallClampPull(1.2, 0.4), 0);
  assert.equal(cameraWallClampPull(10, -1), 0);
});

test('applyCameraWallClamp memindahkan kamera ke depan tembok tanpa mengubah tinggi relatif', () => {
  const host = { cameraWallHitDist: 6 } as unknown as CameraOcclusionHost;
  const cam = new THREE.Vector3(0, 1.2, 10);
  const player = new THREE.Vector3(0, 0, 0);
  applyCameraWallClamp(host, cam, player);
  assert.ok(Math.abs(cam.z - (10 - 6 - CAMERA_WALL_MARGIN)) < 0.001);
  assert.ok(Math.abs(cam.y - 1.2) < 0.001);

  // Tanpa tembok: kamera tidak berubah.
  host.cameraWallHitDist = Number.POSITIVE_INFINITY;
  const cam2 = new THREE.Vector3(0, 1.2, 10);
  applyCameraWallClamp(host, cam2, player);
  assert.equal(cam2.z, 10);
});

test('computeFixedJoystickOrigin mengunci joystick di pojok bawah sesuai handedness', () => {
  const right = computeFixedJoystickOrigin(844, 390, 'right');
  assert.deepEqual(right, { x: FIXED_JOYSTICK_MARGIN, y: 390 - FIXED_JOYSTICK_MARGIN });
  const left = computeFixedJoystickOrigin(844, 390, 'left');
  assert.deepEqual(left, { x: 844 - FIXED_JOYSTICK_MARGIN, y: 390 - FIXED_JOYSTICK_MARGIN });
  const tiny = computeFixedJoystickOrigin(80, 60, 'right');
  assert.deepEqual(tiny, { x: 40, y: 30 });
});

test('preferensi invert kamera & mode joystick tersimpan di storage', () => {
  const storage = makeStorage();
  assert.equal(getCameraInvertY(storage), false);
  assert.equal(getJoystickMode(storage), 'dynamic');
  setCameraInvertY(true, storage);
  setJoystickMode('fixed', storage);
  assert.equal(getCameraInvertY(storage), true);
  assert.equal(getJoystickMode(storage), 'fixed');
  setCameraInvertY(false, storage);
  setJoystickMode('dynamic', storage);
  assert.equal(getCameraInvertY(storage), false);
  assert.equal(getJoystickMode(storage), 'dynamic');
});

test('scaleCameraPitchDelta & scaleCameraYawDelta memakai sensitivitas dan Invert Y', () => {
  const base = scaleCameraPitchDelta(10, 0.005, 1, false);
  assert.ok(Math.abs(base - 0.05) < 1e-9);
  assert.ok(Math.abs(scaleCameraPitchDelta(10, 0.005, 1, true) + base) < 1e-9);
  assert.ok(Math.abs(scaleCameraPitchDelta(10, 0.005, 1.5, false) - base * 1.5) < 1e-9);
  assert.ok(Math.abs(scaleCameraYawDelta(10, 0.005, 1.5) - 0.075) < 1e-9);
});

test('ukuran tombol kontrol Kecil/Normal/Besar tersimpan & diterapkan ke body', () => {
  assert.deepEqual(CONTROL_BUTTON_SIZE_ORDER, ['kecil', 'normal', 'besar']);
  assert.ok(CONTROL_BUTTON_SIZES.kecil.scale < CONTROL_BUTTON_SIZES.normal.scale);
  assert.ok(CONTROL_BUTTON_SIZES.besar.scale > CONTROL_BUTTON_SIZES.normal.scale);
  const storage = makeStorage();
  assert.equal(getControlButtonSizeId(storage), 'normal');
  setControlButtonSize('besar', storage);
  assert.equal(getControlButtonSizeId(storage), 'besar');

  const cl = makeClassList();
  applyControlButtonSizeToBody('kecil', cl);
  assert.equal(cl.classes.has('ctrl-btn-kecil'), true);
  applyControlButtonSizeToBody('besar', cl);
  assert.equal(cl.classes.has('ctrl-btn-kecil'), false);
  assert.equal(cl.classes.has('ctrl-btn-besar'), true);
  applyControlButtonSizeToBody('normal', cl);
  assert.equal(cl.classes.size, 0);
});

test('Pengaturan menampilkan reset sensitivitas, invert kamera, mode joystick, & ukuran tombol', () => {
  const html = renderSettingsModalHtml({
    activeTab: 'kos',
    audio: { master: 1, sfx: 1, bgm: 0.5, muted: false },
    kosName: 'Kos Berkah',
    cameraMode: 'isometric',
    graphicsLite: false,
    branchCount: 1,
    rating: 4.5,
    hasLandUpgrade: false,
    cameraSensitivity: 1.3,
    cameraInvertY: true,
    joystickMode: 'fixed',
    controlButtonSize: 'kecil',
  });
  assert.ok(html.includes('id="btn-reset-cam-sens"'));
  assert.ok(html.includes('id="btn-camera-invert"'));
  assert.match(html, /Invert Y: Aktif/);
  assert.ok(html.includes('id="btn-joymode-fixed" class="btn-primary"'));
  assert.ok(html.includes('id="btn-ctrl-size-kecil" class="btn-primary"'));
});

test('wiring: reset input saat menu/background & feedback stamina terpasang di sumber', () => {
  const controlsSrc = readFileSync(resolve('src/controls/PlayerControls.ts'), 'utf8');
  assert.ok(controlsSrc.includes('this.touchInput?.reset()'));
  assert.ok(controlsSrc.includes('public resetInputState()'));
  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  assert.ok(mainSrc.includes('this.controls.resetInputState()'));
  assert.ok(mainSrc.includes('staminaLowFeedback'));
  const energySrc = readFileSync(resolve('src/ui/playerAudioEnergy.ts'), 'utf8');
  assert.ok(energySrc.includes('staminaLowFeedback?.()'));
  const desktopSrc = readFileSync(resolve('src/controls/desktopInput.ts'), 'utf8');
  assert.ok(desktopSrc.includes('getCameraSensitivity()'));
  assert.ok(desktopSrc.includes('getCameraInvertY()'));
});
