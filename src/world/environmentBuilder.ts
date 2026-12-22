import * as THREE from 'three';
import type { AABB } from './KosWorld';
import { makeCanvasTexture, tagInteractable } from './kosUtils';
import type { RainWetness } from './rainWetness';
import {
  makeAsphaltBumpTexture,
  makeAsphaltRoughnessTexture,
  makeAsphaltTexture,
  makeGrassTexture,
  makeRoofTexture,
  makeWallTexture,
  makeWarmFloorTexture,
  makeWoodTexture,
} from './stylized';
import { getPropTexture } from './propTextures';
import { addPropContactShadow } from './buildingContactShadows';
import {
  attachNeighborCanopySnowCap,
  attachNeighborRoofSnowCap,
  type NeighborRoofSnowRefs,
} from './snowDeco';
import {
  attachNeighborHouseRunoff,
  createNeighborRoofRunoffRefs,
  type NeighborRoofRunoffRefs,
} from './roofRunoff';
import {
  ACROSS_LAMP_XS,
  ACROSS_LAMP_Z,
  buildStreetLamps,
  KOS_SIDE_LAMP_XS,
  KOS_SIDE_LAMP_Z,
  STREET_LAMP_BULB_COLOR,
  STREET_LAMP_EMISSIVE_COLOR,
} from './streetLamps';
import type { NightLampHalos } from './nightLampHalos';

export interface EnvironmentBuilderHost {
  readonly scene: THREE.Scene;
  readonly colliders: AABB[];
  readonly interactables: THREE.Object3D[];
  readonly rainWetness: RainWetness;
  groundPlane: THREE.Mesh;
  roadMat: THREE.MeshStandardMaterial | null;
  roadTileMat: THREE.MeshStandardMaterial | null;
  yardFloorMat: THREE.MeshStandardMaterial | null;
  laundryExpansionLotGroup?: THREE.Group | null;
  neighborRoofSnowCaps?: NeighborRoofSnowRefs | null;
  neighborRoofRunoff?: NeighborRoofRunoffRefs | null;
  porchBulbMats?: THREE.MeshStandardMaterial[];
  porchLights?: THREE.PointLight[];
  /** Titik cahaya tambahan tiang lampu seberang jalan (diisi modul streetLamps). */
  streetLamps?: THREE.PointLight[];
  /** Halo hangat di sekitar bola lampu jalan saat malam. */
  nightLampHalos?: NightLampHalos | null;
  isMobileGpu?: boolean;
  cozyWindowMats?: THREE.MeshStandardMaterial[];
  tvWindowMats?: THREE.MeshStandardMaterial[];
  addRainWetExt?(mat: THREE.Material | null | undefined): void;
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
  addFluffyTree(x: number, z: number, scale?: number): void;
}

/** Membangun lingkungan luar kos: rumput, jalan aspal, trotoar, tembok keliling, & pohon. */
export function buildEnvironmentWorld(host: EnvironmentBuilderHost): void {
  const neighborSnowCaps: THREE.Object3D[] = [];
  const neighborRunoff = createNeighborRoofRunoffRefs();
  buildGrassAndDistant(host, neighborSnowCaps);
  buildRoadAndSidewalks(host);
  buildStreetBarriersAndPortal(host);
  buildLahanUsahaAlley(host);
  buildExpansionLots(host);
  // Neighboring realistic Indonesian houses across the street (z=22.9)
  const roofTex = makeRoofTexture();
  const houseConfigs = [
    { x: -13, z: 22.9, w: 7.0, h: 3.5, d: 5.2, wall: 0xfde8d8, roof: 0xc4562a, faceRoad: true },
    { x: -1.5, z: 22.9, w: 6.6, h: 3.4, d: 5.0, wall: 0xe6f4ea, roof: 0x9a3412, faceRoad: true },
    { x: 11, z: 22.9, w: 6.8, h: 3.4, d: 5.2, wall: 0xe3e8fa, roof: 0xb54420, faceRoad: true },
  ];
  buildNeighborHouses(host, houseConfigs, roofTex, neighborSnowCaps, neighborRunoff);
  host.neighborRoofSnowCaps = { caps: neighborSnowCaps, lastVisible: false };
  host.neighborRoofRunoff = neighborRunoff;
  buildPerimeterTreesAndLamp(host);
}

function buildGrassAndDistant(host: EnvironmentBuilderHost, neighborSnowCaps: THREE.Object3D[]): void {
  // Rich tropical grass surround (wide 260×260 so the map horizon dissolves seamlessly into atmospheric fog!)
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260),
    host.mat(0xffffff, 0.94, makeGrassTexture())
  );
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  host.scene.add(grass);
  host.groundPlane = grass;

  // Distant silhouette trees & neighbor rooftops behind & beside the kos so the horizon feels lush & expansive!
  const distTrunkMat = host.mat(0x5c3a21, 0.92);
  const distLeafMats = [host.mat(0x2d6a4f, 0.88), host.mat(0x1b4332, 0.9), host.mat(0x40916c, 0.86)];
  const distWallMats = [
    host.mat(0xefe2d2, 0.9),
    host.mat(0xe2ede6, 0.9),
    host.mat(0xf2e4d8, 0.9),
  ];
  const distTrimMat = host.mat(0xf8fafc, 0.85);
  const distWinMat = host.mat(0x64748b, 0.45);
  const distRoofMat = host.mat(0x9a3f22, 0.84, makeRoofTexture(), true);
  host.addRainWetExt?.(distRoofMat);
  const distantTrees: [number, number, number][] = [
    [-36, -24, 1.05], [-26, -28, 1.15], [-16, -30, 1.05], [-6, -31, 1.15], [5, -31, 1.1],
    [16, -30, 1.15], [26, -28, 1.05], [36, -25, 1.1], [44, -22, 1.05],
    [-40, -10, 1.1], [-38, 2, 1.0], [44, -8, 1.1], [46, 4, 1.0],
  ];
  const crownOffsets: readonly [number, number, number, number, number, number][] = [
    [0, 2.75, 0, 1.35, 1.0, 1.3],
    [-0.75, 2.45, 0.35, 0.92, 0.78, 0.9],
    [0.72, 2.52, -0.3, 0.95, 0.8, 0.92],
    [0.12, 3.35, 0.1, 0.85, 0.72, 0.85],
  ];
  const instDummy = new THREE.Object3D();
  const distTrunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.24, 2.4, 7),
    distTrunkMat,
    distantTrees.length
  );
  distTrunkInst.name = 'distant-tree-trunks-instanced';
  distTrunkInst.userData.noOcclusion = true;
  const distCrownGeo = new THREE.SphereGeometry(1, 10, 8);
  const crownCounts = [0, 0, 0];
  for (let ti = 0; ti < distantTrees.length; ti++) {
    crownCounts[ti % distLeafMats.length] += crownOffsets.length;
  }
  const distCrownInsts = distLeafMats.map((leafMat, mi) => {
    const inst = new THREE.InstancedMesh(distCrownGeo, leafMat, crownCounts[mi]);
    inst.name = `distant-tree-crowns-instanced-${mi}`;
    inst.userData.noOcclusion = true;
    return inst;
  });
  const crownWriteIdx = [0, 0, 0];
  distantTrees.forEach(([tx, tz, sc], ti) => {
    instDummy.position.set(tx, 1.2 * sc, tz);
    instDummy.rotation.set(0, 0, 0);
    instDummy.scale.set(sc, sc, sc);
    instDummy.updateMatrix();
    distTrunkInst.setMatrixAt(ti, instDummy.matrix);
    const matIdx = ti % distLeafMats.length;
    const crownInst = distCrownInsts[matIdx];
    for (const [ox, oy, oz, rx, ry, rz] of crownOffsets) {
      instDummy.position.set(tx + ox * sc, oy * sc, tz + oz * sc);
      instDummy.scale.set(rx * sc, ry * sc, rz * sc);
      instDummy.updateMatrix();
      crownInst.setMatrixAt(crownWriteIdx[matIdx]++, instDummy.matrix);
    }
  });
  distTrunkInst.instanceMatrix.needsUpdate = true;
  host.scene.add(distTrunkInst);
  for (const crownInst of distCrownInsts) {
    crownInst.instanceMatrix.needsUpdate = true;
    host.scene.add(crownInst);
  }
  const distantHouses: [number, number, number, number][] = [
    [-28, -22, 6.2, 4.4], [-14, -24, 7.0, 4.8], [6, -25, 6.8, 4.6], [26, -23, 6.4, 4.5],
    [-34, -14, 5.8, 4.2], [43.5, -14, 6.2, 4.4],
  ];
  distantHouses.forEach(([hx, hz, hw, hd], hi) => {
    host.addBox(hw, 3.2, hd, hx, 1.6, hz, distWallMats[hi % distWallMats.length], host.scene, false, false);
    host.addBox(hw + 0.36, 0.14, hd + 0.36, hx, 3.22, hz, distTrimMat, host.scene, false, false);
    // Simple front-facing windows so distant houses read as warm neighborhood homes
    for (const wx of [-hw * 0.24, hw * 0.24]) {
      host.addBox(1.05, 1.05, 0.08, hx + wx, 1.8, hz + hd / 2 + 0.02, distTrimMat, host.scene, false, false);
      host.addBox(0.9, 0.9, 0.06, hx + wx, 1.8, hz + hd / 2 + 0.04, distWinMat, host.scene, false, false);
    }
    const distRoofRadius = Math.max(hw, hd) * 0.75;
    const hr = new THREE.Mesh(new THREE.ConeGeometry(distRoofRadius, 2.25, 4), distRoofMat);
    hr.rotation.y = Math.PI / 4;
    hr.position.set(hx, 4.35, hz);
    neighborSnowCaps.push(attachNeighborRoofSnowCap(hr, distRoofRadius, 2.25));
    host.scene.add(hr);
  });
}

function buildRoadAndSidewalks(host: EnvironmentBuilderHost): void {
  // Natural warm stone/paving courtyard (grounded outdoor tone — no bleached pastel glare!)
  host.yardFloorMat = host.mat(0xffffff, 0.72, makeWarmFloorTexture('#cbb8a2', '#bfa991', '#9a8672', 7, 3), true);
  const yardFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(15.6, 7.2),
    host.yardFloorMat
  );
  yardFloor.rotation.x = -Math.PI / 2;
  yardFloor.position.set(0, 0.012, 2.3);
  yardFloor.receiveShadow = true;
  host.scene.add(yardFloor);

  // Realistic 1024px HD Indonesian pebbled asphalt road with dedicated 512px crushed-stone bump & roughness map.
  // Do NOT set negative polygonOffset on roadMat: pulling the asphalt plane toward the camera causes road
  // markings & zebra cross above it to fail the depth test and vanish when pitching the camera down.
  host.roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: makeAsphaltTexture(20, 2, true),
    bumpMap: makeAsphaltBumpTexture(20, 2),
    bumpScale: 0.22,
    roughnessMap: makeAsphaltRoughnessTexture(20, 2),
    roughness: 0.92,
    metalness: 0.03,
  });
  // Crisp square-aspect gravel asphalt material specifically scaled for 14.75m x 7m highway_road.glb tiles
  host.roadTileMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: makeAsphaltTexture(4, 2, false),
    bumpMap: makeAsphaltBumpTexture(4, 2),
    bumpScale: 0.24,
    roughnessMap: makeAsphaltRoughnessTexture(4, 2),
    roughness: 0.92,
    metalness: 0.03,
  });
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 8.6),
    host.roadMat
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.014, 11.2);
  road.receiveShadow = true;
  host.scene.add(road);

  host.rainWetness.build(host.scene);

  // Road center line + Zebra Cross right in front of the kos gate!
  // Raised cleanly above both the base road plane (y = 0.014) and highway_road.glb top (y ≈ 0.018),
  // with negative polygonOffset so markings stay visible at all camera pitch angles without z-fighting.
  const stripeMat = host.mat(0xf5efe6, 0.85, undefined, true);
  stripeMat.polygonOffset = true;
  stripeMat.polygonOffsetFactor = -2;
  stripeMat.polygonOffsetUnits = -2;
  const centerStripeGeo = new THREE.PlaneGeometry(2.2, 0.2);
  for (let x = -60; x <= 60; x += 4.5) {
    if (Math.abs(x) < 3.5) continue;
    const stripe = new THREE.Mesh(centerStripeGeo, stripeMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(x, 0.032, 11.2);
    stripe.receiveShadow = true;
    host.scene.add(stripe);
  }
  // Zebra cross bars
  const zebraBarGeo = new THREE.PlaneGeometry(2.8, 0.46);
  for (let z = 8.2; z <= 14.3; z += 1.0) {
    const zbar = new THREE.Mesh(zebraBarGeo, stripeMat);
    zbar.rotation.x = -Math.PI / 2;
    zbar.position.set(0, 0.034, z);
    zbar.receiveShadow = true;
    host.scene.add(zbar);
  }

  // Wide warm textured concrete-tile sidewalks on Kos side (z = 6.08..7.72) AND across the street (z = 14.72..18.22)
  const kosSidewalkMat = host.mat(0xffffff, 0.86, makeWarmFloorTexture('#e3c7ae', '#d9bb9f', '#bfa287', 44, 1));
  const oppSidewalkMat = host.mat(0xffffff, 0.86, makeWarmFloorTexture('#e3c7ae', '#d9bb9f', '#bfa287', 44, 2));
  host.addBox(160, 0.12, 1.65, 0, 0.06, 6.9, kosSidewalkMat, host.scene, false, true);
  host.addBox(160, 0.12, 3.5, 0, 0.06, 16.47, oppSidewalkMat, host.scene, false, true);

  // Stormwater iron drainage grates (besi selokan) flush along both curbs — instanced (32 meshes -> 2 draw calls)
  const grateFrameMat = host.mat(0x334155, 0.6);
  const grateSlotMat = host.mat(0x0f172a, 0.9);
  const grateXs = [-15, -9.8, -6.5, -2.6, 2.6, 6.5, 11.5, 16];
  const grateZs = [8.02, 14.42];
  const roadDummy = new THREE.Object3D();
  const grateFrameInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.76, 0.02, 0.34),
    grateFrameMat,
    grateXs.length * grateZs.length
  );
  grateFrameInst.name = 'road-grate-frames-instanced';
  grateFrameInst.receiveShadow = true;
  grateFrameInst.userData.noOcclusion = true;
  const grateSlotInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.62, 0.024, 0.05),
    grateSlotMat,
    grateXs.length * grateZs.length * 3
  );
  grateSlotInst.name = 'road-grate-slots-instanced';
  grateSlotInst.userData.noOcclusion = true;
  let gfIdx = 0;
  let gsIdx = 0;
  for (const gx of grateXs) {
    for (const gz of grateZs) {
      roadDummy.position.set(gx, 0.015, gz);
      roadDummy.updateMatrix();
      grateFrameInst.setMatrixAt(gfIdx++, roadDummy.matrix);
      for (const dz of [-0.08, 0, 0.08]) {
        roadDummy.position.set(gx, 0.016, gz + dz);
        roadDummy.updateMatrix();
        grateSlotInst.setMatrixAt(gsIdx++, roadDummy.matrix);
      }
    }
  }
  grateFrameInst.instanceMatrix.needsUpdate = true;
  grateSlotInst.instanceMatrix.needsUpdate = true;
  host.scene.add(grateFrameInst, grateSlotInst);

  // Iconic Indonesian Black-and-White painted curbs on BOTH sides of the road (Kanstin Hitam-Putih!)
  // InstancedMesh cuts 186 individual curb draw calls down to 2.
  const curbBlack = host.mat(0x27272a, 0.8);
  const curbWhite = host.mat(0xf8fafc, 0.8);
  const curbGeo = new THREE.BoxGeometry(0.95, 0.18, 0.24);
  let blackCount = 0;
  let whiteCount = 0;
  for (let i = -46; i <= 46; i++) {
    if (i % 2 === 0) blackCount += 2;
    else whiteCount += 2;
  }
  const curbBlackInst = new THREE.InstancedMesh(curbGeo, curbBlack, blackCount);
  curbBlackInst.name = 'road-curb-black-instanced';
  curbBlackInst.castShadow = true;
  curbBlackInst.receiveShadow = true;
  curbBlackInst.userData.noOcclusion = true;
  const curbWhiteInst = new THREE.InstancedMesh(curbGeo, curbWhite, whiteCount);
  curbWhiteInst.name = 'road-curb-white-instanced';
  curbWhiteInst.castShadow = true;
  curbWhiteInst.receiveShadow = true;
  curbWhiteInst.userData.noOcclusion = true;
  let bIdx = 0;
  let wIdx = 0;
  for (let i = -46; i <= 46; i++) {
    const isBlack = i % 2 === 0;
    const target = isBlack ? curbBlackInst : curbWhiteInst;
    for (const cz of [7.72, 14.72]) {
      roadDummy.position.set(i * 0.96, 0.09, cz);
      roadDummy.updateMatrix();
      target.setMatrixAt(isBlack ? bIdx++ : wIdx++, roadDummy.matrix);
    }
  }
  curbBlackInst.instanceMatrix.needsUpdate = true;
  curbWhiteInst.instanceMatrix.needsUpdate = true;
  host.scene.add(curbBlackInst, curbWhiteInst);
}

function buildStreetBarriersAndPortal(host: EnvironmentBuilderHost): void {
  // Visual boundary barriers at the left & right ends of the playable street (player stops here, NPCs & traffic pass freely!)
  const barrierPostMat = host.mat(0x334155, 0.72);
  const barrierStripeMat = host.mat(0xf59e0b, 0.55);
  const barrierWhiteMat = host.mat(0xf8fafc, 0.6);
  const lockedSignTex = makeCanvasTexture(360, 140, (ctx, w, h) => {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🔒 MAP BELUM DIBUKA', w / 2, 62);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Segera Hadir', w / 2, 106);
  });
  const lockedSignMat = host.mat(0xffffff, 0.62, lockedSignTex);

  // Gapura kayu Pasar (senada gapura Kebun & Danau di Lahan Kiri)
  const portalPostMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    map: makeWoodTexture('#6b4423', '#452a15'),
  });
  const portalBeamMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    map: makeWoodTexture('#9a6337', '#6f4723'),
  });
  const portalRoofMat = host.mat(0xffffff, 0.84, makeRoofTexture(), true);
  host.addRainWetExt?.(portalBeamMat);
  host.addRainWetExt?.(portalRoofMat);
  const marketSignTex = makeCanvasTexture(360, 140, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#451a03');
    grad.addColorStop(1, '#6b3410');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PASAR RT 04  →', w / 2, 64);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Toko Bibit & Toko Pancing', w / 2, 108);
  });
  const marketSignMat = host.mat(0xffffff, 0.65, marketSignTex);

  for (const bx of [-33.5, 35.5]) {
    const bg = new THREE.Group();
    bg.position.set(bx, 0, 0);
    const isLeft = bx < 0;
    // Ujung jalan kiri (-33.5) TETAP tertutup palang solid ("Map belum dibuka").
    // Ujung jalan kanan (+35.5) dibuka akses trotoarnya sebagai portal ke Pasar Kampung RT 04!
    if (isLeft) {
      for (const [z1, z2] of [
        [4.85, 7.65],
        [14.85, 17.6],
      ] as const) {
        const len = z2 - z1;
        const cz = (z1 + z2) / 2;
        host.addBox(0.14, 1.05, 0.14, 0, 0.52, z1, barrierPostMat, bg, false, false);
        host.addBox(0.14, 1.05, 0.14, 0, 0.52, z2, barrierPostMat, bg, false, false);
        host.colliders.push({ minX: bx - 0.1, maxX: bx + 0.1, minZ: z1 - 0.1, maxZ: z1 + 0.1, floor: 1 });
        host.colliders.push({ minX: bx - 0.1, maxX: bx + 0.1, minZ: z2 - 0.1, maxZ: z2 + 0.1, floor: 1 });
        host.addBox(0.1, 0.12, len, 0, 0.82, cz, barrierStripeMat, bg, false, false);
        host.addBox(0.1, 0.12, len, 0, 0.48, cz, barrierWhiteMat, bg, false, false);
        host.colliders.push({ minX: bx - 0.09, maxX: bx + 0.09, minZ: z1, maxZ: z2, floor: 1 });
      }
    }
    // Overhead neighborhood portal gate pillars & top beam across the road (visual landmark — traffic & NPCs pass underneath!)
    // Gapura Pasar di ujung kanan memakai kayu & atap genteng yang sama dengan gapura Kebun & Danau.
    const postMat = isLeft ? barrierPostMat : portalPostMat;
    const beamMat = isLeft ? barrierStripeMat : portalBeamMat;
    const postH = isLeft ? 3.6 : 3.1;
    const postY = isLeft ? 1.8 : 1.55;
    const beamY = isLeft ? 3.55 : 3.05;
    host.addBox(0.24, postH, 0.24, 0, postY, 7.75, postMat, bg, false, false);
    host.addBox(0.24, postH, 0.24, 0, postY, 14.68, postMat, bg, false, false);
    host.colliders.push({ minX: bx - 0.16, maxX: bx + 0.16, minZ: 7.59, maxZ: 7.91, floor: 1 });
    host.colliders.push({ minX: bx - 0.16, maxX: bx + 0.16, minZ: 14.52, maxZ: 14.84, floor: 1 });
    host.addBox(0.22, 0.24, 7.2, 0, beamY, 11.22, beamMat, bg, false, false);

    if (isLeft) {
      // Papan & trigger "Map Belum Dibuka" di ujung jalan kiri
      host.addBox(0.12, 0.68, 1.85, 0.18, 2.35, 6.25, lockedSignMat, bg, false, false);
      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 2.4, 3.4),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      trigger.position.set(bx + 1.25, 1.2, 6.25);
      tagInteractable(trigger, {
        id: 'street_end_locked_left',
        kind: 'street_end_locked',
        label: '🔒 Batas Jalan Kiri (Map Belum Dibuka)',
      });
      host.scene.add(trigger);
      host.interactables.push(trigger);
    } else {
      // Gapura kayu & portal masuk Pasar Kampung RT 04 di ujung jalan kanan (+35.5)
      host.addBox(0.22, 3.1, 0.22, 0, 1.55, 4.7, portalPostMat, bg, false, false);
      host.addBox(0.22, 0.22, 0.26, 0, 3.05, 6.22, portalBeamMat, bg, false, false);
      // Atap genteng kampung di atas gapura Pasar (senada gapura Kebun & Danau)
      const roofRoadA = host.addBox(0.86, 0.09, 7.0, 0.36, 3.3, 11.3, portalRoofMat, bg, false, false);
      roofRoadA.rotation.z = -0.3;
      const roofRoadB = host.addBox(0.86, 0.09, 7.0, -0.36, 3.3, 11.3, portalRoofMat, bg, false, false);
      roofRoadB.rotation.z = 0.3;
      host.addBox(0.18, 0.12, 7.05, 0, 3.45, 11.3, portalRoofMat, bg, false, false);
      const roofWalkA = host.addBox(0.86, 0.09, 3.1, 0.36, 3.3, 6.2, portalRoofMat, bg, false, false);
      roofWalkA.rotation.z = -0.3;
      const roofWalkB = host.addBox(0.86, 0.09, 3.1, -0.36, 3.3, 6.2, portalRoofMat, bg, false, false);
      roofWalkB.rotation.z = 0.3;
      host.addBox(0.18, 0.12, 3.15, 0, 3.45, 6.2, portalRoofMat, bg, false, false);
      // Papan penunjuk arah "PASAR RT 04 →" + bingkai kayu
      host.addBox(0.12, 0.68, 1.85, -0.18, 2.35, 6.25, marketSignMat, bg, false, false);
      host.addBox(0.14, 0.07, 2.05, -0.18, 2.72, 6.25, portalBeamMat, bg, false, false);
      host.addBox(0.14, 0.07, 2.05, -0.18, 1.98, 6.25, portalBeamMat, bg, false, false);
      host.addBox(0.14, 0.81, 0.07, -0.18, 2.35, 5.27, portalBeamMat, bg, false, false);
      host.addBox(0.14, 0.81, 0.07, -0.18, 2.35, 7.23, portalBeamMat, bg, false, false);

      const portalTrigger = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 2.4, 3.6),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      portalTrigger.position.set(bx - 1.25, 1.2, 6.25);
      tagInteractable(portalTrigger, {
        id: 'zone_portal_market',
        kind: 'zone_portal_market',
        label: '→ Masuk Pasar Kampung RT 04 (Toko Bibit & Pancing)',
      });
      host.scene.add(portalTrigger);
      host.interactables.push(portalTrigger);
    }
    host.scene.add(bg);
  }
}

/** Gang kecil berkerikil perkebunan di samping kiri kosan menuju Lahan Usaha (Kebun & Danau). */
function buildLahanUsahaAlley(host: EnvironmentBuilderHost): void {
  const alleyCenterX = -10.2;
  const alleyTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    // Tekstur jalan batu kerikil perkebunan (selaras dengan jalan utama di Lahan Usaha)
    ctx.fillStyle = '#9c8365';
    ctx.fillRect(0, 0, w, h);
    let seed = 7319;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const tones = ['#7d6c58', '#b5a28a', '#6b5c4c', '#cbb99e', '#8e7a63', '#5c4e40'];
    for (let i = 0; i < 650; i++) {
      const gx = rand() * w;
      const gy = rand() * h;
      const rx = 2.6 + rand() * 5.2;
      const ry = 2.0 + rand() * 3.8;
      ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
      ctx.beginPath();
      ctx.ellipse(gx, gy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  alleyTex.wrapS = THREE.RepeatWrapping;
  alleyTex.wrapT = THREE.RepeatWrapping;
  alleyTex.repeat.set(1.4, 5.5);

  const alleyMat = host.mat(0xffffff, 0.9, alleyTex, true);
  host.addRainWetExt?.(alleyMat);

  // Badan jalan gang kerikil dari trotoar depan (Z = 6.2) masuk ke belakang (Z = -6.8), Y = +0.025 (nol z-fighting)
  const alleyRoad = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.03, 13.0), alleyMat);
  alleyRoad.position.set(alleyCenterX, 0.025, -0.3);
  alleyRoad.receiveShadow = true;
  host.scene.add(alleyRoad);

  // Gapura kayu kampung + plang "↑ KEBUN & DANAU" di ujung gang (senada gapura Kebun & Danau)
  const postMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    map: makeWoodTexture('#6b4423', '#452a15'),
  });
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    map: makeWoodTexture('#9a6337', '#6f4723'),
  });
  const roofMat = host.mat(0xffffff, 0.84, makeRoofTexture(), true);
  host.addRainWetExt?.(roofMat);
  host.addRainWetExt?.(beamMat);
  const gateGroup = new THREE.Group();
  gateGroup.position.set(alleyCenterX, 0, -5.5);
  host.addBox(0.22, 3.1, 0.22, -1.32, 1.55, 0, postMat, gateGroup, true, true);
  host.addBox(0.22, 3.1, 0.22, 1.32, 1.55, 0, postMat, gateGroup, true, true);
  host.addBox(3.1, 0.22, 0.26, 0, 3.05, 0, beamMat, gateGroup, true, true);
  // Atap genteng kampung di atas gapura (senada gapura Kebun & Danau)
  const roofSlopeA = host.addBox(3.25, 0.09, 0.86, 0, 3.3, 0.36, roofMat, gateGroup, true, true);
  roofSlopeA.rotation.x = -0.3;
  const roofSlopeB = host.addBox(3.25, 0.09, 0.86, 0, 3.3, -0.36, roofMat, gateGroup, true, true);
  roofSlopeB.rotation.x = 0.3;
  host.addBox(3.3, 0.12, 0.18, 0, 3.45, 0, roofMat, gateGroup, true, true);

  const alleySignTex = makeCanvasTexture(360, 140, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#451a03');
    grad.addColorStop(1, '#6b3410');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('↑ KEBUN & DANAU', w / 2, 64);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText('Tanam Sayur & Mancing', w / 2, 108);
  });
  const alleySignMat = host.mat(0xffffff, 0.65, alleySignTex);
  host.addBox(2.35, 0.72, 0.12, 0, 2.35, 0.15, alleySignMat, gateGroup, false, false);
  // Bingkai kayu di sekeliling papan arah (senada gapura Kebun & Danau)
  host.addBox(2.55, 0.08, 0.16, 0, 2.75, 0.15, beamMat, gateGroup, false, false);
  host.addBox(2.55, 0.08, 0.16, 0, 1.95, 0.15, beamMat, gateGroup, false, false);
  host.addBox(0.08, 0.88, 0.16, -1.235, 2.35, 0.15, beamMat, gateGroup, false, false);
  host.addBox(0.08, 0.88, 0.16, 1.235, 2.35, 0.15, beamMat, gateGroup, false, false);
  host.scene.add(gateGroup);

  // Dua tiang lentera kampung hangat di sepanjang gang kecil (ikut siklus senja/malam/hujan)
  const alleyBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
    roughness: 0.25,
  });
  alleyBulbMat.userData.mutable = true;
  host.porchBulbMats?.push(alleyBulbMat);
  const alleyCapMat = host.mat(0x334155, 0.7);
  for (const lz of [2.6, -2.6]) {
    const lx = alleyCenterX - 1.32;
    host.addBox(0.11, 2.25, 0.11, lx, 1.12, lz, postMat, host.scene, false, false);
    host.addBox(0.24, 0.28, 0.24, lx, 2.35, lz, alleyBulbMat, host.scene, false, false);
    host.addBox(0.34, 0.08, 0.34, lx, 2.52, lz, alleyCapMat, host.scene, false, false);
  }
  const alleyLight = new THREE.PointLight(0xffd28a, 0, 14, 1.8);
  alleyLight.position.set(alleyCenterX, 2.8, 0.0);
  host.scene.add(alleyLight);
  host.porchLights?.push(alleyLight);

  // Tepian batu kali & semak rendah di kiri-kanan gang agar tidak tampak seperti kotak kaku
  const stoneMats = [
    host.mat(0x78716c, 0.92),
    host.mat(0x8c857b, 0.9),
    host.mat(0x645e57, 0.93),
  ];
  const stoneGeo = new THREE.BoxGeometry(0.24, 0.11, 0.44);
  stoneGeo.userData.shared = true;
  for (let i = 0; i < 18; i++) {
    const sz = 5.4 - i * 0.68;
    const matL = stoneMats[i % stoneMats.length];
    const matR = stoneMats[(i + 1) % stoneMats.length];
    const sL = new THREE.Mesh(stoneGeo, matL);
    sL.position.set(alleyCenterX - 1.5, 0.055, sz);
    sL.rotation.y = ((i % 3) - 1) * 0.08;
    sL.receiveShadow = true;
    host.scene.add(sL);

    const sR = new THREE.Mesh(stoneGeo, matR);
    sR.position.set(alleyCenterX + 1.5, 0.055, sz - 0.14);
    sR.rotation.y = (((i + 1) % 3) - 1) * 0.08;
    sR.receiveShadow = true;
    host.scene.add(sR);
  }

  const shrubMats = [host.mat(0x3f7d38, 0.88), host.mat(0x4f9442, 0.86)];
  const shrubGeo = new THREE.SphereGeometry(0.32, 7, 6);
  shrubGeo.userData.shared = true;
  const shrubCoords: readonly [number, number, number][] = [
    [alleyCenterX - 1.72, 4.6, 0.95],
    [alleyCenterX - 1.68, 1.1, 1.08],
    [alleyCenterX - 1.74, -1.4, 0.9],
    [alleyCenterX - 1.68, -4.3, 1.12],
    [alleyCenterX + 1.72, 4.1, 1.0],
    [alleyCenterX + 1.68, 0.6, 0.92],
    [alleyCenterX + 1.74, -2.3, 1.05],
    [alleyCenterX + 1.68, -4.6, 0.95],
  ];
  for (let i = 0; i < shrubCoords.length; i++) {
    const [sx, sz, sc] = shrubCoords[i];
    const bush = new THREE.Mesh(shrubGeo, shrubMats[i % shrubMats.length]);
    bush.position.set(sx, 0.2 * sc, sz);
    bush.scale.set(1.15 * sc, 0.72 * sc, 1.05 * sc);
    bush.receiveShadow = true;
    host.scene.add(bush);
  }

  // Latar pagar bambu & pepohonan rimbun di balik gapura (Z = -6.8) agar ujung gang terasa menyambung ke kebun
  const bambooMat = host.mat(0x9a8453, 0.84, getPropTexture('wood'));
  const bambooTieMat = host.mat(0x5c4628, 0.88);
  const bambooFence = new THREE.Group();
  bambooFence.position.set(alleyCenterX, 0, -6.95);
  const slatGeo = new THREE.CylinderGeometry(0.055, 0.062, 1.65, 6);
  slatGeo.userData.shared = true;
  for (let i = -11; i <= 11; i++) {
    const slat = new THREE.Mesh(slatGeo, bambooMat);
    const jitterH = ((Math.abs(i) * 3) % 4) * 0.05;
    slat.position.set(i * 0.21, 0.82 + jitterH * 0.5, 0);
    slat.scale.y = 1 + jitterH * 0.35;
    slat.receiveShadow = true;
    bambooFence.add(slat);
  }
  host.addBox(4.9, 0.08, 0.09, 0, 0.55, 0.06, bambooTieMat, bambooFence, false, false);
  host.addBox(4.9, 0.08, 0.09, 0, 1.25, 0.06, bambooTieMat, bambooFence, false, false);
  host.scene.add(bambooFence);

  for (let i = -2; i <= 2; i++) {
    const backBush = new THREE.Mesh(shrubGeo, shrubMats[Math.abs(i) % shrubMats.length]);
    backBush.position.set(alleyCenterX + i * 1.05, 0.32, -7.45);
    backBush.scale.set(1.6, 1.05, 1.3);
    backBush.receiveShadow = true;
    host.scene.add(backBush);
  }
  host.addFluffyTree(alleyCenterX - 2.1, -8.35, 0.92);
  host.addFluffyTree(alleyCenterX + 0.05, -8.95, 1.05);
  host.addFluffyTree(alleyCenterX + 2.15, -8.25, 0.9);

  // Collider batas kiri, kanan, & ujung belakang gang agar pemain berjalan rapi di dalam gang
  host.colliders.push(
    { minX: -12.02, maxX: -11.68, minZ: -6.8, maxZ: 5.9, floor: 1 },
    { minX: -8.72, maxX: -8.38, minZ: -6.8, maxZ: 5.9, floor: 1 },
    { minX: -12.0, maxX: -8.4, minZ: -6.95, maxZ: -6.45, floor: 1 }
  );

  // Trigger portal menuju Lahan Usaha (Kebun & Danau) di dalam gang kecil
  const portalTrigger = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.4, 2.8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  portalTrigger.position.set(alleyCenterX, 1.2, -4.6);
  tagInteractable(portalTrigger, {
    id: 'zone_portal_left',
    kind: 'zone_portal_left',
    label: '↑ Masuk Kebun & Danau',
  });
  host.scene.add(portalTrigger);
  host.interactables.push(portalTrigger);
}

function buildExpansionLots(host: EnvironmentBuilderHost): void {
  // Two future-expansion empty lots flanking Kos (Left & Right) with perimeter wood fence & "TANAH DIJUAL" signboards
  const futureSaleSignTex = makeCanvasTexture(360, 200, (ctx, w, h) => {
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TANAH DIJUAL', w / 2, 74);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('LAHAN EKSPANSI', w / 2, 122);
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Segera Hadir', w / 2, 160);
  });
  const futureLotPostMat = host.mat(0x8a4a1e, 0.9, getPropTexture('wood'));
  const futureLotRailMat = host.mat(0xb0722c, 0.88, getPropTexture('wood'));
  const futureLotSignMat = new THREE.MeshStandardMaterial({ map: futureSaleSignTex, roughness: 0.55 });
  const futureLotBackMat = host.mat(0x64748b, 0.78);
  let futureLotIdx = 0;
  for (const lot of [
    // Dua petak kiri digeser ke -X agar terbuka gang kecil selebar ~3.6 m di samping kiri kos (X = -12..-8.4)
    { cx: -28.0, cz: -1.14, w: 10.0, d: 14.32, signX: -28.0, signZ: 5.15, rotY: 0.12, faceNegZ: false },
    { cx: -17.0, cz: -1.14, w: 10.0, d: 14.32, signX: -17.0, signZ: 5.15, rotY: 0.12, faceNegZ: false },
    { cx: 28.4, cz: -1.14, w: 10.6, d: 14.32, signX: 28.4, signZ: 5.15, rotY: -0.12, faceNegZ: false },
    // Across-the-street far-left & far-right expansion lots (flush to across-street sidewalk z=18.28, facing road -Z)
    { cx: -25.4, cz: 24.28, w: 12.6, d: 12.0, signX: -25.4, signZ: 19.15, rotY: Math.PI - 0.12, faceNegZ: true },
    { cx: 26.2, cz: 24.28, w: 13.6, d: 12.0, signX: 26.2, signZ: 19.15, rotY: Math.PI + 0.12, faceNegZ: true },
  ]) {
    futureLotIdx += 1;
    const lotGroup = new THREE.Group();
    const minX = lot.cx - lot.w / 2;
    const maxX = lot.cx + lot.w / 2;
    const minZ = lot.cz - lot.d / 2;
    const maxZ = lot.cz + lot.d / 2;
    const frontZ = lot.faceNegZ ? minZ : maxZ;
    const backZ = lot.faceNegZ ? maxZ : minZ;
    // Perimeter wooden posts + horizontal rails (double rails on road-facing front)
    host.addBox(lot.w, 0.08, 0.08, lot.cx, 0.78, frontZ, futureLotRailMat, lotGroup, false, false);
    host.addBox(lot.w, 0.08, 0.08, lot.cx, 0.42, frontZ, futureLotRailMat, lotGroup, false, false);
    host.addBox(lot.w, 0.08, 0.08, lot.cx, 0.78, backZ, futureLotRailMat, lotGroup, false, false);
    host.addBox(0.08, 0.08, lot.d, minX, 0.78, lot.cz, futureLotRailMat, lotGroup, false, false);
    host.addBox(0.08, 0.08, lot.d, maxX, 0.78, lot.cz, futureLotRailMat, lotGroup, false, false);
    for (let px = minX; px <= maxX + 0.01; px += lot.w / 4) {
      host.addBox(0.14, 1.05, 0.14, px, 0.52, maxZ, futureLotPostMat, lotGroup, false, false);
      host.addBox(0.14, 1.05, 0.14, px, 0.52, minZ, futureLotPostMat, lotGroup, false, false);
    }
    for (let pz = minZ + 3.35; pz < maxZ - 0.5; pz += 3.35) {
      host.addBox(0.14, 1.05, 0.14, minX, 0.52, pz, futureLotPostMat, lotGroup, false, false);
      host.addBox(0.14, 1.05, 0.14, maxX, 0.52, pz, futureLotPostMat, lotGroup, false, false);
    }
    // Prominent elevated "TANAH DIJUAL" signboard with posts mounted behind the board (z = -0.10) so zero wood pokes through the text!
    const signPivot = new THREE.Group();
    signPivot.position.set(lot.signX, 0, lot.signZ);
    signPivot.rotation.y = lot.rotY;
    host.addBox(0.12, 2.75, 0.12, -0.88, 1.38, -0.1, futureLotPostMat, signPivot, true, false);
    host.addBox(0.12, 2.75, 0.12, 0.88, 1.38, -0.1, futureLotPostMat, signPivot, true, false);
    host.addBox(2.35, 1.3, 0.09, 0, 2.28, 0, futureLotBackMat, signPivot, true, false);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 1.22), futureLotSignMat);
    face.position.set(0, 2.28, 0.055);
    signPivot.add(face);
    tagInteractable(signPivot, {
      id: `future_lot_sale_${futureLotIdx}`,
      kind: 'future_lot_sale',
      label: 'Papan Tanah Dijual — Lahan Ekspansi',
    });
    host.interactables.push(signPivot);
    lotGroup.add(signPivot);
    host.scene.add(lotGroup);
    if (futureLotIdx === 3) {
      host.laundryExpansionLotGroup = lotGroup;
    }
  }
}

function buildNeighborHouses(
  host: EnvironmentBuilderHost,
  houseConfigs: { x: number; z: number; w: number; h: number; d: number; wall: number; roof: number; faceRoad: boolean }[],
  roofTex: ReturnType<typeof makeRoofTexture>,
  neighborSnowCaps: THREE.Object3D[],
  neighborRunoff: NeighborRoofRunoffRefs
): void {
  const hWoodMat = host.mat(0x7c2d12, 0.72);
  const hFrameMat = host.mat(0xf8fafc, 0.65);
  const hWarmGlassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0xfde68a,
    emissiveIntensity: 0,
    roughness: 0.16,
    metalness: 0.28,
  });
  hWarmGlassMat.userData.mutable = true;
  host.cozyWindowMats?.push(hWarmGlassMat);
  const hTvGlassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x60a5fa,
    emissiveIntensity: 0,
    roughness: 0.16,
    metalness: 0.28,
  });
  hTvGlassMat.userData.mutable = true;
  host.tvWindowMats?.push(hTvGlassMat);
  const hPlinthMat = host.mat(0x64748b, 0.85);
  const hTileMat = host.mat(0xe2e8f0, 0.78);
  const hCanopyMat = host.mat(0x334155, 0.6, undefined, true);
  host.addRainWetExt?.(hCanopyMat);
  const hLampMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0 });
  hLampMat.userData.mutable = true;
  host.porchBulbMats?.push(hLampMat);
  const hFenceMat = host.mat(0xf1f5f9, 0.8);

  const hWallTex = makeWallTexture();
  for (let hi = 0; hi < houseConfigs.length; hi++) {
    const h = houseConfigs[hi];
    const g = new THREE.Group();
    g.position.set(h.x, 0, h.z);
    // Across-the-street houses rotate 180° so their front porch, door, & windows face the road (-Z)!
    if (h.faceRoad) g.rotation.y = Math.PI;

    const frontZ = h.d / 2;
    // Stone foundation plinth + textured plaster house body + white fascia trim
    host.addBox(h.w + 0.2, 0.3, h.d + 0.2, 0, 0.15, 0, hPlinthMat, g);
    host.addBox(h.w, h.h, h.d, 0, h.h / 2 + 0.12, 0, host.mat(h.wall, 0.86, hWallTex), g);
    host.addBox(h.w + 0.45, 0.16, h.d + 0.45, 0, h.h + 0.16, 0, hFrameMat, g);

    // Pitched tiled roof with overhanging eaves (mutable so rain wetness & snow cap animate like kos roof)
    const roofRadius = Math.max(h.w, h.d) * 0.8;
    const roofMat = host.mat(h.roof, 0.76, roofTex, true);
    host.addRainWetExt?.(roofMat);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(roofRadius, 2.25, 4),
      roofMat
    );
    roof.position.y = h.h + 1.25;
    roof.rotation.y = Math.PI / 4;
    roof.name = 'simsRoof';
    roof.castShadow = true;
    neighborSnowCaps.push(attachNeighborRoofSnowCap(roof, roofRadius, 2.25));
    g.add(roof);

    // Raised tiled front porch (teras) + step + 2 veranda pillars + sloped canopy roof
    host.addBox(h.w * 0.88, 0.24, 1.35, 0, 0.12, frontZ + 0.65, hTileMat, g);
    host.addBox(1.6, 0.12, 0.42, 0, 0.06, frontZ + 1.45, hPlinthMat, g);
    for (const px of [-h.w * 0.38, h.w * 0.38]) {
      host.addBox(0.24, 2.55, 0.24, px, 1.48, frontZ + 1.15, hFrameMat, g);
      host.addBox(0.3, 0.32, 0.3, px, 0.36, frontZ + 1.15, hPlinthMat, g);
    }
    const canopy = host.addBox(h.w * 0.92, 0.12, 1.55, 0, 2.82, frontZ + 0.72, hCanopyMat, g);
    canopy.rotation.x = 0.14;
    neighborSnowCaps.push(attachNeighborCanopySnowCap(canopy, h.w * 0.88, 1.45));
    attachNeighborHouseRunoff(neighborRunoff, g, h.w, h.h, h.d);

    // Wooden front door with white frame, brass handle, & warm porch lamp above
    host.addBox(1.12, 2.22, 0.09, -0.35, 1.32, frontZ + 0.03, hFrameMat, g);
    host.addBox(0.96, 2.1, 0.11, -0.35, 1.28, frontZ + 0.05, hWoodMat, g);
    host.addBox(0.06, 0.16, 0.05, 0.02, 1.24, frontZ + 0.12, host.mat(0xfbbf24, 0.35), g);
    const porchLamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), hLampMat);
    porchLamp.position.set(-0.35, 2.56, frontZ + 0.16);
    g.add(porchLamp);

    // 2 Front framed glass windows (left & right of door) — variasi kuning hangat & pendar TV biru saat malam
    const frontWinXs = [-h.w * 0.32, h.w * 0.22] as const;
    for (let wi = 0; wi < frontWinXs.length; wi++) {
      const wx = frontWinXs[wi];
      const winGlassMat = (hi + wi) % 3 === 1 ? hTvGlassMat : hWarmGlassMat;
      host.addBox(1.26, 1.28, 0.09, wx, 1.65, frontZ + 0.03, hFrameMat, g);
      host.addBox(1.1, 1.12, 0.06, wx, 1.65, frontZ + 0.06, winGlassMat, g);
      host.addBox(0.06, 1.14, 0.08, wx, 1.65, frontZ + 0.07, hFrameMat, g);
      host.addBox(1.14, 0.06, 0.08, wx, 1.65, frontZ + 0.07, hFrameMat, g);
      host.addBox(1.38, 0.08, 0.18, wx, 1.0, frontZ + 0.08, hPlinthMat, g);
    }

    // Side window + wall-mounted AC outdoor unit
    host.addBox(0.09, 1.05, 1.1, h.w / 2 + 0.03, 1.75, 0, hFrameMat, g);
    host.addBox(0.06, 0.9, 0.96, h.w / 2 + 0.06, 1.75, 0, hWarmGlassMat, g);
    host.addBox(0.28, 0.44, 0.62, -h.w / 2 - 0.14, 2.25, 0.8, hFrameMat, g);

    // Low front yard fence + potted shrubs flanking the porch
    const fenceZ = frontZ + 2.05;
    host.addBox(h.w * 0.34, 0.82, 0.18, -h.w * 0.33, 0.41, fenceZ, hFenceMat, g);
    host.addBox(h.w * 0.34, 0.82, 0.18, h.w * 0.33, 0.41, fenceZ, hFenceMat, g);
    host.addBox(0.28, 1.08, 0.28, -0.95, 0.54, fenceZ, hPlinthMat, g);
    host.addBox(0.28, 1.08, 0.28, 0.95, 0.54, fenceZ, hPlinthMat, g);
    for (const potX of [-1.45, 1.45]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.32, 10), host.mat(0xb45309, 0.78));
      pot.position.set(potX, 0.38, frontZ + 1.05);
      g.add(pot);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), host.mat(0x22c55e, 0.75));
      bush.position.set(potX, 0.68, frontZ + 1.05);
      g.add(bush);
      // Bayangan kontak lembut di bawah pot tanaman tetangga.
      addPropContactShadow(g, potX, frontZ + 1.05, 0.42);
    }

    host.scene.add(g);

    // Solid collider covering neighbor house, porch, & front yard fence (fenceZ = frontZ + 2.05)
    host.colliders.push({
      minX: h.x - h.w / 2 - 0.18,
      maxX: h.x + h.w / 2 + 0.18,
      minZ: h.faceRoad ? h.z - h.d / 2 - 2.22 : h.z - h.d / 2 - 0.18,
      maxZ: h.faceRoad ? h.z + h.d / 2 + 0.18 : h.z + h.d / 2 + 2.22,
      floor: 1,
    });
  }
}

function buildPerimeterTreesAndLamp(host: EnvironmentBuilderHost): void {
  // Lush tropical trees around perimeter (kept completely clear of Blok A, Blok B, & both empty expansion lots!)
  const treeCoords = [
    [-22.2, 2.6], [-22.5, -7.8], [-15.0, -14.8],
    [35.6, 2.6], [35.8, -7.8], [28.4, -14.8],
    [-5.5, -16.2], [2.0, -16.5], [14.5, -17.2],
    [-7.0, 19.3], [19.2, 21.8],
  ];
  for (const [tx, tz] of treeCoords) {
    host.addFluffyTree(tx, tz, 0.95 + Math.random() * 0.35);
  }

  // Tiang lampu jalan — tiang besi galvanis: logam sikat, metalness baja, kusam kena cuaca.
  // Semua tiang (sisi kos & seberang jalan) dibangun di modul streetLamps dengan lengan + bola
  // lampu yang menyala bersama lampu teras saat gelap.
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
    metalness: 0.72,
    map: getPropTexture('brushedSteel'),
  });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: STREET_LAMP_BULB_COLOR,
    emissive: STREET_LAMP_EMISSIVE_COLOR,
    emissiveIntensity: 0,
    roughness: 0.2,
  });
  lampBulbMat.userData.mutable = true;
  host.porchBulbMats?.push(lampBulbMat);
  buildStreetLamps({
    scene: host.scene,
    colliders: host.colliders,
    poleMat,
    bulbMat: lampBulbMat,
    halos: host.nightLampHalos,
    lights: host.streetLamps ?? [],
    isMobileGpu: host.isMobileGpu === true,
  });
  // Bayangan kontak lembut di kaki setiap tiang sisi kos supaya tidak terlihat melayang.
  for (const lx of KOS_SIDE_LAMP_XS) {
    addPropContactShadow(host.scene, lx, KOS_SIDE_LAMP_Z, 0.5);
  }
  for (const lx of ACROSS_LAMP_XS) {
    addPropContactShadow(host.scene, lx, ACROSS_LAMP_Z, 0.5);
  }

  // Kabel udara PLN melengkung di antara tiang sisi kos (THREE.Line, 0 castShadow)
  const cableMat = new THREE.LineBasicMaterial({ color: 0x1e293b });
  const poleChainXs = [-20.5, -7.2, 8.2, 22.0];
  for (let ci = 0; ci < poleChainXs.length - 1; ci++) {
    const x0 = poleChainXs[ci];
    const x1 = poleChainXs[ci + 1];
    for (const zOff of [-0.16, 0.16]) {
      const pts: THREE.Vector3[] = [];
      const segs = 10;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const cx = x0 + (x1 - x0) * u;
        const sag = 0.48 * 4 * u * (1 - u);
        pts.push(new THREE.Vector3(cx, 4.38 - sag, 6.22 + zOff));
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const cable = new THREE.Line(lineGeo, cableMat);
      host.scene.add(cable);
    }
  }
}

