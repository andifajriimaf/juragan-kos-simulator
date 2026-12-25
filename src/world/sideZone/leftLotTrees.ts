// Pohon Lahan Kiri (Kebun & Danau): pohon biasa & cemara di tepi danau yang mengikuti musim
// yang sama dengan pohon kos & pasar. Cemara danau memakai model .glb yang sama dengan cemara
// di kosan (snow_pine.glb) sehingga bentuk, warna jarum, & tutup saljunya identik.
// Warna daun, cemara hijau abadi, & tutup salju diterapkan lewat applySeason() tanpa alokasi
// saat hari, cuaca, atau opsi efek cuaca tidak berubah.

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { WeatherId } from '../../game/core/seasons';
import { resolveLeftLotTreeSeason, type LeftLotTreeSeasonLook } from '../../game/sideZone/leftLotTreeSeason';
import { makeWoodTexture } from '../stylized';
import { createGltfLoader } from '../gltfLoader';
import { disposeObject3D } from '../disposeObject';
import { resolvePineNeedleTintHex } from '../seasonalFoliageSystem';

export const LAKE_TREE_LEAF_SHADES = 3;

const LEAF_ROUGHNESS = [0.88, 0.84, 0.8] as const;
const SNOW_COLOR_HEX = 0xf4f8fd;
const TREE_COLLIDER_HALF = 0.3;
const PINE_MODEL_URL = './models/props/nature-pack/Pine_2.gltf';

/** Pohon biasa di tepi lahan + tepi barat/selatan danau: [x, z, skala]. */
const REGULAR_TREE_SPOTS: readonly [number, number, number][] = [
  [-15.5, -6.5, 1.05],
  [-15.2, 1.2, 0.95],
  [-8.5, -12.2, 1.15],
  [0.5, -12.5, 1.0],
  [3.6, -11.8, 1.08],
  [-12.2, 19.4, 1.0],
  [-2.2, 19.6, 1.12],
  [10.2, 19.5, 0.96],
  // Tepi barat & selatan danau: rindang di sisi air, senada pohon kos.
  [4.35, -10.55, 0.95],
  [7.55, 4.32, 0.86],
];

/** Cemara hijau abadi di tepi danau belakang kebun & sisi jalan: model & skala sama seperti cemara kosan. */
const PINE_TREE_SPOTS: readonly [number, number, number][] = [
  [4.55, -13.6, 0.8],
  [3.0, -16.6, 0.76],
  [4.7, -19.6, 0.82],
  [-4.6, -12.5, 0.78],
  [4.5, -5.75, 0.74],
  [12.05, 4.3, 0.78],
];

/** Pohon yang berdiri di area jalan pemain & perlu collider batang. */
const COLLIDABLE_TREE_SPOTS: readonly (readonly [number, number, number])[] = [
  [7.55, 4.32, 0.86],
  [4.5, -5.75, 0.74],
  [12.05, 4.3, 0.78],
];

interface RegularTreeGeometry {
  readonly root: THREE.CylinderGeometry;
  readonly trunk: THREE.CylinderGeometry;
  readonly branch: THREE.CylinderGeometry;
  readonly leaf: THREE.DodecahedronGeometry;
}

const REGULAR_BRANCHES: readonly [number, number, number, number, number][] = [
  [0.32, 2.05, 0.16, 0.35, -0.58],
  [-0.34, 2.1, 0.2, 0.42, 0.56],
];

const REGULAR_CLUSTERS: readonly [number, number, number, number, number, number, number][] = [
  [0, 2.95, 0, 1.15, 0.72, 1.12, 1],
  [-0.78, 2.5, 0.38, 0.86, 0.62, 0.82, 0],
  [0.82, 2.55, 0.32, 0.84, 0.64, 0.8, 0],
  [0.14, 2.52, -0.78, 0.88, 0.62, 0.84, 0],
  [-0.6, 2.62, -0.5, 0.78, 0.58, 0.76, 1],
  [-0.34, 3.2, 0.36, 0.72, 0.54, 0.7, 2],
];

export class LeftLotTrees {
  public readonly group = new THREE.Group();
  public readonly colliders: AABB[] = [];
  private readonly leafMats: THREE.MeshStandardMaterial[] = [];
  private readonly pineNeedleMats: THREE.MeshStandardMaterial[] = [];
  private readonly pineSnowCaps: THREE.Mesh[] = [];
  private readonly snowCaps: THREE.Mesh[] = [];
  private readonly snowMat: THREE.MeshStandardMaterial;
  private lastDay = -1;
  private lastWeather: WeatherId | null = null;
  private lastWeatherFx = true;
  private disposed = false;

  constructor() {
    this.group.name = 'left_lot_trees';
    const initial = resolveLeftLotTreeSeason(1, 'sunny');
    for (let i = 0; i < LAKE_TREE_LEAF_SHADES; i++) {
      this.leafMats.push(
        new THREE.MeshStandardMaterial({
          color: initial.leafColors[i % initial.leafColors.length],
          roughness: LEAF_ROUGHNESS[i % LEAF_ROUGHNESS.length],
        })
      );
    }
    this.snowMat = new THREE.MeshStandardMaterial({ color: SNOW_COLOR_HEX, roughness: 0.94 });

    const barkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      map: makeWoodTexture('#6b4423', '#452a15'),
    });
    const regularGeo: RegularTreeGeometry = {
      root: new THREE.CylinderGeometry(0.24, 0.42, 0.55, 10),
      trunk: new THREE.CylinderGeometry(0.17, 0.27, 2.1, 10),
      branch: new THREE.CylinderGeometry(0.055, 0.1, 1.05, 7),
      leaf: new THREE.DodecahedronGeometry(1, 1),
    };

    for (const [tx, tz, scale] of REGULAR_TREE_SPOTS) {
      this.buildRegularTree(regularGeo, barkMat, tx, tz, scale);
    }
    for (const [tx, tz, scale] of COLLIDABLE_TREE_SPOTS) {
      const half = TREE_COLLIDER_HALF * scale;
      this.colliders.push({ minX: tx - half, maxX: tx + half, minZ: tz - half, maxZ: tz + half, floor: 1 });
    }
    this.loadPineModel();
  }

  /** Zona dibuang: model cemara yang selesai dimuat belakangan tidak lagi ditambahkan ke scene. */
  public dispose(): void {
    this.disposed = true;
  }

  /** Terapkan warna daun musim, cemara hijau abadi, & tutup salju (nol alokasi saat tidak berubah). */
  public applySeason(day: number, weather: WeatherId, weatherFxEnabled: boolean): void {
    if (day === this.lastDay && weather === this.lastWeather && weatherFxEnabled === this.lastWeatherFx) return;
    this.lastDay = day;
    this.lastWeather = weather;
    this.lastWeatherFx = weatherFxEnabled;
    const look = resolveLeftLotTreeSeason(day, weather);
    for (let i = 0; i < this.leafMats.length; i++) {
      const mat = this.leafMats[i];
      mat.color.setHex(look.leafColors[i % look.leafColors.length]);
      mat.emissive.setHex(look.leafEmissiveHex);
      mat.emissiveIntensity = look.leafEmissiveIntensity;
    }
    const showSnow = look.showSnowCaps && weatherFxEnabled;
    for (let i = 0; i < this.snowCaps.length; i++) {
      this.snowCaps[i].visible = showSnow;
    }
    this.applyPineSeason(look, weather, showSnow);
  }

  private buildRegularTree(
    geo: RegularTreeGeometry,
    barkMat: THREE.Material,
    tx: number,
    tz: number,
    scale: number
  ): void {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    tree.scale.setScalar(scale);
    tree.rotation.y = (tx * 3.1 + tz * 5.7) % 6.28;

    const root = new THREE.Mesh(geo.root, barkMat);
    root.position.y = 0.27;
    root.castShadow = true;
    root.receiveShadow = true;
    tree.add(root);

    const trunk = new THREE.Mesh(geo.trunk, barkMat);
    trunk.position.y = 1.25;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    for (const [bx, by, bz, rx, rz] of REGULAR_BRANCHES) {
      const branch = new THREE.Mesh(geo.branch, barkMat);
      branch.position.set(bx, by, bz);
      branch.rotation.set(rx, 0, rz);
      branch.castShadow = true;
      tree.add(branch);
    }

    for (const [px, py, pz, sx, sy, sz, mi] of REGULAR_CLUSTERS) {
      const puff = new THREE.Mesh(geo.leaf, this.leafMats[mi % this.leafMats.length]);
      puff.position.set(px, py, pz);
      puff.scale.set(sx, sy, sz);
      puff.rotation.set(px * 0.7, py * 1.1, pz * 0.6);
      puff.castShadow = true;
      puff.receiveShadow = true;
      tree.add(puff);
      this.attachPuffSnowCap(puff);
    }
    this.group.add(tree);
  }

  /** Tutup salju pipih di puncak tiap gumpal daun pohon biasa (tampil hanya musim salju). */
  private attachPuffSnowCap(puff: THREE.Mesh): void {
    const geo = puff.geometry;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const radius = geo.boundingSphere ? geo.boundingSphere.radius : 1;
    if (radius <= 0) return;
    const cap = new THREE.Mesh(geo, this.snowMat);
    cap.position.set(0, radius * 0.68, 0);
    cap.scale.set(0.9, 0.36, 0.9);
    cap.visible = false;
    cap.castShadow = false;
    cap.receiveShadow = false;
    cap.userData.noOcclusion = true;
    puff.add(cap);
    this.snowCaps.push(cap);
  }

  /** Muat model cemara .glb yang sama dengan cemara kosan, lalu tanam di tepi danau. */
  private loadPineModel(): void {
    const loader = createGltfLoader();
    void loader
      .loadAsync(PINE_MODEL_URL)
      .then((gltf) => {
        if (this.disposed) {
          disposeObject3D(gltf.scene);
          return;
        }
        this.buildPineTrees(gltf.scene);
      })
      .catch(() => {
        // GLB opsional: bila gagal dimuat, danau tetap rapi tanpa cemara.
      });
  }

  private buildPineTrees(template: THREE.Group): void {
    for (const [tx, tz, scale] of PINE_TREE_SPOTS) {
      this.buildPineTree(template, tx, tz, scale);
    }
    // Klon memakai material sendiri; material template (tidak masuk scene) dilepas agar tidak bocor.
    template.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) mats[i].dispose();
    });
    this.refreshPineSeason();
  }

  private refreshPineSeason(): void {
    const weather = this.lastWeather ?? 'sunny';
    const look = resolveLeftLotTreeSeason(this.lastDay >= 0 ? this.lastDay : 1, weather);
    this.applyPineSeason(look, weather, look.showSnowCaps && this.lastWeatherFx);
  }

  /** Samakan warna jarum & tutup salju cemara danau dengan cemara kosan (pine_boughs & snow_cap). */
  private applyPineSeason(look: LeftLotTreeSeasonLook, weather: WeatherId, showSnow: boolean): void {
    const tintHex = resolvePineNeedleTintHex(look.seasonId, weather === 'rain');
    for (let i = 0; i < this.pineNeedleMats.length; i++) {
      const mat = this.pineNeedleMats[i];
      mat.color.setHex(tintHex);
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }
    for (let i = 0; i < this.pineSnowCaps.length; i++) {
      this.pineSnowCaps[i].visible = showSnow;
    }
  }

  private buildPineTree(template: THREE.Group, tx: number, tz: number, scale: number): void {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    tree.scale.setScalar(scale);
    tree.rotation.y = (tx * 4.3 + tz * 2.9) % 6.28;

    const clone = template.clone(true);
    clone.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      c.castShadow = true;
      c.receiveShadow = true;
      const source = c.material;
      const sourceMats = Array.isArray(source) ? source : [source];
      const clonedMats = sourceMats.map((m) => m.clone());
      c.material = Array.isArray(source) ? clonedMats : clonedMats[0];
      let isSnowCap = false;
      for (let i = 0; i < clonedMats.length; i++) {
        const mat = clonedMats[i];
        const matName = (mat.name || '').toLowerCase();
        if (matName.includes('snow_cap')) {
          isSnowCap = true;
        } else if ((matName.includes('pine_boughs') || matName.includes('leaves_pine') || matName.includes('leaf_pine')) && mat instanceof THREE.MeshStandardMaterial) {
          this.pineNeedleMats.push(mat);
        }
      }
      if (isSnowCap) {
        c.visible = false;
        this.pineSnowCaps.push(c);
      }
    });
    tree.add(clone);
    this.group.add(tree);
  }
}
