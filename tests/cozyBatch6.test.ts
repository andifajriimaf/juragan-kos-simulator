import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CozyTenantKit } from '../src/world/cozyTenantKit.ts';
import { KosTreeBatches } from '../src/world/kosTreeBatches.ts';
import { createPalmUmbrellaMesh, disposeHandPropTextures } from '../src/world/handPropMeshes.ts';

function stubCanvas(t: TestContext) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const ctx = new Proxy({ createLinearGradient: () => ({ addColorStop() {} }) }, {
    get: (obj, key) => Reflect.get(obj, key) ?? (() => undefined),
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: { createElement: () => ({ getContext: () => ctx }) },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else Reflect.deleteProperty(globalThis, 'document');
  });
}

function budget(root: THREE.Group) {
  let calls = 0, triangles = 0;
  root.traverseVisible(o => {
    if (!(o instanceof THREE.Mesh)) return;
    assert.ok(!Array.isArray(o.material));
    calls++;
    triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
  });
  return { calls, triangles };
}

test('street umbrella keeps the grip and folding crown within the original outline', t => {
  stubCanvas(t);
  t.after(disposeHandPropTextures);
  const old = createPalmUmbrellaMesh(0x79c6a4);
  const street = createPalmUmbrellaMesh(0x79c6a4, 'street');
  assert.equal(budget(street.group).calls, 6);
  assert.ok(budget(street.group).triangles < 1600);
  assert.equal(street.canopyMat.bumpMap, old.canopyMat.bumpMap);
  for (const lift of [0, 0.85, 1, 0]) {
    old.setLift(lift);
    street.setLift(lift);
    const a = new THREE.Box3().setFromObject(old.group, true);
    const b = new THREE.Box3().setFromObject(street.group, true);
    assert.ok(a.min.distanceTo(b.min) < 0.015 && a.max.distanceTo(b.max) < 0.015);
  }
});

test('bathroom purchases and desk are independent per room and share GPU resources', t => {
  stubCanvas(t);
  const kit = new CozyTenantKit();
  const bath = new THREE.Group();
  for (const id of ['kloset', 'shower', 'wastafel', 'meja_bagus'] as const) {
    const a = kit.fixture(id), b = kit.fixture(id);
    assert.notEqual(a, b);
    a.visible = false;
    assert.ok(b.visible);
    for (const [i, mesh] of a.children.entries()) {
      const other = b.children[i];
      assert.ok(mesh instanceof THREE.Mesh && other instanceof THREE.Mesh);
      assert.equal(mesh.geometry, other.geometry);
      assert.equal(mesh.material, other.material);
      assert.ok(!mesh.castShadow);
    }
    if (id === 'meja_bagus') {
      assert.equal(budget(b).calls, 3);
      assert.ok(budget(b).triangles < 676);
    } else bath.add(b);
  }
  assert.equal(budget(bath).calls, 8);
  assert.ok(budget(bath).triangles <= 856);
  let glass = 0;
  bath.traverseVisible(obj => {
    if (obj instanceof THREE.Mesh && obj.material.transparent) {
      glass++;
      assert.ok(!obj.material.depthWrite);
    }
  });
  assert.equal(glass, 1);
});

test('replacing seasonal batches preserves materials, wind, culling and permanent trees', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 50);
  const batches = new KosTreeBatches(scene);
  const geo = new THREE.BoxGeometry();
  const leaf = new THREE.MeshStandardMaterial({ name: 'flowers' });
  const tree = new THREE.Group().add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: 'cozy_bark' })));
  scene.add(tree);
  batches.add([tree]);
  let disposed = 0;
  geo.addEventListener('dispose', () => disposed++);
  leaf.addEventListener('dispose', () => disposed++);
  for (let i = 0; i < 4; i++) {
    const plants = [-3, -6, 4].map(z => {
      const mount = new THREE.Group().add(new THREE.Mesh(geo, leaf));
      mount.position.z = z;
      scene.add(mount);
      return mount;
    });
    const release = batches.addSeasonal(plants);
    assert.ok(release);
    const mesh = scene.getObjectByName('kos-flora-flowers');
    assert.ok(mesh instanceof THREE.InstancedMesh);
    let released = 0;
    mesh.addEventListener('dispose', () => released++);
    plants[0].children[0].rotation.z = 0.1;
    scene.updateMatrixWorld();
    batches.sync(camera, false);
    assert.equal(mesh.material, leaf);
    assert.equal(mesh.count, 2);
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(0, matrix);
    assert.ok(Math.abs(matrix.elements[1] - Math.sin(0.1)) < 1e-6);
    release();
    assert.equal(released, 1);
    assert.equal(disposed, 0);
    assert.ok(plants.every(p => p.visible));
    scene.remove(...plants);
    assert.ok(!scene.getObjectByName('kos-flora-flowers'));
    assert.ok(scene.getObjectByName('kos-tree-cozy_bark'));
  }
  batches.dispose();
});
