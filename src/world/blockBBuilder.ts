import * as THREE from 'three';
import type { AABB } from './KosWorld';
import { makeCanvasTexture, tagInteractable } from './kosUtils';
import { LAUNDRY_LOT } from './laundryBounds';
import { makeAbandonedBrickTexture, makeBrickTexture, makeWallTexture, makeWarmFloorTexture, makeWoodTexture } from './stylized';
import { getPropTexture } from './propTextures';
import { buildBlockBLuxPolish } from './blockBLuxPolish';
import type { NightLampHalos } from './nightLampHalos';

export interface BlockBExpansionHost {
  readonly scene: THREE.Scene;
  readonly colliders: AABB[];
  readonly interactables: THREE.Object3D[];
  readonly adjacentLotSign: THREE.Group;
  readonly blockBGroup: THREE.Group;
  readonly blockBSecondFloorGroup: THREE.Group;
  readonly skybridgeBackRailGroup: THREE.Group;
  blokBSignMesh: THREE.Mesh;
  /** Papan nama di gapura gerbang Blok B (gaya sama dengan gapura Blok A). */
  blockBGateSignMesh: THREE.Mesh | null;
  readonly blockBFloor1BasePillars: THREE.Group;
  readonly blockBFloor2BasePillars: THREE.Group;
  readonly blockBFloor2LuxPillars: THREE.Group;
  readonly blockBLuxGroup: THREE.Group;
  readonly blockBRoof: THREE.Group;
  readonly sideBusinessGroup: THREE.Group;
  /** Daftar material bohlam teras: globe lampu gantung Blok B ikut nyala saat gelap. */
  porchBulbMats?: THREE.MeshStandardMaterial[];
  /** Halo hangat lampu gantung Blok B. */
  nightLampHalos?: NightLampHalos | null;
  readonly currentKosName: string;
  /** Tema kos aktif untuk warna plang Blok B (sama dengan plang Blok A). */
  readonly kosThemeId: string | null;
  makeBlockBSignTexture(name: string, painted?: boolean, themeId?: string | null): THREE.CanvasTexture;
  exteriorFenceMat: THREE.MeshStandardMaterial | null;
  gatePillarMat: THREE.MeshStandardMaterial | null;
  gatePillarCleanTex: THREE.Texture | null;
  gatePillarAbandonedTex: THREE.Texture | null;
  readonly starterVerandaMat: THREE.MeshStandardMaterial | null;
  yardBMat: THREE.MeshStandardMaterial | null;
  blockBRoofFasciaMat: THREE.MeshStandardMaterial | null;
  blockBRoofEdgeMat: THREE.MeshStandardMaterial | null;
  blockBRoofMetalMat: THREE.MeshStandardMaterial | null;
  mat(color: number, roughness?: number, map?: THREE.Texture, mutable?: boolean): THREE.MeshStandardMaterial;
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
  buildLuxuryElevator(floor2Y: number): void;
}

/** Membangun area ekspansi Lahan Sebelah / Blok B (Lantai 1, Lantai 2, Fasad Mewah, & Papan Lahan). */
export function buildBlockBExpansionGroup(
  host: BlockBExpansionHost,
  wallCream: THREE.Material,
  woodMat: THREE.Material,
  darkWoodMat: THREE.Material,
  roofTileMat: THREE.Material,
  steelMat: THREE.Material,
  marbleMat: THREE.Material,
  goldMat: THREE.Material,
  teakMat: THREE.Material,
  ledStripMat: THREE.Material,
  floor2Y: number
): void {
  // 4. ADJACENT LAND PLOT ("TANAH DIJUAL") -> Transforms into KOS BLOK B (Rooms 301–303)!
  host.adjacentLotSign.visible = true;
  // Pagar kayu lahan kosong: kayu termakan cuaca (tekstur motif kayu properti yang sudah ada)
  const postMat = host.mat(0x8a4a1e, 0.9, getPropTexture('wood'));
  const lotRailMat = host.mat(0xb0722c, 0.88, getPropTexture('wood'));
  // Perimeter wooden post-and-rail fence matching the left & right expansion lots (disappears when Blok B is built)
  const lotCx = 15.2;
  const lotCz = -1.14;
  const lotW = 13.6;
  const lotD = 14.32;
  const lotMinX = lotCx - lotW / 2;
  const lotMaxX = lotCx + lotW / 2;
  const lotMinZ = lotCz - lotD / 2;
  const lotMaxZ = lotCz + lotD / 2;
  host.addBox(lotW, 0.08, 0.08, lotCx, 0.78, lotMaxZ, lotRailMat, host.adjacentLotSign, false, false);
  host.addBox(lotW, 0.08, 0.08, lotCx, 0.42, lotMaxZ, lotRailMat, host.adjacentLotSign, false, false);
  host.addBox(lotW, 0.08, 0.08, lotCx, 0.78, lotMinZ, lotRailMat, host.adjacentLotSign, false, false);
  host.addBox(0.08, 0.08, lotD, lotMinX, 0.78, lotCz, lotRailMat, host.adjacentLotSign, false, false);
  host.addBox(0.08, 0.08, lotD, lotMaxX, 0.78, lotCz, lotRailMat, host.adjacentLotSign, false, false);
  for (let px = lotMinX; px <= lotMaxX + 0.01; px += lotW / 4) {
    host.addBox(0.14, 1.05, 0.14, px, 0.52, lotMaxZ, postMat, host.adjacentLotSign, false, false);
    host.addBox(0.14, 1.05, 0.14, px, 0.52, lotMinZ, postMat, host.adjacentLotSign, false, false);
  }
  for (let pz = lotMinZ + 3.35; pz < lotMaxZ - 0.5; pz += 3.35) {
    host.addBox(0.14, 1.05, 0.14, lotMinX, 0.52, pz, postMat, host.adjacentLotSign, false, false);
    host.addBox(0.14, 1.05, 0.14, lotMaxX, 0.52, pz, postMat, host.adjacentLotSign, false, false);
  }
  const saleSignPivot = new THREE.Group();
  saleSignPivot.position.set(15.2, 0, 5.15);
  saleSignPivot.rotation.y = 0;
  host.addBox(0.14, 1.9, 0.14, -1.0, 0.95, -0.09, postMat, saleSignPivot);
  host.addBox(0.14, 1.9, 0.14, 1.0, 0.95, -0.09, postMat, saleSignPivot);
  const saleTex = makeCanvasTexture(360, 180, (ctx, w, h) => {
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 38px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TANAH DIJUAL', w / 2, 68);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('Cocok Bangun Kos Blok B!', w / 2, 124);
  });
  const saleBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.25, 0.12),
    new THREE.MeshStandardMaterial({ map: saleTex, roughness: 0.75 })
  );
  saleBoard.position.set(0, 1.65, 0);
  saleSignPivot.add(saleBoard);
  tagInteractable(saleSignPivot, {
    id: 'adjacent_lot_sale',
    kind: 'adjacent_lot_sale',
    label: 'Beli Lahan Baru — Kos Blok B (Klik Papan)',
  });
  host.interactables.push(saleSignPivot);
  host.adjacentLotSign.add(saleSignPivot);
  host.scene.add(host.adjacentLotSign);

  // KOS BLOK B (hidden until 'lahan_baru' is bought!)
  host.blockBGroup.visible = false;
  const bx = 14.5;
  // Connecting paved yard courtyard from Blok A to Blok B — exact same paving tone & roughness so there is ZERO seam!
  host.yardBMat = host.mat(0xffffff, 0.72, makeWarmFloorTexture('#cbb8a2', '#bfa991', '#9a8672', 6, 3), true);
  const yardB = new THREE.Mesh(
    new THREE.PlaneGeometry(13.9, 7.2),
    host.yardBMat
  );
  yardB.rotation.x = -Math.PI / 2;
  yardB.position.set(14.75, 0.012, 2.3);
  yardB.receiveShadow = true;
  host.blockBGroup.add(yardB);
  // Floor slab & veranda for Blok B (wider VIP depth covering extended bedrooms + spa bathrooms!)
  const modSlateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.38 });
  const modGoldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 });
  const modSlatWood = host.mat(0xffffff, 0.58, makeWoodTexture('#7c4620', '#542c11'));
  const modGlassRail = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.34,
    roughness: 0.08,
    metalness: 0.15,
  });
  const modLedWarm = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  host.addBox(12.4, 0.22, 6.4, bx, 0.08, -4.35, host.starterVerandaMat ?? host.mat(0xfef3c7, 0.8), host.blockBGroup);
  // Luxury cream-marble veranda overlay with sleek charcoal granite border trim (distinct boutique hotel feel!)
  const vipVerandaMarble = host.mat(0xffffff, 0.24, makeWarmFloorTexture('#f8f5f0', '#efe9df', '#ddd3c5', 8, 2));
  host.addBox(12.2, 0.025, 2.22, bx, 0.2, -2.26, vipVerandaMarble, host.blockBGroup, false, true);
  host.addBox(12.46, 0.045, 0.16, bx, 0.2, -1.16, modSlateMat, host.blockBGroup, false, false);
  // Recessed warm LED porch downlights under Blok B Lt.1 front overhang
  for (const dlx of [-4.6, -2.8, -0.9, 0.9, 2.8, 4.6]) {
    host.addBox(0.18, 0.03, 0.18, bx + dlx, 3.0, -1.65, modLedWarm, host.blockBGroup, false, false);
  }
  // Side, rear, & divider walls for Blok B VIP (extended depth z = -3.45 .. -12.68!)
  host.addBox(0.22, 3.2, 9.25, bx - 6.0, 1.68, -8.08, wallCream, host.blockBGroup);
  host.addBox(0.22, 3.2, 9.25, bx + 6.0, 1.68, -8.08, wallCream, host.blockBGroup);
  host.addBox(12.22, 3.2, 0.18, bx, 1.68, -12.68, wallCream, host.blockBGroup);
  host.addBox(0.18, 3.2, 5.9, bx - 2.0, 1.68, -6.45, wallCream, host.blockBGroup);
  host.addBox(0.18, 3.2, 5.9, bx + 2.0, 1.68, -6.45, wallCream, host.blockBGroup);
  // Solid side & room-divider wall colliders for Blok B (applies to Floor 1 & Floor 2, gated by requireBlockB)
  for (const wx of [bx - 6.0, bx - 2.0, bx + 2.0, bx + 6.0]) {
    host.colliders.push({
      minX: wx - 0.22,
      maxX: wx + 0.22,
      minZ: -9.45,
      maxZ: -3.4,
      requireBlockB: true,
    });
  }
  // Modern architectural square pillars with vertical wood slats, charcoal base, gold collar, & warm wall sconces!
  // Dimasukkan ke blockBFloor1BasePillars agar otomatis disembunyikan saat Fasad Mewah aktif (tidak menumpuk dobel).
  for (const px of [-6.0, -2.0, 2.0, 6.0]) {
    host.addBox(0.36, 3.12, 0.36, bx + px, 1.62, -1.25, modSlateMat, host.blockBFloor1BasePillars);
    host.addBox(0.38, 2.35, 0.12, bx + px, 1.68, -1.07, modSlatWood, host.blockBFloor1BasePillars);
    host.addBox(0.42, 0.06, 0.42, bx + px, 0.48, -1.25, modGoldMat, host.blockBFloor1BasePillars);
    host.addBox(0.42, 0.06, 0.42, bx + px, 2.9, -1.25, modGoldMat, host.blockBFloor1BasePillars);
    host.addBox(0.1, 0.36, 0.08, bx + px, 2.05, -0.99, modLedWarm, host.blockBFloor1BasePillars, false, false);
    host.colliders.push({
      minX: bx + px - 0.24,
      maxX: bx + px + 0.24,
      minZ: -1.48,
      maxZ: -1.0,
      floor: 1,
      requireBlockB: true,
    });
  }
  // Poles mewah khusus Blok B (pot marmer + topiary, undakan berlis emas, lampu gantung
  // kuningan) supaya kosan B terlihat lebih premium daripada Blok A.
  const blockBLuxBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.7,
    roughness: 0.24,
  });
  blockBLuxBulbMat.userData.mutable = true;
  host.porchBulbMats?.push(blockBLuxBulbMat);
  buildBlockBLuxPolish({
    parent: host.blockBGroup,
    scene: host.scene,
    colliders: host.colliders,
    marbleMat,
    goldMat,
    leafMat: host.mat(0x3f7d3a, 0.82),
    bulbMat: blockBLuxBulbMat,
    halos: host.nightLampHalos ?? null,
    addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
      host.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
  });

  host.blockBGroup.add(host.blockBFloor1BasePillars);
  // Modern horizontal charcoal fascia & warm LED cove strip along Blok B Lt.1 front canopy
  host.blockBRoofFasciaMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.36, metalness: 0.38 });
  host.blockBRoofEdgeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 });
  host.blockBRoofMetalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.5 });
  host.addBox(12.7, 0.24, 0.36, bx, 3.12, -1.16, host.blockBRoofFasciaMat, host.blockBGroup);
  host.addBox(12.5, 0.05, 0.06, bx, 2.98, -1.04, modLedWarm, host.blockBGroup, false, false);
  // Plang nama Blok B — gaya, bahan, & bingkai kayunya disamakan dengan plang gerbang
  // Blok A (lihat syncBlockBSignAppearance): papan dicat enamel warna tema kos.
  const blokBTex = host.makeBlockBSignTexture(host.currentKosName, true, host.kosThemeId);
  const blockBSignFrameMat = host.mat(0x4a3a2c, 0.82, getPropTexture('wood'));
  const blokBSign = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.84, 0.12),
    [
      blockBSignFrameMat,
      blockBSignFrameMat,
      blockBSignFrameMat,
      blockBSignFrameMat,
      new THREE.MeshBasicMaterial({ map: blokBTex }),
      new THREE.MeshBasicMaterial({ map: blokBTex }),
    ]
  );
  blokBSign.position.set(bx, 3.52, -0.82);
  // Bingkai kayu tipis mengelilingi papan (anak dari papan agar ikut tersembunyi saat plang disembunyikan).
  for (const by of [0.46, -0.46]) {
    host.addBox(3.32, 0.07, 0.16, 0, by, 0, blockBSignFrameMat, blokBSign, false, false);
  }
  for (const blx of [-1.635, 1.635]) {
    host.addBox(0.07, 0.99, 0.16, blx, 0, 0, blockBSignFrameMat, blokBSign, false, false);
  }
  // Plang nama Blok B tertutup selama Blok B masih lantai 1 — muncul setelah Lt.2 Blok B dibangun.
  blokBSign.visible = false;
  host.blokBSignMesh = blokBSign;
  host.blockBGroup.add(blokBSign);

  // Modern Minimalist Flat Overhanging Roof for Blok B (sleek charcoal slate slab + stepped penthouse + gold LED strip!)
  host.addBox(13.8, 0.26, 12.4, bx, 3.36, -6.9, modSlateMat, host.blockBRoof);
  host.addBox(13.9, 0.07, 0.14, bx, 3.24, -0.72, host.blockBRoofEdgeMat, host.blockBRoof);
  host.addBox(13.5, 0.05, 0.06, bx, 3.2, -0.78, modLedWarm, host.blockBRoof, false, false);
  host.addBox(12.4, 0.34, 10.6, bx, 3.66, -7.2, host.blockBRoofMetalMat, host.blockBRoof);
  host.addBox(12.5, 0.06, 10.7, bx, 3.85, -7.2, host.blockBRoofEdgeMat, host.blockBRoof);
  host.blockBGroup.add(host.blockBRoof);
  // Blok B rooms 301, 302, 303 (indices 6, 7, 8) with colliders!
  [-4.0, 0.0, 4.0].forEach((ox, i) => {
    host.buildRoomFrontAndInterior(bx + ox, 6 + i, 301 + i, wallCream, woodMat, darkWoodMat, host.blockBGroup, 0, true, 1, 'B');
  });

  // BLOK B LANTAI 2 (hidden until 'blok_b_lantai_2' is bought! Rooms 401–403 + Skybridge from Blok A Lt.2!)
  host.blockBSecondFloorGroup.visible = false;
  // Floor 2 slab & balcony for Blok B
  host.addBox(12.4, 0.22, 6.4, bx, floor2Y + 0.08, -4.35, host.starterVerandaMat ?? host.mat(0xfef3c7, 0.8), host.blockBSecondFloorGroup);
  host.addBox(12.2, 0.025, 2.22, bx, floor2Y + 0.2, -2.26, vipVerandaMarble, host.blockBSecondFloorGroup, false, true);
  host.addBox(12.46, 0.045, 0.16, bx, floor2Y + 0.2, -1.16, modSlateMat, host.blockBSecondFloorGroup, false, false);
  for (const dlx of [-4.6, -2.8, -0.9, 0.9, 2.8, 4.6]) {
    host.addBox(0.18, 0.03, 0.18, bx + dlx, floor2Y + 3.0, -1.65, modLedWarm, host.blockBSecondFloorGroup, false, false);
  }
  // Connecting skybridge walkway between Blok A Lt.2 (x=6.3) & Blok B Lt.2 (x=8.3) — back side opens cleanly into the Glass Elevator!
  host.addBox(2.0, 0.2, 2.0, 7.3, floor2Y + 0.08, -2.15, modSlateMat, host.blockBSecondFloorGroup);
  host.addBox(2.15, 0.07, 0.07, 7.375, floor2Y + 1.0, -1.22, modSlateMat, host.blockBSecondFloorGroup);
  host.addBox(2.15, 0.84, 0.04, 7.375, floor2Y + 0.54, -1.22, modGlassRail, host.blockBSecondFloorGroup, false, false);
  // Back safety glass railing on skybridge when Lift is NOT yet installed (hidden once Lift connects to the back!)
  host.addBox(2.9, 0.07, 0.07, 7.25, floor2Y + 1.0, -3.08, modSlateMat, host.skybridgeBackRailGroup);
  host.addBox(2.85, 0.84, 0.04, 7.25, floor2Y + 0.54, -3.08, modGlassRail, host.skybridgeBackRailGroup, false, false);
  host.blockBSecondFloorGroup.add(host.skybridgeBackRailGroup);
  // Side, rear, & divider walls for Blok B Lantai 2 (extended VIP depth!)
  host.addBox(0.22, 3.2, 9.25, bx - 6.0, floor2Y + 1.68, -8.08, wallCream, host.blockBSecondFloorGroup);
  host.addBox(0.22, 3.2, 9.25, bx + 6.0, floor2Y + 1.68, -8.08, wallCream, host.blockBSecondFloorGroup);
  host.addBox(12.22, 3.2, 0.18, bx, floor2Y + 1.68, -12.68, wallCream, host.blockBSecondFloorGroup);
  host.addBox(0.18, 3.2, 5.9, bx - 2.0, floor2Y + 1.68, -6.45, wallCream, host.blockBSecondFloorGroup);
  host.addBox(0.18, 3.2, 5.9, bx + 2.0, floor2Y + 1.68, -6.45, wallCream, host.blockBSecondFloorGroup);
  // Right-end modern frameless glass safety railing closing the balcony outside Kamar 403
  host.addBox(0.07, 0.07, 2.32, bx + 6.12, floor2Y + 1.0, -2.35, modSlateMat, host.blockBSecondFloorGroup);
  host.addBox(0.04, 0.84, 2.26, bx + 6.12, floor2Y + 0.54, -2.35, modGlassRail, host.blockBSecondFloorGroup, false, false);
  // Blok B Lantai 2 modern square wood-slat & gold pillars (hidden when Fasad Mewah marble pillars are active)
  for (const px of [-6.0, -2.0, 2.0, 6.0]) {
    host.addBox(0.36, 3.12, 0.36, bx + px, floor2Y + 1.62, -1.25, modSlateMat, host.blockBFloor2BasePillars);
    host.addBox(0.38, 2.35, 0.12, bx + px, floor2Y + 1.68, -1.07, modSlatWood, host.blockBFloor2BasePillars);
    host.addBox(0.42, 0.06, 0.42, bx + px, floor2Y + 0.48, -1.25, modGoldMat, host.blockBFloor2BasePillars);
    host.addBox(0.42, 0.06, 0.42, bx + px, floor2Y + 2.9, -1.25, modGoldMat, host.blockBFloor2BasePillars);
    host.addBox(0.1, 0.36, 0.08, bx + px, floor2Y + 2.05, -0.99, modLedWarm, host.blockBFloor2BasePillars, false, false);
    host.colliders.push({
      minX: bx + px - 0.24,
      maxX: bx + px + 0.24,
      minZ: -1.48,
      maxZ: -1.0,
      floor: 2,
      requireBlockB: true,
    });
  }
  host.blockBSecondFloorGroup.add(host.blockBFloor2BasePillars);
  host.addBox(12.2, 0.07, 0.07, bx, floor2Y + 1.0, -1.22, modSlateMat, host.blockBSecondFloorGroup);
  host.addBox(12.1, 0.84, 0.04, bx, floor2Y + 0.54, -1.22, modGlassRail, host.blockBSecondFloorGroup, false, false);
  // Matching luxury white-marble pillars + gold trim + warm LED sconces for Blok B Lantai 2 when 'fasad_mewah' is active!
  host.blockBFloor2LuxPillars.visible = false;
  for (const px of [-6.0, -2.0, 2.0, 6.0]) {
    host.addBox(0.42, 2.95, 0.42, bx + px, floor2Y + 1.54, -1.25, marbleMat, host.blockBFloor2LuxPillars);
    host.addBox(0.48, 0.14, 0.48, bx + px, floor2Y + 0.18, -1.25, steelMat, host.blockBFloor2LuxPillars);
    host.addBox(0.46, 0.07, 0.46, bx + px, floor2Y + 0.92, -1.25, goldMat, host.blockBFloor2LuxPillars);
    host.addBox(0.46, 0.07, 0.46, bx + px, floor2Y + 2.78, -1.25, goldMat, host.blockBFloor2LuxPillars);
    host.addBox(0.13, 0.32, 0.14, bx + px, floor2Y + 2.05, -1.01, steelMat, host.blockBFloor2LuxPillars);
    const bLedTop = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
    bLedTop.position.set(bx + px, floor2Y + 2.22, -0.98);
    host.blockBFloor2LuxPillars.add(bLedTop);
    const bLedBot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
    bLedBot.position.set(bx + px, floor2Y + 1.88, -0.98);
    host.blockBFloor2LuxPillars.add(bLedBot);
  }
  host.addBox(12.6, 0.07, 0.07, bx, floor2Y + 2.96, -1.08, ledStripMat, host.blockBFloor2LuxPillars);
  host.blockBSecondFloorGroup.add(host.blockBFloor2LuxPillars);
  // LUXURY PANORAMIC GLASS ELEVATOR (Lift Kaca Mewah) in the center corridor between Blok A & Blok B!
  host.buildLuxuryElevator(floor2Y);
  // Blok B Lantai 2 rooms 401, 402, 403 (indices 9, 10, 11)
  [-4.0, 0.0, 4.0].forEach((ox, i) => {
    host.buildRoomFrontAndInterior(bx + ox, 9 + i, 401 + i, wallCream, woodMat, darkWoodMat, host.blockBSecondFloorGroup, floor2Y, true, 2, 'B');
  });
  host.blockBGroup.add(host.blockBSecondFloorGroup);
  // Side Business Plot: Warung/Kios sits on Blok B front-right; Laundry moves to its own full adjacent lot right next to Blok B!
  host.sideBusinessGroup.position.set(19.65, 0, 2.55);
  host.sideBusinessGroup.rotation.y = -Math.PI / 2;
  host.blockBGroup.add(host.sideBusinessGroup);

  // Classic front-of-Blok-B Laundry kiosk colliders (active BEFORE upgrading to `laundry_mewah`):
  // Local->World: wx = 19.65 - lz, wz = 2.55 + lx
  host.colliders.push({ minX: 20.85, maxX: 21.18, minZ: -0.05, maxZ: 5.15, floor: 1, requireBasicLaundry: true });
  host.colliders.push({ minX: 17.48, maxX: 18.12, minZ: -0.05, maxZ: 5.15, floor: 1, requireBasicLaundry: true });
  host.colliders.push({ minX: 17.48, maxX: 21.18, minZ: 4.92, maxZ: 5.18, floor: 1, requireBasicLaundry: true });
  host.colliders.push({ minX: 19.8, maxX: 21.18, minZ: -0.08, maxZ: 0.2, floor: 1, requireBasicLaundry: true });
  host.colliders.push({ minX: 17.48, maxX: 18.65, minZ: -0.08, maxZ: 0.2, floor: 1, requireBasicLaundry: true });
  host.colliders.push({ minX: 18.62, maxX: 19.83, minZ: -0.08, maxZ: 0.18, floor: 1, requireBasicLaundry: true, isLaundryDoor: true });
  host.colliders.push({ minX: 20.22, maxX: 20.96, minZ: 1.24, maxZ: 3.86, floor: 1, requireBasicLaundry: true });

  // Solid enclosure colliders for the dedicated Luxury Laundry building on the adjacent lot (active AFTER `laundry_mewah`):
  // Center (28.4, -0.2), width 9.8m (x: 23.5..33.3), depth 7.4m (z: -3.9..+3.5), facing road (+Z)!
  const lcx = LAUNDRY_LOT.centerX;
  const lcz = LAUNDRY_LOT.centerZ;
  host.colliders.push({ minX: lcx - 5.0, maxX: lcx + 5.0, minZ: lcz - 3.9, maxZ: lcz - 3.55, floor: 1, requireLuxLaundry: true });
  host.colliders.push({ minX: lcx - 5.05, maxX: lcx - 4.72, minZ: lcz - 3.9, maxZ: lcz + 3.85, floor: 1, requireLuxLaundry: true });
  host.colliders.push({ minX: lcx + 4.72, maxX: lcx + 5.05, minZ: lcz - 3.9, maxZ: lcz + 3.85, floor: 1, requireLuxLaundry: true });
  host.colliders.push({ minX: lcx - 5.0, maxX: LAUNDRY_LOT.doorMinX, minZ: lcz + 3.5, maxZ: lcz + 3.85, floor: 1, requireLuxLaundry: true });
  host.colliders.push({ minX: LAUNDRY_LOT.doorMaxX, maxX: lcx + 5.0, minZ: lcz + 3.5, maxZ: lcz + 3.85, floor: 1, requireLuxLaundry: true });
  host.colliders.push({
    minX: LAUNDRY_LOT.doorMinX,
    maxX: LAUNDRY_LOT.doorMaxX,
    minZ: lcz + 3.52,
    maxZ: lcz + 3.82,
    floor: 1,
    requireLuxLaundry: true,
    isLaundryDoor: true,
  });
  host.colliders.push({ minX: lcx - 1.35, maxX: lcx + 1.65, minZ: lcz + 0.18, maxZ: lcz + 0.92, floor: 1, requireLuxLaundry: true });
  host.colliders.push({ minX: lcx - 1.15, maxX: lcx + 1.45, minZ: lcz - 1.65, maxZ: lcz - 1.05, floor: 1, requireLuxLaundry: true });
  host.colliders.push({ minX: lcx - 4.7, maxX: lcx + 4.5, minZ: lcz - 3.65, maxZ: lcz - 2.7, floor: 1, requireLuxLaundry: true });
  host.colliders.push({ minX: lcx + 3.8, maxX: lcx + 4.8, minZ: lcz - 2.5, maxZ: lcz + 0.6, floor: 1, requireLuxLaundry: true });

  // Matching Front Fence (with Gate opening) + Right Perimeter Fence for Blok B — unified with Blok A!
  if (!host.exteriorFenceMat) {
    host.exteriorFenceMat = host.mat(0xf0dfd0, 0.86, makeWallTexture(), true);
  }
  const fenceMatB = host.exteriorFenceMat;
  const fenceCapMatB = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.42,
    metalness: 0.65,
    map: getPropTexture('brushedSteel'),
  });
  const fencePlinthMatB = host.mat(0x64748b, 0.88);
  if (!host.gatePillarAbandonedTex) {
    host.gatePillarAbandonedTex = makeAbandonedBrickTexture();
  }
  if (!host.gatePillarCleanTex) {
    host.gatePillarCleanTex = makeBrickTexture();
  }
  if (!host.gatePillarMat) {
    host.gatePillarMat = host.mat(0xb8aea0, 0.94, host.gatePillarAbandonedTex, true);
  }
  const brickMatB = host.gatePillarMat;
  const rosterFrameB = host.mat(0x78716c, 0.85);
  const rosterVoidB = host.mat(0x334155, 0.92);
  const sconceIronB = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.44,
    metalness: 0.7,
    map: getPropTexture('brushedSteel'),
  });
  const sconceGlowB = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.72,
    roughness: 0.25,
  });
  // Front fence left section (x: 8.0 -> 12.8, z: 5.9) — polos sampai tanah seperti pagar Blok A
  host.addBox(4.8, 1.15, 0.3, 10.4, 0.58, 5.9, fenceMatB, host.blockBGroup);
  host.addBox(4.88, 0.09, 0.4, 10.4, 1.19, 5.9, fenceCapMatB, host.blockBGroup, true, true);
  for (const rx of [9.5, 11.3]) {
    host.addBox(0.68, 0.34, 0.33, rx, 0.84, 5.9, rosterFrameB, host.blockBGroup, false, true);
    host.addBox(0.54, 0.22, 0.34, rx, 0.84, 5.9, rosterVoidB, host.blockBGroup, false, false);
    host.addBox(0.56, 0.04, 0.35, rx, 0.84, 5.9, rosterFrameB, host.blockBGroup, false, false);
  }
  host.colliders.push({ minX: 8.0, maxX: 12.8, minZ: 5.65, maxZ: 6.15, floor: 1, requireBlockB: true });
  // Front fence right section (x: 16.2 -> 21.5, z: 5.9)
  host.addBox(5.3, 1.15, 0.3, 18.85, 0.58, 5.9, fenceMatB, host.blockBGroup);
  host.addBox(5.38, 0.09, 0.4, 18.85, 1.19, 5.9, fenceCapMatB, host.blockBGroup, true, true);
  for (const rx of [17.7, 19.9]) {
    host.addBox(0.68, 0.34, 0.33, rx, 0.84, 5.9, rosterFrameB, host.blockBGroup, false, true);
    host.addBox(0.54, 0.22, 0.34, rx, 0.84, 5.9, rosterVoidB, host.blockBGroup, false, false);
    host.addBox(0.56, 0.04, 0.35, rx, 0.84, 5.9, rosterFrameB, host.blockBGroup, false, false);
  }
  host.colliders.push({ minX: 16.2, maxX: 21.6, minZ: 5.65, maxZ: 6.15, floor: 1, requireBlockB: true });
  // Textured red-brick gate pillars with stepped coping & warm sconce lanterns (matching Blok A!)
  for (const gx of [12.85, 16.15]) {
    host.addBox(0.46, 2.02, 0.46, gx, 1.01, 5.9, brickMatB, host.blockBGroup);
    host.addBox(0.58, 0.1, 0.58, gx, 2.02, 5.9, fenceCapMatB, host.blockBGroup, true, true);
    host.addBox(0.48, 0.06, 0.48, gx, 2.1, 5.9, fencePlinthMatB, host.blockBGroup, false, true);
    host.addBox(0.2, 0.05, 0.16, gx, 1.62, 6.19, sconceIronB, host.blockBGroup, false, false);
    host.addBox(0.15, 0.22, 0.14, gx, 1.75, 6.19, sconceGlowB, host.blockBGroup, false, false);
    host.addBox(0.22, 0.05, 0.18, gx, 1.88, 6.19, sconceIronB, host.blockBGroup, false, false);
  }
  // Gapura gerbang Blok B: papan nama di antara dua tiang gerbang — dibuat sama persis
  // dengan gapura Blok A (papan enamel tema + bingkai kayu), lihat syncBlockBSignAppearance.
  const gateSignTexB = host.makeBlockBSignTexture(host.currentKosName, true, host.kosThemeId);
  const gateSignFrameMatB = host.mat(0x4a3a2c, 0.82, getPropTexture('wood'));
  const gateSignBoardB = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.92, 0.14),
    [
      gateSignFrameMatB,
      gateSignFrameMatB,
      gateSignFrameMatB,
      gateSignFrameMatB,
      new THREE.MeshBasicMaterial({ map: gateSignTexB }),
      new THREE.MeshBasicMaterial({ map: gateSignTexB }),
    ]
  );
  gateSignBoardB.position.set(14.5, 2.64, 5.9);
  gateSignBoardB.castShadow = true;
  host.blockBGroup.add(gateSignBoardB);
  for (const gby of [0.5, -0.5]) {
    host.addBox(3.72, 0.07, 0.18, 0, gby, 0, gateSignFrameMatB, gateSignBoardB, false, false);
  }
  for (const gbx of [-1.835, 1.835]) {
    host.addBox(0.07, 1.05, 0.18, gbx, 0, 0, gateSignFrameMatB, gateSignBoardB, false, false);
  }
  host.blockBGateSignMesh = gateSignBoardB;
  // Right perimeter fence enclosing Blok B (x: 21.5, z: -7.5 -> 5.9)
  host.addBox(0.3, 1.25, 13.5, 21.5, 0.62, -0.8, fenceMatB, host.blockBGroup);
  host.addBox(0.4, 0.09, 13.6, 21.5, 1.28, -0.8, fenceCapMatB, host.blockBGroup, true, true);
  host.colliders.push({ minX: 21.2, maxX: 21.8, minZ: -7.6, maxZ: 6.1, floor: 1, requireBlockB: true });

  // Matching Luxury Facade for Blok B (active whenever 'fasad_mewah' is purchased so Blok A & Blok B look 100% unified!)
  host.blockBLuxGroup.visible = false;
  host.addBox(12.8, 0.56, 0.22, bx, 3.05, -1.18, steelMat, host.blockBLuxGroup);
  host.addBox(12.6, 0.07, 0.07, bx, 2.77, -1.08, ledStripMat, host.blockBLuxGroup);
  host.addBox(12.8, 0.06, 0.24, bx, 3.34, -1.16, goldMat, host.blockBLuxGroup);
  const luxSlatXs: number[] = [];
  for (let sx = -5.8; sx <= 5.8; sx += 0.34) luxSlatXs.push(sx);
  const luxSlatInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.44, 0.09), teakMat, luxSlatXs.length);
  luxSlatInst.name = 'blockb-lux-slats-instanced';
  luxSlatInst.userData.noOcclusion = true;
  const slatDummy = new THREE.Object3D();
  for (let i = 0; i < luxSlatXs.length; i++) {
    slatDummy.position.set(bx + luxSlatXs[i], 3.05, -1.06);
    slatDummy.updateMatrix();
    luxSlatInst.setMatrixAt(i, slatDummy.matrix);
  }
  luxSlatInst.instanceMatrix.needsUpdate = true;
  host.blockBLuxGroup.add(luxSlatInst);
  for (const px of [-6.0, -2.0, 2.0, 6.0]) {
    host.addBox(0.42, 2.9, 0.42, bx + px, 1.52, -1.25, marbleMat, host.blockBLuxGroup);
    host.addBox(0.48, 0.14, 0.48, bx + px, 0.16, -1.25, steelMat, host.blockBLuxGroup);
    host.addBox(0.46, 0.07, 0.46, bx + px, 0.88, -1.25, goldMat, host.blockBLuxGroup);
    host.addBox(0.46, 0.07, 0.46, bx + px, 2.75, -1.25, goldMat, host.blockBLuxGroup);
    host.addBox(0.13, 0.32, 0.14, bx + px, 2.05, -1.01, steelMat, host.blockBLuxGroup);
    const bLedTop = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
    bLedTop.position.set(bx + px, 2.22, -0.98);
    host.blockBLuxGroup.add(bLedTop);
    const bLedBot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
    bLedBot.position.set(bx + px, 1.88, -0.98);
    host.blockBLuxGroup.add(bLedBot);
  }
  // Blok B veranda kept completely clear behind central pond & Laundry entry door!
  // Matching dark-marble & gold fence caps + illuminated marble gate pillars on Blok B front fence
  host.addBox(4.86, 0.14, 0.42, 10.4, 1.22, 5.9, steelMat, host.blockBLuxGroup);
  host.addBox(4.86, 0.05, 0.44, 10.4, 1.3, 5.9, goldMat, host.blockBLuxGroup);
  host.addBox(5.36, 0.14, 0.42, 18.85, 1.22, 5.9, steelMat, host.blockBLuxGroup);
  host.addBox(5.36, 0.05, 0.44, 18.85, 1.3, 5.9, goldMat, host.blockBLuxGroup);
  for (const gx of [12.85, 16.15]) {
    host.addBox(0.56, 2.35, 0.56, gx, 1.18, 5.9, marbleMat, host.blockBLuxGroup);
    host.addBox(0.6, 0.08, 0.6, gx, 2.35, 5.9, goldMat, host.blockBLuxGroup);
    const bGateLamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.32), ledStripMat);
    bGateLamp.position.set(gx, 2.52, 5.9);
    host.blockBLuxGroup.add(bGateLamp);
  }
  host.blockBGroup.add(host.blockBLuxGroup);

  host.scene.add(host.blockBGroup);
}
