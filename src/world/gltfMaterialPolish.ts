import * as THREE from 'three';
import { getTextureMaxAnisotropy } from './stylized';
import { getDetailNormalTexture, getDetailRoughnessTexture } from './detailTextures';

/**
 * Menyelaraskan material .glb dengan pipeline PBR game:
 * - envMapIntensity sama dengan material prosedural (ikut environment map siang/malam),
 * - roughness/metalness di-clamp dari nilai ekstrem hasil exporter,
 * - anisotropi semua tekstur disamakan supaya tetap tajam saat dilihat miring,
 * - model statis tanpa normal/roughness map mendapat tekstur mikro halus (dari pola
 *   detail prosedural yang sama, repeat 1×) supaya permukaannya tidak rata seperti
 *   plastik. Karakter skinned dilewati agar wajah/tubuh tidak ikut berbutir.
 */
let gltfMicroNormal: THREE.Texture | null = null;
let gltfMicroRough: THREE.Texture | null = null;

/** Normal map mikro 1× untuk model GLB statis (di-cache & dibagi ke semua material). */
function getGltfMicroNormal(): THREE.Texture {
  if (!gltfMicroNormal) {
    const tex = getDetailNormalTexture('matte').clone();
    tex.repeat.set(1, 1);
    tex.needsUpdate = true;
    tex.userData.shared = true;
    gltfMicroNormal = tex;
  }
  return gltfMicroNormal;
}

/** Roughness map mikro 1× (nilai 0.78–1.0) supaya kilap model GLB tidak seragam. */
function getGltfMicroRough(): THREE.Texture {
  if (!gltfMicroRough) {
    const tex = getDetailRoughnessTexture('matte').clone();
    tex.repeat.set(1, 1);
    tex.needsUpdate = true;
    tex.userData.shared = true;
    gltfMicroRough = tex;
  }
  return gltfMicroRough;
}

export function polishGltfMaterials(root: THREE.Object3D): void {
  const aniso = getTextureMaxAnisotropy();
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const skinned = (obj as unknown as THREE.SkinnedMesh).isSkinnedMesh === true;
    const hasUv = Boolean(mesh.geometry && mesh.geometry.getAttribute('uv'));
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const raw of mats) {
      if (!raw || seen.has(raw)) continue;
      seen.add(raw);
      const std = raw as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial && !(raw as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) continue;
      std.envMapIntensity = 0.9;
      if (typeof std.roughness === 'number') {
        std.roughness = Math.min(0.96, Math.max(0.08, std.roughness));
      }
      if (typeof std.metalness === 'number') {
        std.metalness = Math.min(0.92, Math.max(0, std.metalness));
      }
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'] as const) {
        const tex = std[key];
        if (tex && tex.anisotropy < aniso) {
          tex.anisotropy = aniso;
          tex.needsUpdate = true;
        }
      }
      // Semua model (termasuk karakter skinned) dapat roughness map mikro halus supaya
      // kilapnya tidak seragam; normal map mikro hanya untuk model statis supaya
      // wajah/tubuh karakter tidak ikut berbutir.
      if (hasUv) {
        if (!std.roughnessMap && std.roughness > 0.25) {
          std.roughnessMap = getGltfMicroRough();
        }
        if (!skinned && !std.normalMap) {
          std.normalMap = getGltfMicroNormal();
          std.normalScale = new THREE.Vector2(0.16, 0.16);
        }
      }
    }
  });
}
