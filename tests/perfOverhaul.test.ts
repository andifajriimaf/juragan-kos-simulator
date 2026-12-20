import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { quantizeSkyEnvKey, type SkyEnvParams } from '../src/world/proceduralEnvMap.ts';
import { stepCameraOcclusionFade, type CameraOcclusionHost } from '../src/world/cameraOcclusionSystem.ts';

function makeSky(topHex: number, horHex: number, groundHex: number, sunY: number, sunStrength: number, warmBounce: number): SkyEnvParams {
  return {
    top: new THREE.Color(topHex),
    horizon: new THREE.Color(horHex),
    ground: new THREE.Color(groundHex),
    sunDir: new THREE.Vector3(0.4, sunY, 0.5).normalize(),
    sunStrength,
    warmBounceStrength: warmBounce,
  };
}

test('quantizeSkyEnvKey reuses identical bucket for nearby sky frames and separates distinct phases', () => {
  const dayA = makeSky(0x5ea9e8, 0xfff1dc, 0x9e8770, 0.72, 1.0, 0.0);
  const dayB = makeSky(0x5faae9, 0xfff0db, 0x9f8871, 0.73, 0.98, 0.02);
  const night = makeSky(0x18233d, 0x1b2944, 0x1e293b, 0.1, 0.05, 0.85);
  assert.equal(quantizeSkyEnvKey(dayA), quantizeSkyEnvKey(dayB));
  assert.notEqual(quantizeSkyEnvKey(dayA), quantizeSkyEnvKey(night));
});

test('stepCameraOcclusionFade skips stationary idle passes and filters distant candidates', () => {
  const scene = new THREE.Scene();
  const wallMat = new THREE.MeshBasicMaterial();
  const farWall = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 0.2), wallMat);
  farWall.position.set(20, 1.5, -10);
  scene.add(farWall);
  scene.updateMatrixWorld(true);

  let intersectCalls = 0;
  const raycaster = new THREE.Raycaster();
  const origIntersect = raycaster.intersectObjects.bind(raycaster);
  raycaster.intersectObjects = ((objects: THREE.Object3D[], recursive?: boolean, target?: THREE.Intersection[]) => {
    intersectCalls++;
    return origIntersect(objects, recursive, target);
  }) as typeof raycaster.intersectObjects;

  const cam = new THREE.Vector3(0, 3, 6);
  const player = new THREE.Vector3(0, 0, 2);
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
    occRaycaster: raycaster,
    occDir: new THREE.Vector3(),
    occTarget: new THREE.Vector3(),
    occWorldPos: new THREE.Vector3(),
    lastOccCamPos: new THREE.Vector3(999, 999, 999),
    lastOccPlayerPos: new THREE.Vector3(999, 999, 999),
    occludingMeshes: new Set(),
    occlusionMissStreak: new Map(),
    occlusionCandidates: [],
    occlusionCandidatePos: new Float32Array(0),
    occFrameCount: 0,
    occlusionCacheDirty: true,
  };

  // First pass rebuilds candidate cache; farWall at (50,1.5,50) is filtered out so 0 raycasts run.
  stepCameraOcclusionFade(host, cam, player);
  assert.equal(host.occlusionCandidates.length, 1);
  assert.equal(intersectCalls, 0);

  // Subsequent stationary frames with no hidden meshes exit early completely.
  for (let i = 0; i < 20; i++) {
    stepCameraOcclusionFade(host, cam, player);
  }
  assert.equal(intersectCalls, 0);
});
