import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addRoofAccentTiles, setRoofAccentTheme } from '../src/world/roofAccentTiles.ts';

test('aksen genteng bubungan dan tepi memakai mesh instans statis dengan material bersama', () => {
  const roof = new THREE.Group();
  const ridgeMaterial = new THREE.MeshStandardMaterial({ color: 0x9e3514 });
  const fasciaMaterial = new THREE.MeshStandardMaterial({ color: 0x451a03 });

  const tiles = addRoofAccentTiles(roof, ridgeMaterial, fasciaMaterial);

  assert.equal(tiles.ridge.count, 25);
  assert.equal(tiles.eaves.count, 50);
  assert.equal(tiles.ridge.material, ridgeMaterial);
  assert.equal(tiles.eaves.material, fasciaMaterial);
  assert.equal(roof.children.includes(tiles.ridge), true);
  assert.equal(roof.children.includes(tiles.eaves), true);
  assert.equal(tiles.ridge.instanceMatrix.usage, THREE.StaticDrawUsage);
  assert.equal(tiles.eaves.instanceMatrix.usage, THREE.StaticDrawUsage);

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  tiles.ridge.getMatrixAt(0, matrix);
  matrix.decompose(position, new THREE.Quaternion(), new THREE.Vector3());
  assert.ok(Math.abs(position.x + 6.6) < 0.001);
  assert.ok(Math.abs(position.y - 4.72) < 0.001);
  assert.ok(Math.abs(position.z + 4.45) < 0.001);

  tiles.eaves.getMatrixAt(25, matrix);
  matrix.decompose(position, new THREE.Quaternion(), new THREE.Vector3());
  assert.ok(Math.abs(position.y - 3.32) < 0.001);
  assert.ok(Math.abs(position.z + 11.03) < 0.001);

  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  setRoofAccentTheme(tiles, 'minimalis');
  tiles.ridge.getMatrixAt(0, matrix);
  matrix.decompose(position, rotation, scale);
  assert.ok(Math.abs(scale.y - 0.62) < 0.001);
  assert.equal(tiles.ridge.userData.kosThemeId, 'minimalis');

  setRoofAccentTheme(tiles, 'sultan');
  tiles.ridge.getMatrixAt(0, matrix);
  matrix.decompose(position, rotation, scale);
  assert.ok(Math.abs(scale.y - 1.24) < 0.001);
  assert.equal(tiles.eaves.userData.kosThemeId, 'sultan');

  roof.position.y = 3.18;
  roof.updateMatrixWorld(true);
  tiles.ridge.getMatrixAt(0, matrix);
  position.setFromMatrixPosition(matrix).applyMatrix4(roof.matrixWorld);
  assert.ok(Math.abs(position.y - 7.9) < 0.001);
});
