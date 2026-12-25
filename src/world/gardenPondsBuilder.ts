import * as THREE from 'three';
import type { AABB } from './KosWorld';
import { tagInteractable } from './kosUtils';
import { makeWoodTexture } from './stylized';
import { getPropTexture } from './propTextures';
import { getEdgeFoamTexture, getSkyReflectionTexture, getWaterRippleTexture } from './waterTextures';
import type { ButterflyRef, FernSwayRef } from './gardenLifeSystem';
import type { KoiFishRef } from './sideBusinessAnimSystem';

export interface GardenPondsHost {
  readonly scene: THREE.Scene;
  readonly colliders: AABB[];
  readonly interactables: THREE.Object3D[];
  readonly tamanMewahGroup: THREE.Group;
  readonly tamanLampsGroup?: THREE.Group;
  readonly kolamMewahGroup: THREE.Group;
  /** Material kaca lampu taman bersama (emissive diatur dari state pencahayaan). */
  readonly gardenLampBulbMat?: THREE.MeshStandardMaterial | null;
  readonly fountainDrops: THREE.Mesh[];
  readonly fountainRipples: THREE.Mesh[];
  readonly kolamMewahDrops: { mesh: THREE.Mesh; angle: number; phase: number; tier: number }[];
  readonly kolamMewahKoi: KoiFishRef[];
  readonly kolamMewahRipples: THREE.Mesh[];
  readonly tamanFerns: FernSwayRef[];
  readonly kolamFerns: FernSwayRef[];
  readonly tamanButterflies: ButterflyRef[];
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
}

/** Deterministic pseudo-random helper for crisp procedural stone/pebble textures. */
function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 10000) / 10000;
  };
}

/** Natural stone / marble / andesite procedural canvas texture (256x256, GPU-light). */
function makeNaturalStoneTexture(
  base: string,
  grainA: string,
  grainB: string,
  vein: string,
  blockLines: boolean,
  seed: number
): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  const rand = seededRand(seed);

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle mineral mottling
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? grainA : grainB;
    ctx.globalAlpha = 0.08 + rand() * 0.14;
    const r = 1.5 + rand() * 8;
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 256, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Organic mineral veins
  ctx.strokeStyle = vein;
  for (let v = 0; v < 9; v++) {
    ctx.globalAlpha = 0.14 + rand() * 0.14;
    ctx.lineWidth = 0.8 + rand() * 1.6;
    ctx.beginPath();
    let x = rand() * 256;
    let y = rand() * 256;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (rand() - 0.5) * 65;
      y += (rand() - 0.5) * 45;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Optional natural stone block courses
  if (blockLines) {
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    for (let row = 0; row < 4; row++) {
      const y = row * 64;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
      const offset = (row % 2) * 42;
      for (let col = 0; col < 4; col++) {
        const x = (col * 84 + offset) % 256;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 64);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(2, 1);
  return tex;
}

/** River-pebble mosaic pond floor texture with subtle turquoise caustic light. */
function makePebbleFloorTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  const rand = seededRand(719);

  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 132);
  grad.addColorStop(0, '#134e6f');
  grad.addColorStop(0.65, '#0f3d56');
  grad.addColorStop(1, '#0c2d42');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const pebblePalette = ['#475569', '#64748b', '#78716c', '#57534e', '#3f6270', '#94a3b8'];
  for (let i = 0; i < 240; i++) {
    const px = rand() * 256;
    const py = rand() * 256;
    const rx = 3 + rand() * 7;
    const ry = 2.5 + rand() * 5.5;
    ctx.fillStyle = pebblePalette[Math.floor(rand() * pebblePalette.length)];
    ctx.globalAlpha = 0.36 + rand() * 0.25;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft sunlit caustic rings
  ctx.strokeStyle = '#7dd3fc';
  for (let k = 0; k < 28; k++) {
    ctx.globalAlpha = 0.08 + rand() * 0.1;
    ctx.lineWidth = 1.2 + rand() * 1.5;
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 256, 8 + rand() * 22, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Layered realistic blooming lotus flower on a notched lily pad. */
function addLotusCluster(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  padRadius: number,
  hasFlower: boolean,
  padMat: THREE.Material,
  outerPetalMat: THREE.Material,
  innerPetalMat: THREE.Material,
  stamenMat: THREE.Material,
  angleOffset: number
): void {
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(padRadius, padRadius, 0.016, 18, 1, false, angleOffset, Math.PI * 1.84),
    padMat
  );
  pad.position.set(x, y, z);
  pad.receiveShadow = true;
  parent.add(pad);

  if (!hasFlower) return;

  const flower = new THREE.Group();
  flower.position.set(x, y + 0.012, z);
  // Outer ring (7 wide petals)
  for (let p = 0; p < 7; p++) {
    const ang = (p / 7) * Math.PI * 2 + angleOffset;
    const pet = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), outerPetalMat);
    pet.scale.set(0.7, 1.45, 0.32);
    pet.position.set(Math.cos(ang) * 0.052, 0.024, Math.sin(ang) * 0.052);
    pet.rotation.y = -ang + Math.PI / 2;
    pet.rotation.x = 0.78;
    flower.add(pet);
  }
  // Inner ring (5 upright lighter petals)
  for (let p = 0; p < 5; p++) {
    const ang = (p / 5) * Math.PI * 2 + angleOffset + 0.3;
    const pet = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), innerPetalMat);
    pet.scale.set(0.68, 1.45, 0.34);
    pet.position.set(Math.cos(ang) * 0.028, 0.04, Math.sin(ang) * 0.028);
    pet.rotation.y = -ang + Math.PI / 2;
    pet.rotation.x = 0.38;
    flower.add(pet);
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), stamenMat);
  core.position.y = 0.036;
  flower.add(core);
  parent.add(flower);
}

/** Natural smooth river boulder & tropical fern accent around pond edge. */
function addEdgeStoneAndFern(
  parent: THREE.Object3D,
  x: number,
  z: number,
  scale: number,
  rockMat: THREE.Material,
  mossMat: THREE.Material,
  fernMat: THREE.Material,
  seed: number,
  ferns: FernSwayRef[]
): void {
  const rand = seededRand(seed);
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 * scale, 1), rockMat);
  rock.scale.set(1.2, 0.62, 0.95);
  rock.position.set(x, 0.09 * scale, z);
  rock.rotation.set(rand() * 0.3, rand() * Math.PI, rand() * 0.3);
  rock.castShadow = true;
  rock.receiveShadow = true;
  parent.add(rock);

  const subRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11 * scale, 1), mossMat);
  subRock.scale.set(1.1, 0.55, 0.9);
  subRock.position.set(x + (rand() - 0.5) * 0.16, 0.055 * scale, z + (rand() - 0.5) * 0.16);
  parent.add(subRock);

  // 4 arching tropical fern fronds
  for (let f = 0; f < 4; f++) {
    const a = (f / 4) * Math.PI * 2 + rand() * 0.5;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.068 * scale, 0.34 * scale, 4), fernMat);
    leaf.scale.set(1, 1, 0.35);
    leaf.position.set(x + Math.cos(a) * 0.08 * scale, 0.2 * scale, z + Math.sin(a) * 0.08 * scale);
    leaf.rotation.y = -a + Math.PI / 2;
    leaf.rotation.x = 0.72;
    parent.add(leaf);
    // Didaftarkan supaya daun pakis bergoyang pelan tertiup angin saat taman terlihat
    ferns.push({
      mesh: leaf,
      baseRotX: leaf.rotation.x,
      baseRotZ: leaf.rotation.z,
      phase: rand() * Math.PI * 2,
      amp: 0.09,
    });
  }
}

/** Detailed Koi fish mesh with fins, fan tail, & Kohaku accent patch. */
function buildKoiFishMesh(
  host: GardenPondsHost,
  primaryHex: number,
  spotHex: number,
  scale = 1
): THREE.Group {
  const kg = new THREE.Group();
  const bodyMat = host.mat(primaryHex, 0.28);
  const spotMat = host.mat(spotHex, 0.32);

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.048 * scale, 0.145 * scale, 5, 10), bodyMat);
  body.rotation.x = Math.PI / 2;
  body.scale.set(0.86, 1, 0.72);
  kg.add(body);

  // Kohaku dorsal color patch
  const spot = new THREE.Mesh(new THREE.SphereGeometry(0.042 * scale, 6, 6), spotMat);
  spot.scale.set(0.85, 0.45, 1.35);
  spot.position.set(0, 0.022 * scale, 0.02 * scale);
  kg.add(spot);

  // Flowing fan tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055 * scale, 0.11 * scale, 4), spotMat);
  tail.rotation.x = Math.PI / 2;
  tail.scale.set(0.32, 1, 1.15);
  tail.position.z = -0.135 * scale;
  kg.add(tail);

  // Pectoral side fins
  for (const s of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.028 * scale, 0.075 * scale, 4), spotMat);
    fin.scale.set(0.28, 1, 0.8);
    fin.position.set(s * 0.046 * scale, -0.008 * scale, 0.025 * scale);
    fin.rotation.z = s * 1.25;
    fin.rotation.x = -0.35;
    kg.add(fin);
  }

  return kg;
}

/** Membangun 3D Taman Mewah, Kolam Air Mancur, Kolam Koi Mewah, & Lampu Taman. */
export function buildGardenPondsGroup(
  host: GardenPondsHost,
  _wallCream: THREE.Material,
  _woodMat: THREE.Material,
  _darkWoodMat: THREE.Material,
  _roofTileMat: THREE.Material
): void {
  const pebbleTex = makePebbleFloorTexture();
  const basinFloorMat = host.mat(0xffffff, 0.85, pebbleTex, true);
  if (!pebbleTex) basinFloorMat.color.setHex(0x134e6f);

  const andesiteTex = makeNaturalStoneTexture('#525b66', '#6b7280', '#334155', '#94a3b8', true, 101);
  const travertineTex = makeNaturalStoneTexture('#dfd5c3', '#f5efe6', '#c4b59d', '#a89a84', false, 202);
  const marbleTex = makeNaturalStoneTexture('#f3efe6', '#ffffff', '#e2d9c8', '#b8ab96', false, 303);
  const basaltTex = makeNaturalStoneTexture('#2b3440', '#3f4b5b', '#1e252e', '#64748b', true, 404);

  const { fx0, fz0 } = buildSmallGardenPond(host, basinFloorMat, andesiteTex, travertineTex);
  buildCentralKoiPond(host, basinFloorMat, marbleTex, basaltTex);
  const fBrassMat = buildLatheFountain(host, fx0, fz0, travertineTex);
  buildGardenLanternsAndPlanters(host, fBrassMat);
  buildGardenButterflies(host);
}

function buildSmallGardenPond(
  host: GardenPondsHost,
  basinFloorMat: THREE.Material,
  andesiteTex?: THREE.CanvasTexture,
  travertineTex?: THREE.CanvasTexture
): { fx0: number; fz0: number } {
  // 1. TAMAN MEWAH & KOLAM AIR MANCUR NATURAL BATU ALAM
  host.tamanMewahGroup.visible = false;
  const fx0 = -4.3;
  const fz0 = 1.35;
  const andesiteMat = host.mat(andesiteTex ? 0xffffff : 0x525b66, 0.92, andesiteTex);
  const copingMat = host.mat(travertineTex ? 0xffffff : 0xdfd5c3, 0.48, travertineTex);
  const rockMat = host.mat(0x64748b, 0.94);
  const mossRockMat = host.mat(0x4d7c52, 0.88);
  const fernMat = host.mat(0x15803d, 0.74);

  // Subtle stepped stone foundation + textured andesite basin wall + warm travertine rim
  const pondPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.74, 1.82, 0.08, 32), andesiteMat);
  pondPlinth.position.set(fx0, 0.04, fz0);
  pondPlinth.receiveShadow = true;
  host.tamanMewahGroup.add(pondPlinth);

  const pondOuter = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.7, 0.22, 32), andesiteMat);
  pondOuter.position.set(fx0, 0.13, fz0);
  pondOuter.castShadow = true;
  pondOuter.receiveShadow = true;
  host.tamanMewahGroup.add(pondOuter);

  const pondRimRing = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.125, 14, 36), copingMat);
  pondRimRing.rotation.x = Math.PI / 2;
  pondRimRing.scale.set(1, 1, 0.62);
  pondRimRing.position.set(fx0, 0.295, fz0);
  pondRimRing.castShadow = true;
  pondRimRing.receiveShadow = true;
  host.tamanMewahGroup.add(pondRimRing);

  const pondBasin = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.38, 0.05, 28), basinFloorMat);
  pondBasin.position.set(fx0, 0.225, fz0);
  host.tamanMewahGroup.add(pondBasin);

  // Clear glassy turquoise water so river pebbles & koi stay visible underneath
  const pondWater = new THREE.Mesh(
    new THREE.CylinderGeometry(1.43, 1.43, 0.04, 32),
    new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.2,
      roughness: 0.04,
      metalness: 0.14,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.68,
      envMapIntensity: 2.0,
      map: getWaterRippleTexture(),
    })
  );
  pondWater.position.set(fx0, 0.275, fz0);
  host.tamanMewahGroup.add(pondWater);

  // Pantulan langit palsu berawan (bergeser pelan) + buih kecil di tepi kolam
  const pondSkyRefl = new THREE.Mesh(
    new THREE.CircleGeometry(1.4, 28),
    new THREE.MeshBasicMaterial({
      map: getSkyReflectionTexture(),
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    })
  );
  pondSkyRefl.rotation.x = -Math.PI / 2;
  pondSkyRefl.position.set(fx0, 0.297, fz0);
  host.tamanMewahGroup.add(pondSkyRefl);
  const pondEdgeFoam = new THREE.Mesh(
    new THREE.RingGeometry(1.32, 1.46, 32),
    new THREE.MeshBasicMaterial({
      map: getEdgeFoamTexture(),
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    })
  );
  pondEdgeFoam.rotation.x = -Math.PI / 2;
  pondEdgeFoam.position.set(fx0, 0.298, fz0);
  host.tamanMewahGroup.add(pondEdgeFoam);

  // Soft white aerated foam ring + 4 expanding animated ripple rings
  const splashFoam = new THREE.Mesh(
    new THREE.RingGeometry(0.66, 0.85, 32),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.45, depthWrite: false })
  );
  splashFoam.rotation.x = -Math.PI / 2;
  splashFoam.position.set(fx0, 0.298, fz0);
  host.tamanMewahGroup.add(splashFoam);

  for (let ri = 0; ri < 4; ri++) {
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 0.99, 32),
      new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.48, depthWrite: false })
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(fx0, 0.3 + ri * 0.001, fz0);
    host.tamanMewahGroup.add(ripple);
    host.fountainRipples.push(ripple);
  }

  // Natural river stones & tropical ferns nestled around the stone rim
  const edgeClusters: [number, number, number][] = [
    [-1.42, -1.02, 1.05],
    [1.46, -0.96, 0.92],
    [-1.52, 0.86, 0.88],
    [1.38, 1.08, 0.95],
  ];
  edgeClusters.forEach(([ox, oz, sc], idx) => {
    addEdgeStoneAndFern(host.tamanMewahGroup, fx0 + ox, fz0 + oz, sc, rockMat, mossRockMat, fernMat, 500 + idx * 17, host.tamanFerns);
  });

  // Solid anti-penetration collider for the koi pond & water fountain
  host.colliders.push({
    minX: -5.92,
    maxX: -2.68,
    minZ: -0.25,
    maxZ: 2.98,
    floor: 1,
    requireTaman: true,
  });
  return { fx0, fz0 };
}

function buildCentralKoiPond(
  host: GardenPondsHost,
  basinFloorMat: THREE.Material,
  marbleTex?: THREE.CanvasTexture,
  basaltTex?: THREE.CanvasTexture
): void {
  const { cxK, czK, luxMarbleMat, luxGoldMat, luxDarkStoneMat } = buildCentralPondBasin(
    host,
    basinFloorMat,
    marbleTex,
    basaltTex
  );
  buildCentralFountainTower(host, cxK, czK, luxMarbleMat, luxGoldMat);
  buildCentralKoiLife(host, cxK, czK, luxDarkStoneMat, luxGoldMat);
  buildCentralPondBenches(host, cxK, czK);
}

function buildCentralPondBasin(
  host: GardenPondsHost,
  basinFloorMat: THREE.Material,
  marbleTex?: THREE.CanvasTexture,
  basaltTex?: THREE.CanvasTexture
) {
  // 1b. KOLAM KOI MEWAH TENGAH (unlocked after Zona Kedua / Blok B! Replaces the small left pond!)
  host.kolamMewahGroup.visible = false;
  const cxK = 7.45;
  const czK = 1.65;
  const luxMarbleMat = host.mat(marbleTex ? 0xffffff : 0xf3efe6, 0.3, marbleTex);
  const luxGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    roughness: 0.22,
    metalness: 0.86,
    envMapIntensity: 1.5,
  });
  const luxDarkStoneMat = host.mat(basaltTex ? 0xffffff : 0x2b3440, 0.72, basaltTex);

  // Two-stepped octagonal dark basalt plinth + veined warm cream-marble coping + subtle gold trim band
  const kStep = new THREE.Mesh(new THREE.CylinderGeometry(1.88, 1.96, 0.08, 8), luxDarkStoneMat);
  kStep.position.set(cxK, 0.04, czK);
  kStep.receiveShadow = true;
  host.kolamMewahGroup.add(kStep);

  const kBase = new THREE.Mesh(new THREE.CylinderGeometry(1.74, 1.84, 0.24, 8), luxDarkStoneMat);
  kBase.position.set(cxK, 0.16, czK);
  kBase.castShadow = true;
  kBase.receiveShadow = true;
  host.kolamMewahGroup.add(kBase);

  const kTrimBand = new THREE.Mesh(new THREE.CylinderGeometry(1.755, 1.77, 0.032, 8), luxGoldMat);
  kTrimBand.position.set(cxK, 0.24, czK);
  host.kolamMewahGroup.add(kTrimBand);

  const kRim = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.145, 12, 8), luxMarbleMat);
  kRim.rotation.x = Math.PI / 2;
  kRim.rotation.z = Math.PI / 8;
  kRim.scale.set(1, 1, 0.62);
  kRim.position.set(cxK, 0.31, czK);
  kRim.castShadow = true;
  kRim.receiveShadow = true;
  host.kolamMewahGroup.add(kRim);

  // Subtle warm recessed underwater LED rim glow
  const ledRing = new THREE.Mesh(
    new THREE.RingGeometry(1.38, 1.44, 16),
    new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.32, depthWrite: false })
  );
  ledRing.rotation.x = -Math.PI / 2;
  ledRing.position.set(cxK, 0.255, czK);
  host.kolamMewahGroup.add(ledRing);

  const kBasin = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.44, 0.07, 16), basinFloorMat);
  kBasin.position.set(cxK, 0.2, czK);
  host.kolamMewahGroup.add(kBasin);

  // Crystal-clear reflective tropical pond water revealing pebble mosaic & swimming koi
  const kWater = new THREE.Mesh(
    new THREE.CylinderGeometry(1.48, 1.48, 0.05, 24),
    new THREE.MeshPhysicalMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.2,
      roughness: 0.04,
      metalness: 0.16,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.66,
      envMapIntensity: 2.1,
      map: getWaterRippleTexture(),
    })
  );
  kWater.position.set(cxK, 0.285, czK);
  host.kolamMewahGroup.add(kWater);

  // Pantulan langit palsu berawan (bergeser pelan) + buih kecil di bibir kolam koi
  const kSkyRefl = new THREE.Mesh(
    new THREE.CircleGeometry(1.45, 28),
    new THREE.MeshBasicMaterial({
      map: getSkyReflectionTexture(),
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    })
  );
  kSkyRefl.rotation.x = -Math.PI / 2;
  kSkyRefl.position.set(cxK, 0.312, czK);
  host.kolamMewahGroup.add(kSkyRefl);
  const kEdgeFoam = new THREE.Mesh(
    new THREE.RingGeometry(1.37, 1.51, 32),
    new THREE.MeshBasicMaterial({
      map: getEdgeFoamTexture(),
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    })
  );
  kEdgeFoam.rotation.x = -Math.PI / 2;
  kEdgeFoam.position.set(cxK, 0.313, czK);
  host.kolamMewahGroup.add(kEdgeFoam);

  return { cxK, czK, luxMarbleMat, luxGoldMat, luxDarkStoneMat };
}

function buildCentralFountainTower(
  host: GardenPondsHost,
  cxK: number,
  czK: number,
  luxMarbleMat: THREE.Material,
  luxGoldMat: THREE.Material
): void {
  // Sculpted classical 3-tier resort marble fountain (LatheGeometry replaces blocky cylinders!)
  const luxPts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.56, 0.0),
    new THREE.Vector2(0.52, 0.1),
    new THREE.Vector2(0.32, 0.22),
    new THREE.Vector2(0.24, 0.5),
    new THREE.Vector2(0.36, 0.58),
    new THREE.Vector2(0.84, 0.68),
    new THREE.Vector2(0.9, 0.78),
    new THREE.Vector2(0.82, 0.8),
    new THREE.Vector2(0.68, 0.68),
    new THREE.Vector2(0.2, 0.67),
    new THREE.Vector2(0.16, 1.12),
    new THREE.Vector2(0.46, 1.24),
    new THREE.Vector2(0.52, 1.34),
    new THREE.Vector2(0.45, 1.35),
    new THREE.Vector2(0.34, 1.24),
    new THREE.Vector2(0.12, 1.24),
    new THREE.Vector2(0.09, 1.48),
    new THREE.Vector2(0.22, 1.54),
    new THREE.Vector2(0.24, 1.59),
    new THREE.Vector2(0.16, 1.58),
    new THREE.Vector2(0.06, 1.54),
    new THREE.Vector2(0.01, 1.58),
  ];
  const towerMesh = new THREE.Mesh(new THREE.LatheGeometry(luxPts, 32), luxMarbleMat);
  towerMesh.position.set(cxK, 0.2, czK);
  towerMesh.castShadow = true;
  towerMesh.receiveShadow = true;
  host.kolamMewahGroup.add(towerMesh);

  // Brass decorative collar rings on each tier + sculpted lotus-bud finial on top
  for (const [rad, yPos] of [
    [0.885, 0.98],
    [0.505, 1.54],
    [0.232, 1.79],
  ]) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.016, 8, 28), luxGoldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(cxK, yPos, czK);
    host.kolamMewahGroup.add(collar);
  }

  // Ornate blooming sculpted marble & pink-gold lotus crown + sparkling central water plume (Opsi A)
  const lotusCrown = new THREE.Group();
  lotusCrown.position.set(cxK, 1.79, czK);
  const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 16), luxGoldMat);
  crownBase.position.y = 0.04;
  lotusCrown.add(crownBase);

  const lotusPinkMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.34, metalness: 0.14 });
  for (let p = 0; p < 8; p++) {
    const a = (p / 8) * Math.PI * 2;
    const pet = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), luxMarbleMat);
    pet.scale.set(0.68, 1.55, 0.28);
    pet.position.set(Math.cos(a) * 0.14, 0.13, Math.sin(a) * 0.14);
    pet.rotation.y = -a + Math.PI / 2;
    pet.rotation.x = 0.85;
    lotusCrown.add(pet);
  }
  for (let p = 0; p < 6; p++) {
    const a = (p / 6) * Math.PI * 2 + 0.26;
    const pet = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), lotusPinkMat);
    pet.scale.set(0.65, 1.5, 0.3);
    pet.position.set(Math.cos(a) * 0.08, 0.17, Math.sin(a) * 0.08);
    pet.rotation.y = -a + Math.PI / 2;
    pet.rotation.x = 0.42;
    lotusCrown.add(pet);
  }
  const crownNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.12, 12), luxGoldMat);
  crownNozzle.position.y = 0.18;
  lotusCrown.add(crownNozzle);

  const plumeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.26,
    transparent: true,
    opacity: 0.76,
    roughness: 0.05,
    clearcoat: 1.0,
  });
  const centralPlume = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.042, 0.38, 10), plumeMat);
  centralPlume.position.y = 0.4;
  lotusCrown.add(centralPlume);
  host.kolamMewahGroup.add(lotusCrown);

  // Shimmering water pools inside fountain bowls + translucent cascading veils
  const luxSprayMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const bowl2Pool = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.41, 0.03, 20), luxSprayMat);
  bowl2Pool.position.set(cxK, 1.52, czK);
  host.kolamMewahGroup.add(bowl2Pool);
  const bowl1Pool = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.76, 0.03, 24), luxSprayMat);
  bowl1Pool.position.set(cxK, 0.96, czK);
  host.kolamMewahGroup.add(bowl1Pool);

  const veilMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.36,
    roughness: 0.06,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const veilTop = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.59, 0.56, 20, 1, true), veilMat);
  veilTop.position.set(cxK, 1.24, czK);
  host.kolamMewahGroup.add(veilTop);
  const veilMid = new THREE.Mesh(new THREE.CylinderGeometry(0.87, 0.99, 0.66, 24, 1, true), veilMat);
  veilMid.position.set(cxK, 0.63, czK);
  host.kolamMewahGroup.add(veilMid);

  // 24 animated falling water jet droplets arcing from top spire + cascading from both bowls
  const luxDropGeo = new THREE.SphereGeometry(0.034, 6, 6);
  for (let di = 0; di < 24; di++) {
    const dm = new THREE.Mesh(luxDropGeo, luxSprayMat);
    dm.position.set(cxK, 2.02, czK);
    host.kolamMewahGroup.add(dm);
    host.kolamMewahDrops.push({
      mesh: dm,
      angle: (di / 24) * Math.PI * 2 + (di % 3) * 0.35,
      phase: (di * 0.137) % 1,
      tier: di % 3,
    });
  }

  // Expanding water ripples
  for (let ri = 0; ri < 3; ri++) {
    const rp = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.61, 28),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.48, depthWrite: false })
    );
    rp.rotation.x = -Math.PI / 2;
    rp.position.set(cxK, 0.32 + ri * 0.002, czK);
    host.kolamMewahGroup.add(rp);
    host.kolamMewahRipples.push(rp);
  }
}

function buildCentralKoiLife(
  host: GardenPondsHost,
  cxK: number,
  czK: number,
  luxDarkStoneMat: THREE.Material,
  luxGoldMat: THREE.Material
): void {
  // 5 patterned colorful Koi fish swimming smoothly in circles
  const koiPairs: [number, number][] = [
    [0xf97316, 0xffffff],
    [0xfef08a, 0xf59e0b],
    [0xef4444, 0xffffff],
    [0xf8fafc, 0xef4444],
    [0xfb923c, 0x1e293b],
  ];
  const splashRingGeometry = new THREE.RingGeometry(0.28, 0.34, 20);
  const splashDropGeometry = new THREE.SphereGeometry(0.028, 6, 5);
  koiPairs.forEach(([primary, spot], ki) => {
    const kg = buildKoiFishMesh(host, primary, spot, 1.05);
    const radius = 0.74 + (ki % 3) * 0.23;
    const phase = (ki * Math.PI * 2) / koiPairs.length;
    kg.position.set(cxK + Math.cos(phase) * radius, 0.255, czK + Math.sin(phase) * radius);
    kg.rotation.y = -phase;
    host.kolamMewahGroup.add(kg);

    const splashMaterial = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const splashGroup = new THREE.Group();
    splashGroup.visible = false;
    const splashRing = new THREE.Mesh(splashRingGeometry, splashMaterial);
    splashRing.rotation.x = -Math.PI / 2;
    splashRing.position.y = 0.316;
    splashGroup.add(splashRing);
    const splashDrops: THREE.Mesh[] = [];
    for (let di = 0; di < 3; di++) {
      const drop = new THREE.Mesh(splashDropGeometry, splashMaterial);
      drop.visible = false;
      splashGroup.add(drop);
      splashDrops.push(drop);
    }
    host.kolamMewahGroup.add(splashGroup);

    const jumpInterval = 24 + Math.random() * 18;
    host.kolamMewahKoi.push({
      mesh: kg,
      radius,
      speed: (ki % 2 === 0 ? 1 : -1) * (0.45 + ki * 0.08),
      phase,
      jump: {
        interval: jumpInterval,
        phase: Math.random() * jumpInterval,
        duration: 1.35,
        height: 0.78,
        splashGroup,
        splashRing,
        splashDrops,
      },
    });
  });

  // Layered floating lotus pads + multi-petal pink & cream lotus blossoms
  const luxPadMat = host.mat(0x15803d, 0.66);
  const pinkOuter = host.mat(0xec4899, 0.45);
  const pinkInner = host.mat(0xfbcfe8, 0.42);
  const whiteOuter = host.mat(0xfef2f2, 0.44);
  const stamenMat = host.mat(0xfacc15, 0.5);
  [
    [cxK - 0.96, czK + 0.68, 0.2, true, false, 0.3],
    [cxK + 0.98, czK - 0.64, 0.19, true, true, 1.7],
    [cxK - 0.88, czK - 0.78, 0.17, false, false, 2.8],
    [cxK + 0.84, czK + 0.78, 0.18, true, false, 4.1],
  ].forEach(([lx, lz, rad, hasFlower, isWhite, ang]) => {
    addLotusCluster(
      host.kolamMewahGroup,
      lx as number,
      0.315,
      lz as number,
      rad as number,
      hasFlower as boolean,
      luxPadMat,
      isWhite ? whiteOuter : pinkOuter,
      pinkInner,
      stamenMat,
      ang as number
    );
  });

  // Natural corner stones & ferns + 4 architectural stone-and-brass garden lantern bollards
  const rockMat = host.mat(0x64748b, 0.82);
  const mossMat = host.mat(0x4d7c52, 0.86);
  const fernMat = host.mat(0x16a34a, 0.72);
  const bollardLampMat =
    host.gardenLampBulbMat ??
    new THREE.MeshPhysicalMaterial({
      color: 0xfef9c3,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      transparent: true,
      opacity: 0.92,
    });
  // Geometri tiang lentera kolam dibuat sekali & dipakai bersama keempat tiang.
  const bollardPlinthGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.08, 8);
  const bollardPostGeo = new THREE.CylinderGeometry(0.062, 0.078, 0.48, 8);
  const bollardCollarGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.028, 8);
  const bollardDiffuserGeo = new THREE.CylinderGeometry(0.064, 0.058, 0.16, 10);
  const bollardCapGeo = new THREE.ConeGeometry(0.115, 0.08, 8);
  const bollardKnobGeo = new THREE.SphereGeometry(0.022, 8, 6);

  for (let bi = 0; bi < 4; bi++) {
    const a = (bi * Math.PI) / 2 + Math.PI / 4;
    const bx = cxK + Math.cos(a) * 1.88;
    const bz = czK + Math.sin(a) * 1.88;

    const plinth = new THREE.Mesh(bollardPlinthGeo, luxDarkStoneMat);
    plinth.position.set(bx, 0.04, bz);
    host.kolamMewahGroup.add(plinth);

    const post = new THREE.Mesh(bollardPostGeo, luxDarkStoneMat);
    post.position.set(bx, 0.3, bz);
    post.castShadow = true;
    host.kolamMewahGroup.add(post);

    const collar = new THREE.Mesh(bollardCollarGeo, luxGoldMat);
    collar.position.set(bx, 0.55, bz);
    host.kolamMewahGroup.add(collar);

    const diffuser = new THREE.Mesh(bollardDiffuserGeo, bollardLampMat);
    diffuser.position.set(bx, 0.64, bz);
    host.kolamMewahGroup.add(diffuser);

    const cap = new THREE.Mesh(bollardCapGeo, luxDarkStoneMat);
    cap.position.set(bx, 0.76, bz);
    host.kolamMewahGroup.add(cap);

    const capKnob = new THREE.Mesh(bollardKnobGeo, luxGoldMat);
    capKnob.position.set(bx, 0.81, bz);
    host.kolamMewahGroup.add(capKnob);

    // Subtle river boulder + fern tucked slightly beside each bollard
    const rockAng = a + 0.24;
    addEdgeStoneAndFern(
      host.kolamMewahGroup,
      cxK + Math.cos(rockAng) * 1.84,
      czK + Math.sin(rockAng) * 1.84,
      0.82,
      rockMat,
      mossMat,
      fernMat,
      800 + bi * 23,
      host.kolamFerns
    );
  }
}

function buildCentralPondBenches(host: GardenPondsHost, cxK: number, czK: number): void {
  // Two matching teak & wrought-iron park benches flanking left & right sides facing the central pond
  const pondBenchWood = host.mat(0xb56b34, 0.76, getPropTexture('wood'));
  const pondBenchIron = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.44,
    metalness: 0.72,
    map: getPropTexture('brushedSteel'),
  });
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

function buildLatheFountain(
  host: GardenPondsHost,
  fx0: number,
  fz0: number,
  travertineTex?: THREE.CanvasTexture
): THREE.Material {
  // Sculpted classical warm-travertine tiered stone fountain
  const fStoneMat = new THREE.MeshStandardMaterial({
    color: travertineTex ? 0xffffff : 0xe5dccb,
    map: travertineTex,
    roughness: 0.44,
    metalness: 0.06,
    envMapIntensity: 0.9,
  });
  const fBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    roughness: 0.24,
    metalness: 0.84,
    envMapIntensity: 1.5,
  });
  const fWaterMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.72,
    roughness: 0.06,
    clearcoat: 1.0,
    envMapIntensity: 1.8,
    map: getWaterRippleTexture(),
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

  // Brass accent collars on both bowls
  for (const [rad, yPos] of [
    [0.675, 0.85],
    [0.405, 1.32],
  ]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.013, 8, 24), fBrassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(fx0, yPos, fz0);
    host.tamanMewahGroup.add(ring);
  }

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
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.44,
    roughness: 0.06,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const upperVeil = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.46, 22, 1, true), veilMat);
  upperVeil.position.set(fx0, 1.07, fz0);
  host.tamanMewahGroup.add(upperVeil);
  const lowerVeil = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.8, 0.58, 26, 1, true), veilMat);
  lowerVeil.position.set(fx0, 0.57, fz0);
  host.tamanMewahGroup.add(lowerVeil);

  // Brass lotus nozzle finial + sparkling central jet + 24 animated arcing & splashing droplets
  const fNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.068, 0.16, 14), fBrassMat);
  fNozzle.position.set(fx0, 1.38, fz0);
  host.tamanMewahGroup.add(fNozzle);
  const fBulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), fBrassMat);
  fBulb.position.set(fx0, 1.47, fz0);
  host.tamanMewahGroup.add(fBulb);
  const fJet = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.044, 0.42, 10), fWaterMat);
  fJet.position.set(fx0, 1.66, fz0);
  host.tamanMewahGroup.add(fJet);
  for (let di = 0; di < 24; di++) {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(di < 12 ? 0.046 : 0.04, 8, 8), fWaterMat);
    drop.position.set(fx0, 1.6, fz0);
    host.tamanMewahGroup.add(drop);
    host.fountainDrops.push(drop);
  }

  // Layered lotus flowers & notched lily pads + patterned koi fish
  const padMat = host.mat(0x15803d, 0.62);
  const pinkOuter = host.mat(0xec4899, 0.46);
  const pinkInner = host.mat(0xfbcfe8, 0.44);
  const stamenMat = host.mat(0xfacc15, 0.5);
  for (const [lx, lz, r, hasFlower, ang] of [
    [-4.98, 1.05, 0.22, 1, 0.25],
    [-3.52, 1.68, 0.19, 1, 1.9],
    [-3.72, 0.82, 0.17, 0, 3.1],
    [-4.82, 1.98, 0.18, 0, 4.4],
  ]) {
    addLotusCluster(
      host.tamanMewahGroup,
      lx,
      0.3,
      lz,
      r,
      Boolean(hasFlower),
      padMat,
      pinkOuter,
      pinkInner,
      stamenMat,
      ang
    );
  }

  const miniKoiPairs: [number, number][] = [
    [0xf97316, 0xffffff],
    [0xfef2f2, 0xef4444],
    [0xef4444, 0xfef08a],
  ];
  for (let ki = 0; ki < miniKoiPairs.length; ki++) {
    const ka = ki * 2.1 + 0.5;
    const [primary, spot] = miniKoiPairs[ki];
    const koi = buildKoiFishMesh(host, primary, spot, 0.88);
    koi.position.set(fx0 + Math.cos(ka) * 1.02, 0.27, fz0 + Math.sin(ka) * 1.02);
    koi.rotation.y = -ka;
    host.tamanMewahGroup.add(koi);
  }
  return fBrassMat;
}

/** Kupu-kupu kecil yang terbang berputar pelan di sekitar bunga taman (dianimasikan di gardenLifeSystem). */
function buildGardenButterflies(host: GardenPondsHost): void {
  const specs: [number, number, number, number, number][] = [
    // centerX, centerZ, warna sayap, warna badan, fase
    [-5.5, 3.2, 0xfacc15, 0x1e293b, 0.4],
    [-3.2, 3.2, 0xf472b6, 0xfdf2f8, 2.4],
    [4.5, 3.2, 0x38bdf8, 0x0f172a, 4.6],
    // Dua tambahan: muncul saat taman makin rimbun & kos makin hidup (lihat kosLiveliness).
    [-1.4, 3.4, 0xa3e635, 0x0f172a, 1.2],
    [-7.3, 3.3, 0xfb923c, 0x1e293b, 3.5],
  ];
  const bodyGeo = new THREE.CapsuleGeometry(0.008, 0.03, 4, 6);
  const wingGeo = new THREE.CircleGeometry(0.05, 6);
  wingGeo.rotateX(-Math.PI / 2);
  wingGeo.translate(0.05, 0, 0);
  for (const [cx, cz, colorA, colorB, phase] of specs) {
    const g = new THREE.Group();
    const wingMat = new THREE.MeshStandardMaterial({
      color: colorA,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });
    const body = new THREE.Mesh(bodyGeo, host.mat(colorB, 0.72));
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const wingL = new THREE.Mesh(wingGeo, wingMat);
    wingL.position.x = 0.012;
    wingL.rotation.z = 0.55;
    g.add(wingL);
    const wingR = new THREE.Mesh(wingGeo, wingMat);
    wingR.scale.x = -1;
    wingR.position.x = -0.012;
    wingR.rotation.z = -0.55;
    g.add(wingR);
    g.position.set(cx, 0.9, cz);
    host.tamanMewahGroup.add(g);
    host.tamanButterflies.push({
      group: g,
      wingL,
      wingR,
      centerX: cx,
      centerZ: cz,
      radius: 0.62,
      speed: 0.85,
      phase,
    });
  }
}

function buildGardenLanternsAndPlanters(host: GardenPondsHost, fBrassMat: THREE.Material): void {
  // Architectural wrought-iron garden lantern bollards along yard path
  const lampIronMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.78 });
  // Kaca lampu taman memakai material bersama (emissive diatur dari state pencahayaan).
  const lampGlassMat =
    host.gardenLampBulbMat ??
    new THREE.MeshPhysicalMaterial({
      color: 0xfef9c3,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.05,
      roughness: 0.18,
      transparent: true,
      opacity: 0.92,
    });
  // Geometri tiang lentera dibuat sekali & dibagikan ke semua tiang (termasuk cermin Blok B).
  const postGeo = new THREE.CylinderGeometry(0.045, 0.062, 0.62, 10);
  const glassGeo = new THREE.CylinderGeometry(0.062, 0.056, 0.2, 12);
  const capGeo = new THREE.ConeGeometry(0.15, 0.1, 4);
  const finialGeo = new THREE.SphereGeometry(0.022, 8, 8);
  const buildLantern = (parent: THREE.Object3D, x: number, z: number) => {
    const lamp = new THREE.Group();
    lamp.position.set(x, 0, z);
    host.addBox(0.2, 0.06, 0.2, 0, 0.03, 0, lampIronMat, lamp);
    const post = new THREE.Mesh(postGeo, lampIronMat);
    post.position.y = 0.35;
    post.castShadow = true;
    lamp.add(post);
    host.addBox(0.18, 0.03, 0.18, 0, 0.66, 0, lampIronMat, lamp, false, false);
    const diffuser = new THREE.Mesh(glassGeo, lampGlassMat);
    diffuser.position.y = 0.77;
    lamp.add(diffuser);
    for (const cx of [-0.075, 0.075]) {
      for (const cz of [-0.075, 0.075]) {
        host.addBox(0.014, 0.22, 0.014, cx, 0.77, cz, lampIronMat, lamp, false, false);
      }
    }
    const cap = new THREE.Mesh(capGeo, lampIronMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 0.92;
    cap.castShadow = true;
    lamp.add(cap);
    const finial = new THREE.Mesh(finialGeo, fBrassMat);
    finial.position.y = 0.98;
    lamp.add(finial);
    parent.add(lamp);
  };
  for (const [gx, gz] of [[-2.3, 0.5], [-2.3, 2.5], [2.3, 0.5], [2.3, 2.5]]) {
    buildLantern(host.tamanLampsGroup ?? host.tamanMewahGroup, gx, gz);
    // Mirror the same 4 garden bollard lamps onto the Block B yard when Kolam Koi Tengah is built
    buildLantern(host.kolamMewahGroup, 14.5 + gx, gz);
  }
  if (host.tamanLampsGroup) {
    host.tamanLampsGroup.visible = false;
    host.scene.add(host.tamanLampsGroup);
  }

  // Detailed teak-slatted garden planters with soil bed, layered foliage, & natural flower clusters
  const planterWood = host.mat(0xffffff, 0.68, makeWoodTexture('#8a5229', '#5c3315'));
  const planterTrim = host.mat(0x4a2912, 0.72);
  const soilMat = host.mat(0x3f2a1d, 0.95);
  const leafDark = host.mat(0x166534, 0.78);
  const leafLight = host.mat(0x22c55e, 0.74);

  for (const [fx, fz, col] of [[-5.5, 3.2, 0xf43f5e], [-3.2, 3.2, 0xf59e0b], [4.5, 3.2, 0xec4899]]) {
    const planter = new THREE.Group();
    planter.position.set(fx, 0, fz);
    host.addBox(0.96, 0.3, 0.52, 0, 0.15, 0, planterWood, planter);
    host.addBox(1.02, 0.045, 0.58, 0, 0.31, 0, planterTrim, planter);
    host.addBox(0.88, 0.04, 0.44, 0, 0.315, 0, soilMat, planter, false, true);

    const flowerMat = host.mat(col, 0.52);
    for (let i = -1; i <= 1; i++) {
      const bx = i * 0.26;
      const baseBush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.21, 1), leafDark);
      baseBush.scale.set(1.1, 0.82, 0.95);
      baseBush.position.set(bx, 0.44, 0);
      baseBush.castShadow = true;
      planter.add(baseBush);

      const topBush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 1), leafLight);
      topBush.position.set(bx + i * 0.03, 0.56, 0.03);
      planter.add(topBush);
      // Daun semak bunga ikut bergoyang pelan tertiup angin (terdaftar di daftar daun taman)
      host.tamanFerns.push({ mesh: baseBush, baseRotX: 0, baseRotZ: 0, phase: 0.7 + i * 0.9, amp: 0.03 });
      host.tamanFerns.push({ mesh: topBush, baseRotX: 0, baseRotZ: 0, phase: 1.1 + i * 0.7, amp: 0.045 });

      // 3 petite blossoms per bush instead of 1 giant ball
      for (const [ox, oy, oz] of [
        [0, 0.65, 0.04],
        [-0.08, 0.59, -0.05],
        [0.09, 0.58, 0.06],
      ]) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 6), flowerMat);
        fl.position.set(bx + ox, oy, oz);
        planter.add(fl);
      }
    }
    host.tamanMewahGroup.add(planter);
  }
  host.scene.add(host.tamanMewahGroup);
}
