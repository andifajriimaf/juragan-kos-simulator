import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LakeBoardwalk } from '../src/world/sideZone/lakeBoardwalk.ts';
import { LakeAmbientFishBatch } from '../src/world/sideZone/lakeAmbientFishBatch.ts';
import { buildFishBodyGeometry, buildFanFinGeometry } from '../src/world/fishGeometry.ts';
import { LakeEveningDecor } from '../src/world/sideZone/lakeEveningDecor.ts';
import { disposeObject3D } from '../src/world/disposeObject.ts';
import { LAKE_BENCHES, LAKE_BOARDWALK_SPANS } from '../src/game/sideZone/lakeBenchLayout.ts';
import { PIER_WEST } from '../src/game/sideZone/pierLayout.ts';

test('six waterfront lanterns share only two draw batches, preserving exact position, scale, and shared night material', () => {
  const evening = new LakeEveningDecor();
  const walk = new LakeBoardwalk(new THREE.MeshStandardMaterial(), evening.lanternMaterial, [
    [6.75, 0.29, -3.04, 0.78], [5.35, 0.29, -3.04],
  ]);
  const lamps = walk.group.getObjectByName('lake_lantern_batch');
  assert.ok(lamps instanceof THREE.Group);
  assert.equal(lamps.children.length, 2);
  const frames = lamps.getObjectByName('lake_lantern_frames');
  const glass = lamps.getObjectByName('lake_lantern_glass');
  assert.ok(frames instanceof THREE.InstancedMesh && glass instanceof THREE.InstancedMesh);
  assert.equal(frames.count, 6);
  assert.equal(glass.count, 6);
  assert.equal(glass.material, evening.lanternMaterial);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const expected = [[6.75, .29, -3.04, .78], [5.35, .29, -3.04, 1],
    ...LAKE_BOARDWALK_SPANS.filter(([a,b,entrance]) => !entrance && b-a >= 2)
      .map(([a]) => [PIER_WEST+.12,.315,a+.44,1])];
  expected.forEach(([x,y,z,s],i) => {
    frames.getMatrixAt(i, matrix);
    position.setFromMatrixPosition(matrix); scale.setFromMatrixScale(matrix);
    assert.ok(position.distanceTo(new THREE.Vector3(x,y,z)) < 1e-5);
    assert.ok(scale.distanceTo(new THREE.Vector3(s,s,s)) < 1e-5);
    glass.getMatrixAt(i, matrix);
    position.setFromMatrixPosition(matrix);
    assert.ok(position.distanceTo(new THREE.Vector3(x,y+1.36*s,z)) < 1e-5);
  });
  assert.equal(walk.interactables.length, LAKE_BENCHES.length);
  assert.equal(frames.castShadow, false);
  assert.equal(glass.castShadow, false);
  evening.update(.016,21);
  assert.ok(evening.lanternMaterial.emissiveIntensity > 1);
  disposeObject3D(walk.group);
  disposeObject3D(evening.points);
});

test('three moving fish use two draw batches with original rigid and tail transforms, no reallocation', () => {
  const material = new THREE.MeshBasicMaterial({transparent:true,opacity:.82,depthWrite:false});
  const group = new THREE.Group();
  const bodyGeo = buildFishBodyGeometry(.18,.32,.062,.028,[
    {t:0,top:.3,bottom:.3,width:.25},{t:.5,top:1,bottom:.8,width:1},{t:1,top:.2,bottom:.2,width:.2},
  ],8);
  group.add(new THREE.Mesh(bodyGeo,material));
  const pivot = new THREE.Group(); pivot.position.set(-.136,0,0);
  const fin = buildFanFinGeometry([[0,.02],[-.1,.05],[-.06,0],[-.1,-.05],[0,-.02]]);
  pivot.add(new THREE.Mesh(fin,material)); group.add(pivot);
  const pectoral = new THREE.Group(); pectoral.position.set(.035,-.008,.018); pectoral.rotation.y=.95;
  pectoral.add(new THREE.Mesh(fin,material)); group.add(pectoral);
  const batch = new LakeAmbientFishBatch({group,tailPivot:pivot},material,3);
  const body = batch.group.getObjectByName('lake_fish_bodies');
  const tail = batch.group.getObjectByName('lake_fish_tails');
  assert.ok(body instanceof THREE.InstancedMesh && tail instanceof THREE.InstancedMesh);
  assert.equal(batch.group.children.length,2);
  assert.equal(body.count,3); assert.equal(tail.count,3);
  assert.equal(body.castShadow,false); assert.equal(tail.castShadow,false);
  assert.equal(body.renderOrder,-1); assert.equal(tail.renderOrder,-1);
  const bodyBuffer = body.instanceMatrix, tailBuffer = tail.instanceMatrix;
  const actual = new THREE.Matrix4(), expected = new THREE.Matrix4();
  for(let i=0;i<3;i++){
    const x = 8+i*.4, z=-3+i*.5, yaw=.5+i*.2, tailYaw=-.2+i*.15;
    batch.setPose(i,x,.045,z,yaw,tailYaw);
    group.position.set(x,.045,z); group.rotation.y=yaw; group.scale.setScalar(.72+i*.12);
    pivot.rotation.y=tailYaw; group.updateMatrixWorld(true);
    body.getMatrixAt(i,actual); expected.copy(group.matrixWorld);
    actual.elements.forEach((v,k)=>assert.ok(Math.abs(v-expected.elements[k])<1e-6));
    tail.getMatrixAt(i,actual); expected.copy(pivot.matrixWorld);
    actual.elements.forEach((v,k)=>assert.ok(Math.abs(v-expected.elements[k])<1e-6));
  }
  batch.finishUpdate();
  assert.equal(body.instanceMatrix,bodyBuffer);
  assert.equal(tail.instanceMatrix,tailBuffer);
  assert.ok(bodyBuffer.version>0 && tailBuffer.version>0);
  batch.setPose(0,8.5,.045,-5,1,.3);
  batch.finishUpdate();
  assert.equal(body.instanceMatrix,bodyBuffer);
  assert.equal(tail.instanceMatrix,tailBuffer);
  disposeObject3D(batch.group);
});

import { splitLakeInstances, LakeLightPool, LakeGeometryVariants, activePointCount } from '../src/world/sideZone/lakeRenderPerf.ts';
import { LakeAnimatedParts, LakeRippleBatch } from '../src/world/sideZone/lakeEffectBatches.ts';
import { LakeCozyTerrain } from '../src/world/sideZone/lakeCozyTerrain.ts';
import { buildMapHorizon } from '../src/world/mapHorizon.ts';

test('sector batches retain each static instance transform, tint, shadow and triangle count', () => {
  const source = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial(),4);
  source.castShadow = true;
  source.receiveShadow = true;
  source.frustumCulled = false;
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  const signature = (m: THREE.InstancedMesh,i: number) => {
    m.getMatrixAt(i,matrix); m.getColorAt(i,color);
    return [...matrix.elements,color.r,color.g,color.b].join('/');
  };
  for (let i=0;i<4;i++) {
    source.setMatrixAt(i,matrix.makeTranslation(i*14,0,i*2));
    source.setColorAt(i,color.setHex(i%2 ? 0xffffff : 0xaacc99));
  }
  const before = [0,1,2,3].map(i=>signature(source,i)).sort();
  const batches = splitLakeInstances(source);
  assert.ok(batches.length>1);
  const after: string[]=[];
  for (const batch of batches) {
    assert.ok(batch.frustumCulled && batch.boundingSphere && batch.castShadow && batch.receiveShadow);
    for (let i=0;i<batch.count;i++) after.push(signature(batch,i));
  }
  assert.deepEqual(after.sort(),before);
  const group=new THREE.Group().add(...batches); disposeObject3D(group);
});

test('Hemat uses two persistent nearest lights, and restores original five in Standar', () => {
  const group=new THREE.Group();
  const pool=new LakeLightPool(group,[[0,2,0,12],[4,2,0,12],[8,2,0,12],[12,2,0,12],[16,2,0,12]]);
  pool.setIntensity(3);
  pool.setPreset('hemat');
  pool.update(15,0);
  const visible=()=>group.children.filter(o=>o.visible && o instanceof THREE.PointLight);
  assert.equal(visible().length,2);
  assert.deepEqual(visible().map(v=>v.position.x),[16,12]);
  pool.setPreset('standar');
  assert.deepEqual(visible().map(v=>v.position.x),[0,4,8,12,16]);
  for (const v of visible()) assert.equal((v as THREE.PointLight).intensity,3);
});

test('preset swaps geometry without mutating original and releases inactive variant', () => {
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(20,30,24,32),new THREE.MeshStandardMaterial());
  const full=mesh.geometry, low=new THREE.PlaneGeometry(20,30,16,24);
  const variants=new LakeGeometryVariants();
  variants.add(mesh,low);
  variants.setPreset('hemat');
  assert.equal(mesh.geometry,low);
  assert.equal(low.index!.count,full.index!.count/2);
  variants.setPreset('tinggi');
  assert.equal(mesh.geometry,full);
  let disposed=0; low.addEventListener('dispose',()=>disposed++);
  variants.disposeInactive();
  assert.equal(disposed,1);
  disposeObject3D(mesh);
});

test('one dynamic draw batch keeps independently animated transforms and visible counts', () => {
  const g=new THREE.SphereGeometry(.03,6,5),m=new THREE.MeshBasicMaterial();
  const batch=new LakeAnimatedParts(g,m,3);
  const parts=[new THREE.Object3D(),new THREE.Object3D(),new THREE.Object3D()];
  parts[0].position.set(1,2,3);parts[1].visible=false;parts[2].position.set(9,8,7);
  batch.sync(parts);
  assert.equal(batch.mesh.count,2);
  const matrix=new THREE.Matrix4(), p=new THREE.Vector3();
  batch.mesh.getMatrixAt(1,matrix);p.setFromMatrixPosition(matrix);
  assert.deepEqual(p.toArray(),[9,8,7]);
  batch.hide();assert.equal(batch.mesh.count,0);
  disposeObject3D(batch.mesh);
});

test('independent ripple opacity is preserved in a single vertex-alpha batch', () => {
  const ripple=new LakeRippleBatch(4,.16,.22,14,3);
  ripple.setRing(0,1,.1,2,1,.25);
  ripple.setRing(1,3,.1,4,2,.75);
  ripple.finish();
  const color=ripple.mesh.geometry.getAttribute('color');
  const perRing=color.count/4;
  assert.equal(color.getW(0),.25);assert.equal(color.getW(perRing),.75);
  assert.equal(ripple.mesh.material.vertexColors,true);
  assert.equal(ripple.mesh.geometry.index!.count/3,4*28);
  disposeObject3D(ripple.mesh);
});

test('lake and garden horizon stay within combined triangle budget and cull distant sectors', () => {
  const scene=new THREE.Scene();
  const terrain=new LakeCozyTerrain();
  scene.add(terrain.group);buildMapHorizon(scene,'garden');
  scene.updateMatrixWorld(true);
  const camera=new THREE.PerspectiveCamera(50,844/390,.1,100);
  camera.position.set(7,5,5);camera.lookAt(9,.3,-2);camera.updateMatrixWorld();
  const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  let all=0, visible=0, meshes=0, visibleMeshes=0;
  scene.traverse(obj=>{
    if (!(obj instanceof THREE.Mesh)) return;
    const triangles=(obj.geometry.index?.count ?? obj.geometry.getAttribute('position').count)/3;
    all+=triangles;meshes++;
    if(frustum.intersectsObject(obj)){
      // Scene callbacks trim contiguous off-screen ranges just before drawing.
      Reflect.apply(obj.onBeforeRender,obj,[null,scene,camera,obj.geometry,obj.material,null]);
      const range=obj.geometry.drawRange;
      visible+=Math.min(triangles,range.count/3);
      visibleMeshes++;
      Reflect.apply(obj.onAfterRender,obj,[null,scene,camera,obj.geometry,obj.material,null]);
    }
  });
  assert.ok(all<18_000,`total static triangles: ${all}`);
  assert.ok(visible<all*.8,`visible ${visible} / ${all}`);
  assert.ok(visibleMeshes<meshes);
  disposeObject3D(scene);
});

test('particle CPU work is capped to the GPU draw range, not allocated capacity', () => {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(300),3));
  const points=new THREE.Points(geometry,new THREE.PointsMaterial());
  assert.equal(activePointCount(points),100);
  geometry.setDrawRange(0,35);
  assert.equal(activePointCount(points),35);
  disposeObject3D(points);
});
