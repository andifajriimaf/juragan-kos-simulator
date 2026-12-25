import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  getMarketGroundY,
  MARKET_GANG_TOP_Y,
  MARKET_PATIO_TOP_Y,
  MARKET_SIDEWALK_TOP_Y,
} from '../src/world/sideZone/marketGround.ts';

test('trotoar Pasar RT 04 mengangkat kaki Juragan ke permukaan ubin, tidak tenggelam 12 cm', () => {
  assert.equal(MARKET_SIDEWALK_TOP_Y, 0.12);
  // Trotoar utara: depan ruko (z = 4.5, sebelumnya 0 karena targetGroundY KosKita mulai 5.88)
  // sampai tepi kanstin (z = 7.9, sebelumnya juga 0 karena batas KosKita berhenti di 7.82).
  assert.equal(getMarketGroundY(-15.6, 4.5), MARKET_SIDEWALK_TOP_Y);
  assert.equal(getMarketGroundY(-5.2, 5.9), MARKET_SIDEWALK_TOP_Y);
  assert.equal(getMarketGroundY(12.0, 7.9), MARKET_SIDEWALK_TOP_Y);
  // Trotoar selatan: tepi kanstin (z = 14.55) sampai batas jalan (z = 17.4).
  assert.equal(getMarketGroundY(0, 14.55), MARKET_SIDEWALK_TOP_Y);
  assert.equal(getMarketGroundY(15.0, 17.4), MARKET_SIDEWALK_TOP_Y);
  // Jalan aspal, rumput belakang ruko, & luar trotoar tetap tanah (0).
  assert.equal(getMarketGroundY(0, 11.25), 0);
  assert.equal(getMarketGroundY(0, -3.5), 0);
  assert.equal(getMarketGroundY(40, 6.5), 0);
});

test('patio semen depan ruko & jalan kerikil gang memakai ketinggian mesh-nya sendiri', () => {
  assert.equal(getMarketGroundY(0, 1.2), MARKET_PATIO_TOP_Y);
  assert.equal(getMarketGroundY(-10.4, -3.2), MARKET_GANG_TOP_Y);
});

test('MarketZone & main.ts memakai sumber ketinggian yang sama untuk trotoar pasar', () => {
  const marketScene = readFileSync(resolve('src/world/sideZone/marketScene.ts'), 'utf8');
  const main = readFileSync(resolve('src/main.ts'), 'utf8');
  assert.match(marketScene, /import \{[\s\S]*?getMarketGroundY[\s\S]*?\} from '\.\/marketGround';/);
  assert.match(
    marketScene,
    /public getGroundY\(x: number, z: number\): number \{\s*return getMarketGroundY\(x, z\);/
  );
  // Mesh trotoar & patio memakai konstanta yang sama dengan getMarketGroundY (anti-drift).
  assert.match(marketScene, /MARKET_NORTH_SIDEWALK_DEPTH/);
  assert.match(marketScene, /MARKET_SOUTH_SIDEWALK_DEPTH/);
  assert.match(marketScene, /MARKET_PATIO_TOP_Y - MARKET_PATIO_THICKNESS \/ 2/);
  // Zona Pasar mengikat customGroundY ke MarketZone.getGroundY seperti Lahan Kiri.
  assert.match(
    main,
    /this\.controls\.customGroundY = \(x, z\) =>\s*this\.marketZone \? this\.marketZone\.getGroundY\(x, z\) : 0;/
  );
});
