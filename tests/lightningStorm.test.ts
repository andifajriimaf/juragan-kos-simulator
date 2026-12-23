import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { createSeededRandom } from '../src/game/core/rng.ts';
import {
  isLightningFavoredHour,
  LightningStorm,
  LIGHTNING_DAY_MAX_GAP,
  LIGHTNING_DAY_MIN_GAP,
  LIGHTNING_FLASH_LIFE,
  LIGHTNING_NIGHT_MAX_GAP,
  LIGHTNING_NIGHT_MIN_GAP,
} from '../src/world/lightningStorm.ts';
import { WeatherSkySystem, type WeatherSkyHost } from '../src/world/weatherSkySystem.ts';
import { computeLeftLotStreetLampLevels } from '../src/world/sideZone/leftLotLighting.ts';
import { buildThunderProfile } from '../src/audio/effects.ts';
import { sfx } from '../src/audio/index.ts';

const half = () => 0.5;

function stepUntilStrike(storm: LightningStorm, hour: number, rng: () => number, maxSteps = 2000, dt = 0.1): number {
  for (let i = 1; i <= maxSteps; i++) {
    storm.update(dt, true, hour, rng);
    if (storm.struckThisFrame) return i * dt;
  }
  return -1;
}

test('F6-09: opsi efek cuaca OFF membersihkan kilatan petir di Kos & Lahan Kiri', () => {
  const kosSrc = readFileSync(resolve('src/world/KosWorld.ts'), 'utf8');
  const toggleIdx = kosSrc.indexOf('public setWeatherFxEnabled(');
  assert.ok(toggleIdx !== -1);
  const toggleBlock = kosSrc.slice(toggleIdx, toggleIdx + 400);
  assert.ok(toggleBlock.includes('this.lightningStorm.reset()'));
  assert.ok(toggleBlock.includes('this.weatherSky.applyLightning(this.getWeatherSkyHost(), 0, 0, 1, 0)'));
  assert.ok(kosSrc.includes('if (storm.flashing || storm.struckThisFrame) {'));

  const leftSrc = readFileSync(resolve('src/world/sideZone/leftLotScene.ts'), 'utf8');
  assert.ok(leftSrc.includes('this.lightningStorm.reset();'));
  assert.ok(leftSrc.includes('this.applyLightningFlash(0);'));
  assert.ok(leftSrc.includes('if (this.weatherFxEnabled) {'));
  assert.ok(leftSrc.includes('} else if (this.lightningStorm.flashing || this.lastLightningPower > 0.001) {'));
});

test('petir paling sering saat malam/sore dan berhenti total saat hujan reda', () => {
  assert.equal(isLightningFavoredHour(20), true);
  assert.equal(isLightningFavoredHour(16), true);
  assert.equal(isLightningFavoredHour(4), true);
  assert.equal(isLightningFavoredHour(12), false);
  assert.equal(isLightningFavoredHour(-1), true);

  // Saat tidak hujan: tidak ada kilatan walau ditunggu lama.
  const dry = new LightningStorm();
  for (let i = 0; i < 600; i++) dry.update(0.1, false, 20, half);
  assert.equal(dry.struckThisFrame, false);
  assert.equal(dry.flashPower, 0);

  // Malam: kilat pertama datang lebih cepat daripada siang.
  const night = new LightningStorm();
  const nightAt = stepUntilStrike(night, 20, half);
  assert.ok(nightAt > 0, 'kilat malam muncul');
  assert.ok(nightAt < LIGHTNING_NIGHT_MAX_GAP, 'kilat pertama malam tidak melebihi jeda maksimum');
  assert.equal(night.flashPower > 0.5, true);
  const dirLen = Math.hypot(night.flashDirX, night.flashDirY, night.flashDirZ);
  assert.ok(Math.abs(dirLen - 1) < 1e-9, 'arah kilat ternormalisasi');
  assert.ok(night.flashDirY >= 0.35 - 1e-9, 'kilat berada di langit (atas)');
  assert.equal(night.strikeDistance, 0.5);
  assert.ok(Math.abs(night.strikePan) < 1e-9);

  // Kilatan singkat lalu memudar sampai habis.
  for (let i = 0; i < 20; i++) night.update(0.05, true, 20, half);
  assert.equal(night.flashPower, 0);
  assert.equal(night.flashing, false);

  const day = new LightningStorm();
  const dayAt = stepUntilStrike(day, 12, half);
  assert.ok(dayAt > 0, 'kilat siang tetap bisa muncul');
  assert.ok(dayAt > nightAt, 'kilat siang lebih jarang daripada malam/sore');
  assert.ok(LIGHTNING_FLASH_LIFE <= 1);

  // Hujan reda -> timer & kilatan berhenti; hujan lagi -> siap memicu kilat baru.
  const storm = new LightningStorm();
  stepUntilStrike(storm, 20, half);
  storm.update(0.05, false, 20, half);
  assert.equal(storm.flashPower, 0);
  assert.equal(storm.flashing, false);
  for (let i = 0; i < 300; i++) storm.update(0.1, false, 20, half);
  assert.equal(storm.struckThisFrame, false);
  const againAt = stepUntilStrike(storm, 20, half);
  assert.ok(againAt > 0 && againAt < LIGHTNING_NIGHT_MAX_GAP, 'setelah hujan reda kilat siap lagi');
});

test('jeda antar kilat mengikuti rentang malam/sore dan siang', () => {
  const night = new LightningStorm();
  const nightFirst = stepUntilStrike(night, 21, half);
  const nightSecond = stepUntilStrike(night, 21, half);
  assert.ok(nightFirst > 0 && nightSecond > 0);
  assert.ok(
    nightSecond >= LIGHTNING_NIGHT_MIN_GAP - 0.11 && nightSecond <= LIGHTNING_NIGHT_MAX_GAP + 0.11,
    `jeda kilat malam ${nightSecond} dalam rentang wajar`
  );

  const day = new LightningStorm();
  const dayFirst = stepUntilStrike(day, 11, half);
  const daySecond = stepUntilStrike(day, 11, half);
  assert.ok(dayFirst > 0 && daySecond > 0);
  assert.ok(
    daySecond >= LIGHTNING_DAY_MIN_GAP - 0.11 && daySecond <= LIGHTNING_DAY_MAX_GAP + 0.11,
    `jeda kilat siang ${daySecond} dalam rentang wajar`
  );
  assert.ok(daySecond > nightSecond);
});

test('acak memakai rng yang ada: deterministik per seed dan jarak guntur bervariasi', () => {
  const collect = (seed: number, hour: number, count: number) => {
    const storm = new LightningStorm();
    const rng = createSeededRandom(seed);
    const distances: number[] = [];
    const pans: number[] = [];
    for (let i = 1; i <= 3000 && distances.length < count; i++) {
      storm.update(0.05, true, hour, rng);
      if (storm.struckThisFrame) {
        distances.push(storm.strikeDistance);
        pans.push(storm.strikePan);
      }
    }
    return { distances, pans };
  };

  const a = collect(4242, 20, 3);
  const b = collect(4242, 20, 3);
  const c = collect(777, 20, 3);
  assert.equal(a.distances.length, 3);
  assert.deepEqual(a.distances, b.distances);
  assert.deepEqual(a.pans, b.pans);
  assert.notDeepEqual(a.distances, c.distances);
  assert.equal(new Set(a.distances).size > 1, true, 'jarak guntur berbeda-beda tiap kilat');
  for (const d of a.distances) assert.ok(d >= 0 && d < 1);
  for (const p of a.pans) assert.ok(p >= -0.7 && p <= 0.7);
});

test('profil suara guntur makin jauh makin lirih & terlambat, dengan pan terbatas', () => {
  const near = buildThunderProfile(0, 0);
  const far = buildThunderProfile(1, 0);
  assert.ok(near.delay < far.delay, 'guntur jauh datang lebih lambat');
  assert.ok(near.volume > far.volume, 'guntur jauh lebih lirih');
  assert.ok(near.crackFreq > far.crackFreq);
  assert.ok(near.rumbleFreq > far.rumbleFreq);
  assert.ok(far.rumbleDuration > near.rumbleDuration, 'guntur jauh bergemuruh lebih panjang');
  assert.ok(near.lowpassFreq > far.lowpassFreq);
  assert.ok(near.subVolume > far.subVolume);

  assert.equal(buildThunderProfile(0.5, 5).pan, 0.85);
  assert.equal(buildThunderProfile(0.5, -5).pan, -0.85);
  assert.equal(buildThunderProfile(Number.NaN, Number.NaN).volume > 0, true);

  // Aman dipanggil tanpa AudioContext (lingkungan tes node).
  sfx.playThunder(0.1, -0.3);
  sfx.playThunder(0.9, 0.4);
});

test('kilatan petir menyalakan langit & lampu sebentar lalu mengembalikan intensitas awal', () => {
  const dir = new THREE.Vector3(0, 1, 0);
  const uniforms = {
    lightningPower: { value: 0 },
    lightningDir: { value: dir },
  };
  const hemiLight = { intensity: 0.26 };
  const ambientLight = { intensity: 0.16 };
  const host = {
    skyDomeMat: { uniforms },
    hemiLight,
    ambientLight,
  } as unknown as WeatherSkyHost;

  const system = new WeatherSkySystem();
  system.applyLightning(host, 0.8, 0.3, 0.7, -0.5);
  assert.ok(Math.abs(uniforms.lightningPower.value - 0.8) < 1e-9);
  assert.ok(Math.abs(dir.x - 0.3) < 1e-6);
  assert.ok(Math.abs(dir.y - 0.7) < 1e-6);
  assert.ok(Math.abs(dir.z + 0.5) < 1e-6);
  assert.ok(hemiLight.intensity > 0.26, 'silau petir menambah cahaya hemisphere');
  assert.ok(ambientLight.intensity > 0.16, 'silau petir menambah cahaya ambient');

  // Kilatan meredup bertahap tanpa menumpuk boost.
  system.applyLightning(host, 0.4, 0.3, 0.7, -0.5);
  assert.ok(hemiLight.intensity > 0.26 && hemiLight.intensity < 0.26 + 1.6 * 0.95);

  system.applyLightning(host, 0, 0, 0, 0);
  assert.equal(uniforms.lightningPower.value, 0);
  assert.ok(Math.abs(hemiLight.intensity - 0.26) < 1e-6);
  assert.ok(Math.abs(ambientLight.intensity - 0.16) < 1e-6);
});

test('PJU Lahan Usaha menyala saat hujan siang hari, lebih terang saat senja hujan, & mati saat siang cerah', () => {
  const sunnyDay = computeLeftLotStreetLampLevels(false, false, false);
  assert.equal(sunnyDay.pointIntensity, 0);
  assert.equal(sunnyDay.glowOpacity, 0);

  const rainDay = computeLeftLotStreetLampLevels(false, false, true);
  assert.ok(rainDay.pointIntensity > 0, 'PJU harus menyala saat hujan siang hari');
  assert.ok(rainDay.bulbEmissive > sunnyDay.bulbEmissive);
  assert.ok(rainDay.glowOpacity > 0);

  const sunnyDusk = computeLeftLotStreetLampLevels(false, true, false);
  const rainDusk = computeLeftLotStreetLampLevels(false, true, true);
  assert.ok(rainDusk.pointIntensity > sunnyDusk.pointIntensity, 'PJU senja hujan lebih terang');

  const night = computeLeftLotStreetLampLevels(true, false, false);
  assert.ok(night.pointIntensity >= rainDusk.pointIntensity);
});
