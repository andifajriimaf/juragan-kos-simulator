import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { buildKosGardenSignpost, buildMarketSignpost } from '../src/world/sideZone/marketSignpost.ts';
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

test('market sign faces the south road and clears both the road and pier ramp', () => {
  const sign = buildMarketSignpost(new THREE.Texture());
  const bounds = new THREE.Box3().setFromObject(sign);
  assert.ok(bounds.max.x < PIER_WEST);
  assert.ok(bounds.max.z < PIER_SOUTH);
  assert.equal(sign.children.length, 2);
  const face = sign.children.find(child => child instanceof THREE.Mesh && child.material.map);
  assert.ok(face instanceof THREE.Mesh);
  assert.ok(face.getWorldDirection(new THREE.Vector3()).z > .99);
  disposeObject3D(sign);
});

test('Kosan and Kebun share one sign facing the north road, clear of the pier', () => {
  const texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const sign = buildKosGardenSignpost(texture);
  const bounds = new THREE.Box3().setFromObject(sign);
  assert.ok(bounds.max.x < PIER_WEST);
  assert.ok(bounds.min.z > PIER_NORTH && bounds.max.z < PIER_DECK_NORTH);
  assert.equal(sign.children.length, 2);
  const face = sign.children.find(child => child instanceof THREE.Mesh && child.material.map === texture);
  assert.ok(face instanceof THREE.Mesh);
  assert.ok(face.getWorldDirection(new THREE.Vector3()).z < -.99);
  assert.ok(sign.children.every(child => !child.castShadow));
  let released = false;
  texture.addEventListener('dispose', () => released = true);
  disposeObject3D(sign);
  assert.ok(released);
});
