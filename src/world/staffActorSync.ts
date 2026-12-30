import * as THREE from 'three';
import type { GameState } from '../types';
import { isRivalSomadAtGate } from '../game/economy/roomRent';
import { quaterniusChars, type AnimatedFbxCharacter } from './QuaterniusCharacterLoader';
import { makeBadgeSprite, tagInteractable } from './kosUtils';
import { LAUNDRY_BASIC_LOT, LAUNDRY_LOT } from './laundryBounds';
import { removeAndDispose } from './disposeObject.ts';

export interface StaffActorSyncHost {
  readonly scene: THREE.Scene;
  readonly interactables: THREE.Object3D[];
  staffRig: AnimatedFbxCharacter | null;
  staffSpawning: boolean;
  rivalSomadRig: AnimatedFbxCharacter | null;
  rivalSomadSpawning: boolean;
  departingRivalSomad: { rig: AnimatedFbxCharacter; dir: 1 | -1; laneZ: number } | null;
  laundryStaffRig: AnimatedFbxCharacter | null;
  laundryStaffSpawning: boolean;
  laundryStaffBasketDirty: THREE.Group | null;
  laundryStaffBasketClean: THREE.Group | null;
  readonly onRivalArrived?: ((stage: number) => void) | null;
  removeInteractable(obj: THREE.Object3D): void;
  createLaundryBasketMesh(clean: boolean, clothesCount?: number): THREE.Group;
}

export function syncStaffActorsVisual(host: StaffActorSyncHost, state: GameState): void {
  if (state.staffHired && !host.staffRig && !host.staffSpawning) {
    host.staffSpawning = true;
    quaterniusChars
      .createKosNpc({
        gender: 'male',
        outfitStyle: 'polo',
        accessory: 'cap',
        skinColor: 0xd69e72,
        hairColor: 0x1c1917,
        shirtColor: 0x15803d,
        pantsColor: 0x1e293b,
        bodyBuild: 58,
        heightRatio: 50,
        customGlbUrl: './models/smooth/montir-staff.glb',
        customGlbHeight: 1.7,
      })
      .then((rig) => {
        host.staffSpawning = false;
        if (!state.staffHired) return;
        rig.group.position.set(0.4, 0.02, 3.8);
        rig.setWalking(true);
        const badge = makeBadgeSprite('STAF', '#16a34a');
        badge.position.set(0, 2.34, 0);
        rig.group.add(badge);
        tagInteractable(rig.group, {
          id: 'staff_kang_ujang',
          kind: 'staff_npc',
          label: 'Ngobrol dengan Kang Ujang (Penjaga Kos)',
        });
        host.interactables.push(rig.group);
        host.scene.add(rig.group);
        host.staffRig = rig;
      })
      .catch(() => {
        host.staffSpawning = false;
      });
  } else if (!state.staffHired && host.staffRig) {
    host.removeInteractable(host.staffRig.group);
    host.scene.remove(host.staffRig.group);
    host.staffRig = null;
  }

  const somadStage = state.story?.rivalSomadStage ?? 0;
  const somadShouldVisit = isRivalSomadAtGate(state);
  if (somadShouldVisit && !host.rivalSomadRig && !host.rivalSomadSpawning) {
    host.rivalSomadSpawning = true;
    quaterniusChars
      .createKosNpc({
        gender: 'male',
        outfitStyle: 'batik',
        accessory: 'glasses',
        skinColor: 0xd69e72,
        hairColor: 0x1c1917,
        shirtColor: 0x7f1d1d,
        pantsColor: 0x0f172a,
        bodyBuild: 60,
        heightRatio: 54,
        customGlbUrl: './models/smooth/juragan-somad.glb',
        customGlbHeight: 1.74,
      })
      .then((rig) => {
        host.rivalSomadSpawning = false;
        rig.group.position.set(-1.15, 0.13, 6.45);
        rig.group.rotation.y = Math.PI;
        rig.setWalking(false);
        const badge = makeBadgeSprite('RIVAL!', '#dc2626');
        badge.position.set(0, 2.38, 0);
        rig.group.add(badge);
        tagInteractable(rig.group, {
          id: 'rival_somad',
          kind: 'rival_somad',
          label: 'Temui Juragan Somad (Rival Kos Melati)',
        });
        host.interactables.push(rig.group);
        host.scene.add(rig.group);
        host.rivalSomadRig = rig;
        host.onRivalArrived?.(somadStage);
      })
      .catch(() => {
        host.rivalSomadSpawning = false;
      });
  } else if (!somadShouldVisit && host.rivalSomadRig) {
    const leavingRig = host.rivalSomadRig;
    host.removeInteractable(leavingRig.group);
    // Hapus badge merah 'RIVAL!' agar Juragan Somad jalan pergi rapi di trotoar tanpa menghilang mendadak.
    for (let i = leavingRig.group.children.length - 1; i >= 0; i--) {
      const ch = leavingRig.group.children[i];
      if (ch instanceof THREE.Sprite) leavingRig.group.remove(ch);
    }
    leavingRig.setWalking(true);
    host.departingRivalSomad = { rig: leavingRig, dir: 1, laneZ: 6.92 };
    host.rivalSomadRig = null;
  }

  const showLaundryStaff = Boolean(state.laundryStaffHired && state.sideBusiness === 'laundry');
  if (showLaundryStaff && !host.laundryStaffRig && !host.laundryStaffSpawning) {
    host.laundryStaffSpawning = true;
    quaterniusChars
      .createKosNpc({
        gender: 'female',
        outfitStyle: 'polo',
        accessory: 'none',
        skinColor: 0xe6b89c,
        hairColor: 0x1c1917,
        shirtColor: 0x0284c7,
        pantsColor: 0x1e293b,
        bodyBuild: 46,
        heightRatio: 48,
        customGlbUrl: './models/smooth/laundry-staff.glb',
        customGlbHeight: 1.62,
      })
      .then((rig) => {
        host.laundryStaffSpawning = false;
        if (!state.laundryStaffHired || state.sideBusiness !== 'laundry') return;
        const activeLot = state.upgrades.laundry_mewah ? LAUNDRY_LOT : LAUNDRY_BASIC_LOT;
        rig.group.position.set(activeLot.staffHomeX, 0.14, activeLot.staffHomeZ);
        rig.group.rotation.y = state.upgrades.laundry_mewah ? 0 : -Math.PI / 2;
        rig.setWalking(false);
        const bDirty = host.createLaundryBasketMesh(false, 4);
        bDirty.position.set(0, 0.92, 0.36);
        bDirty.visible = false;
        rig.group.add(bDirty);
        host.laundryStaffBasketDirty = bDirty;
        const bClean = host.createLaundryBasketMesh(true, 4);
        bClean.position.set(0, 0.92, 0.36);
        bClean.visible = false;
        rig.group.add(bClean);
        host.laundryStaffBasketClean = bClean;
        const badge = makeBadgeSprite('STAF LAUNDRY', '#0284c7');
        badge.position.set(0, 2.34, 0);
        rig.group.add(badge);
        tagInteractable(rig.group, {
          id: 'staff_laundry_rini',
          kind: 'staff_npc',
          label: 'Sapa Mbak Rini (Staf Penjaga Laundry)',
        });
        host.interactables.push(rig.group);
        host.scene.add(rig.group);
        host.laundryStaffRig = rig;
      })
      .catch(() => {
        host.laundryStaffSpawning = false;
      });
  } else if (!showLaundryStaff && host.laundryStaffRig) {
    host.removeInteractable(host.laundryStaffRig.group);
    removeAndDispose(host.scene, host.laundryStaffRig.group);
    host.laundryStaffRig = null;
    host.laundryStaffBasketDirty = null;
    host.laundryStaffBasketClean = null;
  }
}
