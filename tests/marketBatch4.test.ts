import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { deferAbsentVisual } from '../src/world/sideZone/marketTransforms.ts';
import { addRipples } from '../src/world/sideZone/marketFinish.ts';
import { beginMarketTrim, trimScenery } from '../src/world/sideZone/marketScenery.ts';

test('absent visual skips descendants and restores the first visible pose', () => {
  const root = new T.Group(), hand = new T.Bone();
  root.add(hand);
  deferAbsentVisual(root);
  root.visible = false;
  root.position.x = 7;
  hand.position.x = 1;
  root.updateMatrixWorld(true);
  assert.equal(hand.matrixWorld.elements[12], 0);
  assert.equal(hand.getWorldPosition(new T.Vector3()).x, 8);
  root.visible = true;
  root.position.x = 4;
  root.updateMatrixWorld();
  assert.equal(hand.matrixWorld.elements[12], 5);
});

test('re-entering puddle keeps exact ring phase and uploads only visible data', () => {
  const group = new T.Group();
  for (const x of [9, 0]) {
    const plane = new T.Group();
    plane.position.set(x, 0, -5);
    group.add(plane);
  }
  const rain = addRipples(group);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  const geo = rain.mesh.geometry;
  camera.position.x = 5;
  camera.updateMatrixWorld();
  rain.prepare(camera);
  assert.equal(geo.drawRange.count, 0);
  camera.position.x = 1.48;
  camera.updateMatrixWorld();
  rain.update(4.23);
  rain.prepare();
  const expected = ['position', 'color'].map(k => geo.attributes[k].array.slice(96 * geo.attributes[k].itemSize));
  rain.prepare(camera);
  assert.equal(geo.drawRange.count, 288);
  ['position', 'color'].forEach((k, i) => {
    const attr = geo.getAttribute(k) as T.BufferAttribute;
    assert.deepEqual(attr.array.slice(0, expected[i].length), expected[i]);
    assert.deepEqual(attr.updateRanges, [{start: 0, count: expected[i].length}]);
  });
});

test('shop pan reuses a packed suffix without upload and restores picking indices', () => {
  const scene = new T.Scene(), shops = new T.Group();
  shops.name = 'marketV4Shops';
  scene.add(shops);
  const camera = new T.OrthographicCamera(-1, 6, 1, -1, 0.1, 20);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([0,2,20,4].flatMap(x => [x,0,-5]),3));
  const original = [0,1,2,3].flatMap(i => [i,i,i]);
  geo.setIndex(original);
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial());
  shops.add(mesh);
  trimScenery(mesh,[3,3,3,3],0,1,true);
  const index = geo.index!;
  function draw(left: number, ids: number[]) {
    camera.left = left;
    camera.updateProjectionMatrix();
    beginMarketTrim(scene);
    const args = [null!,scene,camera,geo,mesh.material,null!] as const;
    mesh.onBeforeRender(...args);
    const {start,count} = geo.drawRange;
    assert.deepEqual([...index.array.slice(start,start+count)], ids.flatMap(i => [i,i,i]));
    mesh.onAfterRender(...args);
    assert.deepEqual(geo.drawRange, {start:0,count:12});
    assert.deepEqual([...index.array.slice(0,12)],original);
  }
  draw(-1,[0,1,3]);
  index.clearUpdateRanges();
  const rev = index.version;
  draw(1,[1,3]);
  draw(-1,[0,1,3]);
  assert.equal(index.version, rev);
  assert.deepEqual(index.updateRanges, []);
});
