import type { AnimationClip } from 'three';

// The male owner's Walk alternates high and low hip keys at 30 Hz.
// Filter only the vertical channel once, wrapping around the duplicated end key.
// The loader's cached clip also drives gameplay and must stay untouched.
export function introWalkClip(clip: AnimationClip) {
  const track = clip.tracks.find((item) => item.name === 'Hips.position');
  if (!track || track.getValueSize() !== 3 || track.times.length < 6) return clip;
  const count = track.times.length - 1;
  const y = (i: number) => track.values[3 * ((i + count) % count) + 1];
  let jitter = 0;
  for (let i = 0; i < count; i++) jitter += Math.abs(y(i - 1) - 2 * y(i) + y(i + 1));
  if (jitter / count < 0.05) return clip;

  const result = clip.clone();
  const filtered = result.tracks[clip.tracks.indexOf(track)];
  for (let i = 0; i <= count; i++) {
    filtered.values[3 * i + 1] = (y(i - 2) + 4 * y(i - 1) + 6 * y(i) + 4 * y(i + 1) + y(i + 2)) / 16;
  }
  return result;
}

// Integrate a smooth acceleration ramp at each end, with steady speed in between.
const RAMP = 0.16;
export function walkProgress(fraction: number) {
  const t = Math.max(0, Math.min(1, fraction));
  const edge = Math.min(t, 1 - t);
  const x = edge / RAMP;
  const distance = edge < RAMP ? RAMP * x ** 3 * (1 - x / 2) : edge - RAMP / 2;
  const progress = distance / (1 - RAMP);
  return t < 0.5 ? progress : 1 - progress;
}
