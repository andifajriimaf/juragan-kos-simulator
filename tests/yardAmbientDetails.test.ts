import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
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
    const boxes: { x: number; y: number; z: number; castShadow: boolean }[] = [];
    const colliders: YardAmbientCollider[] = [];
    const host: YardAmbientHost = {
      scene,
      colliders,
      mat: (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness }),
      addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        mesh.position.set(x, y, z);
        mesh.castShadow = Boolean(castShadow);
        mesh.receiveShadow = Boolean(receiveShadow);
        (parent ?? scene).add(mesh);
        boxes.push({ x, y, z, castShadow: Boolean(castShadow) });
        return mesh;
      },
    };

    buildYardAmbientDetails(host);

    const mailbox = scene.children.find((c) => c.name === 'yard_mailbox');
    assert.ok(mailbox, 'kotak surat harus ada di halaman');
    assert.equal(mailbox.position.x, YARD_MAILBOX_POS.x);
    assert.equal(mailbox.position.y, YARD_MAILBOX_POS.y);
    assert.equal(mailbox.position.z, YARD_MAILBOX_POS.z);
    assert.equal(mailbox.children.length, 5, 'badan + slot + label + tiang & bendera');
    assert.equal(boxes.length, 3, 'hanya bagian kotak surat yang memakai addBox');
    for (const b of boxes) assert.equal(b.castShadow, false, 'dekorasi kecil tidak membebani shadow pass');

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
      // pot + bibir + tanah + 3 daun + 1 decal bayangan kontak
      assert.equal(potGroup.children.length, 7);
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
  assert.ok(src.includes('buildYardAmbientDetails(host)'));
});
