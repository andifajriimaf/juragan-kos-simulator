// Interior Rumah Juragan (kamar pribadi pemilik kos): ruang 7,2 × 5,4 m bergaya
// rumah hangat — kasur untuk tidur, meja catatan, lemari, rak buku, karpet, kipas,
// tanaman, & jendela ber-gorden. Dibangun terpisah dari halaman kos lalu hanya
// ditampilkan saat pemain masuk (lihat `KosWorld.enterOwnerRoom`), jadi tidak
// menambah collider/peta kamar kos. Tanpa alokasi objek di render loop.

import * as THREE from 'three';
import type { AABB } from './KosWorld';
import { makeCanvasTexture, segmentIntersectsBox2D, tagInteractable } from './kosUtils';
import { OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z } from '../game/core/ownerRoom.ts';

const ROOM_HALF_W = 3.6;
const ROOM_HALF_D = 2.7;
const WALL_H = 3.0;
const WALL_T = 0.12;
const FRONT_DOOR_Z = 2.62;
const BACK_WALL_Z = -ROOM_HALF_D + 0.08;
/** Terang lampu ruangan (candela): hangat terang saat malam, lembut saat siang sudah terang matahari. */
const LAMP_NIGHT_INTENSITY = 7.5;
const LAMP_DAY_INTENSITY = 2.4;
/** Pendar bohlam: terang saat lampu menyala, redup saat dimatikan lewat saklar. */
const BULB_ON_EMISSIVE = 1.4;
const BULB_OFF_EMISSIVE = 0.06;

/** Material standar seragam untuk seluruh perabot rumah. */
function std(
  color: number,
  roughness = 0.82,
  metalness = 0,
  emissive?: number,
  emissiveIntensity?: number
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  if (emissive !== undefined) {
    mat.emissive = new THREE.Color(emissive);
    mat.emissiveIntensity = emissiveIntensity ?? 1;
  }
  return mat;
}

function box(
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

/** Foto keluarga kecil di dinding: langit hangat, rumah, & tiga sosok sederhana. */
function makeFamilyPhotoTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(128, 96, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#bae6fd');
    sky.addColorStop(0.62, '#fde68a');
    sky.addColorStop(1, '#fdba74');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(w - 24, 22, 10, 0, Math.PI * 2);
    ctx.fill();
    // Rumah kos kecil di latar.
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.moveTo(14, 58);
    ctx.lineTo(38, 32);
    ctx.lineTo(62, 58);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(18, 56, 40, 24);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(32, 64, 12, 16);
    // Tiga sosok keluarga di depan rumah.
    const people: ReadonlyArray<readonly [number, string]> = [
      [78, '#1d4ed8'],
      [96, '#b91c1c'],
      [112, '#166534'],
    ];
    for (const [px, color] of people) {
      ctx.fillStyle = '#f6d5b8';
      ctx.beginPath();
      ctx.arc(px, 56, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(px - 9, 88);
      ctx.lineTo(px - 6, 64);
      ctx.lineTo(px + 6, 64);
      ctx.lineTo(px + 9, 88);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#4d7c0f';
    ctx.beginPath();
    ctx.arc(8, 82, 12, 0, Math.PI * 2);
    ctx.fill();
  });
}

function buildBed(): THREE.Group {
  const g = new THREE.Group();
  const wood = std(0x7c4a24, 0.78);
  const sheet = std(0xf1e3c8, 0.92);
  const blanket = std(0x3b82a0, 0.9);
  const blanketTrim = std(0x2c6a83, 0.9);
  const pillow = std(0xfffaf0, 0.95);
  box(g, 1.28, 0.3, 2.16, 0, 0.18, 0, wood);
  box(g, 1.2, 0.16, 2.04, 0, 0.42, 0, sheet);
  box(g, 1.18, 0.08, 1.28, 0, 0.53, 0.36, blanket);
  box(g, 1.2, 0.1, 0.12, 0, 0.54, -0.2, blanketTrim);
  box(g, 0.62, 0.13, 0.34, 0, 0.57, -0.8, pillow);
  box(g, 1.3, 0.52, 0.09, 0, 0.48, -1.1, wood);
  box(g, 0.14, 0.74, 0.09, -0.6, 0.48, -1.1, wood);
  box(g, 0.14, 0.74, 0.09, 0.6, 0.48, -1.1, wood);
  return g;
}

function buildBedsideTable(): THREE.Group {
  const g = new THREE.Group();
  const wood = std(0x9a6435, 0.76);
  const dark = std(0x5b3719, 0.8);
  box(g, 0.46, 0.06, 0.4, 0, 0.52, 0, wood);
  box(g, 0.4, 0.34, 0.34, 0, 0.3, 0, wood);
  box(g, 0.34, 0.14, 0.02, 0, 0.3, 0.18, dark, false, false);
  box(g, 0.05, 0.05, 0.04, 0, 0.3, 0.2, std(0xd4a36a, 0.4, 0.5), false, false);
  // Lampu meja kecil yang menyala hangat.
  const lampBase = std(0x334155, 0.5, 0.4);
  box(g, 0.16, 0.04, 0.16, 0, 0.57, 0, lampBase);
  box(g, 0.045, 0.22, 0.045, 0, 0.7, 0, lampBase);
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.2, 12, 1, true),
    std(0xfff1cc, 0.5, 0, 0xffb347, 0.85)
  );
  shade.position.set(0, 0.88, 0);
  shade.castShadow = false;
  g.add(shade);
  return g;
}

/** Meja Juragan: buku catatan, lampu kerja, & bingkai foto. */
function buildDesk(): THREE.Group {
  const g = new THREE.Group();
  const wood = std(0x9a6435, 0.74);
  const dark = std(0x5b3719, 0.8);
  const paper = std(0xf3ead7, 0.95);
  box(g, 1.12, 0.07, 0.58, 0, 0.74, 0, wood);
  for (const lx of [-0.48, 0.48]) {
    for (const lz of [-0.24, 0.24]) box(g, 0.07, 0.72, 0.05, lx, 0.37, lz, dark);
  }
  box(g, 0.34, 0.26, 0.5, 0.32, 0.58, 0, dark);
  // Buku catatan terbuka & tumpukan kertas.
  box(g, 0.44, 0.05, 0.3, -0.2, 0.8, 0.04, std(0x7c2d12, 0.7));
  box(g, 0.4, 0.02, 0.26, -0.2, 0.83, 0.04, paper, false, false);
  box(g, 0.3, 0.03, 0.22, -0.22, 0.79, -0.18, paper, false, false);
  // Lampu kerja kuning hangat.
  box(g, 0.14, 0.05, 0.14, 0.42, 0.79, -0.16, dark);
  box(g, 0.04, 0.34, 0.04, 0.42, 0.96, -0.16, dark);
  box(g, 0.26, 0.05, 0.04, 0.32, 1.12, -0.16, dark);
  const bulb = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.14, 12, 1, true),
    std(0xfff3d6, 0.4, 0, 0xffc46b, 0.9)
  );
  bulb.position.set(0.22, 1.06, -0.16);
  bulb.rotation.z = -0.5;
  g.add(bulb);
  // Bingkai foto di pojok meja.
  const frame = new THREE.Group();
  frame.position.set(-0.42, 0.85, -0.16);
  frame.rotation.y = 0.42;
  box(frame, 0.2, 0.24, 0.03, 0, 0, 0, dark);
  const photo = new THREE.Mesh(
    new THREE.PlaneGeometry(0.15, 0.18),
    new THREE.MeshStandardMaterial({ map: makeFamilyPhotoTexture(), roughness: 0.7 })
  );
  photo.position.set(0, 0, 0.017);
  frame.add(photo);
  g.add(frame);
  return g;
}

function buildChair(): THREE.Group {
  const g = new THREE.Group();
  const wood = std(0x8b5a2b, 0.78);
  const cushion = std(0x7f9c86, 0.9);
  box(g, 0.44, 0.06, 0.44, 0, 0.46, 0, cushion);
  for (const lx of [-0.18, 0.18]) {
    for (const lz of [-0.18, 0.18]) box(g, 0.05, 0.46, 0.05, lx, 0.23, lz, wood);
  }
  box(g, 0.44, 0.5, 0.05, 0, 0.74, -0.2, wood);
  box(g, 0.34, 0.34, 0.03, 0, 0.74, -0.17, cushion, false, false);
  return g;
}

function buildWardrobe(): THREE.Group {
  const g = new THREE.Group();
  const wood = std(0x8b5a2b, 0.76);
  const trim = std(0x5d3818, 0.78);
  const mirror = std(0xbfe3f2, 0.18, 0.5);
  box(g, 0.58, 2.0, 1.16, 0, 1.0, 0, wood);
  box(g, 0.62, 0.08, 1.2, 0, 2.02, 0, trim);
  box(g, 0.03, 1.7, 0.03, -0.3, 1.02, 0, trim);
  box(g, 0.03, 0.92, 0.44, -0.3, 1.32, -0.28, mirror, false, false);
  box(g, 0.03, 0.92, 0.44, -0.3, 1.32, 0.28, mirror, false, false);
  box(g, 0.05, 0.18, 0.05, -0.33, 1.02, 0.32, trim);
  box(g, 0.05, 0.18, 0.05, -0.33, 1.02, -0.32, trim);
  return g;
}

function buildRug(): THREE.Group {
  const g = new THREE.Group();
  const outer = std(0x9a4f3d, 0.96);
  const inner = std(0xe7c9a5, 0.96);
  const accent = std(0xc98b52, 0.96);
  box(g, 2.3, 0.025, 1.55, 0, 0.02, 0, outer, false, true);
  box(g, 1.9, 0.03, 1.16, 0, 0.026, 0, inner, false, true);
  box(g, 1.42, 0.035, 0.72, 0, 0.03, 0, accent, false, true);
  return g;
}

function buildFan(): THREE.Group {
  const g = new THREE.Group();
  const body = std(0x475569, 0.45, 0.35);
  const blade = std(0x93c5fd, 0.55);
  box(g, 0.46, 0.08, 0.46, 0, 0.04, 0, body);
  box(g, 0.08, 0.95, 0.08, 0, 0.52, 0, body);
  const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 18), body);
  cage.rotation.x = Math.PI / 2;
  cage.position.set(0, 1.12, 0.06);
  cage.castShadow = true;
  g.add(cage);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), body);
  hub.position.set(0, 1.12, 0.16);
  g.add(hub);
  for (let i = 0; i < 3; i++) {
    const b = box(g, 0.1, 0.48, 0.025, 0, 1.12, 0.17, blade, false, false);
    b.rotation.z = (i * Math.PI * 2) / 3;
    b.position.x = -Math.sin((i * Math.PI * 2) / 3) * 0.15;
    b.position.y = 1.12 + Math.cos((i * Math.PI * 2) / 3) * 0.15;
  }
  return g;
}

function buildBookshelf(): THREE.Group {
  const g = new THREE.Group();
  const wood = std(0x8b5a2b, 0.78);
  const dark = std(0x5d3818, 0.8);
  box(g, 1.0, 1.5, 0.34, 0, 0.75, 0, wood);
  box(g, 1.04, 0.06, 0.38, 0, 1.5, 0, dark);
  const shelfYs = [0.42, 0.82, 1.2];
  for (const sy of shelfYs) box(g, 0.92, 0.04, 0.3, 0, sy, 0.02, dark, false, false);
  const bookColors = [0xb91c1c, 0x1d4ed8, 0x15803d, 0xd97706, 0x7e22ce];
  for (let row = 0; row < shelfYs.length; row++) {
    const count = 4;
    for (let i = 0; i < count; i++) {
      const mat = std(bookColors[(row * 2 + i) % bookColors.length], 0.86);
      const bh = 0.2 + ((row + i) % 3) * 0.04;
      box(g, 0.09, bh, 0.2, -0.32 + i * 0.16, shelfYs[row] + 0.02 + bh / 2, 0.04, mat, false, false);
    }
  }
  return g;
}

function buildPottedPlant(): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.32, 14), std(0xb45309, 0.86));
  pot.position.y = 0.16;
  pot.castShadow = true;
  g.add(pot);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 14), std(0x3f2d1b, 0.95));
  soil.position.y = 0.32;
  g.add(soil);
  const leafMat = std(0x2f7d32, 0.86);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const leaf = box(g, 0.09, 0.5 + (i % 2) * 0.14, 0.03, Math.sin(ang) * 0.1, 0.62, Math.cos(ang) * 0.1, leafMat, false, false);
    leaf.rotation.z = -Math.sin(ang) * 0.5;
    leaf.rotation.x = Math.cos(ang) * 0.5;
  }
  return g;
}

export class OwnerRoomScene {
  public readonly group = new THREE.Group();
  /** Collider perabot (koordinat dunia) supaya Juragan tidak menembus kasur/meja. */
  public readonly colliders: AABB[] = [];
  private readonly interactables: THREE.Object3D[] = [];
  private readonly backWallGroup = new THREE.Group();
  private readonly leftWallGroup = new THREE.Group();
  private readonly rightWallGroup = new THREE.Group();
  /** Lampu utama ruangan — dinyalakan terang saat gelap, lembut saat siang. */
  private readonly lamp = new THREE.PointLight(0xffe2b0, LAMP_DAY_INTENSITY, 18, 1.1);
  private lampNight = false;
  /** Status saklar lampu (bawaan menyala, sama seperti kamar kos). */
  private lampOn = true;
  private bulbMat: THREE.MeshStandardMaterial | null = null;

  constructor() {
    this.group.name = 'ownerRoomGroup';
    this.group.position.set(OWNER_ROOM_ORIGIN_X, 0, OWNER_ROOM_ORIGIN_Z);
    this.group.visible = false;
    // Occlusion dunia memakai batas area halaman; interior rumah diurus cutaway sendiri.
    this.group.userData.noOcclusion = true;
    this.buildShell();
    this.buildFurniture();
  }

  private buildShell(): void {
    const g = this.group;
    const wall = std(0xf7e8cd, 0.92);
    const wallTrim = std(0xd9c3a0, 0.88);
    const floorMat = std(0xc8925c, 0.86);
    const floorTrim = std(0x8f5a2f, 0.84);
    const darkWood = std(0x5c371b, 0.78);
    const glass = std(0xa5d8f3, 0.14, 0.15, 0x93c5fd, 0.55);

    // Lantai & plint.
    box(g, ROOM_HALF_W * 2, 0.1, ROOM_HALF_D * 2, 0, -0.05, 0, floorMat, false, true);
    box(g, 7.0, 0.12, 0.06, 0, 0.06, BACK_WALL_Z + 0.09, floorTrim, false, true);
    box(g, 0.06, 0.12, 5.2, -3.47, 0.06, 0, floorTrim, false, true);
    box(g, 0.06, 0.12, 5.2, 3.47, 0.06, 0, floorTrim, false, true);

    // Dinding belakang (ikut jendela, gorden, & bingkai foto agar cutaway-nya rapi).
    box(this.backWallGroup, ROOM_HALF_W * 2, WALL_H, WALL_T, 0, WALL_H / 2, BACK_WALL_Z, wall);
    box(this.backWallGroup, 1.7, 1.25, 0.04, 0, 1.75, BACK_WALL_Z + 0.07, glass, false, false);
    for (const fy of [1.08, 2.42]) box(this.backWallGroup, 1.9, 0.09, 0.14, 0, fy, BACK_WALL_Z + 0.1, darkWood);
    for (const fx of [-0.9, 0.9]) box(this.backWallGroup, 0.09, 1.42, 0.14, fx, 1.75, BACK_WALL_Z + 0.1, darkWood);
    box(this.backWallGroup, 0.05, 1.25, 0.06, 0, 1.75, BACK_WALL_Z + 0.11, darkWood, false, false);
    box(this.backWallGroup, 1.7, 0.05, 0.06, 0, 1.75, BACK_WALL_Z + 0.11, darkWood, false, false);
    box(this.backWallGroup, 2.1, 0.09, 0.28, 0, 1.02, BACK_WALL_Z + 0.16, wallTrim);
    // Gorden & tongkatnya.
    const curtain = std(0xe8b98a, 0.94);
    box(this.backWallGroup, 0.26, 1.42, 0.06, -0.98, 1.74, BACK_WALL_Z + 0.15, curtain, false, false);
    box(this.backWallGroup, 0.26, 1.42, 0.06, 0.98, 1.74, BACK_WALL_Z + 0.15, curtain, false, false);
    box(this.backWallGroup, 2.3, 0.05, 0.05, 0, 2.5, BACK_WALL_Z + 0.15, darkWood, false, false);
    // Dua bingkai foto keluarga di dinding belakang (di atas meja).
    const photoTex = makeFamilyPhotoTexture();
    for (const [px, py, rot, scale] of [
      [1.55, 1.95, 0, 1],
      [2.15, 1.78, -0.08, 0.82],
    ] as const) {
      const frame = new THREE.Group();
      frame.position.set(px, py, BACK_WALL_Z + 0.08);
      frame.rotation.z = rot;
      frame.scale.setScalar(scale);
      box(frame, 0.42, 0.34, 0.03, 0, 0, 0, darkWood);
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(0.34, 0.26),
        new THREE.MeshStandardMaterial({ map: photoTex, roughness: 0.72 })
      );
      face.position.z = 0.018;
      frame.add(face);
      this.backWallGroup.add(frame);
    }
    this.group.add(this.backWallGroup);

    // Dinding kiri & kanan.
    box(this.leftWallGroup, WALL_T, WALL_H, ROOM_HALF_D * 2, -ROOM_HALF_W + 0.06, WALL_H / 2, 0, wall);
    box(this.rightWallGroup, WALL_T, WALL_H, ROOM_HALF_D * 2, ROOM_HALF_W - 0.06, WALL_H / 2, 0, wall);
    this.group.add(this.leftWallGroup, this.rightWallGroup);

    // Tiang sudut depan (sisi depan sengaja terbuka supaya kamera leluasa melihat masuk).
    for (const px of [-ROOM_HALF_W + 0.12, ROOM_HALF_W - 0.12]) {
      box(g, 0.2, WALL_H, 0.2, px, WALL_H / 2, FRONT_DOOR_Z, wallTrim);
    }

    // Pintu keluar di sisi depan.
    const doorGroup = new THREE.Group();
    doorGroup.position.set(0, 0, FRONT_DOOR_Z);
    box(doorGroup, 0.1, 2.24, 0.16, -0.52, 1.12, 0, darkWood);
    box(doorGroup, 0.1, 2.24, 0.16, 0.52, 1.12, 0, darkWood);
    box(doorGroup, 1.14, 0.1, 0.16, 0, 2.2, 0, darkWood);
    box(doorGroup, 0.9, 2.08, 0.08, 0, 1.04, 0, std(0x2f6f5e, 0.72));
    box(doorGroup, 0.68, 0.8, 0.03, 0, 1.38, -0.055, std(0x275c4f, 0.74), false, false);
    box(doorGroup, 0.68, 0.72, 0.03, 0, 0.52, -0.055, std(0x275c4f, 0.74), false, false);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), std(0xf5c542, 0.3, 0.7));
    knob.position.set(0.34, 1.02, -0.09);
    doorGroup.add(knob);
    tagInteractable(doorGroup, {
      id: 'owner_room_exit_door',
      kind: 'owner_room_exit',
      label: 'Keluar Rumah Juragan',
    });
    g.add(doorGroup);
    this.interactables.push(doorGroup);

    // Saklar lampu di dinding kiri dekat pintu (seperti saklar kamar kos).
    const switchGroup = new THREE.Group();
    switchGroup.position.set(-ROOM_HALF_W + 0.13, 1.32, 2.0);
    box(switchGroup, 0.03, 0.2, 0.13, 0, 0, 0, std(0xf1f5f9, 0.55), false);
    box(switchGroup, 0.05, 0.085, 0.055, 0.03, 0.02, 0, std(0x334155, 0.5, 0.2), false);
    tagInteractable(switchGroup, {
      id: 'owner_room_light_switch',
      kind: 'owner_room_switch',
      label: 'Saklar Lampu Rumah',
    });
    this.leftWallGroup.add(switchGroup);
    this.interactables.push(switchGroup);

    // Lampu gantung hangat di tengah ruangan (terang saat malam, lembut saat siang).
    this.lamp.position.set(0, 2.5, 0.1);
    g.add(this.lamp);
    this.bulbMat = std(0xfff6dc, 0.4, 0, 0xffd9a1, BULB_ON_EMISSIVE);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), this.bulbMat);
    bulb.position.set(0, 2.58, 0.1);
    bulb.castShadow = false;
    g.add(bulb);
    const ceilingPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, 0.05, 16),
      std(0xfff3d6, 0.5, 0, 0xffe0a3, 0.85)
    );
    ceilingPlate.position.set(0, 2.92, 0.1);
    g.add(ceilingPlate);
    box(g, 0.03, 0.3, 0.03, 0, 2.74, 0.1, darkWood, false, false);

    // Keset kecil di depan pintu masuk.
    box(g, 1.0, 0.02, 0.44, 0, 0.02, 2.15, std(0xb08968, 0.96), false, true);
  }

  private buildFurniture(): void {
    const addPiece = (
      obj: THREE.Object3D,
      x: number,
      z: number,
      rotY: number,
      collider: readonly [number, number, number, number] | null
    ) => {
      obj.position.set(x, 0, z);
      obj.rotation.y = rotY;
      this.group.add(obj);
      if (collider) {
        this.colliders.push({
          minX: OWNER_ROOM_ORIGIN_X + collider[0],
          maxX: OWNER_ROOM_ORIGIN_X + collider[1],
          minZ: OWNER_ROOM_ORIGIN_Z + collider[2],
          maxZ: OWNER_ROOM_ORIGIN_Z + collider[3],
        });
      }
    };

    const bed = buildBed();
    addPiece(bed, -2.15, -1.35, 0, [-2.79, -1.51, -2.43, -0.27]);
    tagInteractable(bed, {
      id: 'owner_room_bed',
      kind: 'owner_room_bed',
      label: 'Tidur di Kasur Rumah Juragan',
    });
    this.interactables.push(bed);

    addPiece(buildBedsideTable(), -1.05, -2.25, 0, [-1.28, -0.82, -2.45, -2.05]);

    const desk = buildDesk();
    addPiece(desk, 1.85, -2.2, 0, [1.29, 2.41, -2.49, -1.91]);
    tagInteractable(desk, {
      id: 'owner_room_desk',
      kind: 'owner_room_desk',
      label: 'Baca Buku Catatan Juragan',
    });
    this.interactables.push(desk);

    addPiece(buildChair(), 1.85, -1.48, Math.PI, null);
    addPiece(buildWardrobe(), 3.12, 0.6, 0, [2.83, 3.41, 0.02, 1.18]);
    addPiece(buildRug(), 0, 0.35, 0, null);
    addPiece(buildFan(), 2.55, 1.65, -0.4, [2.3, 2.8, 1.4, 1.9]);
    addPiece(buildBookshelf(), -3.3, 0.85, Math.PI / 2, [-3.5, -3.1, 0.35, 1.35]);
    addPiece(buildPottedPlant(), -2.95, 2.1, 0, [-3.17, -2.73, 1.9, 2.3]);
  }

  /** Objek interaktif rumah (pintu keluar, kasur, meja) untuk didaftarkan ke dunia. */
  public getInteractables(): THREE.Object3D[] {
    return this.interactables;
  }

  /** Lampu rumah ikut jam in-game: terang hangat saat gelap, lembut saat siang terang. */
  public setLampForHour(hour: number): void {
    const h = ((hour % 24) + 24) % 24;
    const dark = h < 6.5 || h >= 17;
    if (dark === this.lampNight) return;
    this.lampNight = dark;
    this.applyLampIntensity();
  }

  /** Tekan saklar lampu rumah; mengembalikan status baru (true = menyala). */
  public toggleLamp(): boolean {
    this.lampOn = !this.lampOn;
    this.applyLampIntensity();
    return this.lampOn;
  }

  private applyLampIntensity(): void {
    const target = this.lampOn ? (this.lampNight ? LAMP_NIGHT_INTENSITY : LAMP_DAY_INTENSITY) : 0;
    if (this.lamp.intensity !== target) this.lamp.intensity = target;
    if (this.bulbMat) {
      const emissive = this.lampOn ? BULB_ON_EMISSIVE : BULB_OFF_EMISSIVE;
      if (this.bulbMat.emissiveIntensity !== emissive) this.bulbMat.emissiveIntensity = emissive;
    }
  }

  /**
   * 360° cutaway: sembunyikan dinding yang berada di antara kamera & Juragan supaya
   * kamera bisa diputar bebas tanpa terhalang. Zero-allocation (hanya angka).
   */
  public updateWallCutaway(camX: number, camZ: number, playerX: number, playerZ: number): void {
    const ox = OWNER_ROOM_ORIGIN_X;
    const oz = OWNER_ROOM_ORIGIN_Z;
    this.backWallGroup.visible = !segmentIntersectsBox2D(
      camX,
      camZ,
      playerX,
      playerZ,
      ox - ROOM_HALF_W,
      ox + ROOM_HALF_W,
      oz - ROOM_HALF_D - 0.02,
      oz - ROOM_HALF_D + 0.2
    );
    this.leftWallGroup.visible = !segmentIntersectsBox2D(
      camX,
      camZ,
      playerX,
      playerZ,
      ox - ROOM_HALF_W - 0.02,
      ox - ROOM_HALF_W + 0.14,
      oz - ROOM_HALF_D,
      oz + ROOM_HALF_D
    );
    this.rightWallGroup.visible = !segmentIntersectsBox2D(
      camX,
      camZ,
      playerX,
      playerZ,
      ox + ROOM_HALF_W - 0.14,
      ox + ROOM_HALF_W + 0.02,
      oz - ROOM_HALF_D,
      oz + ROOM_HALF_D
    );
  }
}
