import * as THREE from 'three';
import type { AABB } from './KosWorld';
import { makeCanvasTexture, tagInteractable } from './kosUtils';
import type { RainWetness } from './rainWetness';
import {
  makeAsphaltBumpTexture,
  makeAsphaltTexture,
  makeGrassTexture,
  makeRoofTexture,
  makeWallTexture,
  makeWarmFloorTexture,
  makeWoodTexture,
} from './stylized';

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
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.MeshStandardMaterial;
  /** Optional: receive each Juragan-home upgrade stage group (0 empty lot, 1 simple, 2 upgraded, 3 luxury). */
  registerJuraganHomeStage?: (stage: number, group: THREE.Group) => void;
  /** Optional: register the (stage-dependent) Juragan lot collider box once. */
  registerJuraganLotCollider?: (box: AABB) => void;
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
  buildGrassAndDistant(host);
  buildRoadAndSidewalks(host);
  buildStreetBarriersAndPortal(host);
  buildExpansionLots(host);
  // Neighboring realistic Indonesian houses across the street (z=22.9)
  const roofTex = makeRoofTexture();
  const houseConfigs = [
    { x: -13, z: 22.9, w: 7.0, h: 3.5, d: 5.2, wall: 0xfde8d8, roof: 0xc4562a, faceRoad: true },
    { x: 11, z: 22.9, w: 6.8, h: 3.4, d: 5.2, wall: 0xe3e8fa, roof: 0xb54420, faceRoad: true },
  ];
  buildNeighborHouses(host, houseConfigs, roofTex);
  // The Juragan's own home (middle lot, x=-1.5): a richer dedicated build — two floors,
  // balcony, porch swing, garden and stone path, hedged off from the neighbor lots.
  buildJuraganHome(host, roofTex);
  buildPerimeterTreesAndLamp(host);
}

function buildGrassAndDistant(host: EnvironmentBuilderHost): void {
  // Rich tropical grass surround (wide 260×260 so the map horizon dissolves seamlessly into atmospheric fog!)
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260),
    host.mat(0xffffff, 0.92, makeGrassTexture())
  );
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  host.scene.add(grass);
  host.groundPlane = grass;

  // Distant silhouette trees & neighbor rooftops behind & beside the kos so the horizon feels lush & expansive!
  const distTrunkMat = host.mat(0x5c3a21, 0.92);
  const distLeafMats = [host.mat(0x2d6a4f, 0.88), host.mat(0x1b4332, 0.9), host.mat(0x40916c, 0.86)];
  const distWallMat = host.mat(0xd6cfc2, 0.9);
  const distRoofMat = host.mat(0x8c3b20, 0.86);
  const distantTrees: [number, number, number][] = [
    [-36, -24, 1.05], [-26, -28, 1.15], [-16, -30, 1.05], [-6, -31, 1.15], [5, -31, 1.1],
    [16, -30, 1.15], [26, -28, 1.05], [36, -25, 1.1], [44, -22, 1.05],
    [-40, -10, 1.1], [-38, 2, 1.0], [44, -8, 1.1], [46, 4, 1.0],
  ];
  const distCrownGeo = new THREE.DodecahedronGeometry(1, 1);
  distantTrees.forEach(([tx, tz, sc], ti) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * sc, 0.24 * sc, 2.4 * sc, 7), distTrunkMat);
    trunk.position.set(tx, 1.2 * sc, tz);
    host.scene.add(trunk);
    const leafMat = distLeafMats[ti % distLeafMats.length];
    for (const [ox, oy, oz, rx, ry, rz] of [
      [0, 2.75, 0, 1.35, 1.0, 1.3],
      [-0.75, 2.45, 0.35, 0.92, 0.78, 0.9],
      [0.72, 2.52, -0.3, 0.95, 0.8, 0.92],
      [0.12, 3.35, 0.1, 0.85, 0.72, 0.85],
    ]) {
      const crown = new THREE.Mesh(distCrownGeo, leafMat);
      crown.position.set(tx + ox * sc, oy * sc, tz + oz * sc);
      crown.scale.set(rx * sc, ry * sc, rz * sc);
      host.scene.add(crown);
    }
  });
  const distantHouses: [number, number, number, number][] = [
    [-28, -22, 6.2, 4.4], [-14, -24, 7.0, 4.8], [6, -25, 6.8, 4.6], [26, -23, 6.4, 4.5],
    [-34, -14, 5.8, 4.2], [43.5, -14, 6.2, 4.4],
  ];
  for (const [hx, hz, hw, hd] of distantHouses) {
    host.addBox(hw, 3.2, hd, hx, 1.6, hz, distWallMat, host.scene, false, false);
    const hr = new THREE.Mesh(new THREE.ConeGeometry(Math.max(hw, hd) * 0.72, 2.2, 4), distRoofMat);
    hr.rotation.y = Math.PI / 4;
    hr.position.set(hx, 4.2, hz);
    host.scene.add(hr);
  }
}

function buildRoadAndSidewalks(host: EnvironmentBuilderHost): void {
  // Natural warm stone/paving courtyard (grounded outdoor tone — no bleached pastel glare!)
  host.yardFloorMat = host.mat(0xffffff, 0.72, makeWarmFloorTexture('#cbb8a2', '#bfa991', '#9a8672', 7, 3));
  const yardFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(15.6, 7.2),
    host.yardFloorMat
  );
  yardFloor.rotation.x = -Math.PI / 2;
  yardFloor.position.set(0, 0.012, 2.3);
  yardFloor.receiveShadow = true;
  host.scene.add(yardFloor);

  // Realistic 1024px HD Indonesian pebbled asphalt road with dedicated 512px crushed-stone bump map
  host.roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: makeAsphaltTexture(20, 2, true),
    bumpMap: makeAsphaltBumpTexture(20, 2),
    bumpScale: 0.22,
    roughness: 0.92,
    metalness: 0.03,
  });
  // Crisp square-aspect gravel asphalt material specifically scaled for 14.75m x 7m highway_road.glb tiles
  host.roadTileMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: makeAsphaltTexture(4, 2, false),
    bumpMap: makeAsphaltBumpTexture(4, 2),
    bumpScale: 0.24,
    roughness: 0.92,
    metalness: 0.03,
  });
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 8.6),
    host.roadMat
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.004, 11.2);
  road.receiveShadow = true;
  host.scene.add(road);

  host.rainWetness.build(host.scene);

  // Road center line + Zebra Cross right in front of the kos gate!
  const stripeMat = host.mat(0xf5efe6, 0.85);
  for (let x = -60; x <= 60; x += 4.5) {
    if (Math.abs(x) < 3.5) continue;
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.2), stripeMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(x, 0.025, 11.2);
    host.scene.add(stripe);
  }
  // Zebra cross bars
  for (let z = 8.2; z <= 14.3; z += 1.0) {
    const zbar = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.46), stripeMat);
    zbar.rotation.x = -Math.PI / 2;
    zbar.position.set(0, 0.026, z);
    host.scene.add(zbar);
  }

  // Warm sidewalks of EQUAL width on both sides (3m each, wide enough that no grey
  // verge strips show): Kos side z = 4.72..7.72, across the street z = 14.72..17.72.
  // The road itself stays a full 7m between the curbs (7.72..14.72).
  host.addBox(160, 0.12, 3.0, 0, 0.06, 6.22, host.mat(0xdfbfa5, 0.86), host.scene, false, true);
  host.addBox(160, 0.12, 3.0, 0, 0.06, 16.22, host.mat(0xdfbfa5, 0.86), host.scene, false, true);

  // Iconic Indonesian Black-and-White painted curbs on BOTH sides of the road (Kanstin Hitam-Putih!)
  const curbBlack = host.mat(0x27272a, 0.8);
  const curbWhite = host.mat(0xf8fafc, 0.8);
  for (let i = -46; i <= 46; i++) {
    host.addBox(
      0.95,
      0.18,
      0.24,
      i * 0.96,
      0.09,
      7.72,
      i % 2 === 0 ? curbBlack : curbWhite,
      host.scene,
      true,
      true
    );
    host.addBox(
      0.95,
      0.18,
      0.24,
      i * 0.96,
      0.09,
      14.72,
      i % 2 === 0 ? curbBlack : curbWhite,
      host.scene,
      true,
      true
    );
  }
}

function buildStreetBarriersAndPortal(host: EnvironmentBuilderHost): void {
  // Visual boundary barriers at the left & right ends of the playable street (player stops here, NPCs & traffic pass freely!)
  const barrierPostMat = host.mat(0x334155, 0.72);
  const barrierStripeMat = host.mat(0xf59e0b, 0.55);
  const barrierWhiteMat = host.mat(0xf8fafc, 0.6);
  for (const bx of [-33.5, 35.5]) {
    const bg = new THREE.Group();
    bg.position.set(bx, 0, 0);
    // Kos-side sidewalk barrier (z = 4.72..7.72) & across-street sidewalk barrier (z = 14.72..17.72)
    for (const [z1, z2] of [
      [4.85, 7.65],
      [14.85, 17.6],
    ] as const) {
      const len = z2 - z1;
      const cz = (z1 + z2) / 2;
      host.addBox(0.14, 1.05, 0.14, 0, 0.52, z1, barrierPostMat, bg, false, false);
      host.addBox(0.14, 1.05, 0.14, 0, 0.52, z2, barrierPostMat, bg, false, false);
      host.addBox(0.1, 0.12, len, 0, 0.82, cz, barrierStripeMat, bg, false, false);
      host.addBox(0.1, 0.12, len, 0, 0.48, cz, barrierWhiteMat, bg, false, false);
    }
    // Overhead neighborhood portal gate pillars & top beam across the road (visual landmark — traffic & NPCs pass underneath!)
    host.addBox(0.24, 3.6, 0.24, 0, 1.8, 7.75, barrierPostMat, bg, false, false);
    host.addBox(0.24, 3.6, 0.24, 0, 1.8, 14.68, barrierPostMat, bg, false, false);
    host.addBox(0.22, 0.24, 7.2, 0, 3.55, 11.22, barrierStripeMat, bg, false, false);
    host.scene.add(bg);
  }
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
  const futureLotPostMat = host.mat(0x78350f, 0.82);
  const futureLotRailMat = host.mat(0xa16207, 0.8);
  const futureLotSignMat = new THREE.MeshStandardMaterial({ map: futureSaleSignTex, roughness: 0.55 });
  const futureLotBackMat = host.mat(0x64748b, 0.78);
  let futureLotIdx = 0;
  for (const lot of [
    { cx: -23.9, cz: -2.56, w: 10.6, d: 14.32, signX: -23.9, signZ: 3.74, rotY: 0.12, faceNegZ: false },
    { cx: -13.3, cz: -2.56, w: 10.6, d: 14.32, signX: -13.3, signZ: 3.74, rotY: 0.12, faceNegZ: false },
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
    // Lot whose east edge meets the kos west fence (x=-8): skip its east rail — the kos
    // fence already forms that boundary, otherwise two fences overlap on the same line.
    const skipEastFence = maxX >= -8.05;
    if (!skipEastFence) {
      host.addBox(0.08, 0.08, lot.d, maxX, 0.78, lot.cz, futureLotRailMat, lotGroup, false, false);
    }
    for (let px = minX; px <= maxX + 0.01; px += lot.w / 4) {
      host.addBox(0.14, 1.05, 0.14, px, 0.52, maxZ, futureLotPostMat, lotGroup, false, false);
      host.addBox(0.14, 1.05, 0.14, px, 0.52, minZ, futureLotPostMat, lotGroup, false, false);
    }
    for (let pz = minZ + 3.35; pz < maxZ - 0.5; pz += 3.35) {
      host.addBox(0.14, 1.05, 0.14, minX, 0.52, pz, futureLotPostMat, lotGroup, false, false);
      if (!skipEastFence) {
        host.addBox(0.14, 1.05, 0.14, maxX, 0.52, pz, futureLotPostMat, lotGroup, false, false);
      }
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
    // Perimeter fence colliders: solid wood you stop AT, not through.
    host.colliders.push({ minX, maxX, minZ: frontZ - 0.09, maxZ: frontZ + 0.09, floor: 1 });
    host.colliders.push({ minX, maxX, minZ: backZ - 0.09, maxZ: backZ + 0.09, floor: 1 });
    host.colliders.push({ minX: minX - 0.09, maxX: minX + 0.09, minZ, maxZ, floor: 1 });
    if (!skipEastFence) {
      host.colliders.push({ minX: maxX - 0.09, maxX: maxX + 0.09, minZ, maxZ, floor: 1 });
    }
    host.scene.add(lotGroup);
    if (futureLotIdx === 3) {
      host.laundryExpansionLotGroup = lotGroup;
    }
  }
}

function buildNeighborHouses(host: EnvironmentBuilderHost, houseConfigs: { x: number; z: number; w: number; h: number; d: number; wall: number; roof: number; faceRoad: boolean }[], roofTex: ReturnType<typeof makeRoofTexture>): void {
  const hWoodMat = host.mat(0x7c2d12, 0.72);
  const hFrameMat = host.mat(0xf8fafc, 0.65);
  const hGlassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.14, metalness: 0.35 });
  const hPlinthMat = host.mat(0x64748b, 0.85);
  const hTileMat = host.mat(0xe2e8f0, 0.78);
  const hCanopyMat = host.mat(0x334155, 0.6);
  const hLampMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.75 });
  const hFenceMat = host.mat(0xf1f5f9, 0.8);

  for (const h of houseConfigs) {
    const g = new THREE.Group();
    g.position.set(h.x, 0, h.z);
    // Across-the-street houses rotate 180° so their front porch, door, & windows face the road (-Z)!
    if (h.faceRoad) g.rotation.y = Math.PI;

    const frontZ = h.d / 2;
    // Stone foundation plinth + main house body + white fascia trim
    host.addBox(h.w + 0.2, 0.3, h.d + 0.2, 0, 0.15, 0, hPlinthMat, g);
    host.addBox(h.w, h.h, h.d, 0, h.h / 2 + 0.12, 0, host.mat(h.wall, 0.84), g);
    host.addBox(h.w + 0.45, 0.16, h.d + 0.45, 0, h.h + 0.16, 0, hFrameMat, g);

    // Pitched tiled roof with overhanging eaves
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(h.w, h.d) * 0.8, 2.25, 4),
      host.mat(h.roof, 0.76, roofTex)
    );
    roof.position.y = h.h + 1.25;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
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

    // Wooden front door with white frame, brass handle, & warm porch lamp above
    host.addBox(1.12, 2.22, 0.09, -0.35, 1.32, frontZ + 0.03, hFrameMat, g);
    host.addBox(0.96, 2.1, 0.11, -0.35, 1.28, frontZ + 0.05, hWoodMat, g);
    host.addBox(0.06, 0.16, 0.05, 0.02, 1.24, frontZ + 0.12, host.mat(0xfbbf24, 0.35), g);
    const porchLamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), hLampMat);
    porchLamp.position.set(-0.35, 2.56, frontZ + 0.16);
    g.add(porchLamp);

    // 2 Front framed glass windows (left & right of door) with sills & cross-bars
    for (const wx of [-h.w * 0.32, h.w * 0.22]) {
      host.addBox(1.26, 1.28, 0.09, wx, 1.65, frontZ + 0.03, hFrameMat, g);
      host.addBox(1.1, 1.12, 0.06, wx, 1.65, frontZ + 0.06, hGlassMat, g);
      host.addBox(0.06, 1.14, 0.08, wx, 1.65, frontZ + 0.07, hFrameMat, g);
      host.addBox(1.14, 0.06, 0.08, wx, 1.65, frontZ + 0.07, hFrameMat, g);
      host.addBox(1.38, 0.08, 0.18, wx, 1.0, frontZ + 0.08, hPlinthMat, g);
    }

    // Side window + wall-mounted AC outdoor unit
    host.addBox(0.09, 1.05, 1.1, h.w / 2 + 0.03, 1.75, 0, hFrameMat, g);
    host.addBox(0.06, 0.9, 0.96, h.w / 2 + 0.06, 1.75, 0, hGlassMat, g);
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

/** Stage 0 — empty sale lot styled EXACTLY like the other expansion lots: wooden
 *  perimeter posts+double rails, bare dirt, and the same elevated TANAH DIJUAL
 *  signboard. The sign is interactable: the land is bought on-site by approaching it. */
function buildEmptyJuraganLot(host: EnvironmentBuilderHost, g: THREE.Group): void {
  const W = 6.6;
  const D = 5.0;
  const frontZ = D / 2;
  const fenceZ = frontZ + 2.05;
  const backZ = -D / 2 - 0.4;
  const postMat = host.mat(0x78350f, 0.82);
  const railMat = host.mat(0xa16207, 0.8);
  host.addBox(W + 0.4, 0.07, D + 2.6, 0, 0.035, 0.6, host.mat(0x8a6f4d, 0.95), g);
  // Perimeter posts + double rails; front has a center gate gap aligned with the path
  const railRun = (cx: number, cz: number, len: number, alongX: boolean) => {
    for (const ry of [0.78, 0.42]) {
      if (alongX) host.addBox(len, 0.08, 0.08, cx, ry, cz, railMat, g, false, false);
      else host.addBox(0.08, 0.08, len, cx, ry, cz, railMat, g, false, false);
    }
  };
  railRun(-(0.95 + (W / 2 - 0.95) / 2), fenceZ, W / 2 - 0.95, true);
  railRun(0.95 + (W / 2 - 0.95) / 2, fenceZ, W / 2 - 0.95, true);
  railRun(0, backZ, W, true);
  railRun(-W / 2, (fenceZ + backZ) / 2, fenceZ - backZ, false);
  railRun(W / 2, (fenceZ + backZ) / 2, fenceZ - backZ, false);
  for (let px = -W / 2; px <= W / 2 + 0.01; px += W / 4) {
    host.addBox(0.14, 1.05, 0.14, px, 0.52, fenceZ, postMat, g, false, false);
    host.addBox(0.14, 1.05, 0.14, px, 0.52, backZ, postMat, g, false, false);
  }
  for (const side of [-1, 1]) {
    for (let pz = backZ + 1.6; pz < fenceZ - 0.4; pz += 1.7) {
      host.addBox(0.14, 1.05, 0.14, side * (W / 2), 0.52, pz, postMat, g, false, false);
    }
    host.addBox(0.28, 1.08, 0.28, side * 0.95, 0.54, fenceZ, postMat, g, false, false);
  }
  // Elevated TANAH DIJUAL signboard (same style as the expansion lots), posts BEHIND the board
  const signTex = makeCanvasTexture(360, 200, (ctx, w, h) => {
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
    ctx.fillText('LAHAN JURAGAN', w / 2, 122);
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Beli di sini Rp2jt', w / 2, 160);
  });
  const signPivot = new THREE.Group();
  signPivot.position.set(0, 0, fenceZ + 0.35);
  host.addBox(0.12, 2.75, 0.12, -0.88, 1.38, -0.1, postMat, signPivot, true, false);
  host.addBox(0.12, 2.75, 0.12, 0.88, 1.38, -0.1, postMat, signPivot, true, false);
  host.addBox(2.35, 1.3, 0.09, 0, 2.28, 0, host.mat(0x64748b, 0.78), signPivot, true, false);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(2.26, 1.22),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 })
  );
  face.position.set(0, 2.28, 0.055);
  signPivot.add(face);
  tagInteractable(signPivot, {
    id: 'juragan_land_sale',
    kind: 'juragan_land_sale',
    label: 'Beli Tanah Seberang di Lokasi (Rp2jt)',
  });
  host.interactables.push(signPivot);
  g.add(signPivot);
  const tuftMat = host.mat(0x5d8a4a, 0.95);
  const tuftSpots: [number, number][] = [[-2.4, 1.2], [2.2, 0.4], [-1.2, -1.6], [2.8, -1.9], [0.6, 2.6], [-2.9, -0.6]];
  for (const [tx, tz] of tuftSpots) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 6), tuftMat);
    tuft.position.set(tx, 0.15, tz);
    g.add(tuft);
  }
}

/** Stage 1 — the simple starter home: one plain floor, faded walls, bare porch, no sign yet. */
function buildSimpleJuraganStage(host: EnvironmentBuilderHost, g: THREE.Group, roofTex: ReturnType<typeof makeRoofTexture>): void {
  // Small starter footprint — the house physically GROWS with each renovation stage.
  const W = 4.6;
  const D = 3.6;
  const frontZ = D / 2;
  const fenceZ = frontZ + 2.05;
  host.addBox(W + 0.2, 0.3, D + 0.2, 0, 0.15, 0, host.mat(0x8a8378, 0.9), g);
  host.addBox(W, 2.4, D, 0, 1.5, 0, host.mat(0xcfc4b2, 0.92), g);
  host.addBox(W + 0.3, 0.14, D + 0.3, 0, 2.77, 0, host.mat(0xd6d3d1, 0.85), g);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(W, D) * 0.8, 1.5, 4), host.mat(0x8a5a3c, 0.9, roofTex));
  roof.name = 'juraganRoof';
  roof.position.y = 3.5;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);
  host.addBox(0.96, 2.1, 0.11, -0.4, 1.35, frontZ + 0.05, host.mat(0x6b4a2f, 0.85), g);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x9db8c4, roughness: 0.3, metalness: 0.1 });
  host.addBox(1.1, 1.12, 0.06, 1.35, 1.55, frontZ + 0.04, glassMat, g);
  host.addBox(W * 0.9, 0.2, 1.3, 0, 0.1, frontZ + 0.65, host.mat(0xcac2b4, 0.92), g);
  const fenceMat = host.mat(0xd8d2c4, 0.9);
  host.addBox(W * 0.34, 0.75, 0.16, -W * 0.33, 0.38, fenceZ, fenceMat, g);
  host.addBox(W * 0.34, 0.75, 0.16, W * 0.33, 0.38, fenceZ, fenceMat, g);
}

/** Stage 1 — tidied-up home: brighter walls, canopy porch with lamp, sign, stone path, small flower bed. */
function buildUpgradedJuraganStage(host: EnvironmentBuilderHost, g: THREE.Group, roofTex: ReturnType<typeof makeRoofTexture>): void {
  const W = 5.8;
  const D = 4.4;
  const frontZ = D / 2;
  const fenceZ = frontZ + 2.05;
  const trimMat = host.mat(0xf8fafc, 0.65);
  const woodMat = host.mat(0x7c2d12, 0.72);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.14, metalness: 0.35 });
  const plinthMat = host.mat(0x64748b, 0.85);
  host.addBox(W + 0.2, 0.3, D + 0.2, 0, 0.15, 0, plinthMat, g);
  host.addBox(W, 2.7, D, 0, 1.65, 0, host.mat(0xf6ead8, 0.84), g);
  host.addBox(W + 0.45, 0.16, D + 0.45, 0, 3.08, 0, trimMat, g);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(W, D) * 0.8, 2.0, 4), host.mat(0x9a3412, 0.76, roofTex));
  roof.name = 'juraganRoof';
  roof.position.y = 4.1;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);
  host.addBox(1.12, 2.22, 0.09, -0.4, 1.41, frontZ + 0.03, trimMat, g);
  host.addBox(0.96, 2.1, 0.11, -0.4, 1.37, frontZ + 0.05, woodMat, g);
  for (const wx of [-2.15, 2.05]) {
    host.addBox(1.26, 1.28, 0.09, wx, 1.75, frontZ + 0.03, trimMat, g);
    host.addBox(1.1, 1.12, 0.06, wx, 1.75, frontZ + 0.06, glassMat, g);
  }
  host.addBox(W * 0.92, 0.24, 1.5, 0, 0.12, frontZ + 0.72, host.mat(0xe2e8f0, 0.78), g);
  host.addBox(1.7, 0.12, 0.42, -0.4, 0.06, frontZ + 1.55, plinthMat, g);
  for (const px of [-2.7, 2.7]) host.addBox(0.24, 2.55, 0.24, px, 1.48, frontZ + 1.25, trimMat, g);
  const canopy = host.addBox(W * 0.96, 0.12, 1.7, 0, 2.92, frontZ + 0.82, host.mat(0x92400e, 0.6), g);
  canopy.rotation.x = 0.14;
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.9 })
  );
  lamp.position.set(-0.4, 2.42, frontZ + 1.25);
  g.add(lamp);
  const stoneMat = host.mat(0xb6b3ad, 0.9);
  for (let i = 0; i < 4; i++) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.07, 10), stoneMat);
    stone.position.set(i % 2 === 0 ? -0.14 : 0.14, 0.035, fenceZ - 0.35 - i * 0.42);
    stone.receiveShadow = true;
    g.add(stone);
  }
  const fenceMat = host.mat(0xf1f5f9, 0.8);
  host.addBox(W * 0.34, 0.82, 0.18, -W * 0.33, 0.41, fenceZ, fenceMat, g);
  host.addBox(W * 0.34, 0.82, 0.18, W * 0.33, 0.41, fenceZ, fenceMat, g);
  host.addBox(0.28, 1.08, 0.28, -0.95, 0.54, fenceZ, plinthMat, g);
  host.addBox(0.28, 1.08, 0.28, 0.95, 0.54, fenceZ, plinthMat, g);
  const signTex = makeCanvasTexture(512, 128, (ctx, w, hh) => {
    ctx.fillStyle = '#9a3412';
    ctx.fillRect(0, 0, w, hh);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, hh - 12);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RUMAH JURAGAN', w / 2, 58);
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('Juragan Kos', w / 2, 102);
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 0.08), [
    host.mat(0x9a3412, 0.6),
    host.mat(0x9a3412, 0.6),
    host.mat(0x9a3412, 0.6),
    host.mat(0x9a3412, 0.6),
    new THREE.MeshBasicMaterial({ map: signTex }),
    new THREE.MeshBasicMaterial({ map: signTex }),
  ]);
  sign.position.set(0, 1.52, fenceZ + 0.06);
  sign.castShadow = true;
  g.add(sign);
}

/** The Juragan's own home across the street (middle lot x=-1.5, z=22.9), largest stage:
 *  one-floor premium build — stone trim, wall lamps, porch swing, flower beds, stone path,
 *  hedge-separated lot and its "RUMAH JURAGAN" sign. The house GROWS each stage
 *  (4.6×3.6 simple -> 5.8×4.4 upgraded -> 7.8×5.8 premium), never upward. */
function buildJuraganHome(host: EnvironmentBuilderHost, roofTex: ReturnType<typeof makeRoofTexture>): void {
  const W = 7.8;
  const D = 5.8;
  const frontZ = D / 2;
  const fenceZ = frontZ + 2.05;
  const wallMat = host.mat(0xf6ead8, 0.84);
  const trimMat = host.mat(0xf8fafc, 0.65);
  const woodMat = host.mat(0x7c2d12, 0.72);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.14, metalness: 0.35 });
  const plinthMat = host.mat(0x64748b, 0.85);
  const tileMat = host.mat(0xe2e8f0, 0.78);
  const canopyMat = host.mat(0x92400e, 0.6);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.1 });

  // Three progressive builds on the same lot (simple -> upgraded -> luxury); KosWorld
  // toggles visibility by player progress. Stage 2 (existing full build) is `g` below.
  const makeStage = (stage: number): THREE.Group => {
    const gr = new THREE.Group();
    gr.position.set(-1.5, 0, 22.9);
    gr.rotation.y = Math.PI; // front porch faces the road (-Z world)
    gr.visible = stage === 0;
    host.scene.add(gr);
    host.registerJuraganHomeStage?.(stage, gr);
    return gr;
  };
  buildEmptyJuraganLot(host, makeStage(0));
  buildSimpleJuraganStage(host, makeStage(1), roofTex);
  buildUpgradedJuraganStage(host, makeStage(2), roofTex);
  const g = makeStage(3);

  // Foundation + ONE floor only (the Juragan home never grows upward — renovations are
  // finishes/interior quality, expressed here as premium facade + porch details)
  host.addBox(W + 0.2, 0.3, D + 0.2, 0, 0.15, 0, plinthMat, g);
  host.addBox(W, 2.7, D, 0, 1.65, 0, wallMat, g);
  host.addBox(W + 0.45, 0.16, D + 0.45, 0, 3.08, 0, trimMat, g);
  // Stone trim band across the front facade (premium finish)
  host.addBox(W * 0.98, 0.34, 0.08, 0, 2.62, frontZ + 0.02, host.mat(0xb6b3ad, 0.85), g);

  // Pitched roof + chimney (sits directly on the single floor's fascia)
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(W, D) * 0.8, 2.2, 4), host.mat(0x9a3412, 0.76, roofTex));
  roof.name = 'juraganRoof';
  roof.position.set(0, 4.16, 0);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);
  host.addBox(0.5, 1.1, 0.5, 1.7, 4.0, -1.1, plinthMat, g);

  // Front door + ground-floor windows
  host.addBox(1.12, 2.22, 0.09, -0.4, 1.41, frontZ + 0.03, trimMat, g);
  host.addBox(0.96, 2.1, 0.11, -0.4, 1.37, frontZ + 0.05, woodMat, g);
  host.addBox(0.06, 0.16, 0.05, 0.02, 1.33, frontZ + 0.12, host.mat(0xfbbf24, 0.35), g);
  for (const wx of [-2.15, 2.05]) {
    host.addBox(1.26, 1.28, 0.09, wx, 1.75, frontZ + 0.03, trimMat, g);
    host.addBox(1.1, 1.12, 0.06, wx, 1.75, frontZ + 0.06, glassMat, g);
    host.addBox(0.06, 1.14, 0.08, wx, 1.75, frontZ + 0.07, trimMat, g);
    host.addBox(1.14, 0.06, 0.08, wx, 1.75, frontZ + 0.07, trimMat, g);
  }

  // Premium one-floor details: twin wall lamps flanking the door + potted plants on the porch
  for (const lx of [-1.15, 0.35]) {
    const wallLamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), lampMat);
    wallLamp.position.set(lx, 2.3, frontZ + 0.14);
    g.add(wallLamp);
  }
  for (const px of [-1.2, 0.4]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.26, 10), host.mat(0xb45309, 0.78));
    pot.position.set(px, 0.37, frontZ + 0.85);
    pot.castShadow = true;
    g.add(pot);
    const plant = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), host.mat(0x22c55e, 0.75));
    plant.position.set(px, 0.62, frontZ + 0.85);
    plant.castShadow = true;
    g.add(plant);
  }

  // Porch: tiled floor, step, pillars, sloped canopy, hanging lamp, swing bench
  host.addBox(W * 0.92, 0.24, 1.5, 0, 0.12, frontZ + 0.72, tileMat, g);
  host.addBox(1.7, 0.12, 0.42, -0.4, 0.06, frontZ + 1.55, plinthMat, g);
  for (const px of [-2.7, 2.7]) {
    host.addBox(0.24, 2.55, 0.24, px, 1.48, frontZ + 1.25, trimMat, g);
    host.addBox(0.3, 0.32, 0.3, px, 0.36, frontZ + 1.25, plinthMat, g);
  }
  const canopy = host.addBox(W * 0.96, 0.12, 1.7, 0, 2.92, frontZ + 0.82, canopyMat, g);
  canopy.rotation.x = 0.14;
  const hangLamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), lampMat);
  hangLamp.position.set(-0.4, 2.42, frontZ + 1.25);
  g.add(hangLamp);
  const swingSeat = host.addBox(1.55, 0.08, 0.45, 1.95, 0.62, frontZ + 0.85, woodMat, g);
  swingSeat.rotation.x = 0.04;
  const swingBack = host.addBox(1.55, 0.5, 0.07, 1.95, 0.95, frontZ + 0.62, woodMat, g);
  swingBack.rotation.x = -0.18;
  for (const cx of [1.3, 2.6]) {
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.0, 6), plinthMat);
    chain.position.set(cx, 1.85, frontZ + 0.95);
    chain.rotation.x = 0.1;
    g.add(chain);
  }

  // Flower beds flanking the porch + stepping-stone path from the gate
  const soilMat = host.mat(0x5b4632, 0.95);
  const flowerMats = [host.mat(0xec4899, 0.7), host.mat(0xfacc15, 0.7), host.mat(0xf8fafc, 0.7), host.mat(0xf97316, 0.7)];
  for (const side of [-1, 1]) {
    host.addBox(2.3, 0.16, 0.42, side * 2.05, 0.08, frontZ + 1.62, soilMat, g);
    for (let i = 0; i < 6; i++) {
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), flowerMats[(i + (side > 0 ? 1 : 0)) % flowerMats.length]);
      flower.position.set(side * 2.05 - 0.95 + i * 0.38, 0.24, frontZ + 1.62);
      g.add(flower);
    }
  }
  const stoneMat = host.mat(0xb6b3ad, 0.9);
  for (let i = 0; i < 5; i++) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.07, 10), stoneMat);
    stone.position.set(i % 2 === 0 ? -0.14 : 0.14, 0.035, fenceZ - 0.35 - i * 0.42);
    stone.receiveShadow = true;
    g.add(stone);
  }

  // Front fence with gate gap + "RUMAH JURAGAN" sign over the gate
  const fenceMat = host.mat(0xf1f5f9, 0.8);
  host.addBox(W * 0.34, 0.82, 0.18, -W * 0.33, 0.41, fenceZ, fenceMat, g);
  host.addBox(W * 0.34, 0.82, 0.18, W * 0.33, 0.41, fenceZ, fenceMat, g);
  host.addBox(0.28, 1.08, 0.28, -0.95, 0.54, fenceZ, plinthMat, g);
  host.addBox(0.28, 1.08, 0.28, 0.95, 0.54, fenceZ, plinthMat, g);
  const signTex = makeCanvasTexture(512, 128, (ctx, w, hh) => {
    ctx.fillStyle = '#9a3412';
    ctx.fillRect(0, 0, w, hh);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, hh - 12);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RUMAH JURAGAN', w / 2, 58);
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('Juragan Kos', w / 2, 102);
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 0.08), [
    host.mat(0x9a3412, 0.6),
    host.mat(0x9a3412, 0.6),
    host.mat(0x9a3412, 0.6),
    host.mat(0x9a3412, 0.6),
    new THREE.MeshBasicMaterial({ map: signTex }),
    new THREE.MeshBasicMaterial({ map: signTex }),
  ]);
  sign.position.set(0, 1.52, fenceZ + 0.06);
  sign.castShadow = true;
  g.add(sign);

  // Hedge rows separating this lot from the neighbor houses on both sides
  const hedgeMat = host.mat(0x166534, 0.9);
  const hedgeLen = fenceZ + D / 2;
  const hedgeCenterZ = (fenceZ - D / 2) / 2;
  for (const side of [-1, 1]) {
    host.addBox(0.35, 0.85, hedgeLen, side * (W / 2 + 0.85), 0.42, hedgeCenterZ, hedgeMat, g);
  }

  // Solid collider footprint (mutated per stage by KosWorld: tiny on the empty lot,
  // full house footprint once built). Fallback: push statically when no registry host.
  const lotBox: AABB = {
    minX: -1.5 - W / 2 - 0.18,
    maxX: -1.5 + W / 2 + 0.18,
    minZ: 22.9 - D / 2 - 2.22,
    maxZ: 22.9 + D / 2 + 0.18,
    floor: 1,
  };
  if (host.registerJuraganLotCollider) host.registerJuraganLotCollider(lotBox);
  else host.colliders.push(lotBox);
}

function buildPerimeterTreesAndLamp(host: EnvironmentBuilderHost): void {
  // Lush tropical trees around perimeter (kept completely clear of Blok A, Blok B, & both empty expansion lots!)
  const treeCoords = [
    [-22.2, 2.6], [-22.5, -7.8], [-15.0, -14.8],
    [35.6, 2.6], [35.8, -7.8], [28.4, -14.8],
    [-5.5, -16.2], [2.0, -16.5], [14.5, -17.2],
    [-7.0, 19.3], [17.2, 20.5],
  ];
  for (const [tx, tz] of treeCoords) {
    host.addFluffyTree(tx, tz, 0.95 + Math.random() * 0.35);
  }

  // Street lamp post — set back at the inner edge of the widened sidewalk (just behind
  // the fence line) with its arm reaching over the road; solid collider like the PLN poles.
  const poleMat = host.mat(0x334155, 0.55);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.6, 14), poleMat);
  pole.position.set(-7.2, 2.3, 4.95);
  pole.castShadow = true;
  host.scene.add(pole);
  host.colliders.push({ minX: -7.38, maxX: -7.02, minZ: 4.77, maxZ: 5.13, floor: 1 });
  host.addBox(0.1, 0.1, 2.3, -7.2, 4.55, 6.1, poleMat);
  const lampGlobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 16, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    })
  );
  lampGlobe.position.set(-7.2, 4.42, 7.2);
  host.scene.add(lampGlobe);
}

