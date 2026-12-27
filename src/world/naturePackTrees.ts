// Model pohon nature-pack (Quaternius) yang sama persis untuk pohon kos, Pasar RT 04,
// & Kebun/Danau: pohon biasa CommonTree_1/2/3 dan cemara Pine_2.
// Template dinormalisasi seperti di kosan (pangkal batang di tanah, tengah XZ) & dimuat
// SEKALI untuk semua zona. Tekstur PNG 2048px-nya dianggarkan lewat
// `applyGltfTextureBudget` lalu dibagi bersama semua klon (satu Texture per file gambar)
// supaya VRAM HP tidak bengkak; setiap penanaman tetap mengkloning material agar warna
// musim tiap zona tidak saling menimpa.

import * as THREE from 'three';
import { cacheVegetationTransforms } from './vegetationTransforms';
import { addPropContactShadow } from './buildingContactShadows';
import { createGltfLoader } from './gltfLoader';
import { applyGltfTextureBudget, externalGltfTextureSources } from './gltfTextureBudget';

/** Pohon biasa kosan (dipilih bergiliran 1→2→3 seperti mount pohon kos). */
export const COMMON_TREE_MODEL_URLS = [
  './models/props/nature-pack/CommonTree_1.gltf',
  './models/props/nature-pack/CommonTree_2.gltf',
  './models/props/nature-pack/CommonTree_3.gltf',
] as const;

/** Cemara kosan. */
export const PINE_TREE_MODEL_URL = './models/props/nature-pack/Pine_2.gltf';

const CONTACT_SHADOW_RADIUS = 0.95;

export interface KosTreeTemplates {
  readonly common: readonly THREE.Group[];
  readonly pine: THREE.Group | null;
}

export interface PlaceKosTreeOptions {
  readonly x: number;
  readonly z: number;
  readonly scale: number;
  readonly rotationY: number;
  readonly contactShadow?: boolean;
}

export interface PlacedKosTree {
  readonly group: THREE.Group;
  readonly leafMats: THREE.MeshStandardMaterial[];
  readonly snowCaps: THREE.Mesh[];
}

/** Variasi skala pohon biasa kosan (0,88–1,11×) berdasarkan indeks pohon. */
export function commonTreeScaleVariation(index: number): number {
  return 0.88 + ((index * 37) % 24) * 0.01;
}

function normalizeCommonTreeTemplate(scene: THREE.Group): THREE.Group {
  const bounds = new THREE.Box3().setFromObject(scene);
  const center = new THREE.Vector3();
  bounds.getCenter(center);
  const normalized = new THREE.Group();
  scene.position.set(-center.x, -bounds.min.y, -center.z);
  normalized.add(scene);
  return normalized;
}

/** Geometri template dipakai bersama semua klon → jangan dibebaskan saat zona ditutup. */
function markTemplateGeometryShared(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) mesh.geometry.userData.shared = true;
  });
}

async function loadTemplateOrNull(
  loader: ReturnType<typeof createGltfLoader>,
  url: string,
  normalize: boolean
): Promise<THREE.Group | null> {
  try {
    const gltf = await loader.loadAsync(url);
    applyGltfTextureBudget(gltf.scene, undefined, externalGltfTextureSources(gltf, url));
    markTemplateGeometryShared(gltf.scene);
    return normalize ? normalizeCommonTreeTemplate(gltf.scene) : gltf.scene;
  } catch {
    // GLB opsional: model yang gagal dimuat dilewati agar zona tetap rapi.
    return null;
  }
}

/** Kit pohon bersama; sekali dimuat lalu dipakai kosan, Pasar, & Kebun/Danau. */
let sharedTemplatesPromise: Promise<KosTreeTemplates> | null = null;

async function loadAllKosTreeTemplates(
  loader: ReturnType<typeof createGltfLoader>
): Promise<KosTreeTemplates> {
  const common: THREE.Group[] = [];
  for (let i = 0; i < COMMON_TREE_MODEL_URLS.length; i++) {
    const template = await loadTemplateOrNull(loader, COMMON_TREE_MODEL_URLS[i], true);
    if (template) common.push(template);
  }
  const pine = await loadTemplateOrNull(loader, PINE_TREE_MODEL_URL, false);
  return { common, pine };
}

/**
 * Muat kit template pohon kosan (sekali untuk seluruh sesi) secara berurutan agar hemat
 * decode di HP. `_includePine` dipertahankan demi API pemanggil: kit yang sama selalu
 * menyertakan cemara, Pasar cukup memakai `templates.common`.
 */
export async function loadKosTreeTemplates(
  loader: ReturnType<typeof createGltfLoader>,
  _includePine = true
): Promise<KosTreeTemplates> {
  if (!sharedTemplatesPromise) sharedTemplatesPromise = loadAllKosTreeTemplates(loader);
  return sharedTemplatesPromise;
}

/**
 * Tanam satu klon pohon di dunia. Material dikloning per pohon supaya tint musim
 * hanya mengubah pohon zona ini; geometri & tekstur tetap dibagi dari template.
 */
export function placeKosTree(template: THREE.Group, options: PlaceKosTreeOptions): PlacedKosTree {
  const group = new THREE.Group();
  group.position.set(options.x, 0, options.z);
  group.scale.setScalar(options.scale);
  group.rotation.y = options.rotationY;

  const clone = template.clone(true);
  const leafMats: THREE.MeshStandardMaterial[] = [];
  const snowCaps: THREE.Mesh[] = [];
  clone.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const source = obj.material;
    const sourceMats = Array.isArray(source) ? source : [source];
    const clonedMats = sourceMats.map((mat) => mat.clone());
    obj.material = Array.isArray(source) ? clonedMats : clonedMats[0];
    let snowCapMesh = false;
    for (let i = 0; i < clonedMats.length; i++) {
      const mat = clonedMats[i];
      const matName = (mat.name || '').toLowerCase();
      if (matName.includes('snow_cap')) {
        snowCapMesh = true;
      } else if (
        !matName.includes('bark') &&
        !matName.includes('trunk') &&
        mat instanceof THREE.MeshStandardMaterial
      ) {
        leafMats.push(mat);
      }
    }
    if (snowCapMesh) {
      obj.visible = false;
      snowCaps.push(obj);
    }
  });
  group.add(clone);
  if (options.contactShadow) {
    addPropContactShadow(group, 0, 0, CONTACT_SHADOW_RADIUS * options.scale);
  }
  cacheVegetationTransforms(group, false);
  return { group, leafMats, snowCaps };
}
