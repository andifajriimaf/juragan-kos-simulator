import * as THREE from 'three';
import { isOccluderCandidate, occlusionRayOffsets, rayTarget, sideAxis } from './occlusion.ts';

export interface CameraOcclusionHost {
  readonly scene: THREE.Scene;
  readonly playerRoot: THREE.Group;
  readonly rainGroup: THREE.Group;
  readonly puddlesGroup: THREE.Group;
  readonly snowGroup: THREE.Group | null;
  readonly snowCoverGroup: THREE.Group | null;
  readonly customPlantsGroup: THREE.Group;
  readonly groundPlane: THREE.Mesh;
  readonly isMobileGpu: boolean;
  readonly occRaycaster: THREE.Raycaster;
  readonly occDir: THREE.Vector3;
  readonly occTarget: THREE.Vector3;
  readonly occWorldPos: THREE.Vector3;
  readonly lastOccCamPos: THREE.Vector3;
  readonly lastOccPlayerPos: THREE.Vector3;
  readonly occludingMeshes: Set<THREE.Mesh>;
  /** Per-mesh consecutive-pass miss streak for hysteresis (0 = currently hit). */
  readonly occlusionMissStreak: Map<THREE.Mesh, number>;
  readonly occlusionCandidates: THREE.Mesh[];
  /** Cached candidate world positions (xyz per candidate), filled whenever the candidate cache rebuilds. */
  occlusionCandidatePos: Float32Array;
  occFrameCount: number;
  occlusionCacheDirty: boolean;
}

const desiredHiddenScratch = new Set<THREE.Mesh>();
const occHitsScratch: THREE.Intersection[] = [];
const nearbyCandidatesScratch: THREE.Mesh[] = [];
const sideScratch = { rx: 1, rz: 0 };
const targetScratch = { x: 0, y: 0, z: 0 };

export function stepCameraOcclusionFade(
  host: CameraOcclusionHost,
  cameraPos: THREE.Vector3,
  playerPos: THREE.Vector3
): void {
  host.occFrameCount++;
  const camMovedSq = cameraPos.distanceToSquared(host.lastOccCamPos);
  const playerMovedSq = playerPos.distanceToSquared(host.lastOccPlayerPos);
  if (camMovedSq < 0.004 && playerMovedSq < 0.004) {
    // Jika kamera & pemain diam total dan tidak ada mesh yang sedang disembunyikan,
    // lewati raycast sepenuhnya (nol beban CPU saat idle).
    if (host.occludingMeshes.size === 0 && !host.occlusionCacheDirty) {
      return;
    }
    if (host.occFrameCount % 8 !== 0) {
      return;
    }
  }
  if (host.isMobileGpu && host.occFrameCount % 3 !== 0 && camMovedSq < 0.08 && playerMovedSq < 0.08) {
    return;
  }
  if (!host.isMobileGpu && host.occFrameCount % 2 !== 0 && camMovedSq < 0.06 && playerMovedSq < 0.06) {
    return;
  }
  // While the camera is sweeping (rotating), the movement gates above do not throttle on mobile:
  // cap occlusion passes to every 2nd frame there so raycasts cannot starve the render loop.
  if (host.isMobileGpu && host.occFrameCount % 2 === 0) {
    return;
  }
  host.lastOccCamPos.copy(cameraPos);
  host.lastOccPlayerPos.copy(playerPos);

  // Collect this pass's desired-hidden set WITHOUT touching visibility yet: meshes are
  // only restored after several consecutive misses (hysteresis), so a wall sitting right
  // on the raycast threshold stops strobing on/off while the camera sways.
  desiredHiddenScratch.clear();
  const desiredHidden = desiredHiddenScratch;

  if (host.occlusionCacheDirty || host.occlusionCandidates.length === 0) {
    host.occlusionCacheDirty = false;
    host.occlusionCandidates.length = 0;
    const collectMeshes = (obj: THREE.Object3D) => {
      if (
        obj === host.playerRoot ||
        obj === host.rainGroup ||
        obj === host.puddlesGroup ||
        obj === host.snowGroup ||
        obj === host.snowCoverGroup ||
        obj === host.customPlantsGroup ||
        obj === host.groundPlane
      ) {
        return;
      }
      if (
        obj instanceof THREE.Sprite ||
        obj instanceof THREE.SkinnedMesh ||
        obj instanceof THREE.InstancedMesh ||
        obj instanceof THREE.Points ||
        obj.name === 'roomDarknessBox' ||
        obj.name === 'gateBannerPlaceholder' ||
        obj.userData?.noOcclusion === true
      ) {
        return;
      }
      if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BoxGeometry) {
        const p = obj.geometry.parameters;
        obj.getWorldPosition(host.occWorldPos);
        if (
          !(p.height <= 0.25 && host.occWorldPos.y < 0.5) &&
          isOccluderCandidate({
            width: p.width,
            height: p.height,
            depth: p.depth,
            x: host.occWorldPos.x,
            z: host.occWorldPos.z,
          })
        ) {
          host.occlusionCandidates.push(obj);
        }
      }
      // Building roofs (cones) across the street are occluders too: the raycast hides
      // them whenever they block the camera's view of the player, from any angle.
      if (obj instanceof THREE.Mesh && obj.name === 'simsRoof') {
        obj.getWorldPosition(host.occWorldPos);
        if (
          isOccluderCandidate({
            width: 7,
            height: 2.2,
            depth: 6,
            x: host.occWorldPos.x,
            z: host.occWorldPos.z,
          })
        ) {
          host.occlusionCandidates.push(obj);
        }
      }
      for (const child of obj.children) {
        collectMeshes(child);
      }
    };
    for (const rootChild of host.scene.children) {
      collectMeshes(rootChild);
    }
    // Snapshot candidate world positions once per rebuild so per-pass checks never
    // call getWorldPosition (which walks and updates ancestor matrices) hundreds of times.
    host.occlusionCandidatePos = new Float32Array(host.occlusionCandidates.length * 3);
    host.occlusionCandidates.forEach((m, ci) => {
      m.getWorldPosition(host.occWorldPos);
      host.occlusionCandidatePos[ci * 3] = host.occWorldPos.x;
      host.occlusionCandidatePos[ci * 3 + 1] = host.occWorldPos.y;
      host.occlusionCandidatePos[ci * 3 + 2] = host.occWorldPos.z;
    });
  }
  const candidates = host.occlusionCandidates;

  const inRoomCutaway = playerPos.z < -3.25;
  if (inRoomCutaway) {
    const pFloorY = playerPos.y > 1.8 ? 3.18 : 0;
    const inBathroom = playerPos.z < -7.5;
    for (let i = 0; i < candidates.length; i++) {
      const m = candidates[i];
      const wx = host.occlusionCandidatePos[i * 3];
      const wy = host.occlusionCandidatePos[i * 3 + 1];
      const wz = host.occlusionCandidatePos[i * 3 + 2];
      if (wy < pFloorY - 0.3 || wy > pFloorY + 3.25) continue;
      if (Math.abs(wx - playerPos.x) > 3.6) continue;
      const isFrontWall = wz >= -3.85 && wz <= -3.05;
      const isBathWall = inBathroom && wz >= -8.65 && wz <= -7.15;
      if (isFrontWall || isBathWall) {
        desiredHidden.add(m);
      }
    }
  }

  // Saring kandidat hanya yang berada di sekitar segmen kamera↔pemain (memangkas 75–85% cek raycast).
  const midX = (cameraPos.x + playerPos.x) * 0.5;
  const midY = (cameraPos.y + playerPos.y) * 0.5;
  const midZ = (cameraPos.z + playerPos.z) * 0.5;
  const camPlayerDist = cameraPos.distanceTo(playerPos);
  const maxRad = camPlayerDist * 0.5 + 8.5;
  const maxRadSq = maxRad * maxRad;
  nearbyCandidatesScratch.length = 0;
  const posArr = host.occlusionCandidatePos;
  for (let i = 0; i < candidates.length; i++) {
    const dx = posArr[i * 3] - midX;
    const dy = posArr[i * 3 + 1] - midY;
    const dz = posArr[i * 3 + 2] - midZ;
    if (dx * dx + dy * dy + dz * dz <= maxRadSq) {
      nearbyCandidatesScratch.push(candidates[i]);
    }
  }

  const side = sideAxis(cameraPos, playerPos, sideScratch);
  const offsets = occlusionRayOffsets(host.isMobileGpu);
  for (let oi = 0; oi < offsets.length; oi++) {
    if (nearbyCandidatesScratch.length === 0) break;
    const target = rayTarget(playerPos, side, offsets[oi], targetScratch);
    host.occTarget.set(target.x, target.y, target.z);
    host.occDir.subVectors(host.occTarget, cameraPos);
    const dist = host.occDir.length();
    if (dist < 0.7) continue;
    host.occDir.divideScalar(dist);
    host.occRaycaster.set(cameraPos, host.occDir);
    host.occRaycaster.near = 0.2;
    host.occRaycaster.far = dist - 0.45;

    occHitsScratch.length = 0;
    host.occRaycaster.intersectObjects(nearbyCandidatesScratch, false, occHitsScratch);
    for (let h = 0; h < occHitsScratch.length; h++) {
      const hit = occHitsScratch[h];
      const obj = hit.object;
      if (!(obj instanceof THREE.Mesh)) continue;
      // Jangan pernah sentuh/hidupkan ulang mesh yang memang sedang disembunyikan oleh logika game (mis. bayangan spanduk saat kos penuh).
      if (!obj.visible && !host.occludingMeshes.has(obj)) continue;
      if (hit.point.y <= playerPos.y + 0.35) continue;
      desiredHidden.add(obj);
    }
  }

  // Apply with hysteresis: hide immediately on hit; restore only after 3 consecutive
  // passes without a hit, which kills boundary strobing while the camera moves.
  for (const mesh of host.occludingMeshes) {
    if (desiredHidden.has(mesh)) {
      host.occlusionMissStreak.set(mesh, 0);
    } else {
      const streak = (host.occlusionMissStreak.get(mesh) ?? 0) + 1;
      if (streak >= 3) {
        mesh.visible = true;
        host.occlusionMissStreak.delete(mesh);
        host.occludingMeshes.delete(mesh);
      } else {
        host.occlusionMissStreak.set(mesh, streak);
      }
    }
  }
  for (const mesh of desiredHidden) {
    if (!host.occludingMeshes.has(mesh)) {
      mesh.visible = false;
      host.occludingMeshes.add(mesh);
      host.occlusionMissStreak.set(mesh, 0);
    }
  }
}
