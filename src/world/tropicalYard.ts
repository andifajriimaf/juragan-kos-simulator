import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';

const teak = 0xbb642b, honey = 0xe09042, bark = 0x673619, iron = 0x21483b;
const clay = 0xc75932, cream = 0xffd392, gold = 0xffba46;
const worn = new Map([
  [teak, 0x795746], [honey, 0x99765b], [bark, 0x493832], [iron, 0x503e32],
  [clay, 0x805039], [cream, 0xb89d72], [gold, 0x996032], [0xc32c1c, 0x91462d],
  [0x54862c, 0x827333], [0x92be38, 0xb49545], [0x38713b, 0x635931],
]);

// One mesh per visibility group. Keep the same GPU buffers across paint changes.
export class YardPalette {
  readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  readonly glow = new THREE.MeshStandardMaterial({ color: 0xffdf94, emissive: 0xffac37 });
  private readonly buffers: { attribute: THREE.BufferAttribute; fresh: Float32Array; aged: Float32Array }[] = [];
  private painted?: boolean;

  finish(parts: ColoredParts) {
    const geometry = parts.finish();
    const attribute = geometry.getAttribute('color') as THREE.BufferAttribute;
    const fresh = new Float32Array(attribute.array);
    const aged = fresh.slice();
    const tint = new THREE.Color();
    for (let i = 0; i < fresh.length; i += 3) {
      const old = worn.get(tint.fromArray(fresh, i).getHex());
      if (old !== undefined) tint.setHex(old).toArray(aged, i);
    }
    this.buffers.push({ attribute, fresh, aged });
    return new THREE.Mesh(geometry, this.material);
  }

  sync(painted: boolean) {
    if (this.painted === painted) return;
    this.painted = painted;
    this.glow.emissiveIntensity = painted ? 0.85 : 0.06;
    this.glow.color.setHex(painted ? 0xffdf94 : 0x958366);
    for (const { attribute, fresh, aged } of this.buffers) {
      attribute.array.set(painted ? fresh : aged);
      attribute.needsUpdate = true;
    }
  }
}

export function buildTeakBench(palette: YardPalette) {
  const p = new ColoredParts();
  for (const z of [-0.18, -0.06, 0.06, 0.18]) p.box(teak, 1.86, 0.045, 0.1, 0, 0.45, z);
  for (let i = 0; i < 3; i++) {
    const y = 0.62 + i * 0.125, z = -0.24 - i * 0.025;
    p.add(new THREE.BoxGeometry(1.86, 0.105, 0.04).rotateX(-0.18), i === 2 ? honey : teak, 0, y, z);
    for (const x of [-0.76, 0.76]) p.add(new THREE.PlaneGeometry(0.03, 0.03), gold, x, y, z + 0.023);
  }
  for (const x of [-0.76, 0.76]) {
    for (const z of [-0.2, 0.2]) p.box(iron, 0.065, 0.64, 0.065, x, 0.32, z);
    p.box(iron, 0.065, 0.06, 0.48, x, 0.41, 0);
    p.box(iron, 0.075, 0.05, 0.48, x, 0.63, 0);
    p.add(new THREE.BoxGeometry(0.06, 0.54, 0.045).rotateX(-0.18), iron, x, 0.7, -0.29);
  }
  const mesh = palette.finish(p);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function buildMailbox(palette: YardPalette) {
  const p = new ColoredParts();
  p.box(0xc32c1c, 0.31, 0.32, 0.14, 0, 0, 0.02);
  p.box(0xc32c1c, 0.35, 0.04, 0.18, 0, 0.17, 0.03);
  p.add(new THREE.PlaneGeometry(0.23, 0.028), bark, 0, 0.094, 0.092);
  p.add(new THREE.PlaneGeometry(0.15, 0.09), cream, 0, -0.044, 0.092);
  for (const side of [-1, 1]) {
    p.add(new THREE.PlaneGeometry(0.09, 0.012).rotateZ(side * 0.59), clay, side * 0.037, -0.026, 0.094);
  }
  p.box(gold, 0.02, 0.18, 0.02, 0.175, 0.13, 0.074);
  p.box(gold, 0.072, 0.05, 0.02, 0.22, 0.195, 0.074);
  return palette.finish(p);
}

export function buildTropicalPot(palette: YardPalette) {
  const p = new ColoredParts();
  p.add(new THREE.CylinderGeometry(0.235, 0.16, 0.29, 8, 1, true), clay, 0, 0.145, 0);
  p.add(new THREE.CylinderGeometry(0.24, 0.235, 0.035, 8, 1, true), cream, 0, 0.3075, 0);
  p.add(new THREE.CylinderGeometry(0.22, 0.24, 0.055, 8), clay, 0, 0.3525, 0);
  for (let i = 0; i < 7; i++) {
    // Folded leaves, two faces per side, with a peaked midrib.
    const h = i % 2 ? 0.42 : 0.28;
    const leaf = new THREE.BufferGeometry();
    leaf.setAttribute('position', new THREE.Float32BufferAttribute([
      0,0,0, -0.115,h,0.18, 0,h+0.055,0.17, 0.115,h,0.18, 0,h-0.06,0.36,
    ], 3));
    leaf.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(10), 2));
    leaf.setIndex([0,1,2, 0,2,3, 1,4,2, 2,4,3]);
    leaf.computeVertexNormals();
    leaf.rotateY(i * 2.4);
    const underside = leaf.clone();
    underside.setIndex([2,1,0, 3,2,0, 2,4,1, 3,4,2]);
    underside.computeVertexNormals();
    const color = [0x54862c, 0x92be38, 0x38713b][i % 3];
    p.add(leaf, color, 0, 0.37, 0);
    p.add(underside, color, 0, 0.37, 0);
  }
  return palette.finish(p);
}

export function buildSideTrim(palette: YardPalette) {
  const p = new ColoredParts();
  p.box(teak, 0.42, 0.09, 13.84, 0, 0.67, 0);
  p.box(clay, 0.36, 0.22, 13.74, 0, -0.51, 0);
  const paintedEnd = p.indexCount;
  p.box(0xc27c3e, 0.35, 0.055, 13.7, 0, 0.27, 0);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 43; i++) {
      p.add(new THREE.PlaneGeometry(0.14, 0.34).rotateY(side * Math.PI / 2),
        0xbb733c, side * 0.164, 0.46, i * 0.315 - 6.61);
    }
  }
  const trim = palette.finish(p);
  return { trim, paintedEnd };
}

export function buildGateTrim(scene: THREE.Object3D, palette: YardPalette) {
  const p = new ColoredParts();
  for (const side of [-1, 1]) {
    const x = side * 1.65;
    p.box(clay, 0.57, 0.43, 0.57, x, 0.215, 5.9);
    p.box(bark, 0.61, 0.09, 0.62, x, 2.14, 5.9);
    p.box(honey, 0.55, 0.065, 0.55, x, 2.06, 5.9);
    p.box(iron, 0.23, 0.045, 0.2, x, 1.635, 6.23);
    p.box(iron, 0.27, 0.045, 0.23, x, 1.89, 6.23);
    p.add(new THREE.CylinderGeometry(0.05, 0.18, 0.1, 4).rotateY(Math.PI / 4), bark, x, 1.96, 6.23);
    for (const dx of [-0.093, 0.093]) p.box(iron, 0.02, 0.23, 0.02, x + dx, 1.76, 6.31);
    // Flat slats on both faces of the front wall, no individual draw calls.
    for (const dir of [-1, 1]) {
      const angle = dir < 0 ? Math.PI : 0;
      p.add(new THREE.PlaneGeometry(6.02, 0.3).rotateY(angle), bark, side * 4.92, 0.87, 5.9 + dir * 0.153);
      for (let i = 0; i < 32; i++) {
        p.add(new THREE.PlaneGeometry(0.12, 0.29).rotateY(angle), i % 3 ? teak : honey,
          side * (2 + i * 0.188), 0.87, 5.9 + dir * 0.16);
      }
    }
    p.box(teak, 6.46, 0.09, 0.4, side * 4.8, 1.195, 5.9);
    p.box(clay, 6.36, 0.22, 0.36, side * 4.8, 0.11, 5.9);
    p.box(teak, 3.72, 0.09, 0.2, 0, 2.68 + side * 0.5, 5.9);
    p.box(teak, 0.08, 1.05, 0.2, side * 1.83, 2.68, 5.9);
  }
  scene.add(palette.finish(p));
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.22, 0.16), palette.glow, 2);
  lamps.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-1.65, 1.76, 6.23));
  lamps.setMatrixAt(1, new THREE.Matrix4().makeTranslation(1.65, 1.76, 6.23));
  scene.add(lamps);
}
