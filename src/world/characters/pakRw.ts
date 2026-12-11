import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AnimatedFbxCharacter, CharacterGesture, QuaterniusCharOptions, RiggedGlbBundle } from './types';
import { computeSkinnedBox3 } from './modelUtils';

export function createPakRw(
  bundle: RiggedGlbBundle,
  _opts: QuaterniusCharOptions
): AnimatedFbxCharacter {
  const root = new THREE.Group();
  const cloned = SkeletonUtils.clone(bundle.scene) as THREE.Group;
  cloned.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.metalness = 0;
          mat.roughness = Math.max(mat.roughness, 0.55);
        }
      }
    }
  });

  // Normalize Pak RW to 1.70m standing height and ground feet cleanly at y = 0
  const box = computeSkinnedBox3(cloned);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const sc = size.y > 0.01 ? 1.7 / size.y : 1;
  cloned.scale.setScalar(sc);
  cloned.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
  root.add(cloned);

  const mixer = new THREE.AnimationMixer(cloned);
  const clipIdle = bundle.clips.find((c) => /idle/i.test(c.name)) ?? bundle.clips[0];
  const clipWalk = bundle.clips.find((c) => /walk/i.test(c.name)) ?? clipIdle;
  const clipWave = bundle.clips.find((c) => /wave/i.test(c.name)) ?? clipIdle;

  const actIdle = clipIdle ? mixer.clipAction(clipIdle) : null;
  const actWalk = clipWalk ? mixer.clipAction(clipWalk) : null;
  const actWave = clipWave ? mixer.clipAction(clipWave) : null;

  let currentAct: THREE.AnimationAction | null = null;
  const switchAction = (next: THREE.AnimationAction | null, fade = 0.22) => {
    if (!next || next === currentAct) return;
    next.reset().setEffectiveWeight(1).play();
    if (currentAct) currentAct.crossFadeTo(next, fade, false);
    currentAct = next;
  };
  switchAction(actIdle, 0.01);

  let walking = false;
  let sitting = false;
  let gestureTimer = 0;

  const character: AnimatedFbxCharacter = {
    group: root,
    isWalking: false,
    isSitting: false,
    setWalking(w: boolean) {
      walking = w;
      character.isWalking = w;
      if (gestureTimer <= 0) switchAction(w ? actWalk : actIdle);
    },
    setSitting(s: boolean) {
      sitting = s;
      character.isSitting = s;
    },
    setCarrying(_c: boolean) {},
    setUmbrella(_visible: boolean) {},
    setBuildAndHeight(_bodyBuild: number, _heightRatio: number) {},
    playGesture(_gesture: CharacterGesture, duration = 1.4) {
      gestureTimer = duration;
      switchAction(actWave, 0.16);
    },
    update(dt: number) {
      const safeDt = Math.min(dt, 0.05);
      if (gestureTimer > 0) {
        gestureTimer = Math.max(0, gestureTimer - safeDt);
        if (gestureTimer <= 0) {
          switchAction(walking ? actWalk : actIdle, 0.22);
        }
      }
      mixer.update(safeDt);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    },
  };
  return character;
}
