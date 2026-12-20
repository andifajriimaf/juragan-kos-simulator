import * as THREE from 'three';
import type { LightingState } from './lighting.ts';

/**
 * Lampu taman di sepanjang halaman & dekat spot gazebo/taman: tiang lentera kecil
 * yang menyala otomatis saat senja, malam, dan hujan memakai state pencahayaan
 * yang sudah ada (cozyGlow/bulbGlow/nightLampIntensity). Fixture & sumber cahaya
 * dibuat sekali; semua tiang berbagi geometri & material yang sama.
 */
export interface GardenLampRefs {
  readonly group: THREE.Group;
  readonly bulbMat: THREE.MeshStandardMaterial;
  readonly lights: readonly THREE.PointLight[];
}

/** Posisi tiang lampu taman di halaman depan (kiri-tengah-kanan, dekat bangku taman/gazebo). */
const LAMP_SPOTS: readonly (readonly [number, number])[] = [
  [-6.6, 4.9],
  [-6.6, 1.9],
  [6.4, 4.9],
  [3.4, 5.05],
];

/** Posisi sumber cahaya hangat (desktop dua titik, HP satu titik hemat GPU). */
const LIGHT_SPOTS_DESKTOP: readonly (readonly [number, number, number])[] = [
  [-5.4, 1.3, 3.8],
  [4.4, 1.3, 4.2],
];
const LIGHT_SPOTS_MOBILE: readonly (readonly [number, number, number])[] = [[-0.6, 1.3, 4.0]];

function addInstanced(
  group: THREE.Group,
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  matrix: (dummy: THREE.Object3D, x: number, z: number) => void
): void {
  const mesh = new THREE.InstancedMesh(geometry, material, LAMP_SPOTS.length);
  mesh.name = name;
  mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < LAMP_SPOTS.length; i++) {
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, 0, 0);
    matrix(dummy, LAMP_SPOTS[i][0], LAMP_SPOTS[i][1]);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);
}

/** Bangun fixture & lampu taman sekali; semua tiang berbagi geometri & material. */
export function buildGardenLamps(scene: THREE.Object3D, isMobileGpu: boolean): GardenLampRefs {
  const group = new THREE.Group();
  group.name = 'kos-garden-lamps';

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.72,
  });
  // Kaca lampu redup saat mati; saat menyala hanya emissiveIntensity yang diubah.
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0x8a6d3b,
    emissive: 0xffb85c,
    emissiveIntensity: 0,
    roughness: 0.3,
  });

  addInstanced(group, 'kos-garden-lamp-bases', new THREE.BoxGeometry(0.24, 0.06, 0.24), ironMat, (d, x, z) => {
    d.position.set(x, 0.03, z);
  });
  addInstanced(group, 'kos-garden-lamp-posts', new THREE.CylinderGeometry(0.045, 0.062, 0.62, 10), ironMat, (d, x, z) => {
    d.position.set(x, 0.35, z);
  });
  addInstanced(group, 'kos-garden-lamp-collars', new THREE.BoxGeometry(0.18, 0.03, 0.18), ironMat, (d, x, z) => {
    d.position.set(x, 0.66, z);
  });
  addInstanced(group, 'kos-garden-lamp-glass', new THREE.CylinderGeometry(0.062, 0.056, 0.2, 12), bulbMat, (d, x, z) => {
    d.position.set(x, 0.77, z);
  });
  addInstanced(group, 'kos-garden-lamp-caps', new THREE.ConeGeometry(0.15, 0.1, 4), ironMat, (d, x, z) => {
    d.position.set(x, 0.92, z);
    d.rotation.y = Math.PI / 4;
  });
  addInstanced(group, 'kos-garden-lamp-finials', new THREE.SphereGeometry(0.022, 8, 8), ironMat, (d, x, z) => {
    d.position.set(x, 0.98, z);
  });

  // Titik cahaya hangat dibuat sekali (dua di desktop, satu di HP) — menyala saat gelap/hujan.
  // Biarkan visible=true permanen (intensity=0 saat siang) agar tidak memicu recompile shader.
  const lights: THREE.PointLight[] = [];
  for (const [lx, ly, lz] of isMobileGpu ? LIGHT_SPOTS_MOBILE : LIGHT_SPOTS_DESKTOP) {
    const pl = new THREE.PointLight(0xffb85c, 0, 9, 1.7);
    pl.position.set(lx, ly, lz);
    pl.visible = true;
    group.add(pl);
    lights.push(pl);
  }

  scene.add(group);
  return { group, bulbMat, lights };
}

/** Nyalakan lampu taman saat senja/malam & hujan; redup saat siang cerah. */
export function updateGardenLamps(
  refs: GardenLampRefs | null,
  light: Pick<LightingState, 'cozyGlow' | 'bulbGlow' | 'nightLampIntensity'>
): void {
  if (!refs) return;
  const cozy = light.cozyGlow > 0 ? light.bulbGlow * 0.85 : 0;
  // Senja (nightLampIntensity mulai naik sebelum cozyGlow penuh): nyala pelan dulu.
  const duskRamp = Math.min(0.95, light.nightLampIntensity * 0.12);
  const glow = Math.max(cozy, duskRamp);
  if (refs.bulbMat.emissiveIntensity !== glow) {
    refs.bulbMat.emissiveIntensity = glow;
  }
  const intensity = light.nightLampIntensity > 0.02 ? light.nightLampIntensity * 0.3 : 0;
  for (const pl of refs.lights) {
    if (pl.intensity !== intensity) pl.intensity = intensity;
  }
}
