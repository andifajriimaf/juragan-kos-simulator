import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const marketScene = readFileSync(resolve('src/world/sideZone/marketScene.ts'), 'utf8');
const envBuilder = readFileSync(resolve('src/world/environmentBuilder.ts'), 'utf8');
const rainWetness = readFileSync(resolve('src/world/rainWetness.ts'), 'utf8');

test('kos and market share one asphalt map with UVs scaled to road size', () => {
  for (const source of [envBuilder, marketScene]) {
    assert.match(source, /map: makeCozyAsphalt\(\)/);
    assert.doesNotMatch(source, /makeAsphalt(Bump|Roughness)Texture|roadUv\.setXY/);
  }
  assert.match(envBuilder, /makeCozyRoadGeometry\(160, 8.6\)/);
  assert.match(marketScene, /makeCozyRoadGeometry\(MARKET_ROAD_LENGTH, MARKET_ROAD_DEPTH\)/);
  const loader = readFileSync(resolve('src/world/realisticPropsLoader.ts'), 'utf8');
  assert.doesNotMatch(loader, /highway_road\.glb/);
});

test('respons basah aspal pasar sama persis dengan RainWetness jalan depan kos', () => {
  // Nilai basah penuh di rainWetness (w = 1): roughness 0.92 - 0.72, metalness 0.03 + 0.24,
  // & color.setRGB(1 - 0.3, 1 - 0.27, 1 - 0.21). Di luar hujan aspal kembali putih doff.
  assert.match(rainWetness, /roughness = 0\.92 - w \* 0\.72/);
  assert.match(rainWetness, /metalness = 0\.03 \+ w \* 0\.24/);
  assert.match(rainWetness, /surfaces\.road\.color\.setRGB\(1 - w \* 0\.3, 1 - w \* 0\.27, 1 - w \* 0\.21\)/);
  assert.match(marketScene, /this\.asphaltMat\.roughness = isRain \? 0\.2 : 0\.92;/);
  assert.match(marketScene, /this\.asphaltMat\.metalness = isRain \? 0\.27 : 0\.03;/);
  assert.match(marketScene, /if \(isRain\) \{\s*this\.asphaltMat\.color\.setRGB\(0\.7, 0\.73, 0\.79\);\s*\} else \{\s*this\.asphaltMat\.color\.setRGB\(1, 1, 1\);\s*\}/);
});
