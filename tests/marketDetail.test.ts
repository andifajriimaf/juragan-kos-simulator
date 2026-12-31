import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { attachActorLod } from '../src/world/characters/actorLod.ts';
import { marketAxles } from '../src/world/sideZone/marketAxles.ts';
import { beginMarketTrim, trimMarketMesh, trimScenery } from '../src/world/sideZone/marketScenery.ts';
import { installMarketVisibility, warmMarketWalls, hiddenByShop } from '../src/world/sideZone/marketVisibility.ts';
import { MarketUmbrellas } from '../src/world/sideZone/marketUmbrellas.ts';
import {
  readMarketDetail, warmMarketDetail, decodeMarketPart, installMarketActorDetail,
  installMarketRigidDetail,
} from '../src/world/sideZone/marketDetail.ts';

const file = (path: string) => Uint8Array.from(readFileSync('public/' + path)).buffer;
const data = file('models/lod/market-detail-v1.bin');
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(parser => ({
  name: 'geometry-only',
  async beforeRoot() {
    for (const mesh of parser.json.meshes) for (const part of mesh.primitives) delete part.material;
  },
}));

test('all optional market ranges match current GLBs, including the merged wheel pivots', async () => {
  await MeshoptDecoder.ready;
  const parts = readMarketDetail(data);
  assert.equal(parts.size, 24);
  assert.throws(() => readMarketDetail(data.slice(0,-1)));
  const check = (key: string, mesh: T.Object3D) => {
    assert.ok(mesh instanceof T.Mesh);
    const entry = parts.get(key);
    assert.ok(entry, key);
    const ids = decodeMarketPart(entry, mesh.geometry);
    assert.ok(ids && ids.length < entry.original && ids.length % 3 === 0, key);
    assert.equal(decodeMarketPart({ ...entry, vertices: 0 }, mesh.geometry), undefined);
    parts.delete(key);
  };
  for (const id of ['mpv','van']) {
    const { scene } = await loader.parseAsync(file('models/vehicles/cozy-' + id + '.glb'), '');
    check(id, scene.getObjectByName('Body')!);
    const axles = marketAxles(['FL','FR','BL','BR'].map(name => scene.getObjectByName('Wheel_' + name)!));
    assert.equal(axles.length, 2);
    axles.forEach((mesh,i) => check(id+i, mesh));
  }
  const { scene } = await loader.parseAsync(file('models/market-v4/shops.glb'), '');
  scene.traverse(o => { if (o instanceof T.Mesh && !o.name.endsWith('_glow')) check(o.name,o); });
  assert.equal(parts.size, 11);
  for (const id of parts.keys()) {
    const model = await loader.parseAsync(file('models/market-v4/' + id + '.glb'), '');
    model.scene.traverse(o => { if (o instanceof T.SkinnedMesh) check(id,o); });
  }
  assert.equal(parts.size, 0);
});

test('nearby NPCs and shops keep their geometry, far shadows and draws restore the full picking range', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async url => new Response(file(String(url)));
  try {
    await warmMarketDetail();
    const path = './models/market-v4/rina.glb';
    const { scene } = await loader.parseAsync(file(path), '');
    const skin = scene.getObjectByProperty('isSkinnedMesh', true);
    assert.ok(skin instanceof T.SkinnedMesh);
    const root = new T.Group();
    const lod = attachActorLod(root, scene, path);
    assert.ok(lod);
    root.add(scene);
    installMarketVisibility(skin);
    installMarketActorDetail(skin, 'rina', root);
    const near = skin.geometry;
    await lod.warm();
    const cam = new T.PerspectiveCamera();
    const world = new T.Scene();
    const move = (z: number) => {
      cam.position.z = z;
      cam.updateMatrixWorld();
      lod.update(cam);
    };
    move(14);
    const medium = skin.geometry;
    assert.notEqual(medium, near);
    const full = { ...medium.drawRange };
    const args = [null!, world, cam, cam, medium, new T.MeshDepthMaterial(), null!] as const;
    skin.onBeforeShadow(...args);
    assert.ok(medium.drawRange.count < full.count * .5);
    skin.onAfterShadow(...args);
    assert.deepEqual(medium.drawRange, full);
    const draw = (mesh: T.Mesh) => {
      assert.ok(!Array.isArray(mesh.material));
      const args = [null!,world,cam,mesh.geometry,mesh.material,null!] as const;
      mesh.onBeforeRender(...args);
      const count = mesh.geometry.drawRange.count;
      mesh.onAfterRender(...args);
      return count;
    };
    assert.equal(draw(skin), full.count);
    move(26);
    assert.ok(draw(skin) < full.count * .5);
    assert.deepEqual(medium.drawRange, full);
    move(3);
    assert.equal(skin.geometry, near);
    const shops = await loader.parseAsync(file('models/market-v4/shops.glb'), '');
    const shop = shops.scene.getObjectByName('seed');
    assert.ok(shop instanceof T.Mesh);
    const count = shop.geometry.index!.count;
    const originalIndex = shop.geometry.index!.array.slice();
    trimMarketMesh(shop);
    installMarketRigidDetail(shop, 'seed', 18);
    cam.fov = 100;
    cam.updateProjectionMatrix();
    move(45);
    assert.ok(draw(shop) < count);
    assert.deepEqual(shop.geometry.drawRange, { start: 0, count });
    cam.position.set(-13, 2, 10);
    cam.lookAt(-13, 2, 0);
    cam.updateMatrixWorld();
    assert.equal(draw(shop), count);
    assert.deepEqual(shop.geometry.index!.array.slice(0, count), originalIndex);
    near.dispose();
  } finally { globalThis.fetch = original; }
});

test('a deferred index repack never drops visible triangles and obeys the scene budget', () => {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera();
  const meshes = Array.from({ length: 3 }, () => {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([0,0,-5, 30,0,-5, 1,0,-5],3));
    geo.setIndex([0,1,2].flatMap(i => Array(18000).fill(i)));
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial());
    trimScenery(mesh,[18000,18000,18000],0,1,true);
    return mesh;
  });
  for (let step = 0; step < meshes.length; step++) {
    beginMarketTrim(scene);
    let bytes = 0;
    for (const mesh of meshes) {
      const geo = mesh.geometry;
      const index = geo.index!;
      const version = index.version;
      const args = [null!,scene,camera,geo,mesh.material,null!] as const;
      mesh.onBeforeRender(...args);
      if (version !== index.version) bytes += index.updateRanges[0].count * index.array.BYTES_PER_ELEMENT;
      const { start, count } = geo.drawRange;
      const drawn = index.array.slice(start, start+count);
      assert.ok(drawn.includes(0) && drawn.includes(2));
      if (step === 2) assert.equal(count, 36000);
      mesh.onAfterRender(...args);
    }
    assert.equal(bytes, 72000);
  }
});

test('a canopy outside the sun sweep is restored and a camera turn requests the missing shadow', () => {
  const rain = new MarketUmbrellas(), camera = new T.PerspectiveCamera(), scene = new T.Scene();
  const root = new T.Group(), holder = new T.Group();
  holder.name = 'marketUmbrella';
  const dome = new T.Mesh(new T.BoxGeometry());
  dome.name = 'marketUmbrellaDome';
  dome.castShadow = true;
  holder.add(dome, new T.Mesh());
  root.add(holder);
  root.position.z = 10;
  scene.add(root);
  scene.updateMatrixWorld();
  rain.register(scene, root, 1);
  rain.prepare(camera);
  rain.prepareShadows(true);
  assert.equal(dome.castShadow, false);
  rain.restore();
  assert.ok(dome.castShadow);
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  rain.prepare(camera);
  assert.ok(rain.prepareShadows(false));
  rain.prepareShadows(true);
  assert.ok(dome.castShadow);
  rain.restore();
  rain.dispose();
});

test('shop wall data is ready before first view and respects later fades', () => {
  const scene = new T.Scene(), shops = new T.Group(), camera = new T.PerspectiveCamera();
  const wall = new T.Mesh(new T.PlaneGeometry(6,3), new T.MeshStandardMaterial({side:T.DoubleSide}));
  wall.position.y = 1.5;
  shops.add(wall);
  scene.add(shops);
  warmMarketWalls(scene, shops);
  const box = new T.Box3(new T.Vector3(-.4,0,-3),new T.Vector3(.4,2,-2));
  const check = () => hiddenByShop(scene,camera,new T.Vector3(0,2,4),box);
  assert.ok(check());
  wall.material.transparent = true;
  assert.equal(check(), false);
});

test('distant rigid detail skips scratch uploads until the first fade or close draw', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => new Response(file(String(url)));
  try {
    await warmMarketDetail();
  } finally { globalThis.fetch = originalFetch; }
  const entry = readMarketDetail(data).get('seed');
  assert.ok(entry);
  // Match the real pack layout, with exactly one internal triangle off screen.
  const geo = new T.BufferGeometry();
  const points = new T.BufferAttribute(new Float32Array(entry.vertices * 3), 3);
  points.setX(1, 12);
  points.setX(2, 1);
  geo.setAttribute('position', points);
  const indices = new Uint16Array(entry.original);
  indices.fill(1, 3, 6);
  indices.fill(2, 6);
  geo.setIndex(new T.BufferAttribute(indices, 1));
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial());
  trimScenery(mesh, [3, 3, entry.original - 6], 0, 1, true);
  installMarketRigidDetail(mesh, 'seed', 18);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(20, 1);
  const index = geo.index!;
  const draw = (distance: number, faded: boolean) => {
    beginMarketTrim(scene);
    cam.position.z = distance;
    cam.updateMatrixWorld();
    mesh.material.transparent = faded;
    const args = [null!,scene,cam,geo,mesh.material,null!] as const;
    mesh.onBeforeRender(...args);
    const range = { ...geo.drawRange };
    mesh.onAfterRender(...args);
    assert.deepEqual(geo.drawRange, { start: 0, count: entry.original });
    return range;
  };
  const far = { start: 2 * entry.original, count: entry.reduced };
  const close = { start: entry.original, count: entry.original - 3 };
  assert.deepEqual(draw(25,false), far);
  assert.deepEqual(draw(25,false), far);
  assert.equal(index.version, 0);
  assert.deepEqual(draw(25,true), close);
  assert.equal(index.version, 1);
  assert.deepEqual(index.array.slice(close.start,close.start+6), new Uint16Array([0,0,0,2,2,2]));
  assert.deepEqual(draw(25,false), far);
  assert.deepEqual(draw(8,false), close);
  assert.equal(index.version, 1);
  // Expose the gap and hide it again, then approach without a fade.
  assert.deepEqual(draw(80,false), far);
  assert.deepEqual(draw(25,false), far);
  assert.equal(index.version, 1);
  assert.deepEqual(draw(8,false), close);
  assert.equal(index.version, 2);
  assert.deepEqual(index.array.slice(0,entry.original), indices);
});
