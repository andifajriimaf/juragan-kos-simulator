import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { beginMarketTrim, trimMarketMesh, trimScenery } from '../src/world/sideZone/marketScenery.ts';
import { MarketOcclusion, prepareMarketOccluder } from '../src/world/sideZone/marketOcclusion.ts';
import { dressMarketWalk } from '../src/world/sideZone/marketWalk.ts';

test('scratch uploads skip fixed slots, merge pending changes and restore picks on re-entry', () => {
  const scene = new T.Scene();
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([0, 20, 0, 2, 4].flatMap(x => [x,0,-5]),3));
  const original = [0,1,2,3,4].flatMap(i => [i,i,i]);
  geo.setIndex(original);
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial());
  trimScenery(mesh,[3,3,3,3,3],0,1,true);
  const draw = (right: number, expected: number[]) => {
    beginMarketTrim(scene);
    cam.right = right;
    cam.updateProjectionMatrix();
    const args = [null!,scene,cam,geo,mesh.material,null!] as const;
    mesh.onBeforeRender(...args);
    const { start, count } = geo.drawRange;
    assert.deepEqual([...geo.index!.array.slice(start,start+count)],expected.flatMap(i => [i,i,i]));
    mesh.onAfterRender(...args);
    assert.deepEqual(geo.drawRange,{ start:0, count:15 });
    assert.deepEqual([...geo.index!.array.slice(0,15)],original);
  };
  const index = geo.index!;
  draw(1,[0,2]);
  assert.deepEqual(index.updateRanges,[{start:15,count:6}]);
  index.clearUpdateRanges();
  draw(3,[0,2,3]);
  assert.deepEqual(index.updateRanges,[{start:21,count:3}]);
  draw(5,[0,2,3,4]);
  assert.deepEqual(index.updateRanges,[{start:21,count:6}]);
  index.clearUpdateRanges();
  const version = index.version;
  draw(1,[0,2]);
  draw(1,[0,2]);
  assert.equal(index.version,version);
  draw(5,[0,2,3,4]);
  assert.deepEqual(index.updateRanges,[{start:21,count:6}]);
  const fresh = new T.Uint16BufferAttribute([...original,...Array(15).fill(0)],1);
  geo.setIndex(fresh);
  draw(5,[0,2,3,4]);
  assert.deepEqual(fresh.updateRanges,[{start:15,count:12}]);
});

test('market fade tests agree with exact raycasts and never mutate the geometry used for touch', () => {
  const probe = new MarketOcclusion();
  const caster = new T.Raycaster();
  for (const indexed of [false,true]) {
    const plane = new T.PlaneGeometry(7,4,22,14);
    const geo = indexed ? plane : plane.toNonIndexed();
    const mesh = new T.Mesh(geo,new T.MeshStandardMaterial());
    mesh.position.set(2,1,-3);
    mesh.rotation.y = 0.45;
    mesh.scale.set(-1.5,0.8,1.1);
    mesh.updateMatrixWorld();
    const sections = indexed ? trimMarketMesh(mesh) : undefined;
    prepareMarketOccluder(mesh,sections);
    const range = { ...geo.drawRange };
    const original = geo.index?.array.slice();
    for (const side of [T.DoubleSide,T.BackSide,T.FrontSide] as const) {
      mesh.material.side = side;
      for (const x of [-8,-1,0,2,4,12]) for (const z of [-7,0,7]) for (const far of [1,5,20]) {
        caster.set(new T.Vector3(x,1.3,z),new T.Vector3(0,0,z < -3 ? 1 : -1));
        caster.near = 0.25;
        caster.far = far;
        probe.begin();
        assert.equal(probe.intersects(mesh,caster),caster.intersectObject(mesh,false).length > 0);
      }
    }
    assert.deepEqual(geo.drawRange,range);
    assert.deepEqual(geo.index?.array,original);
    geo.setDrawRange(3,30);
    assert.equal(probe.intersects(mesh,caster),undefined);
    geo.setDrawRange(range.start,range.count);
    geo.attributes.position.needsUpdate = true;
    assert.equal(probe.intersects(mesh,caster),undefined);
  }
});

test('camera search falls back when its per-query work budget is exhausted', () => {
  const probe = new MarketOcclusion();
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0],3));
  geo.setIndex(Array.from({ length: 2400 }, () => [0,1,2]).flat());
  const mesh = new T.Mesh(geo,new T.MeshBasicMaterial());
  prepareMarketOccluder(mesh);
  const caster = new T.Raycaster(new T.Vector3(.9,.9,5),new T.Vector3(0,0,-1),0,10);
  probe.begin();
  assert.equal(probe.intersects(mesh,caster),undefined);
  caster.ray.origin.x = 2;
  probe.begin();
  for (let i=0;i<10;i++) assert.equal(probe.intersects(mesh,caster),false);
  assert.equal(probe.intersects(mesh,caster),undefined);
  probe.begin();
  assert.equal(probe.intersects(mesh,caster),false);
});

test('alley decoration restores every original triangle after close and offscreen draws', () => {
  const group = new T.Group();
  const shrubs = [{ dx: 1.7, z: 2, scale: 1 }, { dx: 1.8, z: -2, scale: 1.1 }];
  dressMarketWalk(group, { centerX: 0, stoneStartZ: 3.5, stoneCount: 14, leftShrubs: shrubs, rightShrubs: shrubs });
  const mesh = group.children[0];
  assert.ok(mesh instanceof T.Mesh);
  const geo = mesh.geometry;
  const count = geo.attributes.position.count;
  const cam = new T.OrthographicCamera(-1,1,1,-1,.1,100);
  cam.position.set(0,6,0);
  cam.lookAt(0,0,0);
  cam.updateMatrixWorld();
  const scene = new T.Scene();
  for (const x of [0,100,0]) {
    cam.position.x = x;
    cam.updateMatrixWorld();
    beginMarketTrim(scene);
    const args = [null!,scene,cam,geo,mesh.material,null!] as const;
    mesh.onBeforeRender(...args);
    if (x) assert.equal(geo.drawRange.count,0);
    else assert.ok(geo.drawRange.count > 0 && geo.drawRange.count < count);
    mesh.onAfterRender(...args);
    assert.deepEqual(geo.drawRange,{start:0,count});
  }
});
