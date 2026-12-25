// Optimasi perangkat mobile/tablet: sembunyikan interior kamar yang jauh, animasi
// Bu Dewi di-throttle berdasarkan jarak, & pindahkan 2 PointLight kamar terdekat.
// Dipisah dari KosWorld; host menyediakan rig, daftar kamar, & lampu pool.

import type * as THREE from 'three';
import type { AnimatedFbxCharacter } from './QuaterniusCharacterLoader';
import type { RoomVisuals } from './KosWorld';

/** Bagian KosWorld yang dibaca & ditulis optimasi mobile. */
export interface MobilePerfHost {
  readonly buDewiRig: AnimatedFbxCharacter | null;
  readonly animFrameParity: number;
  readonly isMobileGpu: boolean;
  readonly isAndroidGpu: boolean;
  /** Kuadrat jarak cull interior kamar dari preset grafis aktif (opsional; fallback ke default perangkat). */
  readonly roomCullDistSq?: number;
  mobileCullFrame: number;
  readonly rooms: ReadonlyArray<RoomVisuals>;
  readonly mobileRoomLight: THREE.PointLight | null;
  readonly mobileBathLight: THREE.PointLight | null;
}

export function updateMobilePerfState(host: MobilePerfHost, dt: number, playerPos: THREE.Vector3): void {
  // On mobile/tablet GPUs (Android & iOS), cull distant room interiors to slash draw calls as kos expands to Floor 2 & Blok B
  if (host.buDewiRig) {
    const buDewiDist = Math.hypot(
      host.buDewiRig.group.position.x - playerPos.x,
      host.buDewiRig.group.position.z - playerPos.z
    );
    if (buDewiDist < 15) {
      host.buDewiRig.update(dt);
    } else if (buDewiDist < 24 && host.animFrameParity === 0) {
      host.buDewiRig.update(dt * 2);
    }
  }
  host.mobileCullFrame++;
  const cullStride = host.isAndroidGpu ? 4 : 3;
  if (host.isMobileGpu && host.rooms.length > 0 && (host.mobileCullFrame - 1) % cullStride === 0) {
    const cullDistSq = host.roomCullDistSq ?? (host.isAndroidGpu ? 132 : 196);
    for (let i = 0; i < host.rooms.length; i++) {
      const rv = host.rooms[i];
      const dx = playerPos.x - rv.centerX;
      const dy = (playerPos.y - rv.baseY) * 2.2;
      const dz = playerPos.z - -6.0;
      // Prioritaskan cull pintu-tertutup dari `updateOcclusion`: jangan hidupkan lagi furnitur
      // kamar yang sedang `interiorCulled` (dulu ketimpa `visible = true` tiap 4 frame di Android).
      const showInterior = !rv.interiorCulled && dx * dx + dy * dy + dz * dz < cullDistSq;
      const fm = rv.furnitureMeshes as Record<string, THREE.Group>;
      for (const k in fm) {
        const fg = fm[k];
        if (fg.userData.installed && fg.visible !== showInterior) {
          fg.visible = showInterior;
        }
      }
    }
  }

  // On mobile/tablet GPUs, move the 2 pooled room PointLights to whichever room the player is closest to
  // (cuts active PointLights in WebGL fragment shaders from 31 down to 4 — massive tablet FPS boost!).
  // Keep visible=true permanently (use intensity=0 when off) so Three.js never changes NUM_POINT_LIGHTS
  // and recompiles all scene shaders when the player walks across the room radius.
  if (host.mobileRoomLight && host.mobileBathLight && host.rooms.length > 0) {
    let bestRv = host.rooms[0];
    let bestD2 = Infinity;
    for (let i = 0; i < host.rooms.length; i++) {
      const rv = host.rooms[i];
      const dx = playerPos.x - rv.centerX;
      const dy = (playerPos.y - rv.baseY) * 2.5;
      const dz = playerPos.z - -6.5;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestRv = rv;
      }
    }
    if (bestD2 < 72) {
      const roomIntensity = bestRv.ceilingLight.intensity > 0.02 ? bestRv.ceilingLight.intensity : 0;
      const bathIntensity = bestRv.bathLight.intensity > 0.02 ? bestRv.bathLight.intensity : 0;
      host.mobileRoomLight.position.copy(bestRv.ceilingLight.position);
      if (host.mobileRoomLight.intensity !== roomIntensity) {
        host.mobileRoomLight.intensity = roomIntensity;
      }
      host.mobileBathLight.position.copy(bestRv.bathLight.position);
      if (host.mobileBathLight.intensity !== bathIntensity) {
        host.mobileBathLight.intensity = bathIntensity;
      }
    } else {
      if (host.mobileRoomLight.intensity !== 0) {
        host.mobileRoomLight.intensity = 0;
      }
      if (host.mobileBathLight.intensity !== 0) {
        host.mobileBathLight.intensity = 0;
      }
    }
  }
}
