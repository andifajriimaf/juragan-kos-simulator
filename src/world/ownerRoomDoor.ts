// Pintu luar Rumah Juragan di dinding teras Blok A (sisi kiri): kusen kayu,
// daun pintu hijau tua, gagang kuningan, keset, & papan nama "RUMAH JURAGAN".
// Dibuat sekali saat dunia dibangun; interaksinya membawa Juragan masuk ke
// interior rumah (lihat `KosWorld.enterOwnerRoom`).

import * as THREE from 'three';
import { EXTERIOR_OWNER_DOOR_POS } from '../game/core/ownerRoom.ts';
import { makeCanvasTexture, tagInteractable } from './kosUtils';

const PLAQUE_W = 360;
const PLAQUE_H = 104;

function std(color: number, roughness = 0.82, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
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
  cast = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Papan nama kecil di atas pintu: "RUMAH JURAGAN — Pemilik Kos". */
function makeOwnerDoorPlaqueTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(PLAQUE_W, PLAQUE_H, (ctx, w, h) => {
    ctx.fillStyle = '#fdf1da';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#8a5528';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7c2d12';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText('RUMAH JURAGAN', w / 2, h / 2 - 12);
    ctx.fillStyle = '#a16207';
    ctx.font = '600 19px sans-serif';
    ctx.fillText('PEMILIK KOS', w / 2, h / 2 + 27);
  });
}

export function buildExteriorOwnerDoor(scene: THREE.Scene, interactables: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'exteriorOwnerDoor';
  g.position.set(EXTERIOR_OWNER_DOOR_POS.x, EXTERIOR_OWNER_DOOR_POS.y, EXTERIOR_OWNER_DOOR_POS.z);

  const frame = std(0x5c371b, 0.78);
  const doorMat = std(0x2f6f5e, 0.72);
  const panelMat = std(0x275c4f, 0.74);
  const brass = std(0xf5c542, 0.3, 0.7);
  const mat = std(0xb08968, 0.96);

  // Kusen pintu: dua tiang & ambang atas.
  box(g, 0.08, 2.12, 0.14, -0.43, 1.06, 0, frame);
  box(g, 0.08, 2.12, 0.14, 0.43, 1.06, 0, frame);
  box(g, 0.94, 0.08, 0.16, 0, 2.16, 0, frame);
  // Daun pintu + panel timbul.
  box(g, 0.78, 2.04, 0.06, 0, 1.02, 0.03, doorMat);
  box(g, 0.56, 0.78, 0.025, 0, 1.46, 0.065, panelMat);
  box(g, 0.56, 0.72, 0.025, 0, 0.56, 0.065, panelMat);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), brass);
  knob.position.set(0.3, 1.02, 0.09);
  g.add(knob);
  // Keset di depan pintu (di atas lantai teras).
  box(g, 0.72, 0.03, 0.4, 0, 0.145, 0.4, mat, false);
  // Papan nama di atas kusen.
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 0.24, 0.035),
    [
      frame,
      frame,
      frame,
      frame,
      new THREE.MeshStandardMaterial({ map: makeOwnerDoorPlaqueTexture(), roughness: 0.62 }),
      frame,
    ]
  );
  plaque.position.set(0, 2.36, 0.03);
  plaque.castShadow = true;
  g.add(plaque);

  tagInteractable(g, {
    id: 'owner_room_entry_door',
    kind: 'owner_room_entry',
    label: 'Masuk Rumah Juragan',
  });
  scene.add(g);
  interactables.push(g);
  return g;
}
