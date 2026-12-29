import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';

const TEAK = 0xb76b36;
const HONEY = 0xd7904c;
const WALNUT = 0x784021;
const CEMENT = 0xe9cfae;
const LEAVES = [0x548334, 0x97b943, 0x69942b];

// Bidang daun dilipat sekali. Semua bagian statis digabung per kelompok visibilitas.
function leaf(parts: ColoredParts, x: number, y: number, z: number, size: number, angle: number, i: number) {
  const shape = new THREE.PlaneGeometry(size * 0.68, size, 1, 2);
  const pos = shape.getAttribute('position');
  for (let j = 0; j < pos.count; j++) {
    if (j < 2 || j > 3) pos.setX(j, pos.getX(j) * 0.08);
    else pos.setZ(j, size * 0.18);
  }
  shape.computeVertexNormals();
  parts.add(shape.rotateZ(angle).rotateY(Math.sin(i) * 0.5), LEAVES[i % 3], x, y, z);
}

function flowerPot(p: ColoredParts, x: number, y: number, z: number) {
  p.add(new THREE.CylinderGeometry(0.19, 0.13, 0.28, 8, 1, true), 0xbd5834, x, y + 0.14, z);
  p.add(new THREE.CylinderGeometry(0.21, 0.21, 0.06, 8), 0xe17d49, x, y + 0.31, z);
  for (let i = -3; i <= 3; i++) {
    leaf(p, x + i * 0.065, y + 0.47 - Math.abs(i) * 0.03, z + Math.cos(i * 2) * 0.08,
      0.36, -i * 0.44, i + 3);
  }
  for (const dx of [-0.12, 0, 0.12]) {
    p.add(new THREE.CircleGeometry(0.061, 7), 0xffcf45, x + dx, y + (dx ? 0.5 : 0.6), z + 0.15);
  }
}

export function buildStarterGate() {
  const p = new ColoredParts();
  p.box(HONEY, 3.98, 0.09, 0.37, 0, 3.19, 5.9);
  p.box(WALNUT, 3.72, 0.07, 0.21, 0, 2.19, 5.9);
  for (const side of [-1, 1]) {
    const x = side * 1.65;
    p.box(CEMENT, 0.56, 0.31, 0.56, x, 0.155, 5.9);
    p.box(CEMENT, 0.62, 0.13, 0.62, x, 2.08, 5.9);
    p.box(0xd1b18f, 0.54, 0.07, 0.54, x, 2.18, 5.9);
    p.box(TEAK, 0.15, 0.97, 0.24, side * 1.77, 2.68, 5.9);
    p.add(new THREE.BoxGeometry(0.49, 0.08, 0.07).rotateZ(-side * Math.PI / 4),
      HONEY, side * 1.56, 2.98, 6.01);
    flowerPot(p, side * 1.96, 0.035, 6.27);

    // Bilah pipih dua sisi di atas plester, tanpa objek atau material per bilah.
    const mid = side * 4.92;
    p.box(0xb65c38, 6.16, 0.17, 0.35, mid, 0.085, 5.9);
    p.box(TEAK, 6.16, 0.055, 0.36, mid, 0.79, 5.9);
    p.box(HONEY, 6.16, 0.085, 0.39, mid, 1.19, 5.9);
    for (let i = 0; i < 20; i++) {
      const sx = side * (2.04 + i * 0.3);
      for (const dir of [-1, 1]) {
        p.add(new THREE.PlaneGeometry(0.135, 0.34), i % 3 ? TEAK : HONEY, sx, 0.98, 5.9 + dir * 0.164);
      }
    }
    p.box(0xbe6944, 0.37, 1.29, 0.41, side * 7.92, 0.645, 5.92);
    p.box(CEMENT, 0.46, 0.095, 0.49, side * 7.92, 1.34, 5.92);
  }
  for (let i = 0; i < 9; i++) {
    leaf(p, 1.29 + i * 0.049, 3.17 - i * 0.049 + (i % 2) * 0.08, 6.12,
      0.18 - i * 0.006, i % 2 ? -0.84 : 0.41, i);
  }
  const gate = new THREE.Mesh(p.finish(), new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.89, side: THREE.DoubleSide,
  }));
  gate.name = 'starter-gate-trim';
  return gate;
}

export function buildStarterPorch(material: THREE.Material) {
  const p = new ColoredParts();
  for (const x of [-6, 6]) {
    p.add(new THREE.PlaneGeometry(0.024, 1.37), 0x56732b, x, 2.3, -1.11);
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      leaf(p, x + side * 0.074, 1.63 + i * 0.12, -1.09, 0.19 + 0.006 * i, side * 0.75, i);
    }
  }
  for (const x of [-4, 0, 4]) {
    p.box(0xc18c4a, 0.94, 0.017, 0.49, x, 0.151, -3.02);
    for (const dx of [-0.4, 0.4]) {
      p.add(new THREE.PlaneGeometry(0.039, 0.46).rotateX(-Math.PI / 2), WALNUT, x + dx, 0.162, -3.02);
    }
  }
  flowerPot(p, -5.55, 0.14, -3.11);
  flowerPot(p, 3.03, 0.14, -3.11);
  // Bangku pendek merapat ke dinding, di luar jalur pintu dan sandal kamar 103.
  p.box(TEAK, 0.99, 0.075, 0.31, 5.37, 0.55, -3.21);
  for (const x of [5, 5.74]) p.box(WALNUT, 0.08, 0.38, 0.24, x, 0.33, -3.21);
  const porch = new THREE.Mesh(p.finish(), material);
  porch.name = 'starter-porch';
  return porch;
}
