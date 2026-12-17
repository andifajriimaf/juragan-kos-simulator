import * as THREE from 'three';
import type { GameState } from '../types';
import { quaterniusChars, type AnimatedFbxCharacter } from './QuaterniusCharacterLoader';
import { pickDynamicTenantGlb, pickUniqueTenantGlbForRoom } from './tenantModels';
import { makeBadgeSprite, tagInteractable } from './kosUtils';
import { removeAndDispose } from './disposeObject';

const FLOOR2_Y = 3.28;

export interface VisitorTrashRoomSlot {
  readonly centerX: number;
  tenantRig: AnimatedFbxCharacter | null;
  tenantBadge: THREE.Sprite | null;
  tenantRoam?: unknown;
  readonly leakPuddle: THREE.Object3D;
  readonly brokenAlertSprite: THREE.Object3D;
  readonly darknessBox: THREE.Object3D;
}

export interface VisitorsAndTrashSyncHost {
  readonly scene: THREE.Scene;
  readonly rooms: ReadonlyArray<VisitorTrashRoomSlot>;
  readonly tenantIds: (string | null)[];
  readonly wifiLedMat: THREE.MeshStandardMaterial;
  readonly wifiAlertSprite: THREE.Sprite;
  readonly trashMeshes: Map<string, THREE.Group>;
  readonly interactables: THREE.Object3D[];
  readonly isRaining: boolean;
  prospectiveId: string | null;
  prospectiveRig: AnimatedFbxCharacter | null;
  prospectiveBadge: THREE.Sprite | null;
  prospectiveEntryDir: -1 | 1;
  prospectivePhase:
    | 'none'
    | 'arriving_sidewalk'
    | 'arriving_gate'
    | 'walking_to_yard'
    | 'waiting'
    | 'touring_room'
    | 'returning_from_tour';
  departingProspective: { rig: AnimatedFbxCharacter; stage: number; exitX: number } | null;
  nightGuestRig: AnimatedFbxCharacter | null;
  nightGuestArrival?: { stage: 0 | 1 | 2; targetX: number; targetZ: number } | null;
  nightGuestSpawning: boolean;
  nightGuestReqId: number;
  departingNightGuest: { rig: AnimatedFbxCharacter; stage: 0 | 1 } | null;
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.Material;
  removeInteractable(obj: THREE.Object3D): void;
  isFemaleName(name: string, hasHijab?: boolean): boolean;
  logAssetError(context: string, err: unknown): void;
}

export function syncVisitorsAndTrashVisuals(
  host: VisitorsAndTrashSyncHost,
  state: GameState
): void {
  cleanupLeftoverTenantRigs(host, state);
  syncWifiLedVisual(host, state);
  syncTrashVisuals(host, state);
  syncProspectiveVisual(host, state);
  syncNightGuestVisual(host, state);
}

function cleanupLeftoverTenantRigs(host: VisitorsAndTrashSyncHost, state: GameState): void {
  for (let idx = state.rooms.length; idx < host.rooms.length; idx++) {
    const rv = host.rooms[idx];
    if (!rv) continue;
    if (rv.tenantRig) {
      host.removeInteractable(rv.tenantRig.group);
      rv.tenantRig.group.parent?.remove(rv.tenantRig.group);
      rv.tenantRig = null;
      rv.tenantBadge = null;
      rv.tenantRoam = undefined;
    }
    host.tenantIds[idx] = null;
    rv.leakPuddle.visible = false;
    rv.brokenAlertSprite.visible = false;
    rv.darknessBox.visible = false;
  }
}

function syncWifiLedVisual(host: VisitorsAndTrashSyncHost, state: GameState): void {
  if (state.wifiBroken) {
    host.wifiLedMat.color.setHex(0xef4444);
    host.wifiLedMat.emissive.setHex(0xef4444);
    host.wifiAlertSprite.visible = true;
  } else {
    host.wifiLedMat.color.setHex(0x22c55e);
    host.wifiLedMat.emissive.setHex(0x22c55e);
    host.wifiAlertSprite.visible = false;
  }
}

function syncTrashVisuals(host: VisitorsAndTrashSyncHost, state: GameState): void {
  const activeIds = new Set<string>();
  for (const spot of state.trashSpots) {
    if (!spot.active) continue;
    activeIds.add(spot.id);
    if (!host.trashMeshes.has(spot.id)) {
      const tg = new THREE.Group();
      const trashRoom = spot.roomIndex !== null ? state.rooms[spot.roomIndex] : null;
      const trashY =
        trashRoom?.floor === 2
          ? FLOOR2_Y
          : trashRoom?.block === 'B' || (spot.z < -1.0 && spot.x > 9.8)
            ? 0.215
            : spot.roomIndex !== null || (spot.z < -1.0 && spot.x >= -6.6 && spot.x <= 6.6)
              ? 0.145
              : 0.04;
      tg.position.set(spot.x, trashY, spot.z);
      const bag = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), host.mat(0x475569));
      bag.scale.set(1, 0.85, 1);
      bag.position.set(0, 0.18, 0);
      bag.castShadow = true;
      tg.add(bag);
      const paper = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), host.mat(0xfef3c7));
      paper.position.set(0.22, 0.09, 0.12);
      tg.add(paper);
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 10), host.mat(0x38bdf8, 0.3));
      bottle.position.set(-0.18, 0.11, 0.15);
      bottle.rotation.z = 0.4;
      tg.add(bottle);

      tagInteractable(tg, {
        id: `trash_${spot.id}`,
        kind: 'trash',
        trashId: spot.id,
        label: 'Bersihkan Sampah (+Rp 15.000 & +Rating)',
      });
      host.scene.add(tg);
      host.interactables.push(tg);
      host.trashMeshes.set(spot.id, tg);
    }
  }
  for (const [id, group] of host.trashMeshes.entries()) {
    if (!activeIds.has(id)) {
      host.removeInteractable(group);
      removeAndDispose(host.scene, group);
      host.trashMeshes.delete(id);
    }
  }
}

function syncProspectiveVisual(host: VisitorsAndTrashSyncHost, state: GameState): void {
  const pId = state.prospectiveTenant ? state.prospectiveTenant.id : null;
  if (host.prospectiveId !== pId) {
    if (host.prospectiveRig) {
      host.removeInteractable(host.prospectiveRig.group);
      if (host.prospectiveBadge) host.prospectiveBadge.visible = false;
      host.prospectiveRig.playGesture?.('shake', 0.85);
      if (host.departingProspective) {
        removeAndDispose(host.scene, host.departingProspective.rig.group);
      }
      host.departingProspective = {
        rig: host.prospectiveRig,
        stage: 0,
        exitX: host.prospectiveEntryDir * 22.0,
      };
      host.prospectiveRig = null;
      host.prospectiveBadge = null;
    }
    host.prospectiveId = pId;
    if (state.prospectiveTenant) {
      const pt = state.prospectiveTenant;
      const female = host.isFemaleName(pt.name, pt.hasHijab);
      const outfitStyle =
        pt.archetype === 'karyawan' || pt.archetype === 'wfh'
          ? 'batik'
          : pt.archetype === 'gamer' || pt.archetype === 'desainer'
            ? 'hoodie'
            : pt.archetype === 'kreator'
              ? 'shirt'
              : 'polo';
      const bodyBuild = 20 + ((pt.name.length * 17) % 68);
      const heightRatio = 30 + ((pt.name.charCodeAt(0) * 13) % 55);
      const entryDir: -1 | 1 = Math.random() < 0.5 ? -1 : 1;
      const usedRoomGlbs = new Set<string>();
      state.rooms.forEach((rm, rIdx) => {
        if (rm.tenant) usedRoomGlbs.add(pickUniqueTenantGlbForRoom(state.rooms, rIdx).url);
      });
      const customGlb = pickDynamicTenantGlb(pt.name, female, pt.archetype, usedRoomGlbs);
      quaterniusChars
        .createAsync({
          gender: female ? 'female' : 'male',
          outfitStyle,
          bodyBuild,
          heightRatio,
          accessory: pt.hasCap ? 'cap' : pt.archetype === 'karyawan' || pt.archetype === 'wfh' ? 'glasses' : 'none',
          skinColor: pt.skinColor,
          hairColor: pt.hairColor,
          shirtColor: pt.shirtColor,
          pantsColor: pt.pantsColor,
          customGlbUrl: customGlb.url,
          customGlbHeight: customGlb.height,
        })
        .then((rig) => {
          if (host.prospectiveId !== pId) return;
          rig.group.position.set(entryDir * 17.5, 0.13, 6.92);
          rig.group.rotation.y = entryDir < 0 ? Math.PI / 2 : -Math.PI / 2;
          rig.setWalking(true);
          const badge = makeBadgeSprite('?', '#f59e0b');
          badge.position.set(0, 2.15, 0);
          rig.group.add(badge);
          tagInteractable(rig.group, {
            id: 'prospective_tenant',
            kind: 'prospective',
            label: `Wawancara Calon Anak Kos: ${pt.name}`,
          });
          host.scene.add(rig.group);
          host.interactables.push(rig.group);
          host.prospectiveRig = rig;
          host.prospectiveBadge = badge;
          host.prospectiveEntryDir = entryDir;
          host.prospectivePhase = 'arriving_sidewalk';
        })
        .catch((err) => host.logAssetError('Gagal memuat calon anak kos:', err));
    }
  }
}

function syncNightGuestVisual(host: VisitorsAndTrashSyncHost, state: GameState): void {
  if (state.nightGuest.active && !host.nightGuestRig && !host.nightGuestSpawning) {
    host.nightGuestSpawning = true;
    const ngReqId = ++host.nightGuestReqId;
    const rx = host.rooms[state.nightGuest.roomIndex]?.centerX ?? 0;
    const guestName = state.nightGuest.name;
    quaterniusChars
      .createAsync({
        gender: 'male',
        outfitStyle: 'hoodie',
        bodyBuild: 68,
        heightRatio: 58,
        accessory: 'cap',
        skinColor: 0xe0ac69,
        hairColor: 0x1c1917,
        shirtColor: 0x27272a,
        pantsColor: 0x3f3f46,
        customGlbUrl: './models/smooth/tamu-malam.glb',
        customGlbHeight: 1.68,
      })
      .then((ng) => {
        host.nightGuestSpawning = false;
        if (ngReqId !== host.nightGuestReqId || !state.nightGuest.active) return;
        const entryDir: -1 | 1 = Math.random() < 0.5 ? -1 : 1;
        ng.group.position.set(entryDir * 17.5, 0.13, 6.92);
        ng.group.rotation.y = entryDir < 0 ? Math.PI / 2 : -Math.PI / 2;
        ng.setWalking(true);
        const badge = makeBadgeSprite('!', '#ea580c');
        badge.position.set(0, 2.15, 0);
        ng.group.add(badge);
        tagInteractable(ng.group, {
          id: 'night_guest',
          kind: 'night_guest',
          label: `Tegur & Usir Tamu Jam Malam (${guestName})`,
        });
        ng.setUmbrella(host.isRaining, 0x334155);
        host.scene.add(ng.group);
        host.interactables.push(ng.group);
        host.nightGuestRig = ng;
        host.nightGuestArrival = { stage: 0, targetX: rx + 0.8, targetZ: -2.2 };
      })
      .catch(() => {
        host.nightGuestSpawning = false;
      });
  } else if (!state.nightGuest.active && host.nightGuestRig) {
    host.removeInteractable(host.nightGuestRig.group);
    host.nightGuestRig.setWalking(true);
    host.departingNightGuest = { rig: host.nightGuestRig, stage: 0 };
    host.nightGuestRig = null;
    host.nightGuestArrival = null;
  }
}

