import { transformHalf } from './characters/poseBounds.ts';
import { refreshBoxBatch } from './buildingBoxBatch.ts';
import * as THREE from 'three';
import {
  cameraWallClampPull,
  isOccluderCandidate,
  occlusionRayOffsets,
  rayTarget,
  sideAxis,
} from './occlusion.ts';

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
  /**
   * Jarak kamera→tembok terdekat dari pass raycast terakhir (Infinity bila tidak terhalang).
   * Dipakai `applyCameraWallClamp` tiap frame agar kamera tidak menembus tembok.
   */
  cameraWallHitDist?: number;
}

const desiredHiddenScratch = new Set<THREE.Mesh>();
const occHitsScratch: THREE.Intersection[] = [];
const nearbyCandidatesScratch: THREE.Mesh[] = [];
const rayCandidates: THREE.Mesh[] = [];
const worldBounds = new THREE.Box3();
const center = new THREE.Vector3();
const half = new THREE.Vector3();

// Reject only definite misses of ordinary solid boxes. Use current matrices
// (including rotated and scaled parents), never cached building positions.
export function mayHitWall(ray: THREE.Ray, mesh: THREE.Mesh): boolean {
  const geometry = mesh.geometry;
  if (!(geometry instanceof THREE.BoxGeometry) || mesh.raycast !== THREE.Mesh.prototype.raycast ||
      geometry.morphAttributes.position || mesh.userData.cameraOccluder) return true;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box || box.isEmpty()) return true;
  box.getCenter(center).applyMatrix4(mesh.matrixWorld);
  box.getSize(half).multiplyScalar(0.5);
  transformHalf(half, mesh.matrixWorld, half).addScalar(0.01);
  worldBounds.min.subVectors(center, half);
  worldBounds.max.addVectors(center, half);
  return ray.intersectsBox(worldBounds);
}

const sideScratch = { rx: 1, rz: 0 };
const targetScratch = { x: 0, y: 0, z: 0 };

/** Opasitas minimum saat dinding/atap menghalangi kamera (halus, tidak hilang mendadak). */
export const OCCLUSION_FADE_MIN_OPACITY = 0.14;
const OCCLUSION_FADE_IN_STEP = 0.34;
const OCCLUSION_FADE_OUT_STEP = 0.28;
const OCCLUSION_HYSTERESIS_MISSES = 3;

function syncFadeMaterialAppearance(origMat: THREE.Material, fadeMat: THREE.Material): void {
  const src = origMat as THREE.MeshStandardMaterial;
  const dst = fadeMat as THREE.MeshStandardMaterial;
  if (src.color instanceof THREE.Color && dst.color instanceof THREE.Color) {
    dst.color.copy(src.color);
  }
  if ('map' in src && 'map' in dst && dst.map !== src.map) {
    dst.map = src.map;
    dst.needsUpdate = true;
  }
}

/**
 * Siapkan klon material transparan khusus untuk 1 mesh (1× saja, disimpan di userData)
 * agar material bersama dari `matCache` (`userData.shared = true`) tidak pernah ikut berubah.
 */
function beginSmoothFadeOut(mesh: THREE.Mesh): void {
  const currentMat = mesh.material;
  if (Array.isArray(currentMat)) {
    mesh.visible = false;
    return;
  }
  let origMat = mesh.userData.__occOrigMat as THREE.Material | undefined;
  let fadeMat = mesh.userData.__occFadeMat as THREE.Material | undefined;
  if (!origMat) {
    origMat = currentMat;
    mesh.userData.__occOrigMat = origMat;
  }
  if (!fadeMat) {
    fadeMat = origMat.clone();
    fadeMat.transparent = true;
    fadeMat.depthWrite = false;
    fadeMat.opacity = 1;
    fadeMat.userData = { ...fadeMat.userData, shared: false };
    mesh.userData.__occFadeMat = fadeMat;
  }
  syncFadeMaterialAppearance(origMat, fadeMat);
  if (mesh.material !== fadeMat) {
    fadeMat.opacity = 1;
    mesh.material = fadeMat;
    refreshBoxBatch(mesh);
  }
  mesh.userData.__occRestoring = false;
  mesh.visible = true;
}

/**
 * Majukan interpolasi opasitas untuk seluruh mesh yang sedang fade-out / fade-in.
 * Zero-allocation: hanya memodifikasi angka `opacity` pada material yang sudah ada.
 */
function advanceSmoothOcclusionFade(host: CameraOcclusionHost): void {
  if (host.occludingMeshes.size === 0) return;
  for (const mesh of host.occludingMeshes) {
    const fadeMat = mesh.userData.__occFadeMat as THREE.Material | undefined;
    const origMat = mesh.userData.__occOrigMat as THREE.Material | undefined;
    if (!fadeMat || !origMat || mesh.material !== fadeMat) {
      if (mesh.userData.__occRestoring) {
        mesh.visible = true;
        mesh.userData.__occRestoring = false;
        host.occlusionMissStreak.delete(mesh);
        host.occludingMeshes.delete(mesh);
      }
      continue;
    }
    const restoring = mesh.userData.__occRestoring === true;
    const target = restoring ? 1 : OCCLUSION_FADE_MIN_OPACITY;
    const step = restoring ? OCCLUSION_FADE_OUT_STEP : OCCLUSION_FADE_IN_STEP;
    const nextOpacity = fadeMat.opacity + (target - fadeMat.opacity) * step;
    if (restoring && nextOpacity >= 0.985) {
      fadeMat.opacity = 1;
      mesh.material = origMat;
      mesh.visible = true;
      refreshBoxBatch(mesh);
      mesh.userData.__occRestoring = false;
      host.occlusionMissStreak.delete(mesh);
      host.occludingMeshes.delete(mesh);
    } else if (!restoring && Math.abs(nextOpacity - target) < 0.01) {
      fadeMat.opacity = target;
    } else {
      fadeMat.opacity = nextOpacity;
    }
  }
}

export function stepCameraOcclusionFade(
  host: CameraOcclusionHost,
  cameraPos: THREE.Vector3,
  playerPos: THREE.Vector3
): void {
  host.occFrameCount++;
  // Lanjutkan animasi fade yang sedang berjalan agar dinding/atap tidak membeku setengah transparan saat kamera berhenti.
  advanceSmoothOcclusionFade(host);

  const camMovedSq = cameraPos.distanceToSquared(host.lastOccCamPos);
  const playerMovedSq = playerPos.distanceToSquared(host.lastOccPlayerPos);
  const stationary = camMovedSq < 0.004 && playerMovedSq < 0.004;
  if (stationary) {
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
  // Idle checks above always fall on even frames. Let them restore faded boxes.
  if (host.isMobileGpu && !stationary && host.occFrameCount % 2 === 0) {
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
      // The two merged gate meshes replace individual occluding planks.
      if (obj instanceof THREE.Mesh && obj.userData.cameraOccluder === true) {
        host.occlusionCandidates.push(obj);
      } else if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BoxGeometry) {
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
    const m = candidates[i];
    // Mesh yang sedang disembunyikan sendiri (mis. dinding cutaway) tidak bisa menghalangi kamera:
    // hit-nya memang dilewati di bawah, jadi saring sebelum raycast supaya daftar uji lebih kecil.
    if (!m.visible && !host.occludingMeshes.has(m)) continue;
    const dx = posArr[i * 3] - midX;
    const dy = posArr[i * 3 + 1] - midY;
    const dz = posArr[i * 3 + 2] - midZ;
    if (dx * dx + dy * dy + dz * dz <= maxRadSq) {
      nearbyCandidatesScratch.push(m);
    }
  }

  const side = sideAxis(cameraPos, playerPos, sideScratch);
  const offsets = occlusionRayOffsets(host.isMobileGpu);
  let nearestWallHitDist = Number.POSITIVE_INFINITY;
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
    rayCandidates.length = 0;
    for (let i = 0; i < nearbyCandidatesScratch.length; ++i) {
      const mesh = nearbyCandidatesScratch[i];
      if (mayHitWall(host.occRaycaster.ray, mesh)) rayCandidates.push(mesh);
    }
    host.occRaycaster.intersectObjects(rayCandidates, false, occHitsScratch);
    for (let h = 0; h < occHitsScratch.length; h++) {
      const hit = occHitsScratch[h];
      const obj = hit.object;
      if (!(obj instanceof THREE.Mesh)) continue;
      // Jangan pernah sentuh/hidupkan ulang mesh yang memang sedang disembunyikan oleh logika game (mis. bayangan spanduk saat kos penuh).
      if (!obj.visible && !host.occludingMeshes.has(obj)) continue;
      if (hit.point.y <= playerPos.y + 0.35) continue;
      desiredHidden.add(obj);
      if (hit.distance < nearestWallHitDist) nearestWallHitDist = hit.distance;
    }
  }
  host.cameraWallHitDist = nearestWallHitDist;

  // Apply with hysteresis + smooth opacity fade: begin fade-out immediately on hit;
  // start fading back to solid only after 3 consecutive passes without a hit.
  for (const mesh of host.occludingMeshes) {
    if (desiredHidden.has(mesh)) {
      host.occlusionMissStreak.set(mesh, 0);
      if (mesh.userData.__occRestoring) {
        mesh.userData.__occRestoring = false;
      }
    } else {
      const streak = (host.occlusionMissStreak.get(mesh) ?? 0) + 1;
      if (streak >= OCCLUSION_HYSTERESIS_MISSES) {
        mesh.userData.__occRestoring = true;
        host.occlusionMissStreak.set(mesh, streak);
      } else {
        host.occlusionMissStreak.set(mesh, streak);
      }
    }
  }
  for (const mesh of desiredHidden) {
    if (!host.occludingMeshes.has(mesh)) {
      beginSmoothFadeOut(mesh);
      host.occludingMeshes.add(mesh);
      host.occlusionMissStreak.set(mesh, 0);
    }
  }
  // Beri 1 langkah fade awal langsung pada pass deteksi agar transisi terasa responsif.
  advanceSmoothOcclusionFade(host);
}

/**
 * Tarik kamera mendekati pemain bila ada tembok di antara kamera & pemain,
 * memakai hasil raycast pass terakhir (tanpa raycast baru per frame).
 */
export function applyCameraWallClamp(
  host: CameraOcclusionHost,
  cameraPos: THREE.Vector3,
  playerPos: THREE.Vector3
): void {
  const hitDist = host.cameraWallHitDist;
  if (hitDist === undefined || !Number.isFinite(hitDist) || hitDist < 0) return;
  const lookY = playerPos.y + 1.2;
  const dx = cameraPos.x - playerPos.x;
  const dy = cameraPos.y - lookY;
  const dz = cameraPos.z - playerPos.z;
  const camDist = Math.hypot(dx, dy, dz);
  const pull = cameraWallClampPull(camDist, hitDist);
  if (pull <= 0.01) return;
  const keep = Math.max(0, camDist - pull) / Math.max(0.001, camDist);
  cameraPos.x = playerPos.x + dx * keep;
  cameraPos.y = lookY + dy * keep;
  cameraPos.z = playerPos.z + dz * keep;
}
