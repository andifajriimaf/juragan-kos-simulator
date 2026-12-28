import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSeededRandom } from '../src/game/core/rng.ts';
import { YARD_DECOR_CATALOG } from '../src/data/data.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { renderRenovasiApp } from '../src/ui/phone/shopTab.ts';
import {
  buildTerraceWindChime,
  computeWindChimeSwingX,
  computeWindChimeSwingZ,
  computeWindChimeVolume,
  isWindChimeNightHour,
  rollWindChimeGap,
  updateTerraceWindChime,
  WIND_CHIME_HANGER_LENGTH,
  WIND_CHIME_MAX_GAP,
  WIND_CHIME_MIN_GAP,
  WIND_CHIME_NIGHT_VOLUME,
  WIND_CHIME_PIVOT_Y,
  WIND_CHIME_RAIN_GAP_MULT,
  WIND_CHIME_SWING_AMP_X,
  WIND_CHIME_SWING_AMP_Z,
  WIND_CHIME_TUBE_COUNT,
  WIND_CHIME_X,
  WIND_CHIME_Z,
  WindChimeTimer,
} from '../src/world/terraceWindChime.ts';
import { sfx } from '../src/audio/index.ts';

const half = () => 0.5;

function stepUntilChime(
  timer: WindChimeTimer,
  hour: number,
  weather: 'sunny' | 'rain' | 'cloudy',
  rng: () => number,
  maxSteps = 3000,
  dt = 0.1
): { at: number; volume: number } {
  for (let i = 1; i <= maxSteps; i++) {
    const v = timer.update(dt, hour, weather, true, rng);
    if (v > 0) return { at: i * dt, volume: v };
  }
  return { at: -1, volume: 0 };
}

function yardDecorButtonHtml(html: string): string {
  const start = html.indexOf('<button data-yard-decor="lonceng_angin"');
  assert.ok(start >= 0, 'tombol lonceng angin ada di kartu Toko');
  const end = html.indexOf('</button>', start);
  assert.ok(end >= 0, 'tombol lonceng angin tertutup rapi');
  return html.slice(start, end + '</button>'.length);
}

test('lonceng angin dijual di Toko & bunyinya lebih pelan saat malam', () => {
  const item = YARD_DECOR_CATALOG.find((d) => d.id === 'lonceng_angin');
  assert.ok(item, 'lonceng angin ada di katalog dekor Toko');
  assert.ok(item.price > 0);
  assert.equal(item.unlockLevel, 1);
  assert.equal(item.requiredUpgrade, 'blok_b_lantai_2');
  assert.ok(item.name.length > 0 && item.description.length > 0);

  assert.equal(isWindChimeNightHour(20), true);
  assert.equal(isWindChimeNightHour(23), true);
  assert.equal(isWindChimeNightHour(4), true);
  assert.equal(isWindChimeNightHour(18.5), true);
  assert.equal(isWindChimeNightHour(5.4), true);
  assert.equal(isWindChimeNightHour(5.5), false);
  assert.equal(isWindChimeNightHour(12), false);
  assert.equal(isWindChimeNightHour(18.4), false);
  assert.equal(isWindChimeNightHour(-1), true);

  assert.equal(computeWindChimeVolume(12), 1);
  assert.equal(computeWindChimeVolume(20), WIND_CHIME_NIGHT_VOLUME);
  assert.ok(computeWindChimeVolume(20) < computeWindChimeVolume(12));
});

test('lonceng angin baru bisa dibeli di Toko setelah Blok B Lantai 2 dibangun', () => {
  const st = createInitialState();
  st.money = 5_000_000;
  st.upgrades.blok_b_lantai_2 = false;
  const view = {
    shopCategory: 'dekor_cat' as const,
    shopRoomIdx: 0,
    renovasiFilter: 'taman' as const,
    showShopGuide: false,
  };
  const lockedHtml = renderRenovasiApp(st, view);
  const lockedBtn = yardDecorButtonHtml(lockedHtml);
  assert.match(lockedHtml, /Syarat: Bangun Lantai 2 Blok B/);
  assert.match(lockedBtn, /^<button data-yard-decor="lonceng_angin"/);
  assert.match(lockedBtn, /disabled/);
  assert.match(lockedBtn, /Terkunci/);
  assert.doesNotMatch(lockedBtn, /Rp 45\.000/);

  st.upgrades.blok_b_lantai_2 = true;
  const unlockedHtml = renderRenovasiApp(st, view);
  const unlockedBtn = yardDecorButtonHtml(unlockedHtml);
  assert.doesNotMatch(unlockedHtml, /Syarat: Bangun Lantai 2 Blok B/);
  assert.match(unlockedBtn, /^<button data-yard-decor="lonceng_angin"[^>]*class="[^"]*buy/);
  assert.doesNotMatch(unlockedBtn, /disabled/);
  assert.match(unlockedBtn, /Rp 45\.000/);
});

test('jeda bunyi acak sesekali & lebih jarang saat hujan', () => {
  const sunny = rollWindChimeGap('sunny', half);
  const rain = rollWindChimeGap('rain', half);
  const snow = rollWindChimeGap('cloudy', half);
  assert.ok(sunny >= WIND_CHIME_MIN_GAP && sunny <= WIND_CHIME_MAX_GAP);
  assert.ok(Math.abs(rain - sunny * WIND_CHIME_RAIN_GAP_MULT) < 1e-9);
  assert.ok(rain > sunny);
  assert.equal(snow, sunny);
  assert.equal(rollWindChimeGap('sunny', () => 0), WIND_CHIME_MIN_GAP);
  assert.equal(rollWindChimeGap('sunny', () => 1), WIND_CHIME_MAX_GAP);
});

test('belum dimiliki tidak berbunyi; setelah dimiliki berbunyi sesekali, lebih jarang saat hujan', () => {
  const timer = new WindChimeTimer();
  for (let i = 0; i < 3000; i++) {
    assert.equal(timer.update(0.1, 20, 'sunny', false, half), 0);
    assert.equal(timer.chimeVolume, 0);
  }

  // Siang cerah: bunyi pertama muncul sesekali (tidak langsung) & volume penuh.
  const sunny = new WindChimeTimer();
  const first = stepUntilChime(sunny, 12, 'sunny', half);
  assert.ok(first.at > 0, 'bunyi pertama muncul');
  assert.ok(first.at < WIND_CHIME_MAX_GAP, 'bunyi pertama tidak melebihi jeda maksimum');
  assert.equal(first.volume, 1);
  const second = stepUntilChime(sunny, 12, 'sunny', half);
  assert.ok(
    second.at >= WIND_CHIME_MIN_GAP - 0.11 && second.at <= WIND_CHIME_MAX_GAP + 0.11,
    `jeda bunyi ${second.at} dalam rentang wajar`
  );

  // Malam: volume lebih pelan.
  const night = new WindChimeTimer();
  const nightFirst = stepUntilChime(night, 21, 'sunny', half);
  assert.ok(nightFirst.at > 0);
  assert.equal(nightFirst.volume, WIND_CHIME_NIGHT_VOLUME);
  assert.ok(nightFirst.volume < first.volume);

  // Hujan: jeda berikutnya lebih panjang (lebih jarang).
  const rain = new WindChimeTimer();
  const rainFirst = stepUntilChime(rain, 12, 'rain', half);
  assert.ok(rainFirst.at > 0 && rainFirst.at < WIND_CHIME_MAX_GAP * WIND_CHIME_RAIN_GAP_MULT);
  const rainSecond = stepUntilChime(rain, 12, 'rain', half);
  assert.ok(rainSecond.at > second.at, 'hujan membuat bunyi lebih jarang');
  assert.ok(
    rainSecond.at >= WIND_CHIME_MIN_GAP * WIND_CHIME_RAIN_GAP_MULT - 0.11 &&
      rainSecond.at <= WIND_CHIME_MAX_GAP * WIND_CHIME_RAIN_GAP_MULT + 0.11
  );

  // dt <= 0 tidak memajukan timer.
  assert.equal(rain.update(0, 12, 'rain', true, half), 0);

  // Belum dimiliki lagi -> timer berhenti; dimiliki lagi -> siap berbunyi lagi.
  assert.equal(sunny.update(0.1, 12, 'sunny', false, half), 0);
  for (let i = 0; i < 1000; i++) {
    assert.equal(sunny.update(0.1, 12, 'sunny', false, half), 0);
    assert.equal(sunny.chimeVolume, 0);
  }
  const again = stepUntilChime(sunny, 12, 'sunny', half);
  assert.ok(again.at > 0 && again.at < WIND_CHIME_MAX_GAP);
});

test('acak memakai rng yang ada: deterministik per seed dan jeda bervariasi', () => {
  const collect = (seed: number, weather: 'sunny' | 'rain', hour: number, count: number) => {
    const timer = new WindChimeTimer();
    const rng = createSeededRandom(seed);
    const gaps: number[] = [];
    const volumes: number[] = [];
    let sinceLast = 0;
    for (let i = 1; i <= 40000 && gaps.length < count; i++) {
      const v = timer.update(0.05, hour, weather, true, rng);
      sinceLast += 0.05;
      if (v > 0) {
        gaps.push(sinceLast);
        volumes.push(v);
        sinceLast = 0;
      }
    }
    return { gaps, volumes };
  };

  const a = collect(4242, 'sunny', 12, 6);
  const b = collect(4242, 'sunny', 12, 6);
  const c = collect(777, 'sunny', 12, 6);
  assert.equal(a.gaps.length, 6);
  assert.deepEqual(a.gaps, b.gaps);
  assert.deepEqual(a.volumes, b.volumes);
  assert.notDeepEqual(a.gaps, c.gaps);
  assert.equal(new Set(a.gaps).size > 1, true, 'jeda bunyi berbeda-beda');
  // Bunyi pertama sengaja dipercepat; jeda berikutnya dalam rentang [MIN, MAX].
  const sunnySteady = a.gaps.slice(1);
  for (const g of sunnySteady) {
    assert.ok(g >= WIND_CHIME_MIN_GAP - 1e-9 && g <= WIND_CHIME_MAX_GAP + 0.06);
  }

  const night = collect(4242, 'sunny', 21, 2);
  assert.equal(night.gaps.length, 2);
  assert.equal(night.volumes.every((v) => v === WIND_CHIME_NIGHT_VOLUME), true);

  const rain = collect(4242, 'rain', 12, 6);
  assert.equal(rain.gaps.length, 6);
  const rainSteady = rain.gaps.slice(1);
  for (const g of rainSteady) {
    assert.ok(
      g >= WIND_CHIME_MIN_GAP * WIND_CHIME_RAIN_GAP_MULT - 1e-9 &&
        g <= WIND_CHIME_MAX_GAP * WIND_CHIME_RAIN_GAP_MULT + 0.06,
      'jeda saat hujan dalam rentang lebih jarang'
    );
  }
  const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  assert.ok(avg(rainSteady) > avg(sunnySteady), 'rata-rata jeda hujan lebih panjang');
});

test('lonceng angin bergoyang pelan & baru tampil di tiang teras setelah dibeli', () => {
  assert.ok(Math.abs(computeWindChimeSwingZ(0)) < 1e-9);
  for (let t = 0; t < 30; t += 0.6) {
    assert.ok(Math.abs(computeWindChimeSwingZ(t)) <= WIND_CHIME_SWING_AMP_Z + 1e-9);
    assert.ok(Math.abs(computeWindChimeSwingX(t)) <= WIND_CHIME_SWING_AMP_X + 1e-9);
  }
  assert.notEqual(computeWindChimeSwingZ(1), computeWindChimeSwingZ(2));
  assert.notEqual(computeWindChimeSwingX(1), computeWindChimeSwingX(2));

  const scene = new THREE.Group();
  const refs = buildTerraceWindChime(scene);
  assert.equal(refs.group.parent, scene);
  assert.equal(refs.group.name, 'kos-terrace-wind-chime');
  assert.equal(refs.group.position.x, WIND_CHIME_X);
  assert.equal(refs.group.position.y, WIND_CHIME_PIVOT_Y);
  assert.equal(refs.group.position.z, WIND_CHIME_Z);
  assert.equal(refs.group.visible, false, 'tersembunyi sebelum dibeli');
  assert.equal(refs.tubes.count, WIND_CHIME_TUBE_COUNT);
  assert.equal(refs.tubes.material, refs.tubeMat);
  assert.equal(refs.tubes.geometry, refs.tubeGeo);
  const pose = new THREE.Matrix4();
  const lengths = new Set<number>();
  for (let i = 0; i < refs.tubes.count; i++) {
    refs.tubes.getMatrixAt(i, pose);
    assert.ok(pose.elements[13] < -WIND_CHIME_HANGER_LENGTH);
    lengths.add(pose.elements[5]);
  }
  assert.equal(lengths.size, WIND_CHIME_TUBE_COUNT);

  // Belum dimiliki: tetap tersembunyi & tidak bergoyang.
  updateTerraceWindChime(refs, 1.5, false);
  assert.equal(refs.group.visible, false);
  assert.equal(refs.group.rotation.z, 0);

  // Sudah dimiliki: muncul & bergoyang pelan sesuai elapsed.
  updateTerraceWindChime(refs, 1.5, true);
  assert.equal(refs.group.visible, true);
  assert.ok(Math.abs(refs.group.rotation.z - computeWindChimeSwingZ(1.5)) < 1e-9);
  assert.ok(Math.abs(refs.group.rotation.x - computeWindChimeSwingX(1.5)) < 1e-9);
  assert.ok(Math.abs(refs.group.rotation.z) <= WIND_CHIME_SWING_AMP_Z + 1e-9);
  assert.ok(Math.abs(refs.group.rotation.x) <= WIND_CHIME_SWING_AMP_X + 1e-9);

  // Aman tanpa refs.
  updateTerraceWindChime(null, 1.5, true);

  // Denting lonceng aman dipanggil tanpa AudioContext (lingkungan tes node).
  sfx.playWindChime(1);
  sfx.playWindChime(0.3);
  sfx.playWindChime(0);
});
