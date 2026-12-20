import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildBlockBRoofSnowCaps,
  buildKosRoofSnowCaps,
  buildSnowMoundSpecs,
  isSnowMoundSpotClear,
  SNOW_PATH_ZONES,
  updateSnowRoofCaps,
} from '../src/world/snowDeco.ts';

test('tumpukan salju tersebar di sudut/tepi halaman & tidak menghalangi jalur NPC', () => {
  const spots = buildSnowMoundSpecs();
  assert.ok(spots.length >= 18, `diharapkan minimal 18 tumpukan, ketemu ${spots.length}`);
  const keys = new Set(spots.map((s) => `${s[0].toFixed(2)},${s[1].toFixed(2)}`));
  assert.equal(keys.size, spots.length, 'tidak ada dua tumpukan di titik yang sama');
  for (const [x, z, r] of spots) {
    assert.equal(isSnowMoundSpotClear(x, z, r), true, `salju di (${x.toFixed(2)}, ${z.toFixed(2)}) tidak menutupi jalur`);
    assert.ok(r >= 0.28 && r <= 0.58, 'ukuran tumpukan wajar');
  }

  // Posisi tersebar (tidak berjejer di satu baris depan pagar).
  const xs = spots.map((s) => s[0]);
  const zs = spots.map((s) => s[1]);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 20, 'tersebar kiri-kanan halaman');
  assert.ok(Math.max(...zs) - Math.min(...zs) > 4, 'tersebar depan-belakang');
  const frontRow = spots.filter((s) => s[1] > 4.7 && s[1] < 5.4).length;
  assert.ok(frontRow < spots.length * 0.5, 'tidak mayoritas berjejer di depan pagar');
  const tightLine = spots.filter((s) => s[1] > 5.3 && s[1] < 5.7).length;
  assert.ok(tightLine <= 3, `tidak ada deretan rapat di garis depan (ketemu ${tightLine})`);
  const distinctRows = new Set(zs.map((z) => Math.round(z * 2))).size;
  assert.ok(distinctRows >= 6, 'tersebar di banyak baris, bukan satu deretan');

  // Jalur gerbang, trotoar, teras, & depan kamar Blok B tetap bersih.
  assert.ok(SNOW_PATH_ZONES.length >= 6);
  assert.equal(isSnowMoundSpotClear(0, 5.0, 0.35), false, 'gerbang tetap lapang');
  assert.equal(isSnowMoundSpotClear(0, 6.8, 0.35), false, 'trotoar tetap lapang');
  assert.equal(isSnowMoundSpotClear(0, -2.0, 0.35), false, 'teras tetap lapang');
  assert.equal(isSnowMoundSpotClear(14.5, -1.0, 0.35), false, 'depan kamar Blok B tetap lapang');
});

test('salju di genteng Blok A & Blok B ikut grup atap dan hanya tampil saat salju', () => {
  const roofA = new THREE.Group();
  const refsA = buildKosRoofSnowCaps(roofA);
  assert.equal(refsA.group.parent, roofA, 'tutup salju Blok A ikut grup atap (naik saat Lt.2)');
  assert.equal(refsA.group.visible, false);
  assert.ok(refsA.group.children.length >= 3, 'ada salju di lereng depan, belakang, & bubungan');
  updateSnowRoofCaps(refsA, false);
  assert.equal(refsA.group.visible, false);
  updateSnowRoofCaps(refsA, true);
  assert.equal(refsA.group.visible, true);
  updateSnowRoofCaps(refsA, false);
  assert.equal(refsA.group.visible, false);

  const roofB = new THREE.Group();
  const refsB = buildBlockBRoofSnowCaps(roofB);
  assert.equal(refsB.group.parent, roofB, 'tutup salju Blok B ikut grup atap (naik saat Lt.2)');
  assert.equal(refsB.group.visible, false);
  assert.ok(refsB.group.children.length >= 2, 'ada salju di atap bawah & atap penthouse');
  updateSnowRoofCaps(refsB, true);
  assert.equal(refsB.group.visible, true);
  updateSnowRoofCaps(refsB, false);
  assert.equal(refsB.group.visible, false);

  // Aman tanpa refs.
  updateSnowRoofCaps(null, true);
});
