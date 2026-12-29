import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marketPoseStep } from '../src/world/sideZone/marketAnimation.ts';

const origin = { x: 0, z: 0 };
test('giliran animasi hanya mengurangi pose jauh, tanpa mengubah tempo', () => {
  for (const [z, stride] of [[9, 1], [12, 2], [20, 3]]) {
    for (const fps of [30, 60, 120]) {
      let pending = 0, elapsed = 0, calls = 0;
      for (let frame = 1; frame <= fps; frame++) {
        pending += 1 / fps;
        const step = marketPoseStep({ x: 0, z }, origin, frame, pending, 1 / fps);
        if (step) calls++;
        assert.ok(step >= 0 && step <= 0.05);
        pending -= step;
        elapsed += step;
      }
      assert.equal(calls, fps === 30 ? fps : fps / stride);
      assert.ok(Math.abs(elapsed - 1) < 1e-9);
    }
  }
});

test('warga jauh bergiliran dan segera mengejar pose saat pemain mendekat', () => {
  const far = { x: 20, z: 0 };
  const dt = 1 / 60;
  assert.deepEqual([0, 1, 2].map(i => marketPoseStep(far, origin, i, dt, dt)), [dt, 0, 0]);
  assert.equal(marketPoseStep(far, far, 2, dt * 2, dt), dt * 2);
  assert.equal(marketPoseStep(far, undefined, 1, dt, dt), dt);
  const slow = marketPoseStep(far, origin, 2, 0.06, 0.04);
  assert.equal(slow, 0.06);
  assert.ok(Math.abs(marketPoseStep(far, far, 3, 0.06 - slow + dt, dt) - dt) < 1e-9);
});

test('offscreen mixers accumulate time and flush on the first visible frame', () => {
  const far = { x: 0, z: 24 };
  for (const fps of [30, 45, 60, 120]) {
    let pending = 0, elapsed = 0, calls = 0;
    const dt = 1 / fps;
    for (let frame = 0; frame < fps; frame++) {
      pending += dt;
      const step = marketPoseStep(far, origin, frame, pending, dt, true);
      if (step > 0) calls++;
      assert.ok(step <= .1 + 1e-9);
      pending -= step;
      elapsed += step;
    }
    assert.ok(calls < fps);
    const entry = marketPoseStep(far, origin, 1, pending + dt, dt, false, true);
    assert.ok(Math.abs(elapsed + entry - 1 - dt) < 1e-9);
  }
  assert.equal(marketPoseStep(far, origin, 1, .15, .15, true), .15);
});
