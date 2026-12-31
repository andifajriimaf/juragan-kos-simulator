import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { KosScene } from '../src/world/kosScene.ts';
import { KosInstancePass } from '../src/world/kosInstancePass.ts';
import { KosShadowVolume } from '../src/world/kosShadowVolume.ts';
import { RoomSight, seatedViews } from '../src/world/roomSight.ts';
import { cozyKoi } from '../src/world/cozyPondParts.ts';

function fixture() {
  const scene = new KosScene(), player = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  const sun = new THREE.DirectionalLight();
  sun.position.set(0, 20, 0);
  sun.castShadow = true;
  scene.add(sun, player);
  const volume = new KosShadowVolume(sun, scene, player);
  const begin = (refresh = false) => {
    const shadowMap = { type: THREE.PCFShadowMap, enabled: true, needsUpdate: refresh, autoUpdate: false };
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    Reflect.apply(scene.onBeforeRender, scene, [{ shadowMap }, scene, camera]);
  };
  const end = () => Reflect.apply(scene.onAfterRender, scene, []);
  return { scene, camera, volume, begin, end };
}

test('baked trim preserves the original indices across cuts, edits, material swaps and disposal', () => {
  const { scene, begin, end } = fixture();
  const material = new THREE.MeshStandardMaterial();
  const parts = [-1, 0, 1].map(x => {
    const g = new THREE.BufferGeometry().copy(new THREE.BoxGeometry().translate(x, 0, -5));
    const mesh = new THREE.Mesh(g, material);
    scene.add(mesh);
    return mesh;
  });
  const pass = new KosInstancePass(scene, []);
  const draw = scene.getObjectByName('kos-visible-details');
  assert.ok(draw instanceof THREE.Mesh && draw.geometry.index);
  const index = draw.geometry.index;
  begin();
  assert.equal(draw.geometry.drawRange.count, 108);
  const original = Array.from(index.array);
  end();
  parts[1].visible = false;
  begin();
  assert.equal(draw.geometry.drawRange.count, 72);
  assert.deepEqual(Array.from(index.array).slice(0, 72), [...original.slice(0, 36), ...original.slice(72)]);
  end();
  assert.equal(parts[1].visible, false);
  parts[1].visible = true;
  begin();
  assert.deepEqual(Array.from(index.array), original);
  const version = index.version;
  end();
  begin();
  assert.equal(index.version, version);
  end();
  parts[0].geometry.attributes.position.needsUpdate = true;
  parts[1].material = material.clone();
  parts[2].position.x = 0.5;
  begin();
  assert.ok(!draw.visible && parts.every(part => part.visible));
  pass.dispose();
  assert.ok(!draw.parent && parts.every(part => part.parent === scene));
});

test('room status changes and independent blinking never inherit a neighbour’s light', () => {
  const { scene, begin, end } = fixture();
  const lights = [-1, 0, 1].map(x => {
    const m = new THREE.MeshStandardMaterial({ emissive: 0x16a34a });
    m.userData.kosStatusLamp = true;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.072, 6, 4), m);
    lamp.position.set(x, 0, -4);
    scene.add(lamp);
    return lamp;
  });
  const pass = new KosInstancePass(scene, []);
  const draw = scene.getObjectByName('kos-repeated-parts');
  assert.ok(draw instanceof THREE.InstancedMesh);
  begin();
  assert.equal(draw.count, 3);
  end();
  lights[2].material.emissiveIntensity = 0.4;
  begin();
  assert.equal(draw.count, 2);
  assert.ok(lights[2].visible);
  end();
  lights[1].material.emissive.setHex(0xff0000);
  begin();
  assert.ok(!draw.visible && lights.every(light => light.visible));
  pass.dispose();
});

test('moving scenery retains colors and full shadow sources while camera or parent moves', () => {
  const { scene, camera, begin, end } = fixture();
  const row = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 2);
  row.name = 'kos-porch-trim';
  row.castShadow = true;
  row.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, -5));
  row.setMatrixAt(1, new THREE.Matrix4().makeTranslation(12, 0, -5));
  row.setColorAt(0, new THREE.Color(0xff0000));
  row.setColorAt(1, new THREE.Color(0x00ff00));
  scene.add(row);
  const pass = new KosInstancePass(scene, []);
  const draw = scene.getObjectByName('visible-kos-porch-trim');
  assert.ok(draw instanceof THREE.InstancedMesh);
  const color = new THREE.Color();
  for (const [cameraX, rowX, expected] of [[0, 0, 0xff0000], [12, 0, 0x00ff00], [12, 12, 0xff0000]]) {
    camera.position.x = cameraX;
    row.position.x = rowX;
    begin();
    assert.ok(draw.visible && !row.visible && draw.count === 1);
    draw.getColorAt(0, color);
    assert.equal(color.getHex(), expected);
    end();
  }
  begin(true);
  assert.ok(!draw.visible && row.visible && row.count === 2);
  pass.dispose();
});

test('resident contacts and phones follow each rig and release independent hidden or departed actors', () => {
  const { scene, volume, begin, end } = fixture();
  const geo = new THREE.BoxGeometry(0.1, 0.15, 0.02);
  const casing = new THREE.MeshStandardMaterial();
  const decal = new THREE.PlaneGeometry();
  const shade = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const rooms = [0, 1, 2].map(i => {
    const group = new THREE.Group();
    group.position.set(i - 1, 0, -4 - i);
    scene.add(group);
    const shadow = new THREE.Mesh(decal, shade);
    shadow.name = '__contactShadow';
    shadow.renderOrder = 1;
    const phone = new THREE.Group();
    phone.name = 'tenant_phone_prop';
    const screen = new THREE.MeshStandardMaterial({ emissive: 0x0ea5e9 });
    screen.userData.tenantScreen = true;
    phone.add(new THREE.Mesh(geo, casing), new THREE.Mesh(geo, screen));
    group.add(shadow, phone);
    const front = new THREE.Group();
    front.visible = false;
    const panel = new THREE.InstancedMesh(geo, casing, 1);
    const sight = new RoomSight(front, panel, panel, new THREE.Group(), new THREE.Mesh());
    sight.phone = phone;
    seatedViews.set(group, sight);
    return { tenantRig: { group }, shadow, phone, screen };
  });
  const pass = new KosInstancePass(scene, rooms.map(r => r.tenantRig.group), volume, rooms);
  const contacts = scene.getObjectByName('kos-resident-contacts');
  const screens = scene.getObjectByName('kos-resident-screens');
  assert.ok(contacts instanceof THREE.InstancedMesh && screens instanceof THREE.InstancedMesh);
  begin();
  assert.equal(screens.count, 3);
  assert.equal(contacts.count, 3);
  assert.ok(rooms.every(r => r.tenantRig.group.visible && !r.shadow.visible));
  const matrix = new THREE.Matrix4();
  contacts.getMatrixAt(0, matrix);
  assert.equal(matrix.elements[14], -6);
  end();
  rooms[2].screen.emissiveIntensity = 0;
  rooms[1].tenantRig.group.position.z = -7;
  begin();
  assert.equal(screens.count, 2);
  assert.ok(rooms[2].phone.children[1].visible);
  contacts.getMatrixAt(0, matrix);
  assert.equal(matrix.elements[14], -7);
  end();
  rooms[0].tenantRig.group.removeFromParent();
  rooms[1].tenantRig.group.visible = false;
  begin();
  assert.ok(!contacts.visible && !screens.visible && rooms[2].shadow.visible);
  pass.dispose();
  assert.ok(!contacts.parent && !screens.parent && !rooms[1].tenantRig.group.visible);
  assert.ok(rooms.every(r => r.shadow.visible && r.phone.children.every(c => c.visible)));
});

test('koi tails can share a draw without combining different body patterns or freezing pivots', () => {
  const { scene, begin, end } = fixture();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true });
  const a = cozyKoi(0, material), b = cozyKoi(2, material);
  a.group.position.set(-1, 0, -5);
  b.group.position.set(1, 0, -5);
  scene.add(a.group, b.group);
  const pass = new KosInstancePass(scene, []);
  begin();
  const draw = scene.getObjectByName('kos-repeated-parts');
  assert.ok(draw instanceof THREE.InstancedMesh && draw.visible && draw.count === 2);
  assert.ok(a.group.children[0].visible && b.group.children[0].visible);
  const revision = draw.instanceMatrix.version;
  end();
  b.tailPivot.rotation.y = 0.55;
  begin();
  assert.ok(draw.instanceMatrix.version > revision);
  pass.dispose();
  assert.ok(a.tailPivot.children[0].visible && b.tailPivot.children[0].visible);
});
