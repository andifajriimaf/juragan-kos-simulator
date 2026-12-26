import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDepartureWaypoints,
  clampFrontSidewalkZ,
  clampPlayerPosition,
  clampWalkArea,
  FRONT_SIDEWALK_LANE,
  LAHAN_USAHA_ALLEY,
  WALK_AREA,
} from '../src/world/walkArea.ts';
import { EXTERIOR_OWNER_DOOR_POS } from '../src/game/core/ownerRoom.ts';

/** Titik berhenti rute pulang tidur di depan gerbang Rumah Juragan. */
const OWNER_HOME_STOP = { x: EXTERIOR_OWNER_DOOR_POS.x, z: EXTERIOR_OWNER_DOOR_POS.z - 0.75 };

test('clampWalkArea menjaga target tetap di area jalan & tidak menembus batas luar', () => {
  assert.deepEqual(clampWalkArea(0, 2, false), { x: 0, z: 2 });
  // Di luar batas X/Z dunia: X dipotong ke batas, lalu karena X di luar petak kos,
  // Z diturunkan ke jalan (roadZ) supaya pemain tidak berhenti di pagar.
  assert.deepEqual(clampWalkArea(-999, 0, true), { x: WALK_AREA.minX, z: WALK_AREA.roadZ });
  assert.deepEqual(clampWalkArea(999, 0, true), { x: WALK_AREA.maxX, z: WALK_AREA.roadZ });
  assert.deepEqual(clampWalkArea(0, -999, true), { x: 0, z: WALK_AREA.minZ });
  assert.deepEqual(clampWalkArea(0, 999, true), { x: 0, z: WALK_AREA.maxZ });
});

test('sebelum Lahan Blok B dibeli, target ke arah Blok B diturunkan ke jalan (z = 6.35)', () => {
  // Tap ke taman/Blok B (x jauh di kanan petak) harus mendarat di jalan, bukan di dalam petak
  assert.equal(clampWalkArea(15, 0, false).z, WALK_AREA.roadZ);
  assert.equal(clampWalkArea(15, 0, false).x, 15);
  // Setelah dibeli, target yang sama boleh masuk Blok B
  assert.deepEqual(clampWalkArea(15, 0, true), { x: 15, z: 0 });
  // Di jalan (z >= 6.35) tidak diubah walau x jauh
  assert.deepEqual(clampWalkArea(15, 8, false), { x: 15, z: 8 });
});

test('clampPlayerPosition menahan pemain di tembok samping tanpa teleport ke depan', () => {
  // Di dalam halaman (prevZ = 2.0) nabrak tembok kanan sebelum Blok B: X ditahan di yardMaxXWithoutBlockB, Z tetap 2.0!
  assert.deepEqual(clampPlayerPosition(7.45, 2.0, 2.0, false), {
    x: WALK_AREA.yardMaxXWithoutBlockB,
    z: 2.0,
  });
  // Di dalam halaman nabrak tembok kiri: X ditahan di yardMinX, Z tetap 2.0!
  assert.deepEqual(clampPlayerPosition(-7.9, 2.0, 2.0, false), {
    x: WALK_AREA.yardMinX,
    z: 2.0,
  });
  // Dari jalan depan (prevZ = 6.8) mencoba masuk ke lahan kosong kanan: Z ditahan di roadZ
  assert.deepEqual(clampPlayerPosition(12.0, 5.5, 6.8, false), {
    x: 12.0,
    z: WALK_AREA.roadZ,
  });
  // Setelah Blok B dibeli, pemain di halaman bebas melangkah ke kanan melewati x = 7.45
  assert.deepEqual(clampPlayerPosition(10.0, 2.0, 2.0, true), {
    x: 10.0,
    z: 2.0,
  });
});

test('terdorong NPC di trotoar melewati roadZ tidak pernah mementalkan X kembali ke halaman kos', () => {
  // Pemain diam di trotoar kiri (x = -14) lalu terdorong NPC ke z = 6.15 (< roadZ):
  // Z harus ditahan di roadZ (6.35) dan X tetap -14, BUKAN terpental ke -7.55!
  assert.deepEqual(clampPlayerPosition(-14.0, 6.15, 6.15, false), {
    x: -14.0,
    z: WALK_AREA.roadZ,
  });
  // Sama untuk trotoar kanan (x = 16) sebelum Blok B dibeli
  assert.deepEqual(clampPlayerPosition(16.0, 6.1, 6.1, false), {
    x: 16.0,
    z: WALK_AREA.roadZ,
  });
});

test('buildDepartureWaypoints: saat tidur, rute jalan pulang menuju gerbang Rumah Juragan di seberang', () => {
  // Titik berhenti di depan gerbang Rumah Juragan (masih di dalam batas jalan).
  assert.ok(OWNER_HOME_STOP.z > WALK_AREA.roadZ);
  assert.ok(OWNER_HOME_STOP.z <= WALK_AREA.maxZ);

  // Di trotoar kiri (misal dekat Warung Bu Dewi): langsung menyeberang ke depan gerbang rumah.
  const fromLeftSidewalk = buildDepartureWaypoints(-12, 0, 7.2);
  assert.deepEqual(fromLeftSidewalk, [OWNER_HOME_STOP]);

  // Di jalan aspal kanan: juga langsung menuju depan gerbang rumah.
  const fromRoad = buildDepartureWaypoints(8, 0, 11);
  assert.deepEqual(fromRoad, [OWNER_HOME_STOP]);

  // Di dalam halaman kos: tetap keluar lewat gerbang depan lalu menyeberang ke rumah.
  assert.deepEqual(buildDepartureWaypoints(2, 0, 2.5), [
    { x: 0, z: 3.8 },
    { x: 0, z: 7.2 },
    OWNER_HOME_STOP,
  ]);

  // Di lantai 2: turun tangga dulu baru lewat gerbang depan.
  const fromFloor2 = buildDepartureWaypoints(0, 3.2, -1.0);
  assert.equal(fromFloor2.length, 5);
  assert.deepEqual(fromFloor2[0], { x: -6.85, z: -1.6 });
  assert.deepEqual(fromFloor2[4], OWNER_HOME_STOP);
});

test('gang kecil samping kiri kos (LAHAN_USAHA_ALLEY) bisa dilalui mulus menuju Lahan Usaha', () => {
  // Masuk ke tengah gang kecil (x = -10.2, z = -4.0) tidak diturunkan ke roadZ
  assert.deepEqual(clampWalkArea(LAHAN_USAHA_ALLEY.centerX, -4.0, false), {
    x: LAHAN_USAHA_ALLEY.centerX,
    z: -4.0,
  });
  // Di dalam gang nabrak dinding kiri/kanan gang -> ditahan di batas gang, tidak teleport ke roadZ
  assert.deepEqual(clampPlayerPosition(LAHAN_USAHA_ALLEY.minX - 0.3, -2.0, -2.0, false), {
    x: LAHAN_USAHA_ALLEY.minX,
    z: -2.0,
  });
  // Di luar gang (petak tanah dijual x = -15) tetap ditahan di trotoar roadZ
  assert.equal(clampWalkArea(-15.0, 2.0, false).z, WALK_AREA.roadZ);

  // Tidur dari dalam gang kecil (mis. baru pulang dari Lahan Usaha) keluar ke trotoar lalu ke Rumah Juragan
  const fromAlley = buildDepartureWaypoints(LAHAN_USAHA_ALLEY.centerX, 0, 4.4);
  assert.deepEqual(fromAlley, [
    { x: LAHAN_USAHA_ALLEY.centerX, z: 7.2 },
    OWNER_HOME_STOP,
  ]);
});

test('jalur trotoar depan menjaga NPC di luar pagar lahan & tembok halaman', () => {
  // Di jalur trotoar normal (depan petak TANAH DIJUAL) posisi dipertahankan.
  assert.equal(clampFrontSidewalkZ(-15, 6.92), 6.92);
  // Terdorong ke utara mendekati pagar lahan (z=6.02) -> ditahan di batas utara jalur aman.
  assert.equal(clampFrontSidewalkZ(-15, 6.02), FRONT_SIDEWALK_LANE.minZ);
  // Terdorong ke selatan mendekati kanstin jalan -> ditahan di batas selatan jalur aman.
  assert.equal(clampFrontSidewalkZ(-15, 9.4), FRONT_SIDEWALK_LANE.maxZ);
  // Celah gerbang depan tetap bebas untuk masuk/keluar halaman.
  assert.equal(clampFrontSidewalkZ(0.4, 6.3), 6.3);
  assert.equal(clampFrontSidewalkZ(1.5, 4.9), 4.9);
  // Di dalam halaman (z < 6) & di jalan aspal (z > 9.575) tidak diubah.
  assert.equal(clampFrontSidewalkZ(-3, 5.2), 5.2);
  assert.equal(clampFrontSidewalkZ(-15, 10.25), 10.25);
});
