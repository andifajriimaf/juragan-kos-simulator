import type { Object3D } from 'three';
import type { CharacterGesture } from './types';

type Bone = Object3D | null;
type Aim = (bone: Bone, child: Bone, x: number, y: number, z: number, weight: number) => void;
interface Arms { bArmR: Bone; bForeR: Bone; bHandR: Bone; bArmL: Bone; bForeL: Bone; bHandL: Bone }

export function gestureEnvelope(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  const edge = Math.max(0, Math.min(1, progress / 0.2, (1 - progress) / 0.22));
  return edge * edge * (3 - 2 * edge);
}

/** Distinct, rig-independent upper-body actions; returns additive head pitch. */
export function applySocialGesture(kind: CharacterGesture, p: number, bones: Arms, aim: Aim): number {
  const w = gestureEnvelope(p);
  const { bArmR, bForeR, bHandR, bArmL, bForeL, bHandL } = bones;
  const cycle = Math.sin(p * Math.PI * 6);
  switch (kind) {
    case 'knock':
      aim(bArmR, bForeR, -0.13, -0.18, 0.96, w);
      aim(bForeR, bHandR, 0.13, 0.55 - cycle * 0.23, 0.83 + cycle * 0.12, w);
      return -0.06 * w;
    case 'repair':
      aim(bArmR, bForeR, -0.10, -0.47, 0.88, w);
      aim(bForeR, bHandR, 0.38 + cycle * 0.12, 0.15, 0.90, w);
      aim(bArmL, bForeL, 0.10, -0.54, 0.83, w);
      aim(bForeL, bHandL, -0.32, 0.05, 0.95, w);
      return 0.20 * w;
    case 'nod':
      return (0.12 + 0.16 * Math.sin(p * Math.PI * 4)) * w;
    case 'shake':
      aim(bArmR, bForeR, -0.10, -0.55 + cycle * 0.10, 0.84, w);
      aim(bForeR, bHandR, 0.18, -0.05 + cycle * 0.18, 0.97, w);
      return 0.07 * w;
    case 'celebrate':
      aim(bArmR, bForeR, -0.62, 0.40 + cycle * 0.13, 0.66, w);
      aim(bForeR, bHandR, -0.22, 0.90, 0.36, w);
      aim(bArmL, bForeL, 0.62, 0.40 - cycle * 0.13, 0.66, w);
      aim(bForeL, bHandL, 0.22, 0.90, 0.36, w);
      return -0.12 * w;
    default:
      return 0;
  }
}
