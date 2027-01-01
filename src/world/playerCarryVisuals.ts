import { removeAndDispose } from './disposeObject.ts';
import { laundryLoad } from './laundryTierProps.ts';
import * as THREE from 'three';
import type { GameState } from '../types';
import type { AnimatedFbxCharacter } from './QuaterniusCharacterLoader';
import { createDetailedKresekMesh, createDetailedParcelMesh } from './handPropMeshes';

export interface PlayerCarryRoomSlot {
  centerX: number;
  baseY: number;
}

export interface PlayerCarryVisualsHost {
  readonly scene: THREE.Scene;
  readonly playerRoot: THREE.Group;
  readonly playerRig: AnimatedFbxCharacter | null;
  readonly rooms: ReadonlyArray<PlayerCarryRoomSlot>;
  readonly carryingPlant?: boolean;
  playerLaundryBasket: THREE.Group | null;
  playerBasketDirtyGroup: THREE.Group | null;
  playerBasketCleanGroup: THREE.Group | null;
  playerCarryPkgGroup: THREE.Group | null;
  playerCarryKresekGroup: THREE.Group | null;
  doorDroppedKresekGroup: THREE.Group | null;
  doorDroppedPkgGroup: THREE.Group | null;
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.Material;
}

// Reusable scratch vector to keep per-frame hand tracking at zero GPU/heap allocations
const _kresekHandPos = new THREE.Vector3();

/** Per-frame zero-allocation hand tracker so the 1-hand kresek hangs cleanly below the fingertips with subtle walk sway. */
export function updatePlayerCarryKresekHand(
  kg: THREE.Group | null,
  rig: AnimatedFbxCharacter | null,
  elapsed: number,
  isRainOutside: boolean
): void {
  if (!kg || !kg.visible || !rig?.getHandPosition) return;
  const side: 'left' | 'right' = isRainOutside ? 'left' : 'right';
  if (rig.getHandPosition(side, _kresekHandPos)) {
    const xSign = side === 'right' ? -1 : 1;
    kg.position.set(_kresekHandPos.x + xSign * 0.015, _kresekHandPos.y - 0.305, _kresekHandPos.z + 0.02);
    const sway = rig.isWalking ? 0.12 : 0.02;
    kg.rotation.set(Math.sin(elapsed * 6.5) * sway, 0, Math.cos(elapsed * 6.5) * sway * 0.4);
  }
}

/** Menyinkronkan visual 3D bawaan Juragan (keranjang laundry, paket Ojol, kresek Bu Dewi) dan titipan di depan pintu kamar. */
export function syncPlayerCarryPropsVisuals(host: PlayerCarryVisualsHost, state: GameState): void {
  const matFn = (c: number, r?: number, m?: THREE.Texture) => host.mat(c, r, m);

  const premium = Boolean(state.upgrades.laundry_mewah);
  if (host.playerLaundryBasket && host.playerLaundryBasket.userData.luxury !== premium) {
    removeAndDispose(host.playerRoot, host.playerLaundryBasket);
    host.playerLaundryBasket = null;
  }
  if (!host.playerLaundryBasket) {
    const holder = new THREE.Group();
    holder.position.set(0, 0.92, 0.34);
    holder.userData.luxury = premium;
    const dirty = laundryLoad(premium, false);
    const clean = laundryLoad(premium, true);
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
    const pg = createDetailedParcelMesh(matFn, 0.32, 0.22, 0.26);
    pg.position.set(0, 1.17, 0.34);
    pg.visible = false;
    host.playerRoot.add(pg);
    host.playerCarryPkgGroup = pg;
  }
  host.playerCarryPkgGroup.visible = carryingPkg && !held;
  if (host.playerCarryPkgGroup.visible) {
    const isRainCarry = state.weather === 'rain' && host.playerRoot.position.z > -3.15;
    host.playerCarryPkgGroup.position.set(isRainCarry ? 0.08 : 0, 1.17, 0.34);
  }

  if (!host.playerCarryKresekGroup) {
    const kg = createDetailedKresekMesh(matFn);
    kg.position.set(-0.27, 0.56, 0.22);
    kg.visible = false;
    host.playerRoot.add(kg);
    host.playerCarryKresekGroup = kg;
  }
  const showKresek = carryingKresek && !held && !carryingPkg;
  host.playerCarryKresekGroup.visible = showKresek;
  if (showKresek) {
    const isRainKresek = state.weather === 'rain' && host.playerRoot.position.z > -3.15;
    // Fallback position before the next per-frame bone sync runs
    host.playerCarryKresekGroup.position.set(isRainKresek ? 0.27 : -0.27, 0.56, 0.22);
  }

  if (!host.doorDroppedKresekGroup) {
    const dkg = createDetailedKresekMesh(matFn);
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
    const dg = createDetailedParcelMesh(matFn, 0.34, 0.24, 0.28);
    dg.visible = false;
    host.scene.add(dg);
    host.doorDroppedPkgGroup = dg;
  }
  const showDoorPkg = Boolean(state.ojolOrder?.active && state.ojolOrder.placedAtDoor);
  if (showDoorPkg) {
    const targetRv = host.rooms[state.ojolOrder.roomIndex];
    if (targetRv) {
      host.doorDroppedPkgGroup.position.set(targetRv.centerX + 0.56, targetRv.baseY + 0.28, -3.12);
      host.doorDroppedPkgGroup.visible = true;
    } else {
      host.doorDroppedPkgGroup.visible = false;
    }
  } else {
    host.doorDroppedPkgGroup.visible = false;
  }

  host.playerLaundryBasket.visible = Boolean(held);
  const carryAny = Boolean(held) || carryingPkg || carryingKresek || Boolean(host.carryingPlant);
  host.playerRig?.setCarrying(carryAny, showKresek && !host.carryingPlant ? 'one_hand' : 'two_hand');
  if (held && host.playerBasketDirtyGroup && host.playerBasketCleanGroup) {
    host.playerBasketDirtyGroup.visible = !held.clean;
    host.playerBasketCleanGroup.visible = held.clean;
  }
}
