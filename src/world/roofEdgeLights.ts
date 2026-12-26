import * as THREE from 'three';
import type { LightingState } from './lighting.ts';

/**
 * Lampu tepi atap Blok A: fixture kecil & hangat di lisplang depan atap, menyala saat
 * senja/malam dan saat hujan memakai state pencahayaan yang sudah ada (cozyGlow/bulbGlow/
 * nightLampIntensity). Dibuat sekali saat atap dibangun; grupnya anak `roofGroup` supaya
 * ikut naik saat Lantai 2 dibuka & ikut tersembunyi saat atap dipotong kamera.
 */
export interface RoofEdgeLightRefs {
  readonly group: THREE.Group;
  readonly bulbMat: THREE.MeshStandardMaterial;
  readonly lights: readonly THREE.PointLight[];
}

/** Titik lampu tersebar rata di tepi depan atap (tidak terlalu rapat — tetap kalem). */
const LAMP_XS = [-5.2, -2.6, 0, 2.6, 5.2] as const;
/** Lisplang depan berada di y 3.06–3.26, z -0.38..-0.30; fixture menggantung di bawah bibir lisplang. */
const HOUSING_Y = 3.05;
const HOUSING_Z = -0.405;
const BULB_Y = 3.05;
const BULB_Z = -0.445;

/** Bangun fixture & lampu tepi atap sekali; semua lampu berbagi geometri & material yang sama. */
export function buildRoofEdgeLights(roofGroup: THREE.Group, isMobileGpu: boolean): RoofEdgeLightRefs {
  const group = new THREE.Group();
  group.name = 'kos-roof-edge-lights';
  // Tersembunyi sampai dibeli di Toko (dekor lampu_hias).
  group.visible = false;

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.42,
    metalness: 0.55,
  });
  // Kaca lampu redup saat mati; saat menyala hanya emissiveIntensity yang diubah.
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0x8a6d3b,
    emissive: 0xffb85c,
    emissiveIntensity: 0,
    roughness: 0.3,
  });

  const housingGeo = new THREE.BoxGeometry(0.3, 0.1, 0.06);
  const bulbGeo = new THREE.BoxGeometry(0.22, 0.045, 0.022);
  const housings = new THREE.InstancedMesh(housingGeo, housingMat, LAMP_XS.length);
  housings.name = 'kos-roof-edge-lamp-housings';
  housings.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, LAMP_XS.length);
  bulbs.name = 'kos-roof-edge-lamp-bulbs';
  bulbs.instanceMatrix.setUsage(THREE.StaticDrawUsage);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < LAMP_XS.length; i++) {
    dummy.position.set(LAMP_XS[i], HOUSING_Y, HOUSING_Z);
    dummy.updateMatrix();
    housings.setMatrixAt(i, dummy.matrix);
    dummy.position.set(LAMP_XS[i], BULB_Y, BULB_Z);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
  }
  housings.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  group.add(housings, bulbs);

  // Titik cahaya hangat dibuat sekali (dua di desktop, satu di HP) supaya tepi atap terasa hangat.
  // Biarkan visible=true permanen (cukup atur intensity=0 saat siang) agar Three.js tidak
  // merekompilasi ulang semua shader scene saat senja/malam/hujan.
  const lights: THREE.PointLight[] = [];
  for (const lx of isMobileGpu ? [0] : [-3.4, 3.4]) {
    const pl = new THREE.PointLight(0xffb85c, 0, 10, 1.6);
    pl.position.set(lx, 2.92, -0.62);
    pl.visible = true;
    group.add(pl);
    lights.push(pl);
  }

  roofGroup.add(group);
  return { group, bulbMat, lights };
}

/** Nyalakan lampu tepi atap saat senja/malam & hujan; redup sepenuhnya saat siang cerah. */
export function updateRoofEdgeLights(
  refs: RoofEdgeLightRefs | null,
  light: Pick<LightingState, 'cozyGlow' | 'bulbGlow' | 'nightLampIntensity'>
): void {
  if (!refs) return;
  const glow = light.cozyGlow > 0 ? light.bulbGlow * 0.85 : 0;
  if (refs.bulbMat.emissiveIntensity !== glow) {
    refs.bulbMat.emissiveIntensity = glow;
  }
  const intensity = light.nightLampIntensity > 0.02 ? light.nightLampIntensity * 0.35 : 0;
  for (const pl of refs.lights) {
    if (pl.intensity !== intensity) pl.intensity = intensity;
  }
}
