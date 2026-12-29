import * as THREE from 'three';
import type { OwnerHouseTier } from '../game/core/ownerHouseProgress.ts';
import { addBox, addRoundedBox, addCushion, addCylinder, addPlane, ownerWood, type OwnerRoomMaterials } from './ownerRoomKit';

export function buildOwnerBed(m: OwnerRoomMaterials, tier: OwnerHouseTier): THREE.Group {
  const g = new THREE.Group();
  const wood = ownerWood(m, tier);
  const boutique = tier === 4;
  // Tinggi kasur dan titik bantal tetap sesuai pose di sleepBedFx.
  if (tier === 1) {
    addBox(g, 1.1, 0.24, 1.9, 0, 0.12, 0, m.woodDark);
  } else {
    for (const x of [-0.53, 0.53]) for (const z of [-0.9, 0.9]) {
      addBox(g, 0.1, 0.24, 0.1, x, 0.12, z, wood);
    }
  }
  addBox(g, 1.26, 0.14, 2.08, 0, 0.31, 0, wood);
  const height = 0.96 + (tier - 1) * 0.095;
  addBox(g, 1.26, height - 0.26, 0.08, 0, (height + 0.26) / 2, -1.04, wood);
  if (tier > 1) {
    const panels = tier === 2 ? 1 : 5;
    const fabric = boutique ? m.fabricCream : tier === 3 ? m.fabricGreen : m.linenBeige;
    const step = 1.14 / panels;
    for (let i = 0; i < panels; i++) {
      addCushion(g, step - 0.008, height - 0.61, 0.07, (i - (panels - 1) / 2) * step,
        (height + 0.49) / 2, -0.97, fabric);
    }
  }
  if (tier >= 2) {
    // Bingkai kayu dan pita tenun mengikuti kasur saat diputar.
    addBox(g, 1.28, 0.05, 0.11, 0, height, -1.02, wood);
    const border = boutique ? m.fabricRed : m.fabricGreen;
    for (const z of [0.77, 0.84]) {
      addBox(g, 1.18, 0.009, 0.027, 0, 0.657, z, border, false);
    }
  }
  addBox(g, 1.2, 0.2, 2, 0, 0.48, 0, m.sheet);
  if (boutique) {
    for (const x of [-0.29, 0.29]) {
      addCushion(g, 0.54, 0.2, 0.34, x, 0.68, -0.74, m.pillow);
      addCushion(g, 0.34, 0.21, 0.12, x, 0.69, -0.49, m.fabricRed);
    }
  } else {
    addCushion(g, 0.8, 0.14, 0.38, 0, 0.65, -0.72, m.pillow).rotation.y = -0.06;
  }
  addCushion(g, 1.24, 0.12, 1.33, 0, 0.595, 0.32, boutique ? m.fabricCream : m.fabricGreen);
  if (tier >= 3) {
    addBox(g, 1.25, 0.042, 0.46, 0, 0.648, 0.57, boutique ? m.blanket : m.fabricCream, false);
    if (!boutique) for (const x of [0.25, 0.34]) {
      addBox(g, 0.04, 0.008, 0.46, x, 0.67, 0.57, m.fabricRed, false, false);
    }
  } else {
    addBox(g, 1.25, 0.045, 0.18, 0, 0.66, -0.27, m.fabricCream, false);
  }
  return g;
}

function addLamp(g: THREE.Group, m: OwnerRoomMaterials, x: number, y: number, z: number): void {
  addCylinder(g, 0.08, 0.09, 0.035, x, y + 0.018, z, m.brass, 8, false);
  addCylinder(g, 0.018, 0.018, 0.19, x, y + 0.125, z, m.brass, 6, false);
  addCylinder(g, 0.085, 0.13, 0.15, x, y + 0.27, z, m.lampShade, 10, false);
}

export function buildOwnerBedsideTable(m: OwnerRoomMaterials, tier: OwnerHouseTier): THREE.Group {
  const g = new THREE.Group();
  const wood = ownerWood(m, tier);
  addBox(g, 0.4, 0.48, 0.36, 0, 0.24, 0, wood);
  addBox(g, 0.46, 0.05, 0.4, 0, 0.505, 0, wood);
  addBox(g, 0.34, 0.16, 0.025, 0, 0.36, 0.19, m.woodWarm);
  addBox(g, 0.09, 0.025, 0.03, 0, 0.36, 0.21, m.brass, false);
  addLamp(g, m, 0, 0.53, 0);
  return g;
}

export function buildOwnerDesk(m: OwnerRoomMaterials, ledgerMat: THREE.Material, tier: OwnerHouseTier): THREE.Group {
  const g = new THREE.Group();
  const wood = ownerWood(m, tier);
  const top = 0.758;
  addRoundedBox(g, 1.16, 0.06, 0.6, 0, top - 0.03, 0, wood);
  for (const x of [-0.51, 0.51]) for (const z of [-0.23, 0.23]) {
    addBox(g, 0.085, 0.7, 0.085, x, 0.35, z, wood);
  }
  if (tier >= 2) {
    // Alas tulis kulit dengan lis kuningan.
    addBox(g, 1.03, 0.008, 0.37, 0, top, 0.1, m.leather, false);
    addBox(g, 0.66, 0.012, 0.02, 0, top, 0.282, m.brass, false);
    for (const side of [-1, 1]) {
      addBox(g, 0.012, 0.004, 0.32, side * 0.49, top + 0.005, 0.1, m.brass, false);
    }
    addRoundedBox(g, 0.88, 0.12, 0.41, 0, 0.638, 0.04, wood);
    addBox(g, tier === 4 ? 0.18 : 0.05, 0.032, 0.04, 0, 0.64, 0.26, m.brass, false);
  }
  if (tier >= 3) {
    for (const x of [-0.52, 0.52]) addBox(g, 0.05, 0.34, 0.17, x, 0.928, -0.21, wood);
    addRoundedBox(g, 1.1, 0.05, 0.18, 0, 1.123, -0.21, wood);
    for (let i = 0; i < 3; i++) {
      const h = 0.23 + 0.025 * i;
      addBox(g, 0.065, h, 0.14, -0.44 + i * 0.073, top + h / 2, -0.21, m.bookCovers[i], false);
    }
  }
  if (tier === 4) {
    addBox(g, 0.23, 0.02, 0.1, 0.18, top + 0.01, -0.069, m.dark, false);
    addBox(g, 0.045, 0.1, 0.03, 0.18, top + 0.06, -0.069, m.dark, false);
    addBox(g, 0.51, 0.29, 0.036, 0.18, 1, -0.069, m.dark, false);
    addBox(g, 0.47, 0.25, 0.01, 0.18, 1, -0.047, m.metalDark, false);
  } else if (tier === 1) {
    addLamp(g, m, 0.39, top, -0.14);
  }
  // Sisakan ruang untuk buku kas di depan rak dan monitor.
  const x = tier === 4 ? -0.19 : 0;
  addBox(g, 0.46, 0.026, 0.32, x, top + 0.013, 0.11, m.leather, false);
  addPlane(g, 0.43, 0.3, x, top + 0.028, 0.11, ledgerMat).rotation.x = -Math.PI / 2;
  return g;
}

export function buildOwnerChair(m: OwnerRoomMaterials, tier: OwnerHouseTier): THREE.Group {
  const g = new THREE.Group();
  const wood = ownerWood(m, tier);
  for (const x of [-0.18, 0.18]) {
    for (const z of [-0.18, 0.18]) addBox(g, 0.05, 0.46, 0.05, x, 0.23, z, wood);
    addBox(g, 0.05, 0.48, 0.05, x, 0.7, -0.18, wood);
  }
  addBox(g, 0.46, 0.04, 0.46, 0, 0.46, 0, wood);
  addBox(g, 0.45, 0.17, 0.06, 0, 0.9, -0.18, wood);
  if (tier >= 2) {
    for (const x of [-0.09, 0, 0.09]) addBox(g, 0.033, 0.34, 0.035, x, 0.66, -0.18, wood);
  }
  addCushion(g, 0.42, 0.07, 0.42, 0, 0.5, 0, tier === 1 ? m.fabricGreen : m.fabricCream);
  return g;
}
