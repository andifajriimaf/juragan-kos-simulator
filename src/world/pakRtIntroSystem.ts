// Animasi cutscene 3D Pak RT Hendra: mendekat ke Juragan -> menyapa -> menyingkir
// melewati Juragan -> keluar pagar -> menyusuri trotoar. Dipisah dari KosWorld.

import * as THREE from 'three';
import type { GameState } from '../types';
import type { AnimatedFbxCharacter } from './QuaterniusCharacterLoader';

export type PakRtPhase =
  | 'idle'
  | 'approach'
  | 'talking'
  | 'leaving_sidestep'
  | 'leaving_gate'
  | 'leaving_sidewalk'
  | 'done';

/** Bagian KosWorld yang dibaca & ditulis cutscene Pak RT. */
export interface PakRtIntroHost {
  readonly scene: THREE.Scene;
  pakRtRig: AnimatedFbxCharacter | null;
  pakRtBadge: THREE.Sprite | null;
  pakRtPhase: PakRtPhase;
  pakRtOnArrived: (() => void) | null;
  pakRtOnLeft: (() => void) | null;
  pakRtLeftNotified: boolean;
}

export function updatePakRtIntroState(
  host: PakRtIntroHost,
  dt: number,
  elapsed: number,
  state: GameState
): void {
  // Animate 3D Pak RT Hendra Intro Cutscene (approach Juragan -> talk -> walk out gate & down sidewalk!)
  if (host.pakRtRig) {
    host.pakRtRig.setUmbrella(state.weather === 'rain', 0x7c2d12);
    host.pakRtRig.update(dt);
    const pos = host.pakRtRig.group.position;
    if (host.pakRtPhase === 'approach') {
      const tx = 0.0;
      const tz = 2.35;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.14) {
        const step = Math.min(d, dt * 1.65);
        pos.x += (dx / d) * step;
        pos.z += (dz / d) * step;
        host.pakRtRig.group.rotation.y = Math.atan2(dx, dz);
        host.pakRtRig.setWalking(true);
      } else {
        pos.set(tx, 0.02, tz);
        host.pakRtRig.group.rotation.y = 0; // face Juragan at z ~ 3.65
        host.pakRtRig.setWalking(false);
        host.pakRtRig.playGesture?.('wave', 1.2);
        host.pakRtPhase = 'talking';
        const cb = host.pakRtOnArrived;
        host.pakRtOnArrived = null;
        cb?.();
      }
    } else if (host.pakRtPhase === 'leaving_sidestep') {
      // Step cleanly around Juragan (standing at x = 0, z = 3.72) without ever colliding/clipping!
      const tx = -1.05;
      const tz = 3.95;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.16) {
        const step = Math.min(d, dt * 1.85);
        pos.x += (dx / d) * step;
        pos.z += (dz / d) * step;
        host.pakRtRig.group.rotation.y = Math.atan2(dx, dz);
        host.pakRtRig.setWalking(true);
      } else {
        host.pakRtPhase = 'leaving_gate';
      }
    } else if (host.pakRtPhase === 'leaving_gate') {
      const tx = -0.35;
      const tz = 6.95;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.2) {
        const step = Math.min(d, dt * 1.9);
        pos.x += (dx / d) * step;
        pos.z += (dz / d) * step;
        host.pakRtRig.group.rotation.y = Math.atan2(dx, dz);
        host.pakRtRig.setWalking(true);
      } else {
        pos.y = 0.13;
        host.pakRtPhase = 'leaving_sidewalk';
      }
    } else if (host.pakRtPhase === 'leaving_sidewalk') {
      const tx = 17.8;
      const tz = 6.95;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const d = Math.hypot(dx, dz);
      const step = Math.min(d, dt * 2.1);
      pos.x += (dx / (d || 1)) * step;
      pos.z += (dz / (d || 1)) * step;
      host.pakRtRig.group.rotation.y = Math.atan2(dx, dz);
      host.pakRtRig.setWalking(true);
      if (!host.pakRtLeftNotified && pos.x >= 5.2) {
        host.pakRtLeftNotified = true;
        const cb = host.pakRtOnLeft;
        host.pakRtOnLeft = null;
        cb?.();
      }
      if (pos.x >= 17.2) {
        host.scene.remove(host.pakRtRig.group);
        host.pakRtRig = null;
        host.pakRtBadge = null;
        host.pakRtPhase = 'done';
      }
    }
    if (host.pakRtBadge) {
      host.pakRtBadge.position.y = 2.38 + Math.sin(elapsed * 3.5) * 0.05;
    }
  }

}
