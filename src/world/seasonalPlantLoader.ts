import * as THREE from 'three';
import { loadKosTreeTemplates } from './naturePackTrees';
import { createGltfLoader } from './gltfLoader';
import { applyGltfTextureBudget, externalGltfTextureSources } from './gltfTextureBudget';
import { addPropContactShadow } from './buildingContactShadows';
import {
  getNaturePackEntry,
  naturePackUrl,
  type NaturePackEntry,
} from './seasonalPlantManifest';

export interface NaturePlantMount {
  readonly group: THREE.Group;
  readonly scale: number;
}

export interface SpawnNaturePlantOptions {
  readonly scale?: number;
  readonly winter?: boolean;
  readonly position?: { x: number; y: number; z: number };
  readonly rotationY?: number;
  readonly castShadow?: boolean;
  readonly receiveShadow?: boolean;
  /** Tambah bayangan kontak di pangkal (berguna untuk pohon/semak). */
  readonly contactShadow?: boolean | number;
}

const templateCache = new Map<string, Promise<THREE.Group>>();

function adaptMaterialName(mat: THREE.Material, entry: NaturePackEntry): THREE.Material {
  const name = (mat.name || '').toLowerCase();
  // Pine needle materials need "pine_boughs" token so SeasonalFoliageSystem
  // keeps them evergreen (no pink/white seasonal tint).
  if (entry.evergreen && (name.includes('leaf') || name.includes('pine') || name.includes('needle'))) {
    if (!name.includes('pine_boughs')) {
      const cloned = mat.clone();
      cloned.name = `${mat.name || 'Leaves'}_pine_boughs`;
      return cloned;
    }
  }
  return mat;
}

function prepareClone(root: THREE.Group, entry: NaturePackEntry, castShadow: boolean, receiveShadow: boolean): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = castShadow;
    obj.receiveShadow = receiveShadow;
    const mat = obj.material;
    if (Array.isArray(mat)) {
      obj.material = mat.map((m) => adaptMaterialName(m, entry));
      return;
    }
    if (mat instanceof THREE.Material) {
      obj.material = adaptMaterialName(mat, entry);
    }
  });
}

/** Geometri & material template dipakai bersama semua klon → jangan dibebaskan saat zona ditutup. */
function markTemplateResourcesShared(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.geometry) obj.geometry.userData.shared = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat && mat.userData) mat.userData.shared = true;
    }
  });
}

async function loadTemplate(id: string, loader: ReturnType<typeof createGltfLoader>): Promise<THREE.Group> {
  const cached = templateCache.get(id);
  if (cached) return cached;
  // Pohon dekorasi kecil memakai kit yang sama. Pohon kering hanya butuh batang dan salju.
  if (id.startsWith('Pine_') || id.startsWith('DeadTree_')) {
    const kit = await loadKosTreeTemplates(loader);
    const dry = id.startsWith('DeadTree_');
    const source = dry ? kit.common[0] : kit.pine;
    const tree = new THREE.Group();
    source?.traverse((part) => {
      if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
      const name = part.material.name;
      if (dry ? name !== 'cozy_bark' && name !== 'cozy_snow_cap' : !name.startsWith('fir_')) return;
      const mesh = part.clone();
      mesh.material = part.material.clone();
      tree.add(mesh);
    });
    if (tree.children.length > 0) {
      markTemplateResourcesShared(tree);
      templateCache.set(id, Promise.resolve(tree));
      return tree;
    }
  }
  const p = loader.loadAsync(naturePackUrl(id)).then((gltf) => {
    applyGltfTextureBudget(gltf.scene, undefined, externalGltfTextureSources(gltf, naturePackUrl(id)));
    markTemplateResourcesShared(gltf.scene);
    return gltf.scene;
  });
  templateCache.set(id, p);
  return p;
}

/** Muat template glTF nature-pack (di-cache). */
export async function preloadNaturePack(
  ids: readonly string[],
  loader: ReturnType<typeof createGltfLoader>
): Promise<void> {
  await Promise.all(ids.map((id) => loadTemplate(id, loader)));
}

/**
 * Spawn satu aset nature-pack.
 * - Clone dari template cache.
 * - Material daun pinus ditandai `pine_boughs` agar SeasonalFoliageSystem menjaga warna evergreen.
 * - Kembalikan mount {group, scale}; push ke `treeModelMounts` bila ingin kena tint/sway musiman.
 */
export async function spawnNaturePlant(
  id: string,
  loader: ReturnType<typeof createGltfLoader>,
  opts: SpawnNaturePlantOptions = {}
): Promise<NaturePlantMount | null> {
  const entry = getNaturePackEntry(id);
  if (!entry) return null;
  const template = await loadTemplate(id, loader);
  const clone = template.clone(true);
  const scale = opts.scale ?? 1;
  clone.scale.setScalar(scale);
  const pos = opts.position;
  if (pos) clone.position.set(pos.x, pos.y, pos.z);
  if (typeof opts.rotationY === 'number') clone.rotation.y = opts.rotationY;
  prepareClone(clone, entry, opts.castShadow ?? true, opts.receiveShadow ?? true);

  if (opts.winter && entry.category === 'tree') {
    clone.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material.name?.includes('snow_cap')) obj.visible = true;
    });
  }
  if (opts.contactShadow) {
    const r = typeof opts.contactShadow === 'number' ? opts.contactShadow : 0.55 * scale;
    addPropContactShadow(clone, 0, 0, r);
  }

  return { group: clone, scale };
}

/** Hapus cache template (geometri/texture tetap milik GLTFLoader cache/renderer). */
export function clearNaturePackTemplateCache(): void {
  templateCache.clear();
}

export type { NaturePackEntry };
