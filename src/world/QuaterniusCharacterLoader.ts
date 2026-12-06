import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  HeadAccessory,
  OutfitStyle,
  PlayerAppearance,
} from '../types';

const batikTexLoader = new THREE.TextureLoader();
let cachedIbuKosBatikTex: THREE.Texture | null = null;
let cachedIbuKosFaceTex: THREE.Texture | null = null;
function getIbuKosBatikTexture(): THREE.Texture {
  if (!cachedIbuKosBatikTex) {
    cachedIbuKosBatikTex = batikTexLoader.load('./textures/ibu_kos_batik_swatch.jpg');
    cachedIbuKosBatikTex.colorSpace = THREE.SRGBColorSpace;
    cachedIbuKosBatikTex.wrapS = THREE.RepeatWrapping;
    cachedIbuKosBatikTex.wrapT = THREE.RepeatWrapping;
    cachedIbuKosBatikTex.repeat.set(2.8, 2.8);
  }
  return cachedIbuKosBatikTex;
}
function getIbuKosFaceTexture(): THREE.Texture {
  if (!cachedIbuKosFaceTex) {
    cachedIbuKosFaceTex = batikTexLoader.load('./textures/ibu_kos_face.png');
    cachedIbuKosFaceTex.colorSpace = THREE.SRGBColorSpace;
  }
  return cachedIbuKosFaceTex;
}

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
}

type ModelKey =
  | 'male_polo'
  | 'male_shirt'
  | 'male_hoodie'
  | 'male_batik'
  | 'female_polo'
  | 'female_shirt'
  | 'female_hoodie'
  | 'female_batik';

// Quaternius Ultimate Modular Characters (sculpted creases, sneakers, collars, layered hair!)
const MODEL_PATHS: Record<ModelKey, string> = {
  male_polo: './models/chars/Casual.fbx',
  male_shirt: './models/chars/Casual2.fbx',
  male_hoodie: './models/chars/Adventurer.fbx',
  male_batik: './models/chars/Suit.fbx',
  female_polo: './models/chars/Smooth_Female_TankTop.fbx',
  female_shirt: './models/chars/Smooth_Female_Casual.fbx',
  female_hoodie: './models/chars/Smooth_Female_Alternative.fbx',
  female_batik: './models/chars/Smooth_Female_Dress.fbx',
};

const ANIMATIONS_PATH = './models/chars/Modular_Animations.fbx';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function computeBodyProfile(bodyBuild: number) {
  const t = Math.max(0, Math.min(1, bodyBuild / 100));
  if (t <= 0.5) {
    const k = t / 0.5;
    return {
      hipsX: lerp(0.84, 1.05, k),
      hipsZ: lerp(0.84, 1.06, k),
      abdomenX: lerp(0.92, 1.04, k),
      abdomenZ: lerp(0.9, 1.06, k),
      torsoX: lerp(0.98, 0.99, k),
      torsoZ: lerp(0.96, 0.99, k),
      armThickness: lerp(0.88, 1.02, k),
      armSpread: lerp(0.0, 0.03, k),
      headScale: lerp(1.06, 1.08, k),
    };
  }
  const k = (t - 0.5) / 0.5;
  return {
    hipsX: lerp(1.05, 1.32, k),
    hipsZ: lerp(1.06, 1.38, k),
    abdomenX: lerp(1.04, 1.24, k),
    abdomenZ: lerp(1.06, 1.44, k),
    torsoX: lerp(0.99, 0.78, k),
    torsoZ: lerp(0.99, 0.8, k),
    armThickness: lerp(1.02, 1.16, k),
    armSpread: lerp(0.03, 0.14, k),
    headScale: lerp(1.08, 1.12, k),
  };
}

function makeContactShadow(radius = 0.44): THREE.Mesh {
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({
      color: 0x1c140e,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  return shadow;
}

let fabricTexCache: THREE.CanvasTexture | null = null;
function getFabricTexture(): THREE.CanvasTexture {
  if (fabricTexCache) return fabricTexCache;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.025)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(x, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  fabricTexCache = tex;
  return tex;
}

function applyStylizedRim(mat: THREE.MeshStandardMaterial, rimStrength = 0.22) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: new THREE.Color(0xfff4dc) };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.fragmentShader =
      `uniform vec3 uRimColor;\nuniform float uRimStrength;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      vec3 viewDirRim = normalize(vViewPosition);
      float fresnel = pow(1.0 - clamp(dot(normalize(normal), viewDirRim), 0.0, 1.0), 2.4);
      gl_FragColor.rgb += uRimColor * fresnel * uRimStrength;
      #include <dithering_fragment>
      `
    );
  };
  mat.customProgramCacheKey = () => `stylized_rim_${rimStrength}`;
}

function recolorModularMaterial(
  mat: THREE.Material,
  meshName: string,
  opts: QuaterniusCharOptions
): THREE.Material {
  const mName = (mat.name || '').toLowerCase();
  const part = meshName.toLowerCase();
  const matWithColor = mat as THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
  const baseColor =
    'color' in matWithColor && matWithColor.color
      ? (matWithColor.color as THREE.Color).clone()
      : new THREE.Color(0xffffff);

  const std = new THREE.MeshStandardMaterial({
    name: mat.name,
    color: baseColor,
    roughness: 0.64,
    metalness: 0.02,
  });

  if (mName.includes('skin')) {
    const shade = mName.includes('darker') ? 0.92 : 1.0;
    std.color.setHex(opts.skinColor).multiplyScalar(shade);
    std.roughness = 0.48;
    std.emissive.setHex(opts.skinColor).multiplyScalar(0.06);
    applyStylizedRim(std, 0.24);
  } else if (mName.includes('eyebrow')) {
    if (opts.gender === 'female') {
      // Softer warm-brown eyebrows for female characters instead of harsh blocky male brows
      std.color.setHex(opts.hairColor).lerp(new THREE.Color(0x5c4033), 0.35);
      std.roughness = 0.62;
    } else {
      std.color.setHex(opts.hairColor);
      std.roughness = 0.54;
    }
    applyStylizedRim(std, 0.22);
  } else if (mName.includes('hair')) {
    std.color.setHex(opts.hairColor);
    std.roughness = 0.54;
    applyStylizedRim(std, 0.28);
  } else if (mName === 'eye' || mName === 'eyes') {
    std.color.setHex(0x181412);
    std.roughness = 0.16;
  } else if (mName.includes('dress')) {
    if (opts.isIbuKos) {
      std.color.setHex(0xffffff);
      std.map = getIbuKosBatikTexture();
      std.roughness = 0.76;
    } else {
      std.color.setHex(opts.shirtColor);
      std.map = getFabricTexture();
      std.roughness = 0.72;
    }
    applyStylizedRim(std, 0.2);
  } else if (mName.includes('shirt') || mName.includes('top') || part.includes('body')) {
    if (opts.isIbuKos) {
      std.color.setHex(0xffffff);
      std.map = getIbuKosBatikTexture();
      std.roughness = 0.76;
    } else if (mName === 'white' && part.includes('suit')) {
      // Keep white inner shirt/collar crisp on Suit, recolor primary top to shirtColor
      std.color.setHex(0xf8fafc);
    } else if (mName === 'tie') {
      std.color.setHex(opts.shirtColor).offsetHSL(0.08, 0.15, 0.1);
    } else {
      std.color.setHex(opts.shirtColor);
      std.map = getFabricTexture();
      std.roughness = 0.72;
    }
    applyStylizedRim(std, 0.2);
  } else if (mName.includes('pant') || part.includes('legs')) {
    if (opts.isIbuKos) {
      std.color.setHex(0xffffff);
      std.map = getIbuKosBatikTexture();
      std.roughness = 0.78;
    } else {
      std.color.setHex(opts.pantsColor);
      std.map = getFabricTexture();
      std.roughness = 0.78;
    }
    applyStylizedRim(std, 0.14);
  } else if (mName.includes('shoe') || part.includes('feet')) {
    if (opts.isIbuKos) {
      std.color.setHex(0x7c3aed); // Iconic purple flip-flops (sandal jepit ungu)
    } else if (mName === 'white') {
      // Keep sneaker white soles crisp, tint shoe upper subtly
      std.color.setHex(0xf8fafc);
    } else {
      std.color.setHex(opts.shirtColor).offsetHSL(0, -0.2, -0.18);
    }
    std.roughness = 0.45;
    applyStylizedRim(std, 0.18);
  } else {
    applyStylizedRim(std, 0.16);
  }

  return std;
}

function buildHeadAccessory(accessory: HeadAccessory, accentColor: number): THREE.Group | null {
  if (accessory === 'none') return null;
  const g = new THREE.Group();
  if (accessory === 'glasses') {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.25,
      metalness: 0.3,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: 0.38,
    });

    const leftRim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.007, 10, 20), frameMat);
    leftRim.position.set(-0.054, 0.095, 0.12);
    g.add(leftRim);

    const rightRim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.007, 10, 20), frameMat);
    rightRim.position.set(0.054, 0.095, 0.12);
    g.add(rightRim);

    const leftLens = new THREE.Mesh(new THREE.CircleGeometry(0.04, 16), lensMat);
    leftLens.position.set(-0.054, 0.095, 0.119);
    g.add(leftLens);

    const rightLens = new THREE.Mesh(new THREE.CircleGeometry(0.04, 16), lensMat);
    rightLens.position.set(0.054, 0.095, 0.119);
    g.add(rightLens);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.009, 0.009), frameMat);
    bridge.position.set(0, 0.099, 0.122);
    g.add(bridge);
  } else if (accessory === 'cap') {
    const capMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.65,
    });
    applyStylizedRim(capMat, 0.22);

    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
      capMat
    );
    crown.position.set(0, 0.145, -0.005);
    crown.scale.set(0.98, 0.88, 1.08);
    g.add(crown);

    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.124, 0.132, 0.014, 18, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      capMat
    );
    brim.position.set(0, 0.148, 0.062);
    brim.rotation.x = 0.14;
    g.add(brim);

    const button = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), capMat);
    button.position.set(0, 0.258, -0.005);
    g.add(button);
  } else if (accessory === 'peci') {
    const peciMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.82,
    });
    const goldTrim = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.35,
      metalness: 0.45,
    });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.12, 0.115, 22), peciMat);
    body.scale.set(0.94, 1, 1.14);
    body.position.set(0, 0.215, -0.006);
    g.add(body);

    const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.1215, 0.1215, 0.013, 22), goldTrim);
    trim.scale.set(0.94, 1, 1.14);
    trim.position.set(0, 0.164, -0.006);
    g.add(trim);
  }

  return g;
}

class QuaterniusCharacterManager {
  private loader = new FBXLoader();
  private cache = new Map<ModelKey, THREE.Group>();
  private loading = new Map<ModelKey, Promise<THREE.Group>>();
  private sharedAnims: THREE.AnimationClip[] | null = null;
  private animLoading: Promise<THREE.AnimationClip[]> | null = null;

  private getKey(gender: 'male' | 'female', outfitStyle: OutfitStyle): ModelKey {
    return `${gender}_${outfitStyle}` as ModelKey;
  }

  private async loadSharedAnimations(): Promise<THREE.AnimationClip[]> {
    if (this.sharedAnims) return this.sharedAnims;
    if (this.animLoading) return this.animLoading;
    this.animLoading = this.loader.loadAsync(ANIMATIONS_PATH).then((fbx) => {
      const clips = (fbx.animations || []).map((clip) => {
        const cloned = clip.clone();
        // Strip scale, position, and Foot bone tracks (Modular_Animations Foot roll is 180° inverted vs character mesh rest pose!)
        cloned.tracks = cloned.tracks.filter(
          (t) =>
            !t.name.endsWith('.scale') &&
            !t.name.endsWith('.position') &&
            !t.name.includes('Foot')
        );
        return cloned;
      });
      this.sharedAnims = clips;
      return clips;
    });
    return this.animLoading;
  }

  public async preloadCore(): Promise<void> {
    await Promise.all([
      this.loadSharedAnimations(),
      this.loadModel('male_polo'),
      this.loadModel('female_polo'),
    ]);
  }

  public async loadModel(key: ModelKey): Promise<THREE.Group> {
    const existing = this.cache.get(key);
    if (existing) return existing;

    const inflight = this.loading.get(key);
    if (inflight) return inflight;

    const p = this.loader.loadAsync(MODEL_PATHS[key]).then((fbx) => {
      this.cache.set(key, fbx);
      return fbx;
    });
    this.loading.set(key, p);
    return p;
  }

  private animeIbuKosCache: THREE.Group | null = null;
  private animeIbuKosLoading: Promise<THREE.Group> | null = null;
  private pakBudiCache: THREE.Group | null = null;
  private pakBudiLoading: Promise<THREE.Group> | null = null;
  private pakRwCache: { scene: THREE.Group; clips: THREE.AnimationClip[] } | null = null;
  private pakRwLoading: Promise<{ scene: THREE.Group; clips: THREE.AnimationClip[] }> | null = null;
  private ojolCache: { scene: THREE.Group; clips: THREE.AnimationClip[] } | null = null;
  private ojolLoading: Promise<{ scene: THREE.Group; clips: THREE.AnimationClip[] }> | null = null;
  private customGlbCache = new Map<string, { scene: THREE.Group; clips: THREE.AnimationClip[] }>();
  private customGlbLoading = new Map<string, Promise<{ scene: THREE.Group; clips: THREE.AnimationClip[] }>>();

  private async loadRiggedGlb(url: string): Promise<{ scene: THREE.Group; clips: THREE.AnimationClip[] }> {
    const cached = this.customGlbCache.get(url);
    if (cached) return cached;
    const inflight = this.customGlbLoading.get(url);
    if (inflight) return inflight;
    const gltfLoader = new GLTFLoader();
    const p = gltfLoader.loadAsync(url).then((gltf) => {
      const bundle = { scene: gltf.scene, clips: gltf.animations ?? [] };
      this.customGlbCache.set(url, bundle);
      return bundle;
    });
    this.customGlbLoading.set(url, p);
    return p;
  }

  private async loadOjol(): Promise<{ scene: THREE.Group; clips: THREE.AnimationClip[] }> {
    if (this.ojolCache) return this.ojolCache;
    if (this.ojolLoading) return this.ojolLoading;
    const gltfLoader = new GLTFLoader();
    this.ojolLoading = gltfLoader.loadAsync('./models/smooth/ojol-smooth.glb').then((gltf) => {
      this.ojolCache = { scene: gltf.scene, clips: gltf.animations ?? [] };
      return this.ojolCache;
    });
    return this.ojolLoading;
  }

  private createRiggedGlbNpc(
    bundle: { scene: THREE.Group; clips: THREE.AnimationClip[] },
    targetHeight = 1.7
  ): AnimatedFbxCharacter {
    const root = new THREE.Group();
    const cloned = SkeletonUtils.clone(bundle.scene) as THREE.Group;
    const isMobileDevice =
      (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) ||
      (typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
    cloned.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = !isMobileDevice;
        m.receiveShadow = true;
      }
    });

    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const sc = size.y > 0.01 ? targetHeight / size.y : 1;
    let baseClonedY = -box.min.y * sc;
    cloned.scale.setScalar(sc);
    cloned.position.set(-center.x * sc, baseClonedY, -center.z * sc);
    root.add(cloned);

    const findBone = (...names: string[]) => {
      for (const n of names) {
        const found = cloned.getObjectByName(n);
        if (found) return found;
      }
      return null;
    };

    const bThighL = findBone('thigh.L', 'LeftUpLeg', 'LeftLeg', 'mixamorigLeftUpLeg', 'mixamorig:LeftUpLeg');
    const bThighR = findBone('thigh.R', 'RightUpLeg', 'RightLeg', 'mixamorigRightUpLeg', 'mixamorig:RightUpLeg');
    const bShinL = findBone('shin.L', 'LeftLowerLeg', 'LeftLeg', 'mixamorigLeftLeg', 'mixamorig:LeftLeg');
    const bShinR = findBone('shin.R', 'RightLowerLeg', 'RightLeg', 'mixamorigRightLeg', 'mixamorig:RightLeg');
    const bArmL = findBone('upper_arm.L', 'LeftArm', 'mixamorigLeftArm', 'mixamorig:LeftArm');
    const bArmR = findBone('upper_arm.R', 'RightArm', 'mixamorigRightArm', 'mixamorig:RightArm');
    const bForeL = findBone('forearm.L', 'LeftForearm', 'LeftForeArm', 'mixamorigLeftForeArm', 'mixamorig:LeftForeArm');
    const bForeR = findBone('forearm.R', 'RightForearm', 'RightForeArm', 'mixamorigRightForeArm', 'mixamorig:RightForeArm');
    const bHandL = findBone('hand.L', 'LeftHand', 'mixamorigLeftHand', 'mixamorig:LeftHand');
    const bHandR = findBone('hand.R', 'RightHand', 'mixamorigRightHand', 'mixamorig:RightHand');
    const bFootL = findBone('foot.L', 'LeftFoot', 'mixamorigLeftFoot', 'mixamorig:LeftFoot', 'mixamorig:LeftToeBase');
    const bFootR = findBone('foot.R', 'RightFoot', 'mixamorigRightFoot', 'mixamorig:RightFoot', 'mixamorig:RightToeBase');
    const bHead = findBone('head', 'Head', 'mixamorigHead', 'mixamorig:Head');
    const isMixamoRig = Boolean(bArmL?.name.includes('mixamorig') || bThighL?.name.includes('mixamorig'));

    // Rig-agnostic helper: aims a limb bone cleanly in character-root space with optional slerp blend weight (zero arm pop!)
    const _vA = new THREE.Vector3();
    const _vB = new THREE.Vector3();
    const _vCur = new THREE.Vector3();
    const _vDes = new THREE.Vector3();
    const _qRootInv = new THREE.Quaternion();
    const _qParWorld = new THREE.Quaternion();
    const _qDelta = new THREE.Quaternion();
    const _qLocalDelta = new THREE.Quaternion();
    const _qIdent = new THREE.Quaternion();
    const aimBoneToward = (
      bone: THREE.Object3D | null,
      child: THREE.Object3D | null,
      dx: number,
      dy: number,
      dz: number,
      weight = 1
    ) => {
      if (!bone || !child || !bone.parent || weight <= 0.005) return;
      // Only update the local arm chain (avoid full 65-bone skeleton traversal per frame for cool mobile CPU!)
      bone.parent.updateWorldMatrix(true, false);
      bone.updateWorldMatrix(false, true);
      bone.getWorldPosition(_vA);
      child.getWorldPosition(_vB);
      _vCur.subVectors(_vB, _vA);
      if (_vCur.lengthSq() < 1e-6) return;
      _vCur.normalize();
      root.getWorldQuaternion(_qRootInv);
      _vDes.set(dx, dy, dz).normalize().applyQuaternion(_qRootInv);
      _qDelta.setFromUnitVectors(_vCur, _vDes);
      bone.parent.getWorldQuaternion(_qParWorld);
      _qLocalDelta.copy(_qParWorld).invert().multiply(_qDelta).multiply(_qParWorld);
      if (weight < 0.995) {
        _qLocalDelta.slerp(_qIdent, 1 - weight);
      }
      bone.quaternion.premultiply(_qLocalDelta);
    };

    const mixer = new THREE.AnimationMixer(cloned);
    const explicitIdle = bundle.clips.find((c) => /^idle/i.test(c.name)) ?? null;
    const clipWalk = bundle.clips.find((c) => /walk/i.test(c.name)) ?? null;
    const explicitSpecial =
      bundle.clips.find((c) => /wave|lookphone|lookaround|talk|greet/i.test(c.name)) ?? null;

    const actIdle = explicitIdle ? mixer.clipAction(explicitIdle) : null;
    const actWalk = clipWalk ? mixer.clipAction(clipWalk) : null;
    const actSpecial = explicitSpecial ? mixer.clipAction(explicitSpecial) : null;

    let currentAct: THREE.AnimationAction | null = null;
    const switchAction = (next: THREE.AnimationAction | null, fade = 0.22) => {
      if (next === currentAct) {
        if (next) next.paused = false;
        return;
      }
      if (!next) {
        if (currentAct) {
          currentAct.fadeOut(fade);
          currentAct = null;
        }
        return;
      }
      next.reset().setEffectiveWeight(1).play();
      next.paused = false;
      if (currentAct) currentAct.crossFadeTo(next, fade, false);
      currentAct = next;
    };
    const resetToStandPose = () => {
      cloned.traverse((obj) => {
        if (obj instanceof THREE.SkinnedMesh && obj.skeleton) {
          obj.skeleton.pose();
        }
      });
    };

    if (actIdle) {
      switchAction(actIdle, 0.01);
      // Evaluate 1 frame of Idle so hip-bone Y shift (e.g. Mixamo ibu_kos.glb) is measured accurately
      // and shoes ALWAYS stand flush on top of the road/floor instead of sinking below y=0!
      mixer.update(0.016);
      root.updateMatrixWorld(true);
      const footPos = new THREE.Vector3();
      let minFootY = Infinity;
      for (const fb of [bFootL, bFootR]) {
        if (fb) {
          fb.getWorldPosition(footPos);
          if (footPos.y < minFootY) minFootY = footPos.y;
        }
      }
      if (Number.isFinite(minFootY)) {
        const desiredAnkleY = 0.095;
        if (minFootY < desiredAnkleY - 0.015 || minFootY > desiredAnkleY + 0.14) {
          baseClonedY += desiredAnkleY - minFootY;
          cloned.position.y = baseClonedY;
        }
      }
    } else if (actWalk) {
      // Walk-only GLB: stand naturally in bind/rest pose (both feet straight, never frozen mid-step!)
      actWalk.stop();
      resetToStandPose();
      currentAct = null;
    }

    const restThighLX = bThighL?.rotation.x ?? 0;
    const restThighRX = bThighR?.rotation.x ?? 0;
    const restShinLX = bShinL?.rotation.x ?? 0;
    const restShinRX = bShinR?.rotation.x ?? 0;
    const restArmLX = bArmL?.rotation.x ?? 0;
    const restArmRX = bArmR?.rotation.x ?? 0;
    const restForeLX = bForeL?.rotation.x ?? 0;
    const restForeRX = bForeR?.rotation.x ?? 0;

    let walking = false;
    let sitting = false;
    let carrying = false;
    let hasUmbrella = false;
    let sitBlend = 0;
    let carryBlend = 0;
    let umbrellaBlend = 0;
    let wasSitting = false;
    let wasCarrying = false;
    let gestureTimer = 0;
    let idleClock = Math.random() * Math.PI * 2;
    let lookTarget: THREE.Vector3 | null = null;
    let headYawCur = 0;
    let lastPosX = root.position.x;
    let lastPosZ = root.position.z;
    let hasLastPos = false;
    let umbrellaGroup: THREE.Group | null = null;
    let umbrellaCanopyMat: THREE.MeshStandardMaterial | null = null;
    if (actIdle && explicitIdle && explicitIdle.duration > 0.1) {
      // Randomize idle clip starting phase so nearby NPCs never bob in robotic unison
      actIdle.time = Math.random() * explicitIdle.duration;
    }

    const applyWalkState = (w: boolean) => {
      if (actIdle) {
        switchAction(w ? actWalk : actIdle, 0.2);
      } else if (actWalk) {
        if (w) {
          actWalk.reset().setEffectiveWeight(1).play();
          actWalk.paused = false;
          currentAct = actWalk;
        } else {
          actWalk.stop();
          currentAct = null;
          resetToStandPose();
        }
      }
    };

    const character: AnimatedFbxCharacter = {
      group: root,
      isWalking: false,
      isSitting: false,
      setWalking(w: boolean) {
        if (walking === w) return;
        walking = w;
        character.isWalking = w;
        if (gestureTimer <= 0) applyWalkState(w);
      },
      setSitting(s: boolean) {
        sitting = s;
        character.isSitting = s;
        if (s) applyWalkState(false);
      },
      setCarrying(c: boolean) {
        carrying = c;
      },
      setUmbrella(visible: boolean, canopyHex = 0x2563eb) {
        hasUmbrella = visible;
        if (visible && !umbrellaGroup) {
          umbrellaGroup = new THREE.Group();
          const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.014, 0.014, 1.05, 6),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
          );
          pole.position.y = 0.52;
          umbrellaGroup.add(pole);
          umbrellaCanopyMat = new THREE.MeshStandardMaterial({ color: canopyHex, roughness: 0.55 });
          const canopy = new THREE.Mesh(
            new THREE.SphereGeometry(0.56, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
            umbrellaCanopyMat
          );
          canopy.position.y = 0.92;
          umbrellaGroup.add(canopy);
          umbrellaGroup.position.set(-0.24, 1.02, 0.24);
          umbrellaGroup.rotation.z = -0.08;
          root.add(umbrellaGroup);
        }
        if (umbrellaGroup) {
          umbrellaGroup.visible = visible;
          if (umbrellaCanopyMat) umbrellaCanopyMat.color.setHex(canopyHex);
        }
      },
      setBuildAndHeight(_bodyBuild: number, _heightRatio: number) {},
      playGesture(_gesture: CharacterGesture, duration = 1.6) {
        gestureTimer = duration;
        if (actSpecial) switchAction(actSpecial, 0.16);
      },
      setLookTarget(worldPos: THREE.Vector3 | null) {
        lookTarget = worldPos;
      },
      update(dt: number) {
        const safeDt = Math.min(dt, 0.05);
        idleClock += safeDt;
        if (gestureTimer > 0) {
          gestureTimer = Math.max(0, gestureTimer - safeDt);
          if (gestureTimer <= 0) {
            applyWalkState(walking && !sitting);
          }
        }
        // Match walk cycle speed to actual world displacement so feet never slide!
        if (walking && !sitting && actWalk && safeDt > 0.001) {
          if (hasLastPos) {
            const moved = Math.hypot(root.position.x - lastPosX, root.position.z - lastPosZ);
            const speed = moved / safeDt;
            if (speed > 0.12) {
              const targetTs = Math.max(0.72, Math.min(1.65, speed / 1.48));
              actWalk.setEffectiveTimeScale(targetTs);
            }
          }
          lastPosX = root.position.x;
          lastPosZ = root.position.z;
          hasLastPos = true;
        } else {
          hasLastPos = false;
        }
        if (walking && !sitting) {
          mixer.update(safeDt);
        } else if (actIdle || (gestureTimer > 0 && actSpecial)) {
          mixer.update(safeDt);
        }

        // Subtle natural breathing + gentle weight shift when standing idle (Walk-only GLBs never freeze stiff!)
        if (!walking && !sitting) {
          const breathe = 1 + Math.sin(idleClock * 2.2) * 0.008;
          cloned.scale.set(sc, sc * breathe, sc);
        } else {
          cloned.scale.setScalar(sc);
        }

        // Smooth blends for sitting (~0.38s), carrying, & umbrella so limbs never pop abruptly!
        sitBlend += ((sitting ? 1 : 0) - sitBlend) * Math.min(1, safeDt * 6.5);
        carryBlend += ((!sitting && carrying ? 1 : 0) - carryBlend) * Math.min(1, safeDt * 10);
        umbrellaBlend += ((hasUmbrella ? 1 : 0) - umbrellaBlend) * Math.min(1, safeDt * 10);

        if (sitBlend > 0.01) {
          wasSitting = true;
          cloned.position.y = baseClonedY - 0.34 * sitBlend;
          // Rig-independent sitting pose: works cleanly on ALL tenant GLBs, Ibu Kos, Bapak Kos, & riders!
          aimBoneToward(bThighL, bShinL, 0.04, -0.06, 0.99, sitBlend);
          aimBoneToward(bThighR, bShinR, -0.04, -0.06, 0.99, sitBlend);
          aimBoneToward(bShinL, bFootL, 0.0, -0.98, 0.18, sitBlend);
          aimBoneToward(bShinR, bFootR, 0.0, -0.98, 0.18, sitBlend);
          aimBoneToward(bArmL, bForeL, 0.12, -0.82, 0.55, sitBlend);
          aimBoneToward(bForeL, bHandL, -0.22, -0.35, 0.91, sitBlend);
          if (umbrellaBlend <= 0.01) {
            aimBoneToward(bArmR, bForeR, -0.12, -0.82, 0.55, sitBlend);
            aimBoneToward(bForeR, bHandR, 0.22, -0.35, 0.91, sitBlend);
          } else {
            // Keep right hand holding umbrella handle cleanly even while sitting in rain!
            aimBoneToward(bArmR, bForeR, -0.08, -0.45, 0.89, umbrellaBlend);
            aimBoneToward(bForeR, bHandR, 0.0, 0.55, 0.83, umbrellaBlend);
          }
        } else if (wasSitting) {
          wasSitting = false;
          cloned.position.y = baseClonedY;
          if (!walking && !actIdle) {
            resetToStandPose();
          } else {
            if (bThighL) bThighL.rotation.x = restThighLX;
            if (bThighR) bThighR.rotation.x = restThighRX;
            if (bShinL && bShinL !== bThighL) bShinL.rotation.x = restShinLX;
            if (bShinR && bShinR !== bThighR) bShinR.rotation.x = restShinRX;
            if (bArmL) bArmL.rotation.x = restArmLX;
            if (bArmR) bArmR.rotation.x = restArmRX;
          }
        }

        // Smooth, rig-independent arm pose with slerp blend:
        // - Dry + carrying: BOTH hands reach forward & slightly inward to hold the package/basket
        // - Rain + carrying: RIGHT hand holds umbrella up, LEFT hand holds package/kresek
        // - Rain only: RIGHT hand holds umbrella up
        if (sitBlend < 0.2 && (carryBlend > 0.01 || umbrellaBlend > 0.01)) {
          wasCarrying = true;
          if (carryBlend > 0.01 && umbrellaBlend > 0.01) {
            aimBoneToward(bArmL, bForeL, 0.12, -0.72, 0.68, carryBlend);
            aimBoneToward(bForeL, bHandL, -0.1, -0.05, 0.99, carryBlend);
            aimBoneToward(bArmR, bForeR, -0.08, -0.45, 0.89, umbrellaBlend);
            aimBoneToward(bForeR, bHandR, 0.0, 0.55, 0.83, umbrellaBlend);
          } else if (carryBlend > 0.01) {
            aimBoneToward(bArmL, bForeL, 0.08, -0.72, 0.69, carryBlend);
            aimBoneToward(bForeL, bHandL, -0.32, -0.05, 0.94, carryBlend);
            aimBoneToward(bArmR, bForeR, -0.08, -0.72, 0.69, carryBlend);
            aimBoneToward(bForeR, bHandR, 0.32, -0.05, 0.94, carryBlend);
          } else if (umbrellaBlend > 0.01) {
            aimBoneToward(bArmR, bForeR, -0.08, -0.45, 0.89, umbrellaBlend);
            aimBoneToward(bForeR, bHandR, 0.0, 0.55, 0.83, umbrellaBlend);
          }
        } else if (!sitting && gestureTimer > 0 && !actSpecial) {
          wasCarrying = true;
          if (bArmR) bArmR.rotation.x = (isMixamoRig ? 1.25 : restArmRX - 1.35) + Math.sin(idleClock * 11) * 0.22;
          if (bForeR) bForeR.rotation.x = isMixamoRig ? 0.45 : restForeRX - 0.5;
        } else if (wasCarrying && !sitting) {
          wasCarrying = false;
          if (!walking && !actIdle) {
            resetToStandPose();
          }
        }
        // Natural clamped head look-at (±35°) when Juragan is nearby or conversing!
        if (bHead) {
          let desiredYaw = 0;
          if (lookTarget) {
            root.getWorldPosition(_vA);
            const dx = lookTarget.x - _vA.x;
            const dz = lookTarget.z - _vA.z;
            if (dx * dx + dz * dz > 0.04) {
              let rel = Math.atan2(dx, dz) - root.rotation.y;
              while (rel > Math.PI) rel -= Math.PI * 2;
              while (rel < -Math.PI) rel += Math.PI * 2;
              if (Math.abs(rel) < Math.PI * 0.65) {
                desiredYaw = Math.max(-0.61, Math.min(0.61, rel));
              }
            }
          }
          headYawCur += (desiredYaw - headYawCur) * Math.min(1, safeDt * 7);
          if (Math.abs(headYawCur) > 0.005) {
            bHead.rotation.y += headYawCur;
          }
        }
        if (hasUmbrella && umbrellaGroup && bHandR) {
          bHandR.updateWorldMatrix(true, false);
          bHandR.getWorldPosition(_vA);
          root.worldToLocal(_vA);
          umbrellaGroup.position.set(_vA.x, _vA.y - 0.02, _vA.z + 0.04);
        }
      },
    };
    return character;
  }

  private async loadPakRw(): Promise<{ scene: THREE.Group; clips: THREE.AnimationClip[] }> {
    if (this.pakRwCache) return this.pakRwCache;
    if (this.pakRwLoading) return this.pakRwLoading;
    const gltfLoader = new GLTFLoader();
    this.pakRwLoading = gltfLoader.loadAsync('./models/pak_rw.glb?v=2').then((gltf) => {
      this.pakRwCache = { scene: gltf.scene, clips: gltf.animations ?? [] };
      return this.pakRwCache;
    });
    return this.pakRwLoading;
  }

  private createPakRw(
    bundle: { scene: THREE.Group; clips: THREE.AnimationClip[] },
    _opts: QuaterniusCharOptions
  ): AnimatedFbxCharacter {
    const root = new THREE.Group();
    const cloned = SkeletonUtils.clone(bundle.scene) as THREE.Group;
    cloned.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });

    // Normalize Pak RW to 1.70m standing height and ground feet cleanly at y = 0
    const box = new THREE.Box3().setFromObject(cloned);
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
        if (gestureTimer > 0) {
          gestureTimer = Math.max(0, gestureTimer - dt);
          if (gestureTimer <= 0) {
            switchAction(walking ? actWalk : actIdle, 0.22);
          }
        }
        mixer.update(dt);
      },
    };
    return character;
  }

  private async loadPakBudi(): Promise<THREE.Group> {
    if (this.pakBudiCache) return this.pakBudiCache;
    if (this.pakBudiLoading) return this.pakBudiLoading;
    const gltfLoader = new GLTFLoader();
    this.pakBudiLoading = gltfLoader.loadAsync('./models/pak-budi-3d.glb').then((gltf) => {
      this.pakBudiCache = gltf.scene;
      return gltf.scene;
    });
    return this.pakBudiLoading;
  }

  private createPakBudi(source: THREE.Group, _opts: QuaterniusCharOptions): AnimatedFbxCharacter {
    const root = new THREE.Group();
    const modelWrap = new THREE.Group();
    const cloned = source.clone(true);
    cloned.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });

    // Normalize Pak Budi to exact 1.68m standing height and ground feet cleanly at y = 0
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const targetH = 1.68;
    const sc = size.y > 0.01 ? targetH / size.y : 1;
    cloned.scale.setScalar(sc);
    cloned.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
    modelWrap.add(cloned);
    root.add(modelWrap);

    // Grab top-level limb/torso groups from pak-budi-3d.glb for smooth procedural animation
    const auxRoot = cloned.children[0] ?? cloned;
    const leftLeg = auxRoot.children[0] ?? null;
    const rightLeg = auxRoot.children[1] ?? null;
    const upperBody = auxRoot.children[4] ?? null;
    const baseLeftLegZ = leftLeg ? leftLeg.position.z : 0;
    const baseRightLegZ = rightLeg ? rightLeg.position.z : 0;
    const baseLeftLegY = leftLeg ? leftLeg.position.y : 0;
    const baseRightLegY = rightLeg ? rightLeg.position.y : 0;
    const baseUpperRotY = upperBody ? upperBody.rotation.y : 0;
    const baseUpperRotX = upperBody ? upperBody.rotation.x : 0;
    const baseUpperRotZ = upperBody ? upperBody.rotation.z : 0;

    // Optional rain umbrella
    let umbrellaGroup: THREE.Group | null = null;
    let umbrellaCanopyMat: THREE.MeshStandardMaterial | null = null;
    let umbrellaVisible = false;

    let walking = false;
    let sitting = false;
    let phase = Math.random() * Math.PI * 2;
    let activeGesture: CharacterGesture | null = null;
    let gestureTimer = 0;

    const character: AnimatedFbxCharacter = {
      group: root,
      isWalking: false,
      isSitting: false,
      setWalking(w: boolean) {
        walking = w;
        character.isWalking = w;
      },
      setSitting(s: boolean) {
        sitting = s;
        character.isSitting = s;
      },
      setCarrying(_c: boolean) {},
      setUmbrella(visible: boolean, canopyHex = 0x2563eb) {
        umbrellaVisible = visible;
        if (visible && !umbrellaGroup) {
          umbrellaGroup = new THREE.Group();
          const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.014, 0.014, 1.05, 6),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
          );
          pole.position.y = 0.52;
          umbrellaGroup.add(pole);
          umbrellaCanopyMat = new THREE.MeshStandardMaterial({ color: canopyHex, roughness: 0.55 });
          const canopy = new THREE.Mesh(
            new THREE.SphereGeometry(0.56, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
            umbrellaCanopyMat
          );
          canopy.position.y = 0.92;
          umbrellaGroup.add(canopy);
          umbrellaGroup.position.set(0.32, 0.92, 0.14);
          root.add(umbrellaGroup);
        }
        if (umbrellaGroup) {
          umbrellaGroup.visible = visible;
          if (umbrellaCanopyMat) umbrellaCanopyMat.color.setHex(canopyHex);
        }
      },
      setBuildAndHeight(_bodyBuild: number, _heightRatio: number) {},
      playGesture(gesture: CharacterGesture, duration = 1.1) {
        activeGesture = gesture;
        gestureTimer = duration;
      },
      update(dt: number) {
        phase += dt * (walking ? 8.8 : 2.2);
        if (gestureTimer > 0) {
          gestureTimer = Math.max(0, gestureTimer - dt);
          if (gestureTimer <= 0) activeGesture = null;
        }
        const stride = walking ? Math.sin(phase) : 0;
        const bob = walking ? Math.abs(Math.sin(phase)) * 0.045 : Math.sin(phase) * 0.01;
        modelWrap.position.y = sitting ? -0.22 : bob;
        modelWrap.rotation.z = walking ? stride * 0.035 : 0;

        if (leftLeg && rightLeg) {
          leftLeg.position.z = baseLeftLegZ + stride * 0.14;
          rightLeg.position.z = baseRightLegZ - stride * 0.14;
          leftLeg.position.y = baseLeftLegY + Math.max(0, stride) * 0.045;
          rightLeg.position.y = baseRightLegY + Math.max(0, -stride) * 0.045;
        }
        if (upperBody) {
          if (activeGesture === 'celebrate') {
            upperBody.rotation.z = baseUpperRotZ + Math.sin(phase * 2.4) * 0.12;
            upperBody.rotation.x = baseUpperRotX - 0.06;
            upperBody.rotation.y = baseUpperRotY;
          } else if (activeGesture === 'wave' || activeGesture === 'nod') {
            upperBody.rotation.x = baseUpperRotX + Math.sin(phase * 2.6) * 0.09;
            upperBody.rotation.z = baseUpperRotZ;
            upperBody.rotation.y = baseUpperRotY;
          } else if (activeGesture === 'shake') {
            upperBody.rotation.y = baseUpperRotY + Math.sin(phase * 3.0) * 0.18;
            upperBody.rotation.x = baseUpperRotX;
            upperBody.rotation.z = baseUpperRotZ;
          } else {
            upperBody.rotation.y = baseUpperRotY + (walking ? stride * 0.05 : 0);
            upperBody.rotation.x = baseUpperRotX + (walking ? 0.04 : 0);
            upperBody.rotation.z = baseUpperRotZ;
          }
        }
        if (umbrellaGroup && umbrellaVisible) {
          umbrellaGroup.position.y = 0.92 + bob;
        }
      },
    };
    return character;
  }

  private async loadAnimeIbuKos(): Promise<THREE.Group> {
    if (this.animeIbuKosCache) return this.animeIbuKosCache;
    if (this.animeIbuKosLoading) return this.animeIbuKosLoading;
    const gltfLoader = new GLTFLoader();
    this.animeIbuKosLoading = gltfLoader.loadAsync('./models/characters/ibu_kos_anime.glb').then((gltf) => {
      this.animeIbuKosCache = gltf.scene;
      return gltf.scene;
    });
    return this.animeIbuKosLoading;
  }

  private createAnimeIbuKos(source: THREE.Group, opts: QuaterniusCharOptions): AnimatedFbxCharacter {
    const root = new THREE.Group();
    const cloned = SkeletonUtils.clone(source) as THREE.Group;
    const isBapak = Boolean(opts.isBapakKos);

    // Style Clothes -> Ibu Kos: batik daster; Bapak Kos: kaos putih polos, sarung kotak-kotak, peci hitam, & sandal rapi!
    const batikTex = getIbuKosBatikTexture();
    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const oName = obj.name || '';
        if (isBapak && /^(Shoulder_Bag_1|Headband|Hair|Eyelashes|Jean_shorts)$/i.test(oName)) {
          // Hide female bag, headband, long bob hair, long eyelashes, and denim shorts on Bapak Kos
          obj.visible = false;
          return;
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const nextMats = mats.map((m) => {
          const mat = m.clone() as THREE.MeshStandardMaterial;
          const mName = (mat.name || '').toLowerCase();
          if (mName.includes('clothes') || mName.includes('dress')) {
            if (isBapak) {
              mat.map = null;
              if (/mules|shoe|sandal/i.test(oName)) {
                // Neat dark-brown sandals
                mat.color.setHex(0x3b261b);
                mat.roughness = 0.62;
              } else {
                // Crisp white T-shirt (kaos putih polos)
                mat.color.setHex(0xfafafa);
                mat.roughness = 0.86;
              }
              mat.metalness = 0.02;
              mat.needsUpdate = true;
            } else {
              mat.map = batikTex;
              mat.color.setHex(0xffffff);
              mat.roughness = 0.85;
              mat.metalness = 0.02;
              mat.needsUpdate = true;
            }
          } else if (mName.includes('hair')) {
            mat.map = null;
            mat.color.setHex(0x18181b);
            mat.roughness = 0.55;
            mat.metalness = 0.05;
            mat.needsUpdate = true;
          } else if (mName.includes('body') || mName.includes('skin') || mName.includes('face')) {
            mat.color.setHex(0xe2b793);
            mat.roughness = 0.74;
            mat.metalness = 0.0;
            mat.needsUpdate = true;
          }
          return mat;
        });
        obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
      }
    });

    // Hide Blender Rigify widget/helper meshes (Plane, Plane.001, Plane.002, Empty, etc.) so no floating arrows/squares appear beside Ibu Kos!
    cloned.traverse((obj) => {
      if (/^(Plane|Empty|WGT)/i.test(obj.name)) {
        obj.visible = false;
      }
      if ((obj as THREE.Mesh).isMesh && !(obj as THREE.SkinnedMesh).isSkinnedMesh) {
        obj.visible = false;
      }
    });

    // Collect key Rigify bones & store their rest quaternions + parent inverse world quaternions
    const boneMap = new Map<string, THREE.Object3D>();
    const restQuat = new Map<THREE.Object3D, THREE.Quaternion>();
    const parentRestInvQuat = new Map<THREE.Object3D, THREE.Quaternion>();
    cloned.updateMatrixWorld(true);
    cloned.traverse((obj) => {
      if ((obj as THREE.Bone).isBone && !boneMap.has(obj.name)) {
        boneMap.set(obj.name, obj);
        restQuat.set(obj, obj.quaternion.clone());
        const pq = new THREE.Quaternion();
        if (obj.parent) obj.parent.getWorldQuaternion(pq);
        parentRestInvQuat.set(obj, pq.invert());
      }
    });

    const getBone = (name: string) =>
      boneMap.get(name) || boneMap.get(name.replace(/\./g, ''));
    const bSpine = getBone('spine') || getBone('spine.001');
    const bChest = getBone('spine.002') || getBone('spine.003');
    const bHead = getBone('Head');
    const bArmL = getBone('upper_arm.L');
    const bArmR = getBone('upper_arm.R');
    const bForeL = getBone('forearm.L');
    const bForeR = getBone('forearm.R');
    const bThighL = getBone('thigh.L');
    const bThighR = getBone('thigh.R');
    const bShinL = getBone('shin.L');
    const bShinR = getBone('shin.R');

    // Exact standing height & sole position from GLB vertices (soles are at y=0.0, top of head at y=1.70)
    const rawH = 1.70;
    const rawFootY = 0.0;
    const baseScale = (isBapak ? 1.70 : 1.62) / rawH;
    let currentHScale = baseScale;
    let baseY = 0.0;
    cloned.scale.set(baseScale * (isBapak ? 1.11 : 1.05), baseScale, baseScale * (isBapak ? 1.06 : 1.05));
    cloned.position.y = baseY;

    // Attach Bapak Kos's signature Indonesian outfit (velvet black peci, neat mustache, & draped sarung kotak-kotak)
    if (isBapak) {
      cloned.updateMatrixWorld(true);
      if (bHead) {
        const peciMat = new THREE.MeshStandardMaterial({ color: 0x16161c, roughness: 0.78, metalness: 0.04 });
        const hairMat = new THREE.MeshStandardMaterial({ color: 0x1a191f, roughness: 0.62, metalness: 0.04 });
        const headExtras = new THREE.Group();
        const headWorld = new THREE.Vector3(0, 1.56, -0.01);
        bHead.worldToLocal(headWorld);
        headExtras.position.copy(headWorld);
        // Align headExtras to world upright regardless of Rigify bone roll
        const hq = new THREE.Quaternion();
        bHead.getWorldQuaternion(hq);
        headExtras.quaternion.copy(hq.invert());

        // Short neat male hair back/sides cap tilted back so forehead & eyebrows stay 100% visible!
        const shortHair = new THREE.Mesh(
          new THREE.SphereGeometry(0.104, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
          hairMat
        );
        shortHair.position.set(0, 0.042, -0.026);
        shortHair.rotation.x = -0.28;
        shortHair.scale.set(0.97, 0.92, 1.04);
        headExtras.add(shortHair);

        // Short back nape hair so the back of the head looks natural
        const backHair = new THREE.Mesh(
          new THREE.CylinderGeometry(0.092, 0.08, 0.082, 16, 1, false, Math.PI * 0.62, Math.PI * 0.76),
          hairMat
        );
        backHair.position.set(0, -0.028, -0.018);
        headExtras.add(backHair);

        // Sleek Indonesian black velvet Peci (oval cylinder, flat top, sitting snugly above forehead)
        const peci = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.102, 0.086, 22), peciMat);
        peci.scale.set(0.96, 1.0, 1.15);
        peci.position.set(0, 0.088, -0.012);
        peci.rotation.x = -0.06;
        peci.castShadow = true;
        headExtras.add(peci);

        // Neat Bapak Kos mustache (kumis) arched gently downward under the nose
        const kumisMat = new THREE.MeshStandardMaterial({ color: 0x261a14, roughness: 0.72 });
        const kumisL = new THREE.Mesh(new THREE.CapsuleGeometry(0.0044, 0.016, 4, 8), kumisMat);
        kumisL.position.set(-0.0115, -0.071, 0.076);
        kumisL.rotation.z = Math.PI / 2 + 0.15;
        headExtras.add(kumisL);
        const kumisR = new THREE.Mesh(new THREE.CapsuleGeometry(0.0044, 0.016, 4, 8), kumisMat);
        kumisR.position.set(0.0115, -0.071, 0.076);
        kumisR.rotation.z = Math.PI / 2 - 0.15;
        headExtras.add(kumisR);

        bHead.add(headExtras);
      }

      if (bSpine) {
        // Generate crisp high-res Indonesian sarung kotak-kotak texture (navy + maroon + cream + gold)
        const sc = document.createElement('canvas');
        sc.width = 256;
        sc.height = 256;
        const sctx = sc.getContext('2d')!;
        sctx.fillStyle = '#1e3a5f';
        sctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 256; i += 32) {
          sctx.fillStyle = 'rgba(154, 38, 48, 0.78)';
          sctx.fillRect(0, i, 256, 8);
          sctx.fillRect(i, 0, 8, 256);
          sctx.fillStyle = 'rgba(235, 225, 205, 0.75)';
          sctx.fillRect(0, i + 15, 256, 3);
          sctx.fillRect(i + 15, 0, 3, 256);
          sctx.fillStyle = 'rgba(218, 175, 92, 0.8)';
          sctx.fillRect(0, i + 23, 256, 2);
          sctx.fillRect(i + 23, 0, 2, 256);
        }
        const sarungTex = new THREE.CanvasTexture(sc);
        sarungTex.wrapS = THREE.RepeatWrapping;
        sarungTex.wrapT = THREE.RepeatWrapping;
        sarungTex.repeat.set(3, 2.5);
        sarungTex.colorSpace = THREE.SRGBColorSpace;

        const sarungGroup = new THREE.Group();
        const waistWorld = new THREE.Vector3(0, 1.0, -0.018);
        bSpine.worldToLocal(waistWorld);
        sarungGroup.position.copy(waistWorld);
        const sq = new THREE.Quaternion();
        bSpine.getWorldQuaternion(sq);
        sarungGroup.quaternion.copy(sq.invert());

        const sarungMat = new THREE.MeshStandardMaterial({
          map: sarungTex,
          roughness: 0.86,
          metalness: 0.02,
          side: THREE.DoubleSide,
        });
        // Draped sarung cylinder cleanly enclosing hips & thighs from waist (y=1.00) down to ankles (y=0.14)
        const sarungMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.158, 0.168, 0.85, 22, 1, false),
          sarungMat
        );
        sarungMesh.position.set(0, -0.425, 0.004);
        sarungMesh.scale.set(1.06, 1.0, 0.84);
        sarungMesh.castShadow = true;
        sarungMesh.receiveShadow = true;
        sarungGroup.add(sarungMesh);

        // Clean folded waist lipatan band flush with sarung top
        const bandMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.86, metalness: 0.02 });
        const waistBand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.161, 0.160, 0.048, 22),
          bandMat
        );
        waistBand.position.set(0, -0.02, 0.004);
        waistBand.scale.set(1.06, 1.0, 0.84);
        sarungGroup.add(waistBand);

        bSpine.add(sarungGroup);
      }
    }

    const shadow = makeContactShadow(0.42);
    root.add(cloned);
    root.add(shadow);

    let isWalking = false;
    let isSitting = false;
    let umbrellaVisible = false;
    let umbrellaGroup: THREE.Group | null = null;
    let umbrellaCanopyMat: THREE.MeshStandardMaterial | null = null;
    let walkWeight = 0;
    let phase = Math.random() * Math.PI * 2;
    let activeGesture: CharacterGesture | null = null;
    let gestureTimer = 0;

    // World-space axis rotation helper so Rigify local bone roll never causes stiff/wrong-axis limbs!
    const tmpAxis = new THREE.Vector3();
    const tmpQ1 = new THREE.Quaternion();
    const tmpQ2 = new THREE.Quaternion();
    const worldX = new THREE.Vector3(1, 0, 0);
    const worldY = new THREE.Vector3(0, 1, 0);
    const worldZ = new THREE.Vector3(0, 0, 1);

    const setBoneWorldDelta = (bone: THREE.Object3D | undefined, rx: number, ry: number, rz: number) => {
      if (!bone) return;
      const rq = restQuat.get(bone);
      const pinv = parentRestInvQuat.get(bone);
      if (!rq || !pinv) return;
      bone.quaternion.copy(rq);
      if (rz !== 0) {
        tmpAxis.copy(worldZ).applyQuaternion(pinv).normalize();
        tmpQ1.setFromAxisAngle(tmpAxis, rz);
        bone.quaternion.premultiply(tmpQ1);
      }
      if (rx !== 0) {
        tmpAxis.copy(worldX).applyQuaternion(pinv).normalize();
        tmpQ2.setFromAxisAngle(tmpAxis, rx);
        bone.quaternion.premultiply(tmpQ2);
      }
      if (ry !== 0) {
        tmpAxis.copy(worldY).applyQuaternion(pinv).normalize();
        tmpQ1.setFromAxisAngle(tmpAxis, ry);
        bone.quaternion.premultiply(tmpQ1);
      }
    };

    const setBuildAndHeight = (bodyBuild: number, heightRatio: number) => {
      const hMul = 0.92 + (heightRatio / 100) * 0.16;
      const wMul = 0.96 + (bodyBuild / 100) * 0.2;
      currentHScale = baseScale * hMul;
      baseY = -rawFootY * currentHScale;
      cloned.scale.set(baseScale * wMul, currentHScale, baseScale * wMul);
      cloned.position.y = baseY;
    };
    if (opts.bodyBuild !== undefined || opts.heightRatio !== undefined) {
      setBuildAndHeight(opts.bodyBuild ?? 60, opts.heightRatio ?? 48);
    }

    const character: AnimatedFbxCharacter = {
      group: root,
      isWalking: false,
      isSitting: false,
      setWalking: (w: boolean) => {
        isWalking = w;
        character.isWalking = w;
      },
      setSitting: (s: boolean) => {
        isSitting = s;
        character.isSitting = s;
      },
      setCarrying: () => {},
      setUmbrella: (visible: boolean, canopyHex = 0xe11d48) => {
        umbrellaVisible = visible;
        if (visible && !umbrellaGroup) {
          const ug = new THREE.Group();
          const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.3 });
          const handle = new THREE.Mesh(
            new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
          );
          handle.position.y = -0.02;
          ug.add(handle);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.92, 8), poleMat);
          pole.position.y = 0.48;
          ug.add(pole);
          umbrellaCanopyMat = new THREE.MeshStandardMaterial({
            color: canopyHex,
            roughness: 0.48,
            side: THREE.DoubleSide,
          });
          const canopy = new THREE.Mesh(
            new THREE.SphereGeometry(0.58, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.44),
            umbrellaCanopyMat
          );
          canopy.position.y = 0.42;
          canopy.scale.set(1.0, 0.85, 1.0);
          ug.add(canopy);
          const tip = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.08, 8), poleMat);
          tip.position.y = 0.94;
          ug.add(tip);
          ug.position.set(-0.24, 1.06, 0.24);
          root.add(ug);
          umbrellaGroup = ug;
        }
        if (umbrellaGroup) {
          umbrellaGroup.visible = visible;
          if (visible && umbrellaCanopyMat) {
            umbrellaCanopyMat.color.setHex(canopyHex);
          }
        }
      },
      setRaincoat: () => {},
      setBuildAndHeight,
      playGesture: (g: CharacterGesture, duration = 1.1) => {
        activeGesture = g;
        gestureTimer = duration;
      },
      update: (dt: number) => {
        const clampedDt = Math.min(dt, 0.06);
        phase += clampedDt * (isWalking ? 8.0 : 2.0);
        const targetWalk = isWalking && !isSitting ? 1 : 0;
        walkWeight += (targetWalk - walkWeight) * Math.min(1, clampedDt * 10);

        if (gestureTimer > 0) {
          gestureTimer -= clampedDt;
          if (gestureTimer <= 0) activeGesture = null;
        }

        const swing = Math.sin(phase) * walkWeight;
        const bob = Math.abs(Math.sin(phase)) * 0.028 * walkWeight;
        const breathe = Math.sin(phase * 0.7) * 0.022 * (1 - walkWeight);
        const idleSway = Math.sin(phase * 0.5) * 0.03 * (1 - walkWeight);

        if (isSitting) {
          cloned.position.y = baseY - 0.22;
          cloned.position.z = 0.1;
          setBoneWorldDelta(bThighL, -1.35, 0, 0);
          setBoneWorldDelta(bThighR, -1.35, 0, 0);
          setBoneWorldDelta(bShinL, 1.35, 0, 0);
          setBoneWorldDelta(bShinR, 1.35, 0, 0);
          setBoneWorldDelta(bArmL, -0.35, 0, -0.95);
          setBoneWorldDelta(bArmR, -0.35, 0, 0.95);
          setBoneWorldDelta(bForeL, -0.55, 0, 0);
          setBoneWorldDelta(bForeR, -0.55, 0, 0);
          setBoneWorldDelta(bHead, breathe * 0.6, Math.sin(phase * 0.4) * 0.08, 0);
          return;
        }
        cloned.position.z = 0;

        cloned.position.y = baseY + bob;
        setBoneWorldDelta(bSpine, 0.03 * walkWeight, Math.sin(phase) * 0.06 * walkWeight, 0);
        setBoneWorldDelta(bChest, breathe, -Math.sin(phase) * 0.05 * walkWeight, idleSway);
        setBoneWorldDelta(
          bHead,
          activeGesture === 'nod' ? Math.sin(phase * 3) * 0.24 : breathe * 0.5,
          activeGesture === 'shake' ? Math.sin(phase * 3.5) * 0.28 : Math.sin(phase * 0.35) * 0.05,
          0
        );

        // Relax arms downward naturally along torso (from ~45° A-pose to ~12° natural rest) + opposite walking swing
        const waveActive = activeGesture === 'wave' || activeGesture === 'celebrate';
        setBoneWorldDelta(bArmL, -swing * 0.48 + 0.05, 0, -0.56 + idleSway);
        setBoneWorldDelta(
          bArmR,
          waveActive ? -1.35 : umbrellaVisible ? -0.68 : swing * 0.48 + 0.05,
          0,
          waveActive ? 0.45 + Math.sin(phase * 4.2) * 0.25 : umbrellaVisible ? 0.42 : 0.56 - idleSway
        );
        setBoneWorldDelta(bForeL, -0.18 - Math.max(0, swing) * 0.28, 0, 0);
        setBoneWorldDelta(
          bForeR,
          waveActive ? -0.85 : umbrellaVisible ? -0.82 : -0.18 - Math.max(0, -swing) * 0.28,
          0,
          0
        );
        if (umbrellaGroup && umbrellaVisible) {
          umbrellaGroup.position.y = 1.06 + bob;
        }

        // Natural leg stride + knee bend while walking
        setBoneWorldDelta(bThighL, swing * 0.58, 0, 0);
        setBoneWorldDelta(bThighR, -swing * 0.58, 0, 0);
        setBoneWorldDelta(bShinL, Math.max(0, -swing) * 0.68, 0, 0);
        setBoneWorldDelta(bShinR, Math.max(0, swing) * 0.68, 0, 0);
      },
    };
    return character;
  }

  public async createAsync(opts: QuaterniusCharOptions): Promise<AnimatedFbxCharacter> {
    if (opts.customGlbUrl) {
      const bundle = await this.loadRiggedGlb(opts.customGlbUrl);
      return this.createRiggedGlbNpc(bundle, opts.customGlbHeight ?? 1.66);
    }
    if (opts.isOjol) {
      const ojolBundle = await this.loadOjol();
      return this.createRiggedGlbNpc(ojolBundle, 1.68);
    }
    if (opts.isPakRw) {
      const pakRwBundle = await this.loadPakRw();
      return this.createPakRw(pakRwBundle, opts);
    }
    if (opts.isBapakKos) {
      const pakBudiBundle = await this.loadRiggedGlb('./models/pak-budi-3d.glb?v=2');
      return this.createRiggedGlbNpc(pakBudiBundle, 1.68);
    }
    if (opts.isIbuKos) {
      const ibuBundle = await this.loadRiggedGlb('./models/ibu_kos.glb');
      return this.createRiggedGlbNpc(ibuBundle, 1.62);
    }
    const key = this.getKey(opts.gender, opts.outfitStyle);
    const [source, clips] = await Promise.all([
      this.loadModel(key),
      this.loadSharedAnimations(),
    ]);
    return this.instantiate(source, clips, opts);
  }

  private instantiate(
    source: THREE.Group,
    clips: THREE.AnimationClip[],
    opts: QuaterniusCharOptions
  ): AnimatedFbxCharacter {
    const root = new THREE.Group();
    const cloned = SkeletonUtils.clone(source) as THREE.Group;

    let currentBuild = opts.bodyBuild ?? 45;
    let currentHeight = opts.heightRatio ?? 50;
    const accessory: HeadAccessory = opts.accessory ?? 'none';

    // IMPORTANT: Quaternius FBX exports nested duplicate bone wrappers with the exact same name (e.g. LowerLegL inside LowerLegL x4)!
    // Rotating nested copies multiplies every angle by 4x (360°)! Only store the OUTERMOST joint bone (parent.name !== obj.name) so every mesh inherits 1x rotation cleanly!
    const clothingMats: {
      mat: THREE.MeshStandardMaterial;
      kind: 'body' | 'legs';
      origColor: number;
      origRoughness: number;
      origMetalness: number;
      origMap: THREE.Texture | null;
      origEmissive: number;
      origEmissiveIntensity: number;
    }[] = [];

    const registerClothingMat = (meshName: string, mat: THREE.Material) => {
      if (!(mat instanceof THREE.MeshStandardMaterial)) return;
      const part = meshName.toLowerCase();
      const mName = (mat.name || '').toLowerCase();
      if (mName.includes('skin') || mName.includes('hair') || mName.includes('eyebrow') || mName.includes('eye')) return;
      const kind = part.includes('body') ? 'body' : part.includes('legs') ? 'legs' : null;
      if (!kind) return;
      clothingMats.push({
        mat,
        kind,
        origColor: mat.color.getHex(),
        origRoughness: mat.roughness,
        origMetalness: mat.metalness,
        origMap: mat.map,
        origEmissive: mat.emissive.getHex(),
        origEmissiveIntensity: mat.emissiveIntensity,
      });
    };

    const bones = new Map<string, THREE.Object3D[]>();
    cloned.traverse((obj) => {
      if ((obj as THREE.Bone).isBone || obj.type === 'Bone') {
        if (obj.parent && obj.parent.name === obj.name) return;
        const list = bones.get(obj.name);
        if (list) list.push(obj);
        else bones.set(obj.name, [obj]);
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        if (Array.isArray(mesh.material)) {
          const next = mesh.material.map((m) => recolorModularMaterial(m, mesh.name, opts));
          next.forEach((m) => registerClothingMat(mesh.name, m));
          mesh.material = next;
        } else if (mesh.material) {
          const next = recolorModularMaterial(mesh.material, mesh.name, opts);
          registerClothingMat(mesh.name, next);
          mesh.material = next;
        }
      }
    });

    // Measure raw model height & foot bottom once at neutral scale
    cloned.position.set(0, 0, 0);
    cloned.scale.setScalar(0.01);
    cloned.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(cloned);
    const rawHeight = Math.max(0.1, rawBox.getSize(new THREE.Vector3()).y);
    const rawMinYAt001 = rawBox.min.y;
    const baseH = opts.gender === 'female' ? 1.66 : 1.74;
    const neutralScale = (0.01 * baseH) / rawHeight;

    let profile = computeBodyProfile(currentBuild);
    const shadow = makeContactShadow(0.44);

    let baseGroundOffsetY = 0;

    // FBXLoader strips dots from Blender bone names (e.g. UpperLeg.L -> UpperLegL, Hand.R -> HandR)
    const getBones = (name: string): THREE.Object3D[] =>
      bones.get(name) ??
      bones.get(name.replace(/\./g, '')) ??
      bones.get(name.replace(/\./g, '_')) ??
      [];
    const getBone = (name: string): THREE.Object3D | undefined => getBones(name)[0];

    const applyBuildAndHeight = (bodyBuild: number, heightRatio: number) => {
      currentBuild = bodyBuild;
      currentHeight = heightRatio;
      profile = computeBodyProfile(bodyBuild);

      const hips = getBone('Hips');
      const abdomen = getBone('Abdomen');
      const torso = getBone('Torso');
      const neck = getBone('Neck');
      const head = getBone('Head');
      const uArmL = getBone('UpperArm.L');
      const uArmR = getBone('UpperArm.R');

      if (hips) hips.scale.set(profile.hipsX, 1, profile.hipsZ);
      if (abdomen) abdomen.scale.set(profile.abdomenX, 1, profile.abdomenZ);
      if (torso) torso.scale.set(profile.torsoX, 1, profile.torsoZ);

      const totalTorsoX = profile.hipsX * profile.abdomenX * profile.torsoX;
      const totalTorsoZ = profile.hipsZ * profile.abdomenZ * profile.torsoZ;
      if (neck) neck.scale.set(1 / totalTorsoX, 1, 1 / totalTorsoZ);
      if (head) {
        if (opts.gender === 'female') {
          head.scale.set(profile.headScale * 0.93, profile.headScale * 1.03, profile.headScale * 0.96);
        } else {
          head.scale.setScalar(profile.headScale);
        }
      }

      const armCompX = profile.armThickness / totalTorsoX;
      const armCompZ = profile.armThickness / totalTorsoZ;
      if (uArmL) uArmL.scale.set(armCompX, 1, armCompZ);
      if (uArmR) uArmR.scale.set(armCompX, 1, armCompZ);

      const hFactor = lerp(0.9, 1.1, Math.max(0, Math.min(1, heightRatio / 100)));
      const finalScale = neutralScale * hFactor;
      cloned.scale.setScalar(finalScale);
      baseGroundOffsetY = -rawMinYAt001 * (finalScale / 0.01);
      cloned.position.set(0, baseGroundOffsetY, 0);
      cloned.updateMatrixWorld(true);

      const sRad = lerp(0.88, 1.28, Math.max(0, Math.min(1, bodyBuild / 100)));
      shadow.scale.set(sRad, sRad, 1);
    };

    applyBuildAndHeight(currentBuild, currentHeight);

    // Attach optional head accessory (Kacamata / Topi / Peci) AFTER height normalization
    const headBone = getBone('Head');
    if (headBone && accessory !== 'none') {
      const accMesh = buildHeadAccessory(accessory, opts.shirtColor);
      if (accMesh) {
        const ws = new THREE.Vector3();
        headBone.getWorldScale(ws);
        accMesh.scale.set(
          1 / Math.max(0.001, ws.x),
          1 / Math.max(0.001, ws.y),
          1 / Math.max(0.001, ws.z)
        );
        headBone.add(accMesh);
      }
    }

    // Iconic Ibu Kos (Daster Batik) attachments: black sanggul + 6 pink hair rollers + gold earrings on Head!
    // Note: Smooth_Female_Dress.fbx already has a real sculpted animated dress textured with batik!
    if (opts.isIbuKos) {
      if (headBone) {
        const ibuHead = new THREE.Group();
        const hairMat = new THREE.MeshStandardMaterial({ color: 0x161418, roughness: 0.56 });
        const rollerMat = new THREE.MeshStandardMaterial({ color: 0xff2a9d, roughness: 0.38 });
        const rollerCoreMat = new THREE.MeshStandardMaterial({ color: 0x701a4a, roughness: 0.65 });
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.28, metalness: 0.78 });

        // High black sanggul bun seated directly on top of the rigged head
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 12), hairMat);
        bun.scale.set(1.08, 0.86, 1.05);
        bun.position.set(0, 0.275, -0.028);
        bun.castShadow = true;
        ibuHead.add(bun);

        // 6 iconic hot-pink hair rollers around crown
        const addRoller = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
          const rg = new THREE.Group();
          rg.position.set(x, y, z);
          rg.rotation.set(rx, ry, rz);
          const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.044, 12), rollerMat);
          outer.castShadow = true;
          rg.add(outer);
          const core = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.048, 8), rollerCoreMat);
          rg.add(core);
          ibuHead.add(rg);
        };
        addRoller(-0.116, 0.185, 0.02, 0.15, 0.25, Math.PI / 2 - 0.35);
        addRoller(0.116, 0.185, 0.02, 0.15, -0.25, Math.PI / 2 + 0.35);
        addRoller(-0.088, 0.24, 0.018, 0.2, 0.4, Math.PI / 2 - 0.55);
        addRoller(0.088, 0.24, 0.018, 0.2, -0.4, Math.PI / 2 + 0.55);
        addRoller(0, 0.258, 0.036, 0, 0, Math.PI / 2);
        addRoller(0, 0.24, -0.088, 0, 0, Math.PI / 2);

        // Gold hoop earrings
        for (const s of [-1, 1] as const) {
          const earring = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0032, 8, 12), goldMat);
          earring.position.set(s * 0.112, 0.085, 0.0);
          earring.rotation.y = Math.PI / 2;
          ibuHead.add(earring);
        }

        const ws = new THREE.Vector3();
        headBone.getWorldScale(ws);
        ibuHead.scale.set(
          1 / Math.max(0.001, ws.x),
          1 / Math.max(0.001, ws.y),
          1 / Math.max(0.001, ws.z)
        );
        headBone.add(ibuHead);
      }
    }

    root.add(cloned);
    root.add(shadow);

    // Bind native Idle, Walk, AND Sitting clips with butter-smooth continuous weight blending!
    const mixer = new THREE.AnimationMixer(cloned);
    // Prefer native embedded clips (Smooth_Female_*.fbx has its own Idle/Walk/Sitting), falling back to shared Modular_Animations
    const sourceClips = source.animations || [];
    const preferNative = sourceClips.length >= 2;
    const idleClip = preferNative
      ? sourceClips.find((c) => /idle/i.test(c.name)) || clips.find((c) => c.name.endsWith('|Idle_Neutral')) || clips[0] || null
      : clips.find((c) => c.name.endsWith('|Idle_Neutral')) ||
        clips.find((c) => c.name.endsWith('|Idle')) ||
        sourceClips.find((c) => /idle/i.test(c.name)) ||
        clips[0] ||
        null;
    const walkClip = preferNative
      ? sourceClips.find((c) => /walk/i.test(c.name)) || sourceClips.find((c) => /run/i.test(c.name)) || idleClip
      : clips.find((c) => c.name.endsWith('|Walk')) ||
        sourceClips.find((c) => /walk/i.test(c.name)) ||
        clips.find((c) => c.name.endsWith('|Run')) ||
        idleClip;
    const sitClip =
      sourceClips.find((c) => /sit/i.test(c.name)) ||
      clips.find((c) => /sit/i.test(c.name)) ||
      null;

    const idleAction = idleClip ? mixer.clipAction(idleClip) : null;
    const walkAction = walkClip && walkClip !== idleClip ? mixer.clipAction(walkClip) : null;
    const sitAction = sitClip ? mixer.clipAction(sitClip) : null;

    if (idleAction) {
      idleAction.enabled = true;
      idleAction.setEffectiveWeight(1);
      if (idleClip && idleClip.duration > 0.1) {
        idleAction.time = Math.random() * idleClip.duration;
      }
      idleAction.play();
    }
    if (walkAction) {
      walkAction.enabled = true;
      walkAction.setEffectiveTimeScale(1.12);
      walkAction.setEffectiveWeight(0);
      walkAction.play();
    }
    if (sitAction) {
      sitAction.enabled = true;
      sitAction.setEffectiveWeight(0);
      sitAction.play();
    }

    // Evaluate Idle pose ONCE BEFORE snapshotting restQuats so un-keyed bones reset to the relaxed arms-down Idle pose (NEVER T-pose/senam!)
    mixer.update(0.01);
    const proceduralBoneNames = [
      'Head',
      'Neck',
      'Shoulder.L',
      'Shoulder.R',
      'UpperLeg.L',
      'UpperLeg.R',
      'LowerLeg.L',
      'LowerLeg.R',
      'Foot.L',
      'Foot.R',
      'UpperArm.L',
      'UpperArm.R',
      'LowerArm.L',
      'LowerArm.R',
      'Hand.R',
      'Index2.R',
      'Index3.R',
      'Middle2.R',
      'Middle3.R',
      'Ring2.R',
      'Ring3.R',
      'Pinky2.R',
      'Pinky3.R',
    ];
    const restQuats: { bone: THREE.Object3D; quat: THREE.Quaternion }[] = [];
    for (const bn of proceduralBoneNames) {
      for (const b of getBones(bn)) {
        restQuats.push({ bone: b, quat: b.quaternion.clone() });
      }
    }
    // Capture steady Idle-pose quaternions for the right arm so holding an umbrella locks the arm steady (no walk swing!)
    const rightArmIdleQuats: { bone: THREE.Object3D; quat: THREE.Quaternion }[] = [];
    if (idleAction) {
      if (walkAction) walkAction.setEffectiveWeight(0);
      if (sitAction) sitAction.setEffectiveWeight(0);
      idleAction.setEffectiveWeight(1);
      mixer.update(0.001);
      for (const bn of ['Shoulder.R', 'UpperArm.R', 'LowerArm.R', 'Hand.R']) {
        for (const b of getBones(bn)) {
          rightArmIdleQuats.push({ bone: b, quat: b.quaternion.clone() });
        }
      }
    }

    let walkBlend = 0;
    let sitBlend = 0;
    let carryBlend = 0;
    let carrying = false;
    let umbrellaVisible = false;
    let umbrellaGroup: THREE.Group | null = null;
    let umbrellaCanopyMat: THREE.MeshStandardMaterial | null = null;
    let raincoatActive = false;
    let cachedRaincoatTex: THREE.CanvasTexture | null = null;

    const getRaincoatTexture = (colorHex: number) => {
      if (cachedRaincoatTex) return cachedRaincoatTex;
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d')!;
      const col = new THREE.Color(colorHex);
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fillRect(0, 0, 128, 128);
      // Subtle waterproof vinyl sheen bands + dark front zipper seam
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(0, 0, 128, 22);
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(61, 0, 6, 128);
      // Crisp hi-vis reflective safety stripe across chest/waist
      ctx.fillStyle = '#d9f99d';
      ctx.fillRect(0, 56, 128, 10);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 59, 128, 4);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      cachedRaincoatTex = tex;
      return tex;
    };
    const tmpAxis = new THREE.Vector3();
    const tmpHandPos = new THREE.Vector3();
    const tmpParentQuat = new THREE.Quaternion();
    const tmpRootQuat = new THREE.Quaternion();
    const tmpDeltaQuat = new THREE.Quaternion();

    const ensureUmbrella = (canopyHex: number) => {
      if (!umbrellaGroup) {
        const ug = new THREE.Group();
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.3 });
        // Grip handle right at (0, 0, 0) where the right hand palm holds it!
        const handle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
        );
        handle.position.y = -0.02;
        ug.add(handle);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.92, 8), poleMat);
        pole.position.y = 0.44;
        ug.add(pole);
        umbrellaCanopyMat = new THREE.MeshStandardMaterial({
          color: canopyHex,
          roughness: 0.48,
          side: THREE.DoubleSide,
        });
        const canopy = new THREE.Mesh(
          new THREE.SphereGeometry(0.62, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
          umbrellaCanopyMat
        );
        canopy.position.y = 0.62;
        canopy.castShadow = true;
        ug.add(canopy);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 8), poleMat);
        tip.position.y = 1.25;
        ug.add(tip);
        ug.visible = false;
        root.add(ug);
        umbrellaGroup = ug;
      } else if (umbrellaCanopyMat) {
        umbrellaCanopyMat.color.setHex(canopyHex);
      }
      return umbrellaGroup;
    };

    // Rotate EVERY matching bone copy cleanly around any character-local axis!
    const rotateBonesAroundCharAxis = (
      boneName: string,
      ax: number,
      ay: number,
      az: number,
      angleRad: number
    ) => {
      if (Math.abs(angleRad) < 0.0001) return;
      const list = getBones(boneName);
      if (list.length === 0) return;
      root.updateWorldMatrix(true, false);
      root.getWorldQuaternion(tmpRootQuat);
      for (const bone of list) {
        if (!bone.parent) continue;
        bone.parent.updateWorldMatrix(true, false);
        bone.parent.getWorldQuaternion(tmpParentQuat);
        tmpAxis.set(ax, ay, az).applyQuaternion(tmpRootQuat).applyQuaternion(tmpParentQuat.invert()).normalize();
        tmpDeltaQuat.setFromAxisAngle(tmpAxis, angleRad);
        bone.quaternion.premultiply(tmpDeltaQuat);
      }
    };
    const rotateBonesAroundCharX = (boneName: string, angleRad: number) =>
      rotateBonesAroundCharAxis(boneName, 1, 0, 0, angleRad);

    let activeGesture: CharacterGesture | null = null;
    let gestureElapsed = 0;
    let gestureDuration = 0;

    const inst: AnimatedFbxCharacter = {
      group: root,
      isWalking: false,
      isSitting: false,
      setWalking(walking: boolean) {
        if (inst.isSitting && walking) return;
        inst.isWalking = walking;
      },
      setSitting(sitting: boolean) {
        if (inst.isSitting === sitting) return;
        inst.isSitting = sitting;
        if (sitting) {
          inst.isWalking = false;
          shadow.visible = false;
        } else {
          shadow.visible = true;
        }
      },
      setCarrying(c: boolean) {
        carrying = c;
      },
      setUmbrella(visible: boolean, canopyHex = 0x38bdf8) {
        umbrellaVisible = visible;
        if (visible) {
          const ug = ensureUmbrella(canopyHex);
          ug.visible = true;
        } else if (umbrellaGroup) {
          umbrellaGroup.visible = false;
        }
      },
      setRaincoat(visible: boolean, colorHex = 0x16a34a) {
        if (visible === raincoatActive) return;
        raincoatActive = visible;
        if (visible) {
          const rcTex = getRaincoatTexture(colorHex);
          for (const entry of clothingMats) {
            if (entry.kind === 'body') {
              entry.mat.color.setHex(0xffffff);
              entry.mat.map = rcTex;
              entry.mat.roughness = 0.18;
              entry.mat.metalness = 0.14;
              entry.mat.emissive.setHex(0x166534);
              entry.mat.emissiveIntensity = 0.12;
            } else {
              // Matching waterproof dark-green rain pants
              entry.mat.color.setHex(0x14532d);
              entry.mat.map = null;
              entry.mat.roughness = 0.22;
              entry.mat.metalness = 0.1;
              entry.mat.emissive.setHex(0x000000);
              entry.mat.emissiveIntensity = 0;
            }
            entry.mat.needsUpdate = true;
          }
        } else {
          for (const entry of clothingMats) {
            entry.mat.color.setHex(entry.origColor);
            entry.mat.map = entry.origMap;
            entry.mat.roughness = entry.origRoughness;
            entry.mat.metalness = entry.origMetalness;
            entry.mat.emissive.setHex(entry.origEmissive);
            entry.mat.emissiveIntensity = entry.origEmissiveIntensity;
            entry.mat.needsUpdate = true;
          }
        }
      },
      setBuildAndHeight(bodyBuild: number, heightRatio: number) {
        applyBuildAndHeight(bodyBuild, heightRatio);
      },
      playGesture(gesture: CharacterGesture, duration = 1.15) {
        activeGesture = gesture;
        gestureElapsed = 0;
        gestureDuration = Math.max(0.35, duration);
      },
      update(dt: number) {
        const clampedDt = Math.min(dt, 0.05);
        // Smooth continuous Idle <-> Walk <-> Sitting crossfade using native FBX Sitting clip!
        const targetWalk = inst.isWalking && !inst.isSitting ? 1 : 0;
        walkBlend += (targetWalk - walkBlend) * Math.min(1, clampedDt * 10);
        const targetSit = inst.isSitting ? 1 : 0;
        sitBlend += (targetSit - sitBlend) * Math.min(1, clampedDt * 6.5);
        carryBlend += ((carrying && !inst.isSitting ? 1 : 0) - carryBlend) * Math.min(1, clampedDt * 9.5);

        if (sitAction) {
          sitAction.setEffectiveWeight(sitBlend);
          if (walkAction) walkAction.setEffectiveWeight(walkBlend * (1 - sitBlend));
          if (idleAction) idleAction.setEffectiveWeight((1 - walkBlend) * (1 - sitBlend));
          // Lift hips & shift slightly forward so thighs sit cleanly ON TOP of the 0.47m wooden bench seat without clipping!
          cloned.position.y = baseGroundOffsetY + sitBlend * 0.2;
          cloned.position.z = sitBlend * 0.14;
        } else {
          if (walkAction && idleAction) {
            walkAction.setEffectiveWeight(walkBlend);
            idleAction.setEffectiveWeight(1 - walkBlend);
          }
          cloned.position.y = baseGroundOffsetY - sitBlend * 0.2;
          cloned.position.z = sitBlend * 0.1;
        }

        // Reset procedural bones to rest pose BEFORE mixer.update so un-keyed bones NEVER accumulate rotation across frames!
        for (const entry of restQuats) {
          entry.bone.quaternion.copy(entry.quat);
        }

        mixer.update(clampedDt);

        if (profile.armSpread > 0) {
          for (const shL of getBones('Shoulder.L')) shL.rotation.z += Math.min(0.12, profile.armSpread);
          for (const shR of getBones('Shoulder.R')) shR.rotation.z -= Math.min(0.12, profile.armSpread);
        }

        // Straighten Quaternius Modular_Animations Idle_Neutral's built-in 9° forward lean (skip for native Smooth_Female clips which already stand upright!)
        const idleWeight = (1 - walkBlend) * (1 - sitBlend);
        if (!preferNative && idleWeight > 0.01) {
          rotateBonesAroundCharX('UpperLeg.L', 0.26 * idleWeight);
          rotateBonesAroundCharX('UpperLeg.R', 0.26 * idleWeight);
          rotateBonesAroundCharX('Foot.L', -0.26 * idleWeight);
          rotateBonesAroundCharX('Foot.R', -0.26 * idleWeight);
        }

        if (!sitAction && sitBlend > 0.01) {
          // True seated pose applied to ALL skeleton copies: thighs forward 90° (+Z), knees bent 90° down (-Y), relaxed arms!
          const thighAngle = -1.52 * sitBlend;
          const kneeAngle = 1.52 * sitBlend;
          const armAngle = -0.48 * sitBlend;
          rotateBonesAroundCharX('UpperLeg.L', thighAngle);
          rotateBonesAroundCharX('UpperLeg.R', thighAngle);
          rotateBonesAroundCharX('LowerLeg.L', kneeAngle);
          rotateBonesAroundCharX('LowerLeg.R', kneeAngle);
          rotateBonesAroundCharX('UpperArm.L', armAngle);
          rotateBonesAroundCharX('LowerArm.L', -0.45 * sitBlend);
          if (!umbrellaVisible) {
            rotateBonesAroundCharX('UpperArm.R', armAngle);
            rotateBonesAroundCharX('LowerArm.R', -0.45 * sitBlend);
          }
        }

        if (carryBlend > 0.01) {
          // Relaxed natural two-handed basket carry with smooth blend (no arm popping!)
          rotateBonesAroundCharX('UpperArm.L', -0.22 * carryBlend);
          rotateBonesAroundCharX('LowerArm.L', -0.74 * carryBlend);
          if (!umbrellaVisible) {
            rotateBonesAroundCharX('UpperArm.R', -0.22 * carryBlend);
            rotateBonesAroundCharX('LowerArm.R', -0.74 * carryBlend);
          }
        }

        if (activeGesture && gestureDuration > 0) {
          gestureElapsed += clampedDt;
          const t = Math.min(1, gestureElapsed / gestureDuration);
          const env = Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - Math.max(0, (t - 0.78) / 0.22));
          if (activeGesture === 'wave') {
            const side = umbrellaVisible ? 'L' : 'R';
            const dir = side === 'R' ? 1 : -1;
            rotateBonesAroundCharX(`UpperArm.${side}`, -1.85 * env);
            rotateBonesAroundCharAxis(`UpperArm.${side}`, 0, 0, 1, dir * (0.38 + Math.sin(gestureElapsed * 15) * 0.24) * env);
            rotateBonesAroundCharX(`LowerArm.${side}`, -0.55 * env);
            rotateBonesAroundCharAxis('Head', 0, 0, 1, -dir * 0.08 * env);
          } else if (activeGesture === 'knock') {
            const side = umbrellaVisible ? 'L' : 'R';
            const tap = Math.max(0, Math.sin(gestureElapsed * 22)) * 0.36;
            rotateBonesAroundCharX(`UpperArm.${side}`, (-0.95 - tap * 0.4) * env);
            rotateBonesAroundCharX(`LowerArm.${side}`, (-1.15 + tap) * env);
          } else if (activeGesture === 'repair') {
            const work = Math.sin(gestureElapsed * 18) * 0.28;
            rotateBonesAroundCharX('UpperArm.L', (-0.82 + work) * env);
            rotateBonesAroundCharX('LowerArm.L', (-0.78 - work * 0.6) * env);
            if (!umbrellaVisible) {
              rotateBonesAroundCharX('UpperArm.R', (-0.82 - work) * env);
              rotateBonesAroundCharX('LowerArm.R', (-0.78 + work * 0.6) * env);
            }
            rotateBonesAroundCharX('Head', 0.14 * env);
          } else if (activeGesture === 'nod') {
            const nod = Math.sin(gestureElapsed * 14) * 0.28;
            rotateBonesAroundCharX('Head', nod * env);
          } else if (activeGesture === 'shake') {
            const shake = Math.sin(gestureElapsed * 18) * 0.34;
            rotateBonesAroundCharAxis('Head', 0, 1, 0, shake * env);
            if (!umbrellaVisible) {
              rotateBonesAroundCharX('UpperArm.R', -0.65 * env);
              rotateBonesAroundCharX('LowerArm.R', -0.9 * env);
            }
          } else if (activeGesture === 'celebrate') {
            const cheer = Math.sin(gestureElapsed * 16) * 0.18;
            rotateBonesAroundCharX('UpperArm.L', (-2.15 + cheer) * env);
            rotateBonesAroundCharAxis('UpperArm.L', 0, 0, 1, -0.35 * env);
            if (!umbrellaVisible) {
              rotateBonesAroundCharX('UpperArm.R', (-2.15 - cheer) * env);
              rotateBonesAroundCharAxis('UpperArm.R', 0, 0, 1, 0.35 * env);
            }
            cloned.position.y += Math.abs(Math.sin(gestureElapsed * 12)) * 0.06 * env;
          }
          if (gestureElapsed >= gestureDuration) {
            activeGesture = null;
          }
        }

        if (umbrellaVisible && umbrellaGroup) {
          // Lock the right arm to its steady Idle pose first so it NEVER swings back and forth while walking!
          for (const entry of rightArmIdleQuats) {
            entry.bone.quaternion.copy(entry.quat);
          }
          if (profile.armSpread > 0) {
            for (const shR of getBones('Shoulder.R')) shR.rotation.z -= Math.min(0.12, profile.armSpread);
          }
          // Natural steady upright umbrella grip: upper arm close to torso, forearm bent up holding the handle steadily!
          rotateBonesAroundCharX('UpperArm.R', -0.24);
          rotateBonesAroundCharX('LowerArm.R', -1.24);
          for (const fName of ['Index2.R', 'Index3.R', 'Middle2.R', 'Middle3.R', 'Ring2.R', 'Ring3.R', 'Pinky2.R', 'Pinky3.R']) {
            for (const fb of getBones(fName)) {
              fb.rotation.x += 0.95;
            }
          }
          root.updateMatrixWorld(true);
          const handR = getBone('Hand.R') ?? getBone('LowerArm.R');
          if (handR) {
            handR.getWorldPosition(tmpHandPos);
            root.worldToLocal(tmpHandPos);
            // Offset +0.095 forward from wrist joint straight into the center of the palm!
            umbrellaGroup.position.set(tmpHandPos.x + 0.01, tmpHandPos.y - 0.01, tmpHandPos.z + 0.095);
          } else {
            umbrellaGroup.position.set(-0.18, 1.16, 0.31);
          }
          // Tilt canopy slightly inward (+Z roll) so it centers right above the character's head
          umbrellaGroup.rotation.set(-0.04, 0, 0.14);
        }
      },
    };

    inst.update(0.016);
    return inst;
  }
}

export const quaterniusChars = new QuaterniusCharacterManager();

export function quaterniusOptsFromPlayer(p: PlayerAppearance): QuaterniusCharOptions {
  // Migrate legacy bodyType/bodyHeight if present
  let bodyBuild = p.bodyBuild;
  if (bodyBuild === undefined) {
    bodyBuild =
      p.bodyType === 'kurus'
        ? 10
        : p.bodyType === 'berisi'
          ? 75
          : p.bodyType === 'gendut'
            ? 95
            : 45;
  }
  let heightRatio = p.heightRatio;
  if (heightRatio === undefined) {
    heightRatio = p.bodyHeight === 'pendek' ? 15 : p.bodyHeight === 'tinggi' ? 85 : 50;
  }

  return {
    gender: p.gender,
    outfitStyle: p.outfitStyle,
    bodyBuild,
    heightRatio,
    accessory: p.accessory ?? 'none',
    skinColor: p.skinColor,
    hairColor: p.hairColor,
    shirtColor: p.shirtColor,
    pantsColor: p.pantsColor,
    isIbuKos: Boolean(p.useIbuKosModel),
    isBapakKos: !p.useIbuKosModel && p.gender === 'male',
  };
}
