import * as THREE from 'three';
import type { GameState } from '../types';
import type { AnimatedFbxCharacter } from './QuaterniusCharacterLoader';

export interface PlayerCarryRoomSlot {
  centerX: number;
  baseY: number;
}

export interface PlayerCarryVisualsHost {
  readonly scene: THREE.Scene;
  readonly playerRoot: THREE.Group;
  readonly playerRig: AnimatedFbxCharacter | null;
  readonly rooms: ReadonlyArray<PlayerCarryRoomSlot>;
  playerLaundryBasket: THREE.Group | null;
  playerBasketDirtyGroup: THREE.Group | null;
  playerBasketCleanGroup: THREE.Group | null;
  playerCarryPkgGroup: THREE.Group | null;
  playerCarryKresekGroup: THREE.Group | null;
  doorDroppedKresekGroup: THREE.Group | null;
  doorDroppedPkgGroup: THREE.Group | null;
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.Material;
  createLaundryBasketMesh(clean: boolean, clothesCount?: number): THREE.Group;
}

function buildKresekMesh(host: PlayerCarryVisualsHost): THREE.Group {
  const kg = new THREE.Group();
  const bagMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.42,
    metalness: 0.05,
    transparent: true,
    opacity: 0.92,
  });
  const knotMat = host.mat(0xdc2626, 0.45);
  const boxMat = host.mat(0xf8fafc, 0.72);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.145, 0.24, 10), bagMat);
  body.position.y = 0.12;
  body.scale.set(1.08, 1.0, 0.78);
  kg.add(body);
  const styro = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.14), boxMat);
  styro.position.y = 0.08;
  kg.add(styro);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.075, 0.06, 8), knotMat);
  neck.position.y = 0.255;
  kg.add(neck);
  const handleL = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 6, 10, Math.PI), bagMat);
  handleL.position.set(-0.025, 0.29, 0);
  handleL.rotation.z = 0.25;
  kg.add(handleL);
  const handleR = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 6, 10, Math.PI), bagMat);
  handleR.position.set(0.025, 0.29, 0);
  handleR.rotation.z = -0.25;
  kg.add(handleR);
  return kg;
}

/** Menyinkronkan visual 3D bawaan Juragan (keranjang laundry, paket Ojol, kresek Bu Dewi) dan titipan di depan pintu kamar. */
export function syncPlayerCarryPropsVisuals(host: PlayerCarryVisualsHost, state: GameState): void {
  if (!host.playerLaundryBasket) {
    const holder = new THREE.Group();
    holder.position.set(0, 0.92, 0.34);
    const dirty = host.createLaundryBasketMesh(false);
    const clean = host.createLaundryBasketMesh(true);
    holder.add(dirty);
    holder.add(clean);
    holder.visible = false;
    host.playerRoot.add(holder);
    host.playerLaundryBasket = holder;
    host.playerBasketDirtyGroup = dirty;
    host.playerBasketCleanGroup = clean;
  }

  const held = state.laundry?.held ?? null;
  const carryingPkg = Boolean(state.ojolOrder?.active && state.ojolOrder.pickedUp && !state.ojolOrder.placedAtDoor);
  const carryingKresek = Boolean(state.buDewiOrder && state.buDewiOrder.pickedUp && !state.buDewiOrder.placedAtDoor);

  if (!host.playerCarryPkgGroup) {
    const pg = new THREE.Group();
    pg.position.set(0, 1.11, 0.33);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.26), host.mat(0xd99b52, 0.82));
    pg.add(box);
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.035, 0.06), host.mat(0x92400e, 0.7));
    tape.position.y = 0.095;
    pg.add(tape);
    const label = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.01, 0.09), host.mat(0xf8fafc, 0.5));
    label.position.set(0.06, 0.112, 0.05);
    pg.add(label);
    pg.visible = false;
    host.playerRoot.add(pg);
    host.playerCarryPkgGroup = pg;
  }
  host.playerCarryPkgGroup.visible = carryingPkg && !held;
  if (host.playerCarryPkgGroup.visible) {
    const isRainCarry = state.weather === 'rain' && host.playerRoot.position.z > -3.15;
    host.playerCarryPkgGroup.position.set(isRainCarry ? 0.08 : 0, 1.11, 0.33);
  }

  if (!host.playerCarryKresekGroup) {
    const kg = buildKresekMesh(host);
    kg.position.set(0.0, 0.84, 0.46);
    kg.visible = false;
    host.playerRoot.add(kg);
    host.playerCarryKresekGroup = kg;
  }
  host.playerCarryKresekGroup.visible = carryingKresek && !held && !carryingPkg;
  if (host.playerCarryKresekGroup.visible) {
    const isRainKresek = state.weather === 'rain' && host.playerRoot.position.z > -3.15;
    // Align top handles (y + 0.29m) directly into the outstretched hand(s) instead of floating near the waist
    host.playerCarryKresekGroup.position.set(isRainKresek ? 0.18 : 0.0, isRainKresek ? 0.8 : 0.84, isRainKresek ? 0.44 : 0.46);
  }

  if (!host.doorDroppedKresekGroup) {
    const dkg = buildKresekMesh(host);
    dkg.visible = false;
    host.scene.add(dkg);
    host.doorDroppedKresekGroup = dkg;
  }
  const showDoorKresek = Boolean(state.buDewiOrder && state.buDewiOrder.placedAtDoor);
  if (showDoorKresek && state.buDewiOrder) {
    const targetRv = host.rooms[state.buDewiOrder.roomIndex];
    if (targetRv) {
      host.doorDroppedKresekGroup.position.set(targetRv.centerX - 0.56, targetRv.baseY + 0.16, -3.12);
      host.doorDroppedKresekGroup.visible = true;
    } else {
      host.doorDroppedKresekGroup.visible = false;
    }
  } else {
    host.doorDroppedKresekGroup.visible = false;
  }

  if (!host.doorDroppedPkgGroup) {
    const dg = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.28), host.mat(0xd99b52, 0.82));
    box.position.y = 0.12;
    dg.add(box);
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.035, 0.065), host.mat(0x92400e, 0.7));
    tape.position.y = 0.225;
    dg.add(tape);
    const label = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.01, 0.09), host.mat(0xf8fafc, 0.5));
    label.position.set(0.06, 0.242, 0.05);
    dg.add(label);
    dg.visible = false;
    host.scene.add(dg);
    host.doorDroppedPkgGroup = dg;
  }
  const showDoorPkg = Boolean(state.ojolOrder?.active && state.ojolOrder.placedAtDoor);
  if (showDoorPkg) {
    const targetRv = host.rooms[state.ojolOrder.roomIndex];
    if (targetRv) {
      host.doorDroppedPkgGroup.position.set(targetRv.centerX + 0.56, targetRv.baseY + 0.16, -3.12);
      host.doorDroppedPkgGroup.visible = true;
    } else {
      host.doorDroppedPkgGroup.visible = false;
    }
  } else {
    host.doorDroppedPkgGroup.visible = false;
  }

  host.playerLaundryBasket.visible = Boolean(held);
  host.playerRig?.setCarrying(Boolean(held) || carryingPkg || carryingKresek);
  if (held && host.playerBasketDirtyGroup && host.playerBasketCleanGroup) {
    host.playerBasketDirtyGroup.visible = !held.clean;
    host.playerBasketCleanGroup.visible = held.clean;
  }
}
