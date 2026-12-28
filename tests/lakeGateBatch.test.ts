import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildKampungGateFrame } from '../src/world/sideZone/kampungGate.ts';
import { batchLakeGate } from '../src/world/sideZone/lakeGateBatch.ts';

function surfaces(gate: THREE.Group) {
  const result: string[] = [];
  const matrix = new THREE.Matrix4();
  const point = new THREE.Vector3();
  for (const mesh of gate.children) {
    if (!(mesh instanceof THREE.Mesh)) continue;
    mesh.updateMatrix();
    const { position, uv } = mesh.geometry.attributes;
    const index = mesh.geometry.index;
    for (let i = 0; i < (mesh instanceof THREE.InstancedMesh ? mesh.count : 1); i++) {
      matrix.identity();
      if (mesh instanceof THREE.InstancedMesh) mesh.getMatrixAt(i, matrix);
      matrix.premultiply(mesh.matrix);
      for (let j = 0; j < index.count; j++) {
        const k = index.getX(j);
        point.fromBufferAttribute(position, k).applyMatrix4(matrix);
        result.push([mesh.material.id, mesh.castShadow, mesh.receiveShadow, uv.getX(k), uv.getY(k),
          ...point.toArray().map(Math.fround)].join('/'));
      }
    }
  }
  return result.sort();
}

test('lake gate batches retain geometry, UVs, shadow flags and individual fade targets', () => {
  const gate = buildKampungGateFrame({
    scene: new THREE.Scene(), x: 13.5, z: 7.8, rotY: Math.PI / 2, span: 5.7,
    beamLength: 6.2, roofLength: 6.55,
    materials: { post: new THREE.MeshStandardMaterial(), beam: new THREE.MeshStandardMaterial(),
      roof: new THREE.MeshStandardMaterial() },
    sign: { offsetX: 0, z: -0.18, y: 3.15, width: 4.4, height: 0.72 },
  });
  const before = surfaces(gate);
  const count = gate.children.length;
  const fadeTargets = () => gate.children.filter(obj => !obj.userData.noOcclusion).map(obj => obj.id);
  const targets = fadeTargets();
  batchLakeGate(gate);
  assert.ok(gate.children.length < count);
  assert.deepEqual(fadeTargets(), targets);
  assert.deepEqual(surfaces(gate), before);
});
