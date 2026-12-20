// Bu Dewi berjalan ke warung Pecel saat buka (17:00) dan pulang saat tutup (03:00)
// alih-alih muncul/menghilang mendadak. Ia menyusuri trotoar sampai depan warung,
// lalu memutari sisi timur belakang stan agar tidak menembus meja warung.
// Dipisah dari KosWorld; host menyediakan rig, rute, & state langkahnya.

import type { GameState } from '../types';
import type { AnimatedFbxCharacter } from './QuaterniusCharacterLoader';

export type BuDewiWalkState = 'away' | 'arriving' | 'present' | 'leaving';

/** Bagian KosWorld yang dibaca & ditulis langkah Bu Dewi. */
export interface BuDewiWalkHost {
  readonly buDewiRig: AnimatedFbxCharacter | null;
  readonly buDewiRoute: ReadonlyArray<{ readonly x: number; readonly y: number; readonly z: number }>;
  readonly isRaining: boolean;
  buDewiWalkState: BuDewiWalkState;
  buDewiRouteIdx: number;
}

export function updateBuDewiWalkState(host: BuDewiWalkHost, dt: number, state: GameState): void {
  const rig = host.buDewiRig;
  if (!rig) return;
  const h = ((state.timeOfDay % 24) + 24) % 24;
  const isOpen = h >= 17 || h < 3;
  const pos = rig.group.position;
  const route = host.buDewiRoute;
  const lastIdx = route.length - 1;
  if (isOpen && host.buDewiWalkState === 'away') {
    host.buDewiWalkState = 'arriving';
    host.buDewiRouteIdx = 1;
    pos.set(route[0].x, route[0].y, route[0].z);
    rig.group.visible = true;
    rig.setWalking(true);
  } else if (isOpen && host.buDewiWalkState === 'leaving') {
    host.buDewiWalkState = 'arriving';
    host.buDewiRouteIdx = Math.min(lastIdx, host.buDewiRouteIdx + 1);
    rig.setWalking(true);
  } else if (!isOpen && host.buDewiWalkState === 'present') {
    host.buDewiWalkState = 'leaving';
    host.buDewiRouteIdx = lastIdx - 1;
    rig.setWalking(true);
  } else if (!isOpen && host.buDewiWalkState === 'arriving') {
    host.buDewiWalkState = 'leaving';
    host.buDewiRouteIdx = Math.max(0, host.buDewiRouteIdx - 1);
    rig.setWalking(true);
  }
  if (host.buDewiWalkState === 'arriving' || host.buDewiWalkState === 'leaving') {
    const target = route[host.buDewiRouteIdx];
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.14) {
      pos.set(target.x, target.y, target.z);
      if (host.buDewiWalkState === 'arriving') {
        if (host.buDewiRouteIdx < lastIdx) {
          host.buDewiRouteIdx++;
        } else {
          host.buDewiWalkState = 'present';
          rig.setWalking(false);
          rig.group.rotation.y = Math.PI;
        }
      } else {
        if (host.buDewiRouteIdx > 0) {
          host.buDewiRouteIdx--;
        } else {
          host.buDewiWalkState = 'away';
          rig.setWalking(false);
          rig.group.visible = false;
        }
      }
    } else {
      const step = Math.min(dist, dt * 1.35);
      pos.x += (dx / dist) * step;
      pos.z += (dz / dist) * step;
      pos.y += (target.y - pos.y) * Math.min(1, dt * 6);
      rig.group.rotation.y = Math.atan2(dx, dz);
      rig.setWalking(true);
    }
  }
  const buDewiWalkingOutside =
    host.buDewiWalkState === 'arriving' || host.buDewiWalkState === 'leaving';
  rig.setUmbrella(host.isRaining && buDewiWalkingOutside, 0xd97706);
}
