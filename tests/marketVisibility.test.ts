import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { poseBounds } from '../src/world/characters/poseBounds.ts';
import { behindWall, shopWalls } from '../src/world/sideZone/marketVisibility.ts';
import { trimScenery } from '../src/world/sideZone/marketScenery.ts';

test('market walls only block a fully covered character, not a faded or moved storefront', () => {
  const model = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }));
  wall.position.y = 1.5;
  model.add(wall);
  const walls = shopWalls(model);
  assert.equal(walls.length, 1);
  const eye = new THREE.Vector3(0, 2, 4);
  const body = new THREE.Box3(new THREE.Vector3(-0.4, 0, -3), new THREE.Vector3(0.4, 2, -2));
  const blocked = () => behindWall(walls[0], eye, body, 0.05);
  assert.equal(blocked(), true);
  wall.material.transparent = true;
  assert.equal(blocked(), false);
  wall.material.transparent = false;
  wall.visible = false;
  assert.equal(blocked(), false);
  wall.visible = true;
  body.max.x = 5;
  assert.equal(blocked(), false);
  body.max.x = 0.4;
  wall.position.x = 10;
  model.updateMatrixWorld();
  assert.equal(blocked(), false);
});

test('a single triangle or a gap cannot occlude the market', () => {
  const model = new THREE.Group();
  const geo = new THREE.PlaneGeometry(6, 3).toNonIndexed();
  geo.setIndex([0, 1, 2, 3, 4, 5]);
  geo.attributes.position.setX(3, 0);
  model.add(new THREE.Mesh(geo));
  assert.equal(shopWalls(model).length, 0);
  geo.setIndex([0, 1, 2]);
  assert.equal(shopWalls(model).length, 0);
});

test('market pose bounds cover blended vertices after motion and scaling', () => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0,1,0, 0,2,0],3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0,1,0,0, 1,0,0,0],4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([0.4,0.6,0,0, 1,0,0,0],4));
  const skin = new THREE.SkinnedMesh(geo);
  const bones = [new THREE.Bone(), new THREE.Bone()];
  skin.add(...bones);
  skin.bind(new THREE.Skeleton(bones));
  const measure = poseBounds(skin);
  skin.scale.setScalar(0.5);
  skin.position.x = 5;
  bones[1].rotation.z = 1.2;
  skin.updateMatrixWorld();
  const box = measure();
  for (let i = 0; i < 2; i++) {
    assert.ok(box.containsPoint(skin.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(skin.matrixWorld)));
  }
});

test('scenery trims offscreen ends only, restoring the complete buffer after drawing', () => {
  const geo = new THREE.BufferGeometry();
  const vertices = [];
  for (const x of [-40, 0, 40]) for (let i = 0; i < 6; i++) vertices.push(x,0,-5, x+1,0,-5, x,1,-5);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  trimScenery(mesh, Array(18).fill(3));
  const args = [null!, new THREE.Scene(), new THREE.PerspectiveCamera(), geo, mesh.material, null!] as const;
  mesh.onBeforeRender(...args);
  assert.deepEqual(geo.drawRange, { start: 18, count: 18 });
  mesh.onAfterRender(...args);
  assert.deepEqual(geo.drawRange, { start: 0, count: Infinity });
});
