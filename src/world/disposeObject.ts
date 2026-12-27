import * as THREE from 'three';

export interface DisposeOptions {
  /** Optional set of shared textures/materials/geometries that must NOT be disposed. */
  skip?: ReadonlySet<unknown>;
}

const MATERIAL_TEX_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'bumpMap',
  'alphaMap',
  'emissiveMap',
  'metalnessMap',
  'aoMap',
  'lightMap',
] as const;

type MaterialWithTexSlots = THREE.Material &
  Partial<Record<(typeof MATERIAL_TEX_SLOTS)[number], THREE.Texture | null | undefined>>;

/**
 * Recursively disposes GPU resources (geometries, materials, and non-shared Canvas/Data textures
 * across all PBR material texture slots) inside an Object3D subtree before or after removing it
 * from the scene.
 *
 * SkinnedMesh geometries/materials/textures are preserved because SkeletonUtils.clone()
 * shares buffers with cached GLTF templates in QuaterniusCharacterLoader.
 */
export function disposeObject3D(root: THREE.Object3D | null | undefined, options?: DisposeOptions): void {
  if (!root) return;
  const skip = options?.skip;
  const seenGeo = new Set<THREE.BufferGeometry>();
  const seenMat = new Set<THREE.Material>();
  const seenTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
    const isSkinned = (obj as THREE.SkinnedMesh).isSkinnedMesh === true;

    const meshLike = obj as THREE.Mesh;
    if (!isSkinned && meshLike.geometry && !seenGeo.has(meshLike.geometry)) {
      const geo = meshLike.geometry;
      if (!skip?.has(geo) && !geo.userData?.shared) {
        seenGeo.add(geo);
        geo.dispose();
      }
    }

    const rawMat = (obj as THREE.Mesh | THREE.Sprite).material;
    if (!rawMat || isSkinned) return;
    const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
    for (const mat of mats) {
      if (!mat || seenMat.has(mat) || skip?.has(mat) || mat.userData?.shared) continue;
      seenMat.add(mat);

      const m = mat as MaterialWithTexSlots;
      for (let i = 0; i < MATERIAL_TEX_SLOTS.length; i++) {
        const tex = m[MATERIAL_TEX_SLOTS[i]];
        if (
          tex &&
          !seenTex.has(tex) &&
          !skip?.has(tex) &&
          !tex.userData?.shared &&
          (tex instanceof THREE.CanvasTexture || tex instanceof THREE.DataTexture)
        ) {
          seenTex.add(tex);
          tex.dispose();
        }
      }
      mat.dispose();
    }

    const occFadeMat = obj.userData?.__occFadeMat as THREE.Material | undefined;
    if (occFadeMat && !seenMat.has(occFadeMat) && !skip?.has(occFadeMat)) {
      seenMat.add(occFadeMat);
      occFadeMat.dispose();
      obj.userData.__occFadeMat = undefined;
    }
  });
}

/**
 * Removes a child from its parent (or the given parent) and disposes its GPU resources.
 */
export function removeAndDispose(
  parent: THREE.Object3D | null | undefined,
  child: THREE.Object3D | null | undefined,
  options?: DisposeOptions
): void {
  if (!child) return;
  if (parent) {
    parent.remove(child);
  } else {
    child.parent?.remove(child);
  }
  disposeObject3D(child, options);
}
