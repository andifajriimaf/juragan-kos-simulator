import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSeededRandom } from '../src/game/core/rng.ts';
import {
  isShootingStarNightHour,
  SHOOTING_STAR_MAX_DURATION,
  SHOOTING_STAR_MAX_GAP,
  SHOOTING_STAR_MIN_DURATION,
  SHOOTING_STAR_MIN_GAP,
  SHOOTING_STAR_RADIUS,
  ShootingStar,
} from '../src/world/shootingStar.ts';

const half = () => 0.5;

function stepUntilStar(
  star: ShootingStar,
  hour: number,
  weather: 'sunny' | 'rain' | 'cloudy',
  rng: () => number,
  maxSteps = 2000,
  dt = 0.1
): number {
  let wasActive = star.active;
  for (let i = 1; i <= maxSteps; i++) {
    star.update(dt, hour, weather, rng);
    if (star.active && !wasActive) return i * dt;
    wasActive = star.active;
  }
  return -1;
}

test('bintang jatuh hanya muncul di malam cerah, tidak saat hujan/salju atau siang', () => {
  assert.equal(isShootingStarNightHour(20), true);
  assert.equal(isShootingStarNightHour(23), true);
  assert.equal(isShootingStarNightHour(4), true);
  assert.equal(isShootingStarNightHour(18.5), true);
  assert.equal(isShootingStarNightHour(12), false);
  assert.equal(isShootingStarNightHour(18.4), false);
  assert.equal(isShootingStarNightHour(-1), true);

  // Siang cerah: tidak ada bintang jatuh walau ditunggu lama.
  const day = new ShootingStar();
  for (let i = 0; i < 600; i++) day.update(0.1, 12, 'sunny', half);
  assert.equal(day.active, false);
  assert.equal(day.alpha, 0);

  // Malam hujan & malam salju: tidak muncul.
  for (const weather of ['rain', 'cloudy'] as const) {
    const bad = new ShootingStar();
    for (let i = 0; i < 600; i++) bad.update(0.1, 21, weather, half);
    assert.equal(bad.active, false, `tidak muncul saat ${weather}`);
    assert.equal(bad.alpha, 0);
  }

  // Malam cerah: muncul sesekali.
  const night = new ShootingStar();
  const at = stepUntilStar(night, 21, 'sunny', half);
  assert.ok(at > 0, 'bintang jatuh muncul di malam cerah');
  assert.ok(at < SHOOTING_STAR_MAX_GAP, 'bintang pertama tidak melebihi jeda maksimum');
  night.update(0.1, 21, 'sunny', half);
  assert.equal(night.active, true);
  assert.ok(night.alpha > 0 && night.alpha <= 1);
  assert.ok(night.headY > 25, 'kepala bintang di langit atas');
  assert.ok(night.tailY > 20, 'ekor bintang juga di langit atas');
  const headR = Math.hypot(night.headX, night.headY, night.headZ);
  const tailR = Math.hypot(night.tailX, night.tailY, night.tailZ);
  assert.ok(headR > SHOOTING_STAR_RADIUS - 4 && headR <= SHOOTING_STAR_RADIUS + 0.01, 'kepala di bola langit');
  assert.ok(tailR > SHOOTING_STAR_RADIUS - 8 && tailR <= SHOOTING_STAR_RADIUS + 0.01, 'ekor di bola langit');
});

test('bintang jatuh melesat singkat lalu memudar dan berhenti saat cuaca berubah', () => {
  const star = new ShootingStar();
  stepUntilStar(star, 21, 'sunny', half);
  const head0 = star.headX;
  const z0 = star.headZ;
  let maxAlpha = 0;
  let moved = false;

  // Selama melesat: posisi kepala berpindah & opasitas sempat terang lalu memudar.
  for (let i = 0; i < 24; i++) {
    star.update(0.05, 21, 'sunny', half);
    if (star.active) {
      if (Math.abs(star.headX - head0) > 1e-6 || Math.abs(star.headZ - z0) > 1e-6) moved = true;
      if (star.alpha > maxAlpha) maxAlpha = star.alpha;
    }
  }
  assert.equal(moved, true, 'bintang bergerak melintasi langit');
  assert.ok(maxAlpha > 0.7, 'bintang terang di tengah lintasan');
  assert.equal(star.active, false, 'bintang jatuh selesai dalam waktu singkat');
  assert.equal(star.alpha, 0);
  assert.ok(SHOOTING_STAR_MIN_DURATION < SHOOTING_STAR_MAX_DURATION);

  // Hujan/salju di tengah lintasan langsung menghentikan bintang.
  const rainy = new ShootingStar();
  stepUntilStar(rainy, 21, 'sunny', half);
  assert.equal(rainy.active, true);
  rainy.update(0.05, 21, 'rain', half);
  assert.equal(rainy.active, false);
  assert.equal(rainy.alpha, 0);
  for (let i = 0; i < 300; i++) rainy.update(0.1, 21, 'rain', half);
  assert.equal(rainy.active, false);
  rainy.update(0.05, 21, 'sunny', half);
  const again = stepUntilStar(rainy, 21, 'sunny', half);
  assert.ok(again > 0 && again < SHOOTING_STAR_MAX_GAP, 'muncul lagi setelah hujan reda');
});

test('jeda bintang jatuh dalam rentang sesekali dan acak mengikuti seed yang ada', () => {
  const a = new ShootingStar();
  const first = stepUntilStar(a, 21, 'sunny', half);
  const second = stepUntilStar(a, 21, 'sunny', half);
  assert.ok(first > 0 && second > 0);
  assert.ok(second >= SHOOTING_STAR_MIN_GAP - 0.11 && second <= SHOOTING_STAR_MAX_GAP + 0.11);
  assert.ok(first < SHOOTING_STAR_MIN_GAP, 'bintang pertama bisa datang lebih awal');

  const collect = (seed: number) => {
    const star = new ShootingStar();
    const rng = createSeededRandom(seed);
    const starts: string[] = [];
    let wasActive = false;
    for (let i = 1; i <= 4000 && starts.length < 3; i++) {
      star.update(0.05, 21, 'sunny', rng);
      if (star.active && !wasActive) {
        starts.push(`${star.headX.toFixed(3)},${star.headY.toFixed(3)},${star.headZ.toFixed(3)}`);
      }
      wasActive = star.active;
    }
    return starts;
  };

  const x = collect(9911);
  const y = collect(9911);
  const z = collect(1234);
  assert.equal(x.length, 3);
  assert.deepEqual(x, y);
  assert.notDeepEqual(x, z);
  assert.equal(new Set(x).size, 3, 'lintasan tiap bintang jatuh berbeda-beda');
});
