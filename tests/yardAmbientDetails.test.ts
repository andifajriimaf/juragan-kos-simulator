import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildGateTrim, buildMailbox, buildTeakBench, buildTropicalPot, YardPalette } from "../src/world/tropicalYard.ts";
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  YARD_MAILBOX_POS,
  YARD_PLANT_SPOTS,
  YARD_POT_COLLIDER_HALF,
  buildYardAmbientDetails,
  type YardAmbientCollider,
  type YardAmbientHost,
} from '../src/world/yardAmbientDetails.ts';

function withMockCanvas<T>(fn: () => T): T {
  const prevDoc = (globalThis as unknown as { document?: unknown }).document;
  const mockCtx = {
    fillStyle: '#000',
    fillRect: () => {},
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => mockCtx,
        };
      }
      return {};
    },
  };
  try {
    return fn();
  } finally {
    (globalThis as unknown as { document?: unknown }).document = prevDoc;
  }
}

test('6.1.7: kotak surat & pot hias ditambahkan di halaman, pot punya collider solid', () => {
  withMockCanvas(() => {
    const scene = new THREE.Scene();
    const colliders: YardAmbientCollider[] = [];
    const host: YardAmbientHost = {
      scene,
      colliders, interactables: [],
    };

    buildYardAmbientDetails(host);

    const mailbox = scene.children.find((c) => c.name === 'yard_mailbox');
    assert.ok(mailbox, 'kotak surat harus ada di halaman');
    assert.equal(host.interactables?.filter(o => o.userData.interactable.kind === 'yard_chore').length, YARD_PLANT_SPOTS.length);
    assert.equal(mailbox.position.x, YARD_MAILBOX_POS.x);
    assert.equal(mailbox.position.y, YARD_MAILBOX_POS.y);
    assert.equal(mailbox.position.z, YARD_MAILBOX_POS.z);
    assert.equal(mailbox.children.length, 1);
    assert.equal(mailbox.children[0].castShadow, false);

    const pots = scene.children.filter((c) => c.name === 'yard_plant_pot');
    assert.equal(pots.length, YARD_PLANT_SPOTS.length);
    for (let i = 0; i < YARD_PLANT_SPOTS.length; i++) {
      const spot = YARD_PLANT_SPOTS[i];
      const potGroup = pots[i];
      assert.ok(potGroup);
      assert.equal(potGroup.position.x, spot.x);
      assert.equal(potGroup.position.z, spot.z);
      assert.equal(potGroup.position.y, 0.02);
      assert.equal(potGroup.scale.x, spot.scale);
      assert.equal(potGroup.children.length, 2);
      const plant = potGroup.children[0] as THREE.Mesh;
      assert.equal(plant.geometry, (pots[0].children[0] as THREE.Mesh).geometry);
      assert.ok(plant.geometry.index!.count / 3 <= 128);
      const shadow = potGroup.getObjectByName('__propContactShadow');
      assert.ok(shadow, 'pot punya bayangan kontak lembut');
    }

    // Setiap pot punya collider lantai 1 yang menutup seluruh bibir pot, jadi tidak bisa ditembus.
    assert.equal(colliders.length, YARD_PLANT_SPOTS.length, 'tiap pot hias punya collider');
    const underStairsIdx = YARD_PLANT_SPOTS.findIndex((s) => s.underStairs === true);
    assert.ok(underStairsIdx >= 0, 'ada pot yang berada di bawah tangga luar');
    assert.equal(host.yardUnderStairsPot, pots[underStairsIdx], 'pot bawah tangga disimpan untuk disembunyikan saat Lantai 2 berdiri');
    for (let i = 0; i < YARD_PLANT_SPOTS.length; i++) {
      const spot = YARD_PLANT_SPOTS[i];
      const box = colliders[i];
      assert.ok(box);
      assert.equal(box.floor, 1);
      const half = YARD_POT_COLLIDER_HALF * spot.scale;
      assert.equal(box.minX, spot.x - half);
      assert.equal(box.maxX, spot.x + half);
      assert.equal(box.minZ, spot.z - half);
      assert.equal(box.maxZ, spot.z + half);
      assert.equal(Boolean(box.requireNoLantai2), i === underStairsIdx, 'hanya collider pot bawah tangga yang nonaktif setelah Lantai 2');
    }

    // Pot ditempatkan di dalam pagar halaman (x ±8, z ±5.9), tidak menabrak lorong tengah.
    for (const spot of YARD_PLANT_SPOTS) {
      assert.ok(Math.abs(spot.x) > 6.5 && Math.abs(spot.x) < 8);
      assert.ok(spot.z > -0.5 && spot.z < 5.9);
    }
  });
});

test('6.1.7: detail dekorasi lingkungan dipanggil dari yardPropsBuilder', () => {
  const src = readFileSync(resolve('src/world/yardPropsBuilder.ts'), 'utf8');
  assert.ok(src.includes("import { buildYardAmbientDetails } from './yardAmbientDetails'"));
  assert.ok(src.includes('buildYardAmbientDetails(host, palette)'));
});


test('cat halaman bisa berganti dua arah tanpa mengganti geometri atau menambah lampu', () => {
  const palette = new YardPalette();
  const scene = new THREE.Scene();
  buildGateTrim(scene, palette);
  const meshes = [buildTeakBench(palette), buildTropicalPot(palette), buildMailbox(palette), scene.children[0] as THREE.Mesh];
  assert.equal(scene.children.length, 2);
  assert.ok(scene.children[1] instanceof THREE.InstancedMesh);
  palette.sync(false);
  const dim = palette.glow.emissiveIntensity;
  const colors = meshes.map(mesh => mesh.geometry.getAttribute('color') as THREE.BufferAttribute);
  const old = colors.map(c => c.array.slice());
  palette.sync(true);
  assert.ok(palette.glow.emissiveIntensity > dim);
  const versions = colors.map(c => c.version);
  palette.sync(true);
  for (const [i, c] of colors.entries()) {
    assert.equal(meshes[i].geometry.getAttribute('color'), c);
    assert.equal(c.version, versions[i]);
    assert.notDeepEqual(c.array, old[i]);
  }
  palette.sync(false);
  colors.forEach((c, i) => assert.deepEqual(c.array, old[i]));
});
