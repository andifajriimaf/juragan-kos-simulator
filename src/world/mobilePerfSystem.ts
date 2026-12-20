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
  if (host.isMobileGpu && host.rooms.length > 0 && (!host.isAndroidGpu || host.mobileCullFrame % 4 === 0)) {
    const cullDistSq = host.isAndroidGpu ? 132 : 196;
    for (const rv of host.rooms) {
      const dx = playerPos.x - rv.centerX;
      const dy = (playerPos.y - rv.baseY) * 2.2;
      const dz = playerPos.z - -6.0;
      const showInterior = dx * dx + dy * dy + dz * dz < cullDistSq;
      const fm = rv.furnitureMeshes as Record<string, THREE.Group>;
      for (const k in fm) {
        const fg = fm[k];
        if (fg.userData.installed) {
          fg.visible = showInterior;
        }
      }
    }
  }

  // On mobile/tablet GPUs, move the 2 pooled room PointLights to whichever room the player is closest to
  // (cuts active PointLights in WebGL fragment shaders from 31 down to 4 — massive tablet FPS boost!)
  if (host.mobileRoomLight && host.mobileBathLight && host.rooms.length > 0) {
    let bestRv = host.rooms[0];
    let bestD2 = Infinity;
    for (const rv of host.rooms) {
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
      host.mobileRoomLight.position.copy(bestRv.ceilingLight.position);
      host.mobileRoomLight.intensity = bestRv.ceilingLight.intensity;
      host.mobileRoomLight.visible = bestRv.ceilingLight.intensity > 0.02;
      host.mobileBathLight.position.copy(bestRv.bathLight.position);
      host.mobileBathLight.intensity = bestRv.bathLight.intensity;
      host.mobileBathLight.visible = bestRv.bathLight.intensity > 0.02;
    } else {
      host.mobileRoomLight.intensity = 0;
      host.mobileRoomLight.visible = false;
      host.mobileBathLight.intensity = 0;
      host.mobileBathLight.visible = false;
    }
  }
}
