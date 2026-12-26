// Model pohon nature-pack (Quaternius) yang sama persis untuk pohon kos, Pasar RT 04,
// & Kebun/Danau: pohon biasa CommonTree_1/2/3 dan cemara Pine_2.
// Template dinormalisasi seperti di kosan (pangkal batang di tanah, tengah XZ); setiap
// penanaman mengkloning material agar warna musim tiap zona tidak saling menimpa.

import * as THREE from 'three';
import { addPropContactShadow } from './buildingContactShadows';
import { disposeObject3D } from './disposeObject';
import { createGltfLoader } from './gltfLoader';

/** Pohon biasa kosan (dipilih bergiliran 1â†’2â†’3 seperti mount pohon kos). */
export const COMMON_TREE_MODEL_URLS = [
  './models/props/nature-pack/CommonTree_1.glb',
  './models/props/nature-pack/CommonTree_2.glb',
  './models/props/nature-pack/CommonTree_3.glb',
] as const;

/** Cemara kosan. */
export const PINE_TREE_MODEL_URL = './models/props/nature-pack/Pine_2.glb';

const CONTACT_SHADOW_RADIUS = 0.95;
const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'lightMap',
] as const;
type MaterialWithTextures = THREE.Material &
  Partial<Record<(typeof TEXTURE_SLOTS)[number], THREE.Texture | null | undefined>>;

export interface KosTreeTemplates {
  readonly common: readonly THREE.Group[];
  readonly pine: THREE.Group | null;
  /** Tekstur yang dipakai bersama semua klon; dibuang saat zona ditutup. */
  readonly textures: readonly THREE.Texture[];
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

/** Variasi skala pohon biasa kosan (0,88â€“1,11Ã—) berdasarkan indeks pohon. */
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

function collectTemplateTextures(root: THREE.Object3D, out: Set<THREE.Texture>): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i] as MaterialWithTextures;
      for (let s = 0; s < TEXTURE_SLOTS.length; s++) {
        const tex = mat[TEXTURE_SLOTS[s]];
        if (tex) out.add(tex);
      }
    }
  });
}

async function loadTemplateOrNull(
  loader: ReturnType<typeof createGltfLoader>,
  url: string,
  normalize: boolean
): Promise<THREE.Group | null> {
  try {
    const gltf = await loader.loadAsync(url);
    return normalize ? normalizeCommonTreeTemplate(gltf.scene) : gltf.scene;
  } catch {
    // GLB opsional: model yang gagal dimuat dilewati agar zona tetap rapi.
    return null;
  }
}

/**
 * Muat template pohon kosan secara berurutan (hemat decode di HP). `includePine = false`
 * dipakai Pasar yang hanya menanam pohon biasa.
 */
export async function loadKosTreeTemplates(
  loader: ReturnType<typeof createGltfLoader>,
  includePine = true
): Promise<KosTreeTemplates> {
  const common: THREE.Group[] = [];
  for (let i = 0; i < COMMON_TREE_MODEL_URLS.length; i++) {
    const template = await loadTemplateOrNull(loader, COMMON_TREE_MODEL_URLS[i], true);
    if (template) common.push(template);
  }
  let pine: THREE.Group | null = null;
  if (includePine) {
    pine = await loadTemplateOrNull(loader, PINE_TREE_MODEL_URL, false);
  }
  const textureSet = new Set<THREE.Texture>();
  for (let i = 0; i < common.length; i++) collectTemplateTextures(common[i], textureSet);
  if (pine) collectTemplateTextures(pine, textureSet);
  return { common, pine, textures: [...textureSet] };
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
  return { group, leafMats, snowCaps };
}

function forEachTemplateMaterial(
  templates: KosTreeTemplates,
  visit: (mat: THREE.Material) => void
): void {
  const seen = new Set<THREE.Material>();
  const walk = (root: THREE.Object3D): void => {
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (seen.has(mat)) continue;
        seen.add(mat);
        visit(mat);
      }
    });
  };
  for (let i = 0; i < templates.common.length; i++) walk(templates.common[i]);
  if (templates.pine) walk(templates.pine);
}

/** Lepas material template setelah semua klon ditanam (geometri & tekstur tetap dipakai klon). */
export function releaseKosTreeTemplateMaterials(templates: KosTreeTemplates): void {
  forEachTemplateMaterial(templates, (mat) => mat.dispose());
}

/** Buang template yang batal ditanam (zona keburu ditutup) beserta geometri, material, & teksturnya. */
export function disposeKosTreeTemplates(templates: KosTreeTemplates): void {
  for (let i = 0; i < templates.common.length; i++) disposeObject3D(templates.common[i]);
  if (templates.pine) disposeObject3D(templates.pine);
  for (let i = 0; i < templates.textures.length; i++) templates.textures[i].dispose();
}

