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
