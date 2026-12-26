import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { smoothWalkBobValues } from '../src/world/characters/walkBobPolish.ts';

// Data asli Hips.position.y dari pemilik-pria.glb (Cozy V4): melompat rendah-tinggi
// tiap keyframe sehingga badan karakter gemetar saat berjalan.
const JITTER_BOB_Y = [
  0.752, 0.822, 0.766, 0.832, 0.77, 0.838, 0.775, 0.837, 0.772, 0.84, 0.767, 0.827, 0.75, 0.813,
  0.761, 0.826, 0.771, 0.83, 0.777, 0.836, 0.777, 0.833, 0.779, 0.828, 0.766, 0.811, 0.752,
];
// Kurva langkah normal (mis. pemilik-wanita.glb): halus, dua ayunan per siklus.
const SMOOTH_BOB_Y = [
  0.64, 0.648, 0.656, 0.66, 0.662, 0.66, 0.656, 0.648, 0.64, 0.648, 0.656, 0.66, 0.662, 0.66, 0.656,
  0.648, 0.64,
];

function buildTrack(ys: number[]): Float32Array {
  const values = new Float32Array(ys.length * 3);
  for (let i = 0; i < ys.length; i++) {
    values[i * 3] = 0.001 * i;
    values[i * 3 + 1] = ys[i];
    values[i * 3 + 2] = -0.5;
  }
  return values;
}

function bobColumn(values: Float32Array, keyCount: number): number[] {
  return Array.from({ length: keyCount }, (_, i) => values[i * 3 + 1]);
}

function signChanges(ys: number[]): number {
  let changes = 0;
  let prevSign = 0;
  for (let i = 1; i < ys.length; i++) {
    const d = ys[i] - ys[i - 1];
    if (Math.abs(d) <= 1e-6) continue;
    const sign = d > 0 ? 1 : -1;
    if (prevSign !== 0 && sign !== prevSign) changes++;
    prevSign = sign;
  }
  return changes;
}

describe('walkBobPolish (perapi ayunan vertikal animasi jalan)', () => {
  it('menghaluskan Hips.y yang zig-zag tiap keyframe tanpa mengubah sumbu lain', () => {
    const track = buildTrack(JITTER_BOB_Y);
    assert.equal(smoothWalkBobValues(track, JITTER_BOB_Y.length, 3), true);
    const ys = bobColumn(track, JITTER_BOB_Y.length);
    // Zig-zag 30 Hz hilang: perubahan arah turun drastis dari 25.
    assert.ok(signChanges(ys) <= 5, `signChanges=${signChanges(ys)}`);
    let maxStep = 0;
    for (let i = 1; i < ys.length; i++) maxStep = Math.max(maxStep, Math.abs(ys[i] - ys[i - 1]));
    assert.ok(maxStep < 0.02, `maxStep=${maxStep}`);
    // Ayunan langkah tetap ada (tidak jadi datar).
    const range = Math.max(...ys) - Math.min(...ys);
    assert.ok(range > 0.02 && range < 0.05, `range=${range}`);
    // Loop tetap mulus: key pertama = key terakhir.
    assert.ok(Math.abs(ys[0] - ys[ys.length - 1]) < 1e-5);
    // Sumbu X & Z tidak tersentuh.
    for (let i = 0; i < JITTER_BOB_Y.length; i++) {
      assert.ok(Math.abs(track[i * 3] - 0.001 * i) < 1e-6);
      assert.equal(track[i * 3 + 2], -0.5);
    }
  });

  it('tidak menyentuh kurva langkah yang sudah mulus', () => {
    const track = buildTrack(SMOOTH_BOB_Y);
    const before = Array.from(track);
    assert.equal(smoothWalkBobValues(track, SMOOTH_BOB_Y.length, 3), false);
    assert.deepEqual(Array.from(track), before);
  });

  it('aman untuk track pendek atau ukuran tidak valid', () => {
    const short = buildTrack([0.6, 0.7, 0.6, 0.7]);
    assert.equal(smoothWalkBobValues(short, 4, 3), false);
    assert.equal(smoothWalkBobValues(new Float32Array(0), 0, 3), false);
    assert.equal(smoothWalkBobValues(buildTrack(JITTER_BOB_Y), JITTER_BOB_Y.length, 1), false);
  });
});
