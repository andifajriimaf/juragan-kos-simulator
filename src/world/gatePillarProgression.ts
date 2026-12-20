// Progresi visual tiang gerbang pintu masuk bata:
// Awal game (sebelum upgrade cat tembok / tema / fasad mewah) tampil kusam & berlumut
// serasi dengan dinding kos awal; berubah jadi bata ekspos bersih & rapi begitu dicat.

import type * as THREE from 'three';

export interface GatePillarAppearance {
  useCleanTexture: boolean;
  colorHex: number;
  roughness: number;
  metalness: number;
}

export interface GatePillarMaterialLike {
  map: THREE.Texture | null;
  color: { setHex(hex: number): unknown };
  roughness: number;
  metalness: number;
  needsUpdate: boolean;
}

/** Hitung tampilan material tiang gerbang bata berdasarkan status upgrade cat/tema kos. */
export function computeGatePillarAppearance(
  isCleanedUp: boolean,
  activeThemeId?: string | null
): GatePillarAppearance {
  if (!isCleanedUp) {
    return {
      useCleanTexture: false,
      colorHex: 0xb8aea0,
      roughness: 0.94,
      metalness: 0.0,
    };
  }
  const theme = activeThemeId ?? null;
  const colorHex =
    theme === 'sultan'
      ? 0xfef3c7
      : theme === 'industrial'
        ? 0xd6d3d1
        : theme === 'minimalis'
          ? 0xf1f5f9
          : 0xffffff;
  const roughness = theme === 'sultan' ? 0.52 : theme === 'japandi' ? 0.74 : 0.82;
  const metalness = theme === 'sultan' ? 0.08 : 0.0;
  return {
    useCleanTexture: true,
    colorHex,
    roughness,
    metalness,
  };
}

/** Terapkan progresi tampilan tiang gerbang bata ke material mutable (zero-alloc). */
export function syncGatePillarMaterial<TMat extends GatePillarMaterialLike>(
  mat: TMat,
  cleanTex: THREE.Texture | null,
  abandonedTex: THREE.Texture | null,
  isCleanedUp: boolean,
  activeThemeId: string | null | undefined,
  swapTexture: (mat: TMat, nextMap: THREE.Texture) => void
): GatePillarAppearance {
  const appearance = computeGatePillarAppearance(isCleanedUp, activeThemeId);
  const targetTex = appearance.useCleanTexture ? cleanTex : abandonedTex;
  if (targetTex) swapTexture(mat, targetTex);
  mat.color.setHex(appearance.colorHex);
  mat.roughness = appearance.roughness;
  mat.metalness = appearance.metalness;
  return appearance;
}
