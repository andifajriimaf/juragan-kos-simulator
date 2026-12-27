import * as THREE from 'three';
import type { SeasonId } from '../game/core/seasons.ts';

type Spot = readonly [x: number, z: number, scale: number];
const layers = [
  [-1.15, 2.43, 0.12, 1.08, 0.6], [1.05, 2.76, -0.2, 1.17, 0.61],
  [0, 2.84, 0.42, 1.32, 0.65], [-0.9, 3.23, -0.23, 1.12, 0.58],
  [0.68, 3.49, 0.04, 1.33, 0.58], [-0.31, 3.94, 0, 1.31, 0.55],
] as const;
const palette = {
  spring: [0x72b948, 0xaad855, 0xcfea79],
  summer: [0x388c4b, 0x65b249, 0x9acf52],
  autumn: [0xc44121, 0xf8761c, 0xffb024],
  winter: [0xbad5e3, 0xe2f5ff, 0xf7fcff],
};

// Satu tajuk pipih berlekuk, 24 segitiga. Dipakai juga untuk semak belakang rumah.
function makeLayer() {
  const p = [0, -0.48, 0, -0.14, 1, 0.04];
  const index: number[] = [];
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const radius = i % 2 ? 0.86 : 1.08;
    p.push(radius * Math.cos(angle), 0.12 * Math.sin(3 * angle), radius * Math.sin(angle));
    const next = 2 + (i + 1) % 12;
    index.push(0, i + 2, next, 1, next, i + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export class DistantCrowns extends THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  private readonly bases: THREE.Matrix4[] = [];
  private readonly work = new THREE.Matrix4();
  private readonly tint = new THREE.Color();

  constructor(count: number) {
    super(makeLayer(), new THREE.MeshStandardMaterial({ roughness: 0.93 }), count);
    this.name = 'distant-tree-crowns-instanced';
    this.userData.noOcclusion = true;
  }

  addLayer(matrix: THREE.Matrix4) {
    this.bases.push(matrix.clone());
  }

  setSeason(season: SeasonId, rain: boolean) {
    const winter = season === 'winter';
    for (let i = 0; i < this.count; i++) {
      const band = Math.floor((i % layers.length) / 2);
      this.tint.setHex(palette[season][band]).multiplyScalar(rain ? 0.74 : 1);
      this.setColorAt(i, this.tint);
      this.work.copy(this.bases[i]);
      if (winter) this.work.scale(snowScale);
      this.setMatrixAt(i, this.work);
    }
    if (this.instanceColor) this.instanceColor.needsUpdate = true;
    this.instanceMatrix.needsUpdate = true;
    this.boundingSphere = null;
  }
}
const snowScale = new THREE.Vector3(0.72, 0.46, 0.72);

/** Dua draw call per baris pohon, tanpa tekstur atau animasi per pohon. */
export function buildDistantCozyTrees(scene: THREE.Scene, spots: readonly Spot[], shrubs = false) {
  const bark = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.22, 1, 5, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x895032, roughness: 0.94 }), spots.length * 3);
  bark.name = 'distant-tree-trunks-instanced';
  bark.userData.noOcclusion = true;
  const crowns = new DistantCrowns(spots.length * (layers.length + (shrubs ? 3 : 0)));
  const t = new THREE.Object3D();
  let branch = 0;
  for (const [x, z, s] of spots) {
    for (const side of [0, -1, 1]) {
      t.position.set(x + side * 0.63 * s, (side ? 2.01 + side * 0.12 : 1.84) * s, z);
      t.rotation.set(0, 0, -side * 0.81);
      const w = side ? 0.62 * s : s;
      t.scale.set(w, (side ? 1.86 : 3.68) * s, w);
      t.updateMatrix();
      bark.setMatrixAt(branch++, t.matrix);
    }
    for (const [dx, y, dz, radius, h] of layers) {
      t.position.set(x + dx * s, y * s, z + dz * s);
      t.rotation.set(0, x + y, -dx * 0.12);
      t.scale.set(radius * s, h * s, radius * s);
      t.updateMatrix();
      crowns.addLayer(t.matrix);
    }
  }
  if (shrubs) for (const [x, z] of spots) {
    for (let k = 0; k < 3; k++) {
      t.position.set(x + k * 0.9, 0.4 + k * 0.08, z - 2);
      t.scale.set(0.94, 0.88, 0.94);
      t.rotation.set(0, k, 0);
      t.updateMatrix();
      crowns.addLayer(t.matrix);
    }
  }
  crowns.setSeason('spring', false);
  scene.add(bark, crowns);
}
