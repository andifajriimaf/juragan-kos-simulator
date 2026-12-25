// Kit fasad & etalase ruko Pasar RT 04: bingkai etalase kaca berisi dagangan,
// pintu toko, kanopi, lampu dinding, pipa talang, papan promo, & pot tanaman.
// Semua builder dipanggil sekali saat pasar dibangun (statis, nol alokasi di update()).

import * as THREE from 'three';
import type { MarketShopId } from '../../types';
import type { MarketAddBox } from './marketSignboard';
import { makeCanvasTexture } from '../kosUtils';
import { makeWoodTexture } from '../stylized';

export interface MarketShopMaterials {
  readonly glass: THREE.MeshStandardMaterial;
  readonly glassBlue: THREE.MeshStandardMaterial;
  readonly warmGlow: THREE.MeshStandardMaterial;
  readonly lampBulb: THREE.MeshStandardMaterial;
  readonly shelfWood: THREE.MeshStandardMaterial;
  readonly wood: THREE.MeshStandardMaterial;
  readonly woodDark: THREE.MeshStandardMaterial;
  readonly woodLight: THREE.MeshStandardMaterial;
  readonly metal: THREE.MeshStandardMaterial;
  readonly chrome: THREE.MeshStandardMaterial;
  readonly darkMetal: THREE.MeshStandardMaterial;
  readonly white: THREE.MeshStandardMaterial;
  readonly paper: THREE.MeshStandardMaterial;
  readonly cardboard: THREE.MeshStandardMaterial;
  readonly black: THREE.MeshStandardMaterial;
  readonly stone: THREE.MeshStandardMaterial;
  readonly concrete: THREE.MeshStandardMaterial;
  readonly doormat: THREE.MeshStandardMaterial;
  readonly terracotta: THREE.MeshStandardMaterial;
  readonly soil: THREE.MeshStandardMaterial;
  readonly leaf: THREE.MeshStandardMaterial;
  readonly leafDark: THREE.MeshStandardMaterial;
  readonly leafRed: THREE.MeshStandardMaterial;
  readonly water: THREE.MeshStandardMaterial;
  readonly pipe: THREE.MeshStandardMaterial;
  readonly goods: THREE.MeshStandardMaterial;
}

/** Material bersama semua ruko pasar; dibuat sekali per zona lalu ikut dibuang saat dispose. */
export function createMarketShopMaterials(
  registerGlow: (mat: THREE.MeshStandardMaterial) => void
): MarketShopMaterials {
  const woodTex = makeWoodTexture('#8a5a36');
  const darkWoodTex = makeWoodTexture('#5b3418', '#3d2110');
  const lightWoodTex = makeWoodTexture('#c08a55', '#9a6a3d');
  const warmGlow = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });
  const lampBulb = new THREE.MeshStandardMaterial({
    color: 0xfff7d6,
    emissive: 0xffd27a,
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });
  registerGlow(warmGlow);
  registerGlow(lampBulb);
  return {
    glass: new THREE.MeshStandardMaterial({
      color: 0xd6ecf7,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
    glassBlue: new THREE.MeshStandardMaterial({
      color: 0x8ecae6,
      roughness: 0.06,
      metalness: 0.15,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
    warmGlow,
    lampBulb,
    shelfWood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.8 }),
    wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78 }),
    woodDark: new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.8 }),
    woodLight: new THREE.MeshStandardMaterial({ map: lightWoodTex, roughness: 0.76 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.55 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd8e1ea, roughness: 0.24, metalness: 0.75 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.42 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.86 }),
    cardboard: new THREE.MeshStandardMaterial({ color: 0xb9865a, roughness: 0.86 }),
    black: new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8 }),
    stone: new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.9 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0xbdb6aa, roughness: 0.92 }),
    doormat: new THREE.MeshStandardMaterial({ color: 0x4b3a2a, roughness: 0.95 }),
    terracotta: new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.82 }),
    soil: new THREE.MeshStandardMaterial({ color: 0x4a2e1b, roughness: 0.95 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72 }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.78 }),
    leafRed: new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.7 }),
    water: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.12,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
    pipe: new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.68 }),
    goods: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
  };
}

/** Material warna polos untuk aksen khas tiap ruko (bingkai, kanopi, dsb.). */
export function makeShopColorMaterial(
  color: number,
  roughness = 0.7,
  metalness = 0
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

/** Kedalaman etalase kaca yang menonjol dari dinding fasad ruko. */
export const SHOPFRONT_DEPTH = 0.3;

export interface MarketShopContext {
  readonly g: THREE.Group;
  readonly shop: MarketShopId;
  readonly width: number;
  /** 1 = deretan ruko utara menghadap +Z, -1 = ruko seberang menghadap -Z. */
  readonly facing: 1 | -1;
  /** Posisi z lokal permukaan dinding depan ruko. */
  readonly frontZ: number;
  /** Tinggi lantai depan ruko tempat pajangan berdiri. */
  readonly groundY: number;
  readonly addBox: MarketAddBox;
  readonly mats: MarketShopMaterials;
  readonly registerGlow: (mat: THREE.MeshStandardMaterial) => void;
}

/** Koordinat z lokal di depan dinding fasad (out > 0 = makin ke arah jalan). */
export function shopOutZ(ctx: MarketShopContext, out: number): number {
  return ctx.frontZ + ctx.facing * out;
}

export function addShopBox(
  ctx: MarketShopContext,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = false,
  receiveShadow = true
): THREE.Mesh {
  return ctx.addBox(w, h, d, x, y, z, mat, ctx.g, castShadow, receiveShadow);
}

export function addShopCylinder(
  ctx: MarketShopContext,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  segments: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  rotX = 0,
  rotZ = 0,
  castShadow = false,
  receiveShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments),
    mat
  );
  mesh.position.set(x, y, z);
  mesh.rotation.x = rotX;
  mesh.rotation.z = rotZ;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  ctx.g.add(mesh);
  return mesh;
}

export function addShopSphere(
  ctx: MarketShopContext,
  radius: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  scaleX = 1,
  scaleY = 1,
  scaleZ = 1
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(scaleX, scaleY, scaleZ);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  ctx.g.add(mesh);
  return mesh;
}

export function addShopTorus(
  ctx: MarketShopContext,
  radius: number,
  tube: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  rotX = 0,
  rotY = 0,
  rotZ = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 6, 16), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rotX, rotY, rotZ);
  ctx.g.add(mesh);
  return mesh;
}

export interface InstancedGoodItem {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scaleX?: number;
  readonly scaleY?: number;
  readonly scaleZ?: number;
  readonly rotY?: number;
  readonly color?: number;
}

/** Barang dagangan berulang (bungkus bibit, kaleng cat, dll.) dalam satu InstancedMesh. */
export function addInstancedGoods(
  ctx: MarketShopContext,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  items: readonly InstancedGoodItem[],
  castShadow = false
): THREE.InstancedMesh | null {
  if (items.length === 0) return null;
  const inst = new THREE.InstancedMesh(geometry, material, items.length);
  const dummy = new THREE.Object3D();
  const useColor = items.some((it) => it.color !== undefined);
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(0, it.rotY ?? 0, 0);
    dummy.scale.set(it.scaleX ?? 1, it.scaleY ?? 1, it.scaleZ ?? 1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    if (useColor) inst.setColorAt(i, new THREE.Color(it.color ?? 0xffffff));
  }
  inst.instanceMatrix.needsUpdate = true;
  if (useColor && inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.castShadow = castShadow;
  inst.receiveShadow = true;
  ctx.g.add(inst);
  return inst;
}

export interface DisplayBaySpec {
  readonly x: number;
  readonly width: number;
  readonly sillY: number;
  readonly height: number;
  readonly frameMat: THREE.Material;
  readonly backMat: THREE.Material;
  readonly glassMat?: THREE.Material;
  readonly shelfMat?: THREE.Material;
  readonly mullions?: number;
  readonly shelfYs?: readonly number[];
}

/**
 * Etalase kaca ruko: panel belakang berwarna gelap/hangat, lantai & rak pajangan,
 * bingkai kayu/logam menonjol 0,3 m, lampu strip hangat, & kaca depan bening.
 * Barang dagangan diletakkan pemanggil di dalam rongga (out ≈ 0,1–0,2 m).
 */
export function buildDisplayBay(ctx: MarketShopContext, spec: DisplayBaySpec): void {
  const mats = ctx.mats;
  const { x, width, height, sillY, frameMat, backMat } = spec;
  const shelfMat = spec.shelfMat ?? mats.shelfWood;
  const glassMat = spec.glassMat ?? mats.glass;
  const centerY = sillY + height / 2;
  const bayMidZ = shopOutZ(ctx, SHOPFRONT_DEPTH / 2);
  // Panel belakang etalase supaya dagangan menonjol dari luar.
  addShopBox(ctx, width - 0.06, height - 0.06, 0.05, x, centerY, shopOutZ(ctx, 0.035), backMat, false, false);
  // Lantai dalam etalase + ambang bawah yang menonjol.
  addShopBox(ctx, width, 0.06, SHOPFRONT_DEPTH, x, sillY + 0.03, bayMidZ, shelfMat, false, false);
  addShopBox(ctx, width + 0.24, 0.12, SHOPFRONT_DEPTH + 0.1, x, sillY - 0.06, shopOutZ(ctx, (SHOPFRONT_DEPTH + 0.1) / 2), frameMat, false, true);
  // Plafon etalase + lis atas.
  addShopBox(ctx, width, 0.07, SHOPFRONT_DEPTH, x, sillY + height - 0.035, bayMidZ, frameMat, false, false);
  addShopBox(ctx, width + 0.3, 0.12, SHOPFRONT_DEPTH + 0.12, x, sillY + height + 0.06, shopOutZ(ctx, (SHOPFRONT_DEPTH + 0.12) / 2), frameMat, false, true);
  // Tiang bingkai kiri-kanan.
  for (const side of [-1, 1] as const) {
    addShopBox(ctx, 0.12, height + 0.2, SHOPFRONT_DEPTH + 0.04, x + side * (width / 2 + 0.06), centerY + 0.02, shopOutZ(ctx, (SHOPFRONT_DEPTH + 0.04) / 2), frameMat, false, true);
  }
  // Rak tambahan di dalam etalase.
  const shelfYs = spec.shelfYs ?? [];
  for (let i = 0; i < shelfYs.length; i++) {
    addShopBox(ctx, width - 0.18, 0.045, SHOPFRONT_DEPTH - 0.14, x, shelfYs[i], shopOutZ(ctx, 0.13), shelfMat, false, false);
  }
  // Palang vertikal kaca (opsional).
  const mullions = spec.mullions ?? 0;
  for (let i = 1; i <= mullions; i++) {
    const mx = x - width / 2 + (width * i) / (mullions + 1);
    addShopBox(ctx, 0.055, height, 0.055, mx, centerY, shopOutZ(ctx, SHOPFRONT_DEPTH - 0.04), frameMat, false, false);
  }
  // Lampu strip hangat di plafon etalase (ikut menyala saat senja/malam).
  addShopBox(ctx, width - 0.42, 0.05, 0.05, x, sillY + height - 0.12, shopOutZ(ctx, 0.1), mats.warmGlow, false, false);
  // Kaca depan etalase.
  addShopBox(ctx, width, height, 0.028, x, centerY, shopOutZ(ctx, SHOPFRONT_DEPTH - 0.06), glassMat, false, false);
}

export interface ShopDoorSpec {
  readonly x: number;
  readonly width: number;
  readonly height?: number;
  readonly frameMat: THREE.Material;
  readonly panelMat: THREE.Material;
  readonly glassMat?: THREE.Material;
  readonly glassInset?: boolean;
  readonly handleSide?: 1 | -1;
}

/** Pintu ruko berkusen tebal: panel kayu lis atau kaca besar, pegangan chrome, ambang, & keset. */
export function buildShopDoor(ctx: MarketShopContext, spec: ShopDoorSpec): void {
  const mats = ctx.mats;
  const width = spec.width;
  const height = spec.height ?? 2.16;
  const cx = spec.x;
  const frameDepth = SHOPFRONT_DEPTH + 0.02;
  const frameZ = shopOutZ(ctx, frameDepth / 2);
  addShopBox(ctx, 0.14, height + 0.14, frameDepth, cx - width / 2 - 0.07, (height + 0.14) / 2, frameZ, spec.frameMat, false, true);
  addShopBox(ctx, 0.14, height + 0.14, frameDepth, cx + width / 2 + 0.07, (height + 0.14) / 2, frameZ, spec.frameMat, false, true);
  addShopBox(ctx, width + 0.28, 0.14, frameDepth + 0.02, cx, height + 0.07, shopOutZ(ctx, (frameDepth + 0.02) / 2), spec.frameMat, false, true);
  const slabZ = shopOutZ(ctx, 0.08);
  addShopBox(ctx, width, height, 0.06, cx, height / 2 + 0.02, slabZ, spec.panelMat, false, true);
  if (spec.glassInset) {
    // Pintu kaca: panel kaca besar dengan lis bawah.
    addShopBox(ctx, width - 0.22, height - 0.62, 0.07, cx, height / 2 + 0.16, slabZ, spec.glassMat ?? mats.glass, false, false);
    addShopBox(ctx, width - 0.12, 0.1, 0.075, cx, height * 0.46, slabZ, spec.panelMat, false, false);
  } else {
    // Pintu panel kayu: lis bingkai dalam + dua panel.
    addShopBox(ctx, width - 0.18, height - 0.14, 0.022, cx, height / 2 + 0.02, shopOutZ(ctx, 0.114), spec.frameMat, false, false);
    addShopBox(ctx, width - 0.28, height * 0.4, 0.024, cx, height * 0.26, shopOutZ(ctx, 0.118), spec.panelMat, false, false);
    addShopBox(ctx, width - 0.28, height * 0.36, 0.024, cx, height * 0.68, shopOutZ(ctx, 0.118), spec.panelMat, false, false);
  }
  // Pegangan pintu chrome + kunci.
  const hx = cx + (spec.handleSide ?? 1) * (width / 2 - 0.17);
  addShopBox(ctx, 0.05, 0.34, 0.07, hx, height * 0.46, shopOutZ(ctx, 0.13), mats.chrome, false, false);
  addShopBox(ctx, 0.04, 0.05, 0.075, hx, height * 0.46 - 0.15, shopOutZ(ctx, 0.132), mats.chrome, false, false);
  // Ambang rendah + keset kaki di depan pintu.
  addShopBox(ctx, width + 0.2, 0.09, 0.3, cx, ctx.groundY + 0.045, shopOutZ(ctx, 0.2), mats.stone, false, true);
  addShopBox(ctx, width * 0.74, 0.03, 0.44, cx, ctx.groundY + 0.018, shopOutZ(ctx, 0.62), mats.doormat, false, false);
}

export interface ShopAwningSpec {
  readonly x?: number;
  readonly width?: number;
  readonly y: number;
  readonly depth: number;
  readonly kind: 'striped' | 'solid' | 'metal';
  readonly colorA: number;
  readonly colorB?: number;
  readonly frameMat?: THREE.Material;
  readonly valance?: boolean;
}

/** Kanopi ruko: kain garis-garis, kain polos, atau pelat logam dengan aksen terang. */
export function buildShopAwning(ctx: MarketShopContext, spec: ShopAwningSpec): void {
  const mats = ctx.mats;
  const width = spec.width ?? ctx.width - 0.3;
  const x = spec.x ?? 0;
  const centerOut = 0.05 + spec.depth / 2;
  const tilt = ctx.facing * 0.22;
  const panelZ = shopOutZ(ctx, centerOut);
  const outerOut = 0.05 + spec.depth;
  const outerY = spec.y - Math.sin(0.22) * spec.depth * 0.5;

  if (spec.kind === 'striped') {
    const matA = makeShopColorMaterial(spec.colorA, 0.68);
    const matB = makeShopColorMaterial(spec.colorB ?? 0xf8fafc, 0.7);
    const stripes = Math.max(4, Math.round(width / 0.95));
    const stripeW = width / stripes;
    for (let i = 0; i < stripes; i++) {
      const strip = addShopBox(
        ctx,
        stripeW + 0.01,
        0.08,
        spec.depth,
        x - width / 2 + (i + 0.5) * stripeW,
        spec.y,
        panelZ,
        i % 2 === 0 ? matA : matB,
        false,
        true
      );
      strip.rotation.x = tilt;
    }
    if (spec.valance !== false) {
      addShopBox(ctx, width, 0.16, 0.045, x, outerY - 0.07, shopOutZ(ctx, outerOut - 0.02), matA, false, true);
      addShopBox(ctx, width, 0.045, 0.05, x, outerY - 0.17, shopOutZ(ctx, outerOut - 0.02), matB, false, false);
    }
  } else if (spec.kind === 'solid') {
    const panelMat = makeShopColorMaterial(spec.colorA, 0.74);
    const panel = addShopBox(ctx, width, 0.1, spec.depth, x, spec.y, panelZ, panelMat, false, true);
    panel.rotation.x = tilt;
    const hemMat = makeShopColorMaterial(spec.colorB ?? spec.colorA, 0.76);
    const hem = addShopBox(ctx, width, 0.17, 0.05, x, outerY - 0.08, shopOutZ(ctx, outerOut - 0.02), hemMat, false, true);
    hem.rotation.x = 0;
  } else {
    const panel = addShopBox(ctx, width, 0.09, spec.depth, x, spec.y, panelZ, mats.darkMetal, false, true);
    panel.rotation.x = tilt;
    const accentMat = makeShopColorMaterial(spec.colorA, 0.45, 0.2);
    addShopBox(ctx, width, 0.08, 0.1, x, outerY - 0.02, shopOutZ(ctx, outerOut - 0.02), accentMat, false, false);
    if (spec.valance !== false) {
      addShopBox(ctx, width, 0.05, 0.07, x, outerY - 0.11, shopOutZ(ctx, outerOut - 0.02), accentMat, false, false);
    }
  }

  // Rangka penyangga kanopi di dekat dinding (dua ujung).
  const frameMat = spec.frameMat ?? mats.darkMetal;
  for (const side of [-1, 1] as const) {
    const bx = x + side * (width / 2 - 0.24);
    const arm = addShopBox(ctx, 0.06, 0.06, spec.depth * 0.82, bx, spec.y - 0.14, panelZ, frameMat, false, false);
    arm.rotation.x = tilt;
    addShopBox(ctx, 0.07, 0.34, 0.07, bx, spec.y - 0.22, shopOutZ(ctx, 0.07), frameMat, false, false);
  }
}

/** Lampu dinding kecil di samping pintu; bohlamnya ikut menyala hangat saat senja/malam. */
export function buildWallLamp(ctx: MarketShopContext, x: number, y: number): void {
  const mats = ctx.mats;
  addShopBox(ctx, 0.09, 0.22, 0.06, x, y, shopOutZ(ctx, 0.03), mats.darkMetal, false, false);
  addShopBox(ctx, 0.06, 0.06, 0.24, x, y + 0.11, shopOutZ(ctx, 0.13), mats.darkMetal, false, false);
  addShopBox(ctx, 0.22, 0.08, 0.22, x, y + 0.13, shopOutZ(ctx, 0.25), mats.darkMetal, false, false);
  addShopSphere(ctx, 0.075, x, y + 0.05, shopOutZ(ctx, 0.25), mats.lampBulb);
}

/** Pipa talang air hujan di sudut fasad ruko. */
export function buildDrainPipe(ctx: MarketShopContext, x: number, topY: number): void {
  const mats = ctx.mats;
  const z = shopOutZ(ctx, 0.08);
  const bottomY = ctx.groundY + 0.16;
  const height = Math.max(0.4, topY - bottomY);
  addShopCylinder(ctx, 0.055, 0.055, height, 8, x, bottomY + height / 2, z, mats.pipe, 0, 0);
  for (const cy of [bottomY + 0.25, bottomY + height * 0.5, topY - 0.35]) {
    addShopBox(ctx, 0.16, 0.05, 0.11, x, cy, z - ctx.facing * 0.01, mats.darkMetal, false, false);
  }
  // Ujung pembuangan bawah yang mengarah ke selokan.
  addShopCylinder(ctx, 0.058, 0.058, 0.24, 8, x, bottomY - 0.08, shopOutZ(ctx, 0.17), mats.pipe, Math.PI / 2 - 0.25, 0);
}

/** Kartu harga kecil di depan barang pajangan. */
export function addPriceTag(
  ctx: MarketShopContext,
  x: number,
  y: number,
  outDist: number,
  accentColor = 0xdc2626
): void {
  const z = shopOutZ(ctx, outDist);
  const accent = makeShopColorMaterial(accentColor, 0.6);
  const card = addShopBox(ctx, 0.17, 0.11, 0.016, x, y, z, ctx.mats.paper, false, false);
  card.rotation.x = -0.22 * ctx.facing;
  const band = addShopBox(ctx, 0.12, 0.035, 0.018, x, y + 0.028, z + ctx.facing * 0.004, accent, false, false);
  band.rotation.x = -0.22 * ctx.facing;
}

export interface ShopBoardTheme {
  readonly bg: string;
  readonly bgBottom: string;
  readonly ink: string;
  readonly accent: string;
}

function drawBoardLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  maxSize: number,
  weight: number,
  color: string
): void {
  let size = maxSize;
  ctx.font = `${weight} ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
  while (size > 11 && ctx.measureText(text).width > maxW) {
    size -= 1;
    ctx.font = `${weight} ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, maxW);
}

/** Tekstur papan promo kecil berdiri di depan ruko (tulisan kapur warna toko). */
export function makeShopBoardTexture(
  title: string,
  lines: readonly string[],
  theme: ShopBoardTheme
): THREE.CanvasTexture {
  return makeCanvasTexture(256, 320, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, theme.bg);
    bg.addColorStop(1, theme.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, 14);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawBoardLine(ctx, title, w / 2, h * 0.26, w - 44, 38, 800, theme.accent);
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.roundRect(w * 0.24, h * 0.38, w * 0.52, 4, 2);
    ctx.fill();
    for (let i = 0; i < lines.length; i++) {
      drawBoardLine(ctx, lines[i], w / 2, h * (0.56 + i * 0.17), w - 46, 24, 700, theme.ink);
    }
  });
}

/** Papan promo A-frame berdiri di depan ruko, menghadap jalan. */
export function buildPromoBoard(
  ctx: MarketShopContext,
  x: number,
  outDist: number,
  texture: THREE.CanvasTexture,
  frameColor = 0x5b3418
): void {
  const boardMat = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.62 });
  const frameMat = makeShopColorMaterial(frameColor, 0.78);
  const y0 = ctx.groundY;
  const z = shopOutZ(ctx, outDist);
  const board = addShopBox(ctx, 0.62, 0.78, 0.04, x, y0 + 0.68, z, boardMat, false, false);
  board.rotation.x = -0.14 * ctx.facing;
  for (const side of [-1, 1] as const) {
    addShopBox(ctx, 0.055, 1.02, 0.07, x + side * 0.33, y0 + 0.51, z, frameMat, false, false);
  }
  addShopBox(ctx, 0.72, 0.06, 0.09, x, y0 + 1.04, z, frameMat, false, false);
  addShopBox(ctx, 0.72, 0.06, 0.09, x, y0 + 0.26, z, frameMat, false, false);
  const leg = addShopBox(ctx, 0.06, 0.78, 0.05, x, y0 + 0.39, shopOutZ(ctx, outDist - 0.22), frameMat, false, false);
  leg.rotation.x = 0.26 * ctx.facing;
}

/** Pot tanaman hias untuk depan ruko. */
export function buildPottedPlant(
  ctx: MarketShopContext,
  x: number,
  outDist: number,
  scale = 1,
  leafMat: THREE.Material = ctx.mats.leaf,
  potMat: THREE.Material = ctx.mats.terracotta
): void {
  const y0 = ctx.groundY;
  const z = shopOutZ(ctx, outDist);
  addShopCylinder(ctx, 0.22 * scale, 0.16 * scale, 0.34 * scale, 8, x, y0 + 0.17 * scale, z, potMat, 0, 0);
  addShopCylinder(ctx, 0.19 * scale, 0.19 * scale, 0.04 * scale, 8, x, y0 + 0.34 * scale, z, ctx.mats.soil, 0, 0);
  addShopCylinder(ctx, 0.025 * scale, 0.04 * scale, 0.42 * scale, 6, x, y0 + 0.55 * scale, z, ctx.mats.woodDark, 0, 0);
  const puffGeo = new THREE.IcosahedronGeometry(0.24 * scale, 0);
  const offsets: readonly (readonly [number, number, number])[] = [
    [0, 0.86, 0],
    [0.17, 0.72, 0.05],
    [-0.16, 0.74, -0.04],
  ];
  for (const [ox, oy, oz] of offsets) {
    const puff = new THREE.Mesh(puffGeo, leafMat);
    puff.position.set(x + ox * scale, y0 + oy * scale, z + oz * scale);
    puff.scale.setScalar(scale);
    puff.castShadow = true;
    ctx.g.add(puff);
  }
}

/** Teras beton tipis di depan ruko seberang jalan sebagai pijakan pajangan. */
export function buildShopApron(ctx: MarketShopContext): void {
  addShopBox(
    ctx,
    ctx.width - 0.1,
    0.13,
    1.4,
    0,
    0.065,
    shopOutZ(ctx, 0.66),
    ctx.mats.concrete,
    false,
    true
  );
}
