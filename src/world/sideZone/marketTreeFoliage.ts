// Dedaunan & tutup salju pohon Pasar RT 04 (pohon tepi jalan, sela ruko, & pohon balik gapura gang).
// Warna & lapisan salju mengikuti aturan musim yang sama dengan pohon kos.

import * as THREE from 'three';
import { resolveMarketTreeSeason } from '../../game/sideZone/marketTreeSeason';
import type { WeatherId } from '../../game/core/seasons';

/** Jumlah shade material daun pohon pasar (gelap, sedang, puncak). */
export const MARKET_TREE_LEAF_SHADES = 3;

/** Material daun pohon pasar; warna musim diterapkan lewat applyMarketTreeSeason. */
export function createMarketTreeLeafMats(): THREE.MeshStandardMaterial[] {
  const colors = resolveMarketTreeSeason(1, 'sunny').colors;
  const mats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < MARKET_TREE_LEAF_SHADES; i++) {
    const m = new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.85 });
    m.userData.mutable = true;
    mats.push(m);
  }
  return mats;
}

/**
 * Pasang tutup salju sebagai anak mesh tajuk: ikut posisi/skala/rotasi tajuk,
 * dan baru ditampilkan saat musim salju oleh applyMarketTreeSeason.
 */
export function attachMarketTreeSnowCap(
  canopy: THREE.Mesh,
  snowMat: THREE.Material,
  snowCaps: THREE.Mesh[]
): void {
  const geo = canopy.geometry;
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const radius = geo.boundingSphere ? geo.boundingSphere.radius : 1;
  if (radius <= 0) return;
  const cap = new THREE.Mesh(geo, snowMat);
  cap.name = 'market-tree-snow-cap';
  cap.position.set(0, radius * 0.68, 0);
  cap.scale.set(0.9, 0.36, 0.9);
  cap.visible = false;
  cap.castShadow = false;
  cap.receiveShadow = false;
  cap.userData.noOcclusion = true;
  canopy.add(cap);
  snowCaps.push(cap);
}

/**
 * Pasang tutup salju di semua tajuk pohon pasar (mesh yang memakai material daun pasar:
 * pohon tepi jalan, sela ruko, & pohon balik gapura gang).
 */
export function attachMarketTreeSnowCaps(
  scene: THREE.Scene,
  leafMats: readonly THREE.Material[],
  snowMat: THREE.Material,
  snowCaps: THREE.Mesh[]
): void {
  if (leafMats.length === 0) return;
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj instanceof THREE.InstancedMesh) return;
    if (obj.userData.marketTreeSnowCapped === true) return;
    const mat = obj.material;
    if (Array.isArray(mat)) return;
    if (!leafMats.includes(mat)) return;
    obj.userData.marketTreeSnowCapped = true;
    attachMarketTreeSnowCap(obj, snowMat, snowCaps);
  });
}

/** Terapkan warna musim + tampilkan/sembunyikan tutup salju pohon pasar (tanpa alokasi per frame). */
export function applyMarketTreeSeason(
  leafMats: readonly THREE.MeshStandardMaterial[],
  snowCaps: readonly THREE.Mesh[],
  day: number,
  weather: WeatherId,
  weatherFxEnabled: boolean
): void {
  const look = resolveMarketTreeSeason(day, weather);
  for (let i = 0; i < leafMats.length; i++) {
    const mat = leafMats[i];
    mat.color.setHex(look.colors[i % look.colors.length]);
    mat.emissive.setHex(look.emissiveHex);
    mat.emissiveIntensity = look.emissiveIntensity;
  }
  const showSnow = look.showSnowCaps && weatherFxEnabled;
  for (let i = 0; i < snowCaps.length; i++) {
    snowCaps[i].visible = showSnow;
  }
}
