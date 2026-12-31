import * as THREE from 'three';
import type { WeeklySku } from '../game/core/ownerFurniture.ts';

// Semua bagian sewarna digabung oleh OwnerLayout saat pemasangan.
export function weeklyModel(sku: WeeklySku) {
  const root = new THREE.Group();
  root.userData.ownMaterials = true;
  const mats = new Map<number, THREE.MeshStandardMaterial>();
  const wood = 0x81452b,
    honey = 0xcb8953,
    glow = 0xffcf74;
  function piece(geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
    let mat = mats.get(color);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
      if (color === glow) {
        mat.emissive.setHex(0xffaa42);
        mat.emissiveIntensity = 0.82;
        mat.name = 'owner-lamp';
      }
      mats.set(color, mat);
    }
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  function round(top: number, bottom: number, h: number, y: number, color: number) {
    return piece(new THREE.CylinderGeometry(top, bottom, h, 12), color, 0, y, 0);
  }
  if (sku === 'orchid') {
    round(0.19, 0.13, 0.28, 0.14, 0x6a9780);
    round(0.2, 0.2, 0.035, 0.27, honey);
    round(0.168, 0.168, 0.02, 0.29, wood);
    for (const sign of [-1, 1]) {
      piece(new THREE.CylinderGeometry(0.012, 0.015, 0.57, 6), 0x45683f, sign * 0.07, 0.56, 0).rotation.z =
        -sign * 0.24;
      for (let i = 0; i < 3; i++) {
        const leaf = piece(new THREE.SphereGeometry(1, 8, 5), 0x578151, sign * 0.095, 0.39, i * 0.07 - 0.06);
        leaf.scale.set(0.15, 0.05, 0.052);
        leaf.rotation.z = sign * (0.36 + i * 0.26);
        const x = sign * (0.09 + 0.035 * i),
          y = 0.61 + 0.12 * i;
        for (let j = 0; j < 5; j++) {
          const a = (j * Math.PI * 2) / 5;
          piece(
            new THREE.SphereGeometry(0.051, 7, 5),
            0xc17abc,
            x + Math.sin(a) * 0.055,
            y + Math.cos(a) * 0.055,
            0.025,
          ).scale.z = 0.6;
        }
        piece(new THREE.SphereGeometry(0.029, 6, 4), glow, x, y, 0.06);
      }
    }
  } else if (sku === 'stool') {
    for (const x of [-0.17, 0.17])
      for (const z of [-0.17, 0.17]) piece(new THREE.CylinderGeometry(0.04, 0.03, 0.36, 6), wood, x, 0.18, z);
    round(0.3, 0.27, 0.06, 0.36, honey);
    round(0.29, 0.3, 0.1, 0.44, 0x356963);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      piece(
        new THREE.BoxGeometry(0.065, 0.004, 0.065),
        0xefba65,
        0.19 * Math.sin(a),
        0.49,
        0.19 * Math.cos(a),
      ).rotation.y = a + Math.PI / 4;
    }
  } else {
    const tall = sku === 'rattanLamp',
      base = tall ? 1.12 : 0.09,
      r = tall ? 0.25 : 0.19,
      h = tall ? 0.42 : 0.52;
    round(0.18, 0.21, 0.09, 0.045, wood);
    if (tall) round(0.032, 0.045, 1.06, 0.61, honey);
    round(r * 0.82, r * 0.93, h, base + h / 2, glow);
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      piece(
        new THREE.BoxGeometry(0.025, h, 0.024),
        honey,
        r * 0.95 * Math.sin(a),
        base + h / 2,
        r * 0.95 * Math.cos(a),
      );
    }
    for (const y of [base, base + h]) round(r, r + 0.016, 0.065, y, wood);
    round(0.055, 0.07, 0.075, base + h + 0.055, honey);
  }
  return root;
}
