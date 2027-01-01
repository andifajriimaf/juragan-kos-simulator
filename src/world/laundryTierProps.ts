import * as THREE from 'three';
import { ColoredParts, cushion } from './coloredParts.ts';

// One vertex-coloured batch per prop, including the four casters and folded fabric.
function finish(parts: ColoredParts, name: string) {
  const root = new THREE.Group();
  root.name = name;
  const mesh = new THREE.Mesh(parts.finish(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }));
  root.add(mesh);
  return root;
}

const walnut = 0x804936, brass = 0xd69c51, pine = 0x15554d, linen = 0xffefd3;
const fabric = [0x93d6dc, 0xe88360, 0xffe2ab, 0x7ab7a2];

function folds(p: ColoredParts, n: number, y: number, z: number, loose: boolean) {
  for (let i = 0; i < n; i++) {
    const shape = cushion(0.34, 0.054, 0.26);
    if (loose) shape.rotateY(i % 2 ? -0.28 : 0.18);
    p.add(shape, fabric[i], 0, y + i * 0.053, z);
    p.box(linen, 0.055, 0.016, 0.05, 0, y + i * 0.053 + 0.025, z - 0.078);
  }
}

/** Origin at the hands. The rolling bin's handle is behind the load. */
export function laundryLoad(premium: boolean, clean: boolean, clothesCount = 2) {
  const p = new ColoredParts();
  const n = Math.max(1, Math.min(4, clothesCount));
  if (clean) {
    if (!premium) folds(p, n, 0.033, 0, false);
    if (premium) {
      const height = n * 0.053 + 0.026;
      p.add(cushion(0.375, height, 0.294), linen, 0, height / 2, 0);
      p.box(pine, 0.085, height + 0.008, 0.30, 0, height / 2, 0);
      p.box(pine, 0.38, height + 0.01, 0.034, 0, height / 2, 0.015);
      p.add(new THREE.CylinderGeometry(0.032, 0.032, 0.013, 10), brass, 0, height + 0.011, 0.015);
      p.box(0xffffff, 0.085, 0.007, 0.078, 0.105, height + 0.004, -0.05);
    }
    return finish(p, premium ? 'Laundry · paket premium' : 'Laundry · lipatan reguler');
  }
  if (!premium) {
    p.add(cushion(0.442, 0.18, 0.324), 0x3287a1, 0, 0.055, 0);
    p.add(cushion(0.47, 0.035, 0.35), 0x85dae2, 0, 0.15, 0);
    for (const side of [-1, 1]) {
      for (let i = -3; i <= 3; i++) p.box(0x174e68, 0.023, 0.082, 0.008, i * 0.046, 0.055, side * 0.162);
      p.box(linen, 0.05, 0.036, 0.127, side * 0.23, 0.13, 0);
    }
    folds(p, n, 0.167, 0, true);
    return finish(p, 'Laundry · keranjang plastik');
  }
  for (const x of [-0.205, 0.205]) {
    for (const z of [0.06, 0.39]) {
      p.add(new THREE.CylinderGeometry(0.061, 0.061, 0.048, 8).rotateZ(Math.PI / 2), 0x273840, x, -0.855, z);
      p.box(brass, 0.044, 0.15, 0.04, x, -0.772, z);
    }
    p.box(brass, 0.032, 0.86, 0.032, x, -0.33, 0.025);
  }
  p.box(walnut, 0.49, 0.045, 0.048, 0, 0.10, 0.025);
  p.add(cushion(0.49, 0.065, 0.462), pine, 0, -0.707, 0.23);
  p.add(cushion(0.46, 0.44, 0.437), 0x35867b, 0, -0.46, 0.23);
  p.add(cushion(0.49, 0.046, 0.465), 0xffde9f, 0, -0.226, 0.23);
  p.box(linen, 0.19, 0.12, 0.012, 0, -0.424, 0.451);
  p.box(pine, 0.13, 0.02, 0.013, 0, -0.416, 0.46);
  folds(p, n, -0.182, 0.23, true);
  return finish(p, 'Laundry · troli linen');
}

export function waitingBench(p: ColoredParts) {
  // Along the kiosk apron, clear of the entry and both rows of customers.
  for (const x of [-2.08, -1.66]) {
    for (const z of [2.52, 3.44]) p.box(walnut, 0.06, 0.4, 0.06, x, 0.22, z);
  }
  for (let i = 0; i < 4; i++) p.box(0xc58048, 0.126, 0.065, 1.16, -2.08 + i * 0.14, 0.45, 2.98);
  for (const z of [2.52, 3.44]) p.box(walnut, 0.052, 0.39, 0.052, -2.1, 0.64, z);
  p.box(0xca8b5a, 0.06, 0.19, 1.16, -2.1, 0.77, 2.98);
}

export function waitingSofa() {
  const p = new ColoredParts();
  p.box(walnut, 0.74, 0.17, 1.73, 0, 0.19, 0);
  p.box(brass, 0.755, 0.032, 1.74, 0, 0.26, 0);
  for (const side of [-1, 1]) {
    for (const x of [-0.27, 0.27]) p.box(walnut, 0.054, 0.15, 0.054, x, 0.075, 0.75 * side);
    p.add(cushion(0.78, 0.39, 0.126), pine, 0, 0.427, side * 0.81);
    p.add(cushion(0.61, 0.18, 0.78), 0x519d88, -0.07, 0.36, side * 0.394);
    p.add(cushion(0.19, 0.64, 0.78).rotateZ(-0.12), 0x317564, 0.286, 0.59, side * 0.394);
    p.add(cushion(0.15, 0.325, 0.32).rotateZ(-0.27).rotateX(side * 0.15),
      side > 0 ? 0xefab5f : linen, 0.068, 0.595, side * 0.55);
  }
  const sofa = finish(p, 'Laundry · sofa');
  sofa.position.set(4.24, 0.14, 2.63);
  return sofa;
}

export function simpleTill() {
  const p = new ColoredParts();
  p.box(0x405861, 0.5, 0.1, 0.36, 0, 0.05, 0);
  p.box(0xf2dfbd, 0.46, 0.088, 0.34, 0, 0.14, 0);
  p.box(0x3b5556, 0.42, 0.13, 0.1, 0, 0.23, 0.115);
  p.box(0x95d4b1, 0.25, 0.055, 0.104, 0, 0.237, 0.115);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    p.box(i === 3 ? 0xd97045 : 0x667477, 0.044, 0.017, 0.042, i * 0.055 - 0.165, 0.19, j * 0.05 - 0.12);
  }
  p.box(linen, 0.12, 0.015, 0.18, 0.132, 0.2, -0.057);
  return finish(p, 'Laundry · kasir biasa');
}
