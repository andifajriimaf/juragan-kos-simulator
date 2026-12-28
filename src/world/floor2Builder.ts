import { batchBuildingBoxes } from './buildingBoxBatch.ts';
import { balconyGarden, cozyStairs, porchPosts } from './cozyVeranda.ts';
// Lantai 2 Blok A: slab & balkon, railing, dinding lantai 2, pilar teras,
// tangga luar, dan kamar 201–203. Dipisah dari KosWorld; host menyediakan grup,
// material factory, & builder kamar.

import * as THREE from 'three';
import { makeCanvasTexture } from './kosUtils.ts';

/** Bagian KosWorld yang diisi oleh builder lantai 2 Blok A. */
export interface Floor2BuilderHost {
  readonly scene: THREE.Scene;
  readonly secondFloorGroup: THREE.Group;
  readonly floor2BasePillars: THREE.Group;
  readonly starterVerandaMat: THREE.MeshStandardMaterial | null;
  readonly porchBulbMats?: THREE.MeshStandardMaterial[];
  floor2RightRailMesh: THREE.Mesh | null;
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
  buildRoomFrontAndInterior(
    cx: number,
    idx: number,
    roomNum: number,
    wallCream: THREE.Material,
    woodMat: THREE.Material,
    darkWoodMat: THREE.Material,
    parent?: THREE.Object3D,
    baseY?: number,
    addColliders?: boolean,
    floor?: 1 | 2,
    block?: 'A' | 'B'
  ): void;
}

export function buildFloor2BlockAGroup(
  host: Floor2BuilderHost,
  wallCream: THREE.Material,
  woodMat: THREE.Material,
  darkWoodMat: THREE.Material,
  _steelMat: THREE.Material,
  floor2Y: number
): void {
  // 3. LANTAI 2 (2nd Story: Balcony, Walkable Staircase, & Rooms 201–203)
  host.secondFloorGroup.visible = false;
  const steelMat = host.mat(0x526043, 0.78);
  // 2nd-floor slab + balcony deck (shares starterVerandaMat so Kos Theme colors apply seamlessly)
  const floor2DeckMat = host.starterVerandaMat ?? host.mat(0xe7e5e4, 0.78);
  host.addBox(12.6, 0.22, 6.45, 0, floor2Y, -4.35, floor2DeckMat, host.secondFloorGroup);
  // Landing bridge flush with 2nd-floor slab (x = -7.68 .. -6.30, zero gap & zero overlap!) + safety guard rails
  host.addBox(1.38, 0.22, 2.48, -6.99, floor2Y, -2.35, floor2DeckMat, host.secondFloorGroup);
  // Back safety railing on landing (flush with Room 201 front wall line)
  host.addBox(1.75, 0.95, 0.08, -6.8, floor2Y + 0.52, -3.54, steelMat, host.secondFloorGroup);
  // Left safety railing on landing
  host.addBox(0.08, 0.95, 2.44, -7.62, floor2Y + 0.52, -2.34, steelMat, host.secondFloorGroup);
  // Outer side, rear, & divider walls for 2nd floor — full-depth cream exterior matching front facade uniformly!
  host.addBox(0.22, 3.2, 7.25, -6.0, floor2Y + 1.65, -7.08, wallCream, host.secondFloorGroup);
  host.addBox(0.22, 3.2, 7.25, 6.0, floor2Y + 1.65, -7.08, wallCream, host.secondFloorGroup);
  host.addBox(12.22, 3.2, 0.18, 0, floor2Y + 1.65, -10.68, wallCream, host.secondFloorGroup);
  host.addBox(0.18, 3.18, 4.0, -2.0, floor2Y + 1.65, -5.5, wallCream, host.secondFloorGroup);
  host.addBox(0.18, 3.18, 4.0, 2.0, floor2Y + 1.65, -5.5, wallCream, host.secondFloorGroup);
  // 2nd-floor veranda pillars, wooden knee-braces & sleek railing (open at left stair entrance; stone plinths are built per room in roomInteriorBuilder)
  host.addBox(12.24, 0.16, 0.2, 0, floor2Y + 3.06, -1.25, darkWoodMat, host.secondFloorGroup);
  const posts = porchPosts(false);
  posts.position.y = floor2Y;
  host.floor2BasePillars.add(posts);
  host.addBox(12.5, 0.07, 2.42, 0, floor2Y + 3.16, -2.35, host.mat(0xffebcd, 0.88), host.secondFloorGroup, false, true);
  // The residence sign replaces this badge after the luxury upgrade.
  const badgeMap = makeCanvasTexture(96, 48, (ctx, w, h) => {
    ctx.fillStyle = '#67391d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#edb773';
    ctx.fillRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#522d1d';
    ctx.font = 'bold 37px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('A', w / 2, h / 2 + 2);
  });
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshBasicMaterial({ map: badgeMap }));
  badge.position.set(0, floor2Y, -0.99);
  host.floor2BasePillars.add(badge);
  host.secondFloorGroup.add(host.floor2BasePillars);
  host.addBox(12.2, 0.08, 0.08, 0, floor2Y + 0.98, -1.22, woodMat, host.secondFloorGroup);
  host.addBox(12.2, 0.05, 0.05, 0, floor2Y + 0.25, -1.22, steelMat, host.secondFloorGroup);
  const balusterXs: number[] = [];
  for (let bx = -5.8; bx <= 5.8; bx += 0.65) balusterXs.push(bx);
  const balusterInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.92, 0.05), steelMat, balusterXs.length);
  balusterInst.name = 'floor2-balusters-instanced';
  balusterInst.userData.noOcclusion = true;
  const balDummy = new THREE.Object3D();
  for (let i = 0; i < balusterXs.length; i++) {
    balDummy.position.set(balusterXs[i], floor2Y + 0.5, -1.22);
    balDummy.updateMatrix();
    balusterInst.setMatrixAt(i, balDummy.matrix);
  }
  balusterInst.instanceMatrix.needsUpdate = true;
  host.secondFloorGroup.add(balusterInst);
  batchBuildingBoxes(host.secondFloorGroup);
  // Right safety railing on 2nd-floor balcony (hidden automatically once Blok B Lantai 2 skybridge connects!)
  host.floor2RightRailMesh = host.addBox(0.08, 0.95, 2.35, 6.22, floor2Y + 0.52, -2.35, steelMat, host.secondFloorGroup);
  // Build upstairs rooms 201, 202, 203 (indices 3, 4, 5) with floor-2 colliders!
  [-4.0, 0.0, 4.0].forEach((cx, i) => {
    host.buildRoomFrontAndInterior(cx, 3 + i, 201 + i, wallCream, woodMat, darkWoodMat, host.secondFloorGroup, floor2Y, true, 2, 'A');
  });

  // Lampu step-light hangat tangga & koridor Lt.2 (emissive + halo, 0 PointLight baru, ikut porchBulbMats)
  const stepLampHousingMat = host.mat(0x77432a, 0.5);
  const stepLampEmissiveMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 0,
    roughness: 0.25,
  });
  stepLampEmissiveMat.userData.mutable = true;
  host.porchBulbMats?.push(stepLampEmissiveMat);
  const stepHaloGeo = new THREE.CircleGeometry(0.28, 12);
  const stepHaloMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const halos = new THREE.InstancedMesh(stepHaloGeo, stepHaloMat, 3);
  const pose = new THREE.Matrix4();
  halos.count = 0;
  host.secondFloorGroup.add(cozyStairs(stepLampEmissiveMat), halos);
  const lightStart = host.secondFloorGroup.children.length;
  for (const lx of [-4.0, 0.0, 4.0]) {
    // Tempel di depan dinding header pintu (wajah depan z = -3.39, di atas bovenlicht y = +2.96)
    host.addBox(0.22, 0.08, 0.06, lx, floor2Y + 3.08, -3.36, stepLampHousingMat, host.secondFloorGroup, false, false);
    host.addBox(0.18, 0.05, 0.04, lx, floor2Y + 3.06, -3.32, stepLampEmissiveMat, host.secondFloorGroup, false, false);
    halos.setMatrixAt(halos.count++, pose.makeTranslation(lx, floor2Y + 3.06, -3.29));
  }
  batchBuildingBoxes(host.secondFloorGroup, lightStart);

  const flowers = balconyGarden(false);
  flowers.position.y = floor2Y;
  host.secondFloorGroup.add(flowers);

  host.scene.add(host.secondFloorGroup);
}
