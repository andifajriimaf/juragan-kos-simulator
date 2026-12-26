import * as THREE from 'three';

export type HomeStyle = 'peach' | 'juragan' | 'sage';

/** Dekorasi statis per rumah, satu draw call per jenis geometri. */
class TrimBatch {
  private readonly transform = new THREE.Object3D();
  blocks: THREE.Matrix4[][] = [[], []];
  tint: THREE.Color[][] = [[], []];
  add(c: number, x: number, y: number, z: number, w: number, h: number, d: number, rz = 0, round: 0 | 1 = 0, ry = 0) {
    const t = this.transform;
    t.position.set(x, y, z);
    t.scale.set(w, h, d);
    t.rotation.set(0, ry, rz);
    t.updateMatrix();
    this.blocks[round].push(t.matrix.clone());
    this.tint[round].push(new THREE.Color(c));
  }
  finish(parent: THREE.Object3D) {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    this.blocks.forEach((list, k) => {
      if (!list.length) return;
      const geometry = k ? new THREE.IcosahedronGeometry(1, 0) : new THREE.BoxGeometry();
      if (k) geometry.setAttribute('normal', geometry.getAttribute('position').clone());
      const m = new THREE.InstancedMesh(geometry, mat, list.length);
      list.forEach((matrix, i) => {
        m.setMatrixAt(i, matrix);
        m.setColorAt(i, this.tint[k][i]);
      });
      m.receiveShadow = true;
      m.castShadow = !k;
      parent.add(m);
    });
  }
}
const wood = 0x75442f,
  honey = 0xc28a52,
  cream = 0xffebc6;
const palette = [
  [0x55837d, 0xff8869, 0xffde67, 0xa45339],
  [0x3c736b, 0xff6f89, 0xffd778, 0xc57549],
  [0x924e35, 0xe8759b, 0xffefd7, 0xa45339],
];
const variant = { peach: 0, juragan: 1, sage: 2 } as const;
// Setiap bidang memakai UV sendiri agar baris genteng sejajar tepi atap.
export function buildNeighborRoof(w: number, d: number, style: HomeStyle, roofMat: THREE.Material) {
  const i = variant[style];
  const a = w / 2 + 0.43,
    b = d / 2 + 0.4,
    r = [0.42, 1.47, 2.55][i],
    h = [2.1, 2.35, 1.69][i],
    clay = palette[i][3];
  const pos: number[] = [],
    uv: number[] = [];
  const trim = new TrimBatch();
  trim.add(clay, 0, h + 0.05, 0, r * 2 + 0.37, 0.17, 0.24);
  for (const s of [-1, 1]) {
    function v(x: number, y: number, z: number, u: number, v: number) {
      pos.push(s * x, y, s * z);
      uv.push(u / 9, v / 4.5);
    }
    v(-a, 0, b, -a, 0);
    v(a, 0, b, a, 0);
    v(r, h, 0, r, b);
    v(-a, 0, b, -a, 0);
    v(r, h, 0, r, b);
    v(-r, h, 0, -r, b);
    v(a, 0, b, -b, 0);
    v(a, 0, -b, b, 0);
    v(r, h, 0, 0, a - r);
    trim.add(wood, 0, -0.09, s * (b - 0.085), a * 2, 0.18, 0.17);
    trim.add(honey, 0, -0.045, s * b, a * 2, 0.075, 0.05);
    trim.add(wood, s * (a - 0.06), -0.09, 0, 0.12, 0.18, b * 2);
    for (const side of [-1, 1]) {
      const t = new THREE.Object3D();
      t.position.set(s * (a + r) * 0.5, h * 0.5 + 0.028, side * b * 0.5);
      t.scale.set(0.17, 0.15, Math.hypot(a - r, b, h) + 0.1);
      t.lookAt(s * a, 0.028, side * b);
      t.updateMatrix();
      trim.blocks[0].push(t.matrix);
      trim.tint[0].push(new THREE.Color(clay));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const roof = new THREE.Mesh(geo, roofMat);
  roof.name = 'simsRoof';
  roof.castShadow = true;
  trim.finish(roof);
  return roof;
}
// Koordinat lokal rumah: +Z menghadap jalan, f = batas tembok depan.
export function buildNeighborPorch(g: THREE.Group, w: number, f: number, style: HomeStyle, lamp: THREE.Material) {
  const i = variant[style];
  const t = new TrimBatch(),
    [accent, pink, gold, clay] = palette[i],
    edge = w * 0.38;
  function shrub(x: number, y: number, z: number, r: number, bloom = true) {
    for (let j = 0; j < 5; j++) {
      const a = j * 2.4;
      t.add(
        [0x397344, 0x63984b, 0x8bb24d][j % 3],
        x + Math.cos(a) * r * 0.42,
        y + r * (j % 3) * 0.11,
        z + Math.sin(a) * r * 0.35,
        0.58 * r,
        0.63 * r,
        0.54 * r,
        Math.cos(a) * 0.82,
        1,
        a,
      );
      if (bloom && j < 4)
        t.add(
          j % 2 ? pink : gold,
          x + Math.cos(a) * r * 0.56,
          y + r * (0.56 + 0.15 * Math.sin(a)),
          z + r * (0.33 + 0.38 * Math.sin(a)),
          r * 0.21,
          r * 0.19,
          r * 0.2,
          0,
          1,
        );
    }
  }
  // Dua sisi pagar menyisakan ruang untuk gerbang selebar 1,6 m.
  for (const s of [-1, 1]) {
    const x = s * edge,
      z = f + 2.05;
    t.add(honey, x, 2.45, f + 1.15, 0.34, 0.15, 0.34);
    t.add(wood, x - s * 0.26, 2.36, f + 1.15, 0.12, 0.72, 0.13, -s * 0.74);
    t.add(cream, x, 0.62, f + 1.15, 0.31, 0.09, 0.31);
    t.add(accent, x, 0.44, f + 1.15, 0.36, 0.3, 0.36);
    for (const y of [0.23, 0.51]) t.add(wood, s * (w * 0.25 + 0.5), y, z - 0.065, w * 0.5 - 1, 0.09, 0.105);
    for (let k = 0; k < 10; k++) {
      const px = s * (1.11 + ((w * 0.5 - 1.21) * k) / 9),
        height = 0.65 + 0.12 * Math.cos((k * Math.PI * 2) / 9);
      const c = style === 'juragan' ? cream : style === 'peach' ? honey : 0xe6c799;
      t.add(c, px, height * 0.5, z + 0.01, 0.145, height, 0.08);
      t.add(c, px, height, z + 0.01, 0.102, 0.102, 0.08, Math.PI / 4);
    }
    t.add(wood, s * 0.95, 0.52, z, 0.25, 1.04, 0.25);
    t.add(honey, s * 0.95, 1.04, z, 0.285, 0.09, 0.285);
    for (let k = 0; k < 5; k++)
      shrub(
        s * (1.28 + (k * (w * 0.5 - 1.72)) / 4),
        0.53 + 0.08 * Math.cos(k * 4),
        f + 1.65,
        0.39 + 0.07 * Math.cos(2 * k + i),
      );
    shrub(s * (w * 0.5 - 0.46), 0.53, f + 0.73, 0.52);
    shrub(s * (w * 0.5 - 0.46), 0.92, f + 0.54, 0.43, false);
    for (const wx of [-w * 0.32, w * 0.22]) {
      t.add(accent, wx + s * 0.79, 1.65, f + 0.068, 0.3, 1.22, 0.09);
      for (let k = 0; k < 6; k++) t.add(0x503525, wx + s * 0.79, 1.25 + k * 0.16, f + 0.117, 0.235, 0.027, 0.018);
      t.add(cream, wx + s * 0.445, 1.65, f + 0.1, 0.15, 1.07, 0.015);
    }
  }
  t.add(wood, 0, 2.61, f + 1.35, w * 0.9, 0.15, 0.14);
  t.add(honey, 0, 2.67, f + 1.46, w * 0.93, 0.085, 0.09);
  for (const y of [0.87, 1.71]) t.add(0xb4784e, -0.35, y, f + 0.116, 0.71, 0.63, 0.036);
  // Bangku dan pot berada di luar lintasan ke pintu.
  const seat = style === 'peach' ? -1.87 : 1.39;
  for (const s of [-1, 1]) {
    t.add(wood, seat + s * 0.55, 0.46, f + 0.56, 0.09, 0.46, 0.42);
    t.add(wood, seat + s * 0.55, 0.76, f + 0.34, 0.08, 0.67, 0.09);
  }
  for (const y of [0.84, 1.01]) t.add(honey, seat, y, f + 0.35, 1.42, 0.12, 0.07);
  t.add(honey, seat, 0.68, f + 0.55, 1.49, 0.09, 0.51);
  t.add(accent, seat, 0.765, f + 0.56, 1.3, 0.1, 0.43);
  t.add(style === 'juragan' ? 0xe39a53 : 0xe88666, seat + 0.39, 0.95, f + 0.51, 0.33, 0.32, 0.16, -0.14);
  const pot = style === 'peach' ? 1.55 : -2.02;
  t.add(clay, pot, 0.48, f + 0.57, 0.51, 0.46, 0.5);
  t.add(0xe59464, pot, 0.69, f + 0.57, 0.57, 0.1, 0.56);
  shrub(pot, 0.95, f + 0.57, 0.49);
  for (const x of style === 'juragan' ? [-2, 2] : [style === 'peach' ? 1.92 : -2]) {
    for (const s of [-1, 1]) t.add(wood, x + s * 0.09, 2.29, f + 1.32, 0.025, 0.57, 0.024, s * 0.34);
    t.add(clay, x, 1.98, f + 1.32, 0.41, 0.24, 0.36);
    shrub(x, 2.13, f + 1.32, 0.31);
    for (let k = 0; k < 4; k++)
      t.add(0x77a54d, x + 0.15 * Math.cos(k * 3), 2 - k * 0.1, f + 1.5, 0.085, 0.11, 0.074, 0.4, 1);
  }
  // Berbagi material dengan lampu teras yang mengikuti waktu dan cuaca.
  const lights = style === 'juragan' ? [-0.88, 0.88] : [-0.35];
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), lamp, lights.length);
  lights.forEach((x, j) => {
    t.add(wood, x, 2.47, f + 1.3, 0.055, 0.23, 0.055);
    t.add(wood, x, 2.38, f + 1.3, 0.32, 0.06, 0.32);
    t.add(honey, x, 2.04, f + 1.3, 0.21, 0.055, 0.21);
    bulbs.setMatrixAt(j, new THREE.Matrix4().makeScale(0.154, 0.196, 0.154).setPosition(x, 2.215, f + 1.3));
  });
  g.add(bulbs);
  if (style === 'juragan') {
    for (const s of [-1, 1]) {
      t.add(wood, s * 0.8, 3.21, f + 1.48, 2.02, 0.22, 0.24, -s * 0.54);
      t.add(clay, s * 0.8, 3.34, f + 0.94, 2.06, 0.13, 1.39, -s * 0.54);
      t.add(cream, s * 0.8, 3.26, f + 1.61, 2.06, 0.062, 0.045, -s * 0.54);
      for (let k = 1; k <= 5; k++) {
        const h = 0.9 - k * 0.155;
        t.add(accent, s * k * 0.25, 2.72 + h * 0.5, f + 1.39, 0.24, h, 0.11);
      }
    }
    t.add(honey, 0, 3.16, f + 1.45, 0.23, 0.96, 0.14);
    t.add(honey, 0, 2.79, f + 1.51, 3.22, 0.13, 0.15);
    t.add(cream, 0, 3.11, f + 1.55, 0.3, 0.3, 0.09, Math.PI / 4);
    t.add(accent, 0, 3.11, f + 1.61, 0.17, 0.17, 0.05, Math.PI / 4);
  }
  t.add(0xd09862, -0.35, 0.254, f + 0.52, 1.13, 0.025, 0.55);
  for (let k = 0; k < 4; k++) t.add(accent, -0.35, 0.271, f + 0.34 + k * 0.115, 1.06, 0.012, 0.04);
  t.finish(g);
}
// Latar dekoratif di belakang rumah, tanpa collider atau update per frame.
export function buildNeighborGrove(scene: THREE.Scene, houseZ: number) {
  const t = new TrimBatch();
  for (let i = 0; i < 21; i++) {
    // Mundurkan pepohonan di tepi agar tidak memasuki dua kavling ekspansi.
    const x = -26 + i * 2.62,
      z = houseZ + 9.65 + Math.sin(i * 2.7) * 2.6 + (Math.abs(x) > 14 ? 5 : 0),
      s = 1.04 + 0.39 * (1 + Math.sin(i * 5.2));
    t.add(0x795539, x, 1.42 * s, z, 0.36 * s, 2.84 * s, 0.36 * s);
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4,
        r = k > 5 ? 0.55 : 1;
      t.add(
        [0x285d4b, 0x35765a, 0x528c52, 0x77a850][Math.floor(k / 2.5)],
        x + s * r * Math.cos(a),
        (2.12 + 0.197 * k) * s,
        z + s * r * Math.sin(a),
        1.24 * s,
        1.08 * s,
        1.22 * s,
        Math.sin(i + k),
        1,
        a,
      );
    }
    for (let k = 0; k < 3; k++)
      t.add(k === 2 ? 0x679b54 : 0x347454, x + k * 0.9, 0.85 + k * 0.16, z - 2, 1.6, 1.25, 1.8, 0.3 * k, 1);
  }
  t.finish(scene);
}
