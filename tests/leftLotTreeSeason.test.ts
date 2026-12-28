import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { resolveLeftLotTreeSeason } from '../src/game/sideZone/leftLotTreeSeason.ts';
import { resolveMarketTreeSeason } from '../src/game/sideZone/marketTreeSeason.ts';
import { getSeasonForDay, resolvePineNeedleTintHex } from '../src/game/core/seasons.ts';

test('pohon danau dan cemara memakai palet tropis tanpa salju dalam semua fase', () => {
  const colors = new Set<number>();
  for (const day of [1, 11, 21, 31]) {
    for (const weather of ['sunny', 'rain', 'cloudy'] as const) {
      const look = resolveLeftLotTreeSeason(day, weather);
      const season = getSeasonForDay(day);
      assert.equal(look.seasonId, season.id);
      assert.equal(look.showSnowCaps, false);
      assert.equal(look.leafColorHex, weather === 'rain' ? season.foliageRainTintHex : season.foliageTintHex);
      assert.equal(look.pineColorHex, resolvePineNeedleTintHex(season.id, weather === 'rain'));
      if (weather === 'sunny') colors.add(look.leafColorHex);
    }
  }
  assert.equal(colors.size, 4);
  assert.notEqual(resolveLeftLotTreeSeason(1, 'rain').leafColorHex, resolveLeftLotTreeSeason(1, 'sunny').leafColorHex);
});

test('hari tidak valid tetap aman & resep daun sama persis dengan pohon kos/pasar', () => {
  const fallback = resolveLeftLotTreeSeason(Number.NaN, 'sunny');
  assert.equal(fallback.seasonId, 'spring');
  for (const [day, weather] of [
    [1, 'sunny'],
    [11, 'rain'],
    [25, 'sunny'],
    [31, 'cloudy'],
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
  assert.match(leftLot, /new LeftLotTrees\(/);
  assert.match(leftLot, /public syncLighting\(timeOfDay: number, weather: string, day = 1\): void/);
  assert.match(leftLot, /this\.leftLotTrees\.applySeason\(safeDay, w, this\.weatherFxEnabled\)/);

  // Main mengirim hari ke Lahan Kiri di loop gameplay & saat masuk zona.
  assert.match(main, /this\.leftLotZone\.syncLighting\(this\.state\.timeOfDay, zoneWeather, this\.state\.day\)/);
  assert.match(
    main,
    /this\.leftLotZone\.syncLighting\(this\.state\.timeOfDay, this\.state\.weather \?\? 'sunny', this\.state\.day\)/
  );
});
