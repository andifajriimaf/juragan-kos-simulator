import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';

// Satu mesh per titik interaksi. Varian berbagi buffer hingga dunia dibongkar.
const BAG_COLORS = [0x403a38, 0x34433e, 0x3d4149];
const piles = new Map<number, THREE.BufferGeometry>();
let material: THREE.MeshStandardMaterial | undefined;

function makePile(style: number): THREE.BufferGeometry {
  const parts = new ColoredParts();
  const bag = new THREE.SphereGeometry(1, 9, 6);
  const pos = bag.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // Kerut deterministik bertemu di jahitan. Dasar pipih, bahu mengerucut ke simpul.
    const fold = 1 + 0.085 * Math.sin(x * 11 + z * 7 + y * 3 + style);
    const width = (1 - 0.25 * y) * fold;
    pos.setXYZ(i, 0.213 * x * width + 0.018 * y, Math.max(0, 0.145 + y * 0.166), 0.194 * z * width);
  }
  parts.add(bag, BAG_COLORS[style], 0, 0, 0);
  parts.add(new THREE.CylinderGeometry(0.04, 0.035, 0.033, 6), 0x282729, 0.018, 0.301, 0);
  for (const side of [-1, 1]) {
    const end = new THREE.CylinderGeometry(0.043, 0.016, 0.07, 5).rotateZ(-side * 0.65);
    parts.add(end, BAG_COLORS[style], 0.018 + side * 0.029, 0.342, 0);
  }

  // Kaleng merah, tepi logam dan lubang tarik tanpa torus.
  const angle = 0.24 + style * 0.36;
  const can = new THREE.CylinderGeometry(0.05, 0.05, 0.139, 8).rotateZ(-Math.PI / 2).rotateY(angle);
  parts.add(can, 0xc9beb0, 0.248, 0.052, 0.113);
  const label = new THREE.CylinderGeometry(0.052, 0.052, 0.116, 8, 1, true);
  parts.add(label.rotateZ(-Math.PI / 2).rotateY(angle), 0xbf492e, 0.248, 0.052, 0.113);
  parts.add(new THREE.CircleGeometry(0.016, 6).rotateY(Math.PI / 2 + angle), 0x564438,
    0.248 + Math.cos(angle) * 0.071, 0.064, 0.113 - Math.sin(angle) * 0.071);

  // Gelas menghadap keluar. Bidang gelap di mulut gelas memberi kesan berongga.
  const tilt = 1.41;
  const cup = new THREE.CylinderGeometry(0.064, 0.043, 0.128, 8);
  parts.add(cup.rotateX(tilt), 0xffebc8, -0.212, 0.056, 0.154);
  const stripe = new THREE.CylinderGeometry(0.058, 0.053, 0.029, 8, 1, true);
  parts.add(stripe.rotateX(tilt), 0xb95836, -0.212, 0.056, 0.154);
  parts.add(new THREE.CircleGeometry(0.055, 8).rotateX(tilt - Math.PI / 2), 0x91603e,
    -0.212, 0.056 + Math.cos(tilt) * 0.065, 0.154 + Math.sin(tilt) * 0.065);

  parts.add(new THREE.BoxGeometry(0.183, 0.008, 0.115).rotateY(-0.28), 0xc58d55, 0.027, 0.006, 0.238);
  parts.add(new THREE.PlaneGeometry(0.066, 0.11).rotateX(-Math.PI / 2).rotateZ(0.38).rotateY(-0.28),
    0xe3ad69, 0.14, 0.02, 0.27);
  for (const side of [-1, 1]) {
    const leaf = new THREE.CircleGeometry(1, 5).scale(0.068, 0.023, 1).rotateX(-Math.PI / 2);
    parts.add(leaf.rotateY(side * 0.6 + style), side > 0 ? 0xbd7829 : 0x96702e, side * 0.269, 0.005, -0.1);
  }
  const geo = parts.finish();
  geo.userData.shared = true;
  return geo;
}

export function buildTrashPileMesh(variant = 0): THREE.Group {
  const style = Math.abs(Math.floor(variant / 3)) % BAG_COLORS.length;
  let geo = piles.get(style);
  if (!geo) {
    geo = makePile(style);
    piles.set(style, geo);
  }
  if (!material) {
    material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 });
    material.userData.shared = true;
  }
  const group = new THREE.Group();
  group.name = 'trash-pile';
  group.rotation.y = (variant * 1.9) % (Math.PI * 2);
  const pile = new THREE.Mesh(geo, material);
  pile.castShadow = true;
  group.add(pile);
  return group;
}

export function disposeTrashPileAssets(): void {
  for (const geo of piles.values()) geo.dispose();
  piles.clear();
  material?.dispose();
  material = undefined;
}
