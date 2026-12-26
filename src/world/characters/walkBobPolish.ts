// Perapi ayunan vertikal animasi jalan (murni, bebas DOM; Three.js hanya untuk tipe).
// Model pemilik-pria.glb Cozy V4 mengekspor track translasi Hips yang melompat
// rendah-tinggi tiap keyframe (~30 Hz, rentang 9 cm) sehingga badan karakter terlihat
// gemetar saat berjalan. Pola zig-zag dideteksi lalu dihaluskan dengan filter
// binomial periodik agar ayunan langkah kembali natural, tanpa mengubah karakter
// lain yang kurvanya sudah mulus.

import type * as THREE from 'three';

/** Jumlah keyframe minimal agar pola zig-zag aman dideteksi. */
const MIN_BOB_KEYS = 8;
/** Porsi pergantian arah antar keyframe yang menandai goyangan frekuensi tinggi. */
const JITTER_SIGN_CHANGE_RATIO = 0.5;
/** Rentang vertikal minimal (meter) agar track dianggap berayun. */
const MIN_BOB_RANGE_M = 0.01;
/** Perubahan di bawah ini dianggap datar (tanpa ayunan). */
const FLAT_DELTA = 1e-6;
/** Bobot filter binomial periodik [1/4, 1/2, 1/4] untuk menghaluskan keyframe. */
const BINOMIAL_SIDE_WEIGHT = 0.25;
const BINOMIAL_CENTER_WEIGHT = 0.5;
/** Dua lintasan cukup membuang zig-zag tanpa memangkas ayunan langkah. */
const SMOOTH_PASSES = 2;
/** Indeks sumbu Y (atas) pada track translasi glTF. */
const VERTICAL_AXIS = 1;

/**
 * Haluskan sumbu vertikal track translasi (mis. Hips.position) saat polanya zig-zag
 * tiap keyframe. `values` diubah di tempat; mengembalikan true bila track diperbaiki.
 */
export function smoothWalkBobValues(values: Float32Array, keyCount: number, stride: number, axis = VERTICAL_AXIS): boolean {
  if (keyCount < MIN_BOB_KEYS || stride <= axis || values.length < keyCount * stride) return false;
  let min = Infinity;
  let max = -Infinity;
  let signChanges = 0;
  let prevSign = 0;
  for (let i = 0; i < keyCount; i++) {
    const v = values[i * stride + axis];
    if (v < min) min = v;
    if (v > max) max = v;
    if (i > 0) {
      const d = v - values[(i - 1) * stride + axis];
      if (Math.abs(d) > FLAT_DELTA) {
        const sign = d > 0 ? 1 : -1;
        if (prevSign !== 0 && sign !== prevSign) signChanges++;
        prevSign = sign;
      }
    }
  }
  if (max - min < MIN_BOB_RANGE_M) return false;
  if (signChanges / (keyCount - 2) < JITTER_SIGN_CHANGE_RATIO) return false;

  const first = values[axis];
  const last = values[(keyCount - 1) * stride + axis];
  const seamless = Math.abs(first - last) <= FLAT_DELTA;
  const bob = new Float32Array(keyCount);
  const next = new Float32Array(keyCount);
  for (let i = 0; i < keyCount; i++) bob[i] = values[i * stride + axis];
  for (let pass = 0; pass < SMOOTH_PASSES; pass++) {
    for (let i = 0; i < keyCount; i++) {
      const prev = bob[(i + keyCount - 1) % keyCount];
      const after = bob[(i + 1) % keyCount];
      next[i] = prev * BINOMIAL_SIDE_WEIGHT + bob[i] * BINOMIAL_CENTER_WEIGHT + after * BINOMIAL_SIDE_WEIGHT;
    }
    bob.set(next);
  }
  if (seamless) bob[keyCount - 1] = bob[0];
  for (let i = 0; i < keyCount; i++) values[i * stride + axis] = bob[i];
  return true;
}

/** Rapikan semua track translasi pada klip jalan yang ayunan vertikalnya zig-zag. */
export function polishWalkClipVerticalBob(clip: THREE.AnimationClip): boolean {
  let fixed = false;
  for (const track of clip.tracks) {
    if (track.ValueTypeName !== 'vector') continue;
    if (smoothWalkBobValues(track.values, track.times.length, track.getValueSize())) {
      fixed = true;
    }
  }
  return fixed;
}
