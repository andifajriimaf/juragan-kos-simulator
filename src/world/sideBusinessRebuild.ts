// Bangun ulang visual bangunan usaha sampingan (laundry standar/premium, warung,
// kios) di lahan sendiri: bersihkan mesh lama, bentuk shell/props/papan, lalu
// pasang decal bayangan kontak. Dipisah dari KosWorld.

import * as THREE from 'three';
import { addContactShadowDecal } from './buildingContactShadows';
import { buildDedicatedLaundryBuilding } from './laundryBuildingBuilder';
import { removeAndDispose } from './disposeObject';
import { buildLaundrySign } from './laundrySign.ts';
import { tagInteractable } from './kosUtils';
import type { LaundryCustomerVisualEntry } from './laundryCustomerSync';
import type { SideBusinessHost } from './sideBusinessBuilder';
import { createEmptyLaundryRealismRefs, type LaundryRealismRefs } from './laundryRealismEnhancements';

/** Bagian KosWorld yang dibaca & ditulis pembangun ulang bangunan usaha. */
export interface SideBusinessRebuildHost {
  readonly interactables: THREE.Object3D[];
  currentSideBusiness: string;
  laundryMachines: {
    group: THREE.Group;
    drumSpinGroup: THREE.Group;
    clothesPile: THREE.Group;
    waterDisc: THREE.Mesh;
    dryerSpinGroup: THREE.Group;
    dryerClothesPile: THREE.Group;
    dryerGlowDisc: THREE.Mesh;
    dryerLedMat: THREE.MeshStandardMaterial;
    baseX: number;
    ledMat: THREE.MeshStandardMaterial;
    badge: THREE.Sprite;
    lastBadgeKey: string;
  }[];
  laundryRoofGroup: THREE.Group | null;
  laundryRealismRefs: LaundryRealismRefs;
  laundryBackWall: THREE.Object3D | null;
  laundryRightWall: THREE.Object3D | null;
  laundryLeftWallGroup: THREE.Group | null;
  laundryDoorPivot: THREE.Group | null;
  laundryDoorAngle: number;
  readonly laundryCustomerVisuals: Map<string, LaundryCustomerVisualEntry>;
  readonly laundryCustomersGroup: THREE.Group;
  readonly sideBusinessGroup: THREE.Group;
  readonly warungCustomersGroup: THREE.Group;
  removeInteractable(obj: THREE.Object3D): void;
  getSideBusinessHost(): SideBusinessHost;
  buildSideBusinessShell(type: string, g: THREE.Group, isLaundry: boolean, isLuxLaundry: boolean, accent: number): void;
  buildSideBusinessProps(type: string, g: THREE.Group, isLuxLaundry: boolean): void;
  buildSideBusinessSign(
    type: string,
    g: THREE.Group,
    accent: number,
    title: string,
    isLaundry: boolean,
    isLuxLaundry: boolean
  ): void;
}

/** Lahan kosong polos: pembukaan usaha dipindah ke HP → Toko Online → Renovasi. */
function buildEmptySideBusinessPlot(_g: THREE.Group): void {
  // Sengaja kosong total — tidak ada slab/pondasi putih yang tertinggal.
}

export function rebuildSideBusinessVisualState(
  host: SideBusinessRebuildHost,
  type: string,
  laundryLuxury = false,
  kosName = 'Kos Berkah',
  cacheKey?: string
): void {
  host.currentSideBusiness = cacheKey ?? (type === 'laundry' && laundryLuxury ? 'laundry_lux' : type);
  host.laundryMachines = [];
  host.laundryRealismRefs = createEmptyLaundryRealismRefs();
  host.laundryRoofGroup = null;
  host.laundryBackWall = null;
  host.laundryRightWall = null;
  host.laundryLeftWallGroup = null;
  host.laundryDoorPivot = null;
  host.laundryDoorAngle = 0;
  for (const [, v] of host.laundryCustomerVisuals) {
    host.removeInteractable(v.root);
    removeAndDispose(v.root.parent, v.root);
  }
  host.laundryCustomerVisuals.clear();
  while (host.laundryCustomersGroup.children.length > 0) {
    removeAndDispose(host.laundryCustomersGroup, host.laundryCustomersGroup.children[0]);
  }
  while (host.sideBusinessGroup.children.length > 0) {
    const child = host.sideBusinessGroup.children[0];
    host.removeInteractable(child);
    removeAndDispose(host.sideBusinessGroup, child);
  }

  const g = new THREE.Group();
  if (type === 'none') {
    buildEmptySideBusinessPlot(g);
  } else {
    const isLaundry = type === 'laundry';
    const isLuxLaundry = isLaundry && laundryLuxury;
    const accent = type === 'warung' ? 0xea580c : isLuxLaundry ? 0x0f172a : type === 'laundry' ? 0x0284c7 : 0x16a34a;
    const title =
      type === 'warung'
        ? 'WARUNG MAKAN & KOPI'
        : isLuxLaundry
        ? 'LAUNDRY PREMIUM'
        : type === 'laundry'
        ? 'LAUNDRY KILOAN'
        : 'KIOS & MART 24 JAM';
    if (isLuxLaundry) {
      buildDedicatedLaundryBuilding(host.getSideBusinessHost(), g, kosName, isLuxLaundry);
    } else {
      host.buildSideBusinessShell(type, g, isLaundry, isLuxLaundry, accent);
      host.buildSideBusinessProps(type, g, isLuxLaundry);
      host.buildSideBusinessSign(type, g, accent, title, isLaundry, isLuxLaundry);
    }
    if (type !== 'laundry') {
      tagInteractable(g, {
        id: 'side_business',
        kind: 'side_business',
        label: `Kelola ${title}`,
      });
    }
  }
  if (type === 'laundry' && laundryLuxury) {
    // Gedung Laundry premium di lot sendiri: floor 9.8 x 7.4 di pusat grup.
    addContactShadowDecal(g, { centerX: 0, centerZ: 0, halfWidth: 4.9, halfDepth: 3.7 });
  } else if (type === 'laundry') {
    // Kios laundry standar: floor 5.15 x 3.55, z bergeser 0.4.
    addContactShadowDecal(g, { centerX: 0, centerZ: 0.4, halfWidth: 2.58, halfDepth: 1.78 });
  } else if (type !== 'none') {
    // Kios / warung: floor 3.85 x 2.6 di pusat grup.
    addContactShadowDecal(g, { centerX: 0, centerZ: 0, halfWidth: 1.93, halfDepth: 1.3 });
  }
  host.sideBusinessGroup.add(g);
  if (type === 'laundry') {
    const sign = buildLaundrySign(laundryLuxury);
    host.laundryRealismRefs.sign = sign;
    host.sideBusinessGroup.add(sign.root);
    host.interactables.push(sign.root);
  }
  if (type === 'warung') {
    host.sideBusinessGroup.add(host.warungCustomersGroup);
  }
  if (type !== 'laundry') {
    host.interactables.push(g);
  }
}
