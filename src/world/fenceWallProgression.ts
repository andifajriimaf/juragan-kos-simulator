// Progresi visual tembok pagar halaman kos:
// Awal game (sebelum upgrade cat bangunan / tema / fasad mewah) pagar plester tampil
// kusam — retak, rembesan hujan, & lumut — senada dinding kos awal; begitu dicat
// berubah bersih mengikuti warna tema atau cat luar yang dipilih.

import type * as THREE from 'three';

/** Warna pagar kusam sebelum dicat, disamakan dengan dinding kos awal (lihat layoutFacadeSync). */
export const FENCE_WALL_DIRTY_HEX = 0xdad4c8;

export interface FenceWallAppearance {
  useCleanTexture: boolean;
  colorHex: number;
}

export interface FenceWallMaterialLike {
  color: { setHex(hex: number): unknown };
}

/** Hitung tampilan tembok pagar halaman dari status upgrade cat, tema, & fasad kos. */
export function computeFenceWallAppearance(
  isCleanedUp: boolean,
  activeThemeWallHex: number | null,
  exteriorPaintHex: number | null,
  hasLuxFacade: boolean
): FenceWallAppearance {
  if (!isCleanedUp) {
    return { useCleanTexture: false, colorHex: FENCE_WALL_DIRTY_HEX };
  }
  return {
    useCleanTexture: true,
    colorHex: activeThemeWallHex ?? exteriorPaintHex ?? (hasLuxFacade ? 0xf8fafc : 0xf0dfd0),
  };
}

/** Terapkan progresi tampilan tembok pagar ke material mutable (zero-alloc). */
export function syncFenceWallMaterial<TMat extends FenceWallMaterialLike>(
  mat: TMat,
  cleanTex: THREE.Texture | null,
  abandonedTex: THREE.Texture | null,
  isCleanedUp: boolean,
  activeThemeWallHex: number | null,
  exteriorPaintHex: number | null,
  hasLuxFacade: boolean,
  swapTexture: (mat: TMat, nextMap: THREE.Texture) => void
): FenceWallAppearance {
  const appearance = computeFenceWallAppearance(
    isCleanedUp,
    activeThemeWallHex,
    exteriorPaintHex,
    hasLuxFacade
  );
  const targetTex = appearance.useCleanTexture ? cleanTex : abandonedTex;
  if (targetTex) swapTexture(mat, targetTex);
  mat.color.setHex(appearance.colorHex);
  return appearance;
}
