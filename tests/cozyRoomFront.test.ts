import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CozyRoomFront } from '../src/world/cozyRoomFront.ts';

test('regular and VIP fronts share static buffers, keep room numbers and pivot independently', (t) => {
  const labels: string[] = [];
  const ctx = {
    scale() {}, fillRect() {}, beginPath() {}, fill() {}, roundRect() {}, moveTo() {},
    lineTo() {}, save() {}, restore() {}, translate() {},
    fillText(text: string) { labels.push(text); },
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: { createElement: () => ({ getContext: () => ctx }) },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else Reflect.deleteProperty(globalThis, 'document');
  });
  const kit = new CozyRoomFront();
  const glow: THREE.MeshStandardMaterial[] = [];
  const wall = new THREE.MeshStandardMaterial();
  for (const vip of [false, true]) {
    const a = kit.build(vip, vip ? 301 : 101, wall, glow);
    const b = kit.build(vip, vip ? 401 : 201, wall, glow);
    const trim = a.fixed[1].geometry;
    const uv = a.fixed[0].geometry.getAttribute('uv');
    const paintedUV = uv.array.slice();
    const paintedRange = { ...trim.drawRange };
    kit.syncPaint(false);
    assert.equal(trim, b.fixed[1].geometry);
    if (!vip) {
      assert.ok(trim.drawRange.start > 0);
      assert.notDeepEqual(uv.array, paintedUV);
      assert.ok(trim.drawRange.start + trim.drawRange.count === trim.index?.count);
    } else {
      assert.deepEqual(trim.drawRange, paintedRange);
    }
    kit.syncPaint(true);
    assert.deepEqual(trim.drawRange, paintedRange);
    assert.deepEqual(uv.array, paintedUV);
    assert.equal(a.panel.geometry, b.panel.geometry);
    assert.equal(a.slippers.geometry, b.slippers.geometry);
    const hinge = new THREE.Group();
    hinge.add(a.panel);
    const ray = new THREE.Raycaster(new THREE.Vector3(0.52, 1.06, 1), new THREE.Vector3(0, 0, -1));
    hinge.updateMatrixWorld(true);
    assert.ok(ray.intersectObject(a.panel).length > 0);
    hinge.rotation.y = Math.PI / 2;
    hinge.updateMatrixWorld(true);
    assert.equal(ray.intersectObject(a.panel).length, 0);
    assert.equal(b.panel.parent, null);
    const scene = new THREE.Group();
    scene.add(a.front, hinge, a.slippers);
    let meshes = 0;
    let triangles = 0;
    scene.traverse(obj => {
      assert.ok(!(obj instanceof THREE.Light));
      if (!(obj instanceof THREE.Mesh)) return;
      meshes++;
      triangles += (obj.geometry.index?.count ?? obj.geometry.attributes.position.count) / 3;
    });
    assert.ok(meshes <= 7);
    assert.ok(triangles <= 500);
  }
  assert.deepEqual(labels, ['101', '201', '301', '401']);
  assert.equal(glow.length, 3); // One shade and one shared pane per room class.
  assert.equal(new Set(glow).size, 3);
});
