// Perlengkapan bersama interior Rumah Juragan: palet material (kayu, kain, logam,
// keramik) + helper pembuat mesh sederhana. Semua material dibuat sekali lalu dibagi
// ke seluruh perabot supaya hemat memori GPU & konsisten secara visual.

import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as THREE from 'three';
import { getPropTexture } from './propTextures';
import { getRoomSurfaceTexture } from './roomSurfaceTextures';

export interface OwnerRoomMaterials {
  readonly wall: THREE.MeshStandardMaterial;
  readonly wallTrim: THREE.MeshStandardMaterial;
  readonly floor: THREE.MeshStandardMaterial;
  readonly floorTrim: THREE.MeshStandardMaterial;
  readonly glass: THREE.MeshStandardMaterial;
  readonly curtain: THREE.MeshStandardMaterial;
  readonly mirror: THREE.MeshStandardMaterial;
  readonly woodDark: THREE.MeshStandardMaterial;
  readonly woodMid: THREE.MeshStandardMaterial;
  readonly woodLight: THREE.MeshStandardMaterial;
  readonly woodWarm: THREE.MeshStandardMaterial;
  readonly sheet: THREE.MeshStandardMaterial;
  readonly blanket: THREE.MeshStandardMaterial;
  readonly mustard: THREE.MeshStandardMaterial;
  readonly pillow: THREE.MeshStandardMaterial;
  readonly linenBeige: THREE.MeshStandardMaterial;
  readonly fabricGreen: THREE.MeshStandardMaterial;
  readonly fabricRed: THREE.MeshStandardMaterial;
  readonly fabricCream: THREE.MeshStandardMaterial;
  readonly fabricBlue: THREE.MeshStandardMaterial;
  readonly leather: THREE.MeshStandardMaterial;
  readonly metalDark: THREE.MeshStandardMaterial;
  readonly metalSteel: THREE.MeshStandardMaterial;
  readonly brass: THREE.MeshStandardMaterial;
  readonly ceramic: THREE.MeshStandardMaterial;
  readonly ceramicBlue: THREE.MeshStandardMaterial;
  readonly terracotta: THREE.MeshStandardMaterial;
  readonly soil: THREE.MeshStandardMaterial;
  readonly leaf: THREE.MeshStandardMaterial;
  readonly pottedPlant: THREE.MeshStandardMaterial;
  readonly leafDark: THREE.MeshStandardMaterial;
  readonly cardboard: THREE.MeshStandardMaterial;
  readonly dark: THREE.MeshStandardMaterial;
  readonly white: THREE.MeshStandardMaterial;
  readonly lampShade: THREE.MeshStandardMaterial;
  readonly bookCovers: readonly THREE.MeshStandardMaterial[];
}

function std(
  color: number,
  roughness = 0.82,
  metalness = 0,
  map?: THREE.Texture,
  emissive?: number,
  emissiveIntensity?: number
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  if (map) mat.map = map;
  if (emissive !== undefined) {
    mat.emissive = new THREE.Color(emissive);
    mat.emissiveIntensity = emissiveIntensity ?? 1;
  }
  return mat;
}

export function createOwnerRoomMaterials(): OwnerRoomMaterials {
  const woodTex = getPropTexture('wood');
  const linenTex = getPropTexture('linen');
  const steelTex = getPropTexture('brushedSteel');
  const porcelainTex = getPropTexture('porcelain');
  const wallTex = getRoomSurfaceTexture('plaster');
  // Klon tekstur papan kayu dengan ulangan lebih rapat agar papan lantai rumah
  // tidak terlihat terlalu lebar; klon ini ikut dibuang saat material disposes.
  const floorTex = getRoomSurfaceTexture('woodPlank').clone();
  floorTex.repeat.set(2, 4);
  floorTex.userData.shared = false;
  floorTex.needsUpdate = true;

  // Warna buku memoar/koleksi juragan: palet hangat & kalem, bukan pelangi menyala.
  const bookColors = [0x8c3b2e, 0x2f5d50, 0x3f4f7a, 0xb0793a];
  const bookCovers = bookColors.map((color) => std(color, 0.88));

  return {
    wall: std(0xf7e8cd, 0.92, 0, wallTex),
    wallTrim: std(0xd9c3a0, 0.88),
    floor: std(0xd8a36c, 0.86, 0, floorTex),
    floorTrim: std(0x8f5a2f, 0.84),
    glass: std(0xa5d8f3, 0.14, 0.15, undefined, 0x93c5fd, 0.55),
    curtain: std(0xe8b98a, 0.94, 0, linenTex),
    mirror: std(0xe2d4bb, 0.35, 0.18),
    woodDark: std(0x75462e, 0.78, 0, woodTex),
    woodMid: std(0xb47643, 0.78, 0, woodTex),
    woodLight: std(0xe4a765, 0.74, 0, woodTex),
    woodWarm: std(0x8b5a2b, 0.78, 0, woodTex),
    sheet: std(0xf1e3c8, 0.92, 0, linenTex),
    blanket: std(0x517d73, 0.92, 0, linenTex),
    mustard: std(0xe3ad50, 0.92, 0, linenTex),
    pillow: std(0xfffaf0, 0.95, 0, linenTex),
    linenBeige: std(0xd9c2a0, 0.94, 0, linenTex),
    fabricGreen: std(0x94a36e, 0.92, 0, linenTex),
    fabricRed: std(0xc26a47, 0.92, 0, linenTex),
    fabricCream: std(0xf4dfbf, 0.94, 0, linenTex),
    fabricBlue: std(0x81959c, 0.92, 0, linenTex),
    leather: std(0x6b3f2a, 0.7, 0.05),
    metalDark: std(0x475569, 0.42, 0.45, steelTex),
    metalSteel: std(0xaeb8c4, 0.32, 0.65, steelTex),
    brass: std(0xeab662, 0.38, 0.4),
    ceramic: std(0xffffff, 0.22, 0.05, porcelainTex),
    ceramicBlue: std(0x7fb0c4, 0.26, 0.05, porcelainTex),
    terracotta: std(0xb45309, 0.88),
    soil: std(0x3f2d1b, 0.96),
    leaf: std(0x2f7d32, 0.86),
    pottedPlant: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, side: THREE.DoubleSide }),
    leafDark: std(0x1f5d28, 0.86),
    cardboard: std(0xb08968, 0.92),
    dark: std(0x1f2937, 0.72),
    white: std(0xf1f5f9, 0.68),
    lampShade: std(0xfff1cc, 0.5, 0, undefined, 0xffb347, 0.85),
    bookCovers,
  };
}

export function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  cast = true,
  receive = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

export function addCylinder(
  parent: THREE.Object3D,
  rTop: number,
  rBottom: number,
  h: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  radialSegments = 14,
  cast = true,
  receive = true,
  openEnded = false
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBottom, h, radialSegments, 1, openEnded),
    mat
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

export function addSphere(
  parent: THREE.Object3D,
  radius: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  widthSegments = 12,
  heightSegments = 10,
  cast = false,
  receive = false
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, widthSegments, heightSegments), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

export function addTorus(
  parent: THREE.Object3D,
  radius: number,
  tube: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  radialSegments = 8,
  tubularSegments = 16,
  arc = Math.PI * 2,
  cast = false,
  receive = false
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, radialSegments, tubularSegments, arc),
    mat
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

export function addPlane(
  parent: THREE.Object3D,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  cast = false,
  receive = false
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

/** Warna mengikuti level masing-masing perabot, termasuk saat upgrade campuran. */
export function ownerWood(m: OwnerRoomMaterials, tier: number): THREE.Material {
  return tier === 4 ? m.woodDark : tier === 3 ? m.woodMid : m.woodLight;
}

/** One bevel segment with smooth normals. Keep the original size and pivot. */
export function addRoundedBox(
  parent: THREE.Object3D, w: number, h: number, d: number,
  x: number, y: number, z: number, mat: THREE.Material, radius = 0.025, cast = true
): THREE.Mesh {
  const geometry = new RoundedBoxGeometry(w, h, d, 1, Math.min(radius, w * .4, h * .4, d * .4));
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function addCushion(
  parent: THREE.Object3D, w: number, h: number, d: number,
  x: number, y: number, z: number, mat: THREE.Material
): THREE.Mesh {
  // Small leaves and narrow trim keep a flat profile.
  if (d >= 0.06 && w >= 0.15) return addRoundedBox(parent, w, h, d, x, y, z, mat, 0.065, false);
  const a = w / 2, b = h / 2;
  const r = Math.min(a * 0.32, b * 0.32, 0.055);
  const shape = new THREE.Shape();
  shape.moveTo(-a + r, -b);
  shape.lineTo(a - r, -b);
  shape.lineTo(a, -b + r);
  shape.lineTo(a, b - r);
  shape.lineTo(a - r, b);
  shape.lineTo(-a + r, b);
  shape.lineTo(-a, b - r);
  shape.lineTo(-a, -b + r);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  geometry.translate(0, 0, -d / 2);
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
