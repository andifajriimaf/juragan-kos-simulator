import { refreshBoxBatch } from './buildingBoxBatch.ts';
// Wall cutaway berbasis 360° line-of-sight: menyembunyikan dinding/atap yang
// menghalangi kamera ke Juragan (kamar Blok A/B Lt.1–2, & laundry mewah/biasa).
// Dipisah dari KosWorld; host menyediakan objek & daftar kamar.

import type * as THREE from 'three';
import { isPointInsideLaundryInterior, LAUNDRY_LOT } from './laundryBounds.ts';
import { segmentIntersectsBox2D } from './kosUtils.ts';
import type { RoomVisuals } from './KosWorld';

// Link the two separate wall batches without serializing scene objects into userData.
export const laundrySideWalls = new WeakMap<THREE.Object3D, THREE.Object3D>();

/** Bagian KosWorld yang dibaca & ditulis cutaway dinding. */
export interface WallCutawayHost {
  readonly currentSideBusiness: string;
  readonly laundryBackWall: THREE.Object3D | null;
  readonly laundryRightWall: THREE.Object3D | null;
  readonly laundryLeftWallGroup: THREE.Object3D | null;
  readonly roofGroup: THREE.Group;
  readonly blockBRoof: THREE.Group;
  readonly ceilingMesh: THREE.Mesh;
  readonly rooms: ReadonlyArray<Pick<RoomVisuals, 'floor' | 'block' | 'centerX' | 'frontWallGroup' | 'leftWallMesh' | 'rightWallMesh' | 'backWallMesh'>>;
}

export function updateWallCutawayState(
  host: WallCutawayHost,
  cameraPos: THREE.Vector3,
  playerPos: THREE.Vector3,
  isIsometric: boolean,
  inRoom: boolean,
  playerFloor: number
): void {
  // Smart 360° Line-of-Sight Wall Cutaway for Laundry (dedicated adjacent building after `laundry_mewah`, or classic front kiosk before)
  const isLuxLaundryNow = host.currentSideBusiness.startsWith('laundry_lux_');
  if (isLuxLaundryNow) {
    const lcx = LAUNDRY_LOT.centerX;
    const lcz = LAUNDRY_LOT.centerZ;
    const playerInLaundryBounds = isPointInsideLaundryInterior(playerPos.x, playerPos.z, true);
    if (host.laundryBackWall) {
      const blocksBack = segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, lcx - 5.0, lcx + 5.0, lcz - 3.9, lcz - 3.45);
      host.laundryBackWall.visible = !blocksBack;
      const side = laundrySideWalls.get(host.laundryBackWall);
      if (side) side.visible = !(playerInLaundryBounds && cameraPos.x < lcx - 4.75);
    }
    if (host.laundryRightWall) {
      const blocksRight = segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, lcx + 4.65, lcx + 5.1, lcz - 3.9, lcz + 3.85);
      host.laundryRightWall.visible = !blocksRight;
    }
    if (host.laundryLeftWallGroup) {
      const blocksFront =
        playerInLaundryBounds ||
        segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, lcx - 5.0, lcx + 5.0, lcz + 3.4, lcz + 3.95);
      host.laundryLeftWallGroup.visible = !blocksFront;
    }
  } else {
    const playerInBasicLaundry = isPointInsideLaundryInterior(playerPos.x, playerPos.z, false);
    if (host.laundryBackWall) {
      const blocksBack = segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, 20.8, 21.3, -0.1, 5.2);
      host.laundryBackWall.visible = !blocksBack;
    }
    if (host.laundryRightWall) {
      const blocksRight = segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, 17.4, 21.3, 4.85, 5.25);
      host.laundryRightWall.visible = !blocksRight;
    }
    if (host.laundryLeftWallGroup) {
      const blocksLeft =
        playerInBasicLaundry ||
        segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, 17.4, 21.3, -0.15, 0.25);
      host.laundryLeftWallGroup.visible = !blocksLeft;
    }
  }

  // Smart 360° Line-of-Sight Wall Cutaway for ALL kos rooms (both Floor 1 & Floor 2, Blok A & Blok B!):
  // Automatically hides any room wall standing between the camera and Juragan from ANY rotation angle!
  const camBehindBuilding = cameraPos.z < -2.5 && playerPos.z > cameraPos.z + 1.2;
  if (camBehindBuilding && isIsometric) {
    host.roofGroup.visible = false;
    host.blockBRoof.visible = false;
    host.ceilingMesh.visible = false;
  }
  for (const rv of host.rooms) {
    const isPlayerInThisRoom =
      inRoom &&
      rv.floor === playerFloor &&
      Math.abs(playerPos.x - rv.centerX) < 2.05;
    // Generous padded bounds so adjacent wall/door/window panels never fill the lens when rotating camera
    const pad = 1.45;
    const isVipB = rv.block === 'B';
    const backMinZ = isVipB ? -12.75 : -8.55;
    const backMaxZ = isVipB ? -11.95 : -7.75;
    const sideMinZ = isVipB ? -12.6 : -8.4;
    const backCamThreshold = isVipB ? -12.1 : -7.9;
    const blocksFront = segmentIntersectsBox2D(
      cameraPos.x, cameraPos.z, playerPos.x, playerPos.z,
      rv.centerX - 2.0 - pad, rv.centerX + 2.0 + pad, -3.65, -2.85
    );
    const blocksBack = segmentIntersectsBox2D(
      cameraPos.x, cameraPos.z, playerPos.x, playerPos.z,
      rv.centerX - 2.05 - pad, rv.centerX + 2.05 + pad, backMinZ, backMaxZ
    );
    const blocksLeft = segmentIntersectsBox2D(
      cameraPos.x, cameraPos.z, playerPos.x, playerPos.z,
      rv.centerX - 2.35, rv.centerX - 1.65, sideMinZ - pad * 0.5, -2.9 + pad * 0.5
    );
    const blocksRight = segmentIntersectsBox2D(
      cameraPos.x, cameraPos.z, playerPos.x, playerPos.z,
      rv.centerX + 1.65, rv.centerX + 2.35, sideMinZ - pad * 0.5, -2.9 + pad * 0.5
    );

    rv.frontWallGroup.visible = !isPlayerInThisRoom && !blocksFront;
    setWallVisible(rv.backWallMesh, !blocksBack && (!isPlayerInThisRoom || cameraPos.z > backCamThreshold));
    setWallVisible(rv.leftWallMesh, !blocksLeft);
    setWallVisible(rv.rightWallMesh, !blocksRight);
  }
}

function setWallVisible(wall: THREE.Mesh, visible: boolean): void {
  if (wall.visible === visible) return;
  wall.visible = visible;
  refreshBoxBatch(wall);
}
