// Bangunan lift kaca (shaft, pintu 2 lantai, kabin, landing lantai 2) + collider.
// Dipisah dari KosWorld; host menyediakan grup, daftar isi, & material factory.

import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';
import type { AABB } from './KosWorld';
import { makeCanvasTexture, tagInteractable } from './kosUtils.ts';
import { makeWarmFloorTexture } from './stylized.ts';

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

const TEAK = 0x9e5d38;
const SAGE = 0x295a50;
const BRASS = 0xe1ac5e;

function addFrame(parent: THREE.Group, parts: ColoredParts, material: THREE.Material): void {
  const frame = new THREE.Mesh(parts.finish(), material);
  frame.castShadow = true;
  frame.receiveShadow = true;
  parent.add(frame);
}

// Ornamen pintu digambar sekali untuk keempat daun tanpa menambah geometri.
function doorTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(128, 384, (ctx, w, h) => {
    ctx.fillStyle = '#28564e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#407569';
    ctx.strokeStyle = '#e7bb77';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(9, 10, w - 18, h - 20, [52, 52, 6, 6]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f6ce7c';
    ctx.beginPath();
    ctx.arc(w / 2, 63, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(w / 2 - 1, 145, 2, 188);
    for (let i = 0; i < 6; i++) {
      for (const side of [-1, 1]) {
        ctx.fillStyle = i % 2 ? '#91b793' : '#bcd29c';
        ctx.beginPath();
        ctx.ellipse(w / 2 + side * 16, 152 + i * 30, 22, 6, -side * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

function buttonTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(48, 96, (ctx, w, h) => {
    ctx.fillStyle = '#513828';
    ctx.fillRect(0, 0, w, h);
    for (const dir of [-1, 1]) {
      const y = h / 2 + dir * 20;
      ctx.fillStyle = '#ffd689';
      ctx.beginPath();
      ctx.arc(w / 2, y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3c5040';
      ctx.beginPath();
      ctx.moveTo(w / 2, y + dir * 8);
      ctx.lineTo(16, y - dir * 5);
      ctx.lineTo(32, y - dir * 5);
      ctx.fill();
    }
  });
}

export function buildLuxuryElevatorGroup(host: ElevatorBuilderHost, floor2Y: number): void {
  const g = host.elevatorGroup;
  g.visible = false;
  g.position.set(7.25, 0, -4.05);
  // Floor 1 tiled elevator lobby apron (covers grass cleanly between Blok A & Blok B porches)
  const lobbyTileMat = host.mat(0xffffff, 0.3, makeWarmFloorTexture('#f5f2ec', '#eae4da', '#d6cec2', 4, 4));
  host.addBox(2.95, 0.1, 3.45, 0, 0.05, 1.55, lobbyTileMat, g, false, true);
  const frameMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.57 });
  const frame = new ColoredParts();
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x99d8c2, roughness: 0.22, metalness: 0.12, transparent: true, opacity: 0.29,
  });
  const doorMat = new THREE.MeshStandardMaterial({ map: doorTexture(), roughness: 0.46, metalness: 0.13 });
  const buttons = buttonTexture();
  const panelMat = new THREE.MeshStandardMaterial({
    map: buttons, emissiveMap: buttons, emissive: 0xffdd99, emissiveIntensity: 0.55,
  });
  const ledWarm = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const shaftH = floor2Y + 3.35;
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, shaftH - 0.2, 1.56), glassMat, 2);
  const matrix = new THREE.Matrix4();
  for (const side of [-1, 1]) {
    const x = side * 0.96;
    for (const z of [-0.82, 0.82]) frame.box(TEAK, 0.14, shaftH, 0.14, x, shaftH / 2, z);
    walls.setMatrixAt(side < 0 ? 0 : 1, matrix.makeTranslation(x, shaftH / 2, 0));
  }
  g.add(walls);
  frame.box(SAGE, 2.08, 0.24, 1.8, 0, shaftH + 0.1, 0);
  frame.box(BRASS, 2.12, 0.07, 1.84, 0, shaftH - 0.04, 0);
  frame.box(0x4b7766, 1.92, shaftH, 0.12, 0, shaftH / 2, -0.82);

  const liftSignTex = makeCanvasTexture(220, 72, (ctx, w, h) => {
    ctx.fillStyle = '#244d43';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e7b973';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#fff2c4';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('▲ LIFT ▼', w / 2, 48);
  });
  const liftSignMat = new THREE.MeshStandardMaterial({
    map: liftSignTex,
    emissiveMap: liftSignTex,
    emissive: 0xffdc99,
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });

  const signs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.18, 0.38), liftSignMat, 2);
  for (const f of [
    { floor: 1 as const, baseY: 0, id: 'elevator_f1', label: 'Naik Lift ke Lantai 2' },
    { floor: 2 as const, baseY: floor2Y, id: 'elevator_f2', label: 'Turun Lift ke Lantai 1' },
  ]) {
    frame.box(SAGE, 2.04, 0.16, 1.8, 0, f.baseY + 0.08, 0);
    frame.box(TEAK, 2.04, 0.42, 0.16, 0, f.baseY + 2.52, 0.82);
    frame.box(BRASS, 1.56, 0.06, 0.18, 0, f.baseY + 2.34, 0.82);
    // Pintu dan tombol harus tetap objek terpisah untuk raycast per lantai.
    const doorL = host.addBox(0.68, 2.16, 0.07, -0.36, f.baseY + 1.24, 0.81, doorMat, g);
    const doorR = host.addBox(0.68, 2.16, 0.07, 0.36, f.baseY + 1.24, 0.81, doorMat, g);
    host.elevatorDoors.push({ floor: f.floor, baseY: f.baseY, doorL, doorR, open: 0 });
    const panel = host.addBox(0.2, 0.38, 0.08, 0.84, f.baseY + 1.28, 0.88, panelMat, g, false, false);
    signs.setMatrixAt(f.floor - 1, matrix.makeTranslation(0, f.baseY + 2.52, 0.917));

    const info = { kind: 'elevator' as const, id: f.id, label: f.label };
    tagInteractable(doorL, info);
    tagInteractable(doorR, info);
    tagInteractable(panel, info);
    host.interactables.push(doorL, doorR, panel);
  }

  g.add(signs);
  addFrame(g, frame, frameMat);

  const cabin = new THREE.Group();
  const cabinParts = new ColoredParts();
  cabinParts.box(BRASS, 1.66, 0.14, 1.48, 0, 0.18, 0);
  cabinParts.box(TEAK, 1.66, 0.12, 1.48, 0, 2.26, 0);
  addFrame(cabin, cabinParts, frameMat);
  host.addBox(1.3, 0.05, 1.1, 0, 2.19, 0, ledWarm, cabin, false, false);
  host.addBox(1.6, 2.02, 0.04, 0, 1.22, 0.72, glassMat, cabin, false, false);
  g.add(cabin);
  host.elevatorCabinGroup = cabin;

  // Bordes hilang saat jembatan Blok B lantai 2 terpasang.
  const landing = host.liftFloor2LandingGroup;
  const rails = new ColoredParts();
  rails.box(SAGE, 2.55, 0.2, 2.0, -0.05, floor2Y + 0.08, 1.9);
  rails.box(TEAK, 2.55, 0.07, 0.07, -0.05, floor2Y + 1.0, 2.83);
  rails.box(TEAK, 0.07, 0.07, 2.0, 1.18, floor2Y + 1.0, 1.9);
  addFrame(landing, rails, frameMat);
  const panes = new THREE.InstancedMesh(new THREE.BoxGeometry(), glassMat, 2);
  panes.setMatrixAt(0, matrix.makeScale(2.48, 0.84, 0.04).setPosition(-0.05, floor2Y + 0.54, 2.83));
  panes.setMatrixAt(1, matrix.makeScale(0.04, 0.84, 1.92).setPosition(1.18, floor2Y + 0.54, 1.9));
  landing.add(panes);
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
