import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  WAVE_LOWER_START_P,
  WAVE_RAISE_END_P,
  WAVE_SWAY_AMPLITUDE_X,
  WAVE_SWAY_RAD_PER_SEC,
  waveRaiseWeight,
  waveSway,
} from '../src/world/characters/waveGestureAnim.ts';

describe('waveGestureAnim (lambai tangan realistis)', () => {
  it('bobot angkat-turun mulus dan aman di luar rentang 0..1', () => {
    assert.equal(waveRaiseWeight(0), 0);
    assert.ok(waveRaiseWeight(WAVE_RAISE_END_P) > 0.99);
    assert.ok(waveRaiseWeight(0.5) > 0.99);
    assert.ok(waveRaiseWeight(WAVE_LOWER_START_P) > 0.99);
    assert.ok(waveRaiseWeight(1) < 0.01);
    for (const p of [-1, 0, 0.1, 0.5, 0.9, 1, 2, Number.NaN, Number.POSITIVE_INFINITY]) {
      const w = waveRaiseWeight(p);
      assert.ok(Number.isFinite(w));
      assert.ok(w >= 0 && w <= 1);
    }
    // Angkat naik mulus lalu turun mulus tanpa lompatan nilai.
    let prev = waveRaiseWeight(0);
    for (let i = 1; i <= 20; i++) {
      const cur = waveRaiseWeight(i / 20);
      assert.ok(Math.abs(cur - prev) < 0.4);
      prev = cur;
    }
  });

  it('ayunan lengan bawah terbatas dan berosilasi halus', () => {
    assert.equal(waveSway(0), 0);
    assert.equal(waveSway(Number.NaN), 0);
    assert.ok(WAVE_SWAY_RAD_PER_SEC > 6 && WAVE_SWAY_RAD_PER_SEC < 16);
    assert.ok(WAVE_SWAY_AMPLITUDE_X > 0.15 && WAVE_SWAY_AMPLITUDE_X < 0.5);
    let min = 0;
    let max = 0;
    for (let i = 0; i <= 400; i++) {
      const s = waveSway(i * 0.005);
      assert.ok(Number.isFinite(s) && s >= -1 && s <= 1);
      min = Math.min(min, s);
      max = Math.max(max, s);
    }
    assert.ok(min < -0.95 && max > 0.95);
  });
});
