import type { CozyTenantKit } from './cozyTenantKit';
import { batchStaticFurniture } from './ownerHouseBatch';
import * as THREE from 'three';
import type { FurnitureType } from '../types';
import type { AABB } from './KosWorld';
import { makeBadgeSprite, makeCanvasTexture, tagInteractable } from './kosUtils';
import { makeWoodTexture } from './stylized';
import { getPropTexture } from './propTextures';
import type { SheetRole } from './bedSheetTextures';
import { createRoomLeakDrops } from './roomDamageFx';
import {
  ROOM_LAMP_BULB_Y,
  ROOM_LAMP_Z,
  buildRoomCeilingLampFixture,
  buildRoomWallTrim,
} from './roomInteriorPolish';
import { buildRoomStatusIndicator, type RoomStatusIndicatorRefs } from './roomStatusIndicator';

export interface RoomInteriorHost {
  readonly colliders: AABB[];
  readonly interactables: THREE.Object3D[];
  readonly tenantKit: CozyTenantKit;
  readonly cozyWindowMats: THREE.MeshPhysicalMaterial[];
  readonly sunShaftMats?: THREE.MeshBasicMaterial[];
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.MeshStandardMaterial;
  /** Material sprei bermotif: warna dari tema kos aktif, motif dari nomor kamar. */
  sheetMat(roomIndex: number, role: SheetRole, roughness?: number): THREE.MeshStandardMaterial;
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
  createSlotBox(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roomIndex: number,
    slotType: FurnitureType,
    label: string,
    parent: THREE.Object3D
  ): THREE.Mesh;
}

export function buildRoomFront(host: RoomInteriorHost, cx: number, idx: number, roomNum: number, wallCream: THREE.Material, darkWoodMat: THREE.Material, woodMat: THREE.Material, parent: THREE.Object3D, baseY: number, isVipB: boolean, bathCenterZ: number, addColliders: boolean, floor: 1 | 2, block: 'A' | 'B'): { frontWallGroup: THREE.Group; doorPivot: THREE.Group; doorSandals: THREE.Group; ceilingLight: THREE.PointLight; bulbMesh: THREE.Mesh; bulbMat: THREE.MeshStandardMaterial; bathLight: THREE.PointLight; bathBulbMat: THREE.MeshStandardMaterial; darknessBox: THREE.Mesh; leakPuddle: THREE.Mesh; leakDropsGroup: THREE.Group; leakDrops: THREE.Mesh[]; brokenAlertSprite: THREE.Sprite; statusIndicator: RoomStatusIndicatorRefs } {
  const frontWallGroup = new THREE.Group();
  parent.add(frontWallGroup);

  const requireBlockB = block === 'B' ? true : undefined;

  host.addBox(1.45, 3.2, 0.22, cx - 1.275, baseY + 1.68, -3.5, wallCream, frontWallGroup);
  if (addColliders) {
    host.colliders.push({ minX: cx - 2.0, maxX: cx - 0.55, minZ: -3.65, maxZ: -3.35, floor, requireBlockB });
  }

  host.addBox(1.45, 1.05, 0.22, cx + 1.275, baseY + 0.6, -3.5, wallCream, frontWallGroup);
  host.addBox(1.45, 1.0, 0.22, cx + 1.275, baseY + 2.78, -3.5, wallCream, frontWallGroup);
  host.addBox(0.32, 1.25, 0.22, cx + 0.71, baseY + 1.72, -3.5, wallCream, frontWallGroup);
  host.addBox(0.32, 1.25, 0.22, cx + 1.84, baseY + 1.72, -3.5, wallCream, frontWallGroup);

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbfe6ff,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
    transparent: true,
    opacity: 0.48,
    roughness: 0.08,
    metalness: 0.1,
    reflectivity: 0.9,
    envMapIntensity: 1.45,
  });
  host.cozyWindowMats.push(glassMat);
  const ironBarMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.35, metalness: 0.72 });
  const stonePlinthMat = host.mat(0x57534e, 0.9);
  const stoneTrimMat = host.mat(0x44403c, 0.84);

  // Lower exterior natural stone skirting (Blok B: sleek dark charcoal marble plinth + architectural vertical wood louvers & marble accents!)
  if (isVipB) {
    const bPlinth = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.26, metalness: 0.35 });
    const bGold = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.86 });
    const bLouverWood = host.mat(0xffffff, 0.52, makeWoodTexture('#7c4620', '#542c11'));
    host.addBox(1.47, 0.46, 0.06, cx - 1.275, baseY + 0.34, -3.37, bPlinth, frontWallGroup);
    host.addBox(1.48, 0.035, 0.075, cx - 1.275, baseY + 0.58, -3.36, bGold, frontWallGroup, false, false);
    host.addBox(1.47, 0.46, 0.06, cx + 1.275, baseY + 0.34, -3.37, bPlinth, frontWallGroup);
    host.addBox(1.48, 0.035, 0.075, cx + 1.275, baseY + 0.58, -3.36, bGold, frontWallGroup, false, false);
    // Vertical architectural wood louver slats on the left front wall panel of every Blok B VIP room!
    for (let lx = -1.82; lx <= -0.72; lx += 0.16) {
      host.addBox(0.065, 2.42, 0.07, cx + lx, baseY + 1.82, -3.36, bLouverWood, frontWallGroup, false, false);
    }
    // Sleek modern matte-black framed panoramic window (NO traditional iron bars!) + warm LED header
    host.addBox(0.92, 1.22, 0.05, cx + 1.275, baseY + 1.72, -3.49, glassMat, frontWallGroup, false, false);
    host.addBox(1.02, 0.07, 0.28, cx + 1.275, baseY + 1.098, -3.48, bPlinth, frontWallGroup);
    host.addBox(1.02, 0.07, 0.28, cx + 1.275, baseY + 2.34, -3.48, bPlinth, frontWallGroup);
    host.addBox(0.065, 1.32, 0.28, cx + 0.8, baseY + 1.71, -3.48, bPlinth, frontWallGroup);
    host.addBox(0.065, 1.32, 0.28, cx + 1.75, baseY + 1.71, -3.48, bPlinth, frontWallGroup);
    host.addBox(1.08, 0.05, 0.3, cx + 1.275, baseY + 2.41, -3.38, bGold, frontWallGroup, false, false);
  } else {
    host.addBox(1.47, 0.42, 0.05, cx - 1.275, baseY + 0.32, -3.37, stonePlinthMat, frontWallGroup);
    host.addBox(1.48, 0.05, 0.07, cx - 1.275, baseY + 0.54, -3.36, stoneTrimMat, frontWallGroup);
    host.addBox(1.47, 0.42, 0.05, cx + 1.275, baseY + 0.32, -3.37, stonePlinthMat, frontWallGroup);
    host.addBox(1.48, 0.05, 0.07, cx + 1.275, baseY + 0.54, -3.36, stoneTrimMat, frontWallGroup);

    // Detailed Indonesian window: 4-sided timber frame + vertical/horizontal mullions + security iron bars (teralis) + concrete rain ledge (topi-topi)!
    host.addBox(0.82, 1.12, 0.05, cx + 1.275, baseY + 1.72, -3.5, glassMat, frontWallGroup, false, false);
    host.addBox(0.92, 0.08, 0.27, cx + 1.275, baseY + 1.14, -3.49, darkWoodMat, frontWallGroup);
    host.addBox(0.92, 0.08, 0.27, cx + 1.275, baseY + 2.28, -3.49, darkWoodMat, frontWallGroup);
    host.addBox(0.07, 1.22, 0.26, cx + 0.85, baseY + 1.71, -3.49, darkWoodMat, frontWallGroup);
    host.addBox(0.07, 1.22, 0.26, cx + 1.7, baseY + 1.71, -3.49, darkWoodMat, frontWallGroup);
    // Window cross mullions
    host.addBox(0.82, 0.04, 0.08, cx + 1.275, baseY + 1.72, -3.49, darkWoodMat, frontWallGroup);
    host.addBox(0.04, 1.12, 0.08, cx + 1.275, baseY + 1.72, -3.49, darkWoodMat, frontWallGroup);
    // Security iron bars (teralis jendela)
    for (const bx of [-0.22, 0, 0.22]) {
      host.addBox(0.02, 1.08, 0.02, cx + 1.275 + bx, baseY + 1.71, -3.43, ironBarMat, frontWallGroup, false, false);
    }
    // Concrete rain canopy ledge (topi-topi jendela)
    host.addBox(1.08, 0.09, 0.34, cx + 1.275, baseY + 2.38, -3.32, wallCream, frontWallGroup);
  }

  // Authentic Indonesian PLN prepaid electricity meter (Meteran Token Listrik) on wall beside each room door!
  const plnBox = new THREE.Group();
  plnBox.position.set(cx - 0.88, baseY + 1.88, -3.36);
  host.addBox(0.19, 0.27, 0.09, 0, 0, 0, host.mat(0xe2e8f0, 0.42), plnBox);
  host.addBox(0.13, 0.06, 0.02, 0, 0.05, 0.045, host.mat(0x94a3b8, 0.25), plnBox, false, false);
  host.addBox(0.11, 0.07, 0.02, 0, -0.04, 0.045, host.mat(0x1e3a8a, 0.5), plnBox, false, false);
  const ledDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.012, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.9 })
  );
  ledDot.position.set(0.055, 0.095, 0.048);
  plnBox.add(ledDot);
  // Conduit pipe going up to ceiling
  host.addBox(0.024, 1.15, 0.024, 0, 0.7, -0.02, host.mat(0xcbd5e1, 0.6), plnBox, false, false);
  frontWallGroup.add(plnBox);

  if (addColliders) {
    host.colliders.push({ minX: cx + 0.55, maxX: cx + 2.0, minZ: -3.65, maxZ: -3.35, floor, requireBlockB });
  }

  host.addBox(1.12, 0.96, 0.22, cx, baseY + 2.8, -3.5, wallCream, frontWallGroup);

  // 3-sided wooden door frame (kusen pintu) + louvered air vent (bovenlicht) above door!
  host.addBox(0.07, 2.26, 0.26, cx - 0.54, baseY + 1.24, -3.5, darkWoodMat, frontWallGroup);
  host.addBox(0.07, 2.26, 0.26, cx + 0.54, baseY + 1.24, -3.5, darkWoodMat, frontWallGroup);
  host.addBox(1.16, 0.08, 0.27, cx, baseY + 2.33, -3.5, darkWoodMat, frontWallGroup);
  // Air vent (ventilasi boven) above door — proud of front wall header (z = -3.39) to prevent coplanar z-fighting
  host.addBox(0.96, 0.16, 0.18, cx, baseY + 2.88, -3.465, darkWoodMat, frontWallGroup);
  for (let vx = -0.36; vx <= 0.36; vx += 0.18) {
    host.addBox(0.03, 0.12, 0.14, cx + vx, baseY + 2.88, -3.44, host.mat(0x1c1917, 0.8), frontWallGroup, false, false);
  }

  const plaqueTex = makeCanvasTexture(160, 80, (ctx, w, h) => {
    ctx.fillStyle = '#7c2d12';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(6, 6, w - 12, h - 12, 10);
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`K.${roomNum}`, w / 2, h / 2 + 2);
  });
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.28),
    new THREE.MeshBasicMaterial({ map: plaqueTex, transparent: true })
  );
  plaque.position.set(cx, baseY + 2.58, -3.37);
  frontWallGroup.add(plaque);

  const doorPivot = new THREE.Group();
  doorPivot.position.set(cx - 0.52, baseY + 0.16, -3.5);
  const doorPanel = host.addBox(1.04, 2.12, 0.09, 0.52, 1.06, 0, woodMat, doorPivot);
  // Raised 3D wood molding panels on front & back of door
  host.addBox(0.72, 0.72, 0.025, 0.52, 1.54, 0.048, darkWoodMat, doorPivot, false, false);
  host.addBox(0.72, 0.76, 0.025, 0.52, 0.62, 0.048, darkWoodMat, doorPivot, false, false);
  host.addBox(0.72, 0.72, 0.025, 0.52, 1.54, -0.048, darkWoodMat, doorPivot, false, false);
  host.addBox(0.72, 0.76, 0.025, 0.52, 0.62, -0.048, darkWoodMat, doorPivot, false, false);
  // Realistic brass lever door handle + backplate (front & back)
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.8 });
  host.addBox(0.05, 0.2, 0.02, 0.9, 1.0, 0.052, brassMat, doorPivot, false, false);
  host.addBox(0.12, 0.026, 0.04, 0.86, 1.03, 0.075, brassMat, doorPivot, false, false);
  host.addBox(0.05, 0.2, 0.02, 0.9, 1.0, -0.052, brassMat, doorPivot, false, false);
  host.addBox(0.12, 0.026, 0.04, 0.86, 1.03, -0.075, brassMat, doorPivot, false, false);

  tagInteractable(doorPivot, {
    id: `door_${idx}`,
    kind: 'door',
    roomIndex: idx,
    // Label dasar; prompt sebenarnya mengikuti keadaan kamar lewat `resolveInteractionLabel`.
    label: `Buka Pintu Kamar ${roomNum}`,
  });
  parent.add(doorPivot);
  host.interactables.push(doorPanel);
  if (addColliders) {
    host.colliders.push({
      minX: cx - 0.55,
      maxX: cx + 0.55,
      minZ: -3.62,
      maxZ: -3.38,
      doorRoomIndex: idx,
      floor,
      requireBlockB,
    });
  }

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 0.5,
    roughness: 0.25,
  });
  const bulbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), bulbMat);
  bulbMesh.position.set(cx, baseY + ROOM_LAMP_BULB_Y, ROOM_LAMP_Z);
  tagInteractable(bulbMesh, {
    id: `lamp_${idx}`,
    kind: 'lamp',
    roomIndex: idx,
    // Label dasar; "Perbaiki" hanya saat lampu rusak (lihat `resolveInteractionLabel`).
    label: `Sakelar Lampu Kamar ${roomNum}`,
  });
  parent.add(bulbMesh);
  host.interactables.push(bulbMesh);
  buildRoomCeilingLampFixture(host, cx, baseY, parent);

  // Twin wall light switch plate (Saklar Lampu Kamar & Saklar Lampu Kamar Mandi sebelahan!) right inside the door at hand height (y = 1.22m)
  const bathBulbMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0xfef9c3,
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  const bathBulbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), bathBulbMat);
  bathBulbMesh.position.set(cx, baseY + 3.04, bathCenterZ);
  parent.add(bathBulbMesh);
  const bathLight = new THREE.PointLight(0xfffbeb, 0.55, 5.2);
  bathLight.position.set(cx, baseY + 2.86, bathCenterZ);
  // Pooled via mobileRoomLight/mobileBathLight so 16 rooms don't add 32 PointLights to the GPU shader!

  const switchGroup = new THREE.Group();
  // Mounted on the right side of the front door frame (cx + 0.78, z = -3.62): 100% clear of kipas (cx - 1.45), tanaman (cx + 1.48), lemari, meja, & kasur!
  switchGroup.position.set(cx + 0.78, baseY + 1.2, -3.62);
  // White double-gang switch faceplate + side-by-side rockers (left = Kamar, right = Kamar Mandi)
  host.addBox(0.28, 0.24, 0.04, 0, 0, 0, host.mat(0xffefd4, 0.73), switchGroup, false, false);
  host.addBox(0.085, 0.13, 0.035, -0.06, -0.01, -0.025, bulbMat, switchGroup, false, false);
  host.addBox(0.085, 0.13, 0.035, 0.06, -0.01, -0.025, bathBulbMat, switchGroup, false, false);
  tagInteractable(switchGroup, {
    id: `lamp_switch_${idx}`,
    kind: 'lamp',
    roomIndex: idx,
    label: `Saklar Lampu & Kipas Kamar ${roomNum}`,
  });
  parent.add(switchGroup);
  host.interactables.push(switchGroup);

  const ceilingLight = new THREE.PointLight(0xffe9bd, 0.75, 7.5);
  ceilingLight.position.set(cx, baseY + 2.9, -5.5);
  // Pooled via mobileRoomLight/mobileBathLight so 16 rooms don't add 32 PointLights to the GPU shader!

  const darknessBox = new THREE.Mesh(
    new THREE.BoxGeometry(3.7, 2.9, 3.92),
    new THREE.MeshBasicMaterial({
      color: 0x04060d,
      transparent: true,
      opacity: 0.74,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  darknessBox.name = 'roomDarknessBox';
  darknessBox.position.set(cx, baseY + 1.62, -5.5);
  darknessBox.visible = false;
  darknessBox.renderOrder = 2;
  parent.add(darknessBox);

  const leakPuddle = new THREE.Mesh(
    new THREE.CircleGeometry(0.68, 16),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  leakPuddle.rotation.x = -Math.PI / 2;
  leakPuddle.position.set(cx + 0.32, baseY + 0.175, -5.2);
  leakPuddle.visible = false;
  parent.add(leakPuddle);

  // Sepasang sandal jepit mini di depan pintu kamar (aktif saat penghuni berstatus in_room/sleeping)
  const doorSandals = new THREE.Group();
  doorSandals.name = `room_sandals_${roomNum}`;
  doorSandals.position.set(cx + 0.54, baseY + 0.165, -3.14);
  const sandalColors = [0x0ea5e9, 0x10b981, 0xf97316, 0xec4899, 0x8b5cf6, 0x14b8a6] as const;
  const soleMat = host.mat(sandalColors[idx % sandalColors.length], 0.78);
  const strapMat = host.mat(0xf8fafc, 0.7);
  for (const [sx, rotY] of [
    [-0.07, 0.08],
    [0.07, -0.06],
  ] as const) {
    const sGroup = new THREE.Group();
    sGroup.position.set(sx, 0, 0);
    sGroup.rotation.y = rotY;
    host.addBox(0.095, 0.02, 0.22, 0, 0.01, 0, soleMat, sGroup, false, false);
    host.addBox(0.08, 0.016, 0.022, 0, 0.028, 0.02, strapMat, sGroup, false, false);
    host.addBox(0.022, 0.016, 0.055, 0, 0.028, 0.048, strapMat, sGroup, false, false);
    doorSandals.add(sGroup);
  }
  doorSandals.visible = false;
  parent.add(doorSandals);

  const { leakDropsGroup, leakDrops } = createRoomLeakDrops(cx, baseY, parent);
  const brokenAlertSprite = makeBadgeSprite('🔧', '#ea580c');
  brokenAlertSprite.position.set(cx, baseY + 2.28, -4.35);
  brokenAlertSprite.scale.set(0.58, 0.58, 1);
  brokenAlertSprite.visible = false;
  parent.add(brokenAlertSprite);
  const statusIndicator = buildRoomStatusIndicator(host, cx, baseY, parent);
  return { frontWallGroup, doorPivot, doorSandals, ceilingLight, bulbMesh, bulbMat, bathLight, bathBulbMat, darknessBox, leakPuddle, leakDropsGroup, leakDrops, brokenAlertSprite, statusIndicator };
}

export function buildRoomFurniture(host: RoomInteriorHost, cx: number, idx: number, baseY: number, divZ: number, bedExt: number, isVipB: boolean, parent: THREE.Object3D, darkWoodMat: THREE.Material, woodMat: THREE.Material, backZ: number, addColliders: boolean, floor: 1 | 2, block: 'A' | 'B'): { furnitureMeshes: Record<FurnitureType, THREE.Group>; slotMeshes: Record<FurnitureType, THREE.Mesh>; fanBlades: THREE.Group } {
  const furnitureMeshes = {} as Record<FurnitureType, THREE.Group>;
  const slotMeshes = {} as Record<FurnitureType, THREE.Mesh>;


  const brushedMap = getPropTexture('brushedSteel');
  const porcelainMap = getPropTexture('porcelain');
  const chromeMetalMat = new THREE.MeshStandardMaterial({ color: 0xd6c7af, roughness: 0.48, metalness: 0.38, map: brushedMap });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.72, map: brushedMap });
  const brassKnobMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.78, map: brushedMap });
  const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xfff3db, roughness: 0.56, metalness: 0.02, map: porcelainMap });

  const honey = host.mat(0xd99a5a, 0.84);
  const oak = host.mat(0xb97743, 0.82);
  const { bedZ } = buildRoomBeds(host, cx, idx, baseY, divZ, parent, furnitureMeshes, slotMeshes);
  const fanBlades = buildRoomFan(host, cx, idx, baseY, parent, furnitureMeshes, slotMeshes);
  const { klosetX, klosetZ, wastafelZ } = buildRoomBathroomFixtures(host, cx, idx, baseY, divZ, backZ, isVipB, parent, chromeMetalMat, brassKnobMat, darkMetalMat, darkWoodMat, woodMat, porcelainMat, floor, block, furnitureMeshes, slotMeshes);
  const { deskZ } = buildRoomStudyDesks(host, cx, idx, baseY, divZ, isVipB, parent, oak, honey, darkMetalMat, porcelainMat, brassKnobMat, furnitureMeshes, slotMeshes);
  buildRoomWardrobeAndColliders(host, cx, idx, baseY, parent, oak, honey, brassKnobMat, isVipB, addColliders, floor, block, bedZ, deskZ, klosetX, klosetZ, wastafelZ, furnitureMeshes, slotMeshes);
  host.tenantKit.trim(parent, cx, baseY, divZ);
  buildRoomWallTrim(host, cx, baseY, divZ, darkWoodMat, parent);
  return { furnitureMeshes, slotMeshes, fanBlades };
}

function buildRoomBeds(host: RoomInteriorHost, cx: number, idx: number, baseY: number, divZ: number, parent: THREE.Object3D, furnitureMeshes: Record<FurnitureType, THREE.Group>, slotMeshes: Record<FurnitureType, THREE.Mesh>): { bedZ: number } {
  // 1. Kasur Busa — flush against BOTH left wall (cx - 1.86) AND rear bedroom wall (divZ) with ZERO gap!
  const bedZ = divZ + 1.05;
  const bedGroup = new THREE.Group();
  bedGroup.position.set(cx - 1.07, baseY + 0.16, bedZ);
  host.tenantKit.bed(bedGroup, false, host.sheetMat(idx, 'main'));
  bedGroup.visible = false;
  parent.add(bedGroup);
  tagInteractable(bedGroup, {
    id: `bed_${idx}`,
    kind: 'bed_sleep',
    roomIndex: idx,
    // Label lengkap (dengan nomor kamar & "Tidur" saat malam) diatur `resolveInteractionLabel`.
    label: 'Kasur Kamar',
  });
  furnitureMeshes.kasur = bedGroup;
  slotMeshes.kasur = host.createSlotBox(cx - 1.07, baseY + 0.45, bedZ, 1.5, 0.55, 1.9, idx, 'kasur', 'Pasang Kasur', parent);

  // 1b. Kasur Springbed Empuk Mewah — flush against BOTH left & rear walls with ZERO gap!
  const luxBed = new THREE.Group();
  luxBed.position.set(cx - 0.99, baseY + 0.16, bedZ + 0.03);
  host.tenantKit.bed(luxBed, true, host.sheetMat(idx, 'main'));
  luxBed.visible = false;
  parent.add(luxBed);
  tagInteractable(luxBed, {
    id: `bed_lux_${idx}`,
    kind: 'bed_sleep',
    roomIndex: idx,
    // Label lengkap (dengan nomor kamar & "Tidur" saat malam) diatur `resolveInteractionLabel`.
    label: 'Kasur Kamar',
  });
  furnitureMeshes.kasur_mewah = luxBed;
  slotMeshes.kasur_mewah = host.createSlotBox(cx - 0.99, baseY + 0.55, bedZ + 0.03, 1.7, 0.65, 2.0, idx, 'kasur_mewah', 'Pasang Springbed Empuk', parent);
  return { bedZ };
}

function buildRoomFan(host: RoomInteriorHost, cx: number, idx: number, baseY: number, parent: THREE.Object3D, furnitureMeshes: Record<FurnitureType, THREE.Group>, slotMeshes: Record<FurnitureType, THREE.Mesh>): THREE.Group {
  const fanGroup = new THREE.Group();
  fanGroup.position.set(cx - 1.45, baseY + 0.16, -4.45);
  // Point fan neatly toward the bed & center of the room (NOT toward the wall!)
  fanGroup.rotation.y = Math.PI * 0.82;
  const fanBlades = host.tenantKit.fan(fanGroup);
  fanGroup.visible = false;
  parent.add(fanGroup);
  furnitureMeshes.kipas = fanGroup;
  slotMeshes.kipas = host.createSlotBox(cx - 1.45, baseY + 0.7, -4.45, 0.6, 1.2, 0.6, idx, 'kipas', 'Pasang Kipas Angin', parent);
  return fanBlades;
}

function buildRoomBathroomFixtures(host: RoomInteriorHost, cx: number, idx: number, baseY: number, divZ: number, backZ: number, isVipB: boolean, parent: THREE.Object3D, chromeMetalMat: THREE.Material, brassKnobMat: THREE.Material, darkMetalMat: THREE.Material, darkWoodMat: THREE.Material, woodMat: THREE.Material, porcelainMat: THREE.Material, floor: 1 | 2, block: 'A' | 'B', furnitureMeshes: Record<FurnitureType, THREE.Group>, slotMeshes: Record<FurnitureType, THREE.Mesh>): { klosetX: number; klosetZ: number; wastafelZ: number } {
  // 2b. BUYABLE REAR BATHROOM ITEMS (Kloset Duduk + Jet Shower, Shower + Rak Sabun + Kaca, Wastafel + Keran Gooseneck + Cermin)
  const chromeMat = chromeMetalMat;

  // Kloset Duduk Keramik — flush against wall with ZERO gap (Blok A: back wall; Blok B: left wall facing room, clear of bathtub!)
  const klosetZ = isVipB ? backZ + 0.72 : backZ + 0.37;
  const klosetX = isVipB ? cx - 1.56 : cx - 1.15;
  const klosetGroup = new THREE.Group();
  klosetGroup.position.set(klosetX, baseY + 0.16, klosetZ);
  if (isVipB) klosetGroup.rotation.y = Math.PI / 2;
  const toiletBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.24, 12), porcelainMat);
  toiletBase.position.set(0, 0.12, 0.06);
  klosetGroup.add(toiletBase);
  const toiletBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.15, 0.2, 12), porcelainMat);
  toiletBowl.scale.set(0.95, 1, 1.22);
  toiletBowl.position.set(0, 0.3, 0.09);
  klosetGroup.add(toiletBowl);
  // Cistern tank + overhanging lid + dual flush button
  host.addBox(0.42, 0.44, 0.19, 0, 0.56, -0.18, porcelainMat, klosetGroup);
  host.addBox(0.45, 0.045, 0.22, 0, 0.795, -0.18, porcelainMat, klosetGroup);
  const seatRing = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.026, 5, 12), host.mat(0xf8fafc, 0.22));
  seatRing.rotation.x = Math.PI / 2;
  seatRing.scale.set(0.95, 1.18, 1);
  seatRing.position.set(0, 0.415, 0.09);
  klosetGroup.add(seatRing);
  const flushBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 8), chromeMat);
  flushBtn.position.set(0, 0.825, -0.18);
  klosetGroup.add(flushBtn);
  // Jet shower / bidet sprayer on right side!
  const jetBody = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.14, 8), chromeMat);
  jetBody.position.set(0.32, 0.52, -0.18);
  klosetGroup.add(jetBody);
  batchStaticFurniture(klosetGroup);
  klosetGroup.visible = false;
  parent.add(klosetGroup);
  furnitureMeshes.kloset = klosetGroup;
  slotMeshes.kloset = host.createSlotBox(klosetX, baseY + 0.55, klosetZ, 0.65, 0.85, 0.7, idx, 'kloset', 'Pasang Kloset Duduk', parent);

  // Shower & Keran Mandi (tiang + mixer keran, rain shower + hand shower, rak sabun + botol, kaca berbingkai)
  const showerZ = isVipB ? divZ - 1.05 : -9.92;
  const showerGroup = new THREE.Group();
  showerGroup.position.set(cx + 1.18, baseY + 0.16, showerZ);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.95, 8), chromeMat);
  pipe.position.set(0.32, 1.05, -0.32);
  showerGroup.add(pipe);
  // Mixer valve + handle
  host.addBox(0.18, 0.06, 0.07, 0.25, 1.02, -0.3, chromeMat, showerGroup);
  const showerArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.38, 8), chromeMat);
  showerArm.rotation.z = Math.PI / 2;
  showerArm.position.set(0.14, 1.98, -0.32);
  showerGroup.add(showerArm);
  const rainHead = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.035, 12), chromeMat);
  rainHead.position.set(-0.04, 1.94, -0.32);
  showerGroup.add(rainHead);
  // Soap rack + shampoo & body wash bottles
  host.addBox(0.3, 0.025, 0.12, 0.08, 1.18, -0.34, chromeMat, showerGroup);
  const shampoo = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.16, 8), host.mat(0x669c93, 0.55));
  shampoo.position.set(0.02, 1.27, -0.34);
  showerGroup.add(shampoo);
  const soapBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.13, 8), host.mat(0xc98c61, 0.55));
  soapBottle.position.set(0.12, 1.255, -0.34);
  showerGroup.add(soapBottle);
  // Anti-slip tray + chrome floor drain
  host.addBox(0.95, 0.06, 0.95, 0.05, 0.03, -0.05, host.mat(0xe0f2fe, 0.25), showerGroup);
  const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 8), chromeMat);
  drain.position.set(0.05, 0.062, -0.05);
  showerGroup.add(drain);
  // Tempered glass partition with aluminum frame
  const glassPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 1.85, 0.92),
    new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.36, roughness: 0.08, metalness: 0.1 })
  );
  glassPanel.position.set(-0.42, 0.96, -0.05);
  showerGroup.add(glassPanel);
  host.addBox(0.045, 1.88, 0.04, -0.42, 0.96, 0.41, chromeMat, showerGroup);
  host.addBox(0.045, 0.04, 0.94, -0.42, 1.88, -0.05, chromeMat, showerGroup);
  batchStaticFurniture(showerGroup);
  showerGroup.visible = false;
  parent.add(showerGroup);
  furnitureMeshes.shower = showerGroup;
  slotMeshes.shower = host.createSlotBox(cx + 1.18, baseY + 0.95, showerZ, 0.95, 1.8, 0.95, idx, 'shower', 'Pasang Shower & Keran', parent);

  // Wastafel & Cermin (kabinet 2 pintu + handle, cekungan porselen, keran gooseneck, sabun, & cermin berbingkai)
  const wastafelZ = divZ - 0.77;
  const wastafelGroup = new THREE.Group();
  wastafelGroup.position.set(cx - 1.48, baseY + 0.16, wastafelZ);
  host.addBox(0.46, 0.72, 0.68, 0, 0.36, 0, host.mat(0xa2b69a, 0.78), wastafelGroup);
  // Cabinet seam + 2 chrome handles
  host.addBox(0.015, 0.62, 0.015, 0.235, 0.36, 0, darkMetalMat, wastafelGroup);
  host.addBox(0.02, 0.14, 0.018, 0.245, 0.42, -0.07, chromeMat, wastafelGroup);
  host.addBox(0.02, 0.14, 0.018, 0.245, 0.42, 0.07, chromeMat, wastafelGroup);
  // Countertop + recessed basin + drain
  host.addBox(0.5, 0.1, 0.72, 0.02, 0.77, 0, porcelainMat, wastafelGroup);
  const basinInner = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.04, 12), host.mat(0xe2e8f0, 0.2));
  basinInner.scale.set(0.85, 1, 1.25);
  basinInner.position.set(0.05, 0.81, 0);
  wastafelGroup.add(basinInner);
  // Gooseneck faucet (vertical stem + curved spout)
  const faucetStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.22, 8), chromeMat);
  faucetStem.position.set(-0.14, 0.92, 0);
  wastafelGroup.add(faucetStem);
  const faucetSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 8), chromeMat);
  faucetSpout.rotation.z = Math.PI / 2.2;
  faucetSpout.position.set(-0.08, 1.02, 0);
  wastafelGroup.add(faucetSpout);
  // Hand soap pump + toothbrush cup
  const soapPump = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.11, 8), host.mat(0x8fb29b, 0.5));
  soapPump.position.set(-0.1, 0.875, 0.22);
  wastafelGroup.add(soapPump);
  const toothCup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.08, 8), host.mat(0xfef08a, 0.4));
  toothCup.position.set(-0.1, 0.86, -0.22);
  wastafelGroup.add(toothCup);
  // Framed wall mirror + small shelf
  host.addBox(0.04, 0.74, 0.62, -0.26, 1.48, 0, darkWoodMat, wastafelGroup);
  const mirror = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 0.64, 0.52),
    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, metalness: 0.85, roughness: 0.08 })
  );
  mirror.position.set(-0.24, 1.48, 0);
  wastafelGroup.add(mirror);
  host.addBox(0.12, 0.03, 0.56, -0.2, 1.1, 0, woodMat, wastafelGroup);
  batchStaticFurniture(wastafelGroup);
  wastafelGroup.visible = false;
  parent.add(wastafelGroup);
  furnitureMeshes.wastafel = wastafelGroup;
  slotMeshes.wastafel = host.createSlotBox(cx - 1.48, baseY + 0.85, wastafelZ, 0.55, 1.2, 0.75, idx, 'wastafel', 'Pasang Wastafel & Cermin', parent);
  // Solid colliders for installed bathroom fixtures (kloset, wastafel) so player never clips through them!
  const reqBathBlockB = block === 'B' ? true : undefined;
  host.colliders.push({
    minX: cx - 1.75,
    maxX: cx - 1.18,
    minZ: wastafelZ - 0.38,
    maxZ: wastafelZ + 0.38,
    floor,
    furnitureRoomIndex: idx,
    furnitureTypes: ['wastafel'],
    requireBlockB: reqBathBlockB,
  });
  host.colliders.push({
    minX: klosetX - 0.3,
    maxX: klosetX + 0.3,
    minZ: klosetZ - 0.4,
    maxZ: klosetZ + 0.3,
    floor,
    furnitureRoomIndex: idx,
    furnitureTypes: ['kloset'],
    requireBlockB: reqBathBlockB,
  });
  return { klosetX, klosetZ, wastafelZ };
}

function buildRoomStudyDesks(host: RoomInteriorHost, cx: number, idx: number, baseY: number, divZ: number, isVipB: boolean, parent: THREE.Object3D, darkWoodMat: THREE.Material, woodMat: THREE.Material, darkMetalMat: THREE.Material, porcelainMat: THREE.Material, brassKnobMat: THREE.Material, furnitureMeshes: Record<FurnitureType, THREE.Group>, slotMeshes: Record<FurnitureType, THREE.Mesh>): { deskZ: number } {
  // 3. Meja Belajar — on Blok B shifted forward to z = -5.82 so there is generous 2.5m spacing from the 65" Smart TV!
  const deskZ = isVipB ? -5.82 : -6.58;
  const linenMap = getPropTexture('linen');
  const deskGroup = new THREE.Group();
  deskGroup.position.set(cx + 1.46, baseY + 0.16, deskZ);
  deskGroup.rotation.y = -Math.PI / 2;
  host.addBox(1.24, 0.06, 0.64, 0, 0.76, 0, woodMat, deskGroup);
  for (const [lx, lz] of [[-0.56, -0.26], [0.56, -0.26], [-0.56, 0.26], [0.56, 0.26]]) {
    host.addBox(0.055, 0.74, 0.055, lx, 0.37, lz, darkWoodMat, deskGroup);
  }
  // Side 2-drawer pedestal under right half of desk
  host.addBox(0.36, 0.36, 0.54, 0.38, 0.54, 0, woodMat, deskGroup);
  host.addBox(0.32, 0.14, 0.02, 0.38, 0.62, 0.28, darkWoodMat, deskGroup);
  host.addBox(0.32, 0.14, 0.02, 0.38, 0.45, 0.28, darkWoodMat, deskGroup);
  host.addBox(0.09, 0.018, 0.025, 0.38, 0.62, 0.3, brassKnobMat, deskGroup);
  host.addBox(0.09, 0.018, 0.025, 0.38, 0.45, 0.3, brassKnobMat, deskGroup);
  // Laptop (base + keyboard + thin bezel + lit display)
  host.addBox(0.38, 0.022, 0.26, -0.14, 0.8, 0.02, darkMetalMat, deskGroup);
  host.addBox(0.38, 0.26, 0.018, -0.14, 0.93, -0.11, darkMetalMat, deskGroup);
  host.addBox(0.34, 0.21, 0.008, -0.14, 0.93, -0.098, new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45 }), deskGroup);
  // Stacked notebooks + coffee mug
  host.addBox(0.22, 0.032, 0.16, 0.36, 0.806, -0.08, host.mat(0xdc2626, 0.8), deskGroup);
  host.addBox(0.2, 0.028, 0.15, 0.35, 0.836, -0.07, host.mat(0xfacc15, 0.8), deskGroup);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.09, 8), porcelainMat);
  mug.position.set(0.22, 0.835, 0.14);
  deskGroup.add(mug);
  const chairMount = new THREE.Group();
  chairMount.position.set(-0.06, 0, 0.56);
  chairMount.rotation.y = Math.PI;
  deskGroup.add(chairMount);
  host.tenantKit.chair(chairMount);
  batchStaticFurniture(deskGroup);
  deskGroup.visible = false;
  parent.add(deskGroup);
  furnitureMeshes.meja = deskGroup;
  slotMeshes.meja = host.createSlotBox(cx + 1.46, baseY + 0.55, deskZ, 0.75, 0.85, 1.22, idx, 'meja', 'Pasang Meja Belajar', parent);

  // 3b. Meja Setup & Lampu Estetik (rangka besi hollow, mousepad, monitor + stand, speaker, lampu lengkung, kursi hidrolik)
  const proDesk = new THREE.Group();
  proDesk.position.set(cx + 1.46, baseY + 0.16, deskZ);
  proDesk.rotation.y = -Math.PI / 2;
  host.addBox(1.28, 0.06, 0.66, 0, 0.77, 0, woodMat, proDesk);
  for (const lx of [-0.58, 0.58]) {
    host.addBox(0.05, 0.76, 0.05, lx, 0.38, -0.26, darkMetalMat, proDesk);
    host.addBox(0.05, 0.76, 0.05, lx, 0.38, 0.26, darkMetalMat, proDesk);
    host.addBox(0.04, 0.04, 0.54, lx, 0.06, 0, darkMetalMat, proDesk);
  }
  // Wide deskmat + keyboard + mouse
  host.addBox(0.76, 0.008, 0.32, -0.08, 0.804, 0.08, host.mat(0x1e293b, 0.9), proDesk);
  host.addBox(0.4, 0.022, 0.14, -0.14, 0.818, 0.1, darkMetalMat, proDesk);
  const mouse = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.04, 6, 10), host.mat(0x0f172a, 0.35));
  mouse.rotation.x = Math.PI / 2;
  mouse.position.set(0.18, 0.82, 0.1);
  proDesk.add(mouse);
  // Ultrawide monitor on stand + mini speakers
  host.addBox(0.22, 0.02, 0.14, -0.08, 0.81, -0.15, darkMetalMat, proDesk);
  host.addBox(0.05, 0.22, 0.04, -0.08, 0.92, -0.16, darkMetalMat, proDesk);
  host.addBox(0.74, 0.42, 0.035, -0.08, 1.12, -0.14, host.mat(0x0f172a, 0.28), proDesk);
  host.addBox(0.7, 0.38, 0.015, -0.08, 1.12, -0.118, new THREE.MeshStandardMaterial({ color: 0x8ccfc3, emissive: 0x458f90, emissiveIntensity: 0.65 }), proDesk);
  host.addBox(0.09, 0.15, 0.1, -0.52, 0.875, -0.14, darkMetalMat, proDesk);
  // Aesthetic brass arch desk lamp
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.035, 12), brassKnobMat);
  lampBase.position.set(0.46, 0.818, -0.12);
  proDesk.add(lampBase);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.32, 8), brassKnobMat);
  lampStem.position.set(0.46, 0.98, -0.12);
  proDesk.add(lampStem);
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.16, 14), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 0.78 }));
  lampShade.position.set(0.44, 1.16, -0.1);
  proDesk.add(lampShade);
  // Ergonomic office chair with hydraulic pedestal + star base + armrests
  const chairStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.38, 8), darkMetalMat);
  chairStem.position.set(-0.04, 0.24, 0.54);
  proDesk.add(chairStem);
  for (let w = 0; w < 5; w++) {
    const ang = (w * Math.PI * 2) / 5;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.035), darkMetalMat);
    spoke.position.set(-0.04 + Math.cos(ang) * 0.12, 0.05, 0.54 + Math.sin(ang) * 0.12);
    spoke.rotation.y = -ang;
    proDesk.add(spoke);
  }
  host.addBox(0.46, 0.07, 0.44, -0.04, 0.46, 0.54, host.mat(0x4b7366, 0.82, linenMap), proDesk);
  host.addBox(0.44, 0.56, 0.07, -0.04, 0.78, 0.72, host.mat(0x749989, 0.82, linenMap), proDesk);
  host.addBox(0.04, 0.18, 0.28, -0.27, 0.58, 0.54, darkMetalMat, proDesk);
  host.addBox(0.04, 0.18, 0.28, 0.19, 0.58, 0.54, darkMetalMat, proDesk);
  batchStaticFurniture(proDesk);
  proDesk.visible = false;
  parent.add(proDesk);
  furnitureMeshes.meja_bagus = proDesk;
  slotMeshes.meja_bagus = host.createSlotBox(cx + 1.46, baseY + 0.6, deskZ, 0.8, 0.9, 1.28, idx, 'meja_bagus', 'Pasang Meja Setup Bagus', parent);
  return { deskZ };
}

function buildRoomWardrobeAndColliders(host: RoomInteriorHost, cx: number, idx: number, baseY: number, parent: THREE.Object3D, darkWoodMat: THREE.Material, woodMat: THREE.Material, brassKnobMat: THREE.Material, isVipB: boolean, addColliders: boolean, floor: 1 | 2, block: 'A' | 'B', bedZ: number, deskZ: number, klosetX: number, klosetZ: number, wastafelZ: number, furnitureMeshes: Record<FurnitureType, THREE.Group>, slotMeshes: Record<FurnitureType, THREE.Mesh>) {
  // 4. Lemari Pakaian (lis mahkota, plinth bawah, 2 pintu berpanel + cermin, 2 laci bawah, & gagang logam)
  const wardZ = isVipB ? -4.38 : -4.72;
  const wardGroup = new THREE.Group();
  wardGroup.position.set(cx + 1.52, baseY + 0.16, wardZ);
  host.addBox(0.6, 0.08, 1.08, 0, 0.04, 0, darkWoodMat, wardGroup); // plinth base
  host.addBox(0.58, 1.76, 1.05, 0, 0.96, 0, woodMat, wardGroup); // cabinet body
  host.addBox(0.63, 0.07, 1.11, 0, 1.875, 0, darkWoodMat, wardGroup); // crown cornice
  // Left & right raised door panels + center seam
  host.addBox(0.025, 1.32, 0.44, -0.295, 1.14, -0.25, darkWoodMat, wardGroup);
  host.addBox(0.025, 1.32, 0.44, -0.295, 1.14, 0.25, darkWoodMat, wardGroup);
  // Tall wardrobe mirror on right door
  const wardMirror = new THREE.Mesh(
    new THREE.BoxGeometry(0.015, 1.14, 0.34),
    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, metalness: 0.85, roughness: 0.08 })
  );
  wardMirror.position.set(-0.312, 1.14, 0.25);
  wardGroup.add(wardMirror);
  // 2 bottom drawers
  host.addBox(0.025, 0.16, 0.94, -0.295, 0.34, 0, darkWoodMat, wardGroup);
  host.addBox(0.025, 0.16, 0.94, -0.295, 0.16, 0, darkWoodMat, wardGroup);
  // Vertical brass handles on doors + horizontal pulls on drawers
  host.addBox(0.028, 0.2, 0.022, -0.32, 1.06, -0.06, brassKnobMat, wardGroup);
  host.addBox(0.028, 0.2, 0.022, -0.32, 1.06, 0.06, brassKnobMat, wardGroup);
  host.addBox(0.028, 0.022, 0.16, -0.32, 0.34, 0, brassKnobMat, wardGroup);
  host.addBox(0.028, 0.022, 0.16, -0.32, 0.16, 0, brassKnobMat, wardGroup);
  batchStaticFurniture(wardGroup);
  wardGroup.visible = false;
  parent.add(wardGroup);
  furnitureMeshes.lemari = wardGroup;
  slotMeshes.lemari = host.createSlotBox(cx + 1.52, baseY + 0.95, -4.72, 0.6, 1.75, 1.05, idx, 'lemari', 'Pasang Lemari Pakaian', parent);

  // Dynamic in-room furniture colliders (Kasur, Meja+Kursi, Lemari, Kipas, Kloset, Wastafel)
  if (addColliders) {
    const reqBlockB = block === 'B' ? true : undefined;
    host.colliders.push({
      minX: cx - 1.84,
      maxX: cx - 0.1,
      minZ: bedZ - 1.05,
      maxZ: bedZ + 1.05,
      floor,
      furnitureRoomIndex: idx,
      furnitureTypes: ['kasur', 'kasur_mewah'],
      requireBlockB: reqBlockB,
    });
    host.colliders.push({
      minX: cx + 0.98,
      maxX: cx + 1.88,
      minZ: deskZ - 0.64,
      maxZ: deskZ + 0.64,
      floor,
      furnitureRoomIndex: idx,
      furnitureTypes: ['meja', 'meja_bagus'],
      requireBlockB: reqBlockB,
    });
    host.colliders.push({
      minX: cx + 1.18,
      maxX: cx + 1.86,
      minZ: -5.28,
      maxZ: -4.16,
      floor,
      furnitureRoomIndex: idx,
      furnitureTypes: ['lemari'],
      requireBlockB: reqBlockB,
    });
    host.colliders.push({
      minX: cx - 1.72,
      maxX: cx - 1.18,
      minZ: -4.72,
      maxZ: -4.18,
      floor,
      furnitureRoomIndex: idx,
      furnitureTypes: ['kipas'],
      requireBlockB: reqBlockB,
    });
    host.colliders.push({
      minX: klosetX - 0.27,
      maxX: klosetX + 0.27,
      minZ: klosetZ - 0.35,
      maxZ: klosetZ + 0.33,
      floor,
      furnitureRoomIndex: idx,
      furnitureTypes: ['kloset'],
      requireBlockB: reqBlockB,
    });
    host.colliders.push({
      minX: cx - 1.76,
      maxX: cx - 1.18,
      minZ: wastafelZ - 0.38,
      maxZ: wastafelZ + 0.37,
      floor,
      furnitureRoomIndex: idx,
      furnitureTypes: ['wastafel'],
      requireBlockB: reqBlockB,
    });
  }
}

export function buildRoomDecor(host: RoomInteriorHost, cx: number, idx: number, baseY: number, divZ: number, parent: THREE.Object3D, darkWoodMat: THREE.Material, furnitureMeshes: Record<FurnitureType, THREE.Group>, slotMeshes: Record<FurnitureType, THREE.Mesh>, frontWallGroup: THREE.Group) {
  buildRoomAcUnit(host, cx, idx, baseY, divZ, parent, furnitureMeshes, slotMeshes);
  buildRoomRug(host, cx, idx, baseY, parent, furnitureMeshes, slotMeshes);
  buildRoomAmbientDetails(host, cx, idx, baseY, divZ, parent, frontWallGroup);
  buildRoomPlantAndPoster(host, cx, idx, baseY, divZ, parent, darkWoodMat, furnitureMeshes, slotMeshes);
}

function buildRoomAcUnit(host: RoomInteriorHost, cx: number, idx: number, baseY: number, divZ: number, parent: THREE.Object3D, furnitureMeshes: Record<FurnitureType, THREE.Group>, slotMeshes: Record<FurnitureType, THREE.Mesh>): void {
  // 5. AC 1/2 PK (bodi putih mengkilap, louver swing miring, display suhu LED, & pipa ke dinding)
  const acGroup = new THREE.Group();
  acGroup.position.set(cx - 0.9, baseY + 2.55, divZ + 0.17);
  host.tenantKit.aircon(acGroup);
  acGroup.visible = false;
  parent.add(acGroup);
  tagInteractable(acGroup, {
    id: `ac_${idx}`,
    kind: 'ac',
    roomIndex: idx,
    // Label lengkap ("Perbaiki AC Kamar N" saat rusak) diatur `resolveInteractionLabel`.
    label: 'AC Kamar',
  });
  furnitureMeshes.ac = acGroup;
  slotMeshes.ac = host.createSlotBox(cx - 0.9, baseY + 2.55, divZ + 0.17, 1.15, 0.36, 0.3, idx, 'ac', 'Pasang AC 1/2 PK', parent);
}

function buildRoomRug(host: RoomInteriorHost, cx: number, idx: number, baseY: number, parent: THREE.Object3D, furnitureMeshes: Record<FurnitureType, THREE.Group>, slotMeshes: Record<FurnitureType, THREE.Mesh>): void {
  // 6. Karpet Estetik Tenun (border tenun + rumbai kiri-kanan)
  const rugGroup = new THREE.Group();
  rugGroup.position.set(cx + 0.15, baseY + 0.175, -5.15);
  host.addBox(1.86, 0.026, 1.38, 0, 0, 0, host.mat(0xfef3c7, 0.96), rugGroup);
  host.addBox(1.62, 0.03, 1.14, 0, 0.002, 0, host.mat(0xb47853, 0.96), rugGroup);
  host.addBox(1.36, 0.032, 0.88, 0, 0.003, 0, host.mat(0xfffbeb, 0.96), rugGroup);
  // Tassels along left & right edges
  for (let tz = -0.58; tz <= 0.58; tz += 0.16) {
    host.addBox(0.08, 0.014, 0.035, -0.96, 0, tz, host.mat(0xd7ad70, 0.95), rugGroup, false, false);
    host.addBox(0.08, 0.014, 0.035, 0.96, 0, tz, host.mat(0xd7ad70, 0.95), rugGroup, false, false);
  }
  batchStaticFurniture(rugGroup);
  rugGroup.visible = false;
  parent.add(rugGroup);
  furnitureMeshes.karpet = rugGroup;
  slotMeshes.karpet = host.createSlotBox(cx + 0.15, baseY + 0.22, -5.15, 1.8, 0.12, 1.5, idx, 'karpet', 'Pasang Karpet Estetik', parent);
}

function buildRoomAmbientDetails(host: RoomInteriorHost, cx: number, idx: number, baseY: number, divZ: number, parent: THREE.Object3D, frontWallGroup: THREE.Group): void {
  // Cozy Indonesian Room Ambient Details (tikar pandan, jam dinding, kalender, gorden biru, & sinar matahari!)
  const tikarTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e5b96f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c89648';
    ctx.lineWidth = 2;
    for (let y = 6; y < h; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let y = 12; y < h; y += 24) {
      ctx.fillStyle = '#b97749';
      ctx.fillRect(0, y, w, 4);
      ctx.fillStyle = '#8b925e';
      ctx.fillRect(0, y + 10, w, 3);
    }
    ctx.strokeStyle = '#a26a3c';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  });
  const tikar = new THREE.Mesh(
    new THREE.PlaneGeometry(0.89, 2.14),
    new THREE.MeshStandardMaterial({
      map: tikarTex,
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  tikar.rotation.x = -Math.PI / 2;
  tikar.position.set(cx + 0.16, baseY + 0.172, -5.47);
  parent.add(tikar);

  // Wall clock & Indonesian calendar on back wall
  const clockTex = makeCanvasTexture(96, 96, (ctx, w, h) => {
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 39, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w / 2, h / 2);
    ctx.lineTo(w / 2, 24);
    ctx.moveTo(w / 2, h / 2);
    ctx.lineTo(w / 2 + 18, h / 2 + 6);
    ctx.stroke();
  });
  const wallClock = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 18),
    new THREE.MeshBasicMaterial({ map: clockTex })
  );
  wallClock.position.set(cx + 1.32, baseY + 2.35, divZ + 0.13);
  parent.add(wallClock);

  const calTex = makeCanvasTexture(96, 128, (ctx, w, h) => {
    ctx.fillStyle = '#fefefe';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('2026', w / 2, 24);
    ctx.fillStyle = '#334155';
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        ctx.fillRect(10 + c * 16, 46 + r * 18, 10, 10);
      }
    }
  });
  // Compact calendar placed neatly above the desk (well clear of the AC!)
  const wallCal = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.32),
    new THREE.MeshBasicMaterial({ map: calTex })
  );
  wallCal.position.set(cx + 1.44, baseY + 1.62, divZ + 0.13);
  parent.add(wallCal);

  // Blue curtains framing the front window + warm golden sunlight shafts on the room floor!
  const curtainMat = host.mat(0x38bdf8, 0.85);
  host.addBox(0.18, 1.02, 0.08, cx - 1.52, baseY + 1.62, -3.65, curtainMat, frontWallGroup, false, false);
  host.addBox(0.18, 1.02, 0.08, cx - 0.58, baseY + 1.62, -3.65, curtainMat, frontWallGroup, false, false);
  const sunShaftMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  sunShaftMat.userData.mutable = true;
  host.sunShaftMats?.push(sunShaftMat);
  for (let si = 0; si < 3; si++) {
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 1.25), sunShaftMat);
    shaft.rotation.x = -Math.PI / 2;
    shaft.rotation.z = -0.35;
    shaft.position.set(cx - 0.85 + si * 0.42, baseY + 0.174 + si * 0.001, -4.65);
    parent.add(shaft);
  }
}

function buildRoomPlantAndPoster(host: RoomInteriorHost, cx: number, idx: number, baseY: number, divZ: number, parent: THREE.Object3D, darkWoodMat: THREE.Material, furnitureMeshes: Record<FurnitureType, THREE.Group>, slotMeshes: Record<FurnitureType, THREE.Mesh>): void {
  // 7. Tanaman Hias Monstera
  const plantGroup = new THREE.Group();
  plantGroup.position.set(cx + 1.48, baseY + 0.16, -3.98);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.34, 12), host.mat(0xd97706, 0.75));
  pot.position.y = 0.17;
  plantGroup.add(pot);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 4), host.mat(0x739764, 0.65));
    leaf.scale.set(1.2, 0.25, 0.95);
    leaf.position.set(Math.cos(ang) * 0.2, 0.48 + (i % 2) * 0.16, Math.sin(ang) * 0.2);
    leaf.rotation.set(0.35, ang, 0.25);
    plantGroup.add(leaf);
  }
  batchStaticFurniture(plantGroup);
  plantGroup.visible = false;
  parent.add(plantGroup);
  furnitureMeshes.tanaman = plantGroup;
  slotMeshes.tanaman = host.createSlotBox(cx + 1.48, baseY + 0.45, -3.98, 0.55, 0.7, 0.55, idx, 'tanaman', 'Pasang Tanaman Hias', parent);

  // 8. Lukisan & Wall Art
  const posterGroup = new THREE.Group();
  posterGroup.position.set(cx - 1.05, baseY + 1.75, divZ + 0.14);
  host.addBox(0.92, 0.68, 0.05, 0, 0, 0, darkWoodMat, posterGroup);
  const artTex = makeCanvasTexture(200, 140, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#fbcfe8');
    grad.addColorStop(0.5, '#fde68a');
    grad.addColorStop(1, '#bae6fd');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(w * 0.65, h * 0.38, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w * 0.45, h * 0.45);
    ctx.lineTo(w * 0.85, h);
    ctx.fill();
  });
  const artPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.82, 0.58),
    new THREE.MeshBasicMaterial({ map: artTex })
  );
  artPlane.position.z = 0.03;
  posterGroup.add(artPlane);
  batchStaticFurniture(posterGroup);
  posterGroup.visible = false;
  parent.add(posterGroup);
  furnitureMeshes.poster = posterGroup;
  slotMeshes.poster = host.createSlotBox(cx - 1.05, baseY + 1.75, divZ + 0.17, 0.95, 0.7, 0.14, idx, 'poster', 'Pasang Wall Art', parent);
}

