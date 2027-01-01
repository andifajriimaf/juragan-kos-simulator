import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';
import { southZ } from '../game/core/streetLayout.ts';

export const COUNTER_Z = southZ(18.04);
export const PAN_X = 4.36;
export const PAN_Z = southZ(18.81);
export const SEAT_X = 6.02;
export const SEATS = [southZ(19.94), southZ(19.09)] as const;
const pine = 0x16675b,
  honey = 0xde9b4a,
  steel = 0xb3c4ca,
  red = 0xc03e24;

function batch(p: ColoredParts, name: string) {
  const mesh = new THREE.Mesh(p.finish(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }));
  mesh.name = name;
  return mesh;
}
function disk(p: ColoredParts, color: number, r: number, h: number, x: number, y: number, z: number, base = r) {
  p.add(new THREE.CylinderGeometry(r, base, h, 12), color, x, y, z);
}

// Positions follow the existing GLB table, stove and customer side of the counter.
export function warungFurniture() {
  const p = new ColoredParts();
  // Lantern frame shares the existing static vertex batch.
  const lanternZ = southZ(18.37);
  for (const dy of [-0.15, 0.15]) disk(p, 0x7b301c, 0.089, 0.041, 5.51, 1.65 + dy, lanternZ);
  for (const dy of [-0.085, 0, 0.085])
    disk(p, 0xb44321, dy === 0 ? 0.128 : 0.112, 0.011, 5.51, 1.65 + dy, lanternZ);
  p.box(0x563624, 0.019, 0.18, 0.019, 5.51, 1.89, lanternZ);
  disk(p, 0xb94421, 0.021, 0.089, 5.51, 1.446, lanternZ);
  for (const z of SEATS) {
    for (const side of [-1, 1]) {
      for (const leg of [-1, 1]) p.box(pine, 0.055, 0.42, 0.055, SEAT_X + leg * 0.145, 0.21, z + side * 0.145);
      p.box(0x774528, 0.34, 0.035, 0.035, SEAT_X, 0.19, z + side * 0.145);
    }
    disk(p, pine, 0.235, 0.07, SEAT_X, 0.408, z);
    disk(p, honey, 0.207, 0.019, SEAT_X, 0.45, z);
    disk(p, 0x344c3c, 0.277, 0.007, SEAT_X, 0.005, z);
  }
  disk(p, 0x383333, 0.209, 0.13, PAN_X, 0.89, PAN_Z, 0.144);
  disk(p, 0x252d34, 0.23, 0.089, PAN_X, 0.984, PAN_Z, 0.15);
  disk(p, steel, 0.233, 0.014, PAN_X, 1.03, PAN_Z);
  disk(p, 0xc4741a, 0.211, 0.012, PAN_X, 1.042, PAN_Z);
  p.box(0x553225, 0.23, 0.04, 0.052, PAN_X - 0.28, 1.03, PAN_Z);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257;
    p.add(
      new THREE.SphereGeometry(0.052, 7, 4).scale(1, 0.6, 1.25),
      i % 2 ? honey : 0xf7bf58,
      PAN_X + 0.124 * Math.sin(a),
      1.063,
      PAN_Z + 0.124 * Math.cos(a),
    );
  }
  return batch(p, 'Warung · bangku dan penggorengan');
}

export function warungMeal(withTea = true) {
  const p = new ColoredParts();
  disk(p, 0xfff1ce, 0.171, 0.033, 0, 0.016, 0, 0.135);
  disk(p, 0x3f8b53, 0.155, 0.006, 0, 0.035, 0);
  disk(p, 0xfff8e2, 0.068, 0.082, -0.05, 0.073, 0, 0.082);
  disk(p, red, 0.045, 0.018, 0.038, 0.053, -0.081);
  p.add(new THREE.SphereGeometry(0.068, 8, 5).scale(0.97, 0.67, 1.17), 0xc36b2d, 0.062, 0.076, 0.033);
  disk(p, 0xa5d873, 0.039, 0.014, 0.013, 0.059, 0.108);
  if (!withTea) return batch(p, 'Warung · pecel Juragan');
  disk(p, 0xb66721, 0.057, 0.154, -0.028, 0.077, -0.239, 0.047);
  disk(p, 0xffcf7c, 0.06, 0.012, -0.028, 0.155, -0.239);
  p.box(0xffe6c4, 0.012, 0.117, 0.012, -0.039, 0.206, -0.239);
  return batch(p, 'Warung · nasi pecel dan es teh');
}

export function warungUtensil(cooking: boolean) {
  const p = new ColoredParts();
  p.box(cooking ? 0x9f5426 : steel, 0.022, 0.018, 0.24, 0, 0, 0.072);
  p.add(new THREE.SphereGeometry(cooking ? 0.073 : 0.035, 8, 4).scale(0.87, 0.27, 1.25), steel, 0, 0, 0.193);
  if (!cooking) disk(p, 0xfff3d7, 0.026, 0.024, 0, 0.017, 0.19);
  return batch(p, cooking ? 'Warung · spatula' : 'Warung · sendok');
}

export function warungParcel() {
  const p = new ColoredParts();
  p.box(0xc88b56, 0.137, 0.102, 0.162, 0, 0, 0);
  p.box(0xf1c588, 0.148, 0.03, 0.163, 0, 0.051, 0);
  p.box(0x437956, 0.024, 0.122, 0.169, 0, 0.008, 0);
  return batch(p, 'Warung · nasi bungkus');
}

export function panCover() {
  const p = new ColoredParts();
  disk(p, steel, 0.246, 0.024, 0, 0, 0);
  disk(p, 0x799b96, 0.142, 0.089, 0, 0.053, 0, 0.238);
  disk(p, 0x523829, 0.048, 0.048, 0, 0.118, 0);
  return batch(p, 'Warung · penutup wajan');
}

export function warungCup() {
  const p = new ColoredParts();
  disk(p, 0xffebc7, 0.068, 0.135, 0, 0, 0, 0.056);
  disk(p, 0x613820, 0.061, 0.006, 0, 0.068, 0);
  p.add(new THREE.TorusGeometry(0.046, 0.011, 5, 10), 0xffebc7, -0.067, 0, 0);
  return batch(p, 'Warung · gelas Juragan');
}
