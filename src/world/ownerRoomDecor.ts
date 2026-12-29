// Dekorasi & barang sehari-hari Rumah Juragan: karpet, kipas, tanaman, sandal,
// keranjang cucian, tempat sampah, tas, stopkontak, jam, kalender, gantungan baju,
// gorden, & barang kecil di ambang jendela.

import * as THREE from 'three';
import {
  addBox,
  addCushion,
  addCylinder,
  addPlane,
  addSphere,
  addTorus,
  type OwnerRoomMaterials,
} from './ownerRoomKit';

/** Karpet tenun bercorak dengan rumbai tipis di kedua ujung. */
export function buildOwnerRug(m: OwnerRoomMaterials, rugTopMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  addBox(g, 2.3, 0.028, 1.55, 0, 0.014, 0, m.fabricRed, false);
  addPlane(g, 2.3, 1.55, 0, 0.029, 0, rugTopMat, false, true).rotation.x = -Math.PI / 2;
  for (const fx of [-1.185, 1.185]) {
    addBox(g, 0.055, 0.012, 1.55, fx, 0.008, 0, m.linenBeige, false, true);
  }
  return g;
}

/** Kipas retro dengan tiga bilah dan satu lingkar pelindung. */
export function buildOwnerFan(m: OwnerRoomMaterials): THREE.Group {
  const g = new THREE.Group();
  addCylinder(g, 0.2, 0.24, 0.06, 0, 0.03, 0, m.fabricGreen, 12);
  addCylinder(g, 0.028, 0.036, 1.04, 0, 0.58, 0, m.woodMid, 8);
  addCylinder(g, 0.095, 0.095, 0.2, 0, 1.1, 0, m.fabricGreen, 10).rotation.x = Math.PI / 2;
  addTorus(g, 0.17, 0.009, 0, 1.1, 0.16, m.fabricGreen, 3, 12);
  addTorus(g, 0.32, 0.021, 0, 1.1, 0.14, m.fabricGreen, 4, 16);
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3;
    addBox(g, 0.105, 0.24, 0.03, -Math.sin(angle) * 0.15, 1.1 + Math.cos(angle) * 0.15,
      0.11, m.fabricCream, false).rotation.z = angle;
    addBox(g, 0.013, 0.63, 0.012, 0, 1.1, 0.15, m.fabricGreen, false).rotation.z = angle;
  }
  addCylinder(g, 0.06, 0.06, 0.06, 0, 1.1, 0.15, m.brass, 8, false).rotation.x = Math.PI / 2;
  return g;
}

/** Tanaman hias pot terakota dengan daun lebar bergaya monstera sederhana. */
export function buildOwnerPlant(m: OwnerRoomMaterials): THREE.Group {
  const g = new THREE.Group();
  addCylinder(g, 0.21, 0.16, 0.36, 0, 0.18, 0, m.terracotta, 10);
  addCylinder(g, 0.225, 0.225, 0.045, 0, 0.36, 0, m.terracotta, 10, false, false);
  addCylinder(g, 0.185, 0.185, 0.02, 0, 0.365, 0, m.soil, 8, false, false);
  addCylinder(g, 0.202, 0.195, 0.045, 0, 0.257, 0, m.linenBeige, 10, false, true, true);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.3;
    const height = 0.42 + (i % 3) * 0.17;
    const leaf = addCushion(
      g,
      0.19,
      height,
      0.035,
      Math.sin(ang) * 0.12,
      0.38 + height / 2,
      Math.cos(ang) * 0.12,
      i % 2 === 0 ? m.leaf : m.leafDark
    );
    leaf.rotation.set(0.33 + (i % 3) * 0.18, ang, 0, 'YXZ');
  }
  return g;
}

/** Sepasang sandal jepit di lantai samping kasur. */
export function buildOwnerSlippers(m: OwnerRoomMaterials): THREE.Group {
  const g = new THREE.Group();
  for (const sx of [-0.075, 0.075]) {
    addBox(g, 0.11, 0.022, 0.26, sx, 0.011, 0, m.leather, false, true).rotation.y = sx > 0 ? 0.14 : -0.08;
    addBox(g, 0.115, 0.028, 0.055, sx, 0.036, 0.02, m.fabricBlue, false, false).rotation.y = sx > 0 ? 0.14 : -0.08;
  }
  return g;
}

/** Keranjang cucian anyaman berisi tumpukan pakaian. */
export function buildOwnerHamper(m: OwnerRoomMaterials): THREE.Group {
  const g = new THREE.Group();
  addCylinder(g, 0.24, 0.2, 0.52, 0, 0.26, 0, m.linenBeige, 10);
  addCylinder(g, 0.25, 0.25, 0.04, 0, 0.52, 0, m.woodMid, 10);
  for (const y of [0.12, 0.39]) {
    const r = 0.204 + y * 0.077;
    addCylinder(g, r, r, 0.028, 0, y, 0, m.woodMid, 10, true, true, true);
  }
  addBox(g, 0.3, 0.09, 0.24, 0.03, 0.555, 0.02, m.fabricBlue, false, false).rotation.y = 0.2;
  addBox(g, 0.24, 0.07, 0.19, -0.05, 0.605, -0.03, m.fabricCream, false, false).rotation.y = -0.3;
  return g;
}

/** Tempat sampah kecil berpedal di kolong meja. */
export function buildOwnerWasteBin(m: OwnerRoomMaterials): THREE.Group {
  const g = new THREE.Group();
  addCylinder(g, 0.12, 0.1, 0.26, 0, 0.13, 0, m.fabricGreen, 8);
  addCylinder(g, 0.124, 0.124, 0.024, 0, 0.26, 0, m.fabricCream, 8);
  addBox(g, 0.08, 0.02, 0.02, 0, 0.02, 0.11, m.brass, false, false);
  return g;
}

/** Tas selempang kain yang disandarkan di dekat meja. */
export function buildOwnerSatchel(m: OwnerRoomMaterials): THREE.Group {
  const g = new THREE.Group();
  addBox(g, 0.34, 0.32, 0.15, 0, 0.17, 0, m.fabricBlue);
  addBox(g, 0.35, 0.16, 0.035, 0, 0.29, 0.075, m.fabricBlue, false, false);
  addBox(g, 0.04, 0.36, 0.02, 0, 0.28, 0.082, m.leather, false, false);
  addBox(g, 0.05, 0.05, 0.02, 0, 0.22, 0.095, m.brass, false, false);
  addTorus(g, 0.11, 0.014, 0, 0.36, 0, m.leather, 4, 8, Math.PI);
  return g;
}

/** Stopkontak memanjang dengan tiga colokan & kabel di lantai dekat meja. */
export function buildOwnerPowerStrip(m: OwnerRoomMaterials): THREE.Group {
  const g = new THREE.Group();
  addBox(g, 0.42, 0.035, 0.09, 0, 0.0175, 0, m.white, false, true);
  for (let i = 0; i < 3; i++) {
    addBox(g, 0.06, 0.006, 0.055, -0.12 + i * 0.12, 0.038, 0, m.dark, false, false);
  }
  addBox(g, 0.04, 0.03, 0.22, 0.23, 0.015, -0.04, m.dark, false, false).rotation.y = 0.5;
  addBox(g, 0.04, 0.03, 0.24, 0.3, 0.015, -0.26, m.dark, false, false).rotation.y = 0.05;
  return g;
}

/** Jam dinding bundar berbingkai kayu (menghadap +z). */
export function buildOwnerWallClock(m: OwnerRoomMaterials, clockFaceMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const rim = addCylinder(g, 0.195, 0.195, 0.035, 0, 0, 0, m.woodDark, 16, false, false);
  rim.rotation.x = Math.PI / 2;
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.168, 16), clockFaceMat);
  face.position.z = 0.019;
  g.add(face);
  return g;
}

/** Kalender dinding agenda kos (menghadap +z). */
export function buildOwnerWallCalendar(m: OwnerRoomMaterials, calendarMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  addBox(g, 0.32, 0.42, 0.018, 0, 0, 0, m.cardboard, false, false);
  addPlane(g, 0.28, 0.37, 0, -0.005, 0.011, calendarMat);
  addBox(g, 0.07, 0.03, 0.024, 0, 0.19, 0.006, m.brass, false, false);
  return g;
}

/** Papan gantungan dinding berisi topi, jaket, & handuk kecil. */
export function buildOwnerCoatHooks(m: OwnerRoomMaterials): THREE.Group {
  const g = new THREE.Group();
  addBox(g, 0.55, 0.11, 0.03, 0, 0, 0.015, m.woodMid);
  for (const px of [-0.18, 0, 0.18]) {
    const peg = addCylinder(g, 0.017, 0.017, 0.075, px, 0, 0.06, m.woodDark, 6, false, false);
    peg.rotation.x = Math.PI / 2;
  }
  // Jaket kain di peg kanan.
  addBox(g, 0.22, 0.44, 0.055, 0.12, -0.28, 0.075, m.fabricBlue, false, false);
  addBox(g, 0.13, 0.14, 0.06, 0.12, -0.06, 0.068, m.fabricBlue, false, false);
  addBox(g, 0.09, 0.34, 0.05, 0.02, -0.26, 0.072, m.fabricBlue, false, false);
  // Handuk lipat di peg kiri.
  addBox(g, 0.15, 0.28, 0.04, -0.16, -0.19, 0.06, m.linenBeige, false, false);
  // Topi di peg tengah.
  addSphere(g, 0.075, 0, -0.03, 0.08, m.fabricCream, 8, 5, false, false).scale.set(1, 0.62, 1);
  addBox(g, 0.15, 0.018, 0.11, 0, -0.08, 0.095, m.fabricCream, false, false);
  return g;
}

/** Gorden berlipat dengan cincin kuningan & tali ikat di kiri-kanan jendela. */
export function addOwnerWindowCurtains(
  parent: THREE.Object3D,
  m: OwnerRoomMaterials,
  wallZ: number
): void {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const px = side * (0.86 + i * 0.09);
      const pz = wallZ + 0.16 + (i % 2 === 0 ? 0.018 : -0.018);
      addBox(parent, 0.092, 1.42, 0.05, px, 1.74, pz, m.curtain, false, false);
      addBox(parent, 0.032, 0.05, 0.04, px, 2.475, pz, m.brass, false, false);
    }
    addBox(parent, 0.32, 0.06, 0.07, side * 0.98, 1.42, wallZ + 0.17, m.linenBeige, false, false);
  }
}

/** Barang kecil di ambang jendela: tanaman sukulen & dua buku tipis. */
export function buildOwnerWindowSillDecor(m: OwnerRoomMaterials): THREE.Group {
  const g = new THREE.Group();
  addCylinder(g, 0.045, 0.036, 0.075, -0.72, 0.0375, 0.02, m.terracotta, 12, false, false);
  addCylinder(g, 0.038, 0.038, 0.012, -0.72, 0.075, 0.02, m.soil, 12, false, false);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leaf = addBox(g, 0.026, 0.075, 0.02, -0.72 + Math.sin(a) * 0.016, 0.115, 0.02 + Math.cos(a) * 0.016, m.leaf, false, false);
    leaf.rotation.z = Math.sin(a) * 0.45;
    leaf.rotation.x = Math.cos(a) * 0.45;
  }
  addBox(g, 0.16, 0.028, 0.12, 0.64, 0.014, 0.01, m.bookCovers[1], false, false).rotation.y = -0.1;
  addBox(g, 0.15, 0.024, 0.11, 0.64, 0.041, 0.01, m.bookCovers[3], false, false).rotation.y = 0.08;
  return g;
}
