// Perlengkapan bersama interior Rumah Juragan: palet material (kayu, kain, logam,
// keramik) + helper pembuat mesh sederhana. Semua material dibuat sekali lalu dibagi
// ke seluruh perabot supaya hemat memori GPU & konsisten secara visual.

import * as THREE from 'three';
import { getPropTexture } from './propTextures';
import { getRoomSurfaceTexture } from './roomSurfaceTextures';

export interface OwnerRoomMaterials {
  readonly wall: THREE.MeshStandardMaterial;
  readonly wallTrim: THREE.MeshStandardMaterial;
  readonly floor: THREE.MeshStandardMaterial;
  readonly floorTrim: THREE.MeshStandardMaterial;
  readonly glass: THREE.MeshStandardMaterial;
  readonly glassClear: THREE.MeshStandardMaterial;
  readonly curtain: THREE.MeshStandardMaterial;
  readonly mirror: THREE.MeshStandardMaterial;
  readonly woodDark: THREE.MeshStandardMaterial;
  readonly woodMid: THREE.MeshStandardMaterial;
  readonly woodLight: THREE.MeshStandardMaterial;
  readonly woodWarm: THREE.MeshStandardMaterial;
  readonly sheet: THREE.MeshStandardMaterial;
  readonly blanket: THREE.MeshStandardMaterial;
  readonly blanketDark: THREE.MeshStandardMaterial;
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
  readonly paper: THREE.MeshStandardMaterial;
  readonly paperWhite: THREE.MeshStandardMaterial;
  readonly terracotta: THREE.MeshStandardMaterial;
  readonly soil: THREE.MeshStandardMaterial;
  readonly leaf: THREE.MeshStandardMaterial;
  readonly leafDark: THREE.MeshStandardMaterial;
  readonly cardboard: THREE.MeshStandardMaterial;
  readonly dark: THREE.MeshStandardMaterial;
  readonly white: THREE.MeshStandardMaterial;
  readonly lampShade: THREE.MeshStandardMaterial;
  readonly lampGlow: THREE.MeshStandardMaterial;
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
  const bookColors = [0x8c3b2e, 0x2f5d50, 0x3f4f7a, 0xb0793a, 0x6b3f5e, 0x5b6b3a, 0x7a4a2b, 0x46576b];
  const bookCovers = bookColors.map((color) => std(color, 0.88));

  return {
    wall: std(0xf7e8cd, 0.92, 0, wallTex),
    wallTrim: std(0xd9c3a0, 0.88),
    floor: std(0xd8a36c, 0.86, 0, floorTex),
    floorTrim: std(0x8f5a2f, 0.84),
    glass: std(0xa5d8f3, 0.14, 0.15, undefined, 0x93c5fd, 0.55),
    glassClear: new THREE.MeshStandardMaterial({
      color: 0xd7edf7,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.42,
    }),
    curtain: std(0xe8b98a, 0.94, 0, linenTex),
    mirror: std(0xbfe3f2, 0.16, 0.55),
    woodDark: std(0x5c371b, 0.78, 0, woodTex),
    woodMid: std(0x9a6435, 0.78, 0, woodTex),
    woodLight: std(0xb98252, 0.74, 0, woodTex),
    woodWarm: std(0x8b5a2b, 0.78, 0, woodTex),
    sheet: std(0xf1e3c8, 0.92, 0, linenTex),
    blanket: std(0x4c8aa3, 0.92, 0, linenTex),
    blanketDark: std(0x35708a, 0.92, 0, linenTex),
    pillow: std(0xfffaf0, 0.95, 0, linenTex),
    linenBeige: std(0xd9c2a0, 0.94, 0, linenTex),
    fabricGreen: std(0x7f9c86, 0.92, 0, linenTex),
    fabricRed: std(0x9a4f3d, 0.92, 0, linenTex),
    fabricCream: std(0xe7d6b8, 0.94, 0, linenTex),
    fabricBlue: std(0x5b7086, 0.92, 0, linenTex),
    leather: std(0x6b3f2a, 0.7, 0.05),
    metalDark: std(0x475569, 0.42, 0.45, steelTex),
    metalSteel: std(0xaeb8c4, 0.32, 0.65, steelTex),
    brass: std(0xd4a36a, 0.34, 0.7),
    ceramic: std(0xffffff, 0.22, 0.05, porcelainTex),
    ceramicBlue: std(0x7fb0c4, 0.26, 0.05, porcelainTex),
    paper: std(0xf3ead7, 0.95),
    paperWhite: std(0xfbf8f0, 0.95),
    terracotta: std(0xb45309, 0.88),
    soil: std(0x3f2d1b, 0.96),
    leaf: std(0x2f7d32, 0.86),
    leafDark: std(0x1f5d28, 0.86),
    cardboard: std(0xb08968, 0.92),
    dark: std(0x1f2937, 0.72),
    white: std(0xf1f5f9, 0.68),
    lampShade: std(0xfff1cc, 0.5, 0, undefined, 0xffb347, 0.85),
    lampGlow: std(0xfff3d6, 0.4, 0, undefined, 0xffc46b, 0.95),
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
