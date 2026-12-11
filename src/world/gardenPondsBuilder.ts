import * as THREE from 'three';
import type { AABB } from './KosWorld';
import { tagInteractable } from './kosUtils';
import { makeWoodTexture } from './stylized';

export interface GardenPondsHost {
  readonly scene: THREE.Scene;
  readonly colliders: AABB[];
  readonly interactables: THREE.Object3D[];
  readonly tamanMewahGroup: THREE.Group;
  readonly kolamMewahGroup: THREE.Group;
  readonly fountainDrops: THREE.Mesh[];
  readonly fountainRipples: THREE.Mesh[];
  readonly kolamMewahDrops: { mesh: THREE.Mesh; angle: number; phase: number; tier: number }[];
  readonly kolamMewahKoi: { mesh: THREE.Group; radius: number; speed: number; phase: number }[];
  readonly kolamMewahRipples: THREE.Mesh[];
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
}

/** Membangun 3D Taman Mewah, Kolam Air Mancur, Kolam Koi Mewah, & Lampu Taman. */
export function buildGardenPondsGroup(
  host: GardenPondsHost,
  wallCream: THREE.Material,
  woodMat: THREE.Material,
  darkWoodMat: THREE.Material,
  roofTileMat: THREE.Material
): void {
  const { fx0, fz0, basinFloorMat } = buildSmallGardenPond(host);
  buildCentralKoiPond(host, basinFloorMat);
  const fBrassMat = buildLatheFountain(host, fx0, fz0);
  buildGardenLanternsAndPlanters(host, fBrassMat);
}

function buildSmallGardenPond(host: GardenPondsHost): { fx0: number; fz0: number; basinFloorMat: THREE.Material } {
  // 1. TAMAN MEWAH & KOLAM AIR MANCUR REALISTIS
  host.tamanMewahGroup.visible = false;
  const fx0 = -4.3;
  const fz0 = 1.35;
  const graniteMat = host.mat(0x64748b, 0.72);
  const copingMat = host.mat(0xcbd5e1, 0.52);
  const basinFloorMat = host.mat(0x1e3a4c, 0.82);

  // Recessed dark stone basin + sculpted stone rim coping blocks
  const pondOuter = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.72, 0.28, 32), graniteMat);
  pondOuter.position.set(fx0, 0.14, fz0);
  pondOuter.castShadow = true;
  pondOuter.receiveShadow = true;
  host.tamanMewahGroup.add(pondOuter);

  const pondRimRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.12, 12, 32), copingMat);
  pondRimRing.rotation.x = Math.PI / 2;
  pondRimRing.position.set(fx0, 0.28, fz0);
  pondRimRing.castShadow = true;
  pondRimRing.receiveShadow = true;
  host.tamanMewahGroup.add(pondRimRing);

  const pondBasin = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.36, 0.08, 28), basinFloorMat);
  pondBasin.position.set(fx0, 0.18, fz0);
  host.tamanMewahGroup.add(pondBasin);

  // Reflective bright aqua-blue physical pond water (mirrors HDRI sky!)
  const pondWater = new THREE.Mesh(
    new THREE.CylinderGeometry(1.42, 1.42, 0.06, 32),
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 0.32,
      roughness: 0.04,
      metalness: 0.25,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: 2.1,
    })
  );
  pondWater.position.set(fx0, 0.255, fz0);
  host.tamanMewahGroup.add(pondWater);

  // Sparkling white foam splash ring + 4 animated expanding water ripple rings across the lower pond basin!
  const splashFoam = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.86, 32),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.55, depthWrite: false })
  );
  splashFoam.rotation.x = -Math.PI / 2;
  splashFoam.position.set(fx0, 0.288, fz0);
  host.tamanMewahGroup.add(splashFoam);

  for (let ri = 0; ri < 4; ri++) {
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.0, 32),
      new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.5, depthWrite: false })
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(fx0, 0.29 + ri * 0.001, fz0);
    host.tamanMewahGroup.add(ripple);
    host.fountainRipples.push(ripple);
  }

  // Solid anti-penetration collider for the koi pond & water fountain!
  host.colliders.push({
    minX: -5.92,
    maxX: -2.68,
    minZ: -0.25,
    maxZ: 2.98,
    floor: 1,
    requireTaman: true,
  });
  return { fx0, fz0, basinFloorMat };
}

function buildCentralKoiPond(host: GardenPondsHost, basinFloorMat: THREE.Material): void {
  const { cxK, czK, luxMarbleMat, luxGoldMat, luxDarkStoneMat } = buildCentralPondBasin(host, basinFloorMat);
  buildCentralFountainTower(host, cxK, czK, luxMarbleMat, luxGoldMat, luxDarkStoneMat);
  buildCentralKoiLife(host, cxK, czK, luxDarkStoneMat);
  buildCentralPondBenches(host, cxK, czK);
}

function buildCentralPondBasin(host: GardenPondsHost, basinFloorMat: THREE.Material) {
  // 1b. KOLAM KOI MEWAH TENGAH (unlocked after Zona Kedua / Blok B! Replaces the small left pond!)
  host.kolamMewahGroup.visible = false;
  const cxK = 7.45;
  const czK = 1.65;
  const luxMarbleMat = host.mat(0xf8fafc, 0.28);
  const luxGoldMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.24, metalness: 0.85 });
  const luxDarkStoneMat = host.mat(0x334155, 0.65);

  // Octagonal marble plinth & coping rim (compact ~25% smaller so courtyard corridors stay spacious)
  const kBase = new THREE.Mesh(new THREE.CylinderGeometry(1.74, 1.85, 0.22, 8), luxDarkStoneMat);
  kBase.position.set(cxK, 0.11, czK);
  kBase.receiveShadow = true;
  host.kolamMewahGroup.add(kBase);

  const kRim = new THREE.Mesh(new THREE.TorusGeometry(1.57, 0.14, 10, 8), luxMarbleMat);
  kRim.rotation.x = Math.PI / 2;
  kRim.rotation.z = Math.PI / 8;
  kRim.position.set(cxK, 0.3, czK);
  kRim.castShadow = true;
  kRim.receiveShadow = true;
  host.kolamMewahGroup.add(kRim);

  const kBasin = new THREE.Mesh(new THREE.CylinderGeometry(1.46, 1.44, 0.08, 16), basinFloorMat);
  kBasin.position.set(cxK, 0.2, czK);
  host.kolamMewahGroup.add(kBasin);

  // Crystal glowing aqua water surface
  const kWater = new THREE.Mesh(
    new THREE.CylinderGeometry(1.48, 1.48, 0.06, 20),
    new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.4,
      roughness: 0.05,
      metalness: 0.2,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.86,
    })
  );
  kWater.position.set(cxK, 0.285, czK);
  host.kolamMewahGroup.add(kWater);
  return { cxK, czK, luxMarbleMat, luxGoldMat, luxDarkStoneMat };
}

function buildCentralFountainTower(host: GardenPondsHost, cxK: number, czK: number, luxMarbleMat: THREE.Material, luxGoldMat: THREE.Material, luxDarkStoneMat: THREE.Material): void {
  // 3-tier luxury marble & gold centerpiece fountain tower
  const tPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 0.55, 12), luxMarbleMat);
  tPedestal.position.set(cxK, 0.52, czK);
  tPedestal.castShadow = true;
  host.kolamMewahGroup.add(tPedestal);

  const tBowl1 = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.36, 0.2, 16), luxMarbleMat);
  tBowl1.position.set(cxK, 0.86, czK);
  tBowl1.castShadow = true;
  host.kolamMewahGroup.add(tBowl1);

  const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.55, 10), luxMarbleMat);
  tStem.position.set(cxK, 1.18, czK);
  host.kolamMewahGroup.add(tStem);

  const tBowl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.2, 0.16, 14), luxMarbleMat);
  tBowl2.position.set(cxK, 1.48, czK);
  host.kolamMewahGroup.add(tBowl2);

  const tSpire = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 10), luxGoldMat);
  tSpire.position.set(cxK, 1.75, czK);
  host.kolamMewahGroup.add(tSpire);

  // Shimmering water pools inside fountain bowls + translucent falling water veils + animated droplets!
  const luxSprayMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const bowl2Pool = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.03, 14), luxSprayMat);
  bowl2Pool.position.set(cxK, 1.55, czK);
  host.kolamMewahGroup.add(bowl2Pool);
  const bowl1Pool = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.03, 16), luxSprayMat);
  bowl1Pool.position.set(cxK, 0.95, czK);
  host.kolamMewahGroup.add(bowl1Pool);
  // Translucent cascading water curtains falling over both tiers
  const veilTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.47, 0.56, 0.6, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
  );
  veilTop.position.set(cxK, 1.25, czK);
  host.kolamMewahGroup.add(veilTop);
  const veilMid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.86, 0.98, 0.64, 18, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false })
  );
  veilMid.position.set(cxK, 0.64, czK);
  host.kolamMewahGroup.add(veilMid);
  // 24 animated falling water jet droplets arcing from top spire + cascading from both bowls!
  const luxDropGeo = new THREE.SphereGeometry(0.036, 6, 6);
  for (let di = 0; di < 24; di++) {
    const dm = new THREE.Mesh(luxDropGeo, luxSprayMat);
    dm.position.set(cxK, 1.9, czK);
    host.kolamMewahGroup.add(dm);
    host.kolamMewahDrops.push({
      mesh: dm,
      angle: (di / 24) * Math.PI * 2 + (di % 3) * 0.35,
      phase: (di * 0.137) % 1,
      tier: di % 3, // 0 = top spire jet -> bowl2, 1 = bowl2 -> bowl1, 2 = bowl1 -> pond
    });
  }

  // Expanding water ripples
  for (let ri = 0; ri < 3; ri++) {
    const rp = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.62, 24),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.5, depthWrite: false })
    );
    rp.rotation.x = -Math.PI / 2;
    rp.position.set(cxK, 0.32 + ri * 0.002, czK);
    host.kolamMewahGroup.add(rp);
    host.kolamMewahRipples.push(rp);
  }
}

function buildCentralKoiLife(host: GardenPondsHost, cxK: number, czK: number, luxDarkStoneMat: THREE.Material): void {
  // 5 animated colorful Koi fish swimming smoothly in circles!
  const luxKoiColors = [0xf97316, 0xfef08a, 0xef4444, 0xffffff, 0xfb923c];
  luxKoiColors.forEach((col, ki) => {
    const kg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.16, 4, 8), host.mat(col, 0.35));
    body.rotation.x = Math.PI / 2;
    kg.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 4), host.mat(col, 0.4));
    tail.rotation.x = Math.PI / 2;
    tail.position.z = -0.14;
    kg.add(tail);
    kg.position.set(cxK, 0.25, czK);
    host.kolamMewahGroup.add(kg);
    host.kolamMewahKoi.push({
      mesh: kg,
      radius: 0.68 + (ki % 3) * 0.24,
      speed: (ki % 2 === 0 ? 1 : -1) * (0.45 + ki * 0.08),
      phase: (ki * Math.PI * 2) / luxKoiColors.length,
    });
  });

  // Floating lotus pads + 4 warm corner garden bollards
  const luxPadMat = host.mat(0x16a34a, 0.72);
  const luxLotusMat = host.mat(0xf472b6, 0.5);
  [
    [cxK - 0.92, czK + 0.68],
    [cxK + 0.95, czK - 0.64],
    [cxK - 0.85, czK - 0.78],
    [cxK + 0.82, czK + 0.78],
  ].forEach(([lx, lz], idx) => {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 10), luxPadMat);
    pad.position.set(lx, 0.32, lz);
    host.kolamMewahGroup.add(pad);
    if (idx % 2 === 0) {
      const flower = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.11, 6), luxLotusMat);
      flower.position.set(lx, 0.37, lz);
      host.kolamMewahGroup.add(flower);
    }
  });
  const bollardLampMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.9 });
  for (let bi = 0; bi < 4; bi++) {
    const a = (bi * Math.PI) / 2 + Math.PI / 4;
    const bx = cxK + Math.cos(a) * 1.84;
    const bz = czK + Math.sin(a) * 1.84;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.56, 8), luxDarkStoneMat);
    post.position.set(bx, 0.28, bz);
    host.kolamMewahGroup.add(post);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), bollardLampMat);
    glow.position.set(bx, 0.6, bz);
    host.kolamMewahGroup.add(glow);
  }
}

function buildCentralPondBenches(host: GardenPondsHost, cxK: number, czK: number): void {
  // Two matching teak & wrought-iron park benches flanking left & right sides facing the central pond!
  const pondBenchWood = host.mat(0xffffff, 0.62, makeWoodTexture('#9a5b2c', '#6e3d19'));
  const pondBenchIron = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.34, metalness: 0.8 });
  for (const side of [-1, 1]) {
    const pb = new THREE.Group();
    const pbx = cxK + side * 2.95;
    pb.position.set(pbx, 0, czK);
    pb.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    for (const sz of [-0.18, -0.06, 0.06, 0.18]) {
      host.addBox(1.62, 0.045, 0.095, 0, 0.45, sz, pondBenchWood, pb);
    }
    for (let bi = 0; bi < 3; bi++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.095, 0.04), pondBenchWood);
      slat.position.set(0, 0.62 + bi * 0.125, -0.24 - bi * 0.025);
      slat.rotation.x = -0.18;
      slat.castShadow = true;
      pb.add(slat);
    }
    for (const lx of [-0.66, 0.66]) {
      host.addBox(0.055, 0.44, 0.055, lx, 0.22, 0.2, pondBenchIron, pb);
      host.addBox(0.055, 0.44, 0.055, lx, 0.22, -0.2, pondBenchIron, pb);
      host.addBox(0.05, 0.045, 0.48, lx, 0.42, 0, pondBenchIron, pb, false, false);
      const backBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.54, 0.045), pondBenchIron);
      backBar.position.set(lx, 0.7, -0.25);
      backBar.rotation.x = -0.18;
      pb.add(backBar);
      host.addBox(0.06, 0.04, 0.44, lx, 0.63, -0.02, pondBenchIron, pb);
    }
    tagInteractable(pb, {
      id: side === -1 ? 'garden_bench_pond_l' : 'garden_bench_pond_r',
      kind: 'garden_bench',
      label: 'Duduk Santai di Tepi Kolam',
    });
    host.kolamMewahGroup.add(pb);
    host.interactables.push(pb);
    host.colliders.push({
      minX: pbx - 0.22,
      maxX: pbx + 0.22,
      minZ: czK - 0.82,
      maxZ: czK + 0.82,
      floor: 1,
      requireKolamMewah: true,
    });
  }

  host.scene.add(host.kolamMewahGroup);
  // Solid anti-penetration collider for the compact central luxury koi pond (covers full 1.85m octagonal base)
  host.colliders.push({
    minX: cxK - 1.92,
    maxX: cxK + 1.92,
    minZ: czK - 1.92,
    maxZ: czK + 1.92,
    floor: 1,
    requireKolamMewah: true,
  });
}

function buildLatheFountain(host: GardenPondsHost, fx0: number, fz0: number): THREE.Material {
  // Sculpted LatheGeometry classical stone/marble tiered water fountain
  const fStoneMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.38,
    metalness: 0.08,
    envMapIntensity: 0.85,
  });
  const fBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.24,
    metalness: 0.82,
    envMapIntensity: 1.5,
  });
  const fWaterMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.76,
    roughness: 0.06,
    clearcoat: 1.0,
    envMapIntensity: 1.8,
  });

  const fountainPts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.46, 0.0),
    new THREE.Vector2(0.42, 0.08),
    new THREE.Vector2(0.24, 0.18),
    new THREE.Vector2(0.18, 0.42),
    new THREE.Vector2(0.28, 0.48),
    new THREE.Vector2(0.64, 0.56),
    new THREE.Vector2(0.68, 0.65),
    new THREE.Vector2(0.6, 0.66),
    new THREE.Vector2(0.5, 0.56),
    new THREE.Vector2(0.15, 0.55),
    new THREE.Vector2(0.12, 0.94),
    new THREE.Vector2(0.38, 1.04),
    new THREE.Vector2(0.41, 1.12),
    new THREE.Vector2(0.35, 1.13),
    new THREE.Vector2(0.26, 1.04),
    new THREE.Vector2(0.08, 1.04),
    new THREE.Vector2(0.04, 1.16),
    new THREE.Vector2(0.01, 1.18),
  ];
  const fountainMesh = new THREE.Mesh(new THREE.LatheGeometry(fountainPts, 28), fStoneMat);
  fountainMesh.position.set(fx0, 0.2, fz0);
  fountainMesh.castShadow = true;
  fountainMesh.receiveShadow = true;
  host.tamanMewahGroup.add(fountainMesh);

  // Translucent water pools inside bowls + cascading water veil sheets
  const bowlWater1 = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.52, 0.03, 24), fWaterMat);
  bowlWater1.position.set(fx0, 0.83, fz0);
  host.tamanMewahGroup.add(bowlWater1);
  const bowlWater2 = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.03, 20), fWaterMat);
  bowlWater2.position.set(fx0, 1.3, fz0);
  host.tamanMewahGroup.add(bowlWater2);

  const veilMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.28,
    transparent: true,
    opacity: 0.56,
    roughness: 0.06,
    side: THREE.DoubleSide,
  });
  const upperVeil = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.46, 22, 1, true), veilMat);
  upperVeil.position.set(fx0, 1.07, fz0);
  host.tamanMewahGroup.add(upperVeil);
  const lowerVeil = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.8, 0.58, 26, 1, true), veilMat);
  lowerVeil.position.set(fx0, 0.57, fz0);
  host.tamanMewahGroup.add(lowerVeil);

  // Brass nozzle finial + sparkling central jet + 24 animated arcing & splashing droplets (top + lower pond ring!)
  const fNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.065, 0.16, 14), fBrassMat);
  fNozzle.position.set(fx0, 1.38, fz0);
  host.tamanMewahGroup.add(fNozzle);
  const fJet = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.048, 0.44, 10), fWaterMat);
  fJet.position.set(fx0, 1.62, fz0);
  host.tamanMewahGroup.add(fJet);
  for (let di = 0; di < 24; di++) {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(di < 12 ? 0.05 : 0.044, 8, 8), fWaterMat);
    drop.position.set(fx0, 1.6, fz0);
    host.tamanMewahGroup.add(drop);
    host.fountainDrops.push(drop);
  }

  // Lotus pads with pink flowers + colorful koi fish under water surface
  const padMat = host.mat(0x15803d, 0.62);
  const lotusMat = host.mat(0xf472b6, 0.48);
  for (const [lx, lz, r, hasFlower] of [
    [-4.98, 1.05, 0.22, 1],
    [-3.52, 1.68, 0.19, 1],
    [-3.72, 0.82, 0.17, 0],
    [-4.82, 1.98, 0.18, 0],
  ]) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.018, 16, 1, false, 0.25, Math.PI * 1.85), padMat);
    pad.position.set(lx, 0.285, lz);
    host.tamanMewahGroup.add(pad);
    if (hasFlower) {
      for (let p = 0; p < 5; p++) {
        const pet = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.09, 5), lotusMat);
        const ang = (p / 5) * Math.PI * 2;
        pet.position.set(lx + Math.cos(ang) * 0.04, 0.32, lz + Math.sin(ang) * 0.04);
        pet.rotation.z = Math.cos(ang) * 0.55;
        pet.rotation.x = Math.sin(ang) * 0.55;
        host.tamanMewahGroup.add(pet);
      }
    }
  }
  const koiColors = [0xf97316, 0xfef2f2, 0xef4444];
  for (let ki = 0; ki < 3; ki++) {
    const ka = ki * 2.1 + 0.5;
    const koi = new THREE.Group();
    koi.position.set(fx0 + Math.cos(ka) * 1.02, 0.24, fz0 + Math.sin(ka) * 1.02);
    koi.rotation.y = -ka;
    const kMat = host.mat(koiColors[ki], 0.35);
    const kBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.12, 4, 8), kMat);
    kBody.rotation.x = Math.PI / 2;
    koi.add(kBody);
    const kTail = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.07, 4), kMat);
    kTail.rotation.x = -Math.PI / 2;
    kTail.position.z = -0.1;
    koi.add(kTail);
    host.tamanMewahGroup.add(koi);
  }
  return fBrassMat;
}

function buildGardenLanternsAndPlanters(host: GardenPondsHost, fBrassMat: THREE.Material): void {
  // Architectural wrought-iron garden lantern bollards along yard path
  const lampIronMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.78 });
  const lampGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xfef9c3,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.05,
    roughness: 0.18,
    transparent: true,
    opacity: 0.92,
  });
  for (const [gx, gz] of [[-2.3, 0.5], [-2.3, 2.5], [2.3, 0.5], [2.3, 2.5]]) {
    const lamp = new THREE.Group();
    lamp.position.set(gx, 0, gz);
    // Cast-iron square base plinth + tapered post
    host.addBox(0.2, 0.06, 0.2, 0, 0.03, 0, lampIronMat, lamp);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.062, 0.62, 10), lampIronMat);
    post.position.y = 0.35;
    post.castShadow = true;
    lamp.add(post);
    // Lantern base tray + frosted warm glass cylinder + 4 corner cage bars + pitched cap + finial
    host.addBox(0.18, 0.03, 0.18, 0, 0.66, 0, lampIronMat, lamp, false, false);
    const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.2, 12), lampGlassMat);
    diffuser.position.y = 0.77;
    lamp.add(diffuser);
    for (const cx of [-0.075, 0.075]) {
      for (const cz of [-0.075, 0.075]) {
        host.addBox(0.014, 0.22, 0.014, cx, 0.77, cz, lampIronMat, lamp, false, false);
      }
    }
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.1, 4), lampIronMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 0.92;
    cap.castShadow = true;
    lamp.add(cap);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), fBrassMat);
    finial.position.y = 0.98;
    lamp.add(finial);
    host.tamanMewahGroup.add(lamp);
  }
  // Flowering garden planters
  for (const [fx, fz, col] of [[-5.5, 3.2, 0xf43f5e], [-3.2, 3.2, 0xf59e0b], [4.5, 3.2, 0xec4899]]) {
    host.addBox(0.95, 0.32, 0.52, fx, 0.16, fz, host.mat(0x78350f, 0.8), host.tamanMewahGroup);
    for (let i = -1; i <= 1; i++) {
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), host.mat(0x16a34a, 0.8));
      bush.position.set(fx + i * 0.26, 0.42, fz);
      host.tamanMewahGroup.add(bush);
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), host.mat(col, 0.6));
      flower.position.set(fx + i * 0.26, 0.62, fz);
      host.tamanMewahGroup.add(flower);
    }
  }
  host.scene.add(host.tamanMewahGroup);
}

