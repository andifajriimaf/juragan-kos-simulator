import * as THREE from 'three';
import { createGltfLoader } from './gltfLoader';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  HeadAccessory,
  OutfitStyle,
  PlayerAppearance,
} from '../types';

const batikTexLoader = new THREE.TextureLoader();
let cachedIbuKosBatikTex: THREE.Texture | null = null;
let cachedIbuKosFaceTex: THREE.Texture | null = null;

// Shared lightweight radial contact shadow (1 texture + 1 geometry + 1 material for all characters/vehicles)
let sharedContactShadowGeo: THREE.PlaneGeometry | null = null;
let sharedContactShadowMat: THREE.MeshBasicMaterial | null = null;

export function attachContactShadow(
  parent: THREE.Object3D,
  radiusX = 0.44,
  radiusZ = 0.44,
  yOffset = 0.022
): THREE.Mesh {
  if (!sharedContactShadowGeo) {
    sharedContactShadowGeo = new THREE.PlaneGeometry(2, 2);
    sharedContactShadowGeo.rotateX(-Math.PI / 2);
    sharedContactShadowGeo.userData.shared = true;
  }
  if (!sharedContactShadowMat) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.56)');
      grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.24)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    tex.userData.shared = true;
    sharedContactShadowMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    sharedContactShadowMat.userData.shared = true;
  }
  const mesh = new THREE.Mesh(sharedContactShadowGeo, sharedContactShadowMat);
  mesh.name = '__contactShadow';
  mesh.scale.set(radiusX, 1, radiusZ);
  mesh.position.set(0, yOffset, 0);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 1;
  parent.add(mesh);
  return mesh;
}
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
  /** Keep the feet planted every frame (used by the player). */
  dynamicGrounding?: boolean;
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

/**
 * Compute an accurate world-space bounding box for both static meshes and quantized SkinnedMeshes.
 * Plain THREE.Box3.setFromObject() reads unskinned vertex attributes, which are shifted when a GLB
 * uses KHR_mesh_quantization (offset baked into inverseBindMatrices), causing characters to sink!
 */
export function computeSkinnedBox3(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const meshBox = new THREE.Box3();
  root.traverse((obj) => {
    const sm = obj as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh && sm.skeleton) {
      sm.skeleton.update();
      sm.computeBoundingBox();
      if (sm.boundingBox && !sm.boundingBox.isEmpty()) {
        meshBox.copy(sm.boundingBox).applyMatrix4(sm.matrixWorld);
        box.union(meshBox);
      }
      return;
    }
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      if (m.geometry.boundingBox && !m.geometry.boundingBox.isEmpty()) {
        meshBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
        box.union(meshBox);
      }
    }
  });
  return box.isEmpty() ? new THREE.Box3().setFromObject(root) : box;
}

/**
 * If a GLB texture fails to load (CSP, 404, decode error) the material stays plain white.
 * Give such materials a sensible fallback color based on what they represent.
 */
function applyTextureFallbacks(root: THREE.Object3D) {
  const rules: [RegExp, number][] = [
    [/hair|beard|brow|mustache/, 0x2a1d17],
    [/eye|pupil|iris/, 0x181412],
    [/skin|face|head|hand|ear|neck/, 0xd9a066],
    [/shirt|top|torso|jacket|dress|batik/, 0x4f7cac],
    [/pant|short|leg|jean|skirt/, 0x2f3b4a],
    [/shoe|sneaker|sandal|foot|boot/, 0x1f2937],
    [/hat|cap|peci|helmet/, 0x334155],
  ];
  let texturedMaterials = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (mat instanceof THREE.MeshStandardMaterial && mat.map) texturedMaterials++;
    }
  });
  // If at least one texture loaded, plain white materials are intentional: leave them alone.
  if (texturedMaterials > 0) return;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
      if (mat.map || mat.vertexColors || mat.color.getHex() !== 0xffffff) continue;
      const key = `${mesh.name} ${mat.name}`.toLowerCase();
      const hit = rules.find(([re]) => re.test(key));
      mat.color.setHex(hit ? hit[1] : 0xb08968);
    }
  });
}

// Respect the OS "reduce motion" setting for decorative 3D motion (idle sway, head wander).
const PREFERS_REDUCED_MOTION =
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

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
    // Softer, less plastic skin: a touch more roughness and only a hint of fill light
    // so faces keep shape instead of looking flat.
    std.roughness = 0.56;
    std.metalness = 0.0;
    std.emissive.setHex(opts.skinColor).multiplyScalar(0.035);
    applyStylizedRim(std, 0.3);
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
  private pakBudiCache: THREE.Group | null = null;
  private pakBudiLoading: Promise<THREE.Group> | null = null;
  private pakRwCache: { scene: THREE.Group; clips: THREE.AnimationClip[] } | null = null;
  private pakRwLoading: Promise<{ scene: THREE.Group; clips: THREE.AnimationClip[] }> | null = null;
  private ojolCache: { scene: THREE.Group; clips: THREE.AnimationClip[] } | null = null;
  private ojolLoading: Promise<{ scene: THREE.Group; clips: THREE.AnimationClip[] }> | null = null;
  private customGlbCache = new Map<string, { scene: THREE.Group; clips: THREE.AnimationClip[] }>();
  private customGlbLoading = new Map<string, Promise<{ scene: THREE.Group; clips: THREE.AnimationClip[] }>>();
  private activeGlbLoads = 0;
  private glbLoadQueue: (() => void)[] = [];
  private sharedNpcHitboxGeo: THREE.CylinderGeometry | null = null;
  private sharedNpcHitboxMat: THREE.MeshBasicMaterial | null = null;

  private acquireGlbSlot(): Promise<void> {
    if (this.activeGlbLoads < 2) {
      this.activeGlbLoads++;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.glbLoadQueue.push(() => {
        this.activeGlbLoads++;
        resolve();
      });
    });
  }

  private releaseGlbSlot() {
    this.activeGlbLoads = Math.max(0, this.activeGlbLoads - 1);
    const next = this.glbLoadQueue.shift();
    if (next) {
      if (typeof requestAnimationFrame !== 'undefined') {
        requestAnimationFrame(() => next());
      } else {
        setTimeout(next, 0);
      }
    }
  }

  private getSharedNpcHitbox(): { geo: THREE.CylinderGeometry; mat: THREE.MeshBasicMaterial } {
    if (!this.sharedNpcHitboxGeo) {
      this.sharedNpcHitboxGeo = new THREE.CylinderGeometry(0.38, 0.38, 1.75, 6);
      this.sharedNpcHitboxGeo.userData.shared = true;
    }
    if (!this.sharedNpcHitboxMat) {
      this.sharedNpcHitboxMat = new THREE.MeshBasicMaterial({
        colorWrite: false,
        depthWrite: false,
        transparent: true,
        opacity: 0,
      });
      this.sharedNpcHitboxMat.userData.shared = true;
    }
    return { geo: this.sharedNpcHitboxGeo, mat: this.sharedNpcHitboxMat };
  }

  private async loadRiggedGlb(url: string): Promise<{ scene: THREE.Group; clips: THREE.AnimationClip[] }> {
    const cached = this.customGlbCache.get(url);
    if (cached) return cached;
    const inflight = this.customGlbLoading.get(url);
    if (inflight) return inflight;
    const p = (async () => {
      await this.acquireGlbSlot();
      try {
        const gltfLoader = createGltfLoader();
        const gltf = await gltfLoader.loadAsync(url);
        applyTextureFallbacks(gltf.scene);
        const bundle = { scene: gltf.scene, clips: gltf.animations ?? [] };
        this.customGlbCache.set(url, bundle);
        return bundle;
      } finally {
        this.releaseGlbSlot();
      }
    })();
    this.customGlbLoading.set(url, p);
    return p;
  }

  private async loadOjol(): Promise<{ scene: THREE.Group; clips: THREE.AnimationClip[] }> {
    if (this.ojolCache) return this.ojolCache;
    if (this.ojolLoading) return this.ojolLoading;
    const gltfLoader = createGltfLoader();
    this.ojolLoading = gltfLoader.loadAsync('./models/smooth/ojol-smooth.glb').then((gltf) => {
      applyTextureFallbacks(gltf.scene);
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
        // Prevent SkinnedMesh bind-pose bounding spheres from falsely culling walking/carrying NPCs (e.g. Ojol)
        m.frustumCulled = false;
        // Skip CPU-skinning 70k-vertex SkinnedMeshes during raycasting; the 12-triangle hitbox below handles clicks/aiming!
        m.raycast = () => {};
      }
    });
    const { geo: hitGeo, mat: hitMat } = this.getSharedNpcHitbox();
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.y = targetHeight * 0.5;
    hitMesh.castShadow = false;
    hitMesh.receiveShadow = false;
    root.add(hitMesh);

    const box = computeSkinnedBox3(cloned);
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
    // Bone naming differs between rigs: fall back to any left/right foot or toe bone.
    let footLBone = bFootL;
    let footRBone = bFootR;
    if (!footLBone || !footRBone) {
      cloned.traverse((o) => {
        if (!(o as THREE.Bone).isBone) return;
        if (!footLBone && /left.*(foot|toe)|foot.*l$/i.test(o.name)) footLBone = o;
        if (!footRBone && /right.*(foot|toe)|foot.*r$/i.test(o.name)) footRBone = o;
      });
    }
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
    // Keep only tracks whose target bone exists on this skeleton: unmatched tracks spam
    // "No target node found" and leave parts of the body unanimated.
    const boneNames = new Set<string>();
    cloned.traverse((o) => boneNames.add(o.name));
    const clips = bundle.clips.map((clip) => {
      const copy = clip.clone();
      copy.tracks = copy.tracks.filter((t) => {
        const dot = t.name.lastIndexOf('.');
        const node = dot > 0 ? t.name.slice(0, dot) : t.name;
        return boneNames.has(node);
      });
      return copy;
    });
    const explicitIdle = clips.find((c) => /^idle/i.test(c.name)) ?? null;
    const clipWalk = clips.find((c) => /walk/i.test(c.name)) ?? null;
    const explicitSpecial =
      clips.find((c) => /wave|lookphone|lookaround|talk|greet/i.test(c.name)) ?? null;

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
      for (const fb of [footLBone, footRBone]) {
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
    let prevAppliedHeadYaw = 0;
    let lastPosX = root.position.x;
    let lastPosZ = root.position.z;
    let hasLastPos = false;
    let walkTimeScale = 1;
    let umbrellaGroup: THREE.Group | null = null;
    let umbrellaCanopyMat: THREE.MeshStandardMaterial | null = null;
    if (actIdle && explicitIdle && explicitIdle.duration > 0.1) {
      // Randomize idle clip starting phase so nearby NPCs never bob in robotic unison
      actIdle.time = Math.random() * explicitIdle.duration;
    }

    const applyWalkState = (w: boolean) => {
      if (actIdle) {
        // Never fade to nothing when a walk clip is missing: stay in Idle instead of T-pose.
        switchAction(w && actWalk ? actWalk : actIdle, 0.2);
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
        if (sitting === s) return;
        const was = sitting;
        sitting = s;
        character.isSitting = s;
        if (s) {
          applyWalkState(false);
        } else if (was) {
          // Snap immediately back to standing pose when getting up so the character
          // never floats/glides off the bench in a sitting pose before standing.
          sitBlend = 0;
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
      },
      setCarrying(c: boolean) {
        carrying = c;
      },
      setUmbrella(visible: boolean, canopyHex = 0x2563eb) {
        hasUmbrella = visible;
        if (visible && !umbrellaGroup) {
          umbrellaGroup = new THREE.Group();
          // Pivot (0, 0, 0) sits right in the palm so tilting never pulls the shaft out of the hand!
          const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.014, 0.014, 0.94, 6),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
          );
          pole.position.y = 0.41;
          umbrellaGroup.add(pole);
          umbrellaCanopyMat = new THREE.MeshStandardMaterial({
            color: canopyHex,
            roughness: 0.55,
            side: THREE.DoubleSide,
          });
          const canopy = new THREE.Mesh(
            new THREE.SphereGeometry(0.52, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
            umbrellaCanopyMat
          );
          canopy.position.y = 0.36;
          umbrellaGroup.add(canopy);
          umbrellaGroup.position.set(-0.18, 0.98, 0.16);
          umbrellaGroup.rotation.set(-0.14, 0, 0.16);
          root.add(umbrellaGroup);
        }
        if (umbrellaGroup) {
          umbrellaGroup.visible = visible;
          if (umbrellaCanopyMat) umbrellaCanopyMat.color.setHex(canopyHex);
        }
      },
      setBuildAndHeight(_bodyBuild: number, _heightRatio: number) {},
      playGesture(_gesture: CharacterGesture, duration = 1.6) {
        // While walking, keep the locomotion clip: swapping it for a gesture makes the feet slide.
        if (walking) return;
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
              const targetTs = Math.max(0.72, Math.min(2.25, speed / 1.48));
              walkTimeScale += (targetTs - walkTimeScale) * Math.min(1, safeDt * 8);
              actWalk.setEffectiveTimeScale(walkTimeScale);
            }
          }
          lastPosX = root.position.x;
          lastPosZ = root.position.z;
          hasLastPos = true;
        } else {
          hasLastPos = false;
        }
        // Undo any previous additive head yaw before mixer/rest evaluation so heads NEVER accumulate & spin 360°!
        if (bHead && prevAppliedHeadYaw !== 0) {
          bHead.rotation.y -= prevAppliedHeadYaw;
          prevAppliedHeadYaw = 0;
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
            // Keep right hand holding umbrella handle close to shoulder so canopy centers over head!
            aimBoneToward(bArmR, bForeR, -0.1, -0.82, 0.56, umbrellaBlend);
            aimBoneToward(bForeR, bHandR, 0.14, 0.72, 0.68, umbrellaBlend);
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
            aimBoneToward(bArmR, bForeR, -0.1, -0.82, 0.56, umbrellaBlend);
            aimBoneToward(bForeR, bHandR, 0.14, 0.72, 0.68, umbrellaBlend);
          } else if (carryBlend > 0.01) {
            aimBoneToward(bArmL, bForeL, 0.08, -0.72, 0.69, carryBlend);
            aimBoneToward(bForeL, bHandL, -0.32, -0.05, 0.94, carryBlend);
            aimBoneToward(bArmR, bForeR, -0.08, -0.72, 0.69, carryBlend);
            aimBoneToward(bForeR, bHandR, 0.32, -0.05, 0.94, carryBlend);
          } else if (umbrellaBlend > 0.01) {
            aimBoneToward(bArmR, bForeR, -0.1, -0.82, 0.56, umbrellaBlend);
            aimBoneToward(bForeR, bHandR, 0.14, 0.72, 0.68, umbrellaBlend);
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
            prevAppliedHeadYaw = headYawCur;
          }
        }
        if (hasUmbrella && umbrellaGroup && bHandR) {
          bHandR.updateWorldMatrix(true, false);
          bHandR.getWorldPosition(_vA);
          root.worldToLocal(_vA);
          umbrellaGroup.position.set(_vA.x + 0.025, _vA.y + 0.05, _vA.z + 0.045);
        }
      },
    };
    return character;
  }

  private async loadPakRw(): Promise<{ scene: THREE.Group; clips: THREE.AnimationClip[] }> {
    if (this.pakRwCache) return this.pakRwCache;
    if (this.pakRwLoading) return this.pakRwLoading;
    const gltfLoader = createGltfLoader();
    this.pakRwLoading = gltfLoader.loadAsync('./models/pak_rw.glb?v=2').then((gltf) => {
      applyTextureFallbacks(gltf.scene);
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
    const gltfLoader = createGltfLoader();
    this.pakBudiLoading = gltfLoader.loadAsync('./models/pak-budi-3d.glb').then((gltf) => {
      applyTextureFallbacks(gltf.scene);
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
    const box = computeSkinnedBox3(cloned);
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
            new THREE.CylinderGeometry(0.014, 0.014, 0.85, 6),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
          );
          pole.position.y = 0.42;
          umbrellaGroup.add(pole);
          umbrellaCanopyMat = new THREE.MeshStandardMaterial({ color: canopyHex, roughness: 0.55 });
          const canopy = new THREE.Mesh(
            new THREE.SphereGeometry(0.44, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
            umbrellaCanopyMat
          );
          canopy.position.y = 0.72;
          umbrellaGroup.add(canopy);
          umbrellaGroup.position.set(0.3, 0.92, 0.14);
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

  public async createAsync(opts: QuaterniusCharOptions): Promise<AnimatedFbxCharacter> {
    let ch: AnimatedFbxCharacter;
    if (opts.customGlbUrl) {
      const bundle = await this.loadRiggedGlb(opts.customGlbUrl);
      ch = this.createRiggedGlbNpc(bundle, opts.customGlbHeight ?? 1.66);
    } else if (opts.isOjol) {
      const ojolBundle = await this.loadOjol();
      ch = this.createRiggedGlbNpc(ojolBundle, 1.68);
    } else if (opts.isPakRw) {
      const pakRwBundle = await this.loadPakRw();
      ch = this.createPakRw(pakRwBundle, opts);
    } else if (opts.isBapakKos) {
      const pakBudiBundle = await this.loadRiggedGlb('./models/pak-budi-3d.glb?v=2');
      ch = this.createRiggedGlbNpc(pakBudiBundle, 1.68);
    } else if (opts.isIbuKos) {
      const ibuBundle = await this.loadRiggedGlb('./models/ibu_kos.glb');
      ch = this.createRiggedGlbNpc(ibuBundle, 1.62);
    } else {
      // Fallback to lightweight smooth GLB characters instead of legacy 18 MB FBX assets
      const fallbackUrl =
        opts.gender === 'female' ? './models/smooth/karyawati.glb' : './models/smooth/mahasiswa.glb';
      const fallbackHeight = opts.gender === 'female' ? 1.62 : 1.68;
      const bundle = await this.loadRiggedGlb(fallbackUrl);
      ch = this.createRiggedGlbNpc(bundle, fallbackHeight);
    }
    if (!ch.group.getObjectByName('__contactShadow')) {
      attachContactShadow(ch.group, 0.42, 0.42, 0.022);
    }
    return ch;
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
    dynamicGrounding: true,
  };
}
