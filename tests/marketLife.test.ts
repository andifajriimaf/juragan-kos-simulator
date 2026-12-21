import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const marketScene = readFileSync(resolve('src/world/sideZone/marketScene.ts'), 'utf8');
const villagers = readFileSync(resolve('src/world/sideZone/marketVillagers.ts'), 'utf8');
const leftLot = readFileSync(resolve('src/world/sideZone/leftLotScene.ts'), 'utf8');
const gangGate = readFileSync(resolve('src/world/sideZone/gangGate.ts'), 'utf8');
const interactions = readFileSync(resolve('src/ui/interactions/performInteraction.ts'), 'utf8');
const main = readFileSync(resolve('src/main.ts'), 'utf8');

test('pasar punya warga: pedagang berdiri & pejalan mondar-mandir, animasi lewat update(dt)', () => {
  // Minimal 3 pedagang menjaga dagangan + 4 pejalan di trotoar pasar.
  const specs = villagers.match(/id: 'market_villager_/g) ?? [];
  assert.ok(specs.length >= 7, `harus ada >=7 warga pasar, dapat ${specs.length}`);
  assert.match(villagers, /kind: 'street_npc'/);
  assert.match(villagers, /setWalking\(spec\.speed > 0\)/);
  assert.match(villagers, /rig\.update\(dt\)/);
  // Payung ikut cuaca & sumber daya dibersihkan saat scene dibuang.
  assert.match(villagers, /setUmbrella\(raining/);
  assert.match(villagers, /dispose\(\)/);

  // Pasar membangun warga sekali, memperbaruinya di update(), & membersihkannya di dispose().
  assert.match(marketScene, /buildMarketVillagers\(\{ scene: this\.scene, interactables: this\.interactables \}\)/);
  assert.match(marketScene, /this\.villagers\.update\(safeDt\)/);
  assert.match(marketScene, /this\.villagers\.setRaining\(isRain\)/);
  assert.match(marketScene, /this\.villagers\.dispose\(\)/);
});

test('gang kecil di antara dua toko awal menembus ke Kebun & Danau, dan sebaliknya', () => {
  // Gang: lantai + gerbang kayu + papan arah + portal di antara Kios Bibit & Toko Pancing.
  assert.match(marketScene, /private buildGangAlley\(\): void/);
  assert.match(marketScene, /this\.buildGangAlley\(\)/);
  assert.match(marketScene, /const cx = -10\.4;/);
  assert.match(marketScene, /KEBUN & DANAU/);
  assert.match(marketScene, /kind: 'zone_portal_left_top'/);
  // Batas jalan pasar diperlebar sampai ujung gang di belakang toko.
  assert.match(marketScene, /minZ: -5\.0,/);

  // Sisi danau: gapura "GANG PASAR" di ujung utara kebun.
  assert.match(leftLot, /private buildMarketGate\(\): void/);
  assert.match(leftLot, /this\.buildMarketGate\(\)/);
  assert.match(leftLot, /GANG PASAR/);
  assert.match(leftLot, /kind: 'zone_portal_market_in'/);

  // Kedua arah memakai titik mendarat khusus, bukan spawn default.
  assert.match(interactions, /case 'zone_portal_left_top': \{[\s\S]*?transitionToZone\('left_lot', 'lake_top'\)/);
  assert.match(interactions, /case 'zone_portal_market_in': \{[\s\S]*?transitionToZone\('market', 'market_gang'\)/);
  assert.match(main, /spawn: 'default' \| 'lake_top' \| 'market_gang' = 'default'/);
  assert.match(main, /spawn === 'lake_top'/);
  assert.match(main, /spawn === 'market_gang'/);
  assert.match(main, /activeZone === 'left_lot' && autoZoneTarget === 'market'[\s\S]*?transitionToZone\('market', 'market_gang'\)/);
  assert.match(main, /activeZone === 'market' && autoZoneTarget === 'left_lot'[\s\S]*?transitionToZone\('left_lot', 'lake_top'\)/);
});

test('gapura & jalan gang Pasar sama persis dengan gang samping kos', () => {
  // Satu builder gapura dipakai pasar & kebun: kayu, atap genteng, papan berbingkai, lentera.
  assert.match(gangGate, /export function buildGangGate\(/);
  assert.match(gangGate, /export function makeGangGravelMaterial\(/);
  assert.match(gangGate, /makeWoodTexture\('#6b4423', '#452a15'\)/);
  assert.match(gangGate, /makeRoofTexture\(\)/);
  assert.match(gangGate, /ctx\.fillText\(opts\.title/);

  // Gang pasar memakai gapura bersama + jalan kerikil yang sama (bukan ubin hangat lagi).
  assert.match(marketScene, /import \{ buildGangGate, makeGangGravelMaterial \} from '\.\/gangGate'/);
  assert.match(marketScene, /const gravelMat = makeGangGravelMaterial\(\)/);
  assert.match(marketScene, /buildGangGate\(this\.scene, \{[\s\S]*?title: '↑ KEBUN & DANAU'/);
  assert.doesNotMatch(marketScene, /pavingMat/);

  // Gerbang kebun memakai builder yang sama supaya bentuknya identik.
  assert.match(leftLot, /import \{ buildGangGate \} from '\.\/gangGate'/);
  assert.match(leftLot, /buildGangGate\(this\.scene, \{[\s\S]*?title: '→ GANG PASAR'/);
});

test('bentuk toko pasar lebih menarik: lantai atas, lis, jendela, & talang untuk semua ruko', () => {
  assert.match(marketScene, /private addShopUpperFloor\(/);
  const calls = marketScene.match(/this\.addShopUpperFloor\(/g) ?? [];
  // Empat pemanggilan: Kios Bibit, Toko Pancing, loop 2 ruko utara, & loop 3 ruko seberang.
  assert.ok(calls.length >= 4, `addShopUpperFloor dipakai minimal di empat builder, dapat ${calls.length}`);
  // Atap kios utama ikut naik ke atas lantai baru.
  assert.match(marketScene, /const roof = this\.addBox\(7\.9, 0\.28, 4\.9, 0, 5\.5, 0\.1, roofMat/);
  assert.match(marketScene, /snowCap\.position\.set\(cx, 5\.7, cz \+ 0\.1\)/);
});
