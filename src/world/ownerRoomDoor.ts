// Pintu halaman Rumah Juragan di rumah seberang jalan (samping Warung Bu Dewi):
// gerbang pagar halaman berpapan nama "RUMAH JURAGAN" yang bisa diketuk untuk masuk.
// Dibuat sekali saat dunia dibangun.

import * as THREE from 'three';
import { EXTERIOR_OWNER_DOOR_POS } from '../game/core/ownerRoom.ts';
import { makeCanvasTexture, tagInteractable } from './kosUtils.ts';
import { ColoredParts } from './coloredParts.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PLAQUE_CANVAS_W = 360;
const PLAQUE_CANVAS_H = 104;
/** Lebar daun gerbang (muat di celah antar tiang pagar halaman rumah seberang). */
const GATE_WIDTH = 1.6;

/** Papan nama gerbang: "RUMAH JURAGAN — Pemilik Kos". */
function makeOwnerHomePlaqueTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(PLAQUE_CANVAS_W, PLAQUE_CANVAS_H, (ctx, w, h) => {
    ctx.fillStyle = '#24564b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#dea355';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff2cc';
    ctx.font = 'bold 35px sans-serif';
    ctx.fillText('RUMAH JURAGAN', w / 2, h / 2 - 12, w - 48);
    ctx.fillStyle = '#f6c881';
    ctx.font = '600 19px sans-serif';
    ctx.fillText('PEMILIK KOS', w / 2, h / 2 + 27);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(w / 2 + side * (89 + 14 * i), 77, 5, 10, side * 0.77, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

export function buildOwnerHomeEntrance(scene: THREE.Scene, interactables: THREE.Object3D[]): THREE.Group {
  const gate = new THREE.Group();
  gate.name = 'ownerHomeGate';
  gate.position.set(EXTERIOR_OWNER_DOOR_POS.x, EXTERIOR_OWNER_DOOR_POS.y, EXTERIOR_OWNER_DOOR_POS.z);

  const timber = new ColoredParts();
  const frame = 0x854828;
  for (const y of [0.36, 1]) timber.box(frame, GATE_WIDTH, 0.09, 0.08, 0, y, 0);
  for (const sign of [-1, 1]) {
    timber.box(frame, 0.09, 1.06, 0.12, sign * (GATE_WIDTH / 2 - 0.045), 0.53, 0);
  }
  for (let i = 0; i < 6; i++) {
    timber.box(i % 2 ? 0xbc7643 : 0xd99251, 0.17, 0.82, 0.055, -0.6 + i * 0.24, 0.62, 0);
  }
  timber.add(new THREE.BoxGeometry(GATE_WIDTH - 0.2, 0.07, 0.03).rotateZ(0.26), frame, 0, 0.68, 0.06);
  timber.box(frame, 1.12, 0.34, 0.22, 0, 0.72, 0);
  const wood = new THREE.Mesh(timber.finish(), new THREE.MeshStandardMaterial({ vertexColors: true }));
  wood.castShadow = wood.receiveShadow = true;
  wood.userData.cameraOccluder = true;
  gate.add(wood);

  // Separate outward-facing UVs keep the lettering legible on both sides.
  const front = new THREE.PlaneGeometry(1.08, 0.3).translate(0, 0, 0.112);
  const back = new THREE.PlaneGeometry(1.08, 0.3).rotateY(Math.PI).translate(0, 0, -0.112);
  const plaque = new THREE.Mesh(mergeGeometries([front, back]),
    new THREE.MeshStandardMaterial({ map: makeOwnerHomePlaqueTexture(), roughness: 0.62 }));
  front.dispose();
  back.dispose();
  plaque.name = 'ownerHomePlaque';
  plaque.position.y = 0.72;
  plaque.userData.cameraOccluder = true;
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
