import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const marketScene = readFileSync(resolve('src/world/sideZone/marketScene.ts'), 'utf8');
const marketTraffic = readFileSync(resolve('src/world/sideZone/marketTraffic.ts'), 'utf8');
const villagers = readFileSync(resolve('src/world/sideZone/marketVillagers.ts'), 'utf8');
const leftLot = readFileSync(resolve('src/world/sideZone/leftLotScene.ts'), 'utf8');
const gangGate = readFileSync(resolve('src/world/sideZone/gangGate.ts'), 'utf8');
const interactions = readFileSync(resolve('src/ui/interactions/performInteraction.ts'), 'utf8');
const main = readFileSync(resolve('src/main.ts'), 'utf8');

test('pasar punya warga: pedagang berdiri & pejalan satu arah, animasi lewat update(dt)', () => {
  // Minimal 3 pedagang menjaga dagangan + 4 pejalan di trotoar pasar.
  const specs = villagers.match(/id: 'market_villager_/g) ?? [];
  assert.ok(specs.length >= 7, `harus ada >=7 warga pasar, dapat ${specs.length}`);
  assert.match(villagers, /kind: 'street_npc'/);
  assert.match(villagers, /setWalking\(spec\.speed > 0\)/);
  assert.match(villagers, /rig\.update\(poseDt\)/);
  // Payung ikut cuaca & sumber daya dibersihkan saat scene dibuang.
  assert.match(villagers, /setUmbrella\(raining/);
  assert.match(villagers, /dispose\(\)/);
  // Pejalan pasar menghadap searah jalannya (yaw +π/2 = hadap +X & jalan ke +X), bukan mundur.
  assert.match(villagers, /dir: spec\.yaw > 0 \? 1 : -1/);

  // Pasar membangun warga sekali, memperbaruinya di update(), & membersihkannya di dispose().
  assert.match(marketScene, /buildMarketVillagers\(\{[\s\S]*?scene: this\.scene,[\s\S]*?interactables: this\.interactables,[\s\S]*?colliders: this\.colliders,[\s\S]*?\}\)/);
  assert.match(marketScene, /this\.villagers\.update\(safeDt, playerPos, camera\)/);
  assert.match(marketScene, /this\.villagers\.setRaining\(isRain\)/);
  assert.match(marketScene, /this\.villagers\.dispose\(\)/);
});

test('pejalan pasar hilang di ujung trotoar & masuk lagi dari ujung seberang, bukan berbalik arah', () => {
  // Sama seperti pejalan kaki depan kos: arah tetap, tidak diputar balik di ujung.
  assert.match(villagers, /dir: spec\.yaw > 0 \? 1 : -1/);
  assert.match(villagers, /const step = v\.spec\.speed \* dt \* v\.dir/);
  assert.match(villagers, /const wraps = step > 0 \? pos\.x \+ step >= v\.spec\.maxX : step < 0 && pos\.x \+ step <= v\.spec\.minX/);
  assert.match(villagers, /if \(wraps\) g\.position\.x = v\.dir === 1 \? v\.spec\.minX : v\.spec\.maxX/);
  assert.doesNotMatch(villagers, /v\.dir = /);
  assert.doesNotMatch(villagers, /g\.rotation\.y =/);
});

test('gang kecil di antara dua toko awal menembus ke Kebun & Danau, dan sebaliknya', () => {
  // Gang: lantai + gerbang kayu + papan arah + portal di antara Kios Bibit & Toko Pancing.
  assert.match(marketScene, /private buildGangAlley\(\): void/);
  assert.match(marketScene, /this\.buildGangAlley\(\)/);
  assert.match(marketScene, /const cx = MARKET_GANG_CENTER_X;/);
  assert.match(marketScene, /KEBUN & DANAU/);
  assert.match(marketScene, /kind: 'zone_portal_left_top'/);
  // Batas jalan pasar diperlebar sampai ujung gang di belakang toko.
  assert.match(marketScene, /minZ: -5\.0,/);

  // Gapura kecil di kebun bagian atas sudah dihapus; akses pasar lewat gapura barat Lahan Kiri.
  assert.doesNotMatch(leftLot, /buildMarketGate|buildGangGate/);
  assert.doesNotMatch(leftLot, /zone_portal_market_in/);
  assert.match(leftLot, /private buildReturnPortal\(\): void/);

  // Kedua arah memakai titik mendarat khusus, bukan spawn default.
  assert.match(interactions, /case 'zone_portal_left_top': \{[\s\S]*?transitionToZone\('left_lot', 'lake_top'\)/);
  assert.match(interactions, /case 'zone_portal_market_west': \{[\s\S]*?transitionToZone\('market', 'market_gang_west'\)/);
  assert.match(main, /spawn: 'default' \| 'lake_top' \| 'market_gang_west' = 'default'/);
  assert.match(main, /spawn === 'lake_top'/);
  assert.match(main, /spawn === 'market_gang_west'/);
  assert.match(main, /activeZone === 'left_lot' && autoZoneTarget === 'market'[\s\S]*?transitionToZone\('market', 'market_gang_west'\)/);
  assert.match(main, /activeZone === 'market' && autoZoneTarget === 'left_lot'[\s\S]*?transitionToZone\('left_lot', 'lake_top'\)/);
});

test('jalan utara Lahan Kiri dibuka dengan gapura "PASAR →" dan menembus ke gang kecil Pasar RT 04', () => {
  // Pagar penutup lama dihapus, diganti gapura kayu beratap genteng kembar gapura KOSKITA.
  assert.doesNotMatch(leftLot, /Pagar kayu penutup ujung gang kiri/);
  assert.match(leftLot, /const lx = LAKE_GATE_X;/);
  assert.match(leftLot, /makeGateSignTexture\(4\.4, 0\.72, \{ title: 'PASAR  →' \}\)/);
  assert.match(leftLot, /this\.addBox\(0\.12, 0\.72, 4\.4, -0\.18, 3\.15, LAKE_ROAD_NORTH_Z, pasarSignMat/);
  assert.match(leftLot, /id: 'zone_portal_market_west'/);
  assert.match(leftLot, /kind: 'zone_portal_market_west'/);
  assert.match(leftLot, /label: 'Pasar Kampung RT 04 →'/);
  // Batas jalan mencakup mulut gapura barat; salju menutup atap gapura baru.
  assert.match(leftLot, /walkBounds: ZoneWalkBounds = LAKE_WALK_BOUNDS/);
  assert.doesNotMatch(leftLot, /pasarRidgeSnow\.position\.set\(-13\.5, 4\.59, 7\.8\)/);

  // Interaksi memakai spawn gang kecil, dan walkthrough otomatis mengenali gapura barat.
  assert.match(interactions, /case 'zone_portal_market_west': \{[\s\S]*?transitionToZone\('market', 'market_gang_west'\)/);
  const walkthrough = readFileSync(resolve('src/world/zonePortalWalkthrough.ts'), 'utf8');
  assert.match(walkthrough, /id: 'left_lot_west_to_market'/);
  assert.match(walkthrough, /id: \'left_lot_west_to_market\',[\s\S]*?minX: 12\.1,[\s\S]*?maxX: 12\.9,[\s\S]*?minZ: LAKE_ROAD_NORTH_Z/);

  // Muncul di gang kecil pasar; pulang lewat gang pasar selalu mendarat di depan gapura barat Lahan Kiri.
  assert.match(main, /spawn === 'market_gang_west'\)[\s\S]*?this\.controls\.playerPos\.set\(-10\.4, 0, -3\.2\)/);
  assert.match(main, /this\.marketEnteredFromWestGate = true;/);
  assert.match(
    main,
    /spawn === 'lake_top'\) \{[\s\S]*?this\.marketEnteredFromWestGate = false;[\s\S]*?this\.controls\.playerPos\.set\(LAKE_MARKET_SPAWN.x, 0, LAKE_MARKET_SPAWN.z\)/
  );
  // Gapura kecil di kebun bagian atas sudah dihapus: tidak ada lagi mendarat di kebun bagian atas.
  assert.doesNotMatch(main, /playerPos\.set\(-1\.8, 0, -4\.4\)/);
  assert.match(main, /createPortalFloorMarker\(11\.85, 0\.05, LAKE_ROAD_NORTH_Z, Math\.PI \/ 2, 0x38bdf8\)/);
});

test('gapura & jalan gang Pasar sama persis dengan gang samping kos', () => {
  // Satu builder gapura dipakai gang Pasar: kayu, atap genteng, papan berbingkai, lentera.
  assert.match(gangGate, /export function buildGangGate\(/);
  assert.match(gangGate, /export function makeGangGravelMaterial\(/);
  assert.match(gangGate, /makeWoodTexture\('#6b4423', '#452a15'\)/);
  assert.match(gangGate, /makeRoofTexture\(\)/);
  assert.match(gangGate, /makeGateSignTexture\(2\.35, 0\.72, \{ title: opts\.title, subtitle: opts\.subtitle \}\)/);

  // Gang pasar memakai gapura bersama + jalan kerikil yang sama (bukan ubin hangat lagi).
  assert.match(marketScene, /import \{ buildGangGate, makeGangGravelMaterial \} from '\.\/gangGate'/);
  assert.match(marketScene, /const gravelMat = makeGangGravelMaterial\(\)/);
  assert.match(marketScene, /buildGangGate\(this\.scene, \{[\s\S]*?title: '↑ KEBUN & DANAU'/);
  assert.doesNotMatch(marketScene, /pavingMat/);

  // Gapura kecil di kebun sudah dihapus; akses pasar lewat gapura barat Lahan Kiri.
  assert.doesNotMatch(leftLot, /buildGangGate/);
});

test('semua gapura kampung memakai papan nama panjang & rata tengah dari resep yang sama', () => {
  const gateSignBoard = readFileSync(resolve('src/world/sideZone/gateSignBoard.ts'), 'utf8');
  const pasarGate = readFileSync(resolve('src/world/sideZone/pasarGate.ts'), 'utf8');
  const envBuilder = readFileSync(resolve('src/world/environmentBuilder.ts'), 'utf8');

  // Satu resep papan: papan kayu berbingkai + huruf yang menyesuaikan ukuran papan.
  assert.match(gateSignBoard, /export function makeGateSignTexture\(/);
  assert.match(gateSignBoard, /export function drawGateSign\(/);

  // Gapura KOSKITA & PASAR: papan panjang 4,4 m rata tengah (bukan kotak kecil di sisi kanan).
  assert.match(leftLot, /sign: \{ offsetX: 0, z: -0\.18, y: 3\.15, width: 4\.4, height: 0\.72 \}/);
  assert.match(leftLot, /makeGateSignTexture\(4\.4, 0\.72, \{ title: 'PULANG KE KOS  →' \}\)/);
  assert.match(leftLot, /this\.addBox\(0\.12, 0\.72, 4\.4, -0\.18, 3\.15, LAKE_ROAD_SOUTH_Z, returnSignMat/);

  // Gapura Pasar RT 04, gapura barat Pasar, & gapura gang memakai resep papan yang sama.
  assert.match(pasarGate, /makeGateSignTexture\(BOARD_WIDTH, BOARD_HEIGHT, \{/);
  assert.match(marketScene, /makeGateSignTexture\(westSignW, westSignH, \{/);
  assert.match(envBuilder, /makeGateSignTexture\(2\.35, 0\.72, \{/);
  assert.match(gangGate, /makeGateSignTexture\(2\.35, 0\.72, \{ title: opts\.title/);
  // Tidak ada lagi papan gapura yang digambar manual dengan kotak gradient lama.
  assert.doesNotMatch(envBuilder, /drawGateSignBoard/);
  assert.doesNotMatch(pasarGate, /drawGateSignBoard/);
});

test('bentuk toko pasar lebih menarik: lantai atas, lis, jendela, & talang untuk semua ruko', () => {
  assert.match(marketScene, /private addShopUpperFloor\(/);
  const calls = marketScene.match(/this\.addShopUpperFloor\(/g) ?? [];
  // Empat pemanggilan: Kios Bibit, Toko Pancing, loop 2 ruko utara, & loop 3 ruko seberang.
  assert.ok(calls.length >= 4, `addShopUpperFloor dipakai minimal di empat builder, dapat ${calls.length}`);
  // Atap kios utama ikut naik ke atas lantai baru.
  assert.match(marketScene, /const roof = this\.addBox\(7\.9, 0\.28, 4\.9, 0, 5\.5, 0\.1, roofMat/);
  assert.doesNotMatch(marketScene, /snowCap\.position\.set\(cx, 5\.7, cz \+ 0\.1\)/);
});

test('pohon pasar memakai model kosan nature-pack di sela toko & balik gapura gang', () => {
  // Titik pohon pasar mencakup celah ruko utara & ruko seberang jalan, bukan cuma ujung jalan.
  assert.match(marketScene, /const MARKET_TREE_SPOTS/);
  for (const spot of ['[0.0, 1.5, 1.05]', '[10.4, 1.5, 1.05]', '[-5.75, 20.3, 1.05]', '[5.75, 20.3, 1.05]']) {
    assert.ok(marketScene.includes(spot), `pohon sela toko ${spot} harus ada`);
  }
  // Pohon pasar memakai kit pohon kosan (CommonTree nature-pack), bukan silinder + ikosahedron lagi.
  assert.match(marketScene, /loadKosTreeTemplates\(loader, false\)/);
  assert.match(marketScene, /placeKosTree\(templates\.common\[/);
  assert.match(marketScene, /const MARKET_GANG_BACK_TREE_SPOTS/);
  assert.match(marketScene, /const MARKET_TREE_MODEL_SCALE =/);
  assert.doesNotMatch(marketScene, /IcosahedronGeometry\(1\.15, 1\)/);
  // Warna musim & tutup salju tetap diterapkan seperti pohon kos, dan batang pohon punya collider.
  assert.match(marketScene, /applyMarketTreeSeason\(/);
  assert.match(marketScene, /minX: tx - 0\.35 \* scale,/);
});

test('gang Pasar memakai hiasan, pagar bambu, pohon nature-pack, & lampu yang sama dengan gang samping kos', () => {
  const dressing = readFileSync(resolve('src/world/gangAlleyDressing.ts'), 'utf8');
  const envBuilder = readFileSync(resolve('src/world/environmentBuilder.ts'), 'utf8');

  // Satu builder hiasan gang dipakai bersama: tepian batu, semak, pagar bambu, semak belakang;
  // pohon di balik gapura pasar ditanam lewat kit pohon kosan di marketScene.
  assert.match(dressing, /export function buildGangAlleyDressing\(/);
  assert.match(dressing, /BACK_FENCE_Z = -6\.95/);
  assert.match(dressing, /KOS_SIDE_ALLEY_DRESSING/);
  assert.match(dressing, /MARKET_ALLEY_DRESSING/);
  assert.match(envBuilder, /buildGangAlleyDressing\(host, KOS_SIDE_ALLEY_DRESSING\)/);
  assert.match(marketScene, /buildGangAlleyDressing\(decorHost, MARKET_ALLEY_DRESSING\)/);
  assert.match(marketScene, /MARKET_GANG_BACK_TREE_SPOTS/);

  // Jalan kerikil diteruskan sampai belakang gapura (bukan berhenti di depan gapura).
  assert.match(
    marketScene,
    /this\.addBox\(\s*MARKET_GANG_WIDTH,\s*MARKET_GANG_THICKNESS,\s*MARKET_GANG_DEPTH,[\s\S]*?gravelMat,\s*g,\s*false,\s*true\s*\)/
  );

  // Lampu gang ikut material & jadwal lampu PJU (bukan material redup statis tanpa titik cahaya).
  assert.match(marketScene, /for \(const lz of \[2\.6, -2\.6\]\)/);
  assert.match(
    marketScene,
    /this\.addBox\(0\.24, 0\.28, 0\.24, -1\.32, 2\.35, lz, this\.lampBulbMat, g, false, false\)/
  );
  assert.match(marketScene, /this\.nightPointLights\.push\(alleyLight\)/);
});

test('semua objek padat di pasar punya collider solid: mobil, gapura, tiang lentera, & warga', () => {
  // Mobil pasar: AABB dibuat saat build, didorong ke colliders, & ikut posisi mobil tiap update.
  assert.match(marketTraffic, /const CAR_HALF_LEN = 2\.25;/);
  assert.match(marketTraffic, /const CAR_HALF_WIDTH = 1\.02;/);
  assert.match(marketTraffic, /this\.host\.colliders\.push\(collider\);/);
  assert.match(marketTraffic, /c\.minX = x - CAR_HALF_LEN;/);
  assert.match(marketTraffic, /c\.maxX = x \+ CAR_HALF_LEN;/);
  // Mobil mengerem untuk pemain di depan bumper supaya tidak menembus pemain yang diam.
  assert.match(marketScene, /public update\(dt: number, playerPos\?: \{ readonly x: number; readonly z: number \}, camera\?: THREE\.Camera\): void/);
  assert.match(marketScene, /this\.traffic\.update\(safeDt, playerPos, camera\)/);
  assert.match(main, /this\.marketZone\.update\(photoModeNow \? 0 : dt, this\.controls\.playerPos, this\.camera\)/);

  // Empat tiang gapura barat (trotoar utara s/d trotoar selatan), tiang gapura timur, tiang lentera gang, & tiang gapura gang semuanya solid.
  assert.match(marketScene, /const westPostZs = \[4\.4, 7\.8, 14\.7, 17\.9\] as const;/);
  assert.match(marketScene, /for \(const postZ of westPostZs\)/);
  assert.match(marketScene, /const westSignW = 6\.4;/);
  assert.match(marketScene, /for \(const postZ of \[4\.6, 7\.8, 14\.7, 17\.6\]\)/);
  assert.match(marketScene, /minX: cx - 1\.44,[\s\S]*?maxX: cx - 1\.2,/);
  assert.match(marketScene, /minX: cx - 1\.46, maxX: cx - 1\.18, minZ: -5\.64, maxZ: -5\.36/);
  // Jalan kerikil & lentera gang berada di tengah gang (bukan di sela toko lain).
  assert.match(marketScene, /g\.position\.set\(cx, 0, 0\);/);

  // Warga pasar (pedagang & pejalan) juga solid dan kotaknya ikut bergerak saat berjalan.
  assert.match(villagers, /const VILLAGER_COLLIDER_HALF = 0\.28;/);
  assert.match(villagers, /host\.colliders\.push\(collider\);/);
  assert.match(villagers, /v\.collider\.minX = g\.position\.x - VILLAGER_COLLIDER_HALF;/);
  assert.match(villagers, /v\.collider\.maxX = g\.position\.x \+ VILLAGER_COLLIDER_HALF;/);
  assert.match(villagers, /host\.colliders\.splice\(idx, 1\)/);
});

test('kendaraan pasar memakai aturan kendaraan jalan Kos: klakson, rem, zebra cross, & suara', () => {
  // Mesin lalu lintas KosKita dipakai ulang dengan profil batas jalan Pasar.
  assert.match(marketTraffic, /updateTrafficSystem/);
  assert.match(marketTraffic, /MARKET_TRAFFIC_PROFILE/);
  assert.match(marketTraffic, /isVehicleNearRoadCrossing/);
  assert.match(marketTraffic, /getNearestRoadVehicleKind/);
  assert.match(marketTraffic, /getPassingVehicleSound/);
  assert.match(marketTraffic, /makeOmelanSprite/);

  // Pasar menanyakan kendaraannya sendiri saat Juragan menyeberang, bukan kendaraan kos.
  const playerAudio = readFileSync(resolve('src/ui/playerAudioEnergy.ts'), 'utf8');
  assert.match(main, /this\.marketZone\.isVehicleNearRoadCrossing\(x, z\)/);
  assert.match(main, /this\.marketZone\.getNearestRoadVehicleKind\(x, z\)/);
  assert.match(main, /(?:self|this)\.marketZone\.getPassingVehicleSound\(px, pz\)/);
  assert.match(playerAudio, /host\.getPassingVehicleSound/);
});

test('celah antar toko pasar ditanami pohon, bukan bangunan pintu; gang kerikil tetap di antara Kios Bibit & Toko Pancing', () => {
  // Celah x = 0 (Pancing–Furnitur) & x = 10,4 (Furnitur–Elektronik) diisi pohon, bukan tembok
  // penghubung berpintu yang dulu membuat celah itu terbaca seperti bangunan pintu.
  assert.doesNotMatch(marketScene, /NORTH_CLOSED_GAP_XS|buildClosedNorthGapWalls/);
  for (const spot of ['[0.0, 1.5, 1.05]', '[10.4, 1.5, 1.05]']) {
    assert.ok(marketScene.includes(spot), `pohon celah utara ${spot} harus ada`);
  }
  // Gang kerikil tetap di x = -10,4, yaitu di antara Kios Bibit & Toko Pancing.
  assert.match(marketScene, /const cx = MARKET_GANG_CENTER_X;[\s\S]*?g\.position\.set\(cx, 0, 0\);/);
});

test('jalur pasar berjarak dari arus lawan, lampu dan penjual di kedua trotoar', () => {
  const walkers = [...villagers.matchAll(/walkRank: (\d+),\s+z: ([\d.]+),/g)]
    .map(([, rank, z]) => ({ rank: Number(rank), z: Number(z) }));
  assert.deepEqual(walkers.map(w => w.rank).sort(), [1, 2, 3, 4]);
  for (const [low, high] of [[4.45, 7.65], [14.85, 17.55]]) {
    const lanes = walkers.filter(w => w.z > low && w.z < high).sort((a, b) => a.z - b.z);
    assert.equal(lanes.length, 2);
    assert.ok(lanes[1].z - lanes[0].z >= 1);
    assert.ok(lanes[0].z - low > 0.56 && high - lanes[1].z > 0.56);
    assert.equal(lanes.filter(w => w.rank <= 2).length, 1);
  }
});
