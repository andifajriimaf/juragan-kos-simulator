import * as THREE from 'three';
import { tagInteractable } from './kosUtils.ts';
import type { FurnitureType } from '../types.ts';

export interface FurnitureSlotBoxArgs {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  roomIndex: number;
  slotType: FurnitureType;
  label: string;
  parent: THREE.Object3D;
}

/** Translucent box marking where a furniture item can be installed. */
export function createFurnitureSlotBox(args: FurnitureSlotBoxArgs): THREE.Mesh {
  const { x, y, z, w, h, d, roomIndex, slotType, label, parent } = args;
  const mat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.38,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.visible = false;
  tagInteractable(mesh, {
    id: `slot_${roomIndex}_${slotType}`,
    kind: 'furniture_slot',
    roomIndex,
    slotType,
    label,
  });
  parent.add(mesh);
  return mesh;
}

/** Small plastic bag prop used for door deliveries. */
export function createKresekBag(): THREE.Group {
  const bag = new THREE.Group();
  const bagMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    metalness: 0.05,
    transparent: true,
    opacity: 0.9,
  });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.11), bagMat);
  body.position.y = -0.14;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.184, 0.045, 0.114), stripeMat);
  stripe.position.y = -0.13;
  const handleL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.08, 0.022), bagMat);
  handleL.position.set(-0.045, -0.01, 0);
  const handleR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.08, 0.022), bagMat);
  handleR.position.set(0.045, -0.01, 0);
  bag.add(body, stripe, handleL, handleR);
  bag.position.set(0.24, 0.78, 0.08);
  bag.visible = false;
  return bag;
}

/** Hand-held umbrella; the material factory keeps the platform-specific shading of the caller. */
export function createUmbrellaMesh(
  canopyHex: number,
  mat: (color: number, roughness?: number) => THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const poleMat = mat(0x334155, 0.35);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.92, 8), poleMat);
  pole.position.set(0.24, 1.56, 0.14);
  g.add(pole);
  // Dome canopy
  const canopyMat = new THREE.MeshStandardMaterial({
    color: canopyHex,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.44),
    canopyMat
  );
  dome.position.set(0.24, 1.56, 0.14);
  dome.scale.set(1, 0.82, 1);
  dome.castShadow = true;
  g.add(dome);
  // Top finial tip
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.1, 8), poleMat);
  tip.position.set(0.24, 2.09, 0.14);
  g.add(tip);
  g.visible = false;
  return g;
}
