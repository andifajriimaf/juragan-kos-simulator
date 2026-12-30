import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { FIELD_EAST_X, SALE_LOT } from '../src/game/sideZone/lakeMapLayout.ts';
import type { AABB } from '../src/world/KosWorld.ts';
import { resolvePlayerCollisions } from '../src/controls/collision.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { addPierSignposts } from '../src/world/sideZone/marketSignpost.ts';
import { buildLakeFishingSign } from '../src/world/sideZone/lakeCozyDock.ts';
import { PIER_WEST, PIER_EAST, PIER_NORTH, PIER_SOUTH, PIER_DECK_NORTH, PIER_DECK_SOUTH } from '../src/game/sideZone/pierLayout.ts';
import { GARDEN_FIELD_CELLS, GARDEN_FIELD_TILE_WIDTH, GARDEN_FIELD_TILE_DEPTH } from '../src/game/sideZone/gardenField.ts';
import { disposeObject3D } from '../src/world/disposeObject.ts';

test('V7 removes the side path and both ramp landings stay free', () => {
  const scene = readFileSync('src/world/sideZone/leftLotScene.ts','utf8');
  assert.doesNotMatch(scene,/buildLakeApproachPath/);
  for(const [from,to] of [[PIER_NORTH,PIER_DECK_NORTH],[PIER_DECK_SOUTH,PIER_SOUTH]]) {
    for (const cell of GARDEN_FIELD_CELLS) {
      assert.ok(cell.x+GARDEN_FIELD_TILE_WIDTH/2 < PIER_WEST || cell.z-GARDEN_FIELD_TILE_DEPTH/2 > to || cell.z+GARDEN_FIELD_TILE_DEPTH/2 < from);
    }
  }
});

test('two-sided lake sign keeps both text faces in one mesh, outside ramp and walkway', () => {
  const texture = new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);
  const sign = buildLakeFishingSign(texture);
  assert.equal(sign.children.length,2);
  const panel = sign.getObjectByName('lake_sign_two_faces');
  assert.ok(panel instanceof THREE.Mesh && panel.material instanceof THREE.MeshStandardMaterial);
  assert.equal(panel.material.map,texture);
  const normals = panel.geometry.getAttribute('normal');
  const facing = Array.from({length:normals.count},(_,i)=>normals.getX(i));
  assert.ok(facing.some(n=>n<-.99) && facing.some(n=>n>.99));
  const bounds = new THREE.Box3().setFromObject(sign);
  assert.ok(bounds.max.z < PIER_SOUTH + .5);
  assert.ok(bounds.min.x > PIER_EAST);
  assert.ok(sign.children.every(child=>!child.castShadow));
  let released = false;
  texture.addEventListener('dispose',()=>released=true);
  disposeObject3D(sign);
  assert.equal(released,true);
});

test('both 55° signs point into the pier, with one shared texture and two meshes per landing', () => {
  const scene = new THREE.Scene();
  const texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  addPierSignposts(scene, [], texture);
  assert.equal(scene.children.length, 2);
  for (const [name, direction, arrows, fence] of [
    ['lake_kos_garden_signpost', 1, 2, SALE_LOT.maxX],
    ['lake_market_signpost', -1, 1, FIELD_EAST_X],
  ] as const) {
    const sign = scene.getObjectByName(name);
    assert.ok(sign);
    assert.equal(sign.position.x, (fence + PIER_WEST) / 2);
    const bounds = new THREE.Box3().setFromObject(sign, true);
    assert.ok(bounds.min.x > fence && bounds.max.x < PIER_WEST);
    assert.equal(sign.children.length, 2);
    assert.ok(sign.children.every(child => !child.castShadow));
    const face = sign.children.find(child => child instanceof THREE.Mesh && child.material.map === texture);
    assert.ok(face instanceof THREE.Mesh);
    const normal = face.getWorldDirection(new THREE.Vector3());
    assert.ok(Math.abs(normal.x - Math.sin(55 * Math.PI / 180)) < 1e-6);
    assert.ok(normal.z * direction < 0, 'readable from the approach road');
    const points = face.geometry.getAttribute('position');
    assert.equal(points.count, arrows * 5);
    for (let i = 0; i < points.count; i += 5) {
      const tip = face.localToWorld(new THREE.Vector3().fromBufferAttribute(points, i));
      const tail = face.localToWorld(new THREE.Vector3().fromBufferAttribute(points, i + 2));
      assert.ok(tip.x > tail.x && (tip.z - tail.z) * direction > 0, 'arrow points toward the deck');
    }
  }
  let releases = 0;
  texture.addEventListener('dispose', () => releases++);
  disposeObject3D(scene);
  assert.equal(releases, 1);
});

test('sign bases block the posts but leave both roads and ramps clear', () => {
  const scene = new THREE.Scene();
  const colliders: AABB[] = [];
  addPierSignposts(scene, colliders, new THREE.DataTexture());
  assert.equal(colliders.length, 2);
  const state = createInitialState();
  const blocked = (x: number, z: number) => resolvePlayerCollisions({ x, y: 0, z }, .25, colliders, state, false);
  for (const [edge, direction] of [[PIER_NORTH, 1], [PIER_SOUTH, -1]]) {
    const post = scene.children.find(child => Math.abs(child.position.z - edge) < .3);
    assert.ok(post);
    assert.ok(blocked(post.position.x, post.position.z - direction * .2));
    assert.ok(!blocked(post.position.x, edge - direction * .25));
    for (const x of [PIER_WEST, (PIER_WEST + PIER_EAST) / 2, PIER_EAST]) {
      for (let step = -5; step <= 12; step++) assert.ok(!blocked(x, edge + direction * step / 10));
    }
  }
  disposeObject3D(scene);
});
