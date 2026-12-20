// Bangunan lift kaca (shaft, pintu 2 lantai, kabin, landing lantai 2) + collider.
// Dipisah dari KosWorld; host menyediakan grup, daftar isi, & material factory.

import * as THREE from 'three';
import type { AABB } from './KosWorld';
import { makeCanvasTexture, tagInteractable } from './kosUtils';
import { makeWarmFloorTexture } from './stylized';

export interface ElevatorDoorVisual {
  floor: 1 | 2;
  baseY: number;
  doorL: THREE.Mesh;
  doorR: THREE.Mesh;
  open: number;
}

/** Bagian KosWorld yang diisi oleh builder lift. */
export interface ElevatorBuilderHost {
  readonly scene: THREE.Scene;
  readonly colliders: AABB[];
  readonly interactables: THREE.Object3D[];
  readonly elevatorGroup: THREE.Group;
  readonly liftFloor2LandingGroup: THREE.Group;
  readonly elevatorDoors: ElevatorDoorVisual[];
  elevatorCabinGroup: THREE.Group | null;
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.MeshStandardMaterial;
  addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    parent?: THREE.Object3D,
    castShadow?: boolean,
    receiveShadow?: boolean
  ): THREE.Mesh;
}

export function buildLuxuryElevatorGroup(host: ElevatorBuilderHost, floor2Y: number): void {
  const g = host.elevatorGroup;
  g.visible = false;
  g.position.set(7.25, 0, -4.05);
  // Floor 1 tiled elevator lobby apron (covers grass cleanly between Blok A & Blok B porches)
  const lobbyTileMat = host.mat(0xffffff, 0.3, makeWarmFloorTexture('#f5f2ec', '#eae4da', '#d6cec2', 4, 4));
  host.addBox(2.95, 0.1, 3.45, 0, 0.05, 1.55, lobbyTileMat, g, false, true);
  const frameMat = host.mat(0x1e293b, 0.35);
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.34,
  });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.55 });
  const ledWarm = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const shaftH = floor2Y + 3.35;
  for (const sx of [-0.96, 0.96]) {
    for (const sz of [-0.82, 0.82]) {
      host.addBox(0.14, shaftH, 0.14, sx, shaftH / 2, sz, frameMat, g);
    }
  }
  host.addBox(2.08, 0.24, 1.8, 0, shaftH + 0.1, 0, frameMat, g);
  host.addBox(2.12, 0.07, 1.84, 0, shaftH - 0.04, 0, goldMat, g);
  host.addBox(1.92, shaftH, 0.12, 0, shaftH / 2, -0.82, frameMat, g);
  host.addBox(0.05, shaftH - 0.2, 1.56, -0.96, shaftH / 2, 0, glassMat, g, false, false);
  host.addBox(0.05, shaftH - 0.2, 1.56, 0.96, shaftH / 2, 0, glassMat, g, false, false);

  const liftSignTex = makeCanvasTexture(220, 72, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('▲ LIFT ▼', w / 2, 48);
  });
  const liftSignMat = new THREE.MeshStandardMaterial({
    map: liftSignTex,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });

  for (const f of [
    { floor: 1 as const, baseY: 0, id: 'elevator_f1', label: 'Naik Lift ke Lantai 2' },
    { floor: 2 as const, baseY: floor2Y, id: 'elevator_f2', label: 'Turun Lift ke Lantai 1' },
  ]) {
    host.addBox(2.04, 0.16, 1.8, 0, f.baseY + 0.08, 0, frameMat, g);
    host.addBox(2.04, 0.28, 0.16, 0, f.baseY + 2.48, 0.82, frameMat, g);
    host.addBox(1.56, 0.06, 0.18, 0, f.baseY + 2.34, 0.82, goldMat, g);
    const doorL = host.addBox(0.68, 2.16, 0.07, -0.36, f.baseY + 1.24, 0.81, doorMat, g);
    const doorR = host.addBox(0.68, 2.16, 0.07, 0.36, f.baseY + 1.24, 0.81, doorMat, g);
    host.elevatorDoors.push({ floor: f.floor, baseY: f.baseY, doorL, doorR, open: 0 });
    const panel = host.addBox(0.2, 0.38, 0.08, 0.84, f.baseY + 1.28, 0.88, frameMat, g);
    host.addBox(0.08, 0.08, 0.04, 0.84, f.baseY + 1.35, 0.93, ledWarm, g, false, false);
    host.addBox(0.08, 0.08, 0.04, 0.84, f.baseY + 1.21, 0.93, ledWarm, g, false, false);
    const signFace = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.38), liftSignMat);
    signFace.position.set(0, f.baseY + 2.52, 0.91);
    g.add(signFace);

    const info = { kind: 'elevator' as const, id: f.id, label: f.label };
    tagInteractable(doorL, info);
    tagInteractable(doorR, info);
    tagInteractable(panel, info);
    host.interactables.push(doorL, doorR, panel);
  }

  const cabin = new THREE.Group();
  host.addBox(1.66, 0.14, 1.48, 0, 0.18, 0, goldMat, cabin);
  host.addBox(1.66, 0.12, 1.48, 0, 2.26, 0, frameMat, cabin);
  host.addBox(1.3, 0.05, 1.1, 0, 2.19, 0, ledWarm, cabin, false, false);
  host.addBox(1.6, 2.02, 0.04, 0, 1.22, 0.72, glassMat, cabin, false, false);
  g.add(cabin);
  host.elevatorCabinGroup = cabin;

  // Floor 2 connecting landing bridge from Blok A balcony to Elevator door (shown only before Blok B Lt.2 skybridge replaces it!)
  host.addBox(2.55, 0.2, 2.0, -0.05, floor2Y + 0.08, 1.9, frameMat, host.liftFloor2LandingGroup);
  host.addBox(2.55, 0.07, 0.07, -0.05, floor2Y + 1.0, 2.83, frameMat, host.liftFloor2LandingGroup);
  host.addBox(2.48, 0.84, 0.04, -0.05, floor2Y + 0.54, 2.83, glassMat, host.liftFloor2LandingGroup, false, false);
  host.addBox(0.07, 0.07, 2.0, 1.18, floor2Y + 1.0, 1.9, frameMat, host.liftFloor2LandingGroup);
  host.addBox(0.04, 0.84, 1.92, 1.18, floor2Y + 0.54, 1.9, glassMat, host.liftFloor2LandingGroup, false, false);
  g.add(host.liftFloor2LandingGroup);

  host.scene.add(g);
  host.colliders.push({
    minX: 6.22,
    maxX: 8.28,
    minZ: -4.96,
    maxZ: -3.14,
    floor: 1,
    requireBlockB: true,
    requireLift: true,
  });
}
