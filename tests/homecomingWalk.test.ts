import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AnimationClip, VectorKeyframeTrack } from 'three';
import { introWalkClip, walkProgress } from '../src/ui/intro/homecoming/walk.ts';

test('Langkah intro meredam getaran pinggul tanpa mengubah klip gameplay atau sambungan loop', () => {
  const times = Array.from({ length: 27 }, (_, i) => i / 30);
  const values = times.flatMap((_, i) => [Math.sin(i * Math.PI / 13), 0.75 + (i % 2) * 0.07, 0]);
  const track = new VectorKeyframeTrack('Hips.position', times, values);
  const clip = new AnimationClip('Walk', -1, [track]);
  const original = track.values.slice();
  const smooth = introWalkClip(clip);
  assert.deepEqual(track.values, original);
  for (let i = 0; i < times.length; i++) {
    assert.equal(smooth.tracks[0].values[3 * i], original[3 * i]);
    assert.ok(Math.abs(smooth.tracks[0].values[3 * i + 1] - 0.785) < 1e-6);
  }
  assert.equal(introWalkClip(smooth), smooth);
});

test('Jarak langkah intro konsisten di 30, 60 dan 120 fps, termasuk saat mulai dan berhenti', () => {
  assert.equal(walkProgress(-1), 0);
  assert.equal(walkProgress(2), 1);
  for (const fps of [30, 60, 120]) {
    let previous = 0;
    for (let frame = 1; frame <= fps; frame++) {
      const position = walkProgress(frame / fps);
      assert.ok(position >= previous && position - previous <= 1.2 / fps);
      assert.ok(Math.abs(position + walkProgress(1 - frame / fps) - 1) < 1e-9);
      previous = position;
    }
    assert.equal(previous, 1);
  }
});
