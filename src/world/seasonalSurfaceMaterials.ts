import * as THREE from 'three';

/** Reuse existing exterior materials for tropical rain. No new geometry, textures or render passes. */
export class SeasonalSurfaceMaterials {
  private readonly bases = new Map<THREE.MeshStandardMaterial, { color: THREE.Color; roughness: number }>();
  private lastRain: boolean | null = null;

  add(material: THREE.MeshStandardMaterial): void {
    if (this.bases.has(material)) return;
    this.bases.set(material, { color: material.color.clone(), roughness: material.roughness });
    this.lastRain = null;
  }

  remove(materials: ReadonlySet<THREE.Material>): void {
    for (const mat of this.bases.keys()) if (materials.has(mat)) this.bases.delete(mat);
  }

  sync(raining: boolean): void {
    if (this.lastRain === raining) return;
    this.lastRain = raining;
    for (const [mat, base] of this.bases) {
      mat.color.copy(base.color).multiplyScalar(raining ? 0.81 : 1);
      mat.roughness = raining ? Math.max(0.32, base.roughness * 0.64) : base.roughness;
    }
  }

  clear(): void {
    this.bases.clear();
    this.lastRain = null;
  }
}
