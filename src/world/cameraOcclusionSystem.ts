import * as THREE from 'three';
import { isOccluderCandidate, occlusionRayOffsets, rayTarget, sideAxis } from './occlusion';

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
  readonly occlusionCandidates: THREE.Mesh[];
  occFrameCount: number;
  occlusionCacheDirty: boolean;
}

export function stepCameraOcclusionFade(
  host: CameraOcclusionHost,
  cameraPos: THREE.Vector3,
  playerPos: THREE.Vector3
): void {
  host.occFrameCount++;
  const camMovedSq = cameraPos.distanceToSquared(host.lastOccCamPos);
  const playerMovedSq = playerPos.distanceToSquared(host.lastOccPlayerPos);
  if (camMovedSq < 0.004 && playerMovedSq < 0.004 && host.occFrameCount % 8 !== 0) {
    return;
  }
  if (host.isMobileGpu && host.occFrameCount % 3 !== 0 && camMovedSq < 0.08 && playerMovedSq < 0.08) {
    return;
  }
  if (!host.isMobileGpu && host.occFrameCount % 2 !== 0 && camMovedSq < 0.06 && playerMovedSq < 0.06) {
    return;
  }
  host.lastOccCamPos.copy(cameraPos);
  host.lastOccPlayerPos.copy(playerPos);

  for (const mesh of host.occludingMeshes) {
    mesh.visible = true;
  }
  host.occludingMeshes.clear();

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
        obj instanceof THREE.Points
      ) {
        return;
      }
      if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BoxGeometry) {
        const p = obj.geometry.parameters;
        obj.getWorldPosition(host.occWorldPos);
        if (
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
      for (const child of obj.children) {
        collectMeshes(child);
      }
    };
    for (const rootChild of host.scene.children) {
      collectMeshes(rootChild);
    }
  }
  const candidates = host.occlusionCandidates;

  const inRoomCutaway = playerPos.z < -3.25;
  if (inRoomCutaway) {
    const pFloorY = playerPos.y > 1.8 ? 3.18 : 0;
    const inBathroom = playerPos.z < -7.5;
    for (let i = 0; i < candidates.length; i++) {
      const m = candidates[i];
      m.getWorldPosition(host.occWorldPos);
      if (host.occWorldPos.y < pFloorY - 0.3 || host.occWorldPos.y > pFloorY + 3.25) continue;
      if (Math.abs(host.occWorldPos.x - playerPos.x) > 3.6) continue;
      const isFrontWall = host.occWorldPos.z >= -3.85 && host.occWorldPos.z <= -3.05;
      const isBathWall = inBathroom && host.occWorldPos.z >= -8.65 && host.occWorldPos.z <= -7.15;
      if (isFrontWall || isBathWall) {
        m.visible = false;
        host.occludingMeshes.add(m);
      }
    }
  }

  const side = sideAxis(cameraPos, playerPos);
  const offsets = occlusionRayOffsets(host.isMobileGpu);
  for (const offset of offsets) {
    const target = rayTarget(playerPos, side, offset);
    host.occTarget.set(target.x, target.y, target.z);
    host.occDir.subVectors(host.occTarget, cameraPos);
    const dist = host.occDir.length();
    if (dist < 0.7) continue;
    host.occDir.divideScalar(dist);
    host.occRaycaster.set(cameraPos, host.occDir);
    host.occRaycaster.near = 0.2;
    host.occRaycaster.far = dist - 0.45;

    const hits = host.occRaycaster.intersectObjects(candidates, false);
    for (const hit of hits) {
      const obj = hit.object;
      if (!(obj instanceof THREE.Mesh)) continue;
      if (hit.point.y <= playerPos.y + 0.35) continue;
      if (host.occludingMeshes.has(obj)) continue;
      obj.visible = false;
      host.occludingMeshes.add(obj);
    }
  }
}
