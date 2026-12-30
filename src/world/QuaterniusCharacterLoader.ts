import * as THREE from 'three';
import { setRigBounds } from './rigBounds.ts';
import { createGltfLoader } from './gltfLoader';
import { applyGltfTextureBudget, getGltfTextureMaxSize } from './gltfTextureBudget';
import { AsyncLoadCache } from './asyncLoadCache.ts';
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

// Pisahkan versi per batch agar perangkat hanya mengunduh ulang model yang berubah.
const COZY_TENANT_MODELS = new Set([
  './models/smooth/mahasiswa.glb',
  './models/smooth/karyawati.glb',
  './models/smooth/karyawan.glb',
  './models/smooth/gadis-hijab.glb',
]);

const COZY_STAFF_MODELS = new Set([
  './models/smooth/bu-dewi.glb',
  './models/smooth/laundry-staff.glb',
  './models/smooth/montir-staff.glb',
  './models/smooth/ojol-smooth.glb',
]);

const COZY_TENANT_BATCH_4 = new Set([
  './models/smooth/gamer.glb',
  './models/smooth/atlet.glb',
  './models/smooth/gitaris.glb',
  './models/smooth/kreator.glb',
  './models/smooth/pekerja.glb',
]);

const COZY_WARGA_BATCH_5 = new Set([
  './models/warga/warga-bu-sari.glb',
  './models/warga/warga-pak-budi.glb',
  './models/warga/warga-nadia.glb',
  './models/warga/warga-mas-raka.glb',
  './models/warga/warga-bang-fajar.glb',
]);

const COZY_WARGA_BATCH_6 = new Set([
  './models/warga/warga-bu-tini.glb',
  './models/warga/warga-mas-galih.glb',
  './models/warga/warga-mas-yoga.glb',
  './models/warga/warga-mbak-intan.glb',
  './models/warga/warga-pak-wahyu.glb',
]);

function characterAssetUrl(url: string): string {
  if (url === './models/smooth/tamu-malam.glb') return `${url}?v=cozy-pengunjung-7`;
  if (COZY_WARGA_BATCH_6.has(url)) return `${url}?v=cozy-warga-6`;
  if (COZY_WARGA_BATCH_5.has(url)) return `${url}?v=cozy-warga-5`;
  if (COZY_TENANT_BATCH_4.has(url)) return `${url}?v=cozy-tenants-4`;
  if (COZY_STAFF_MODELS.has(url)) return `${url}?v=cozy-staff-3`;
  if (COZY_TENANT_MODELS.has(url)) return `${url}?v=cozy-tenants-2`;
  if (COZY_FACE_V3_MODELS.has(url)) return `${url}?v=face-v3`;
  return url;
}

/** Loads and caches character GLBs (max 2 in flight) and builds animated characters from them. */
class QuaterniusCharacterManager {
  private readonly glbCache = new AsyncLoadCache<RiggedGlbBundle>(
    async (url) => {
      const gltf = await createGltfLoader().loadAsync(url);
      // Keep portrait detail (512px minimum on mobile), but avoid oversized character
      // textures competing with garden assets. Embedded portrait names are not shared.
      const budget = getGltfTextureMaxSize();
      if (budget > 0) applyGltfTextureBudget(gltf.scene, Math.max(512, budget));
      applyTextureFallbacks(gltf.scene);
      return { modelUrl: url, scene: gltf.scene, clips: gltf.animations ?? [] };
    },
    2,
    (next) => {
      if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(next);
      else setTimeout(next, 0);
    }
  );

  private loadRiggedGlb(modelUrl: string): Promise<RiggedGlbBundle> {
    return this.glbCache.get(characterAssetUrl(modelUrl));
  }

  // Homecoming animates its own skeletons, sharing the normal game asset cache.
  public loadHomecomingCast(female: boolean) {
    return Promise.all([
      this.loadRiggedGlb(female ? './models/characters/pemilik-wanita.glb' : './models/characters/pemilik-pria.glb?v=4'),
      this.loadRiggedGlb('./models/smooth/ojol-smooth.glb'),
      this.loadRiggedGlb('./models/npcs/pak-rt-hendra.glb'),
    ]);
  }

  // Only upright Kos actors opt in. Rider, portrait and player rigs have their
  // own framing and pose rules. Keep the hitbox and carried props independent.
  public async createKosNpc(
    opts: QuaterniusCharOptions & { customGlbUrl: string; customGlbHeight: number },
  ): Promise<AnimatedFbxCharacter> {
    const rig = await this.createAsync(opts);
    setRigBounds(rig.group, opts.customGlbHeight);
    return rig;
  }

  public async createAsync(opts: QuaterniusCharOptions): Promise<AnimatedFbxCharacter> {
    let ch: AnimatedFbxCharacter;
    // Match the main character's (Pemilik Kos) exact sitting pose: dropY=0.14 & handsOnThighs=true
    // keeps pelvis/thighs resting naturally on garden bench slats with feet planted on the ground.
    const pixarSitPose = { dropY: 0.14, handsOnThighs: true };
    const umbrella = opts.streetUmbrella ? 'street' : false;
    if (opts.customGlbUrl) {
      const bundle = await this.loadRiggedGlb(opts.customGlbUrl);
      ch = createRiggedGlbNpc(bundle, opts.customGlbHeight ?? 1.66, pixarSitPose, umbrella);
    } else if (opts.isOjol) {
      const ojolBundle = await this.loadRiggedGlb('./models/smooth/ojol-smooth.glb');
      ch = createRiggedGlbNpc(ojolBundle, 1.68);
    } else if (opts.isPakRw) {
      const pakRwBundle = await this.loadRiggedGlb('./models/npcs/pak-rt-hendra.glb');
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
      ch = createRiggedGlbNpc(bundle, fallbackHeight, pixarSitPose, umbrella);
    }
    if (!ch.group.getObjectByName('__contactShadow')) {
      attachContactShadow(ch.group, 0.42, 0.42, 0.022);
    }
    return ch;
  }
}

export const quaterniusChars = new QuaterniusCharacterManager();
