import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { LakeLightPool } from '../src/world/sideZone/lakeRenderPerf.ts';
import { installSunShadowTarget } from '../src/world/sunShadowTarget.ts';
import { MarketUmbrellas } from '../src/world/sideZone/marketUmbrellas.ts';
import { createPalmUmbrellaMesh, disposeHandPropTextures } from '../src/world/handPropMeshes.ts';
import { disposeObject3D } from '../src/world/disposeObject.ts';

test('garden/lake day and night programs warm before use, preserving every light and preset', async () => {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera();
  const lights = new LakeLightPool(scene, [[0,2,0,5],[5,2,0,5],[10,2,0,5]]);
  const visible = () => scene.children.filter(l => l.visible).length;
  const calls: number[] = [];
  const renderer = { compileAsync: async () => { calls.push(visible()); return scene; } };
  lights.setPreset('standar');
  lights.setIntensity(0);
  await lights.compileVariants(renderer, scene, camera);
  assert.deepEqual(calls, [3, 0]);
  assert.equal(visible(), 0);
  lights.setPreset('hemat');
  lights.setIntensity(3.2);
  await lights.compileVariants(renderer, scene, camera);
  assert.deepEqual(calls, [3, 0, 0, 2]);
  assert.equal(visible(), 2);
  assert.throws(() => lights.compileVariants({compileAsync() { throw new Error('driver'); }}, scene, camera));
  assert.equal(visible(), 2);
  lights.setIntensity(0);
  lights.setPreset('tinggi');
  assert.equal(visible(), 0);
  lights.setIntensity(5.4);
  assert.equal(visible(), 3);
  assert.ok(scene.children.every(l => l instanceof T.PointLight && l.intensity === 5.4));
});

test('sun hook chains existing batches, defers allocation, releases once and recreates on preset switch', () => {
  const scene = new T.Scene(), sun = new T.DirectionalLight();
  let calls = 0, released = 0;
  scene.onBeforeRender = () => { calls++; };
  installSunShadowTarget(scene, sun);
  const renderer = { shadowMap: { enabled: true, autoUpdate: false, needsUpdate: false, type: T.PCFShadowMap },
    capabilities: { reversedDepthBuffer: false } };
  const render = () => Reflect.apply(scene.onBeforeRender, scene, [renderer,scene,new T.PerspectiveCamera()]);
  sun.castShadow = true;
  render();
  assert.equal(sun.shadow.map === null, true);
  renderer.shadowMap.needsUpdate = true;
  render();
  const target = (() => sun.shadow.map)();
  assert.ok(target);
  target.addEventListener('dispose', () => released++);
  render();
  assert.equal(sun.shadow.map, target);
  sun.castShadow = false;
  render();
  render();
  assert.equal(released, 1);
  assert.equal(sun.shadow.map === null, true);
  sun.castShadow = true;
  render();
  assert.ok(sun.shadow.map && sun.shadow.map !== target);
  assert.equal(calls, 6);
  sun.dispose();
});

test('eleven market umbrellas share rigid buffers but retain unique colours, joints and all original geometry', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {configurable:true, value:{createElement:()=>({getContext:()=>null})}});
  try {
    const pool = new MarketUmbrellas();
    const original = createPalmUmbrellaMesh(0x123456, true);
    const rigs = Array.from({length:11}, (_,i) => pool.create(0x123456 + i));
    function meshes(group: T.Group) {
      const list: T.Mesh[] = [];
      group.updateMatrixWorld(true);
      group.traverse(obj => { if (obj instanceof T.Mesh) list.push(obj); });
      return list;
    }
    const first = meshes(rigs[0].group);
    const buffers = new Set(first.map(m => m.geometry));
    let released = 0;
    for (const buffer of buffers) buffer.addEventListener('dispose', () => released++);
    for (let i = 0; i < rigs.length; i++) {
      const rig = rigs[i];
      assert.equal(rig.canopyMat.color.getHex(), 0x123456 + i);
      assert.equal(rig.canopyMat.bumpMap, original.canopyMat.bumpMap);
      if (i) assert.notEqual(rig.canopyMat, rigs[0].canopyMat);
      const lift = i / 10;
      original.setLift(lift);
      rig.setLift(lift);
      const ref = meshes(original.group), parts = meshes(rig.group);
      assert.equal(parts.length, ref.length);
      for (const [j, mesh] of parts.entries()) {
        assert.equal(mesh.geometry, first[j].geometry);
        assert.deepEqual(mesh.geometry.attributes.position.array, ref[j].geometry.attributes.position.array);
        assert.deepEqual(mesh.geometry.index?.array, ref[j].geometry.index?.array);
        assert.ok(mesh.matrixWorld.equals(ref[j].matrixWorld));
        assert.equal(mesh.castShadow, ref[j].castShadow);
        if (!mesh.castShadow) assert.equal(mesh.material, first[j].material);
      }
      disposeObject3D(rig.group);
    }
    assert.equal(released, 0);
    pool.dispose();
    pool.dispose();
    assert.equal(released, buffers.size);
    disposeObject3D(original.group);
  } finally {
    disposeHandPropTextures();
    if (previous) Object.defineProperty(globalThis,'document',previous);
    else Reflect.deleteProperty(globalThis,'document');
  }
});
