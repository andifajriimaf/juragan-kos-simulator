import * as THREE from 'three';
import { PARTITIONS, type PartitionKind } from '../game/core/ownerPartitions.ts';

// Satu mesh per sekat supaya bisa dipendekkan sendiri saat menutupi Juragan.
export function buildPartition(kind: PartitionKind) {
  const { width, height, depth } = PARTITIONS[kind];
  const root = new THREE.Group();
  root.userData.ownMaterials = true;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 });
  function panel(w: number, h: number, d: number, x: number, y: number, tint: number) {
    const geom = new THREE.BoxGeometry(w, h, d);
    const color = new THREE.Color(tint);
    const colors = new THREE.BufferAttribute(new Float32Array(geom.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, color.r, color.g, color.b);
    geom.setAttribute('color', colors);
    const mesh = new THREE.Mesh(geom, material);
    mesh.position.set(x, y, 0);
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  const walnut = 0x895436, honey = 0xc28b58;
  panel(width, 0.14, depth, 0, 0.07, walnut);
  panel(width, 0.08, depth, 0, height - 0.04, honey);
  if (kind === 'slats') {
    panel(width, 0.48, 0.14, 0, 0.38, 0x829474);
    panel(width, 0.06, depth, 0, 0.65, walnut);
    for (let i = 0; i < 11; i++) panel(0.07, height - 0.76, 0.12, (i - 5) * 0.145, height / 2 + 0.3, honey);
  } else {
    panel(width, height - 0.22, 0.17, 0, height / 2 + 0.03, kind === 'low' ? 0x98ae90 : 0xffedce);
    panel(width, 0.04, depth, 0, 0.76, honey);
    for (const side of [-1, 1]) panel(0.05, 0.6, 0.19, side * (width / 2 - 0.025), 0.44, walnut);
  }
  return root;
}
