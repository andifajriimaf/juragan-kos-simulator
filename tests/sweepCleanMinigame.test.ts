import test from 'node:test';
import assert from 'node:assert/strict';
import { createSweepSpots, sweepSpotsAtPoint } from '../src/ui/modals/sweepCleanMinigame.ts';

test('createSweepSpots menghasilkan 4 titik kotoran di dalam batas aman pad', () => {
  const spots = createSweepSpots(() => 0.5);
  assert.equal(spots.length, 4);
  for (const s of spots) {
    assert.equal(s.cleaned, false);
    assert.ok(s.xPct >= 14 && s.xPct <= 86);
    assert.ok(s.yPct >= 20 && s.yPct <= 82);
  }
});

test('sweepSpotsAtPoint membersihkan titik yang disentuh dan tidak menghitung ulang titik yang sudah bersih', () => {
  const spots = createSweepSpots(() => 0.5);
  const target = spots[0];
  const hit1 = sweepSpotsAtPoint(target.xPct, target.yPct, spots, 18);
  assert.equal(hit1.length, 1);
  assert.equal(target.cleaned, true);

  const hit2 = sweepSpotsAtPoint(target.xPct, target.yPct, spots, 18);
  assert.equal(hit2.length, 0);
});
