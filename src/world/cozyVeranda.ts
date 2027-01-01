import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';

const HONEY = 0xc48146;
const WALNUT = 0x78422a;
const SAGE = 0x526043;
const BRASS = 0xe2ad55;
const IVORY = 0xf4dfb9;

function finish(parts: ColoredParts, name: string) {
  const mesh = new THREE.Mesh(parts.finish(), new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.83,
  }));
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}

// Keep each storey's posts in the existing upgrade visibility group.
export function porchPosts(vip: boolean) {
  const p = new ColoredParts();
  for (const x of [-6, -2, 2, 6]) {
    const width = vip ? 0.36 : 0.23;
    p.box(vip ? IVORY : 0xa66132, width, 2.78, width, x, 1.72, -1.25);
    p.box(vip ? 0x604136 : IVORY, width + 0.1, 0.32, width + 0.1, x, 0.29, -1.25);
    p.box(vip ? BRASS : 0xdfbf8f, width + 0.12, 0.055, width + 0.12, x, 0.45, -1.25);
    p.box(vip ? BRASS : WALNUT, width + 0.1, 0.085, width + 0.1, x, 2.98, -1.25);
    if (vip) {
      p.box(0xffefcf, 0.255, 2.42, 0.012, x, 1.7, -1.067);
    } else {
      for (const dir of [-1, 1]) {
        if (Math.abs(x + dir) > 6) continue;
        p.add(new THREE.BoxGeometry(0.59, 0.09, 0.1).rotateZ(dir * 0.74),
          WALNUT, x + dir * 0.26, 2.82, -1.25);
      }
    }
  }
  const posts = finish(p, vip ? 'vip-ivory-posts' : 'teak-veranda-posts');
  posts.castShadow = true;
  return posts;
}

// Pot ramping menempel pada sisi depan pilar, di luar lintasan teras.
export function porchPlanters(vip: boolean, material?: THREE.MeshStandardMaterial) {
  const parts = new ColoredParts();
  for (const x of [-2, 2]) {
    const h = vip ? .51 : .35;
    const z = -.86;
    parts.add(new THREE.CylinderGeometry(.19, .135, h, 8), vip ? IVORY : 0xb85c37, x, h / 2, z);
    parts.add(new THREE.CylinderGeometry(.205, .205, .055, 8), vip ? BRASS : 0xe38556, x, h, z);
    for (let i = -2; i <= 2; i++) {
      const length = (vip ? .38 : .22) - Math.abs(i) * .045;
      const leaf = new THREE.SphereGeometry(1, 4, 2).scale(.082, length, .072).rotateZ(-i * .35);
      parts.add(leaf, i % 2 ? 0x649038 : 0x427344, x + i * .095, h + length * .73, z + (i % 2) * .06);
      if (!vip && i % 2) parts.add(new THREE.SphereGeometry(.07, 5, 3), x < 0 ? 0xffbb47 : 0xff755c,
        x + i * .12, h + .31, z + .06);
    }
  }
  if (material) return new THREE.Mesh(parts.finish(), material);
  return finish(parts, 'terracotta-porch');
}

// Same eleven tread centers as the walkable staircase. Only the lights change at dusk.
export function cozyStairs(lampMaterial: THREE.Material) {
  const p = new ColoredParts();
  const lights = new ColoredParts();
  const rise = 0.295;
  const run = 0.28;
  for (let i = 0; i <= 10; i++) {
    const y = 0.22 + i * rise;
    const z = 1.5 - i * run;
    p.box(HONEY, 1.56, 0.14, 0.36, -6.82, y, z);
    p.box(0x955429, 1.52, 0.26, 0.06, -6.82, y - 0.14, z - 0.14);
    lights.add(new THREE.PlaneGeometry(0.15, 0.055), 0xffffff, -6.82, y - 0.142, z - 0.106);
    if (i % 2 === 0) {
      for (const x of [-7.58, -6.04]) p.box(SAGE, 0.06, 0.98, 0.06, x, y + 0.52, z);
    }
  }
  const angle = Math.atan2(rise, run);
  const length = Math.hypot(rise, run) * 10 + 0.3;
  for (const x of [-7.58, -6.04]) {
    for (const [size, offset, color] of [[0.095, 1, HONEY], [0.045, 0.55, SAGE], [0.15, 0, WALNUT]]) {
      p.add(new THREE.BoxGeometry(size, size, length).rotateX(angle), color,
        x, 0.22 + rise * 5 + offset, 1.5 - run * 5);
    }
  }
  const stairs = finish(p, 'teak-staircase');
  stairs.castShadow = true;
  const strip = new THREE.Mesh(lights.finish(), lampMaterial);
  strip.name = 'stair-riser-lights';
  stairs.add(strip);
  return stairs;
}

export function balconyGarden(vip: boolean) {
  const p = new ColoredParts();
  const bronze = 0x543827;
  p.box(WALNUT, 12.25, 0.2, 0.12, 0, 0.02, -1.075);
  if (vip) {
    p.box(WALNUT, 12.2, 0.09, 0.09, 0, 1.03, -1.22);
    p.box(BRASS, 12.1, 0.032, 0.06, 0, 0.955, -1.22);
    p.box(bronze, 12.1, 0.055, 0.06, 0, 0.27, -1.22);
    for (let i = -14; i <= 14; i++) {
      p.box(bronze, 0.032, 0.72, 0.04, i * 0.4, 0.62, -1.22);
    }
  }
  for (const x of [-4, 0, 4]) {
    if (vip) {
      for (const side of [-1, 1]) for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        p.add(new THREE.PlaneGeometry(0.032, 0.285).rotateZ(dx * dy * 0.46),
          BRASS, x + side * 1.2 + dx * 0.063, 0.61 + dy * 0.125, -1.187);
      }
    }
    // Sisakan tengah pagar untuk plang, termasuk saat dilihat dari bawah.
    if (x === 0) continue;
    p.box(vip ? IVORY : 0xb46137, 0.96, 0.21, 0.27, x, 0.62, -1.07);
    p.box(vip ? BRASS : 0xdd8551, 1.01, 0.048, 0.3, x, 0.735, -1.07);
    for (let i = -2; i <= 2; i++) {
      const leaf = new THREE.SphereGeometry(1, 4, 2).scale(0.18, 0.14, 0.16);
      p.add(leaf, i % 2 ? 0x70953a : 0x94b452, x + 0.17 * i, 0.8, -1.06);
      if (vip && i % 2) {
        for (let j = 0; j < 3; j++) {
          p.add(new THREE.SphereGeometry(1, 4, 2).scale(0.08, 0.115, 0.045).rotateZ(i * 0.3),
            j % 2 ? 0x759735 : 0x93b849, x + i * 0.22, 0.73 - j * 0.135, -0.9);
        }
      } else if (!vip) {
        p.add(new THREE.SphereGeometry(0.075, 5, 3), x < 0 ? 0xffac63 : 0xf67b59,
          x + i * 0.17, 0.905 - Math.abs(i) * 0.02, -0.99);
      }
    }
  }
  return finish(p, vip ? 'vip-bronze-balcony' : 'flower-balcony');
}

// Front-facing grooves give the flat roof depth without dozens of separate meshes.
export function walnutCanopy() {
  const p = new ColoredParts();
  p.box(WALNUT, 13.8, 0.44, 0.11, 0, 3.49, -0.65);
  for (let i = -57; i <= 57; i++) {
    p.add(new THREE.PlaneGeometry(0.035, 0.38), 0x50291a, i * 0.119, 3.49, -0.59);
  }
  p.box(BRASS, 13.86, 0.043, 0.14, 0, 3.27, -0.64);
  p.box(0x542b1d, 13.92, 0.075, 0.19, 0, 3.73, -0.65);
  return finish(p, 'walnut-canopy');
}
