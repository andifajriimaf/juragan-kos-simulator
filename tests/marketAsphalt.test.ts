import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const marketScene = readFileSync(resolve('src/world/sideZone/marketScene.ts'), 'utf8');
const envBuilder = readFileSync(resolve('src/world/environmentBuilder.ts'), 'utf8');
const rainWetness = readFileSync(resolve('src/world/rainWetness.ts'), 'utf8');

test('aspal jalan Pasar RT 04 memakai tekstur & parameter yang sama dengan tile aspal depan kos', () => {
  // Tile jalan depan kos (highway_road.glb) memakai roadTileMat dengan repeat 4×2, tanpa garis tepi.
  assert.match(envBuilder, /makeAsphaltTexture\(4, 2, false\)/);
  assert.match(envBuilder, /makeAsphaltBumpTexture\(4, 2\)/);
  assert.match(envBuilder, /makeAsphaltRoughnessTexture\(4, 2\)/);
  // Jalan pasar memakai tekstur ter-cache yang sama (objek CanvasTexture identik).
  assert.match(marketScene, /const KOS_ROAD_REPEAT_X = 4;/);
  assert.match(marketScene, /const KOS_ROAD_REPEAT_Y = 2;/);
  assert.match(marketScene, /map: makeAsphaltTexture\(KOS_ROAD_REPEAT_X, KOS_ROAD_REPEAT_Y, false\)/);
  assert.match(marketScene, /bumpMap: makeAsphaltBumpTexture\(KOS_ROAD_REPEAT_X, KOS_ROAD_REPEAT_Y\)/);
  assert.match(marketScene, /roughnessMap: makeAsphaltRoughnessTexture\(KOS_ROAD_REPEAT_X, KOS_ROAD_REPEAT_Y\)/);
  assert.match(marketScene, /bumpScale: 0\.24,/);
  assert.match(marketScene, /roughness: 0\.92,/);
  assert.match(marketScene, /metalness: 0\.03,/);
});

test('jalan pasar memakai UV (0,0) seperti mesh road highway_road.glb yang tanpa UV', () => {
  // Mesh "road" highway_road.glb tidak punya atribut UV sehingga aspal depan kos tampil rata gelap.
  assert.match(
    marketScene,
    /const roadUv = roadGeo\.getAttribute\('uv'\);\s*if \(roadUv\) \{\s*for \(let i = 0; i < roadUv\.count; i\+\+\) roadUv\.setXY\(i, 0, 0\);\s*\}/
  );
});

test('respons basah aspal pasar sama persis dengan RainWetness jalan depan kos', () => {
  // Nilai basah penuh di rainWetness (w = 1): roughness 0.92 - 0.72, metalness 0.03 + 0.24,
  // & color.setRGB(1 - 0.3, 1 - 0.27, 1 - 0.21). Di luar hujan aspal kembali putih doff.
  assert.match(rainWetness, /roughness = 0\.92 - w \* 0\.72/);
  assert.match(rainWetness, /metalness = 0\.03 \+ w \* 0\.24/);
  assert.match(rainWetness, /roadTile\.color\.setRGB\(1 - w \* 0\.3, 1 - w \* 0\.27, 1 - w \* 0\.21\)/);
  assert.match(marketScene, /this\.asphaltMat\.roughness = isRain \? 0\.2 : 0\.92;/);
  assert.match(marketScene, /this\.asphaltMat\.metalness = isRain \? 0\.27 : 0\.03;/);
  assert.match(marketScene, /if \(isRain\) \{\s*this\.asphaltMat\.color\.setRGB\(0\.7, 0\.73, 0\.79\);\s*\} else \{\s*this\.asphaltMat\.color\.setRGB\(1, 1, 1\);\s*\}/);
});
