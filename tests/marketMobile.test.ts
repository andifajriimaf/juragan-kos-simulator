import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MarketInstances } from '../src/world/sideZone/marketInstances.ts';
import { marketAxles } from '../src/world/sideZone/marketAxles.ts';
import { trimMarketAssembly } from '../src/world/sideZone/marketScenery.ts';

test('market batches preserve offscreen shadow casters, faded trees and seasonal replacements', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 80);
  const plants = new THREE.Group();
  scene.add(plants);
  const geo = new THREE.BoxGeometry();
  const mat = new THREE.MeshBasicMaterial();
  const a = new THREE.Mesh(geo, mat), b = new THREE.Mesh(geo, mat);
  a.castShadow = b.castShadow = true;
  a.position.z = -4;
  b.position.z = 5;
  plants.add(a,b);
  scene.updateMatrixWorld(true);
  const layers = new MarketInstances(scene);
  layers.prepare([], plants);
  const batch = scene.children.find(m => m instanceof THREE.InstancedMesh) as THREE.InstancedMesh;
  layers.sync(camera, true);
  assert.equal(batch.count, 1);
  assert.equal(batch.userData.depthCount, 2);
  assert.ok(!a.visible && !b.visible);
  layers.restore();
  assert.ok(a.visible && b.visible);
  const version = batch.instanceMatrix.version;
  layers.sync(camera, true);
  assert.equal(batch.instanceMatrix.version, version);
  layers.restore();
  a.material = mat.clone();
  layers.sync(camera, false);
  assert.equal(batch.count, 0);
  assert.ok(a.visible);
  layers.restore();
  plants.clear();
  layers.prepare([], plants);
  assert.equal(batch.parent, null);
  layers.dispose();
});

test('market contact decals follow the seller when shops close', () => {
  const scene = new THREE.Scene(), plants = new THREE.Group();
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
  decal.name = '__contactShadow';
  const seller = new THREE.Group().add(decal);
  seller.position.z = -3;
  const other = seller.clone();
  other.visible = false;
  scene.add(seller, other);
  scene.updateMatrixWorld();
  const layers = new MarketInstances(scene);
  layers.prepare([], plants);
  layers.sync(new THREE.PerspectiveCamera(), false);
  const batch = scene.children.find(m => m instanceof THREE.InstancedMesh) as THREE.InstancedMesh;
  assert.equal(batch.count, 1);
  layers.restore();
  layers.dispose();
  assert.equal(scene.children.length, 2);
});

test('each market axle keeps both spinning tyre surfaces at the same positions', () => {
  const group = new THREE.Group(), mat = new THREE.MeshStandardMaterial();
  for (const x of [-1,1]) for (const z of [-.8,.8]) {
    const wheel = new THREE.Mesh(new THREE.BoxGeometry(.6,.7,.2), mat);
    wheel.position.set(x, .4, z);
    wheel.userData.radiansPerMeter = 2.6;
    group.add(wheel);
  }
  const before = group.clone();
  const axles = marketAxles([...group.children]);
  assert.equal(axles.length, 2);
  for (const wheel of [...before.children, ...axles]) wheel.rotation.z = 1.3;
  const a = new THREE.Box3().setFromObject(group, true);
  const b = new THREE.Box3().setFromObject(before, true);
  assert.ok(a.min.distanceTo(b.min) < 1e-6 && a.max.distanceTo(b.max) < 1e-6);
});

test('market assembly culling leaves shared geometry and shadow meshes intact', () => {
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry().toNonIndexed();
  const a = new THREE.Mesh(geo), b = new THREE.Mesh(geo);
  const caster = new THREE.Mesh(geo.clone());
  caster.castShadow = true;
  group.add(a,b,caster);
  trimMarketAssembly(group);
  assert.equal(geo.index,null);
  assert.equal(caster.geometry.index,null);
});
