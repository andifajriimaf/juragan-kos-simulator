import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { MarketPlantShadows, shadowInView } from '../src/world/sideZone/marketCaster.ts';
import { MarketUmbrellas } from '../src/world/sideZone/marketUmbrellas.ts';
import { trimScenery } from '../src/world/sideZone/marketScenery.ts';

test('market shadows keep an offscreen tree projecting into view and restore after a turn', () => {
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 100);
  const view = new T.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  const box = new T.Box3(new T.Vector3(7, 0, -10), new T.Vector3(8, 4, -9));
  assert.ok(shadowInView(view, box, new T.Vector3()));
  const trees = new T.Group();
  const trunk = new T.Mesh(new T.BoxGeometry());
  trunk.position.z = 10;
  trunk.castShadow = true;
  trees.add(trunk);
  trees.updateMatrixWorld();
  const shadows = new MarketPlantShadows();
  assert.ok(shadows.prepare(camera, [], trees, true));
  assert.equal(trunk.castShadow, false);
  shadows.restore();
  assert.ok(trunk.castShadow);
  assert.equal(shadows.prepare(camera, [], trees, false), false);
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  assert.ok(shadows.prepare(camera, [], trees, false));
  assert.ok(trunk.castShadow);
});

test('indexed market backdrop skips interior gaps and recovers full index order', () => {
  const geo = new T.BufferGeometry();
  const points = [];
  for (const x of [0, 30, -1]) points.push(x,0,-5, x+1,0,-5, x,1,-5);
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  const ids = [0,1,2,3,4,5,6,7,8];
  geo.setIndex(ids);
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial());
  trimScenery(mesh, [3,3,3], 0, 1);
  const camera = new T.PerspectiveCamera(60,1,0.1,100);
  const args = [null!, new T.Scene(), camera, geo, mesh.material, null!] as const;
  mesh.onBeforeRender(...args);
  assert.equal(geo.drawRange.count, 6);
  assert.deepEqual(Array.from(geo.index!.array).slice(0,6), [0,1,2,6,7,8]);
  mesh.onAfterRender(...args);
  camera.aspect = 20;
  camera.updateProjectionMatrix();
  mesh.onBeforeRender(...args);
  assert.deepEqual(Array.from(geo.index!.array), ids);
  mesh.onAfterRender(...args);
  assert.equal(geo.drawRange.count, Infinity);
});

test('rain hardware shares draws while canopies and closed shops keep visibility', () => {
  const scene = new T.Scene(), rain = new MarketUmbrellas();
  const camera = new T.PerspectiveCamera();
  for (let i = 0; i < 3; i++) {
    const root = new T.Group(), holder = new T.Group();
    holder.name = 'marketUmbrella';
    const canopy = new T.Mesh(new T.BoxGeometry());
    canopy.castShadow = true;
    holder.add(new T.Mesh(new T.BoxGeometry()), canopy);
    root.add(holder);
    root.position.set(i, 0, -10);
    root.visible = i < 2;
    scene.add(root);
    rain.register(scene, root, 3);
  }
  scene.updateMatrixWorld();
  rain.prepare(camera);
  const batch = scene.getObjectByName('marketUmbrellaHardware');
  assert.ok(batch instanceof T.InstancedMesh);
  assert.equal(batch.count, 2);
  assert.deepEqual(batch.instanceMatrix.updateRanges, [{start: 0, count: 32}]);
  assert.equal(scene.children[0].children[0].children[0].visible, false);
  assert.ok(scene.children[0].children[0].children[1].visible);
  rain.restore();
  assert.ok(scene.children[0].children[0].children[0].visible);
  rain.dispose();
  assert.equal(scene.children.length, 3);
});

test('nearby plants join a camera-triggered refresh before entering the view', () => {
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 100);
  const plants = new T.Group();
  for (const x of [10, 12]) {
    const plant = new T.Mesh(new T.BoxGeometry());
    plant.position.set(x, 0, -10);
    plant.castShadow = true;
    plants.add(plant);
  }
  plants.updateMatrixWorld();
  const shadows = new MarketPlantShadows();
  assert.ok(shadows.prepare(camera, [], plants, true));
  assert.ok(plants.children.every(o => !o.castShadow));
  shadows.restore();
  camera.position.x = 4;
  camera.updateMatrixWorld();
  assert.ok(shadows.prepare(camera, [], plants, false));
  assert.ok(plants.children.every(o => o.castShadow));
  shadows.restore();
  camera.position.x = 6;
  camera.updateMatrixWorld();
  assert.equal(shadows.prepare(camera, [], plants, false), false);
});

test('market umbrella domes reuse geometry while keeping individual materials', () => {
  const scene = new T.Scene(), rain = new MarketUmbrellas();
  const domes = [0xff0000, 0x2288ff].map(color => {
    const holder = new T.Group();
    holder.name = 'marketUmbrella';
    const dome = new T.Mesh(new T.SphereGeometry(), new T.MeshBasicMaterial({color}));
    dome.castShadow = true;
    dome.name = 'marketUmbrellaDome';
    holder.add(dome, new T.Mesh());
    scene.add(holder);
    rain.register(scene, holder, 2);
    return dome;
  });
  assert.equal(domes[0].geometry, domes[1].geometry);
  assert.notEqual(domes[0].material, domes[1].material);
  rain.dispose();
});
