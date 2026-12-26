import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildNeighborGrove, buildNeighborPorch, buildNeighborRoof } from '../src/world/cozyPorches.ts';
import { southZ } from '../src/game/core/streetLayout.ts';
import { attachNeighborRoofSnowCap } from '../src/world/snowDeco.ts';

const homes = [
  ['peach', 7, 5.2, 1],
  ['juragan', 6.6, 5, 2],
  ['sage', 6.8, 5.2, 1],
] as const;

test('genteng tiga rumah punya bubungan berbeda dan salju mengikuti seluruh permukaannya', () => {
  const heights = new Set<number>();
  for (const [style, w, d] of homes) {
    const roof = buildNeighborRoof(w, d, style, new THREE.MeshStandardMaterial());
    assert.equal(roof.name, 'simsRoof');
    const geo = roof.geometry;
    const normals = geo.getAttribute('normal');
    for (let i = 0; i < normals.count; i++) assert.ok(normals.getY(i) > 0);
    assert.equal(geo.getAttribute('uv').count, normals.count);
    geo.computeBoundingBox();
    assert.ok(geo.boundingBox);
    heights.add(geo.boundingBox.max.y);
    const cap = attachNeighborRoofSnowCap(roof, geo);
    assert.equal(cap.geometry, geo);
    assert.equal(cap.parent, roof);
    assert.equal(cap.visible, false);
  }
  assert.equal(heights.size, homes.length);
});

test('dekorasi teras tetap di dalam batas halaman dan tidak menutup bukaan gerbang', () => {
  const lamp = new THREE.MeshStandardMaterial();
  for (const [style, w, d, count] of homes) {
    const g = new THREE.Group();
    buildNeighborPorch(g, w, d / 2, style, lamp);
    assert.equal(g.children.length, 3);
    let bulbs = 0;
    const matrix = new THREE.Matrix4();
    for (const mesh of g.children) {
      assert.ok(mesh instanceof THREE.InstancedMesh);
      if (mesh.material === lamp) bulbs += mesh.count;
      const positions = mesh.geometry.getAttribute('position');
      const point = new THREE.Vector3();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        const bounds = new THREE.Box3();
        for (let v = 0; v < positions.count; v++) {
          bounds.expandByPoint(point.fromBufferAttribute(positions, v).applyMatrix4(matrix));
        }
        assert.ok(bounds.max.z <= d / 2 + 2.22, style + ': trotoar');
        assert.ok(Math.max(-bounds.min.x, bounds.max.x) <= w / 2 + 0.18, style + ': samping');
        if (bounds.max.z > d / 2 + 1.92 && bounds.min.y < 1.2) {
          assert.ok(bounds.max.x < -0.8 || bounds.min.x > 0.8, style + ': gerbang');
        }
      }
    }
    assert.equal(bulbs, count);
  }
});

test('pohon latar mengikuti posisi baris rumah tanpa masuk ke halaman', () => {
  for (const z of [22.9, southZ(22.9)]) {
    const scene = new THREE.Scene();
    buildNeighborGrove(scene, z);
    assert.equal(scene.children.length, 2);
    assert.ok(new THREE.Box3().setFromObject(scene).min.z > z + 2.6);
  }
});
