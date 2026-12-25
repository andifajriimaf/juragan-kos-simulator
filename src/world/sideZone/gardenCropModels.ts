// Model tanaman 3D per jenis sayur Kebun KosKita (Lahan Kiri):
// - Setiap bedeng memiliki 6 lubang tanam; tiap tahap (semai / tumbuh / siap panen)
//   memakai InstancedMesh per bagian agar draw call tetap hemat di HP.
// - Semua geometri & material di-share antar bedeng, nol alokasi di syncState()/update().

import * as THREE from 'three';
import type { GardenCropId } from '../../types';
import {
  GARDEN_CROP_LIST,
  type GardenPlotVisualStage,
} from '../../game/sideZone/gardenRules.ts';
import {
  buildPlantParts,
  buildSeedlingParts,
  PLANT_BASE_Y,
  type GeoKey,
  type InstanceTransform,
  type MatKey,
  type PartSpec,
} from './gardenCropParts.ts';

function createLeafGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  // Bentuk daun runcing dengan lipatan V tipis agar menangkap cahaya (lebar 1, panjang 1).
  const positions = new Float32Array([
    0, 0, 0,
    -0.5, 0.42, 0.06,
    0, 0.52, -0.04,
    0.5, 0.42, 0.06,
    0, 1, 0,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]);
  geo.computeVertexNormals();
  return geo;
}

function createHangingConeGeometry(): THREE.BufferGeometry {
  // Kerucut cabai menggantung: pangkal lebar di y = 0, ujung runcing di y = -1.
  const geo = new THREE.ConeGeometry(0.5, 1, 6);
  geo.rotateX(Math.PI);
  geo.translate(0, -0.5, 0);
  return geo;
}

function createStemGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.65, 1, 1, 5);
  geo.translate(0, 0.5, 0);
  return geo;
}

function createStakeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  return geo;
}

function buildInstanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  transforms: readonly InstanceTransform[],
  castShadow: boolean
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, transforms.length);
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const color = new THREE.Color();
  const hasColors = transforms.length > 0 && transforms[0].color !== undefined;
  for (let i = 0; i < transforms.length; i++) {
    const t = transforms[i];
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0);
    dummy.scale.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (hasColors) {
      color.setHex(t.color ?? 0xffffff);
      mesh.setColorAt(i, color);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}

export interface PlotCropModels {
  readonly root: THREE.Group;
  readonly seedlingGroup: THREE.Group;
  syncVisual(stage: GardenPlotVisualStage, crop: GardenCropId | null, plantScale: number): void;
  setSeedlingScale(scale: number): void;
  setSway(rx: number, rz: number): void;
}

class PlotCropModelsImpl implements PlotCropModels {
  public readonly root: THREE.Group;
  public readonly seedlingGroup: THREE.Group;
  private readonly stages: Map<GardenCropId, { growing: THREE.Group; ready: THREE.Group }>;
  private activeGroup: THREE.Group | null = null;

  constructor(
    root: THREE.Group,
    seedlingGroup: THREE.Group,
    stages: Map<GardenCropId, { growing: THREE.Group; ready: THREE.Group }>
  ) {
    this.root = root;
    this.seedlingGroup = seedlingGroup;
    this.stages = stages;
  }

  public syncVisual(
    stage: GardenPlotVisualStage,
    crop: GardenCropId | null,
    plantScale: number
  ): void {
    const showRoot = stage !== 'locked' && stage !== 'empty';
    this.root.visible = showRoot;
    let target: THREE.Group | null = null;
    if (showRoot) {
      if (stage === 'seedling') {
        target = this.seedlingGroup;
      } else if (crop) {
        const pair = this.stages.get(crop);
        if (pair) target = stage === 'ready' ? pair.ready : pair.growing;
      }
    }
    if (this.activeGroup !== target) {
      if (this.activeGroup) this.activeGroup.visible = false;
      if (target) {
        target.visible = true;
        if (target === this.seedlingGroup) {
          this.setSeedlingScale(1);
        }
      }
      this.activeGroup = target;
    }
    if (!target) return;
    if (stage === 'growing') {
      const safeScale = Number.isFinite(plantScale) ? Math.max(0.05, plantScale) : 0.7;
      target.scale.set(safeScale, safeScale, safeScale);
      target.position.y = PLANT_BASE_Y * (1 - safeScale);
    } else if (stage === 'ready') {
      target.scale.set(1, 1, 1);
      target.position.y = 0;
    }
  }

  /** Skala tunas semai dengan poros di permukaan tanah agar pop-in tidak tenggelam. */
  public setSeedlingScale(scale: number): void {
    const s = Number.isFinite(scale) ? Math.max(0.05, scale) : 1;
    this.seedlingGroup.scale.set(s, s, s);
    this.seedlingGroup.position.y = PLANT_BASE_Y * (1 - s);
  }

  public setSway(rx: number, rz: number): void {
    if (!this.activeGroup) return;
    this.activeGroup.rotation.x = rx;
    this.activeGroup.rotation.z = rz;
  }
}

export class GardenCropModelLibrary {
  private readonly geometries: Readonly<Record<GeoKey, THREE.BufferGeometry>>;
  private readonly materials: Readonly<Record<MatKey, THREE.Material>>;
  private readonly ownMaterials: THREE.Material[];

  constructor() {
    this.geometries = {
      leaf: createLeafGeometry(),
      stem: createStemGeometry(),
      sphere: new THREE.SphereGeometry(0.5, 7, 5),
      coneHang: createHangingConeGeometry(),
      flower: new THREE.OctahedronGeometry(0.5, 0),
      stake: createStakeGeometry(),
    };

    const leaf = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    const stem = new THREE.MeshStandardMaterial({ color: 0x3d7a35, roughness: 0.86 });
    const fruitShiny = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0,
    });
    const fruitMatte = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.68,
      metalness: 0,
    });
    const flower = new THREE.MeshStandardMaterial({ color: 0xfff4cc, roughness: 0.58 });
    const stake = new THREE.MeshStandardMaterial({ color: 0x9c6b3f, roughness: 0.9 });
    const mound = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.96 });
    this.materials = { leaf, stem, fruitShiny, fruitMatte, flower, stake, mound };
    this.ownMaterials = [leaf, stem, fruitShiny, fruitMatte, flower, stake, mound];
    // Disimpan & di-dispose terpusat oleh library ini (bukan oleh disposeObject3D tiap bedeng).
    for (let i = 0; i < this.ownMaterials.length; i++) {
      this.ownMaterials[i].userData.shared = true;
    }
    const geoList = Object.values(this.geometries);
    for (let i = 0; i < geoList.length; i++) {
      geoList[i].userData.shared = true;
    }
  }

  private buildGroup(parts: readonly PartSpec[]): THREE.Group {
    const group = new THREE.Group();
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (part.transforms.length === 0) continue;
      const mesh = buildInstanced(
        this.geometries[part.geo],
        this.materials[part.mat],
        part.transforms,
        part.castShadow === true
      );
      group.add(mesh);
    }
    return group;
  }

  /** Bangun satu set model tanaman lengkap untuk satu bedeng (semua jenis & tahap). */
  public createPlotModels(): PlotCropModels {
    const root = new THREE.Group();
    root.visible = false;

    const seedlingGroup = this.buildGroup(buildSeedlingParts());
    seedlingGroup.visible = false;
    root.add(seedlingGroup);

    const stages = new Map<GardenCropId, { growing: THREE.Group; ready: THREE.Group }>();
    for (let i = 0; i < GARDEN_CROP_LIST.length; i++) {
      const cropId = GARDEN_CROP_LIST[i].id;
      const growing = this.buildGroup(buildPlantParts(cropId, false));
      const ready = this.buildGroup(buildPlantParts(cropId, true));
      growing.visible = false;
      ready.visible = false;
      root.add(growing, ready);
      stages.set(cropId, { growing, ready });
    }

    return new PlotCropModelsImpl(root, seedlingGroup, stages);
  }

  /** Lepas material & geometri bersama milik seluruh bedeng kebun. */
  public dispose(): void {
    for (let i = 0; i < this.ownMaterials.length; i++) {
      this.ownMaterials[i].dispose();
    }
    const geos = Object.values(this.geometries);
    for (let i = 0; i < geos.length; i++) {
      geos[i].dispose();
    }
  }
}
