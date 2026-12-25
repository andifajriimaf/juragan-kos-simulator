import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { resolveLeftLotTreeSeason } from '../src/game/sideZone/leftLotTreeSeason.ts';
import { resolveMarketTreeSeason } from '../src/game/sideZone/marketTreeSeason.ts';
import { resolvePineNeedleTintHex } from '../src/game/core/seasons.ts';

function isGreenish(hex: number): boolean {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  return g > r && g > b;
}

test('pohon & cemara danau mengikuti musim pohon kos: semi pink, panas alami, gugur jingga, salju beku', () => {
  const spring = resolveLeftLotTreeSeason(1, 'sunny');
  assert.equal(spring.seasonId, 'spring');
  assert.equal(spring.leafColorHex, 0xffc4de);
  assert.equal(spring.leafEmissiveHex, 0xf472b6);
  assert.equal(spring.leafEmissiveIntensity, 0.42);
  assert.equal(spring.showSnowCaps, false);

  const summer = resolveLeftLotTreeSeason(11, 'sunny');
  assert.equal(summer.seasonId, 'summer');
  assert.equal(summer.leafColorHex, 0xffffff);
  assert.equal(summer.leafEmissiveIntensity, 0);
  assert.equal(summer.showSnowCaps, false);

  const autumn = resolveLeftLotTreeSeason(25, 'sunny');
  assert.equal(autumn.seasonId, 'autumn');
  assert.equal(autumn.leafColorHex, 0xffc069);
  assert.equal(autumn.showSnowCaps, false);

  const winter = resolveLeftLotTreeSeason(31, 'sunny');
  assert.equal(winter.seasonId, 'winter');
  assert.equal(winter.leafColorHex, 0xdfe9f3);
  assert.equal(winter.showSnowCaps, true);
});

test('cemara tetap hijau sepanjang tahun (tidak ikut pink/jingga) & tint jarumnya sama dengan cemara kosan', () => {
  for (const day of [1, 11, 25, 31]) {
    for (const weather of ['sunny', 'rain', 'snow'] as const) {
      const look = resolveLeftLotTreeSeason(day, weather);
      // Sunny di semi/panas/gugur = 0xffffff (warna jarum asli dari tekstur); hujan/salju tetap hijau kebiruan.
      const naturalOrGreen = look.pineColorHex === 0xffffff || isGreenish(look.pineColorHex);
      assert.ok(naturalOrGreen, `jarum cemara hari ${day} (${weather}) harus tetap hijau`);
      assert.notEqual(look.pineColorHex, 0xffc4de);
      if (weather !== 'sunny') assert.ok(isGreenish(look.pineColorHex));
    }
  }
  // Sunny di semi/panas/gugur = putih (warna jarum asli), salju & hujan bergeser seperti kosan.
  const springPine = resolveLeftLotTreeSeason(1, 'sunny').pineColorHex;
  for (const day of [1, 11, 25]) {
    assert.equal(resolveLeftLotTreeSeason(day, 'sunny').pineColorHex, resolvePineNeedleTintHex('spring', false));
    assert.equal(resolveLeftLotTreeSeason(day, 'sunny').pineColorHex, 0xffffff);
  }
  const winterPine = resolveLeftLotTreeSeason(31, 'sunny').pineColorHex;
  assert.equal(winterPine, 0xb7d4cc);
  assert.notEqual(winterPine, springPine);
  assert.equal(resolveLeftLotTreeSeason(3, 'rain').pineColorHex, 0xc2d8c2);
});

test('cuaca salju memaksa musim salju & hujan menggelapkan daun tanpa mengubah cemara jadi pink', () => {
  const snowInSummer = resolveLeftLotTreeSeason(11, 'snow');
  assert.equal(snowInSummer.seasonId, 'winter');
  assert.equal(snowInSummer.showSnowCaps, true);
  assert.equal(snowInSummer.leafColorHex, 0xdfe9f3);
  assert.equal(snowInSummer.pineColorHex, 0xb7d4cc);
  assert.ok(isGreenish(snowInSummer.pineColorHex));

  const rainInSpring = resolveLeftLotTreeSeason(3, 'rain');
  assert.equal(rainInSpring.seasonId, 'spring');
  assert.equal(rainInSpring.leafColorHex, 0xe6a1c0);
  assert.ok(Math.abs(rainInSpring.leafEmissiveIntensity - 0.42 * 0.72) < 1e-9);
  assert.equal(rainInSpring.showSnowCaps, false);
  assert.equal(rainInSpring.pineColorHex, 0xc2d8c2);
  assert.notEqual(rainInSpring.pineColorHex, resolveLeftLotTreeSeason(3, 'sunny').pineColorHex);
});

test('hari tidak valid tetap aman & resep daun sama persis dengan pohon kos/pasar', () => {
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
    assert.equal(lake.leafColorHex, kos.leafColorHex);
    assert.equal(lake.leafEmissiveHex, kos.leafEmissiveHex);
    assert.equal(lake.leafEmissiveIntensity, kos.leafEmissiveIntensity);
    assert.equal(lake.showSnowCaps, kos.showSnowCaps);
  }
  assert.equal(resolveLeftLotTreeSeason(41, 'sunny').seasonId, 'spring');
});

test('pohon danau memakai model kosan: pohon biasa CommonTree, cemara Pine_2, musim diterapkan, & main mengirim day', () => {
  const lakeTrees = readFileSync(resolve('src/world/sideZone/leftLotTrees.ts'), 'utf8');
  const leftLot = readFileSync(resolve('src/world/sideZone/leftLotScene.ts'), 'utf8');
  const marketScene = readFileSync(resolve('src/world/sideZone/marketScene.ts'), 'utf8');
  const kit = readFileSync(resolve('src/world/naturePackTrees.ts'), 'utf8');
  const propsLoader = readFileSync(resolve('src/world/realisticPropsLoader.ts'), 'utf8');
  const main = readFileSync(resolve('src/main.ts'), 'utf8');

  // Kit pohon bersama: model & skala yang sama persis dipakai pohon kos, pasar, & danau.
  assert.match(kit, /CommonTree_1\.gltf/);
  assert.match(kit, /CommonTree_2\.gltf/);
  assert.match(kit, /CommonTree_3\.gltf/);
  assert.match(kit, /Pine_2\.gltf/);
  assert.match(kit, /export async function loadKosTreeTemplates\(/);
  assert.match(kit, /export function placeKosTree\(/);
  assert.match(kit, /export function commonTreeScaleVariation\(/);
  assert.match(propsLoader, /COMMON_TREE_MODEL_URLS/);
  assert.match(propsLoader, /PINE_TREE_MODEL_URL/);
  assert.match(propsLoader, /commonTreeScaleVariation\(mountIdx\)/);

  // Danau menanam pohon biasa (templates.common) + cemara (templates.pine) lewat kit kosan.
  assert.match(lakeTrees, /const REGULAR_TREE_SPOTS/);
  assert.match(lakeTrees, /const PINE_TREE_SPOTS/);
  assert.match(lakeTrees, /loadKosTreeTemplates\(loader\)/);
  assert.match(lakeTrees, /templates\.common\[/);
  assert.match(lakeTrees, /templates\.pine/);
  assert.match(lakeTrees, /placeKosTree\(/);
  assert.match(lakeTrees, /commonTreeScaleVariation\(i\)/);
  assert.match(lakeTrees, /resolveLeftLotTreeSeason\(day, weather\)/);
  assert.match(lakeTrees, /look\.showSnowCaps && weatherFxEnabled/);
  assert.doesNotMatch(lakeTrees, /new THREE\.(CylinderGeometry|DodecahedronGeometry|ConeGeometry)/);

  // Pasar memakai kit yang sama untuk semua pohonnya (sela ruko + balik gapura gang).
  assert.match(marketScene, /loadKosTreeTemplates\(loader, false\)/);
  assert.match(marketScene, /placeKosTree\(/);
  assert.match(marketScene, /const MARKET_GANG_BACK_TREE_SPOTS/);
  assert.doesNotMatch(marketScene, /buildGangAlleyBackTrees/);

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
