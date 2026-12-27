import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const honey = 0xd99552;
const oak = 0xb66d39;
const ivory = 0xfff1d4;
const mint = 0xa8cba3;
const sage = 0x719c82;

// Bake the palette into the vertices once. All rooms share the same buffers.
class Parts {
  private pieces: THREE.BufferGeometry[] = [];

  add(shape: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
    const tint = new THREE.Color(color);
    const colors = new THREE.BufferAttribute(new Float32Array(shape.getAttribute('position').count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    shape.setAttribute('color', colors);
    shape.translate(x, y, z);
    this.pieces.push(shape);
  }

  box(color: number, w: number, h: number, d: number, x: number, y: number, z: number) {
    this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z);
  }

  finish() {
    const result = mergeGeometries(this.pieces);
    for (const piece of this.pieces) piece.dispose();
    if (!result) throw new Error('Incompatible tenant geometry');
    return result;
  }
}

function frame(premium: boolean) {
  const p = new Parts();
  const w = premium ? 1.65 : 1.48;
  const y = premium ? 0.62 : 0.49;
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) p.box(oak, 0.1, 0.19, 0.1, x * (w / 2 - 0.09), 0.095, z * 0.86);
    if (premium) p.box(ivory, 0.15, 0.55, 0.045, x * 0.69, 0.81, -0.867);
  }
  p.box(oak, w, 0.16, 1.94, 0, 0.24, 0.04);
  p.box(honey, w, premium ? 1.04 : 0.82, 0.08, 0, premium ? 0.61 : 0.5, -0.923);
  p.box(ivory, w - 0.04, y - 0.32, 1.88, 0, (y + 0.32) / 2, 0.04);
  for (const x of premium ? [-0.36, 0.36] : [0]) {
    p.add(new THREE.SphereGeometry(1, 8, 5).scale(premium ? 0.35 : 0.46, 0.105, 0.23)
      .rotateX(0.17), ivory, x, y + 0.08, -0.64);
  }
  p.box(ivory, w - 0.018, 0.122, 0.29, 0, y + 0.046, 0.62);
  p.box(premium ? 0xbd7944 : 0xd77c54, w - 0.014, 0.125, 0.15, 0, y + 0.046, 0.62);
  return p.finish();
}

function fanStand() {
  const p = new Parts();
  p.add(new THREE.CylinderGeometry(0.22, 0.26, 0.075, 12), mint, 0, 0.038, 0);
  p.add(new THREE.CylinderGeometry(0.032, 0.05, 0.95, 8), sage, 0, 0.54, 0);
  p.add(new THREE.CylinderGeometry(0.095, 0.081, 0.2, 8).rotateX(Math.PI / 2), sage, 0, 1.04, 0);
  p.add(new THREE.TorusGeometry(0.284, 0.026, 5, 18), mint, 0, 1.04, 0.135);
  for (let i = 0; i < 7; i++) {
    p.add(new THREE.BoxGeometry(0.55, 0.009, 0.01).rotateZ(i * Math.PI / 7), mint, 0, 1.04, 0.169);
  }
  p.add(new THREE.CylinderGeometry(0.063, 0.06, 0.04, 10).rotateX(Math.PI / 2), sage, 0, 1.04, 0.18);
  return p.finish();
}

function blades() {
  const p = new Parts();
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.CylinderGeometry(1, 1, 0.018, 8).scale(0.074, 1, 0.13);
    p.add(blade.rotateX(Math.PI / 2).translate(0, 0.129, 0).rotateZ(i * 2 * Math.PI / 3), ivory, 0, 0, 0);
  }
  return p.finish();
}

function chair() {
  const p = new Parts();
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    p.add(new THREE.BoxGeometry(0.045, 0.45, 0.045).rotateZ(-0.14 * x).rotateX(0.14 * z),
      honey, 0.165 * x, 0.22, 0.165 * z);
  }
  p.box(sage, 0.45, 0.065, 0.44, 0, 0.45, 0);
  p.add(new THREE.BoxGeometry(0.45, 0.43, 0.055).rotateX(-0.14), sage, 0, 0.66, -0.21);
  return p.finish();
}

function aircon() {
  const p = new Parts();
  p.box(0xf5e8d0, 1.12, 0.32, 0.21, 0, 0, 0.028);
  p.box(0xfff6e4, 1.1, 0.245, 0.04, 0, 0.024, 0.14);
  p.box(0x435651, 0.98, 0.045, 0.03, 0, -0.125, 0.134);
  p.box(sage, 0.04, 0.012, 0.006, 0.45, -0.06, 0.16);
  return p.finish();
}

// Four inward-facing panels, with an opening for the bathroom door.
function wallBand(depth: number) {
  const p = new Parts();
  const green = 0xa8b487;
  for (const side of [-1, 1]) {
    p.add(new THREE.PlaneGeometry(depth - 0.1, 0.94).rotateY(-side * Math.PI / 2),
      green, side * 1.824, 0.66, depth / 2 + 0.04);
  }
  p.add(new THREE.PlaneGeometry(1.63, 0.94), green, -1.009, 0.66, 0.083);
  p.add(new THREE.PlaneGeometry(0.91, 0.94), green, 1.369, 0.66, 0.083);
  return p.finish();
}

// One kit per world. Meshes are attached to the scene for normal world disposal.
export class CozyTenantKit {
  private readonly paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 });
  private readonly panels = new Map<number, THREE.BufferGeometry>();
  private readonly frames = [frame(false), frame(true)];
  private readonly duvet = new THREE.BoxGeometry(1, 0.11, 1.48);
  private readonly stand = fanStand();
  private readonly rotor = blades();
  private readonly seat = chair();
  private readonly ac = aircon();

  trim(parent: THREE.Object3D, cx: number, baseY: number, divZ: number) {
    const depth = -3.5 - divZ;
    const geometry = this.panels.get(depth) ?? wallBand(depth);
    this.panels.set(depth, geometry);
    const band = new THREE.Mesh(geometry, this.paint);
    band.position.set(cx, baseY, divZ);
    parent.add(band);
  }

  bed(root: THREE.Group, premium: boolean, fabric: THREE.Material) {
    root.add(new THREE.Mesh(this.frames[premium ? 1 : 0], this.paint));
    const cover = new THREE.Mesh(this.duvet, fabric);
    cover.scale.x = premium ? 1.62 : 1.45;
    cover.position.set(0, premium ? 0.667 : 0.537, 0.24);
    root.add(cover);
  }

  fan(root: THREE.Group) {
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.04, 0.13);
    pivot.add(new THREE.Mesh(this.rotor, this.paint));
    root.add(new THREE.Mesh(this.stand, this.paint), pivot);
    return pivot;
  }

  chair(root: THREE.Group) {
    root.add(new THREE.Mesh(this.seat, this.paint));
  }

  aircon(root: THREE.Group) {
    root.add(new THREE.Mesh(this.ac, this.paint));
  }
}
