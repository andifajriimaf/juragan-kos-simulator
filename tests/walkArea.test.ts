import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampPlayerPosition, clampWalkArea, WALK_AREA } from '../src/world/walkArea.ts';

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

test('trotoar lebar bebas dilalui sampai ke pagar kayu di ujung kiri/kanan', () => {
  // Berjalan di trotoar (prevZ di jalur trotoar utara, di luar batas X halaman):
  // tidak ada dinding tak terlihat di yardMinX — pemain bebas mencapai pagar lahan.
  assert.deepEqual(clampPlayerPosition(-20.0, 5.5, 5.5, false), { x: -20.0, z: 5.5 });
  assert.deepEqual(clampPlayerPosition(-20.0, 6.2, 6.0, false), { x: -20.0, z: 6.2 });
  assert.deepEqual(clampWalkArea(-20.0, 5.5, false), { x: -20.0, z: 5.5 });
  // Tapi selangkah keluar dari dalam halaman (prevZ < tepi utara trotoar) tembok samping tetap menahan.
  assert.deepEqual(clampPlayerPosition(-7.9, 4.0, 4.0, false), {
    x: WALK_AREA.yardMinX,
    z: 4.0,
  });
  // Pemain yang memang sudah jauh di rumput sebelah (x jauh di luar batas halaman)
  // tidak diseret masuk ke halaman kos — pagar lahannya sendiri yang menahan.
  assert.deepEqual(clampPlayerPosition(-12.0, 2.0, 2.0, false), { x: -12.0, z: 2.0 });
  assert.deepEqual(clampPlayerPosition(16.0, 2.0, 2.0, false), { x: 16.0, z: 2.0 });
});
