import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildTrashPileMesh, disposeTrashPileAssets } from '../src/world/trashPileMesh.ts';
import { ROAD_CENTER_Z, southZ } from '../src/game/core/streetLayout.ts';
import { buildDistantHomes, buildTimberBarrier } from '../src/world/cozyStreetBackdrop.ts';
import { updateNeighborRoofSnowCaps } from '../src/world/snowDeco.ts';
import { disposeObject3D } from '../src/world/disposeObject.ts';

function budget(root: THREE.Object3D) {
  let calls = 0, triangles = 0;
  root.traverseVisible(o => {
    if (!(o instanceof THREE.Mesh)) return;
    assert.ok(!Array.isArray(o.material));
    calls++;
    const geo = o.geometry;
    triangles += (geo.index?.count ?? geo.getAttribute('position').count) / 3;
  });
  return { calls, triangles };
}

test('sampah tetap independen saat dibersihkan, buffer bersama dilepas saat teardown', () => {
  const group = new THREE.Group();
  const piles = Array.from({ length: 5 }, (_, i) => buildTrashPileMesh(i * 3));
  group.add(...piles);
  assert.equal(budget(group).calls, 5);
  assert.ok(budget(group).triangles <= 1500);
  const first = piles[0].children[0], other = piles[3].children[0];
  assert.ok(first instanceof THREE.Mesh && other instanceof THREE.Mesh);
  assert.equal(first.geometry, other.geometry);
  assert.equal(first.material, other.material);
  let released = 0;
  first.geometry.addEventListener('dispose', () => released++);
  first.material.addEventListener('dispose', () => released++);
  group.remove(piles[0]);
  disposeObject3D(piles[0]);
  assert.equal(budget(group).calls, 4);
  assert.equal(released, 0);
  disposeTrashPileAssets();
  assert.equal(released, 2);
});

test('enam rumah jauh berbagi tiga pasang batch dengan salju sesuai bentuk atap', () => {
  const scene = new THREE.Scene();
  const caps: THREE.Object3D[] = [];
  const tiles = new THREE.MeshStandardMaterial();
  buildDistantHomes(scene, tiles, caps);
  const before = budget(scene);
  assert.equal(before.calls, 6);
  assert.ok(before.triangles <= 480);
  assert.equal(caps.length, 3);
  for (const cap of caps) {
    assert.ok(cap instanceof THREE.Mesh && cap.parent instanceof THREE.Mesh);
    assert.equal(cap.geometry, cap.parent.geometry);
    assert.equal(cap.parent.material, tiles);
  }
  const refs = { caps, lastVisible: false };
  updateNeighborRoofSnowCaps(refs, true);
  assert.equal(budget(scene).calls, 9);
  updateNeighborRoofSnowCaps(refs, false);
  assert.deepEqual(budget(scene), before);
  disposeObject3D(scene);
});

test('palang tidak menutup jalur mobil dan papan terbaca dari arah kos', () => {
  const group = buildTimberBarrier(
    [[4.85, southZ(7.65)], [southZ(14.85), southZ(17.6)]],
    [southZ(7.75), southZ(14.68)], ROAD_CENTER_Z, new THREE.Texture()
  );
  group.updateMatrixWorld();
  assert.equal(budget(group).calls, 2);
  assert.ok(budget(group).triangles <= 144);
  const ray = new THREE.Raycaster();
  const hits = (y: number, z: number) => {
    ray.set(new THREE.Vector3(3, y, z), new THREE.Vector3(-1, 0, 0));
    return ray.intersectObject(group, true);
  };
  for (const offset of [-2.3, 0, 2.3]) {
    assert.equal(hits(1.1, ROAD_CENTER_Z + offset).length, 0);
    assert.equal(hits(2.6, ROAD_CENTER_Z + offset).length, 0);
  }
  assert.ok(hits(3.55, ROAD_CENTER_Z).length);
  const board = hits(2.35, 6.25)[0]?.object;
  assert.ok(board instanceof THREE.Mesh && board.material.map instanceof THREE.Texture);
  disposeObject3D(group);
});
