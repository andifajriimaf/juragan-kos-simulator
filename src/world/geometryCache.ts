import * as THREE from 'three';

/**
 * Cache BoxGeometry berdasarkan dimensi terkuantisasi (presisi 1mm)
 * agar ratusan mesh statis dengan ukuran sama berbagi 1 GPU vertex buffer.
 * Semua geometri ditandai `userData.shared = true` sehingga aman dari double-dispose
 * oleh `disposeObject3D`, dan dibersihkan terpusat lewat `dispose()`.
 */
export class BoxGeometryCache {
  private readonly cache = new Map<string, THREE.BoxGeometry>();
  private hits = 0;
  private misses = 0;

  public get(w: number, h: number, d: number): THREE.BoxGeometry {
    const key = `${Math.round(w * 1000)}_${Math.round(h * 1000)}_${Math.round(d * 1000)}`;
    const existing = this.cache.get(key);
    if (existing) {
      this.hits++;
      return existing;
    }
    this.misses++;
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.userData.shared = true;
    geo.userData.canonicalBox = true;
    this.cache.set(key, geo);
    return geo;
  }

  public getStats(): { unique: number; hits: number; misses: number } {
    return { unique: this.cache.size, hits: this.hits, misses: this.misses };
  }

  public dispose(): void {
    for (const geo of this.cache.values()) {
      geo.dispose();
    }
    this.cache.clear();
  }
}
