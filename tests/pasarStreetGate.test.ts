import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { buildKampungGateFrame } from '../src/world/sideZone/kampungGate.ts';

const envBuilder = readFileSync(resolve('src/world/environmentBuilder.ts'), 'utf8');
const pasarGate = readFileSync(resolve('src/world/sideZone/pasarGate.ts'), 'utf8');
const kampungGate = readFileSync(resolve('src/world/sideZone/kampungGate.ts'), 'utf8');

test('gapura arah Pasar di ujung kanan jalan Kos memakai gapura kampung beratap genteng bersama', () => {
  // environmentBuilder menyerahkan gapura Pasar ke modul khusus, bukan kotak atap manual lagi.
  assert.match(envBuilder, /import \{ buildPasarStreetGate \} from '\.\/sideZone\/pasarGate';/);
  assert.match(envBuilder, /buildPasarStreetGate\(host\)/);
  assert.doesNotMatch(envBuilder, /marketSignTex|roofRoadA|roofWalkA/);

  // Rangka gapura memakai builder bersama: umpak batu, siku, kaso, bubungan 3D, & lentera.
  assert.match(pasarGate, /buildKampungGateFrame\(\{/);
  assert.match(pasarGate, /innerPosts: \[GATE_CENTER_Z - CURB_POST_Z, GATE_CENTER_Z - FAR_CURB_POST_Z\]/);
  assert.match(pasarGate, /sign: \{\s*offsetX: SIGN_LOCAL_X,/);
  // Papan penunjuk arah panjang bergaya papan gapura kampung (resep bersama, bukan gradasi lama).
  assert.match(pasarGate, /makeGateSignTexture\(BOARD_WIDTH, BOARD_HEIGHT, \{/);
  assert.match(pasarGate, /title: 'PASAR RT 04  →'/);
  assert.match(pasarGate, /subtitle: 'Toko Bibit & Toko Pancing'/);
  // Papan panjang selebar mulut jalan gapura (bukan kotak kecil di mulut trotoar).
  assert.match(pasarGate, /const BOARD_WIDTH = 6\.4;/);
  assert.match(pasarGate, /const BOARD_HEIGHT = 0\.72;/);
  // Empat tiang (tepi trotoar kos, kanstin jalan, kanstin seberang, & tepi trotoar seberang) semuanya punya collider.
  assert.match(pasarGate, /const SIDEWALK_POST_Z = 4\.7;/);
  assert.match(pasarGate, /const CURB_POST_Z = southZ\(7\.75\);/);
  assert.match(pasarGate, /const FAR_CURB_POST_Z = southZ\(14\.68\);/);
  assert.match(pasarGate, /const FAR_SIDEWALK_POST_Z = southZ\(18\.0\);/);
  assert.match(
    pasarGate,
    /for \(const postZ of \[SIDEWALK_POST_Z, CURB_POST_Z, FAR_CURB_POST_Z, FAR_SIDEWALK_POST_Z\]\)/
  );
  // Bohlam lentera gapura ikut menyala bersama lampu teras/PJU.
  assert.match(pasarGate, /host\.porchBulbMats\?\.push\(bulbMat\)/);
  // Portal masuk pasar selebar penuh mulut gapura (trotoar kos, jalan, & trotoar seberang).
  assert.match(pasarGate, /const PORTAL_TRIGGER_MIN_Z = 6\.15;/);
  assert.match(pasarGate, /const PORTAL_TRIGGER_MAX_Z = WALK_LIMIT_Z;/);
  assert.match(pasarGate, /id: 'zone_portal_market'/);
  assert.match(pasarGate, /kind: 'zone_portal_market'/);
  assert.match(pasarGate, /label: '→ Masuk Pasar Kampung RT 04 \(Toko Bibit & Pancing\)'/);
});

test('buildKampungGateFrame menaruh tiang tambahan (innerPosts) lengkap dengan umpak & kerah', () => {
  const scene = new THREE.Scene();
  const mat = () => new THREE.MeshStandardMaterial();
  const gate = buildKampungGateFrame({
    scene,
    x: 0,
    z: 0,
    span: 9.98,
    innerPosts: [1.94],
    materials: { post: mat(), beam: mat(), roof: mat() },
  });
  const instanced = gate.children.filter(
    (c): c is THREE.InstancedMesh => c instanceof THREE.InstancedMesh
  );
  // Tiang, umpak, & tutup umpak: masing-masing 3 instans (2 ujung + 1 tiang tengah).
  const triple = instanced.filter((m) => m.count === 3);
  assert.equal(triple.length, 3, 'tiang, umpak, & tutup umpak harus 3 buah');
  // Kerah kayu bawah/atas: 6 buah (2 per tiang).
  assert.ok(
    instanced.some((m) => m.count === 6),
    'kerah kayu harus 6 buah (2 per tiang)'
  );

  const matrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const postXs: number[] = [];
  for (let i = 0; i < triple[0].count; i++) {
    triple[0].getMatrixAt(i, matrix);
    pos.setFromMatrixPosition(matrix);
    postXs.push(Math.round(pos.x * 100) / 100);
  }
  assert.deepEqual(
    postXs.sort((a, b) => a - b),
    [-4.99, 1.94, 4.99],
    'tiang berada di kedua ujung bentang & di posisi tiang tengah'
  );
  // buildKampungGateFrame tetap memakai dua tiang ujung saja saat innerPosts tidak diisi.
  const plain = buildKampungGateFrame({
    scene: new THREE.Scene(),
    x: 0,
    z: 0,
    span: 2.64,
    materials: { post: mat(), beam: mat(), roof: mat() },
  });
  const plainTriple = plain.children.filter(
    (c): c is THREE.InstancedMesh => c instanceof THREE.InstancedMesh && c.count === 3
  );
  assert.equal(plainTriple.length, 0, 'tanpa innerPosts tidak ada instans tiang tambahan');
  assert.match(kampungGate, /readonly innerPosts\?: readonly number\[\];/);
});
