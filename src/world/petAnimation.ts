import * as THREE from 'three';

const poses = ['Idle', 'Walk', 'Play', 'Sit', 'Sleep'] as const;
export type PetPose = (typeof poses)[number];

export function createPetAnimation(model: THREE.Object3D, clips: THREE.AnimationClip[]) {
  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map<PetPose, THREE.AnimationAction>();
  for (const pose of poses) {
    const clip = clips.find(c => c.name === pose);
    if (!clip) return undefined;
    actions.set(pose, mixer.clipAction(clip));
  }
  let active: THREE.AnimationAction | undefined;
  return {
    step(pose: PetPose, dt: number, cyclesPerSecond?: number) {
      const action = actions.get(pose);
      if (!action) return;
      if (action !== active) {
        action.reset().setEffectiveWeight(1);
        if (active) action.crossFadeFrom(active, pose === 'Sleep' || pose === 'Sit' ? 0.36 : 0.22, false);
        active = action.play();
      }
      action.timeScale = cyclesPerSecond === undefined ? 1 : action.getClip().duration * cyclesPerSecond;
      mixer.update(dt);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
    },
  };
}
