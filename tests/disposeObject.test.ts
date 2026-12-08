import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { disposeObject3D, removeAndDispose } from '../src/world/disposeObject.ts';

test('disposeObject3D disposes regular mesh geometry and material but skips shared resources', () => {
  const group = new THREE.Group();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const sharedGeo = new THREE.BoxGeometry(1, 1, 1);
  sharedGeo.userData.shared = true;
  const sharedMat = new THREE.MeshBasicMaterial({ color: 0x000000 });

  let geoDisposed = 0;
  let matDisposed = 0;
  let sharedGeoDisposed = 0;
  let sharedMatDisposed = 0;

  geo.dispose = () => {
    geoDisposed++;
  };
  mat.dispose = () => {
    matDisposed++;
  };
  sharedGeo.dispose = () => {
    sharedGeoDisposed++;
  };
  sharedMat.dispose = () => {
    sharedMatDisposed++;
  };

  group.add(new THREE.Mesh(geo, mat));
  group.add(new THREE.Mesh(sharedGeo, sharedMat));

  disposeObject3D(group, { skip: new Set([sharedMat]) });

  assert.equal(geoDisposed, 1);
  assert.equal(matDisposed, 1);
  assert.equal(sharedGeoDisposed, 0);
  assert.equal(sharedMatDisposed, 0);
});

test('removeAndDispose detaches child from parent and preserves SkinnedMesh geometry', () => {
  const parent = new THREE.Group();
  const child = new THREE.Group();
  const skinnedGeo = new THREE.BoxGeometry(1, 1, 1);
  const skinnedMat = new THREE.MeshBasicMaterial();
  const skinned = new THREE.SkinnedMesh(skinnedGeo, skinnedMat);

  let skinnedGeoDisposed = 0;
  skinnedGeo.dispose = () => {
    skinnedGeoDisposed++;
  };

  child.add(skinned);
  parent.add(child);
  assert.equal(parent.children.length, 1);

  removeAndDispose(parent, child);
  assert.equal(parent.children.length, 0);
  assert.equal(skinnedGeoDisposed, 0);
});
