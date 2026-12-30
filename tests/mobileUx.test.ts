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
  for (const tab of ['shop', 'renovasi', 'tema_kos', 'rooms', 'peta', 'laporan', 'cuaca']) {
    assert.ok(body.includes(`'${tab}'`), `tab '${tab}' harus memakai phone-landscape`);
  }
  for (const tab of ['tugas', 'calendar', 'bank', 'keuangan']) {
    assert.ok(!body.includes(`'${tab}'`), `tab '${tab}' harus tetap ramping seperti beranda`);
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

test('style.css: target info di tengah bawah, tombol interaksi & bar aksi tetap kanan bawah', () => {
  const css = readFileSync(resolve('src/style.css'), 'utf8');
  // #interact-prompt kini strip info objek target di tengah bawah (bukan kanan).
  const interactPrompt = css.match(/#interact-prompt\s*\{[\s\S]*?\}/);
  assert.ok(interactPrompt, '#interact-prompt rule harus ada');
  assert.match(interactPrompt[0], /left:\s*50%/);
  assert.match(interactPrompt[0], /right:\s*auto/);
  assert.match(interactPrompt[0], /transform:\s*translateX\(-50%\)/);
  assert.doesNotMatch(interactPrompt[0], /right:\s*calc\(max\(/);
  assert.match(css, /\.hud-target-info\s*\{[\s\S]*?left:\s*50%/);

  const touchInteract = css.match(/#touch-interact-btn\s*\{[\s\S]*?\}/);
  assert.ok(touchInteract, '#touch-interact-btn rule harus ada');
  assert.match(touchInteract[0], /min-height:\s*var\(--touch-min\)/);
  assert.match(touchInteract[0], /right:\s*calc\(max\(/);

  // Di @media (max-width: 600px), #touch-interact-btn tidak boleh pindah ke left: 50%
  const portraitBlock = css.match(/@media\s*\(max-width:\s*600px\)\s*\{[\s\S]*?\n\}/);
  assert.ok(portraitBlock, '@media (max-width: 600px) harus ada');
  assert.match(portraitBlock[0], /#touch-interact-btn\s*\{[\s\S]*?right:\s*calc\(max\(/);
  assert.doesNotMatch(portraitBlock[0], /#touch-interact-btn\s*\{[\s\S]*?left:\s*50%/);

  // Mode auto-landscape-rotated & #carry-plant-bar juga tetap di kanan bawah
  assert.match(css, /body\.auto-landscape-rotated\s+#touch-interact-btn\s*\{[\s\S]*?right:\s*calc\(max\(/);
  const carryBar = css.match(/#carry-plant-bar\s*\{[\s\S]*?\}/);
  assert.ok(carryBar, '#carry-plant-bar rule harus ada');
  assert.match(carryBar[0], /right:\s*calc\(max\(/);
  assert.match(carryBar[0], /bottom:\s*calc\(max\([^\n]+\+\s*130px\)/);
  assert.doesNotMatch(carryBar[0], /left:\s*50%/);
  assert.match(css, /body\.auto-landscape-rotated\s*>\s*#carry-plant-bar\s*\{[\s\S]*?\+\s*122px\)/);

  // Mode tangan kiri membalik tombol interaksi & bar aksi ke kiri bawah (bukan tengah)
  assert.ok(css.includes('body.controls-left-handed #interact-prompt'));
  assert.ok(css.includes('body.controls-left-handed #carry-plant-bar'));
  const leftHandedBlock = css.match(/body\.controls-left-handed #touch-interact-btn,[\s\S]*?\}/);
  assert.ok(leftHandedBlock, 'blok mode tangan kiri harus ada');
  assert.doesNotMatch(leftHandedBlock[0], /left:\s*50%/);
});

test('prompt interaksi & target info baru muncul setelah cutscene intro Pak RT selesai', () => {
  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.match(
    css,
    /body\.cutscene-locked\s+#interact-prompt,\s*body\.cutscene-locked\s+#touch-interact-btn,\s*body\.cutscene-locked\s+\.hud-target-info\s*\{\s*display:\s*none\s*!important;/,
    'cutscene intro wajib menyembunyikan prompt interaksi & label target'
  );
  const raycast = readFileSync(resolve('src/ui/interactions/raycastTargetSystem.ts'), 'utf8');
  assert.match(
    raycast,
    /if \(!host\.started \|\| host\.modalOpen \|\| host\.pakRtIntroLocked\)/,
    'raycast target wajib berhenti saat intro Pak RT terkunci'
  );
  const main = readFileSync(resolve('src/main.ts'), 'utf8');
  assert.ok(main.includes('get pakRtIntroLocked() { return self.pakRtIntroLocked; },'));
});

test('semua tombol HUD terkunci selama cutscene intro Pak RT (hanya tombol Lewati yang aktif)', () => {
  const css = readFileSync(resolve('src/style.css'), 'utf8');
  const lockBlock = css.match(/body\.cutscene-locked #hud-topbar,[\s\S]*?pointer-events:\s*none\s*!important;/);
  assert.ok(lockBlock, 'blok kunci HUD cutscene harus ada');
  for (const sel of ['#btn-phone', '#hud-dock', '#hud-topbar', '#hud-left-stack', '#btn-hud-show']) {
    assert.ok(lockBlock[0].includes(sel), `${sel} harus terkunci selama cutscene intro`);
  }
  assert.match(
    css,
    /body\.cutscene-locked\s+#hud-notif-history,\s*body\.cutscene-locked\s+#hud-notif-history-panel\s*\{\s*display:\s*none\s*!important;/,
    'tombol riwayat notifikasi harus tersembunyi selama cutscene intro'
  );

  const hudBindings = readFileSync(resolve('src/ui/hudButtonBindings.ts'), 'utf8');
  const phoneBlock = hudBindings.match(/getElementById\('btn-phone'\)!\.addEventListener[\s\S]*?\}\);/);
  assert.ok(phoneBlock && phoneBlock[0].includes('if (host.pakRtIntroLocked) return;'), 'klik HP Juragan harus diblokir saat intro');
  const camMenuBlock = hudBindings.match(/getElementById\('btn-cam-menu'\)\?\.addEventListener[\s\S]*?\}\);/);
  assert.ok(camMenuBlock && camMenuBlock[0].includes('if (host.pakRtIntroLocked) return;'), 'tombol Kamera harus diblokir saat intro');

  const main = readFileSync(resolve('src/main.ts'), 'utf8');
  const histBlock = main.match(/private toggleNotifHistoryPanel\(nowMs: number\) \{[\s\S]*?\n  \}/);
  assert.ok(histBlock && histBlock[0].includes('this.pakRtIntroLocked'), 'panel riwayat notifikasi harus diblokir saat intro');
});
