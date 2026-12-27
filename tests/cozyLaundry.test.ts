import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { buildDedicatedLaundryBuilding } from '../src/world/laundryBuildingBuilder.ts';
import { createEmptyLaundryRealismRefs } from '../src/world/laundryRealismEnhancements.ts';
import { stepLaundryAnimation } from '../src/world/sideBusinessAnimSystem.ts';
import {
  buildSideBusinessShell, buildSideBusinessProps, buildSideBusinessSign, type SideBusinessHost,
} from '../src/world/sideBusinessBuilder.ts';

function shop(premium: boolean) {
  const root = new THREE.Group();
  const g = new THREE.Group();
  root.add(g);
  const host: SideBusinessHost = {
    interactables: [], sideBusinessGroup: root, laundryCustomersGroup: new THREE.Group(),
    laundryMachines: [], laundryRealismRefs: createEmptyLaundryRealismRefs(),
    laundryBackWall: null, laundryRightWall: null, laundryLeftWallGroup: null,
    laundryDoorPivot: null, laundryRoofGroup: null,
    mat: (color, roughness = 0.8, map) => new THREE.MeshStandardMaterial({ color, roughness, map: map ?? null }),
    addBox(w, h, d, x, y, z, material, parent = root, cast = true, receive = true) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      box.position.set(x, y, z);
      box.castShadow = cast && Math.max(w, h, d) >= 1.5;
      box.receiveShadow = receive;
      parent.add(box);
      return box;
    },
  };
  const prev = globalThis.document;
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
  Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => ctx }) } });
  try {
    if (premium) buildDedicatedLaundryBuilding(host, g, 'KosKita', true);
    else {
      buildSideBusinessShell(host, 'laundry', g, true, false, 0x0284c7);
      buildSideBusinessProps(host, 'laundry', g, false);
      buildSideBusinessSign(host, 'laundry', g, 0x0284c7, 'LAUNDRY KILOAN', true, false);
    }
  } finally {
    Object.assign(globalThis, { document: prev });
  }
  root.updateMatrixWorld();
  return host;
}

for (const premium of [false, true]) {
  test(`Laundry ${premium ? 'premium' : 'reguler'} menjaga akses, mesin, animasi dan anggaran render`, () => {
    const host = shop(premium);
    const door = host.laundryDoorPivot!;
    const root = host.sideBusinessGroup;
    assert.deepEqual(door.position.toArray(), premium ? [-2.52, 0.14, 3.65] : [-2.5, 0.14, -0.13]);
    const origin = premium ? new THREE.Vector3(-1.65, 1.1, 5) : new THREE.Vector3(-4, 1.1, 0.42);
    const direction = premium ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(1, 0, 0);
    const ray = new THREE.Raycaster(origin, direction, 0, 1.8);
    ray.camera = new THREE.PerspectiveCamera();
    assert.ok(ray.intersectObject(door).length);
    door.rotation.y = Math.PI * 0.52;
    root.updateMatrixWorld();
    assert.equal(ray.intersectObject(root).length, 0);
    assert.equal(host.interactables.length, 7);
    const machines = host.laundryMachines;
    assert.deepEqual(machines.map(m => m.baseX), premium ? [-0.65, 0.45, 1.55] : [-0.88, 0, 0.88]);
    for (const [i, m] of machines.entries()) {
      assert.ok(host.interactables.includes(m.group));
      assert.equal(m.group.userData.interactable.laundryIndex, i);
      assert.equal(m.group.position.z, premium ? -3.18 : -0.92);
      assert.equal((m.group.children[0] as THREE.Mesh).geometry, (machines[0].group.children[0] as THREE.Mesh).geometry);
    }
    let draws = 0, triangles = 0;
    root.traverseVisible(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const geo = o.geometry;
      draws += Array.isArray(o.material) ? geo.groups.length : 1;
      triangles += (geo.index?.count ?? geo.attributes.position.count) / 3 * (o instanceof THREE.InstancedMesh ? o.count : 1);
    });
    assert.ok(draws < (premium ? 290 : 100), String(draws));
    assert.ok(triangles < (premium ? 9500 : 3200), String(triangles));
    host.laundryRoofGroup!.visible = false;
    const active = new Set<THREE.Object3D>();
    root.traverseVisible(o => active.add(o));
    assert.ok(host.interactables.every(o => active.has(o)));
    stepLaundryAnimation({ ...host, laundryCustomerVisuals: new Map(), departingLaundryCustomers: [] } as any,
      0.1, 1, { sideBusiness: 'laundry', timeOfDay: 11,
        laundry: { machines: ['washing', 'drying', 'idle'].map(status => ({ status })), customers: [] } } as any);
    assert.ok(machines[0].drumSpinGroup.rotation.z > 0 && machines[0].waterDisc.visible);
    assert.ok(machines[1].dryerSpinGroup.rotation.z < 0 && machines[1].dryerGlowDisc.visible);
    assert.equal(machines[2].drumSpinGroup.rotation.z, 0);
    assert.notEqual(machines[0].ledMat, machines[2].ledMat);
  });
}
