// Rotasi warga trotoar: mengganti rig warga tiap 35 detik dengan spesimen pool
// yang belum terpakai (plus pewarnaan tint) supaya jalanan tetap hidup. Dipisah
// dari KosWorld; host menyediakan daftar warga, pool spesimen, & aksi scene.

import { setRigBounds } from './rigBounds.ts';
import { disposeObject3D } from './disposeObject.ts';
import * as THREE from 'three';
import { quaterniusChars, type AnimatedFbxCharacter } from './QuaterniusCharacterLoader';
import { tagInteractable } from './kosUtils';
import type { StreetWalkerSpec } from './streetWalkers';

export interface StreetWalkerEntity {
  id: string;
  rig: AnimatedFbxCharacter;
  umbrellaColor: number;
  dir: 1 | -1;
  laneZ: number;
  spawnT: number;
  kresekMesh: THREE.Group;
  poolIdx: number;
  swapping?: boolean;
}

/** Bagian KosWorld yang dibaca & ditulis rotasi warga trotoar. */
export interface StreetWalkerSwapHost {
  readonly scene: THREE.Scene;
  readonly interactables: THREE.Object3D[];
  readonly streetWalkers: StreetWalkerEntity[];
  readonly streetWalkerPool: readonly StreetWalkerSpec[];
  streetWalkerCursor: number;
  lastWalkerRotateAt: number;
  readonly talkingStreetNpcId: string | null;
  readonly isRaining: boolean;
  removeInteractable(obj: THREE.Object3D): void;
}

/** Warnai seluruh material mesh warga dengan warna tint (material hasil klon ditandai agar bisa dibuang). */
export function applyWalkerTintColor(root: THREE.Object3D, tintHex: number): void {
  const tintColor = new THREE.Color(tintHex);
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.material || obj.name === '__contactShadow') return;
    const applyTint = (m: THREE.Material) => {
      const cloned = m.clone();
      cloned.userData.__walkerTintClone = true;
      if ('color' in cloned && cloned.color instanceof THREE.Color) {
        cloned.color.multiply(tintColor);
      }
      return cloned;
    };
    obj.material = Array.isArray(obj.material)
      ? obj.material.map(applyTint)
      : applyTint(obj.material);
  });
}

export function disposeWalkerTint(root: THREE.Object3D): void {
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) if (mat.userData.__walkerTintClone) mat.dispose();
  });
}

/** Ganti rig satu warga trotoar dengan spesimen pool berikutnya (dibatasi sekali per 35 detik). */
export function rotateStreetWalkerFor(host: StreetWalkerSwapHost, w: StreetWalkerEntity, spawnX: number): void {
  if (w.swapping || host.talkingStreetNpcId === w.id) return;
  // Throttle SkinnedMesh cloning to at most once every 35s to prevent periodic GC/skeleton-clone micro-stutters!
  const nowMs = performance.now();
  if (nowMs - host.lastWalkerRotateAt < 35_000) return;
  host.lastWalkerRotateAt = nowMs;
  const activePoolIdxs = new Set(host.streetWalkers.map((item) => item.poolIdx));
  let nextIdx = -1;
  for (let step = 0; step < host.streetWalkerPool.length; step++) {
    const candidate = (host.streetWalkerCursor + step) % host.streetWalkerPool.length;
    if (!activePoolIdxs.has(candidate)) {
      nextIdx = candidate;
      host.streetWalkerCursor = (candidate + 1) % host.streetWalkerPool.length;
      break;
    }
  }
  if (nextIdx < 0) return;

  const spec = host.streetWalkerPool[nextIdx];
  w.swapping = true;
  quaterniusChars
    .createAsync({
      gender: spec.gender,
      streetUmbrella: true,
      outfitStyle: spec.gender === 'female' ? 'polo' : 'shirt',
      bodyBuild: 42,
      heightRatio: 48,
      accessory: 'none',
      skinColor: 0xe6b89c,
      hairColor: 0x1c1917,
      shirtColor: spec.shirt,
      pantsColor: 0x334155,
      customGlbUrl: spec.glb,
      customGlbHeight: spec.glbHeight,
    })
    .then((newRig) => {
      w.swapping = false;
      if (!w.rig.group.visible || host.talkingStreetNpcId === w.id || !host.streetWalkers.includes(w)) {
        newRig.dispose?.();
        return;
      }
      applyWalkerTintColor(newRig.group, spec.tint);
      // Remove previous rig cleanly (dispose only cloned materials; geometries & textures are shared in cache)
      const oldGroup = w.rig.group;
      // Each clone owns the mixer and skeleton texture, even when every
      // character in the pool has already been cached.
      w.rig.dispose?.();
      host.removeInteractable(oldGroup);
      oldGroup.remove(w.kresekMesh);
      host.scene.remove(oldGroup);
      const umbrella = oldGroup.getObjectByName('streetUmbrella');
      if (umbrella) {
        umbrella.removeFromParent();
        disposeObject3D(umbrella);
      }
      disposeWalkerTint(oldGroup);

      newRig.group.position.set(spawnX, 0.12, w.laneZ);
      newRig.group.rotation.y = w.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      newRig.setWalking(true);
      setRigBounds(newRig.group, spec.glbHeight);
      newRig.setUmbrella(host.isRaining, w.umbrellaColor);
      tagInteractable(newRig.group, {
        id: w.id,
        kind: 'street_npc',
        label: `Ngobrol dengan ${spec.name} (${spec.role})`,
        npcName: spec.name,
        npcRole: spec.role,
        npcModel: { gender: spec.gender, glb: spec.glb, height: spec.glbHeight, tint: spec.tint },
      });
      newRig.group.add(w.kresekMesh);
      host.scene.add(newRig.group);
      host.interactables.push(newRig.group);
      w.rig = newRig;
      w.poolIdx = nextIdx;
      w.spawnT = 1;
    })
    .catch(() => {
      w.swapping = false;
    });
}
