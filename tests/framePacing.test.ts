import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DISPLAY_PERIOD_MS,
  FRAME_PACING_TOLERANCE_MS,
  createDisplayPeriodTracker,
  frameCadencePeriods,
  isFrameDue,
  shadowIntervalSeconds,
  trackDisplayPeriod,
} from '../src/game/core/framePacing.ts';

const HZ60 = 1000 / 60;
const HZ90 = 1000 / 90;
const HZ120 = 1000 / 120;

test('frameCadencePeriods memilih kelipatan vsync penuh untuk tiap target & refresh layar', () => {
  // 30 FPS: tiap 2 vsync di 60 Hz, 3 di 90 Hz, 4 di 120 Hz.
  assert.equal(frameCadencePeriods(33, HZ60), 2);
  assert.equal(frameCadencePeriods(33, HZ90), 3);
  assert.equal(frameCadencePeriods(33, HZ120), 4);
  // 60 FPS: tiap vsync di 60 Hz, 2 di 90 Hz, 2 di 120 Hz.
  assert.equal(frameCadencePeriods(17, HZ60), 1);
  assert.equal(frameCadencePeriods(17, HZ90), 2);
  assert.equal(frameCadencePeriods(17, HZ120), 2);
  // 45 FPS: 2 vsync di 90 Hz, 2 di 60 Hz (jadi 30 FPS rata, bukan 45 yang patah-patah).
  assert.equal(frameCadencePeriods(22, HZ90), 2);
  assert.equal(frameCadencePeriods(22, HZ60), 2);
});

test('isFrameDue menerima frame tepat di kelipatan vsync dan menolak frame setengah jalan', () => {
  // 30 FPS di layar 90 Hz: 22,2 ms (2 vsync) belum boleh, 33,3 ms (3 vsync) boleh.
  assert.equal(isFrameDue(HZ90 * 2, 0, 33, HZ90), false);
  assert.equal(isFrameDue(HZ90 * 3, 0, 33, HZ90), true);
  // 60 FPS di layar 60 Hz: setiap vsync boleh.
  assert.equal(isFrameDue(HZ60, 0, 17, HZ60), true);
  // Toleransi jitter: gap 1 ms di bawah kelipatan penuh masih dianggap jatuh tempo.
  assert.equal(isFrameDue(HZ60 * 2 - 1, 0, 33, HZ60), true);
  assert.equal(isFrameDue(HZ60 * 2 - FRAME_PACING_TOLERANCE_MS - 2, 0, 33, HZ60), false);
});

test('trackDisplayPeriod mengenali layar 90/120 Hz tanpa salah turun karena frame lambat', () => {
  const tracker = createDisplayPeriodTracker();
  assert.equal(tracker.periodMs, DEFAULT_DISPLAY_PERIOD_MS);

  // Layar 90 Hz: butuh 3 sampel pendek berturut-turut sebelum periode diperbarui.
  trackDisplayPeriod(tracker, HZ90);
  trackDisplayPeriod(tracker, HZ90);
  assert.equal(tracker.periodMs, DEFAULT_DISPLAY_PERIOD_MS);
  trackDisplayPeriod(tracker, HZ90);
  assert.ok(Math.abs(tracker.periodMs - HZ90) < 0.001);

  // Frame lambat (40 ms) tidak menaikkan periode refresh.
  for (let i = 0; i < 10; i++) trackDisplayPeriod(tracker, 40);
  assert.ok(Math.abs(tracker.periodMs - HZ90) < 0.001);

  // Jeda panjang (tab tersembunyi) diabaikan.
  trackDisplayPeriod(tracker, 5000);
  assert.ok(Math.abs(tracker.periodMs - HZ90) < 0.001);

  // Jitter sesekali (1–2 sampel pendek) tidak cukup mengubah periode.
  const tracker60 = createDisplayPeriodTracker();
  trackDisplayPeriod(tracker60, 14.9);
  trackDisplayPeriod(tracker60, HZ60);
  assert.equal(tracker60.periodMs, DEFAULT_DISPLAY_PERIOD_MS);

  // Layar 120 Hz terdeteksi setelah 3 sampel.
  const tracker120 = createDisplayPeriodTracker();
  trackDisplayPeriod(tracker120, HZ120);
  trackDisplayPeriod(tracker120, HZ120);
  trackDisplayPeriod(tracker120, HZ120);
  assert.ok(Math.abs(tracker120.periodMs - HZ120) < 0.001);
  assert.equal(frameCadencePeriods(33, tracker120.periodMs), 4);
});

test('trackDisplayPeriod adapts to sustained lower refresh, not an isolated dropped frame', () => {
  const tracker = createDisplayPeriodTracker();
  for (let i = 0; i < 3; i++) trackDisplayPeriod(tracker, HZ120);
  for (let i = 0; i < 11; i++) trackDisplayPeriod(tracker, HZ60);
  assert.equal(tracker.periodMs, HZ120);
  trackDisplayPeriod(tracker, HZ60);
  assert.equal(tracker.periodMs, HZ60);
  for (let i = 0; i < 20; i++) trackDisplayPeriod(tracker, 40);
  assert.equal(tracker.periodMs, HZ60);
});

test('walking keeps the slower shadow cadence on mobile and desktop across maps', () => {
  assert.equal(shadowIntervalSeconds(true, false), 0.25);
  assert.equal(shadowIntervalSeconds(true, true), 0.14);
  assert.equal(shadowIntervalSeconds(false, false), 0.12);
  assert.equal(shadowIntervalSeconds(false, true), 0.05);
});
