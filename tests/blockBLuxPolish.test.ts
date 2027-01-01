import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  BLOCK_B_CENTER_X,
  buildBlockBLuxPolish,
  type BlockBLuxPolishHost,
} from '../src/world/blockBLuxPolish.ts';

interface PolishHost extends BlockBLuxPolishHost {
  parent: THREE.Group;
  colliders: { minX: number; maxX: number; minZ: number; maxZ: number; floor: 1; requireBlockB?: boolean }[];
  bulbMat: THREE.MeshStandardMaterial;
}

function makeHost(): PolishHost {
  const parent = new THREE.Group();
  const bulbMat = new THREE.MeshStandardMaterial({ emissiveIntensity: 0.7 });
  return {
    parent,
    scene: new THREE.Scene(),
    colliders: [],
    marbleMat: new THREE.MeshStandardMaterial(),
    goldMat: new THREE.MeshStandardMaterial({ metalness: 0.85 }),
    bulbMat,
    halos: null,
    addBox: (w, h, d, x, y, z, material, boxParent) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      (boxParent ?? parent).add(mesh);
      return mesh;
    },
  };
}

test('Blok B dapat aksen mewah: pot marmer bertanaman tropis, undakan berlis emas, & 3 lampu gantung', () => {
  const host = makeHost();
  buildBlockBLuxPolish(host);

  // Dua pot marmer di sisi undakan, masing-masing punya collider supaya pemain tidak menembusnya.
  assert.equal(host.colliders.length, 2);
  for (const box of host.colliders) {
    assert.equal(box.floor, 1);
    assert.equal(box.requireBlockB, true, 'hanya aktif setelah Blok B dibeli');
    assert.ok(Math.abs((box.minX + box.maxX) / 2 - BLOCK_B_CENTER_X) > 4, 'pot berada di sisi kiri/kanan undakan');
  }

  // Tiga globe lampu gantung memakai satu material yang ikut nyala bersama lampu teras.
  const globes: THREE.Mesh[] = [];
  host.parent.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material === host.bulbMat) globes.push(obj);
  });
  assert.equal(globes.length, 3);
  for (const globe of globes) {
    for (const door of [-4, 0, 4]) {
      assert.ok(Math.abs(globe.position.x - BLOCK_B_CENTER_X - door) > 0.75, 'lampu menjauh dari nomor kamar');
    }
    assert.ok(globe.position.y > 2.2 && globe.position.y < 2.7, 'lampu gantung di bawah kanopi, di atas kepala pemain');
  }

  // Pot & tanaman tropis memakai material marmer/hijau, bukan material lampu.
  const marbleMeshes = host.parent.children.filter(
    (obj) => obj instanceof THREE.Mesh && obj.material !== host.bulbMat
  );
  assert.ok(marbleMeshes.length >= 6, 'ada undakan, lis emas, pot, bibir emas, & tanaman tropis');
});
