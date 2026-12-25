import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { resolveLeftLotTreeSeason } from '../src/game/sideZone/leftLotTreeSeason.ts';
import { resolveMarketTreeSeason } from '../src/game/sideZone/marketTreeSeason.ts';

function isGreenish(hex: number): boolean {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  return g > r && g > b;
}

test('pohon & cemara danau mengikuti musim pohon kos: semi pink, panas hijau, gugur jingga, salju bertutup', () => {
  const spring = resolveLeftLotTreeSeason(1, 'sunny');
  assert.equal(spring.seasonId, 'spring');
  assert.deepEqual(spring.leafColors, [0xe88db4, 0xf6a8ca, 0xffc4de]);
  assert.equal(spring.leafEmissiveHex, 0xf472b6);
  assert.equal(spring.leafEmissiveIntensity, 0.42);
  assert.equal(spring.showSnowCaps, false);

  const summer = resolveLeftLotTreeSeason(11, 'sunny');
  assert.equal(summer.seasonId, 'summer');
  assert.deepEqual(summer.leafColors, [0x2e6f38, 0x418d40, 0x5ca647]);
  assert.equal(summer.leafEmissiveIntensity, 0);
  assert.equal(summer.showSnowCaps, false);

  const autumn = resolveLeftLotTreeSeason(25, 'sunny');
  assert.equal(autumn.seasonId, 'autumn');
  assert.deepEqual(autumn.leafColors, [0xb45309, 0xd97706, 0xf59e0b]);
  assert.equal(autumn.showSnowCaps, false);

  const winter = resolveLeftLotTreeSeason(31, 'sunny');
  assert.equal(winter.seasonId, 'winter');
  assert.deepEqual(winter.leafColors, [0x82a097, 0x9cb9b0, 0xb8d3ca]);
  assert.equal(winter.showSnowCaps, true);
});

test('cemara tetap hijau sepanjang tahun (tidak ikut pink/jingga) & hanya bertutup salju di musim salju', () => {
  for (const day of [1, 11, 25, 31]) {
    const look = resolveLeftLotTreeSeason(day, 'sunny');
    for (const hex of look.pineColors) {
      assert.ok(isGreenish(hex), `jarum cemara hari ${day} harus tetap hijau (#${hex.toString(16)})`);
    }
    assert.equal(look.showSnowCaps, look.seasonId === 'winter');
  }
  const winterPine = resolveLeftLotTreeSeason(31, 'sunny').pineColors;
  const summerPine = resolveLeftLotTreeSeason(11, 'sunny').pineColors;
  assert.notDeepEqual(winterPine, summerPine);
});

test('cuaca salju memaksa musim salju & hujan menggelapkan daun tanpa mengubah cemara jadi pink', () => {
  const snowInSummer = resolveLeftLotTreeSeason(11, 'snow');
  assert.equal(snowInSummer.seasonId, 'winter');
  assert.equal(snowInSummer.showSnowCaps, true);
  assert.deepEqual(snowInSummer.leafColors, [0x82a097, 0x9cb9b0, 0xb8d3ca]);
  for (const hex of snowInSummer.pineColors) {
    assert.ok(isGreenish(hex), `cemara musim salju harus tetap hijau (#${hex.toString(16)})`);
  }

  const rainInSpring = resolveLeftLotTreeSeason(3, 'rain');
  assert.equal(rainInSpring.seasonId, 'spring');
  assert.deepEqual(rainInSpring.leafColors, [0xd17da3, 0xe093b5, 0xe6a1c0]);
  assert.ok(Math.abs(rainInSpring.leafEmissiveIntensity - 0.42 * 0.72) < 1e-9);
  assert.equal(rainInSpring.showSnowCaps, false);
  assert.notDeepEqual(rainInSpring.pineColors, resolveLeftLotTreeSeason(3, 'sunny').pineColors);
  for (const hex of rainInSpring.pineColors) {
    assert.ok(isGreenish(hex), `cemara hujan harus tetap hijau (#${hex.toString(16)})`);
  }
});

test('hari tidak valid tetap aman & palet daun sama persis dengan pohon kos/pasar', () => {
  const fallback = resolveLeftLotTreeSeason(Number.NaN, 'sunny');
  assert.equal(fallback.seasonId, 'spring');
  for (const [day, weather] of [
    [1, 'sunny'],
    [11, 'rain'],
    [25, 'sunny'],
    [31, 'snow'],
  ] as const) {
    const lake = resolveLeftLotTreeSeason(day, weather);
    const kos = resolveMarketTreeSeason(day, weather);
    assert.deepEqual(lake.leafColors, kos.colors);
    assert.equal(lake.leafEmissiveHex, kos.emissiveHex);
    assert.equal(lake.showSnowCaps, kos.showSnowCaps);
  }
  assert.equal(resolveLeftLotTreeSeason(41, 'sunny').seasonId, 'spring');
});

test('pohon danau: pohon biasa + cemara + tutup salju, syncLighting menerima hari, & main mengirim day', () => {
  const lakeTrees = readFileSync(resolve('src/world/sideZone/leftLotTrees.ts'), 'utf8');
  const leftLot = readFileSync(resolve('src/world/sideZone/leftLotScene.ts'), 'utf8');
  const main = readFileSync(resolve('src/main.ts'), 'utf8');

  // Pohon biasa & cemara sama-sama dibangun; warna musim & tutup salju diterapkan lewat applySeason.
  assert.match(lakeTrees, /const REGULAR_TREE_SPOTS/);
  assert.match(lakeTrees, /const PINE_TREE_SPOTS/);
  assert.match(lakeTrees, /private buildPineTree\(/);
  assert.match(lakeTrees, /private attachPuffSnowCap\(/);
  assert.match(lakeTrees, /resolveLeftLotTreeSeason\(day, weather\)/);
  assert.match(lakeTrees, /look\.showSnowCaps && weatherFxEnabled/);

  // Lahan Kiri memakai pembangun pohon musiman & meneruskan hari ke aturan musim.
  assert.match(leftLot, /new LeftLotTrees\(\)/);
  assert.match(leftLot, /public syncLighting\(timeOfDay: number, weather: string, day = 1\): void/);
  assert.match(leftLot, /this\.leftLotTrees\.applySeason\(safeDay, w, this\.weatherFxEnabled\)/);

  // Main mengirim hari ke Lahan Kiri di loop gameplay & saat masuk zona.
  assert.match(main, /this\.leftLotZone\.syncLighting\(this\.state\.timeOfDay, zoneWeather, this\.state\.day\)/);
  assert.match(
    main,
    /this\.leftLotZone\.syncLighting\(this\.state\.timeOfDay, this\.state\.weather \?\? 'sunny', this\.state\.day\)/
  );
});
