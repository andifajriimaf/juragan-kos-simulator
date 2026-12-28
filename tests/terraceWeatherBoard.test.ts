import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { formatClock } from '../src/data/data.ts';
import { buildWeatherForecast, WEATHER_SUNRISE_HOUR, WEATHER_SUNSET_HOUR } from '../src/game/core/weatherApp.ts';
import { WALL_CLOCK_RADIUS, WALL_CLOCK_X, WALL_CLOCK_Y, WALL_CLOCK_Z } from '../src/world/terraceWallClock.ts';
import {
  buildTerraceWeatherBoard,
  updateTerraceWeatherBoard,
  WEATHER_BOARD_CANVAS_H,
  WEATHER_BOARD_CANVAS_W,
  WEATHER_BOARD_GAP,
  WEATHER_BOARD_HEIGHT,
  WEATHER_BOARD_HOURS,
  WEATHER_BOARD_WIDTH,
  WEATHER_BOARD_X,
  WEATHER_BOARD_Y,
  WEATHER_BOARD_Z,
  type TerraceWeatherBoardRefs,
} from '../src/world/terraceWeatherBoard.ts';

test('papan prakiraan cuaca kecil terpasang di dinding teras di samping jam dinding (tidak tumpang tindih)', () => {
  assert.equal(WEATHER_BOARD_HOURS, 3);
  assert.equal(WEATHER_BOARD_Y, WALL_CLOCK_Y);
  assert.equal(WEATHER_BOARD_Z, WALL_CLOCK_Z);
  // Tepi kanan papan berjarak aman dari tepi kiri jam dinding.
  const boardRight = WEATHER_BOARD_X + WEATHER_BOARD_WIDTH / 2;
  const clockLeft = WALL_CLOCK_X - WALL_CLOCK_RADIUS;
  assert.ok(Math.abs(clockLeft - boardRight - WEATHER_BOARD_GAP) < 1e-9);
  assert.ok(boardRight < clockLeft, 'papan tidak menutupi jam dinding');
  // Tepi kiri papan masih di panel dinding Kamar 102 (x = -2.0) & papan kecil.
  assert.ok(WEATHER_BOARD_X - WEATHER_BOARD_WIDTH / 2 > -2.0, 'papan tidak menabrak sekat kamar');
  assert.ok(WEATHER_BOARD_WIDTH < 0.6 && WEATHER_BOARD_HEIGHT < 0.6, 'papan tetap kecil & ringkas');

  const scene = new THREE.Group();
  const refs = buildTerraceWeatherBoard(scene);
  assert.equal(refs.group.parent, scene);
  assert.equal(refs.group.name, 'kos-terrace-weather-board');
  assert.equal(refs.group.visible, true);
  assert.equal(refs.group.position.x, WEATHER_BOARD_X);
  assert.equal(refs.group.position.y, WEATHER_BOARD_Y);
  assert.equal(refs.group.position.z, WEATHER_BOARD_Z);
  assert.equal(refs.lastDay, -1);
  assert.equal(refs.lastHour, -1);
  assert.equal(refs.canvas, null, 'tanpa canvas (lingkungan node) papan tetap terbangun');
  assert.equal(refs.texture, null);
  const face = refs.group.getObjectByName('terrace-weather-board-face') as THREE.Mesh | undefined;
  assert.ok(face, 'bidang wajah papan ada');
  assert.ok(refs.group.getObjectByName('terrace-weather-board-backing'), 'alas papan ada');
});

test('papan menampilkan 3 jam perkiraan terdekat + terbit/terbenam; digambar ulang hanya saat jam/hari berubah', () => {
  const texts: string[] = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    fillText(text: string) {
      texts.push(text);
    },
  };
  const canvas = {
    width: WEATHER_BOARD_CANVAS_W,
    height: WEATHER_BOARD_CANVAS_H,
    getContext: () => ctx,
  };
  const texture = { needsUpdate: false };
  const refs: TerraceWeatherBoardRefs = {
    group: new THREE.Group(),
    canvas: canvas as unknown as HTMLCanvasElement,
    texture: texture as unknown as THREE.CanvasTexture,
    lastDay: -1,
    lastHour: -1,
  };

  // Jam 12.xx: perkiraan terdekat 13.00, 14.00, 15.00 dari siklus musim yang ada.
  updateTerraceWeatherBoard(refs, 2, 12.5);
  assert.equal(texture.needsUpdate, true);
  assert.equal(refs.lastDay, 2);
  assert.equal(refs.lastHour, 12);
  assert.ok(texts.includes('PRAKIRAAN CUACA'));
  const expected = buildWeatherForecast(2, 12, WEATHER_BOARD_HOURS);
  assert.equal(expected.length, WEATHER_BOARD_HOURS);
  for (const f of expected) {
    assert.ok(texts.includes(formatClock(f.hour)), `jam ${formatClock(f.hour)} tampil`);
    assert.ok(texts.includes(f.icon), `ikon ${f.icon} tampil`);
    assert.ok(texts.includes(f.label), `label ${f.label} tampil`);
  }
  assert.ok(texts.some((t) => t.includes(`Terbit ${formatClock(WEATHER_SUNRISE_HOUR)}`)));
  assert.ok(texts.some((t) => t.includes(`Terbenam ${formatClock(WEATHER_SUNSET_HOUR)}`)));

  // Masih jam yang sama (menit berganti): tidak menggambar ulang.
  texture.needsUpdate = false;
  const countAfterDraw = texts.length;
  updateTerraceWeatherBoard(refs, 2, 12.9);
  assert.equal(texture.needsUpdate, false);
  assert.equal(texts.length, countAfterDraw);
  assert.equal(refs.lastHour, 12);

  // Blok jam berikutnya: gambar ulang dengan 3 jam terdekat yang baru.
  updateTerraceWeatherBoard(refs, 2, 13.0);
  assert.equal(texture.needsUpdate, true);
  assert.equal(refs.lastHour, 13);
  assert.ok(texts.includes('14.00'));
  assert.ok(texts.includes('15.00'));
  assert.ok(texts.includes('16.00'));

  // Hari berganti pada jam yang sama: tetap gambar ulang.
  texture.needsUpdate = false;
  updateTerraceWeatherBoard(refs, 3, 13.0);
  assert.equal(texture.needsUpdate, true);
  assert.equal(refs.lastDay, 3);

  // Aman tanpa refs / canvas maupun nilai aneh.
  assert.doesNotThrow(() => updateTerraceWeatherBoard(null, 3, 13));
  updateTerraceWeatherBoard(refs, Number.NaN, Number.NaN);
  assert.equal(refs.lastDay, 1);
  assert.equal(refs.lastHour, 0);
  const bare = buildTerraceWeatherBoard(new THREE.Group());
  assert.equal(bare.canvas, null);
  updateTerraceWeatherBoard(bare, 4, 8);
  assert.equal(bare.lastDay, 4);
  assert.equal(bare.lastHour, 8);
});

test('papan cuaca memakai satu tekstur kanvas & tersambung ke KosWorld dekat jam dinding', () => {
  const boardSrc = readFileSync(resolve('src/world/terraceWeatherBoard.ts'), 'utf8');
  const worldSrc = readFileSync(resolve('src/world/KosWorld.ts'), 'utf8');
  assert.equal(
    (boardSrc.match(/new THREE\.CanvasTexture/g) ?? []).length,
    1,
    'satu tekstur kanvas untuk seluruh isi papan'
  );
  assert.ok(boardSrc.includes('buildWeatherForecast(day, hour, WEATHER_BOARD_HOURS, currentWeather, extremeRain)'));
  assert.ok(boardSrc.includes('WEATHER_SUNRISE_HOUR') && boardSrc.includes('WEATHER_SUNSET_HOUR'));

  const updateStart = boardSrc.indexOf('export function updateTerraceWeatherBoard');
  assert.ok(updateStart > 0);
  const updateBody = boardSrc.slice(updateStart);
  assert.ok(updateBody.includes('safeDay === refs.lastDay && safeHour === refs.lastHour'));
  assert.ok(!updateBody.includes('new THREE.'), 'update papan tidak membuat objek THREE baru');
  assert.ok(!updateBody.includes('buildWeatherForecast('), 'perkiraan hanya dihitung saat jam/hari berubah');

  assert.ok(worldSrc.includes('buildTerraceWeatherBoard(this.scene)'));
  assert.ok(worldSrc.includes('updateTerraceWeatherBoard(this.terraceWeatherBoard, day, hour, weather, extremeRain)'));
  assert.ok(worldSrc.includes('this.updateTerraceWeatherBoard(state.day, state.timeOfDay, state.weather,'));
});
