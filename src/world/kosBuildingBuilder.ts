import * as THREE from 'three';
import type { NightLampHalos } from './nightLampHalos';
import { makeBadgeSprite, tagInteractable } from './kosUtils';
import { addRoofAccentTiles, type RoofAccentTiles } from './roofAccentTiles';
import { buildRoofRunoffStreams, type RoofRunoffRefs } from './roofRunoff';
import { buildRoofEdgeLights, type RoofEdgeLightRefs } from './roofEdgeLights';
import {
  getKosRoofTexture,
  getKosWallTexture,
  makeWarmFloorTexture,
  makeWoodTexture,
} from './stylized';
import { FLOOR2_Y, type AABB } from './KosWorld';

export interface KosBuildingHost {
  readonly scene: THREE.Scene;
  readonly isMobileGpu: boolean;
  readonly colliders: AABB[];
  readonly interactables: THREE.Object3D[];
  readonly porchBulbMats: THREE.MeshStandardMaterial[];
  readonly porchLights: THREE.PointLight[];
  readonly nightLampHalos: NightLampHalos;
  readonly floor1BasePillars: THREE.Group;
  acModelGroups: THREE.Group[];
  basinModelGroups: THREE.Group[];
  chairModelGroups: THREE.Group[];
  starterWallMat: THREE.Material | null;
  starterVerandaMat: THREE.Material | null;
  starterRoofMat: THREE.Material | null;
  starterRibMat: THREE.MeshStandardMaterial | null;
  starterRidgeMat: THREE.MeshStandardMaterial | null;
  roofAccentTiles: RoofAccentTiles | null;
  starterGutterMat: THREE.MeshStandardMaterial | null;
  starterFasciaMat: THREE.MeshStandardMaterial | null;
  roofRunoffStreams: RoofRunoffRefs | null;
  roofEdgeLights: RoofEdgeLightRefs | null;
  ceilingMesh: THREE.Mesh;
  roofGroup: THREE.Group;
  wifiLedMat: THREE.MeshStandardMaterial;
  wifiAlertSprite: THREE.Sprite;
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
    cast?: boolean,
    receive?: boolean
  ): THREE.Mesh;
  buildStarterKumuhDetails(): void;
  buildRoomFrontAndInterior(
    cx: number,
    idx: number,
    roomNum: number,
    wallCream: THREE.Material,
    woodMat: THREE.Material,
    darkWoodMat: THREE.Material
  ): void;
  buildLuxuryAndExpansionUpgrades(
    wallCream: THREE.Material,
    woodMat: THREE.Material,
    darkWoodMat: THREE.Material,
    roofTileMat: THREE.Material
  ): void;
}

/** Membangun struktur bangunan utama Blok A (lantai, dinding, atap genteng, teras, lampu, WiFi, 3 kamar awal). */
export function buildKosBuildingMesh(host: KosBuildingHost): void {
  host.acModelGroups = [];
  host.basinModelGroups = [];
  host.chairModelGroups = [];
  const wallCream = host.mat(0xffffff, 0.84, getKosWallTexture('klasik'), true);
  host.starterWallMat = wallCream;
  const woodMat = host.mat(0xffffff, 0.74, makeWoodTexture('#8f5428', '#6b3b18'));
  const darkWoodMat = host.mat(0xffffff, 0.76, makeWoodTexture('#5e3418', '#42220d'));
  const innerFloorMat = host.mat(
    0xffffff,
    0.74,
    makeWarmFloorTexture('#f6e2cb', '#efd7bc', '#d9bc9c', 9, 3)
  );
  const verandaTileMat = host.mat(
    0xffffff,
    0.74,
    makeWarmFloorTexture('#f3d4b8', '#ecc8a7', '#d4ad8c', 9, 2),
    true
  );
  host.starterVerandaMat = verandaTileMat;
  const roofTileMat = host.mat(0xffffff, 0.72, getKosRoofTexture('klasik'), true);
  host.starterRoofMat = roofTileMat;

  buildKosBaseStructure(host, wallCream, innerFloorMat, verandaTileMat);
  buildKosRoof(host, wallCream, woodMat, darkWoodMat, roofTileMat);
  buildKosVeranda(host, wallCream, woodMat, darkWoodMat, roofTileMat);
  buildKosFacadeDetails(host, darkWoodMat);
  buildStarterRoomsAndWifi(host, wallCream, woodMat, darkWoodMat, roofTileMat);
  // Build luxury & expansion groups (hidden until purchased so kos starts humble!)
  host.buildLuxuryAndExpansionUpgrades(wallCream, woodMat, darkWoodMat, roofTileMat);
}

function buildKosBaseStructure(host: KosBuildingHost, wallCream: THREE.Material, innerFloorMat: THREE.Material, verandaTileMat: THREE.Material): void {
  // Base floor slab + warm veranda
  host.addBox(12.6, 0.16, 4.2, 0, 0.08, -5.5, innerFloorMat, host.scene, false, true);
  host.addBox(13.0, 0.14, 2.4, 0, 0.07, -2.3, verandaTileMat, host.scene, false, true);

  // Side & divider walls
  host.addBox(0.22, 3.2, 7.25, -6.0, 1.68, -7.08, wallCream);
  host.addBox(0.22, 3.2, 7.25, 6.0, 1.68, -7.08, wallCream);
  host.addBox(12.22, 3.2, 0.18, 0, 1.68, -10.68, wallCream);
  for (const wx of [-6.0, -2.0, 2.0, 6.0]) {
    if (wx === -2.0 || wx === 2.0) {
      host.addBox(0.22, 3.2, 4.1, wx, 1.68, -5.5, wallCream);
    }
    host.colliders.push({ minX: wx - 0.22, maxX: wx + 0.22, minZ: -7.6, maxZ: -3.4 });
  }

  // Ceiling (hides automatically when player enters a room in isometric view!)
  host.ceilingMesh = host.addBox(
    12.6,
    0.16,
    4.2,
    0,
    FLOOR2_Y,
    -5.5,
    host.mat(0xfdf5e8),
    host.scene,
    false,
    false
  );
}

function buildKosRoof(host: KosBuildingHost, wallCream: THREE.Material, woodMat: THREE.Material, darkWoodMat: THREE.Material, roofTileMat: THREE.Material): void {
  // Rich 3D Scalloped Terracotta Roof (Warung Life signature genteng!)
  host.roofGroup = new THREE.Group();
  const roofBack = new THREE.Mesh(new THREE.BoxGeometry(13.78, 0.18, 6.9), roofTileMat);
  roofBack.position.set(0, 3.98, -7.65);
  roofBack.rotation.x = -0.22;
  roofBack.castShadow = true;
  host.roofGroup.add(roofBack);

  const roofFront = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.2, 4.65), roofTileMat);
  roofFront.position.set(0, 3.92, -2.55);
  roofFront.rotation.x = 0.34;
  roofFront.castShadow = true;
  host.roofGroup.add(roofFront);

  // Sculpted 3D clay rib columns on front roof slope — InstancedMesh cuts 25 draw calls to 1!
  const ribMat = host.mat(0xd45a2c, 0.72, undefined, true);
  host.starterRibMat = ribMat;
  const ribGeo = new THREE.CylinderGeometry(0.08, 0.095, 4.65, 8);
  const ribXs: number[] = [];
  for (let rx = -6.6; rx <= 6.6; rx += 0.55) ribXs.push(rx);
  const ribInst = new THREE.InstancedMesh(ribGeo, ribMat, ribXs.length);
  ribInst.name = 'kos-roof-ribs-instanced';
  ribInst.castShadow = true;
  ribInst.userData.noOcclusion = true;
  const ribDummy = new THREE.Object3D();
  for (let i = 0; i < ribXs.length; i++) {
    ribDummy.position.set(ribXs[i], 4.0, -2.55);
    ribDummy.rotation.set(Math.PI / 2 + 0.34, 0, 0);
    ribDummy.updateMatrix();
    ribInst.setMatrixAt(i, ribDummy.matrix);
  }
  ribInst.instanceMatrix.needsUpdate = true;
  host.roofGroup.add(ribInst);

  // Theme-tinted segmented ridge caps share one instance geometry and material.
  const ridgeMat = host.mat(0x9e3514, undefined, undefined, true);
  host.starterRidgeMat = ridgeMat;

  // Solid triangular gable end walls (dinding gunungan segitiga) on left & right
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-10.68, 3.16);
  gableShape.lineTo(-4.45, 4.68);
  gableShape.lineTo(-1.22, 3.16);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.24, bevelEnabled: false });
  gableGeo.rotateY(-Math.PI / 2);
  for (const gx of [-5.88, 6.12]) {
    const gableMesh = new THREE.Mesh(gableGeo, wallCream);
    gableMesh.position.set(gx, 0, 0);
    gableMesh.castShadow = true;
    gableMesh.receiveShadow = true;
    host.roofGroup.add(gableMesh);
    // Kisi ventilasi segitiga di dinding gunungan samping khas kos Indonesia
    const louverX = gx < 0 ? gx - 0.14 : gx + 0.04;
    for (let vy = 0; vy < 4; vy++) {
      host.addBox(0.05, 0.075, 1.1 - vy * 0.22, louverX, 3.48 + vy * 0.15, -4.45, darkWoodMat, host.roofGroup, false, false);
    }
  }
  // Front & rear top fascia beams bridging ceiling to roof eaves seamlessly
  host.addBox(12.24, 0.22, 0.2, 0, 3.22, -1.25, wallCream, host.roofGroup);
  host.addBox(12.24, 0.22, 0.2, 0, 3.22, -10.65, wallCream, host.roofGroup);

  // Realistic Indonesian roof eaves: dark wood fascia board (lisplang) + metal rainwater gutter (talang) + corner downspouts!
  const lisplangMat = host.mat(0x451a03, 0.78, undefined, true);
  host.starterFasciaMat = lisplangMat;
  host.roofAccentTiles = addRoofAccentTiles(host.roofGroup, ridgeMat, lisplangMat);
  const gutterMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.45 });
  host.starterGutterMat = gutterMat;
  host.addBox(13.9, 0.2, 0.08, 0, 3.16, -0.34, lisplangMat, host.roofGroup);
  host.addBox(13.9, 0.05, 0.14, 0, 3.07, -0.34, lisplangMat, host.roofGroup);
  host.addBox(13.9, 0.2, 0.08, 0, 3.22, -11.03, lisplangMat, host.roofGroup);
  host.addBox(13.9, 0.05, 0.14, 0, 3.13, -11.03, lisplangMat, host.roofGroup);
  const gutterPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 13.95, 10, 1, false, 0, Math.PI),
    gutterMat
  );
  gutterPipe.rotation.z = Math.PI / 2;
  gutterPipe.rotation.x = Math.PI;
  gutterPipe.position.set(0, 3.11, -0.26);
  host.roofGroup.add(gutterPipe);
  const downspoutGeo = new THREE.CylinderGeometry(0.048, 0.048, 3.1, 10);
  const elbowGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.92, 8);
  for (const dx of [-6.08, 6.08]) {
    const downspout = new THREE.Mesh(downspoutGeo, gutterMat);
    downspout.position.set(dx, 1.55, -1.16);
    downspout.castShadow = true;
    host.roofGroup.add(downspout);
    const elbow = new THREE.Mesh(elbowGeo, gutterMat);
    elbow.rotation.x = Math.PI / 2;
    elbow.position.set(dx, 3.06, -0.72);
    host.roofGroup.add(elbow);
  }
  // Cucuran air hujan dari tepi atap ke talang tegak (hanya tampil saat hujan).
  host.roofRunoffStreams = buildRoofRunoffStreams(host.roofGroup);
  // Fixture lampu hangat di tepi atap (menyala saat senja/malam & hujan, redup saat siang cerah).
  host.roofEdgeLights = buildRoofEdgeLights(host.roofGroup, host.isMobileGpu);

  host.scene.add(host.roofGroup);
  host.buildStarterKumuhDetails();
}

function buildKosVeranda(host: KosBuildingHost, wallCream: THREE.Material, woodMat: THREE.Material, darkWoodMat: THREE.Material, roofTileMat: THREE.Material): void {
  // Realistic Indonesian veranda pillars: stone plinth base (umpak) + wooden column + capital + overhead beam!
  const umpakMat = host.mat(0x6b7280, 0.88);
  const umpakTrimMat = host.mat(0x4b5563, 0.82);
  host.addBox(12.24, 0.18, 0.22, 0, 3.1, -1.25, darkWoodMat);
  const pillarGeo = new THREE.CylinderGeometry(0.125, 0.14, 2.66, 16);
  for (const px of [-6.0, -2.0, 2.0, 6.0]) {
    host.addBox(0.38, 0.34, 0.38, px, 0.27, -1.25, umpakMat, host.floor1BasePillars);
    host.addBox(0.42, 0.06, 0.42, px, 0.45, -1.25, umpakTrimMat, host.floor1BasePillars);
    const pillar = new THREE.Mesh(pillarGeo, woodMat);
    pillar.position.set(px, 1.78, -1.25);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    host.floor1BasePillars.add(pillar);
    host.addBox(0.34, 0.1, 0.34, px, 3.02, -1.25, darkWoodMat, host.floor1BasePillars);
    host.colliders.push({ minX: px - 0.22, maxX: px + 0.22, minZ: -1.45, maxZ: -1.05 });
  }
  host.scene.add(host.floor1BasePillars);

  // Plafon teras & balok kaso kayu di bawah atap teras Blok A Lt.1 (instanced: 10 meshes -> 1 draw call)
  host.addBox(12.6, 0.08, 2.5, 0, 3.16, -2.35, host.mat(0xede0cc, 0.88), host.scene, false, true);
  const kasoXs: number[] = [];
  for (let kx = -5.4; kx <= 5.4; kx += 1.2) kasoXs.push(kx);
  const kasoInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.09, 2.35), darkWoodMat, kasoXs.length);
  kasoInst.name = 'veranda-rafters-instanced';
  kasoInst.userData.noOcclusion = true;
  const kasoDummy = new THREE.Object3D();
  for (let i = 0; i < kasoXs.length; i++) {
    kasoDummy.position.set(kasoXs[i], 3.11, -2.35);
    kasoDummy.updateMatrix();
    kasoInst.setMatrixAt(i, kasoDummy.matrix);
  }
  kasoInst.instanceMatrix.needsUpdate = true;
  host.scene.add(kasoInst);

  // Realistic hanging veranda lantern lamps (metal shade + warm bulb!)
  const lampMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.38,
    metalness: 0.65,
    side: THREE.DoubleSide,
  });
  const rodGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.32, 8);
  const shadeGeo = new THREE.ConeGeometry(0.22, 0.14, 14, 1, true);
  const lanternGeo = new THREE.SphereGeometry(0.105, 14, 10);
  for (const lx of [-4.0, 0.0, 4.0]) {
    const rod = new THREE.Mesh(rodGeo, lampMetalMat);
    rod.position.set(lx, 3.12, -1.6);
    host.scene.add(rod);
    const shade = new THREE.Mesh(shadeGeo, lampMetalMat);
    shade.position.set(lx, 2.94, -1.6);
    shade.castShadow = true;
    host.scene.add(shade);
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xffb347,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    host.porchBulbMats.push(lanternMat);
    const lantern = new THREE.Mesh(lanternGeo, lanternMat);
    lantern.position.set(lx, 2.86, -1.6);
    host.scene.add(lantern);
    host.nightLampHalos.add(host.scene, lx, 2.84, -1.6, 1.55);

    if (!host.isMobileGpu || lx === 0) {
      const pLight = new THREE.PointLight(0xffb85c, 0.0, host.isMobileGpu ? 20 : 18, 1);
      pLight.position.set(lx, 2.75, -1.6);
      host.scene.add(pLight);
      host.porchLights.push(pLight);
    }
  }
}

/** Detail fasad kos Indonesia: plinth batu bawah dinding, siku kayu tiang teras, lis tepi teras, & kotak sekring PLN utama. */
function buildKosFacadeDetails(host: KosBuildingHost, darkWoodMat: THREE.Material): void {
  const stonePlinthMat = host.mat(0x64748b, 0.88);
  const stepLipMat = host.mat(0x9a8672, 0.78);
  const mcbBoxMat = host.mat(0xcbd5e1, 0.52);
  const mcbPipeMat = host.mat(0x64748b, 0.65);
  const mcbScreenMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x10b981,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });

  // 1. Side exterior wall base plinth (left & right ends of Blok A; front room plinths are built per room in roomInteriorBuilder)
  host.addBox(0.06, 0.28, 7.3, -6.12, 0.14, -7.08, stonePlinthMat, host.scene, false, true);
  host.addBox(0.06, 0.28, 7.3, 6.12, 0.14, -7.08, stonePlinthMat, host.scene, false, true);

  // 2. Veranda front bullnose step trim (visual edge between teras & paving halaman)
  host.addBox(13.06, 0.05, 0.14, 0, 0.13, -1.11, stepLipMat, host.scene, false, true);

  // 3. Diagonal wooden knee-braces (siku penyangga balok) on the 4 veranda pillars
  for (const px of [-6.0, -2.0, 2.0, 6.0]) {
    for (const dir of [-1, 1] as const) {
      if ((px === -6.0 && dir === -1) || (px === 6.0 && dir === 1)) continue;
      const brace = host.addBox(0.38, 0.075, 0.08, px + dir * 0.2, 2.86, -1.25, darkWoodMat, host.floor1BasePillars, false, false);
      brace.rotation.z = dir * 0.72;
    }
  }

  // 4. Main PLN distribution / MCB panel box + vertical PVC conduit pipe on left veranda wall,
  //    tepat di atas pintu Rumah Juragan supaya pintu & papan namanya tidak tertutup.
  host.addBox(0.32, 0.42, 0.12, -5.42, 2.72, -3.36, mcbBoxMat, host.scene, false, true);
  host.addBox(0.18, 0.1, 0.02, -5.42, 2.79, -3.29, mcbScreenMat, host.scene, false, false);
  host.addBox(0.05, 0.22, 0.05, -5.42, 3.04, -3.38, mcbPipeMat, host.scene, false, false);
}

function buildStarterRoomsAndWifi(host: KosBuildingHost, wallCream: THREE.Material, woodMat: THREE.Material, darkWoodMat: THREE.Material, roofTileMat: THREE.Material): void {
  // 3 starter rooms
  [-4.0, 0.0, 4.0].forEach((cx, idx) => {
    host.buildRoomFrontAndInterior(cx, idx, 101 + idx, wallCream, woodMat, darkWoodMat);
  });

  // WiFi Router on veranda wall (ukuran tetap persis 0.42 × 0.14 × 0.22 m, desain dua-warna hitam-putih modern)
  const wifiGroup = new THREE.Group();
  wifiGroup.position.set(-2.0, 2.05, -3.32);
  const routerWhiteMat = host.mat(0xf1f5f9, 0.36);
  const routerDarkMat = host.mat(0x1e293b, 0.34);
  const routerVentMat = host.mat(0x0f172a, 0.72);
  const routerAntMat = host.mat(0x111827, 0.38);

  // Wall bracket + two-tone layered chassis (white base + matte charcoal top deck, total 0.42 × 0.12 × 0.22 m)
  host.addBox(0.32, 0.11, 0.02, 0, -0.005, -0.105, routerVentMat, wifiGroup, false, false);
  host.addBox(0.42, 0.068, 0.22, 0, -0.024, 0, routerWhiteMat, wifiGroup, true, true);
  host.addBox(0.412, 0.048, 0.212, 0, 0.032, 0, routerDarkMat, wifiGroup, true, true);
  host.addBox(0.39, 0.012, 0.19, 0, 0.059, 0, routerVentMat, wifiGroup, false, false);

  // Twin recessed top cooling grilles & front ventilation louvers
  host.addBox(0.11, 0.006, 0.095, -0.095, 0.066, -0.01, routerDarkMat, wifiGroup, false, false);
  host.addBox(0.11, 0.006, 0.095, 0.095, 0.066, -0.01, routerDarkMat, wifiGroup, false, false);
  for (const side of [-1, 1] as const) {
    for (let s = 0; s < 4; s++) {
      host.addBox(0.009, 0.03, 0.008, side * (0.115 + s * 0.02), -0.024, 0.11, routerVentMat, wifiGroup, false, false);
    }
  }

  // Two realistic hinged & tapered dual-band antennas (same height as before)
  const antHingeGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.045, 10);
  const antMastGeo = new THREE.CylinderGeometry(0.01, 0.017, 0.26, 10);
  const antTipGeo = new THREE.SphereGeometry(0.01, 8, 6);
  for (const side of [-1, 1] as const) {
    const antPivot = new THREE.Group();
    antPivot.position.set(side * 0.155, 0.055, -0.045);
    antPivot.rotation.z = -side * 0.07;
    const hinge = new THREE.Mesh(antHingeGeo, routerDarkMat);
    hinge.position.y = 0.015;
    const mast = new THREE.Mesh(antMastGeo, routerAntMat);
    mast.position.y = 0.155;
    const tip = new THREE.Mesh(antTipGeo, routerAntMat);
    tip.position.y = 0.285;
    antPivot.add(hinge, mast, tip);
    wifiGroup.add(antPivot);
  }

  // Front LED status bar (3 micro indicator dots sharing wifiLedMat so all glow green when OK & blink red when broken)
  host.wifiLedMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 0.9,
  });
  const ledDotGeo = new THREE.BoxGeometry(0.022, 0.012, 0.012);
  for (const lx of [-0.048, -0.016, 0.016, 0.048]) {
    const led = new THREE.Mesh(ledDotGeo, host.wifiLedMat);
    led.position.set(lx, 0.03, 0.106);
    wifiGroup.add(led);
  }

  host.wifiAlertSprite = makeBadgeSprite('WiFi!', '#dc2626');
  host.wifiAlertSprite.position.set(0, 0.65, 0.15);
  host.wifiAlertSprite.visible = false;
  wifiGroup.add(host.wifiAlertSprite);

  tagInteractable(wifiGroup, {
    id: 'wifi_router',
    kind: 'wifi',
    label: 'Cek / Restart Router WiFi',
  });
  host.scene.add(wifiGroup);
  host.interactables.push(wifiGroup);
}

