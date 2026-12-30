// Animasi cutscene 3D Pak RT Hendra: mendekat ke Juragan -> menyapa -> menyingkir
// melewati Juragan -> keluar pagar -> menyusuri trotoar. Dipisah dari KosWorld.

import * as THREE from 'three';
import type { GameState } from '../types';
import { quaterniusChars, type AnimatedFbxCharacter } from './QuaterniusCharacterLoader';
import { makeBadgeSprite } from './kosUtils';
import { isReducedMotionActive } from '../ui/settings/motionPref.ts';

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
  pakRtReqId: number;
  pakRtRig: AnimatedFbxCharacter | null;
  pakRtBadge: THREE.Sprite | null;
  pakRtPhase: PakRtPhase;
  pakRtOnArrived: (() => void) | null;
  pakRtOnLeft: (() => void) | null;
  pakRtLeftNotified: boolean;
}

/** Mulai cutscene Pak RT: buang rig lama, lalu muat rig baru & berjalan mendekat. */
export function startPakRtIntroState(host: PakRtIntroHost, onArrived: () => void, atGate = false): void {
  if (host.pakRtRig) {
    host.scene.remove(host.pakRtRig.group);
    host.pakRtRig = null;
    host.pakRtBadge = null;
  }
  host.pakRtPhase = 'approach';
  host.pakRtOnArrived = onArrived;
  host.pakRtOnLeft = null;
  host.pakRtLeftNotified = false;
  const reqId = ++host.pakRtReqId;
  quaterniusChars
    .createAsync({
      gender: 'male',
      outfitStyle: 'batik',
      accessory: 'peci',
      skinColor: 0xd9a074,
      hairColor: 0x334155,
      shirtColor: 0x7c2d12,
      pantsColor: 0x1e293b,
      bodyBuild: 62,
      heightRatio: 52,
      isPakRw: true,
    })
    .then((rig) => {
      if (reqId !== host.pakRtReqId) {
        rig.dispose?.();
        return;
      }
      rig.group.position.set(0.2, 0.02, -0.45);
      rig.group.rotation.y = 0;
      rig.setWalking(true);
      // Kurangi Animasi: Pak RT langsung berdiri di depan Juragan tanpa jalan mendekat.
      if (atGate || isReducedMotionActive()) {
        rig.group.position.set(0, 0.02, 2.35);
        rig.setWalking(false);
      }

      const badge = makeBadgeSprite('PAK RT', '#d97706');
      badge.position.set(0, 2.38, 0);
      rig.group.add(badge);

      host.scene.add(rig.group);
      host.pakRtRig = rig;
      host.pakRtBadge = badge;
    })
    .catch(() => {
      if (reqId === host.pakRtReqId) onArrived();
    });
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
    const reduced = isReducedMotionActive();
    const pos = host.pakRtRig.group.position;
    if (host.pakRtPhase === 'approach') {
      const tx = 0.0;
      const tz = 2.35;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.14 && !reduced) {
        const step = Math.min(d, dt * 1.65);
        pos.x += (dx / d) * step;
        pos.z += (dz / d) * step;
        host.pakRtRig.group.rotation.y = Math.atan2(dx, dz);
        host.pakRtRig.setWalking(true);
      } else {
        pos.set(tx, 0.02, tz);
        host.pakRtRig.group.rotation.y = 0; // face Juragan at z ~ 3.65
        host.pakRtRig.setWalking(false);
        if (!reduced) host.pakRtRig.playGesture?.('wave', 1.2);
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
      if (d > 0.16 && !reduced) {
        const step = Math.min(d, dt * 1.85);
        pos.x += (dx / d) * step;
        pos.z += (dz / d) * step;
        host.pakRtRig.group.rotation.y = Math.atan2(dx, dz);
        host.pakRtRig.setWalking(true);
      } else {
        pos.x = tx;
        pos.z = tz;
        host.pakRtRig.setWalking(false);
        host.pakRtPhase = 'leaving_gate';
      }
    } else if (host.pakRtPhase === 'leaving_gate') {
      const tx = -0.35;
      const tz = 6.95;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.2 && !reduced) {
        const step = Math.min(d, dt * 1.9);
        pos.x += (dx / d) * step;
        pos.z += (dz / d) * step;
        host.pakRtRig.group.rotation.y = Math.atan2(dx, dz);
        host.pakRtRig.setWalking(true);
      } else {
        pos.set(tx, 0.13, tz);
        host.pakRtPhase = 'leaving_sidewalk';
      }
    } else if (host.pakRtPhase === 'leaving_sidewalk') {
      const tx = 17.8;
      const tz = 6.95;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.2 && !reduced) {
        const step = Math.min(d, dt * 2.1);
        pos.x += (dx / (d || 1)) * step;
        pos.z += (dz / (d || 1)) * step;
        host.pakRtRig.group.rotation.y = Math.atan2(dx, dz);
        host.pakRtRig.setWalking(true);
      } else {
        pos.x = tx;
        pos.z = tz;
        host.pakRtRig.setWalking(false);
      }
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
      host.pakRtBadge.position.y = 2.38 + (reduced ? 0 : Math.sin(elapsed * 3.5) * 0.05);
    }
  }

}
