import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { behindRoomPanel, installTenantVisibility } from '../src/world/tenantVisibility.ts';
import { batchBuildingBoxes, refreshBoxBatch } from '../src/world/buildingBoxBatch.ts';
import { GardenPlotBuilder } from '../src/world/sideZone/gardenPlotBuilder.ts';
import { normalizeGardenField } from '../src/game/sideZone/gardenField.ts';
import { KosInstancePass } from '../src/world/kosInstancePass.ts';

function roomFixture() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 2, 0.35, 145);
  const material = new THREE.MeshLambertMaterial();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.04,3,5), material);
  const other = wall.clone();
  other.position.x = -4;
  scene.add(wall,other);
  const body = new THREE.Box3(new THREE.Vector3(-2,-1,-.5),new THREE.Vector3(-1,1,.5));
  camera.position.x = 10;
  camera.lookAt(0,0,0);
  camera.updateMatrixWorld();
  scene.updateMatrixWorld();
  return {scene,camera,wall,other,body, hidden: () => behindRoomPanel(wall,camera,body)};
}

test('only a full opaque wall on the camera side can hide an entire pose', () => {
  const {scene, camera, wall, body, hidden} = roomFixture();
  assert.ok(hidden());
  wall.material.opacity = .5;
  assert.ok(!hidden());
  wall.material.opacity = 1;
  wall.material.transparent = true;
  assert.ok(!hidden());
  wall.material.transparent = false;
  body.max.z = 4;
  assert.ok(!hidden());
  body.max.z = 0.1;
  wall.visible = false;
  assert.ok(!hidden());
  wall.visible = true;
  camera.position.x = 0.1;
  camera.updateMatrixWorld();
  assert.ok(!hidden(), 'near plane cuts through the panel');
  camera.position.x = 10;
  camera.updateMatrixWorld();
  batchBuildingBoxes(scene);
  scene.updateMatrixWorld();
  assert.ok(hidden(), 'opaque batch is drawn instead of its source');
  wall.visible = false;
  refreshBoxBatch(wall);
  assert.ok(!hidden(), 'cutaway wall');
});

test('tenant visibility omits the whole color draw, respects an opening door and leaves shadows alone', () => {
  const {scene, camera, wall, other} = roomFixture();
  const group = new THREE.Group();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute([-1,-.5,0, -2,.5,0, -1,0,0],3));
  geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Uint16Array(12),4));
  geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0],4));
  geo.setDrawRange(0,3);
  const mesh = new THREE.SkinnedMesh(geo);
  const bone = new THREE.Bone();
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]));
  mesh.castShadow = true;
  group.add(mesh);
  scene.add(group);
  const room = { leftWallMesh: other, rightWallMesh: wall, frontWallGroup: new THREE.Group(),
    interiorCulled: true, door: {currentAngle: 0} };
  const pass = new KosInstancePass(scene, [group, wall, other]);
  installTenantVisibility(group, room, pass.tenantView);
  group.position.z = -6;
  wall.position.z = -6;
  camera.position.z = -6;
  camera.updateMatrixWorld();
  scene.updateMatrixWorld();
  const color = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const light = color.clone();
  light.planes[0].constant += 1;
  const draw = () => {
    Reflect.apply(scene.onBeforeRender, scene, [{ shadowMap: { enabled: true, needsUpdate: true } }, scene, camera]);
    const visible = mesh.intersectsFrustum(color);
    assert.ok(mesh.intersectsFrustum(light), 'shadow view keeps the caster');
    Reflect.apply(scene.onAfterRender, scene, []);
    assert.ok(mesh.intersectsFrustum(color), 'no active render');
    assert.equal(geo.drawRange.count, 3);
    assert.ok(mesh.castShadow && mesh.visible && group.visible);
    return visible;
  };
  assert.equal(draw(), false);
  room.door.currentAngle = -0.1;
  assert.equal(draw(), true);
  room.door.currentAngle = 0;
  room.frontWallGroup.visible = false;
  assert.equal(draw(), true);
  room.frontWallGroup.visible = true;
  bone.position.y = 3;
  scene.updateMatrixWorld();
  assert.equal(draw(), true);
  pass.dispose();
});

test('expanded garden keeps soil colors, interaction indices and all instances after a turn', () => {
  const scene = new THREE.Scene();
  const garden = new GardenPlotBuilder(scene);
  scene.add(garden.group);
  const camera = new THREE.PerspectiveCamera(50, 2, .35, 180);
  const state = normalizeGardenField({fieldLevel: 5, plots: [], totalHarvested: 160});
  for (const p of state.plots) {
    p.tilled = true;
    p.crop = 'kangkung';
    p.growthDays = 25;
  }
  garden.syncState(state);
  const soil = garden.group.children.find(o => o instanceof THREE.InstancedMesh && !!o.instanceColor);
  assert.ok(soil instanceof THREE.InstancedMesh);
  assert.equal(soil.count, 50);
  garden.setWateringWetness(45, .82);
  const color = new THREE.Color();
  soil.getColorAt(45, color);
  const matrices = soil.instanceMatrix.array.slice();
  const aim = (x: number) => {
    camera.position.set(8, 4, -4);
    camera.lookAt(x,0,-4);
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    garden.prepareView(camera, false);
    return scene.children.filter(m => m instanceof THREE.InstancedMesh && m.visible);
  };
  assert.equal(aim(20).length, 0);
  assert.ok(garden.interactables[45].visible);
  garden.restoreView();
  assert.ok(soil.visible);
  assert.ok(aim(-4).length >= 2);
  garden.restoreView();
  const after = new THREE.Color();
  soil.getColorAt(45, after);
  assert.deepEqual(after, color);
  assert.deepEqual(soil.instanceMatrix.array, matrices);
  assert.equal(garden.interactables[45].userData.interactable.gardenPlotIndex, 45);
  garden.dispose();
  assert.equal(scene.children.length, 0);
});

test('static cube batches stay independent on shadow frames and restore original objects', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 2, .1, 100);
  const geometry = new THREE.BoxGeometry();
  const material = new THREE.MeshStandardMaterial();
  const sources = [-1,0,1].map(x => {
    const box = new THREE.InstancedMesh(geometry, material, 1);
    box.userData.fixedBoxes = box.castShadow = true;
    box.setMatrixAt(0,new THREE.Matrix4().makeTranslation(x,0,-6));
    scene.add(box);
    return box;
  });
  const pass = new KosInstancePass(scene, []);
  const shadowMap = {enabled:true,autoUpdate:false,needsUpdate:false};
  const render = () => {
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    Reflect.apply(scene.onBeforeRender,scene,[{shadowMap},scene,camera]);
    const visible = scene.children.filter(x=>x.visible);
    Reflect.apply(scene.onAfterRender,scene,[]);
    assert.ok(sources.every(source=>source.visible));
    return visible;
  };
  assert.equal(render().length, 1);
  shadowMap.needsUpdate = true;
  assert.deepEqual(render(), sources);
  shadowMap.needsUpdate = false;
  sources[0].position.x = 1;
  sources[1].position.x = 0.5;
  assert.deepEqual(render(), sources);
  pass.dispose();
  assert.deepEqual(scene.children, sources);
});
