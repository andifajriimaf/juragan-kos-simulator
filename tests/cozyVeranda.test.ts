import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { balconyGarden, cozyStairs, porchPlanters, porchPosts, walnutCanopy } from '../src/world/cozyVeranda.ts';

test('static porch assemblies stay in their mesh and triangle budgets', () => {
  const samples = [
    [porchPosts(false), 264], [porchPosts(true), 240], [balconyGarden(false), 510],
    [balconyGarden(true), 800], [walnutCanopy(), 270],
  ] as const;
  for (const [mesh, limit] of samples) {
    assert.equal(mesh.children.length, 0);
    assert.equal(mesh.geometry.groups.length, 0);
    assert.ok(mesh.geometry.index && mesh.geometry.index.count / 3 <= limit, mesh.name);
    const box = new THREE.Box3().setFromObject(mesh);
    assert.ok(box.min.x <= -6 && box.max.x >= 6, mesh.name);
  }
});

test('one stair body and one emissive strip follow all 11 walkable treads', () => {
  const lamp = new THREE.MeshStandardMaterial();
  const stairs = cozyStairs(lamp);
  assert.equal(stairs.children.length, 1);
  const lights = stairs.children[0];
  assert.ok(lights instanceof THREE.Mesh);
  assert.equal(lights.material, lamp);
  assert.equal(lights.geometry.index.count, 11 * 6);
  stairs.updateMatrixWorld(true);
  for (let i = 0; i <= 10; i++) {
    const y = 0.29 + i * 0.295;
    const z = 1.5 - i * 0.28;
    const ray = new THREE.Raycaster(new THREE.Vector3(-6.82, 5, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(stairs, false)[0];
    assert.ok(hit && Math.abs(hit.point.y - y) < 1e-5);
  }
});

test('porch pots stay beside the pillars in one static mesh per pair', () => {
  for (const vip of [false, true]) {
    const pots = porchPlanters(vip);
    assert.equal(pots.children.length, 0);
    assert.equal(pots.geometry.groups.length, 0);
    assert.ok(pots.geometry.index && pots.geometry.index.count / 3 <= 300);
    const positions = pots.geometry.getAttribute('position');
    const sides = new Set<number>();
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      assert.ok(Math.abs(Math.abs(x) - 2) < 0.5);
      sides.add(Math.sign(x));
    }
    assert.equal(sides.size, 2);
  }
});
