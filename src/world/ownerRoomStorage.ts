// Penyimpanan & rak Rumah Juragan: lemari pakaian, rak buku berisi koleksi buku
// yang bervariasi, & lemari rendah di bawah jendela (termos, gelas, radio).

import * as THREE from 'three';
import {
  addBox,
  addCylinder,
  addPlane,
  type OwnerRoomMaterials,
} from './ownerRoomKit';

function makeSeed(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Isi satu baris rak dengan buku berdiri bervariasi tinggi, tebal, & warna. */
function addBookRow(
  parent: THREE.Object3D,
  m: OwnerRoomMaterials,
  yBase: number,
  xStart: number,
  xEnd: number,
  seed: number
): void {
  const rand = makeSeed(seed);
  let x = xStart;
  while (x < xEnd) {
    const thick = 0.03 + Math.floor(rand() * 3) * 0.011;
    if (x + thick > xEnd) break;
    const height = 0.19 + rand() * 0.1;
    const depth = 0.18 + rand() * 0.03;
    const mat = m.bookCovers[Math.floor(rand() * m.bookCovers.length)];
    const book = addBox(parent, thick, height, depth, x + thick / 2, yBase + height / 2, 0.02, mat, false, false);
    if (rand() < 0.18) book.rotation.z = (rand() < 0.5 ? -1 : 1) * 0.05;
    x += thick + 0.006 + rand() * 0.01;
  }
}

/** Tumpukan buku tidur mendatar (untuk mengisi sela rak). */
function addBookStack(
  parent: THREE.Object3D,
  m: OwnerRoomMaterials,
  x: number,
  yBase: number,
  count: number,
  seed: number
): void {
  const rand = makeSeed(seed);
  let y = yBase;
  for (let i = 0; i < count; i++) {
    const thick = 0.026 + rand() * 0.012;
    const w = 0.19 + rand() * 0.04;
    const d = 0.22 + rand() * 0.04;
    const mat = m.bookCovers[Math.floor(rand() * m.bookCovers.length)];
    const book = addBox(parent, w, thick, d, x, y + thick / 2, 0.02, mat, false, false);
    book.rotation.y = (rand() - 0.5) * 0.14;
    y += thick;
  }
}

/** Lemari pakaian dua pintu (satu bercermin) + laci bawah & barang simpanan di atasnya. */
export function buildOwnerWardrobe(m: OwnerRoomMaterials, simple: boolean): THREE.Group {
  const g = new THREE.Group();
  addBox(g, 0.6, 0.08, 1.2, 0, 0.04, 0, m.woodDark);
  addBox(g, 0.58, 1.86, 1.16, 0, 1.01, 0, m.woodMid);
  addBox(g, 0.64, 0.07, 1.22, 0, 1.975, 0, m.woodDark);

  if (simple) {
    for (const side of [-1, 1]) {
      addBox(g, 0.035, 1.76, 0.55, -0.3, 1.01, side * 0.287, m.woodLight);
      addBox(g, 0.032, 0.16, 0.03, -0.333, 1.01, side * 0.07, m.brass, false, false);
    }
    return g;
  }

  // Dua laci bawah dengan tarikan kuningan.
  for (const dz of [-0.285, 0.285]) {
    addBox(g, 0.025, 0.26, 0.53, -0.3, 0.29, dz, m.woodLight);
    addBox(g, 0.032, 0.024, 0.16, -0.328, 0.29, dz, m.brass, false, false);
  }

  // Dua pintu atas: kiri bercermin, kanan panel kayu.
  for (const dz of [-0.287, 0.287]) {
    addBox(g, 0.035, 1.42, 0.55, -0.3, 1.17, dz, m.woodLight);
    addBox(g, 0.026, 0.22, 0.025, -0.335, 1.15, dz + (dz < 0 ? 0.22 : -0.22), m.brass, false, false);
  }
  addBox(g, 0.012, 1.16, 0.4, -0.323, 1.18, -0.287, m.mirror, false, false);
  addBox(g, 0.018, 1.12, 0.38, -0.32, 1.18, 0.287, m.woodMid);

  // Kardus & koper lama di atas lemari.
  addBox(g, 0.46, 0.24, 0.42, 0, 2.13, -0.25, m.cardboard);
  addBox(g, 0.48, 0.03, 0.44, 0, 2.265, -0.25, m.linenBeige, false, false);
  addBox(g, 0.5, 0.14, 0.34, 0, 2.085, 0.3, m.fabricBlue);
  addBox(g, 0.52, 0.025, 0.36, 0, 2.04, 0.3, m.woodDark, false, false);
  addBox(g, 0.2, 0.035, 0.04, 0, 2.175, 0.3, m.woodDark, false, false);
  return g;
}

/** Rak buku kayu dengan buku beragam, bingkai foto, tanaman kecil, & radio. */
export function buildOwnerBookshelf(
  m: OwnerRoomMaterials,
  photoMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  addBox(g, 0.98, 0.05, 0.34, 0, 0.025, 0, m.woodDark);
  for (const sx of [-0.475, 0.475]) addBox(g, 0.05, 1.43, 0.34, sx, 0.765, 0, m.woodMid);
  addBox(g, 0.95, 1.43, 0.02, 0, 0.765, -0.16, m.woodDark, false, true);
  addBox(g, 1.04, 0.045, 0.38, 0, 1.48, 0, m.woodDark);

  const shelfYs = [0.1, 0.43, 0.76, 1.09];
  for (const sy of shelfYs) addBox(g, 0.9, 0.035, 0.3, 0, sy, 0.01, m.woodMid, false, true);

  const rowBases = shelfYs.map((sy) => sy + 0.0175);

  // Baris bawah: buku berdiri + tumpukan buku tidur.
  addBookRow(g, m, rowBases[0], -0.42, 0.16, 101);
  addBookStack(g, m, 0.32, rowBases[0], 3, 202);

  // Baris kedua: buku, bingkai foto keluarga, & tanaman kecil.
  addBookRow(g, m, rowBases[1], -0.42, -0.04, 303);
  const frame = new THREE.Group();
  frame.position.set(0.16, rowBases[1], 0.02);
  addBox(frame, 0.18, 0.22, 0.02, 0, 0.11, 0, m.woodDark, false, false);
  addPlane(frame, 0.14, 0.17, 0, 0.11, 0.012, photoMat);
  g.add(frame);
  addCylinder(g, 0.045, 0.036, 0.075, 0.36, rowBases[1] + 0.0375, 0.04, m.terracotta, 12, false, false);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const leaf = addBox(
      g,
      0.028,
      0.11,
      0.018,
      0.36 + Math.sin(a) * 0.02,
      rowBases[1] + 0.125,
      0.04 + Math.cos(a) * 0.02,
      m.leaf,
      false,
      false
    );
    leaf.rotation.z = Math.sin(a) * 0.35;
    leaf.rotation.x = Math.cos(a) * 0.35;
  }

  // Baris ketiga: buku + radio tua.
  addBookRow(g, m, rowBases[2], -0.42, 0.12, 404);
  addBox(g, 0.24, 0.13, 0.09, 0.32, rowBases[2] + 0.065, 0.03, m.dark, false, false);
  const speaker = addCylinder(g, 0.045, 0.045, 0.012, 0.26, rowBases[2] + 0.07, 0.08, m.woodDark, 14, false, false);
  speaker.rotation.x = Math.PI / 2;
  addBox(g, 0.06, 0.035, 0.012, 0.385, rowBases[2] + 0.08, 0.08, m.brass, false, false);
  const antenna = addCylinder(g, 0.004, 0.004, 0.2, 0.42, rowBases[2] + 0.19, 0.0, m.metalSteel, 6, false, false);
  antenna.rotation.z = -0.4;

  // Baris atas: buku + kotak anyaman kecil.
  addBookRow(g, m, rowBases[3], -0.42, 0.06, 505);
  addBox(g, 0.26, 0.17, 0.24, 0.28, rowBases[3] + 0.085, 0.01, m.linenBeige, false, false);
  addBox(g, 0.27, 0.025, 0.25, 0.28, rowBases[3] + 0.18, 0.01, m.woodDark, false, false);

  // Di atas rak: keranjang kecil & tumpukan majalah.
  addBox(g, 0.3, 0.16, 0.24, -0.24, 1.5825, 0, m.linenBeige, false, false);
  addBox(g, 0.32, 0.022, 0.26, -0.24, 1.675, 0, m.woodDark, false, false);
  addBookStack(g, m, 0.26, 1.5025, 2, 606);
  return g;
}

/** Lemari rendah di bawah jendela: termos, gelas, kotak teh, & radio. */
export function buildOwnerLowCabinet(m: OwnerRoomMaterials): THREE.Group {
  const g = new THREE.Group();
  for (const lx of [-0.56, 0.56]) {
    for (const lz of [-0.14, 0.14]) addBox(g, 0.05, 0.12, 0.05, lx, 0.06, lz, m.woodDark);
  }
  addBox(g, 1.2, 0.48, 0.38, 0, 0.36, 0, m.woodMid);
  addBox(g, 1.28, 0.045, 0.42, 0, 0.6225, 0, m.woodLight);
  for (const dx of [-0.285, 0.285]) {
    addBox(g, 0.54, 0.36, 0.02, dx, 0.38, 0.192, m.woodLight);
    addBox(g, 0.12, 0.024, 0.024, dx + (dx < 0 ? 0.2 : -0.2), 0.38, 0.208, m.brass, false, false);
  }

  const topY = 0.645;
  // Nampan kayu di sisi kiri.
  addBox(g, 0.56, 0.02, 0.28, -0.2, topY + 0.01, 0, m.woodMid, false, false);
  // Termos air panas (pendek agar muat di bawah ambang jendela).
  addCylinder(g, 0.072, 0.078, 0.24, -0.35, topY + 0.14, 0, m.metalSteel, 14);
  addCylinder(g, 0.055, 0.06, 0.045, -0.35, topY + 0.282, 0, m.dark, 12, false, false);
  addBox(g, 0.03, 0.14, 0.026, -0.272, topY + 0.15, 0, m.dark, false, false);
  // Dua gelas kaca di nampan.
  addCylinder(g, 0.03, 0.026, 0.09, -0.17, topY + 0.065, 0.07, m.glassClear, 12, false, false);
  addCylinder(g, 0.03, 0.026, 0.09, -0.05, topY + 0.065, -0.05, m.glassClear, 12, false, false);
  // Kotak teh dengan tutup kuningan.
  addCylinder(g, 0.044, 0.044, 0.12, 0.0, topY + 0.08, 0.06, m.fabricRed, 12, false, false);
  addCylinder(g, 0.046, 0.046, 0.02, 0.0, topY + 0.15, 0.06, m.brass, 12, false, false);

  // Radio di sisi kanan atas lemari.
  addBox(g, 0.26, 0.14, 0.1, 0.38, topY + 0.07, 0, m.dark, false, false);
  const speaker = addCylinder(g, 0.048, 0.048, 0.014, 0.32, topY + 0.075, 0.055, m.woodDark, 14, false, false);
  speaker.rotation.x = Math.PI / 2;
  addBox(g, 0.06, 0.035, 0.014, 0.455, topY + 0.085, 0.055, m.brass, false, false);
  const antenna = addCylinder(g, 0.004, 0.004, 0.2, 0.48, topY + 0.2, -0.02, m.metalSteel, 6, false, false);
  antenna.rotation.z = -0.35;
  return g;
}
