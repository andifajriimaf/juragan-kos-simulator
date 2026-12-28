import { batchBuildingBoxes } from './buildingBoxBatch.ts';
import * as THREE from 'three';
import { getWallPaint } from '../data/data.ts';
import type { AABB } from './KosWorld.ts';
import { tagInteractable } from './kosUtils.ts';
import { makeWarmFloorTexture } from './stylized.ts';
import {
  getRoomSurfaceBumpTexture,
  getRoomSurfaceRoughnessTexture,
  getRoomSurfaceTexture,
} from './roomSurfaceTextures.ts';

export interface RoomShellBuilderHost {
  readonly isAndroidGpu: boolean;
  vipBedFloorTex: THREE.Texture | null;
  readonly interactables: THREE.Object3D[];
  readonly colliders: AABB[];
  mat(color: number, roughness?: number, map?: THREE.Texture, mutable?: boolean): THREE.Material;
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

export interface RoomShellBuildParams {
  readonly cx: number;
  readonly idx: number;
  readonly roomNum: number;
  readonly parent: THREE.Object3D;
  readonly baseY: number;
  readonly addColliders: boolean;
  readonly floor: 1 | 2;
  readonly block: 'A' | 'B';
}

export interface RoomShellBuildResult {
  readonly wallMat: THREE.MeshStandardMaterial;
  readonly leftWallMesh: THREE.Mesh;
  readonly rightWallMesh: THREE.Mesh;
  readonly backWallMesh: THREE.Mesh;
  readonly bathDoorPivot: THREE.Group;
  readonly isVipB: boolean;
  readonly bedExt: number;
  readonly divZ: number;
  readonly bathCenterZ: number;
  readonly backZ: number;
}

// A floor belongs to one block and storey. Use separate batches for the bedroom
// and bathroom tiles, preserving the original UVs and the thin overlay height.
const ROOMS_PER_STOREY = 3;

function addFloorSlab(parent: THREE.Object3D, material: THREE.Material, capacity: number,
  w: number, h: number, d: number, x: number, y: number, z: number): void {
  let slab = parent.children.find((child): child is THREE.InstancedMesh =>
    child instanceof THREE.InstancedMesh && child.name === 'room-floor-slabs' &&
    child.material === material && child.count < child.instanceMatrix.count);
  if (!slab) {
    slab = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, capacity);
    slab.name = 'room-floor-slabs';
    slab.count = 0;
    slab.receiveShadow = true;
    slab.userData.noOcclusion = true;
    parent.add(slab);
  }
  slab.setMatrixAt(slab.count++, new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
  slab.instanceMatrix.needsUpdate = true;
  slab.boundingSphere = null;
}

/**
 * Membangun cangkang kamar tidur, lantai seragam (bebas z-fighting & terlindungi noOcclusion),
 * sekat + pintu kamar mandi interaktif, ekstensi kamar mandi belakang, & collider ruangan.
 */
export function buildRoomShellAndBathroom(
  host: RoomShellBuilderHost,
  params: RoomShellBuildParams
): RoomShellBuildResult {
  const { cx, idx, roomNum, parent, baseY, addColliders, floor, block } = params;

  const shellStart = parent.children.length;
  // Dedicated paintable interior wall material per room!
  // Dilengkapi bumpMap & roughnessMap plester bersama (di-cache) untuk relief halus di non-Android.
  const wallMat = host.isAndroidGpu
    ? (new THREE.MeshLambertMaterial({
        color: getWallPaint('krem').hex,
        map: getRoomSurfaceTexture('plaster'),
      }) as unknown as THREE.MeshStandardMaterial)
    : new THREE.MeshStandardMaterial({
        color: getWallPaint('krem').hex,
        roughness: 0.9,
        metalness: 0.02,
        map: getRoomSurfaceTexture('plaster'),
        bumpMap: getRoomSurfaceBumpTexture('plaster'),
        bumpScale: 0.018,
        roughnessMap: getRoomSurfaceRoughnessTexture('plaster'),
      });

  const isVipB = block === 'B';
  const bedExt = isVipB ? 1.2 : 0; // Blok B bedrooms are +1.2m deeper (5.85m VIP suite!)
  const divZ = -8.15 - bedExt; // -8.15 for Blok A, -9.35 for Blok B
  const bathDepth = isVipB ? 3.2 : 2.52; // Blok B spa bathrooms are 3.2m deep!
  const bathCenterZ = divZ - bathDepth / 2;
  const backZ = divZ - bathDepth + 0.12; // -10.55 for Blok A, -12.43 for Blok B
  const bedDepth = 4.65 + bedExt;
  const bedCenterZ = -3.5 - bedDepth / 2;

  // Expanded spacious bedroom depth (Blok A: z = -3.5 .. -8.15; Blok B VIP: z = -3.5 .. -9.35!)
  const leftWallMesh = host.addBox(0.04, 3.05, bedDepth, cx - 1.88, baseY + 1.64, bedCenterZ, wallMat, parent, false, true);
  const rightWallMesh = host.addBox(0.04, 3.05, bedDepth, cx + 1.88, baseY + 1.64, bedCenterZ, wallMat, parent, false, true);
  if (!host.vipBedFloorTex) {
    host.vipBedFloorTex = makeWarmFloorTexture('#f8f4ee', '#efe7dc', '#dfd3c3', 6, 4);
  }
  const bedFloorMat = isVipB
    ? host.mat(0xffffff, 0.28, host.vipBedFloorTex ?? undefined)
    : host.mat(0xf6dfc1, 0.85, host.vipBedFloorTex ?? undefined);
  const bedFloorExtDepth = 0.6 + bedExt;
  addFloorSlab(parent, bedFloorMat, ROOMS_PER_STOREY * 2,
    3.96, 0.16, bedFloorExtDepth, cx, baseY + 0.08, -7.6 - bedFloorExtDepth / 2);
  // Seamless full-depth bedroom floor overlay for all rooms (Blok A & Blok B),
  // kept at top y = baseY + 0.166 so base slab (0.16) doesn't z-fight and floor decals (tikar 0.172, leakPuddle/rug 0.175) stay visible
  addFloorSlab(parent, bedFloorMat, ROOMS_PER_STOREY * 2,
    3.84, 0.004, bedDepth, cx, baseY + 0.164, bedCenterZ);
  host.addBox(0.18, 3.08, 0.85 + bedExt, cx - 1.92, baseY + 1.64, -7.75 - bedExt / 2, wallMat, parent);
  host.addBox(0.18, 3.08, 0.85 + bedExt, cx + 1.92, baseY + 1.64, -7.75 - bedExt / 2, wallMat, parent);

  // Divider wall at z = divZ between bedroom & rear bathroom with WIDE 1.04m doorway (cx - 0.16 .. cx + 0.88)!
  host.addBox(1.84, 3.08, 0.16, cx - 1.08, baseY + 1.64, divZ, wallMat, parent);
  host.addBox(1.12, 3.08, 0.16, cx + 1.44, baseY + 1.64, divZ, wallMat, parent);
  host.addBox(1.06, 0.88, 0.16, cx + 0.36, baseY + 2.74, divZ, wallMat, parent);
  // Frosted PVC bathroom doorway frame + REAL INTERACTIVE HINGED BATHROOM DOOR!
  host.addBox(0.06, 2.25, 0.18, cx - 0.16, baseY + 1.24, divZ, host.mat(0xe7c69a, 0.65), parent);
  host.addBox(0.06, 2.25, 0.18, cx + 0.88, baseY + 1.24, divZ, host.mat(0xe7c69a, 0.65), parent);
  const bathDoorPivot = new THREE.Group();
  bathDoorPivot.position.set(cx - 0.14, baseY + 0.16, divZ);
  const bathDoorPanel = host.addBox(1.0, 2.12, 0.08, 0.5, 1.06, 0, host.mat(isVipB ? 0x946041 : 0xc89469, 0.75), bathDoorPivot);
  const knobs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 4),
    host.mat(isVipB ? 0xf59e0b : 0xe2e8f0, 0.25), 2);
  const knobPose = new THREE.Matrix4();
  knobs.setMatrixAt(0, knobPose.makeTranslation(0.86, 1, 0.06));
  knobs.setMatrixAt(1, knobPose.makeTranslation(0.86, 1, -0.06));
  bathDoorPivot.add(knobs);
  tagInteractable(bathDoorPivot, {
    id: `bath_door_${idx}`,
    kind: 'bath_door',
    roomIndex: idx,
    label: `Buka / Tutup Pintu Kamar Mandi ${roomNum}`,
  });
  parent.add(bathDoorPivot);
  host.interactables.push(bathDoorPanel);

  // REAR EN-SUITE BATHROOM EXTENSION (Blok B: spacious 3.2m luxury marble spa bathroom!)
  const bathFloorMat = isVipB
    ? host.mat(0xffffff, 0.25, makeWarmFloorTexture('#f1f5f9', '#e2e8f0', '#cbd5e1', 5, 4))
    : host.mat(0xfff4df, 0.48, getRoomSurfaceTexture('bathTile'));
  addFloorSlab(parent, bathFloorMat, ROOMS_PER_STOREY,
    3.96, 0.16, bathDepth, cx, baseY + 0.08, bathCenterZ);
  const backWallMesh = host.addBox(3.96, 3.08, 0.18, cx, baseY + 1.64, backZ, wallMat, parent);
  host.addBox(0.18, 3.08, bathDepth, cx - 1.92, baseY + 1.64, bathCenterZ, wallMat, parent);
  host.addBox(0.18, 3.08, bathDepth, cx + 1.92, baseY + 1.64, bathCenterZ, wallMat, parent);
  batchBuildingBoxes(parent, shellStart);
  // The switch-controlled bathroom bulb is built with the bedroom fixtures.
  if (addColliders) {
    const reqB = block === 'B' ? true : undefined;
    // Full-depth bedroom & bathroom side-wall colliders (Blok B needs up to -3.4 since only Blok A had global partition colliders!)
    const sideMaxZ = block === 'B' ? -3.4 : -7.4;
    host.colliders.push({ minX: cx - 2.04, maxX: cx - 1.8, minZ: backZ - 0.15, maxZ: sideMaxZ, floor, requireBlockB: reqB });
    host.colliders.push({ minX: cx + 1.8, maxX: cx + 2.04, minZ: backZ - 0.15, maxZ: sideMaxZ, floor, requireBlockB: reqB });
    // Divider left & right of wide 1.04m bathroom doorway (cx - 0.16 .. cx + 0.88 is OPEN!)
    host.colliders.push({ minX: cx - 2.0, maxX: cx - 0.22, minZ: divZ - 0.1, maxZ: divZ + 0.1, floor, requireBlockB: reqB });
    host.colliders.push({ minX: cx + 0.92, maxX: cx + 2.0, minZ: divZ - 0.1, maxZ: divZ + 0.1, floor, requireBlockB: reqB });
    // Interactive bathroom door collider (opens when room.bathDoorOpen is true!)
    host.colliders.push({
      minX: cx - 0.18,
      maxX: cx + 0.9,
      minZ: divZ - 0.1,
      maxZ: divZ + 0.1,
      bathDoorRoomIndex: idx,
      floor,
      requireBlockB: reqB,
    });
    // Rear bathroom outer back wall
    host.colliders.push({ minX: cx - 2.0, maxX: cx + 2.0, minZ: backZ - 0.15, maxZ: backZ + 0.13, floor, requireBlockB: reqB });
  }

  return {
    wallMat,
    leftWallMesh,
    rightWallMesh,
    backWallMesh,
    bathDoorPivot,
    isVipB,
    bedExt,
    divZ,
    bathCenterZ,
    backZ,
  };
}
