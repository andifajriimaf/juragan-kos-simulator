import * as THREE from 'three';
import { createGltfLoader } from './gltfLoader';
import type { AnimatedFbxCharacter, QuaterniusCharOptions, RiggedGlbBundle } from './characters/types';
import { attachContactShadow } from './characters/contactShadow';
import { applyTextureFallbacks } from './characters/modelUtils';
import { createRiggedGlbNpc } from './characters/riggedNpc';

export type { AnimatedFbxCharacter, CharacterGesture, FishingPose, QuaterniusCharOptions } from './characters/types';
export { attachContactShadow } from './characters/contactShadow';
export { computeSkinnedBox3 } from './characters/modelUtils';
export { quaterniusOptsFromPlayer } from './characters/playerOptions';

// Cache model di service worker bersifat cache-first. Pertahankan URL logis di data penghuni.
const COZY_FACE_V3_MODELS = new Set([
  './models/characters/pemilik-wanita.glb',
  './models/npcs/pak-rt-hendra.glb',
  './models/npcs/sari.glb',
  './models/smooth/juragan-somad.glb',
]);

function characterAssetUrl(url: string): string {
  return COZY_FACE_V3_MODELS.has(url) ? `${url}?v=face-v3` : url;
}

function applyCozyOwnerLook(root: THREE.Object3D) {
  // Harvest-Moon-like cozy warmth: subtle, no cheek glow/orange overshoot.
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const next = mats.map((mat) => {
      if (!mat || !(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) return mat;
      const src = mat as THREE.MeshStandardMaterial;
      // Clone to avoid mutating shared cached material.
      const m = src.clone();
      // No color multiply: keep face/cheek texture as-authored.
      // (warmth comes from the texture grade inside the GLB)
      m.emissive = new THREE.Color(0x000000);
      m.emissiveIntensity = 0;
      m.roughness = Math.min(1, Math.max(0.78, (m.roughness ?? 0.84)));
      m.metalness = Math.min(0.06, m.metalness ?? 0);
      m.needsUpdate = true;
      return m;
    });
    mesh.material = Array.isArray(mesh.material) ? next : next[0];
  });
}

// Versi khusus empat penghuni agar service worker tidak memakai GLB lama dari cache.
const COZY_TENANT_MODELS = new Set([
  './models/smooth/mahasiswa.glb',
  './models/smooth/karyawati.glb',
  './models/smooth/karyawan.glb',
  './models/smooth/gadis-hijab.glb',
]);

/** Loads and caches character GLBs (max 2 in flight) and builds animated characters from them. */
class QuaterniusCharacterManager {
  private pakRwCache: RiggedGlbBundle | null = null;
  private pakRwLoading: Promise<RiggedGlbBundle> | null = null;
  private ojolCache: RiggedGlbBundle | null = null;
  private ojolLoading: Promise<RiggedGlbBundle> | null = null;
  private customGlbCache = new Map<string, RiggedGlbBundle>();
  private customGlbLoading = new Map<string, Promise<RiggedGlbBundle>>();
  private activeGlbLoads = 0;
  private glbLoadQueue: (() => void)[] = [];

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

  private async loadRiggedGlb(modelUrl: string): Promise<RiggedGlbBundle> {
    const url = COZY_TENANT_MODELS.has(modelUrl) ? `${modelUrl}?v=cozy-tenants-2` : modelUrl;
    const cached = this.customGlbCache.get(url);
    if (cached) return cached;
    const inflight = this.customGlbLoading.get(url);
    if (inflight) return inflight;
    const p = (async () => {
      await this.acquireGlbSlot();
      try {
        const gltfLoader = createGltfLoader();
        const gltf = await gltfLoader.loadAsync(characterAssetUrl(url));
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

  private async loadOjol(): Promise<RiggedGlbBundle> {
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

  private async loadPakRw(): Promise<RiggedGlbBundle> {
    if (this.pakRwCache) return this.pakRwCache;
    if (this.pakRwLoading) return this.pakRwLoading;
    const gltfLoader = createGltfLoader();
    const url = characterAssetUrl('./models/npcs/pak-rt-hendra.glb');
    this.pakRwLoading = gltfLoader.loadAsync(url).then((gltf) => {
      applyTextureFallbacks(gltf.scene);
      this.pakRwCache = { scene: gltf.scene, clips: gltf.animations ?? [] };
      return this.pakRwCache;
    });
    return this.pakRwLoading;
  }

  public async createAsync(opts: QuaterniusCharOptions): Promise<AnimatedFbxCharacter> {
    let ch: AnimatedFbxCharacter;
    // Match the main character's (Pemilik Kos) exact sitting pose: dropY=0.14 & handsOnThighs=true
    // keeps pelvis/thighs resting naturally on garden bench slats with feet planted on the ground.
    const pixarSitPose = { dropY: 0.14, handsOnThighs: true };
    if (opts.customGlbUrl) {
      const bundle = await this.loadRiggedGlb(opts.customGlbUrl);
      ch = createRiggedGlbNpc(bundle, opts.customGlbHeight ?? 1.66, pixarSitPose);
    } else if (opts.isOjol) {
      const ojolBundle = await this.loadOjol();
      ch = createRiggedGlbNpc(ojolBundle, 1.68);
    } else if (opts.isPakRw) {
      const pakRwBundle = await this.loadPakRw();
      ch = createRiggedGlbNpc(pakRwBundle, 1.68, pixarSitPose);
    } else if (opts.isBapakKos) {
      const priaBundle = await this.loadRiggedGlb('./models/characters/pemilik-pria.glb?v=4');
      // Slightly shorter + warm material pass for a cozier Harvest-Moon-like vibe.
      ch = createRiggedGlbNpc(priaBundle, 1.6, pixarSitPose);
      applyCozyOwnerLook(ch.group);
    } else if (opts.isIbuKos) {
      const ibuBundle = await this.loadRiggedGlb('./models/characters/pemilik-wanita.glb');
      ch = createRiggedGlbNpc(ibuBundle, 1.62, pixarSitPose);
    } else {
      // Fallback to lightweight smooth GLB characters instead of legacy 18 MB FBX assets
      const fallbackUrl =
        opts.gender === 'female' ? './models/smooth/karyawati.glb' : './models/smooth/mahasiswa.glb';
      const fallbackHeight = opts.gender === 'female' ? 1.62 : 1.68;
      const bundle = await this.loadRiggedGlb(fallbackUrl);
      ch = createRiggedGlbNpc(bundle, fallbackHeight, pixarSitPose);
    }
    if (!ch.group.getObjectByName('__contactShadow')) {
      attachContactShadow(ch.group, 0.42, 0.42, 0.022);
    }
    return ch;
  }
}

export const quaterniusChars = new QuaterniusCharacterManager();
