import * as THREE from 'three';
import { getTextureMaxAnisotropy } from './stylized';

/**
 * Menyelaraskan material .glb dengan pipeline PBR game:
 * - envMapIntensity sama dengan material prosedural (ikut environment map siang/malam),
 * - roughness/metalness di-clamp dari nilai ekstrem hasil exporter,
 * - anisotropi semua tekstur disamakan supaya tetap tajam saat dilihat miring.
 * Tidak menambah tekstur baru ke model (UV/atlas GLB tidak diketahui), jadi aman untuk
 * karakter, kendaraan, maupun properti.
 */
export function polishGltfMaterials(root: THREE.Object3D): void {
  const aniso = getTextureMaxAnisotropy();
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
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
    }
  });
}
