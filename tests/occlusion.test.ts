import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  isOccluderCandidate,
  OCCLUDER_MIN_DIM,
  occlusionRayOffsets,
  rayTarget,
  sideAxis,
} from '../src/world/occlusion.ts';
import { stepCameraOcclusionFade, type CameraOcclusionHost } from '../src/world/cameraOcclusionSystem.ts';

test('HP memakai 1 ray, desktop 3 ray yang simetris', () => {
  const mobile = occlusionRayOffsets(true);
  assert.equal(mobile.length, 1);
  assert.deepEqual([...mobile[0]], [0, 1.25]);

  const desktop = occlusionRayOffsets(false);
  assert.equal(desktop.length, 3);
  const sides = desktop.map((o) => o[0]);
  assert.equal(sides.filter((s) => s > 0).length, 1);
  assert.equal(sides.filter((s) => s < 0).length, 1);
  assert.equal(sides.filter((s) => s === 0).length, 1);
  assert.equal(desktop[1][0], -desktop[2][0]);
});

test('sumbu samping tegak lurus dengan arah pandang dan ternormalisasi', () => {
  const cam = { x: 0, z: 0 };
  const player = { x: 0, z: 5 }; // pemain tepat di depan kamera (+Z)
  const { rx, rz } = sideAxis(cam, player);
  assert.ok(Math.abs(rx) > 0.99);
  assert.ok(Math.abs(rz) < 1e-9);
  assert.ok(Math.abs(Math.hypot(rx, rz) - 1) < 1e-9);

  // Tegak lurus terhadap arah kamera→pemain
  const dx = player.x - cam.x;
  const dz = player.z - cam.z;
  assert.ok(Math.abs(rx * dx + rz * dz) < 1e-9);
});

test('sumbu samping aman saat kamera dan pemain berimpit', () => {
  const { rx, rz } = sideAxis({ x: 2, z: 2 }, { x: 2, z: 2 });
  assert.ok(Number.isFinite(rx) && Number.isFinite(rz));
  assert.ok(Math.abs(Math.hypot(rx, rz) - 1) < 1e-9);
});

test('rayTarget menggeser titik sesuai offset samping dan tinggi', () => {
  const player = { x: 1, y: 0, z: 2 };
  const side = { rx: 1, rz: 0 };
  assert.deepEqual(rayTarget(player, side, [0, 1.2]), { x: 1, y: 1.2, z: 2 });
  assert.deepEqual(rayTarget(player, side, [0.5, 1.35]), { x: 1.5, y: 1.35, z: 2 });
  assert.deepEqual(rayTarget(player, side, [-0.5, 1.35]), { x: 0.5, y: 1.35, z: 2 });
});

test('mesh kecil tidak dianggap penghalang, mesh besar di dalam area dianggap', () => {
  assert.equal(isOccluderCandidate({ width: 0.2, height: 0.2, depth: 0.2, x: 0, z: 0 }), false);
  assert.equal(isOccluderCandidate({ width: OCCLUDER_MIN_DIM, height: 0.1, depth: 0.1, x: 0, z: 0 }), true);
  assert.equal(isOccluderCandidate({ width: 3, height: 3, depth: 3, x: 100, z: 0 }), false);
  assert.equal(isOccluderCandidate({ width: 3, height: 3, depth: 3, x: 0, z: -50 }), false);
});

test('helper occlusion mendukung scratch out dan referensi offset tetap (nol alokasi)', () => {
  assert.equal(occlusionRayOffsets(true), occlusionRayOffsets(true));
  assert.equal(occlusionRayOffsets(false), occlusionRayOffsets(false));

  const sideOut = { rx: 0, rz: 0 };
  const sideRes = sideAxis({ x: 0, z: 0 }, { x: 0, z: 5 }, sideOut);
  assert.equal(sideRes, sideOut);
  assert.ok(Math.abs(sideOut.rx) > 0.99);

  const targetOut = { x: 0, y: 0, z: 0 };
  const targetRes = rayTarget({ x: 1, y: 0, z: 2 }, { rx: 1, rz: 0 }, [0.5, 1.35], targetOut);
  assert.equal(targetRes, targetOut);
  assert.deepEqual(targetOut, { x: 1.5, y: 1.35, z: 2 });
});

test('stepCameraOcclusionFade mengabaikan slab lantai datar & mesh userData.noOcclusion, tapi tetap menangkap tembok', () => {
  const scene = new THREE.Scene();
  const mat = new THREE.MeshBasicMaterial();

  const groundFloorSlab = new THREE.Mesh(new THREE.BoxGeometry(3.96, 0.16, 2.52), mat);
  groundFloorSlab.position.set(0, 0.08, -8.5);
  scene.add(groundFloorSlab);

  const upperRoomFloor = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.02, 4.65), mat);
  upperRoomFloor.position.set(0, 3.27, -5.8);
  upperRoomFloor.userData.noOcclusion = true;
  scene.add(upperRoomFloor);

  const elevatedCeiling = new THREE.Mesh(new THREE.BoxGeometry(4, 0.2, 4), mat);
  elevatedCeiling.position.set(0, 3.2, -5.8);
  scene.add(elevatedCeiling);

  const wall = new THREE.Mesh(new THREE.BoxGeometry(3.96, 3.08, 0.18), mat);
  wall.position.set(0, 1.64, -8.15);
  scene.add(wall);

  scene.updateMatrixWorld(true);

  const host: CameraOcclusionHost = {
    scene,
    playerRoot: new THREE.Group(),
    rainGroup: new THREE.Group(),
    puddlesGroup: new THREE.Group(),
    snowGroup: null,
    snowCoverGroup: null,
    customPlantsGroup: new THREE.Group(),
    groundPlane: new THREE.Mesh(),
    isMobileGpu: false,
    occRaycaster: new THREE.Raycaster(),
    occDir: new THREE.Vector3(),
    occTarget: new THREE.Vector3(),
    occWorldPos: new THREE.Vector3(),
    lastOccCamPos: new THREE.Vector3(99, 99, 99),
    lastOccPlayerPos: new THREE.Vector3(99, 99, 99),
    occludingMeshes: new Set(),
    occlusionMissStreak: new Map(),
    occlusionCandidates: [],
    occlusionCandidatePos: new Float32Array(0),
    occFrameCount: 1,
    occlusionCacheDirty: true,
  };

  stepCameraOcclusionFade(host, new THREE.Vector3(0, 4, 2), new THREE.Vector3(0, 0, -9));

  assert.equal(host.occlusionCandidates.includes(groundFloorSlab), false);
  assert.equal(host.occlusionCandidates.includes(upperRoomFloor), false);
  assert.equal(host.occlusionCandidates.includes(elevatedCeiling), true);
  assert.equal(host.occlusionCandidates.includes(wall), true);
  assert.equal(groundFloorSlab.visible, true);
  assert.equal(upperRoomFloor.visible, true);
});
