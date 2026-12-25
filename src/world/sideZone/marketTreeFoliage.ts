// Dedaunan & tutup salju pohon Pasar RT 04 (pohon tepi jalan, sela ruko, & pohon balik gapura gang).
// Modelnya nature-pack yang sama dengan pohon kos, jadi tint musim & lapisan salju memakai
// aturan yang sama persis dengan pohon kos (resolveMarketTreeSeason).

import * as THREE from 'three';
import { resolveMarketTreeSeason } from '../../game/sideZone/marketTreeSeason';
import type { WeatherId } from '../../game/core/seasons';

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
    mat.color.setHex(look.leafColorHex);
    mat.emissive.setHex(look.leafEmissiveHex);
    mat.emissiveIntensity = look.leafEmissiveIntensity;
  }
  const showSnow = look.showSnowCaps && weatherFxEnabled;
  for (let i = 0; i < snowCaps.length; i++) {
    snowCaps[i].visible = showSnow;
  }
}
