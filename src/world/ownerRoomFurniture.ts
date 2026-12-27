// Perabot utama Rumah Juragan: kasur, meja samping, meja kerja, & kursi. Bentuknya
// dibuat lebih hidup (rangka, jok, sprei berlapis, laci, & barang di atas meja) tapi
// tetap memakai geometri kotak/silinder sederhana agar ringan di HP.

import * as THREE from 'three';
import {
  addBox,
  addCylinder,
  addPlane,
  addSphere,
  addTorus,
  type OwnerRoomMaterials,
} from './ownerRoomKit';

/** Kasur kayu dengan sprei, selimut berlapis, dua bantal, & selimut lipat di kaki. */
export function buildOwnerBed(m: OwnerRoomMaterials, simple: boolean): THREE.Group {
  const g = new THREE.Group();
  if (simple) {
    // Pertahankan tinggi sprei dan posisi kepala untuk animasi tidur.
    addBox(g, 1.1, 0.24, 1.9, 0, 0.12, 0, m.woodDark);
    addBox(g, 1.26, 0.14, 2.08, 0, 0.31, 0, m.woodLight);
    addBox(g, 1.26, 0.7, 0.08, 0, 0.61, -1.04, m.woodLight);
    addBox(g, 1.2, 0.2, 2, 0, 0.48, 0, m.sheet);
    addBox(g, 0.8, 0.14, 0.38, 0, 0.65, -0.72, m.pillow).rotation.y = -0.06;
    addBox(g, 1.24, 0.12, 1.33, 0, 0.595, 0.32, m.fabricGreen);
    addBox(g, 1.25, 0.045, 0.18, 0, 0.66, -0.28, m.fabricCream);
    for (const z of [0.71, 0.8]) {
      addBox(g, 1.245, 0.012, 0.035, 0, 0.655, z, m.fabricCream, false, false);
    }
    return g;
  }
  // Kaki, rangka samping, & alas kasur.
  for (const lx of [-0.55, 0.55]) {
    for (const lz of [-0.96, 0.96]) addBox(g, 0.08, 0.14, 0.08, lx, 0.07, lz, m.woodDark);
  }
  for (const sx of [-0.58, 0.58]) addBox(g, 0.07, 0.15, 2.02, sx, 0.24, 0, m.woodMid);
  addBox(g, 1.18, 0.09, 1.98, 0, 0.35, 0, m.woodDark, false, true);

  // Kepala kasur tinggi berpanel & papan kaki rendah.
  addBox(g, 1.28, 0.95, 0.07, 0, 0.64, -1.06, m.woodMid);
  addBox(g, 1.36, 0.08, 0.11, 0, 1.14, -1.06, m.woodDark);
  for (const px of [-0.63, 0.63]) addBox(g, 0.09, 1.2, 0.09, px, 0.62, -1.06, m.woodDark);
  for (const gx of [-0.26, 0, 0.26]) addBox(g, 0.02, 0.7, 0.015, gx, 0.62, -1.02, m.woodDark, false, false);
  addBox(g, 1.28, 0.42, 0.06, 0, 0.43, 1.04, m.woodMid);
  addBox(g, 1.36, 0.07, 0.1, 0, 0.66, 1.04, m.woodDark);

  // Kasur + sprei pas di kelilingnya.
  addBox(g, 1.22, 0.2, 2.02, 0, 0.46, 0, m.sheet);
  addBox(g, 1.24, 0.04, 2.04, 0, 0.56, 0, m.sheet);

  // Selimut tebal: alas, juntai samping, lipatan atas, & hiasan garis.
  addBox(g, 1.24, 0.08, 1.3, 0, 0.615, 0.3, m.blanket);
  for (const dx of [-0.62, 0.62]) addBox(g, 0.05, 0.34, 1.26, dx, 0.48, 0.3, m.blanket);
  addBox(g, 1.26, 0.045, 0.18, 0, 0.635, -0.27, m.sheet);
  addBox(g, 1.25, 0.085, 0.07, 0, 0.62, 0.72, m.blanketDark);

  // Dua bantal empuk dengan sedikit sudut berbeda supaya tidak kaku.
  const pillowL = addBox(g, 0.54, 0.14, 0.36, -0.29, 0.66, -0.74, m.pillow);
  pillowL.rotation.y = 0.05;
  const pillowR = addBox(g, 0.54, 0.14, 0.36, 0.29, 0.66, -0.74, m.pillow);
  pillowR.rotation.y = -0.06;

  // Selimut lipat di ujung kaki kasur.
  addBox(g, 0.92, 0.06, 0.3, 0, 0.68, 0.8, m.fabricCream);
  addBox(g, 0.88, 0.05, 0.26, 0, 0.735, 0.8, m.linenBeige);
  return g;
}

/** Meja samping kasur dengan dua laci, lampu tidur, jam beep, & gelas air. */
export function buildOwnerBedsideTable(
  m: OwnerRoomMaterials,
  clockFaceMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const topY = 0.565;
  for (const lx of [-0.19, 0.19]) {
    for (const lz of [-0.16, 0.16]) addBox(g, 0.045, 0.12, 0.045, lx, 0.06, lz, m.woodDark);
  }
  addBox(g, 0.42, 0.4, 0.36, 0, 0.32, 0, m.woodMid);
  addBox(g, 0.48, 0.045, 0.42, 0, topY - 0.0225, 0, m.woodLight);
  for (const dy of [0.43, 0.25]) {
    addBox(g, 0.34, 0.15, 0.02, 0, dy, 0.19, m.woodLight);
    addBox(g, 0.1, 0.022, 0.024, 0, dy, 0.207, m.brass, false, false);
  }

  // Lampu tidur hangat.
  addCylinder(g, 0.07, 0.08, 0.022, -0.11, topY + 0.011, -0.07, m.dark, 14);
  addCylinder(g, 0.013, 0.015, 0.21, -0.11, topY + 0.125, -0.07, m.brass, 10);
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.18, 14, 1, true),
    m.lampShade
  );
  shade.position.set(-0.11, topY + 0.32, -0.07);
  shade.castShadow = false;
  g.add(shade);
  addSphere(g, 0.035, -0.11, topY + 0.275, -0.07, m.lampGlow, 10, 8);

  // Jam beep kecil di atas meja.
  addBox(g, 0.13, 0.085, 0.05, 0.1, topY + 0.043, -0.02, m.dark, false, false);
  addPlane(g, 0.062, 0.062, 0.1, topY + 0.045, 0.006, clockFaceMat);

  // Gelas air & buku kecil yang belum selesai dibaca.
  addCylinder(g, 0.032, 0.026, 0.09, 0.14, topY + 0.045, 0.13, m.glassClear, 12, false, false);
  addBox(g, 0.16, 0.02, 0.12, -0.11, topY + 0.01, 0.13, m.leather, false, false);
  addBox(g, 0.15, 0.014, 0.11, -0.11, topY + 0.025, 0.13, m.paper, false, false);
  return g;
}

/** Meja kerja kayu: laci, buku kas terbuka, lampu kerja, kalender, & alat tulis. */
export function buildOwnerDesk(
  m: OwnerRoomMaterials,
  photoMat: THREE.Material,
  ledgerMat: THREE.Material,
  calendarMat: THREE.Material,
  simple: boolean
): THREE.Group {
  const g = new THREE.Group();
  const topY = 0.758;

  // Daun meja, apron, & empat kaki beralas karet.
  addBox(g, 1.16, 0.055, 0.6, 0, 0.73, 0, m.woodLight);
  addBox(g, 1.02, 0.08, 0.04, 0, 0.665, -0.25, m.woodMid);
  addBox(g, 1.16, 0.028, 0.025, 0, 0.702, 0.292, m.woodMid, false, false);
  for (const lx of [-0.53, 0.53]) {
    for (const lz of [-0.24, 0.24]) {
      addBox(g, 0.065, 0.7, 0.065, lx, 0.35, lz, m.woodMid);
      addBox(g, 0.08, 0.02, 0.08, lx, 0.01, lz, m.woodDark, false, true);
    }
  }
  for (const sx of [-0.53, 0.53]) addBox(g, 0.04, 0.04, 0.46, sx, 0.14, 0, m.woodDark, false, false);

  if (!simple) {
    // Pedestal laci di sisi kanan.
    addBox(g, 0.34, 0.56, 0.5, 0.36, 0.42, -0.01, m.woodMid);
    for (const dy of [0.54, 0.29]) {
      addBox(g, 0.29, 0.22, 0.018, 0.36, dy, 0.252, m.woodLight);
      addBox(g, 0.12, 0.022, 0.024, 0.36, dy, 0.27, m.brass, false, false);
    }
  }

  // Buku kas terbuka di tengah kiri meja.
  const ledger = new THREE.Group();
  ledger.position.set(-0.26, topY, 0.02);
  ledger.rotation.y = -0.1;
  addBox(ledger, 0.46, 0.02, 0.32, 0, 0.01, 0, m.leather, false, false);
  addBox(ledger, 0.43, 0.022, 0.29, 0, 0.026, 0, m.paper, false, false);
  const page = addPlane(ledger, 0.42, 0.28, 0, 0.038, 0, ledgerMat);
  page.rotation.x = -Math.PI / 2;
  addBox(ledger, 0.02, 0.004, 0.15, 0.07, 0.033, 0.19, m.fabricRed, false, false);
  g.add(ledger);

  if (!simple) {
    // Pulpen terletak miring di samping buku.
    const pen = addCylinder(g, 0.007, 0.007, 0.15, -0.12, topY + 0.012, 0.05, m.dark, 8, false, false);
    pen.rotation.z = Math.PI / 2;
    pen.rotation.y = 0.55;

    // Tumpukan kertas & struk di dekat tengah meja.
    addBox(g, 0.18, 0.004, 0.24, 0.14, topY + 0.002, 0.12, m.paperWhite, false, false).rotation.y = 0.08;
    addBox(g, 0.18, 0.004, 0.24, 0.14, topY + 0.007, 0.12, m.paper, false, false).rotation.y = -0.04;
    addBox(g, 0.12, 0.003, 0.16, 0.14, topY + 0.011, 0.12, m.paperWhite, false, false).rotation.y = 0.2;

    // Gelas pensil dengan beberapa pulpen & pensil.
    addCylinder(g, 0.05, 0.044, 0.11, 0.49, topY + 0.055, 0.06, m.ceramicBlue, 14, false, false);
    const writingTools: ReadonlyArray<readonly [number, number, number, number, THREE.Material]> = [
      [-0.018, 0.01, 0.1, 0.14, m.fabricRed],
      [0.016, -0.012, -0.08, 0.12, m.brass],
      [0.0, 0.02, -0.14, 0.1, m.dark],
    ];
    for (const [tx, tz, rotZ, h, mat] of writingTools) {
      const tool = addCylinder(g, 0.007, 0.007, h, 0.49 + tx, topY + 0.1, 0.06 + tz, mat, 8, false, false);
      tool.rotation.z = rotZ;
    }
  }

  // Lampu kerja dengan kap kuning hangat.
  addCylinder(g, 0.075, 0.085, 0.028, 0.44, topY + 0.014, -0.21, m.dark, 16);
  addCylinder(g, 0.012, 0.014, 0.26, 0.44, topY + 0.15, -0.21, m.dark, 10);
  const arm = addBox(g, 0.17, 0.026, 0.026, 0.375, topY + 0.285, -0.21, m.dark, false, false);
  arm.rotation.z = 0.32;
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.15, 14, 1, true), m.lampShade);
  shade.position.set(0.3, topY + 0.245, -0.195);
  shade.castShadow = false;
  g.add(shade);
  addSphere(g, 0.034, 0.3, topY + 0.21, -0.195, m.lampGlow, 10, 8);

  if (simple) return g;

  // Bingkai foto keluarga berdiri di pojok kiri belakang.
  const frame = new THREE.Group();
  frame.position.set(-0.48, topY, -0.2);
  frame.rotation.y = 0.35;
  addBox(frame, 0.21, 0.25, 0.025, 0, 0.125, 0, m.woodDark);
  addPlane(frame, 0.16, 0.19, 0, 0.125, 0.014, photoMat);
  g.add(frame);

  // Cangkir keramik berisi kopi.
  addCylinder(g, 0.045, 0.04, 0.1, 0.36, topY + 0.05, 0.16, m.ceramic, 14, false, false);
  addCylinder(g, 0.038, 0.038, 0.006, 0.36, topY + 0.092, 0.16, m.leather, 12, false, false);
  addTorus(g, 0.032, 0.009, 0.41, topY + 0.055, 0.16, m.ceramic, 8, 16, Math.PI * 1.4);

  // Kalender agenda berdiri menghadap kursi.
  addBox(g, 0.2, 0.016, 0.11, 0, topY + 0.008, -0.23, m.woodDark, false, false);
  const calendar = new THREE.Group();
  calendar.position.set(0, topY + 0.016, -0.24);
  calendar.rotation.x = -0.2;
  addBox(calendar, 0.19, 0.24, 0.012, 0, 0.12, 0, m.paper, false, false);
  addPlane(calendar, 0.17, 0.22, 0, 0.12, 0.008, calendarMat);
  g.add(calendar);
  return g;
}

/** Kursi kayu berjok kain dengan sandaran ramping & sweter yang tersampir. */
export function buildOwnerChair(m: OwnerRoomMaterials): THREE.Group {
  const g = new THREE.Group();
  for (const lx of [-0.18, 0.18]) {
    for (const lz of [-0.18, 0.18]) addBox(g, 0.045, 0.46, 0.045, lx, 0.23, lz, m.woodMid);
  }
  for (const lx of [-0.18, 0.18]) addBox(g, 0.035, 0.035, 0.34, lx, 0.13, 0, m.woodDark, false, false);
  for (const lz of [-0.18, 0.18]) addBox(g, 0.34, 0.035, 0.035, 0, 0.17, lz, m.woodDark, false, false);
  addBox(g, 0.46, 0.04, 0.46, 0, 0.46, 0, m.woodMid);
  addBox(g, 0.42, 0.06, 0.42, 0, 0.5, 0, m.fabricGreen);

  // Sandaran punggung dengan dua bilah kayu.
  for (const px of [-0.2, 0.2]) addBox(g, 0.045, 0.55, 0.045, px, 0.72, -0.2, m.woodMid);
  addBox(g, 0.46, 0.12, 0.035, 0, 0.94, -0.2, m.woodMid);
  addBox(g, 0.4, 0.06, 0.025, 0, 0.79, -0.2, m.woodDark, false, false);

  // Sweter lipat yang disampirkan di sandaran (kesan rumah yang dipakai sehari-hari).
  addBox(g, 0.36, 0.03, 0.16, 0.02, 1.0, -0.16, m.fabricCream, false, false).rotation.y = 0.04;
  addBox(g, 0.32, 0.32, 0.025, 0.02, 0.84, -0.115, m.fabricCream, false, false).rotation.z = 0.03;
  return g;
}
