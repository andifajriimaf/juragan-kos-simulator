import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import * as THREE from 'three';
import { buildOjolScooterMesh, disposeOjolScooterTextures } from '../src/world/ojolScooterMesh.ts';
import {
  createDetailedBroomMesh, createDetailedCoffeeMugMesh, createDetailedKresekMesh,
  createDetailedParcelMesh, createDetailedWateringCanMesh, createPalmUmbrellaMesh,
  disposeHandPropTextures,
} from '../src/world/handPropMeshes.ts';

function stubCanvas(t: TestContext) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: { createElement: () => ({ getContext: () => null }) },
  });
  t.after(() => {
    disposeOjolScooterTextures();
    disposeHandPropTextures();
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else Reflect.deleteProperty(globalThis, 'document');
  });
}

const mat = (color: number, roughness = 1) => new THREE.MeshStandardMaterial({ color, roughness });

// Geometry groups before shadow and transparent double-sided passes.
function checkBudget(root: THREE.Group, maxGroups: number, maxTriangles: number) {
  let groups = 0, triangles = 0;
  root.traverseVisible(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const geo = mesh.geometry;
    groups += Array.isArray(mesh.material) ? geo.groups.length : 1;
    triangles += (geo.index?.count ?? geo.getAttribute('position').count) / 3;
  });
  assert.ok(groups > 0 && groups <= maxGroups, String(groups));
  assert.ok(triangles > 0 && triangles <= maxTriangles, String(triangles));
}

test('ojol retains separate wheel and lid pivots, shared wheel geometry and printed bag faces', t => {
  stubCanvas(t);
  const { group, wheels, bagLid } = buildOjolScooterMesh(mat);
  checkBudget(group, 32, 3800);
  const [front, rear] = wheels;
  assert.deepEqual(front.position.toArray(), [0, 0.26, 0.61]);
  assert.deepEqual(rear.position.toArray(), [0, 0.26, -0.57]);
  assert.deepEqual(bagLid.position.toArray(), [0, 1.13, -0.865]);
  assert.equal(bagLid.parent, group);
  assert.equal(group.children.filter(c => c.name === '__contactShadow').length, 1);
  assert.ok(front.children.length > 0 && bagLid.children.length > 0);
  for (const [i, a] of front.children.entries()) {
    const b = rear.children[i];
    assert.ok(a instanceof THREE.Mesh && b instanceof THREE.Mesh);
    assert.equal(a.geometry, b.geometry);
  }
  const bag = group.children.find(c => c instanceof THREE.Mesh && Array.isArray(c.material));
  assert.ok(bag instanceof THREE.Mesh);
  assert.equal(bag.geometry.groups[0].count, 24);
  const closed = new THREE.Box3().setFromObject(bagLid, true);
  const rearRotation = rear.rotation.clone();
  front.rotation.x = 1;
  bagLid.rotation.x = -1;
  assert.ok(rear.rotation.equals(rearRotation));
  assert.ok(new THREE.Box3().setFromObject(bagLid, true).max.y > closed.max.y + 0.2);
});

test('compact Kos umbrella matches the reference grip and silhouette as it unfolds', t => {
  stubCanvas(t);
  const ref = createPalmUmbrellaMesh(0x5588cc);
  const kos = createPalmUmbrellaMesh(0x5588cc, 'kos');
  checkBudget(kos.group, 6, 1550);
  assert.equal(kos.canopyMat.bumpMap, ref.canopyMat.bumpMap);
  for (const lift of [0, 0.84, 1, 0]) {
    ref.setLift(lift);
    kos.setLift(lift);
    const a = new THREE.Box3().setFromObject(ref.group, true);
    const b = new THREE.Box3().setFromObject(kos.group, true);
    assert.ok(a.min.distanceTo(b.min) < 0.015 && a.max.distanceTo(b.max) < 0.015);
  }
});

test('hand props keep compact geometry at both parcel sizes', t => {
  stubCanvas(t);
  checkBudget(createDetailedKresekMesh(mat), 5, 460);
  checkBudget(createDetailedWateringCanMesh(mat), 5, 550);
  checkBudget(createDetailedBroomMesh(mat), 5, 300);
  checkBudget(createDetailedCoffeeMugMesh(mat), 3, 380);
  for (const [w, h, d] of [[0.32, 0.22, 0.26], [0.34, 0.24, 0.28]]) {
    const parcel = createDetailedParcelMesh(mat, w, h, d);
    checkBudget(parcel, 4, 34);
    const size = new THREE.Box3().setFromObject(parcel, true).getSize(new THREE.Vector3());
    assert.ok(size.distanceTo(new THREE.Vector3(w, h, d)) < 0.01);
  }
});
