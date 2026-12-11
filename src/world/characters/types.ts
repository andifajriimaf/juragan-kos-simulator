import type * as THREE from 'three';
import type { HeadAccessory, OutfitStyle } from '../../types';

export type CharacterGesture = 'wave' | 'knock' | 'repair' | 'nod' | 'shake' | 'celebrate';

export interface AnimatedFbxCharacter {
  group: THREE.Group;
  isWalking: boolean;
  isSitting: boolean;
  setWalking: (walking: boolean) => void;
  setSitting: (sitting: boolean) => void;
  setCarrying: (carrying: boolean) => void;
  setUmbrella: (visible: boolean, canopyHex?: number) => void;
  setRaincoat?: (visible: boolean, colorHex?: number) => void;
  setBuildAndHeight: (bodyBuild: number, heightRatio: number) => void;
  playGesture?: (gesture: CharacterGesture, duration?: number) => void;
  setLookTarget?: (worldPos: THREE.Vector3 | null) => void;
  update: (dt: number) => void;
  /** Releases AnimationMixer bindings/actions when this rig is removed. GPU buffers are shared with cached GLB templates and stay alive. */
  dispose?: () => void;
}

export interface QuaterniusCharOptions {
  gender: 'male' | 'female';
  outfitStyle: OutfitStyle;
  bodyBuild?: number; // 0 (Ramping) .. 100 (Berisi)
  heightRatio?: number; // 0 (Mungil) .. 100 (Tinggi)
  accessory?: HeadAccessory;
  skinColor: number;
  hairColor: number;
  shirtColor: number;
  pantsColor: number;
  isIbuKos?: boolean;
  isBapakKos?: boolean;
  isPakRw?: boolean;
  isOjol?: boolean;
  customGlbUrl?: string;
  customGlbHeight?: number;
  /** Keep the feet planted every frame (used by the player). */
  dynamicGrounding?: boolean;
}

export interface RiggedGlbBundle {
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
}
