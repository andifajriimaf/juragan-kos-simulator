import type * as THREE from 'three';
import type { HeadAccessory, OutfitStyle } from '../../types';

export type CharacterGesture =
  | 'wave'
  | 'knock'
  | 'repair'
  | 'router'
  | 'bulb'
  | 'drop'
  | 'nod'
  | 'shake'
  | 'celebrate'
  | 'sweep'
  | 'water'
  | 'eat'
  | 'wipe'
  | 'fry'
  | 'sip'
  | 'serve_coffee'
  | 'pet';
export type CarryStyle = 'two_hand' | 'one_hand';
export type FishingPose = 'casting' | 'waiting' | 'bite' | 'reeling' | 'caught';

export interface AnimatedFbxCharacter {
  group: THREE.Group;
  isWalking: boolean;
  isSitting: boolean;
  /** Height of the underside of the seated thighs above the character origin. */
  readonly seatContactY?: number;
  setWalking: (walking: boolean) => void;
  setSprinting?: (sprinting: boolean) => void;
  setHoldingPhone?: (holding: boolean, instant?: boolean) => void;
  setSitting: (sitting: boolean) => void;
  /** Pose tidur prosedural: duduk di tepi kasur (0..1) & telentang rileks (0..1). */
  setSleepPose?: (sitBlend: number, lieBlend: number) => void;
  /** Duduk sambil nunggang motor: kedua tangan menggenggam stang. */
  setRiding?: (riding: boolean) => void;
  setCarrying: (carrying: boolean, style?: CarryStyle) => void;
  /** Pose memegang joran pancing dengan dua tangan selama animasi mancing berjalan. */
  setFishingPose?: (pose: FishingPose | null, tension?: number) => void;
  setUmbrella: (visible: boolean, canopyHex?: number) => void;
  setRaincoat?: (visible: boolean, colorHex?: number) => void;
  setBuildAndHeight: (bodyBuild: number, heightRatio: number) => void;
  readonly activeGesture?: CharacterGesture | null;
  playGesture?: (gesture: CharacterGesture, duration?: number) => void;
  setLookTarget?: (worldPos: THREE.Vector3 | null) => void;
  /** Writes the character-local palm position of left/right hand into `out` (zero allocation). */
  getHandPosition?: (side: 'left' | 'right', out: THREE.Vector3) => boolean;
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
  walkerTint?: number;
  streetUmbrella?: boolean;
  /** Keep the feet planted every frame (used by the player). */
  dynamicGrounding?: boolean;
}

export interface RiggedGlbBundle {
  modelUrl?: string;
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
}
