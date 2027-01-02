// Sinkronisasi tampilan kamar & penghuni: cat/lampu kamar, furnitur, pembuatan rig
// penghuni, penempatan aktivitas (tidur, taman, kios, halaman), badge emosi, & HP.
// Dipisah dari KosWorld; host menyediakan state aktor & aksi pemanggil.

import { roomFronts, seatedViews } from './roomSight.ts';
import { seatOnBed } from './tenantSeating.ts';
import * as THREE from 'three';
import type { FurnitureType, GameState } from '../types';
import { ALL_FURNITURE_TYPES } from '../game/core/furniture';
import { getWallPaint } from '../data/data';
import { disposeSprite, makeBadgeSprite, tagInteractable } from './kosUtils';
import { quaterniusChars } from './QuaterniusCharacterLoader';
import { pickUniqueTenantGlbForRoom } from './tenantModels';
import { findFreeBenchSeat, getYardBenchSeats } from './tenantRoam';
import {
  getSkybridgeJunctionWaypoint,
  getStairwayDownWaypoints,
  getStairwayUpWaypoints,
} from './tenantWaypoints';
import { FLOOR2_Y, type RoomVisuals } from './KosWorld';
import { canRequestTenantVisual, startTenantVisualRequest, isTenantVisualRequestCurrent, failTenantVisualRequest, clearTenantVisualSlot, clearTenantBadge, syncTenantBadgeSprite } from './tenantVisualState';
import { isRoomLeakActive } from './roomDamageFx';
import { applyRoomStatusIndicator, resolveRoomStatusVisual } from './roomStatusIndicator';

type RoomState = GameState['rooms'][number];

/** Bagian KosWorld yang dibaca & ditulis sinkronisasi kamar/penghuni. */
export interface RoomTenantSyncHost {
  readonly scene: THREE.Scene;
  readonly interactables: THREE.Object3D[];
  readonly blockBGroup: THREE.Group;
  readonly blockBSecondFloorGroup: THREE.Group;
  readonly secondFloorGroup: THREE.Group;
  readonly tamanMewahGroup: THREE.Group;
  readonly tenantIds: (string | null)[];
  readonly tenantGlbByRoom: ({ url: string; height: number } | null)[];
  readonly tenantPlacementKeys: Array<string | null>;
  readonly movingInTenant: { readonly roomIndex: number } | null;
  /** True saat gameplay sudah mulai (bukan title/boot). Dipakai lazy-load (#4). */
  isGameStarted(): boolean;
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
  isFemaleName(name: string, hasHijab: boolean, gender?: 'male' | 'female'): boolean;
  removeInteractable(obj: THREE.Object3D): void;
  collectOccupiedBenchSeats(excludeRoomIdx: number, includePlayer: boolean): [number, number, number][];
  pushKolamSafeWaypoints(
    wps: { x: number; y: number; z: number }[],
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number
  ): void;
  buildExitRoomWaypoints(rv: RoomVisuals, spot: [number, number, number]): { x: number; y: number; z: number }[];
  logAssetError(context: string, err: unknown): void;
}

export function syncRoomShellState(
  host: RoomTenantSyncHost,
  state: GameState,
  rState: RoomState,
  idx: number,
  rv: RoomVisuals
): { hasBrokenItem: boolean; hasRepairComplaint: boolean } {
  // Sync wall paint color & dark state immediately!
  const paintId = rState.wallPaint ?? 'krem';
  const roomLampOn = rState.lampOn !== false;
  const bathLampOn = rState.bathLampOn !== false;
  const lampFault = Boolean(
    rState.lampBroken ||
      (rState.tenant?.complaint &&
        !rState.tenant.complaint.resolved &&
        rState.tenant.complaint.kind === 'mati_lampu')
  );
  const darkState: 'normal' | 'off' | 'broken' = lampFault
    ? 'broken'
    : !roomLampOn
      ? 'off'
      : 'normal';
  if (rv.currentPaint !== paintId || rv.lastDarkState !== darkState) {
    rv.currentPaint = paintId;
    rv.lastDarkState = darkState;
    const paintInfo = getWallPaint(paintId);
    rv.wallMat.color.setHex(paintInfo.hex);
    if (darkState === 'broken') {
      rv.wallMat.color.multiplyScalar(0.16);
    } else if (darkState === 'off') {
      rv.wallMat.color.multiplyScalar(0.45);
    }
  }

  rv.door.targetAngle = rState.doorOpen ? -Math.PI * 0.52 : 0;
  rv.bathDoor.targetAngle = rState.bathDoorOpen ? -Math.PI * 0.52 : 0;

  if (lampFault) {
    rv.bulbMat.emissive.setHex(0x450a0a);
    rv.bulbMat.emissiveIntensity = 0.22;
    rv.ceilingLight.intensity = 0;
    rv.darknessBox.visible = true;
    (rv.darknessBox.material as THREE.MeshBasicMaterial).opacity = 0.76;
  } else if (!roomLampOn) {
    rv.bulbMat.emissive.setHex(0x334155);
    rv.bulbMat.emissiveIntensity = 0.05;
    rv.ceilingLight.intensity = 0.02;
    rv.darknessBox.visible = true;
    (rv.darknessBox.material as THREE.MeshBasicMaterial).opacity = 0.42;
  } else {
    rv.bulbMat.emissive.setHex(0xfde047);
    rv.bulbMat.emissiveIntensity = 0.65;
    rv.ceilingLight.intensity = state.timeOfDay >= 17 || state.timeOfDay < 6.5 ? 1.35 : 0.65;
    rv.darknessBox.visible = false;
  }
  if (lampFault || !bathLampOn) {
    rv.bathBulbMat.emissive.setHex(0x334155);
    rv.bathBulbMat.emissiveIntensity = 0.05;
    rv.bathLight.intensity = 0.02;
  } else {
    rv.bathBulbMat.emissive.setHex(0xfef9c3);
    rv.bathBulbMat.emissiveIntensity = 0.7;
    rv.bathLight.intensity = state.timeOfDay >= 17 || state.timeOfDay < 6.5 ? 1.05 : 0.48;
  }

  for (const ft of ALL_FURNITURE_TYPES) {
    const installed = Boolean(rState.furniture[ft]);
    // If upgraded bed/desk is installed, hide basic counterpart so they don't overlap!
    const hiddenByUpgrade =
      (ft === 'kasur' && Boolean(rState.furniture.kasur_mewah)) ||
      (ft === 'meja' && Boolean(rState.furniture.meja_bagus));
    const shouldShow = installed && !hiddenByUpgrade;
    rv.furnitureMeshes[ft].userData.installed = shouldShow;
    rv.furnitureMeshes[ft].visible = shouldShow && !rv.interiorCulled;
    // Keep the upgrade target raycastable without painting the blue box over installed furniture.
    const occupied = hiddenByUpgrade ||
      (ft === 'kasur_mewah' && rState.furniture.kasur) ||
      (ft === 'meja_bagus' && rState.furniture.meja);
    const slot = rv.slotMeshes[ft];
    slot.visible = !installed && (state.inventory[ft] ?? 0) > 0;
    if (!Array.isArray(slot.material)) slot.material.visible = !occupied;
  }

  // 6.1.3: lampu + ikon status kamar di depan pintu (rusak/kotor/terisi/kosong).
  if (rv.statusIndicator) {
    applyRoomStatusIndicator(rv.statusIndicator, resolveRoomStatusVisual(rState, idx, state.trashSpots));
  }

  // 3D visual feedback for broken furniture (<30% condition) & active leak/repair complaints
  const hasBrokenItem = Object.entries(rState.furnitureCondition || {}).some(
    ([k, v]) => Boolean(rState.furniture[k as FurnitureType]) && typeof v === 'number' && v < 30
  );
  const hasRepairComplaint = isRoomLeakActive(rState);
  rv.leakPuddle.visible = hasRepairComplaint;
  rv.leakDropsGroup.visible = hasRepairComplaint;
  rv.brokenAlertSprite.visible = hasBrokenItem || hasRepairComplaint;

  const wantedId = rState.tenant ? rState.tenant.id : null;
  if (host.tenantIds[idx] !== wantedId) {
    // Lazy-load (#4): jangan muat GLB tenant saat boot/title; tunggu gameplay mulai.
    if (wantedId && !host.isGameStarted()) {
      return { hasBrokenItem, hasRepairComplaint };
    }
    if (wantedId && !canRequestTenantVisual(rv, wantedId, performance.now())) {
      return { hasBrokenItem, hasRepairComplaint };
    }
    clearTenantVisualSlot(rv, obj => host.removeInteractable(obj), disposeSprite);
    host.tenantPlacementKeys[idx] = null;
    host.tenantIds[idx] = wantedId;
    if (!rState.tenant) {
      host.tenantGlbByRoom[idx] = null;
    }
    if (rState.tenant) {
      const t = rState.tenant;
      const female = host.isFemaleName(t.name, t.hasHijab, t.gender);
      const outfitStyle =
        t.archetype === 'karyawan' || t.archetype === 'wfh'
          ? 'batik'
          : t.archetype === 'gamer' || t.archetype === 'desainer'
          ? 'hoodie'
          : t.archetype === 'kreator'
          ? 'shirt'
          : 'polo';
      const bodyBuild = 20 + ((t.name.length * 17) % 68);
      const heightRatio = 30 + ((t.name.charCodeAt(0) * 13) % 55);
      const customGlb = pickUniqueTenantGlbForRoom(state.rooms, idx);
      host.tenantGlbByRoom[idx] = customGlb;
      const request = startTenantVisualRequest(rv);
      quaterniusChars
        .createKosNpc({
          gender: female ? 'female' : 'male',
          outfitStyle,
          bodyBuild,
          heightRatio,
          accessory: t.hasCap ? 'cap' : t.archetype === 'karyawan' || t.archetype === 'wfh' ? 'glasses' : 'none',
          skinColor: t.skinColor,
          hairColor: t.hairColor,
          shirtColor: t.shirtColor,
          pantsColor: t.pantsColor,
          customGlbUrl: customGlb.url,
          customGlbHeight: customGlb.height,
        })
        .then((rig) => {
          if (!host.isGameStarted() || host.tenantIds[idx] !== wantedId || !isTenantVisualRequestCurrent(rv, request)) {
            rig.dispose?.();
            return;
          }
          rig.group.position.set(rv.centerX - 0.15, rv.baseY + 0.16, -5.05);
          tagInteractable(rig.group, {
            id: `tenant_${idx}`,
            kind: 'tenant',
            roomIndex: idx,
            label: `Ngobrol / Tagih Sewa: ${t.name}`,
          });
          const parentObj =
            rState.floor === 2
              ? rState.block === 'B'
                ? host.blockBSecondFloorGroup
                : host.secondFloorGroup
              : rState.block === 'B'
              ? host.blockBGroup
              : host.scene;
          if ((rState.tenant?.activity || 'in_room') === 'in_room' && !rState.invitedIn &&
              (rState.furniture.kasur || rState.furniture.kasur_mewah)) {
            seatOnBed(rig, rv.furnitureMeshes, rState.furniture.kasur_mewah);
          }
          if (host.movingInTenant && host.movingInTenant.roomIndex === idx) {
            rig.group.visible = false;
          }
          parentObj.add(rig.group);
          host.interactables.push(rig.group);
          rv.tenantRig = rig;
          const front = roomFronts.get(rv.frontWallGroup);
          if (front) {
            front.hidden = false;
            front.phone = undefined;
            seatedViews.set(rig.group, front);
          }
        })
        .catch((err) => {
          if (!host.isGameStarted() || host.tenantIds[idx] !== wantedId ||
              !failTenantVisualRequest(rv, request, t.id, performance.now())) return;
          host.tenantIds[idx] = null;
          host.tenantGlbByRoom[idx] = null;
          host.logAssetError('Gagal memuat anak kos:', err);
        });
    }
  }
  return { hasBrokenItem, hasRepairComplaint };
}

export function syncTenantPlacementState(
  host: RoomTenantSyncHost,
  state: GameState,
  rState: RoomState,
  idx: number,
  rv: RoomVisuals,
  hasBrokenItem: boolean,
  hasRepairComplaint: boolean
): void {
  const tenantAct = rState.tenant ? (rState.tenant.activity || 'in_room') : null;
  if (rv.doorSandals) {
    rv.doorSandals.visible = tenantAct === 'in_room' || tenantAct === 'sleeping';
  }
  if (rv.tenantRig && rState.tenant) {
    const act = rState.tenant.activity || 'in_room';
    // Rebuilding waypoints is the allocation-heavy part of placement; when the tenant's
    // activity/room context is unchanged and a roam state already exists, only the badge
    // needs refreshing (movement itself is driven per-frame by updateRoamWalking).
    const placementKey = `${act}|${rState.invitedIn ? 1 : 0}|${rState.doorOpen ? 1 : 0}|${rState.floor}|${rState.block}`;
    if (rv.tenantRoam && host.tenantPlacementKeys[idx] === placementKey) {
      if (act === 'out') clearTenantBadge(rv, disposeSprite);
      else syncTenantBadgeFor(host, state, rState, rv, act, hasBrokenItem, hasRepairComplaint);
      return;
    }
    const wasOut = host.tenantPlacementKeys[idx]?.startsWith('out|');
    host.tenantPlacementKeys[idx] = placementKey;
    // Resume at the end of the actual exit route, then use the existing gate/stairs path home.
    if (wasOut && act === 'in_room' && !rv.tenantRig.group.visible && !rv.tenantRoam &&
        rv.tenantRig.group.position.z > 5.9) {
      rv.tenantRoam = {
        mode: 'walking_to_room', waypoints: [], wpIdx: 0,
        timer: 0, faceYaw: 0, doorAutoClose: false,
      };
    }

    // Dynamic tenant activity placement (in_room, sleeping, out, garden_bench, shopping_kios, chatting_yard, strolling_yard, waiting_ojol)
    let walkingBackToRoom = false;
    if (act === 'waiting_ojol') {
      rv.tenantRig.setSitting(false);
      rv.tenantRoam = undefined;
      rv.tenantRig.group.position.set(1.2, 0.001, 4.95);
      rv.tenantRig.group.rotation.set(0, 0, 0);
    } else if (act !== 'chatting_yard' && act !== 'garden_bench' && act !== 'strolling_yard' && act !== 'shopping_kios') {
      if (
        (act === 'sleeping' || act === 'in_room') &&
        rv.tenantRoam &&
        (rv.tenantRoam.returningForActivity || rv.tenantRig.group.position.z > -3.5)
      ) {
        walkingBackToRoom = true;
        if (rv.tenantRoam.returningForActivity !== act) {
          rv.tenantRoam.returningForActivity = act;
          rv.tenantRoam.mode = 'walking_to_room';
          const curPos = rv.tenantRig.group.position;
          const wps: { x: number; y: number; z: number }[] = [];
          if (curPos.z > 5.9) {
            wps.push({ x: 0.0, y: 0.0, z: 6.85 });
            wps.push({ x: 0.0, y: 0.0, z: 4.35 });
          }
          const startX = wps.length > 0 ? wps[wps.length - 1].x : curPos.x;
          const startZ = wps.length > 0 ? wps[wps.length - 1].z : curPos.z;
          if (rv.floor === 2) {
            // If already upstairs on Floor 2 balcony/stairs, walk directly along balcony into room — NEVER fly down to ground!
            if (curPos.y > 1.8) {
              if (rv.block === 'B' && curPos.x < 7.25) {
                wps.push(getSkybridgeJunctionWaypoint(FLOOR2_Y));
              }
              wps.push({ x: rv.centerX, y: FLOOR2_Y, z: -2.22 });
              wps.push({ x: rv.centerX, y: FLOOR2_Y, z: -5.1 });
            } else {
              host.pushKolamSafeWaypoints(wps, startX, startZ, -6.82, 2.05);
              wps.push(...getStairwayUpWaypoints(FLOOR2_Y));
              if (rv.block === 'B') wps.push(getSkybridgeJunctionWaypoint(FLOOR2_Y));
              wps.push({ x: rv.centerX, y: FLOOR2_Y, z: -2.22 });
              wps.push({ x: rv.centerX, y: FLOOR2_Y, z: -5.1 });
            }
          } else {
            const entryX = rv.block === 'B' ? 11.8 : rv.centerX;
            const entryZ = rv.block === 'B' ? -0.35 : -1.95;
            host.pushKolamSafeWaypoints(wps, startX, startZ, entryX, entryZ);
            if (rv.block === 'B') wps.push({ x: 11.8, y: 0.0, z: -0.35 });
            wps.push({ x: rv.centerX, y: 0.08, z: -1.95 });
            wps.push({ x: rv.centerX, y: 0.14, z: -5.1 });
          }
          rv.tenantRoam.waypoints = wps;
          rv.tenantRoam.wpIdx = 0;
        }
      } else if (
        act === 'out' &&
        (rv.tenantRoam?.returningForActivity === 'out' || rv.tenantRig.group.visible)
      ) {
        // Walk out of room -> down the stairs (if Floor 2) -> out the front gate instead of vanishing on the spot!
        walkingBackToRoom = true;
        if (rv.tenantRoam?.returningForActivity !== 'out') {
          const curPos = rv.tenantRig.group.position;
          const wasUpstairs = curPos.y > 1.8 || (rv.floor === 2 && curPos.z < -3.0);
          const wps: { x: number; y: number; z: number }[] = [];
          if (curPos.z < -3.2) {
            rv.door.targetAngle = Math.PI * 0.56;
            wps.push({ x: rv.centerX, y: wasUpstairs ? FLOOR2_Y : 0.08, z: wasUpstairs ? -2.22 : -1.95 });
          }
          if (wasUpstairs) {
            if (rv.block === 'B' || curPos.x > 7.25) {
              wps.push(getSkybridgeJunctionWaypoint(FLOOR2_Y));
            }
            wps.push(...getStairwayDownWaypoints(FLOOR2_Y));
          } else if (rv.block === 'A' && rv.centerX < -2.0 && host.tamanMewahGroup.visible) {
            wps.push({ x: 0.0, y: 0.08, z: -1.95 });
            wps.push({ x: 0.0, y: 0.0, z: -0.4 });
          } else if (rv.block === 'B' && curPos.z < -1.0) {
            wps.push({ x: 11.8, y: 0.0, z: -0.35 });
          }
          const lastPt = wps.length > 0 ? wps[wps.length - 1] : curPos;
          host.pushKolamSafeWaypoints(wps, lastPt.x, lastPt.z, 0.0, 4.35);
          const exitSideX = (idx % 2 === 0 ? -1 : 1) * 24;
          wps.push({ x: 0.0, y: 0.0, z: 4.35 });
          wps.push({ x: 0.0, y: 0.13, z: 6.92 });
          wps.push({ x: exitSideX, y: 0.13, z: 6.92 });
          if (rv.tenantRig.group.parent !== host.scene) host.scene.add(rv.tenantRig.group);
          rv.tenantRoam = {
            mode: 'walking_out_gate',
            returningForActivity: 'out',
            waypoints: wps,
            wpIdx: 0,
            timer: 0,
            faceYaw: 0,
            doorAutoClose: true,
          };
        }
      } else {
        rv.tenantRoam = undefined;
      }
    }
    if (act === 'out' && !walkingBackToRoom) {
      clearTenantBadge(rv, disposeSprite);
      rv.tenantRig.group.visible = false;
      rv.tenantRig.setSitting(false);
      rv.tenantRig.setWalking(false);
    } else if (walkingBackToRoom) {
      clearTenantBadge(rv, disposeSprite);
      // Let tenant visibly walk back into their own room instead of popping/vanishing in the yard!
      if (rv.tenantRig.group.parent !== host.scene) host.scene.add(rv.tenantRig.group);
      rv.tenantRig.group.visible = true;
      rv.tenantRig.group.rotation.x = 0;
      rv.tenantRig.group.rotation.z = 0;
      if (rv.tenantRig.isSitting) {
        const pos = rv.tenantRig.group.position;
        pos.y = pos.z < -3.5 ? rv.baseY + 0.16 : 0;
      }
      rv.tenantRig.setSitting(false);
      rv.tenantRig.setWalking(true);
      const phoneProp = rv.tenantRig.group.getObjectByName('tenant_phone_prop');
      if (phoneProp) phoneProp.visible = false;
    } else {
      rv.tenantRig.group.visible = true;
      const chillingOnBed = act === 'in_room' && !rState.invitedIn &&
        Boolean(rState.furniture.kasur || rState.furniture.kasur_mewah);
      // The roam controller owns the bench pose until the tenant leaves the yard.
      if (act !== 'garden_bench' && !chillingOnBed) rv.tenantRig.setSitting(false);
      rv.tenantRig.setWalking(act === 'strolling_yard');
      syncTenantPhonePropFor(host, rv, chillingOnBed);
      if (act === 'sleeping') {
        placeSleepingTenantFor(host, rState, rv);
      } else if (act === 'garden_bench') {
        placeGardenBenchTenantFor(host, state, rState, idx, rv);
      } else if (act === 'shopping_kios') {
        placeShoppingKiosTenantFor(host, state, rState, idx, rv);
      } else if (act === 'chatting_yard' || act === 'strolling_yard') {
        placeYardTenantFor(host, state, rState, idx, rv, chillingOnBed);
      } else {
        const parentObj =
          rState.floor === 2
            ? rState.block === 'B'
              ? host.blockBSecondFloorGroup
              : host.secondFloorGroup
            : rState.block === 'B'
              ? host.blockBGroup
              : host.scene;
        if (rv.tenantRig.group.parent !== parentObj) parentObj.add(rv.tenantRig.group);
        if (chillingOnBed) {
          seatOnBed(rv.tenantRig, rv.furnitureMeshes, rState.furniture.kasur_mewah);
        } else {
          // Once Juragan has been invited in, tenant stands up politely facing Juragan / doorway!
          rv.tenantRig.group.position.set(rv.centerX - 0.15, rv.baseY + 0.16, -5.05);
          rv.tenantRig.group.rotation.set(0, 0, 0);
        }
      }
      syncTenantBadgeFor(host, state, rState, rv, act, hasBrokenItem, hasRepairComplaint);

    }
  }
}

function syncTenantBadgeFor(
  host: RoomTenantSyncHost,
  state: GameState,
  rState: RoomState,
  rv: RoomVisuals,
  act: string,
  hasBrokenItem: boolean,
  hasRepairComplaint: boolean
): void {
  const tenant = rState.tenant;
  if (!tenant) return;
  const hasReadyArc = Boolean(
    tenant.storyArcId &&
      !tenant.storyArcDone &&
      !tenant.storyArcFailed &&
      (tenant.storyArcStep ?? 0) < 3 &&
      state.day >= (tenant.lastArcTriggerDay ?? 0) + 1
  );
  let badgeText: string | null = null;
  let badgeBg = '';
  const isSleepingInBed =
    act === 'sleeping' &&
    !rv.tenantRoam &&
    Boolean(
      rv.tenantRig &&
        rv.tenantRig.group.position.z < -3.5 &&
        Math.abs(rv.tenantRig.group.rotation.x) > 0.5
    );
  if (isSleepingInBed) {
    badgeText = 'Zzz'; badgeBg = '#4f46e5';
  } else if (act === 'sleeping') {
    // Sedang jalan pulang ke kamar untuk tidur — jangan tampilkan badge Zzz di luar kamar!
    badgeText = null;
  } else if (hasReadyArc) {
    badgeText = '★!'; badgeBg = '#eab308';
  } else if (tenant.rentStatus === 'late') {
    badgeText = '!'; badgeBg = '#dc2626';
  } else if (hasBrokenItem || hasRepairComplaint) {
    badgeText = '🔧'; badgeBg = '#ea580c';
  } else if (tenant.complaint && !tenant.complaint.resolved) {
    badgeText = '💬'; badgeBg = '#0284c7';
  } else if (tenant.rentStatus === 'due') {
    badgeText = 'Rp'; badgeBg = '#16a34a';
  } else if (act === 'garden_bench') {
    badgeText = '☕'; badgeBg = '#0d9488';
  } else if (act === 'waiting_ojol') {
    badgeText = '🍱'; badgeBg = '#f97316';
  } else if (act === 'shopping_kios') {
    badgeText = '🛍'; badgeBg = '#ea580c';
  } else if (act === 'chatting_yard') {
    badgeText = '💬'; badgeBg = '#059669';
  } else if ((tenant.satisfaction ?? 74) >= 88) {
    badgeText = '😊'; badgeBg = '#16a34a';
  } else if ((tenant.satisfaction ?? 74) <= 45) {
    badgeText = '😟'; badgeBg = '#d97706';
  }
  syncTenantBadgeSprite(rv, badgeText, badgeBg, act === 'sleeping', makeBadgeSprite, disposeSprite);
}

function syncTenantPhonePropFor(host: RoomTenantSyncHost, rv: RoomVisuals, chillingOnBed: boolean): void {
  const rig = rv.tenantRig;
  if (!rig) return;
  // Mini glowing smartphone shown while tenant chills on bed scrolling HP!
  let phoneProp = rig.group.getObjectByName('tenant_phone_prop');
  if (chillingOnBed && !phoneProp) {
    const pg = new THREE.Group();
    pg.name = 'tenant_phone_prop';
    const screen = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.9 });
    screen.userData.tenantScreen = true;
    host.addBox(0.085, 0.145, 0.014, 0, 0, 0, host.mat(0x0f172a, 0.35), pg);
    host.addBox(
      0.072,
      0.125,
      0.006,
      0,
      0,
      -0.008,
      screen,
      pg
    );
    pg.position.set(0.04, 0.96, 0.34);
    pg.rotation.x = -0.55;
    rig.group.add(pg);
    phoneProp = pg;
  }
  if (phoneProp) phoneProp.visible = chillingOnBed;
  const sight = seatedViews.get(rig.group);
  if (sight) sight.phone = phoneProp;
}

function placeSleepingTenantFor(host: RoomTenantSyncHost, rState: RoomState, rv: RoomVisuals): void {
  const rig = rv.tenantRig;
  if (!rig) return;
  // Lie cleanly ON TOP of the bed aligned to Blok A (z=-7.1) & Blok B VIP (z=-8.3)!
  const parentObj =
    rState.floor === 2
      ? rState.block === 'B'
        ? host.blockBSecondFloorGroup
        : host.secondFloorGroup
      : rState.block === 'B'
        ? host.blockBGroup
        : host.scene;
  if (rig.group.parent !== parentObj) parentObj.add(rig.group);
  const bedZ = rState.block === 'B' ? -8.3 : -7.1;
  rig.group.position.set(rv.centerX - 1.07, rv.baseY + 0.68, bedZ + 0.85);
  rig.group.rotation.set(-Math.PI / 2, 0, 0);
}

function placeGardenBenchTenantFor(
  host: RoomTenantSyncHost,
  state: GameState,
  _rState: RoomState,
  idx: number,
  rv: RoomVisuals
): void {
  const rig = rv.tenantRig;
  if (!rig) return;
  // Dynamic garden bench hangout — ALWAYS walks out from their own room first (never teleports straight into the yard!)
  if (rig.group.parent !== host.scene) host.scene.add(rig.group);
  if (!rv.tenantRoam) {
    const benchSpots = getYardBenchSeats(Boolean(state.upgrades.kolam_mewah));
    const occupiedSeats = host.collectOccupiedBenchSeats(idx, true);
    const freeSeat = findFreeBenchSeat(benchSpots, occupiedSeats);
    const sitOnBench = Boolean(freeSeat);
    const seat: [number, number, number] = freeSeat ?? [3.15, 1.85, Math.PI / 2];
    rig.setSitting(false);
    rig.setWalking(true);
    rig.group.position.set(rv.centerX, rv.baseY + 0.14, -5.1);
    rig.group.rotation.set(0, 0, 0);
    rv.door.targetAngle = Math.PI * 0.56;
    rv.tenantRoam = {
      mode: 'returning_yard',
      waypoints: host.buildExitRoomWaypoints(rv, seat),
      wpIdx: 0,
      timer: 35 + ((idx * 4.3) % 20),
      faceYaw: seat[2],
      doorAutoClose: true,
      benchSeat: sitOnBench ? seat : undefined,
      sitAtHangout: sitOnBench,
    };
  }
}

function placeShoppingKiosTenantFor(
  host: RoomTenantSyncHost,
  _state: GameState,
  _rState: RoomState,
  idx: number,
  rv: RoomVisuals
): void {
  const rig = rv.tenantRig;
  if (!rig) return;
  // Spaced queue in front of the sideways Blok B Warung — walks out from room first!
  if (rig.group.parent !== host.scene) host.scene.add(rig.group);
  if (!rv.tenantRoam) {
    const shopSpots: [number, number, number][] = [
      [17.55, 1.65, Math.PI / 2],
      [17.55, 2.75, Math.PI / 2],
      [17.55, 3.85, Math.PI / 2],
      [16.35, 2.15, Math.PI / 2],
      [16.35, 3.35, Math.PI / 2],
      [15.25, 2.75, Math.PI / 2],
    ];
    const spot = shopSpots[idx % shopSpots.length];
    rig.setSitting(false);
    rig.setWalking(true);
    rig.group.position.set(rv.centerX, rv.baseY + 0.14, -5.1);
    rig.group.rotation.set(0, 0, 0);
    rv.door.targetAngle = Math.PI * 0.56;
    rv.tenantRoam = {
      mode: 'returning_yard',
      waypoints: host.buildExitRoomWaypoints(rv, spot),
      wpIdx: 0,
      timer: 30 + ((idx * 3.5) % 16),
      faceYaw: spot[2],
      doorAutoClose: true,
    };
  }
}

function placeYardTenantFor(
  host: RoomTenantSyncHost,
  state: GameState,
  _rState: RoomState,
  idx: number,
  rv: RoomVisuals,
  _chillingOnBed: boolean
): void {
  const rig = rv.tenantRig;
  if (!rig) return;
  // Dynamic living yard hangout — ALWAYS walks out of their room first (opening door & descending stairs if Floor 2!)
  if (rig.group.parent !== host.scene) host.scene.add(rig.group);
  if (!rv.tenantRoam) {
    // Fixed, obstacle-free hangout spots (own veranda, dispenser, gazebo, or spaced yard spots)
    const chatSpots: [number, number, number][] = [];
    if (rv.floor === 1) {
      chatSpots.push([rv.centerX + 0.65, -1.85, 0]);
    }
    if (state.upgrades.dispenser_bersama) {
      chatSpots.push([4.85, -2.55, Math.PI * 0.5]);
    }
    if (state.upgrades.taman_mewah) {
      // Kumpul santai dekat air mancur Taman Mewah (di luar collider [-5.92..-2.68, -0.25..2.98] + radius NPC 0.34)
      chatSpots.push([-1.85, 1.55, -Math.PI * 0.45], [-2.15, 3.48, -Math.PI * 0.65]);
    }
    if (state.upgrades.kolam_mewah) {
      // Kumpul santai tepi Kolam Koi Mewah (di luar collider [5.53..9.37, -0.27..3.57] + radius NPC 0.34)
      chatSpots.push([4.75, 2.35, Math.PI * 0.35], [2.95, 1.95, -Math.PI * 0.4]);
    }
    if (state.upgrades.lahan_baru) {
      chatSpots.push(
        [-2.35, 3.85, Math.PI * 0.28],
        [12.4, 4.45, Math.PI * 0.72],
        [15.6, 4.1, -Math.PI * 0.75],
        [2.4, 0.3, Math.PI * 0.35],
        [13.6, 2.25, Math.PI * 0.45]
      );
    } else {
      chatSpots.push(
        [-2.35, 3.85, Math.PI * 0.28],
        [2.8, 3.85, -Math.PI * 0.65],
        [2.4, 0.3, Math.PI * 0.35],
        [-1.85, 0.45, Math.PI * 0.25],
        [1.6, 4.55, Math.PI]
      );
    }
    const spot = chatSpots[idx % chatSpots.length];
    rig.setSitting(false);
    rig.setWalking(true);
    rig.group.position.set(rv.centerX, rv.baseY + 0.14, -5.1);
    rig.group.rotation.set(0, 0, 0);
    rv.door.targetAngle = Math.PI * 0.56;
    rv.tenantRoam = {
      mode: 'returning_yard',
      waypoints: host.buildExitRoomWaypoints(rv, spot),
      wpIdx: 0,
      timer: 30 + ((idx * 3.7) % 18),
      faceYaw: spot[2],
      doorAutoClose: true,
    };
  }
}
