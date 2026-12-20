import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  clampFloatingJoyOrigin,
  JOYSTICK_EDGE_MARGIN,
  shouldStartPinchZoom,
} from '../src/controls/touchInput.ts';

test('shouldStartPinchZoom: 1 jari kiri + 1 jari kanan tidak membajak jadi pinch zoom', () => {
  const w = 844;
  // Jempol kanan orbit dulu, lalu jempol kiri sentuh untuk jalan (joyTouchId masih null).
  assert.equal(
    shouldStartPinchZoom(
      [
        { x: 640, w },
        { x: 140, w },
      ],
      null,
      false
    ),
    false
  );
  // Sebaliknya: kiri dulu, kanan menyusul.
  assert.equal(
    shouldStartPinchZoom(
      [
        { x: 120, w },
        { x: 680, w },
      ],
      1,
      false
    ),
    false
  );
});

test('shouldStartPinchZoom: 2 jari di sisi sama atau Mode Foto mengaktifkan pinch zoom', () => {
  const w = 844;
  assert.equal(
    shouldStartPinchZoom(
      [
        { x: 520, w },
        { x: 700, w },
      ],
      null,
      false
    ),
    true
  );
  assert.equal(
    shouldStartPinchZoom(
      [
        { x: 120, w },
        { x: 680, w },
      ],
      1,
      true
    ),
    true
  );
  assert.equal(shouldStartPinchZoom([{ x: 600, w }], null, false), false);
});

test('clampFloatingJoyOrigin: menjaga ring joystick tidak terpotong tepi layar', () => {
  const topLeft = clampFloatingJoyOrigin(10, 15, 844, 390);
  assert.deepEqual(topLeft, { x: JOYSTICK_EDGE_MARGIN, y: JOYSTICK_EDGE_MARGIN });

  const bottomRight = clampFloatingJoyOrigin(840, 388, 844, 390);
  assert.deepEqual(bottomRight, {
    x: 844 - JOYSTICK_EDGE_MARGIN,
    y: 390 - JOYSTICK_EDGE_MARGIN,
  });

  const mid = clampFloatingJoyOrigin(210, 200, 844, 390);
  assert.deepEqual(mid, { x: 210, y: 200 });

  // Layar sangat kecil tidak boleh menghasilkan NaN atau batas terbalik.
  const tiny = clampFloatingJoyOrigin(5, 5, 80, 60);
  assert.deepEqual(tiny, { x: 40, y: 30 });
});

test('JuraganPhoneUI: tab padat data masuk daftar phone-landscape', () => {
  const src = readFileSync(resolve('src/ui/phone/JuraganPhoneUI.ts'), 'utf8');
  const match = src.match(/export function isLandscapePhoneTab\([\s\S]*?\n\}/);
  assert.ok(match, 'isLandscapePhoneTab harus diekspor di JuraganPhoneUI.ts');
  const body = match[0];
  for (const tab of ['shop', 'renovasi', 'tema_kos', 'rooms', 'peta', 'laporan', 'bank', 'keuangan']) {
    assert.ok(body.includes(`'${tab}'`), `tab '${tab}' harus memakai phone-landscape`);
  }
  assert.ok(src.includes('isLandscapePhoneTab(this.activeTab)'), 'syncPhoneOrientation harus memakai isLandscapePhoneTab');
});

test('style.css: target sentuh mobile, grid landscape HP, dan sinkronisasi auto-landscape-rotated', () => {
  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.match(css, /#touch-sprint-btn\s*\{[\s\S]*?min-height:\s*var\(--touch-min\)/);
  assert.ok(css.includes('body.auto-landscape-rotated > #btn-phone,'));
  assert.ok(css.includes('body.auto-landscape-rotated > #sleep-fade-overlay,'));
  assert.ok(css.includes('body.auto-landscape-rotated > #float-feedback-layer,'));
  assert.ok(css.includes('body.auto-landscape-rotated .rpg-portrait-wrap,'));
  assert.ok(css.includes('.phone-device.phone-landscape .phone-rooms-body {'));
  assert.ok(css.includes('.phone-device.phone-landscape .map-floor-list {'));
});
