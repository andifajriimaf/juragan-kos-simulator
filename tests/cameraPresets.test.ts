import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CameraDistancePreset } from '../src/types.ts';
import {
  CAMERA_PRESETS,
  DEFAULT_CAMERA_PRESET,
  cameraPresetZoom,
  isCameraDistancePreset,
  nearestCameraPreset,
} from '../src/controls/cameraPresets.ts';

test('tersedia tepat tiga preset kamera: dekat, sedang, lebar berurutan', () => {
  assert.equal(CAMERA_PRESETS.length, 3);
  assert.deepEqual(
    CAMERA_PRESETS.map((p) => p.id),
    ['dekat', 'sedang', 'lebar']
  );
  assert.deepEqual(
    CAMERA_PRESETS.map((p) => p.label),
    ['Dekat', 'Sedang', 'Lebar']
  );
  // Makin lebar makin besar jaraknya dan tetap di rentang zoom kamera game.
  assert.ok(CAMERA_PRESETS[0].zoom < CAMERA_PRESETS[1].zoom);
  assert.ok(CAMERA_PRESETS[1].zoom < CAMERA_PRESETS[2].zoom);
  for (const preset of CAMERA_PRESETS) {
    assert.ok(preset.zoom >= 0.38 && preset.zoom <= 1.85, `zoom ${preset.id} di luar rentang kamera`);
  }
  assert.equal(DEFAULT_CAMERA_PRESET, 'sedang');
});

test('nilai zoom preset bisa dibaca dan preset tak dikenal jatuh ke jarak sedang', () => {
  assert.equal(cameraPresetZoom('dekat'), CAMERA_PRESETS[0].zoom);
  assert.equal(cameraPresetZoom('sedang'), 1.0);
  assert.equal(cameraPresetZoom('lebar'), CAMERA_PRESETS[2].zoom);
  assert.equal(cameraPresetZoom('jauh' as CameraDistancePreset), 1.0);
});

test('validasi preset menolak nilai asing (mis. dari save lama)', () => {
  assert.equal(isCameraDistancePreset('dekat'), true);
  assert.equal(isCameraDistancePreset('sedang'), true);
  assert.equal(isCameraDistancePreset('lebar'), true);
  assert.equal(isCameraDistancePreset('jauh'), false);
  assert.equal(isCameraDistancePreset(undefined), false);
  assert.equal(isCameraDistancePreset(1), false);
});

test('preset terdekat membantu menandai zoom bebas', () => {
  assert.equal(nearestCameraPreset(0.6), 'dekat');
  assert.equal(nearestCameraPreset(1.0), 'sedang');
  assert.equal(nearestCameraPreset(1.5), 'lebar');
  assert.equal(nearestCameraPreset(0.38), 'dekat');
  assert.equal(nearestCameraPreset(1.85), 'lebar');
});
