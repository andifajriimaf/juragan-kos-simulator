// Pintu halaman Rumah Juragan di rumah seberang jalan (samping Warung Bu Dewi):
// gerbang pagar halaman berpapan nama "RUMAH JURAGAN" yang bisa diketuk untuk masuk.
// Dibuat sekali saat dunia dibangun.

import * as THREE from 'three';
import { EXTERIOR_OWNER_DOOR_POS } from '../game/core/ownerRoom.ts';
import { makeCanvasTexture, tagInteractable } from './kosUtils';

const PLAQUE_CANVAS_W = 360;
const PLAQUE_CANVAS_H = 104;
/** Lebar daun gerbang (muat di celah antar tiang pagar halaman rumah seberang). */
const GATE_WIDTH = 1.6;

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

/** Papan nama gerbang: "RUMAH JURAGAN — Pemilik Kos". */
function makeOwnerHomePlaqueTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(PLAQUE_CANVAS_W, PLAQUE_CANVAS_H, (ctx, w, h) => {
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

export function buildOwnerHomeEntrance(scene: THREE.Scene, interactables: THREE.Object3D[]): THREE.Group {
  const gate = new THREE.Group();
  gate.name = 'ownerHomeGate';
  gate.position.set(EXTERIOR_OWNER_DOOR_POS.x, EXTERIOR_OWNER_DOOR_POS.y, EXTERIOR_OWNER_DOOR_POS.z);

  const frame = std(0x5c371b, 0.78);
  const plank = std(0x8b5a2b, 0.8);
  const plankDark = std(0x6b4423, 0.82);

  // Daun gerbang halaman: palang atas-bawah, tiang tepi, bilah papan, & palang miring.
  box(gate, GATE_WIDTH, 0.09, 0.08, 0, 1.0, 0, frame);
  box(gate, GATE_WIDTH, 0.09, 0.08, 0, 0.36, 0, frame);
  box(gate, 0.09, 1.06, 0.12, -GATE_WIDTH / 2 + 0.045, 0.53, 0, frame);
  box(gate, 0.09, 1.06, 0.12, GATE_WIDTH / 2 - 0.045, 0.53, 0, frame);
  for (let i = 0; i < 6; i++) {
    const px = -0.6 + i * 0.24;
    box(gate, 0.17, 0.82, 0.055, px, 0.62, 0, i % 2 === 0 ? plank : plankDark);
  }
  const brace = box(gate, GATE_WIDTH - 0.2, 0.07, 0.03, 0, 0.68, 0.06, frame, false);
  brace.rotation.z = 0.26;

  // Papan nama "RUMAH JURAGAN" terpasang di tengah daun gerbang (menghadap jalan & rumah).
  const plaqueFace = new THREE.MeshStandardMaterial({ map: makeOwnerHomePlaqueTexture(), roughness: 0.62 });
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(1.08, 0.3, 0.04),
    [frame, frame, frame, frame, plaqueFace, plaqueFace]
  );
  plaque.name = 'ownerHomePlaque';
  plaque.position.set(0, 0.72, -0.083); // Di luar bilah, menghadap trotoar (-Z).
  plaque.castShadow = true;
  gate.add(plaque);

  tagInteractable(gate, {
    id: 'owner_room_entry_door',
    kind: 'owner_room_entry',
    label: 'Masuk Rumah Juragan',
  });
  scene.add(gate);
  interactables.push(gate);
  return gate;
}
