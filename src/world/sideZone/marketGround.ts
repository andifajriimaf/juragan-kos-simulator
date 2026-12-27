// Ketinggian permukaan yang bisa dipijak di Pasar RT 04: trotoar ubin utara/selatan, patio semen
// depan ruko, jalan kerikil gang, & tanah. Satu sumber kebenaran untuk MarketZone (saat menaruh mesh)
// dan PlayerControls.customGroundY (saat mengangkat kaki Juragan) supaya kaki tidak tenggelam di trotoar.
// Murni (tanpa THREE/DOM) agar mudah dites & nol alokasi saat dipanggil tiap frame.

import type { MarketShopId } from '../../types';

export const MARKET_GROUND_Y = 0;

/** Trotoar ubin beton: permukaan atas 12 cm di atas tanah (sama dengan trotoar KosKita). */
export const MARKET_SIDEWALK_TOP_Y = 0.12;
export const MARKET_SIDEWALK_THICKNESS = 0.12;
export const MARKET_SIDEWALK_WIDTH = 56;
export const MARKET_NORTH_SIDEWALK_CENTER_Z = 5.95;
export const MARKET_NORTH_SIDEWALK_DEPTH = 4.1;
export const MARKET_SOUTH_SIDEWALK_CENTER_Z = 16.3;
export const MARKET_SOUTH_SIDEWALK_DEPTH = 3.6;

/** Tepi belakang trotoar (garis fasad sejajar trotoar) di kedua sisi jalan pasar. */
export const MARKET_NORTH_SHOP_FACADE_Z =
  MARKET_NORTH_SIDEWALK_CENTER_Z - MARKET_NORTH_SIDEWALK_DEPTH / 2;
export const MARKET_SOUTH_SHOP_FACADE_Z =
  MARKET_SOUTH_SIDEWALK_CENTER_Z + MARKET_SOUTH_SIDEWALK_DEPTH / 2;

/** Jarak tepi depan fasad/etalase fallback dari pusat grup ruko. */
export const MARKET_NORTH_SHOP_COLLIDER_FRONT_OFFSET = 2.95;
export const MARKET_SOUTH_SHOP_COLLIDER_FRONT_OFFSET = 3.5;

/** Pusat grup fallback: tepi depan rukonya jatuh tepat di tepi trotoar. */
export const MARKET_NORTH_SHOP_CENTER_Z =
  MARKET_NORTH_SHOP_FACADE_Z - MARKET_NORTH_SHOP_COLLIDER_FRONT_OFFSET;
export const MARKET_SOUTH_SHOP_CENTER_Z =
  MARKET_SOUTH_SHOP_FACADE_Z + MARKET_SOUTH_SHOP_COLLIDER_FRONT_OFFSET;

/** Fallback procedural lebih dalam dari model V4; rapatkan ke footprint yang sama. */
export const MARKET_SOUTH_SHOP_FALLBACK_DEPTH_SCALE = 0.66;

/** Pedagang berdiri 0,55 m di depan tepi trotoar toko yang dijaganya. */
const MARKET_SELLER_FRONT_OFFSET = 0.55;
export const MARKET_NORTH_SELLER_Z = MARKET_NORTH_SHOP_FACADE_Z + MARKET_SELLER_FRONT_OFFSET;
export const MARKET_SOUTH_SELLER_Z = MARKET_SOUTH_SHOP_FACADE_Z - MARKET_SELLER_FRONT_OFFSET;

/** Titik pusat GLB V4 pada koordinat aslinya (sebelum digeser). */
const MARKET_V4_SHOP_CENTER_Z = { north: 0.8, south: 21.4 } as const;

/** Batas z mesh GLB V4 tiap ruko pada koordinat aslinya (min, max). */
const MARKET_V4_SHOP_Z_BOUNDS: Readonly<Record<MarketShopId, readonly [number, number]>> = {
  seed: [-1.15, 3.3],
  fishing: [-1.15, 3.3675],
  furniture: [-1.15, 3.3493],
  electronics: [-1.15, 3.45],
  sanitation: [18.89, 23.35],
  decor_material: [18.78, 23.35],
  pet: [18.86, 23.35],
};

const MARKET_SOUTH_SHOPS: ReadonlySet<MarketShopId> = new Set<MarketShopId>([
  'sanitation',
  'decor_material',
  'pet',
]);

/** 1 = deretan ruko utara menghadap +Z, -1 = ruko seberang menghadap -Z. */
export function getMarketShopFacing(shop: MarketShopId): 1 | -1 {
  return MARKET_SOUTH_SHOPS.has(shop) ? -1 : 1;
}

/** Geseran z GLB V4 agar tepi depan tiap ruko sejajar dengan tepi trotoarnya. */
export function getMarketShopAssetOffsetZ(shop: MarketShopId): number {
  const [minZ, maxZ] = MARKET_V4_SHOP_Z_BOUNDS[shop];
  return getMarketShopFacing(shop) === 1
    ? MARKET_NORTH_SHOP_FACADE_Z - maxZ
    : MARKET_SOUTH_SHOP_FACADE_Z - minZ;
}

/** Pusat atap GLB V4 setelah digeser (dipakai papan TUTUP, bayangan kontak, & salju). */
export function getMarketShopCenterZ(shop: MarketShopId): number {
  return MARKET_V4_SHOP_CENTER_Z[getMarketShopFacing(shop) === 1 ? 'north' : 'south'] +
    getMarketShopAssetOffsetZ(shop);
}

/** Batas z mesh V4 setelah digeser; sisi depan tiap ruko tepat di tepi trotoar. */
export function getMarketShopBoundsZ(shop: MarketShopId): { minZ: number; maxZ: number } {
  const [minZ, maxZ] = MARKET_V4_SHOP_Z_BOUNDS[shop];
  const offset = getMarketShopAssetOffsetZ(shop);
  return { minZ: minZ + offset, maxZ: maxZ + offset };
}

/** Anchor papan promo bawaan V4 (2,65 utara / 19,05 selatan) ikut bergeser bersama ruko. */
export function getMarketShopPromoAnchorZ(shop: MarketShopId): number {
  const center = getMarketShopCenterZ(shop);
  return getMarketShopFacing(shop) === 1 ? center + 1.85 : center - 2.35;
}

/** Patio semen hangat di bawah deretan ruko utara (permukaan atas 4 cm). */
export const MARKET_PATIO_TOP_Y = 0.04;
export const MARKET_PATIO_THICKNESS = 0.06;
export const MARKET_PATIO_WIDTH = 44;
export const MARKET_PATIO_CENTER_Z = 0.9;
export const MARKET_PATIO_DEPTH = 6.2;

/** Jalan kerikil gang di antara Kios Bibit & Toko Pancing (permukaan atas 4,5 cm). */
export const MARKET_GANG_TOP_Y = 0.045;
export const MARKET_GANG_THICKNESS = 0.03;
export const MARKET_GANG_CENTER_X = -10.4;
export const MARKET_GANG_WIDTH = 2.9;
export const MARKET_GANG_CENTER_Z = -1.35;
export const MARKET_GANG_DEPTH = 10.9;

/** Ketinggian permukaan yang dipijak Juragan di Pasar RT 04 (nol alokasi, dipanggil tiap frame). */
export function getMarketGroundY(x: number, z: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return MARKET_GROUND_Y;

  const sidewalkHalfWidth = MARKET_SIDEWALK_WIDTH / 2;
  if (x >= -sidewalkHalfWidth && x <= sidewalkHalfWidth) {
    const inNorthSidewalk =
      z >= MARKET_NORTH_SIDEWALK_CENTER_Z - MARKET_NORTH_SIDEWALK_DEPTH / 2 &&
      z <= MARKET_NORTH_SIDEWALK_CENTER_Z + MARKET_NORTH_SIDEWALK_DEPTH / 2;
    const inSouthSidewalk =
      z >= MARKET_SOUTH_SIDEWALK_CENTER_Z - MARKET_SOUTH_SIDEWALK_DEPTH / 2 &&
      z <= MARKET_SOUTH_SIDEWALK_CENTER_Z + MARKET_SOUTH_SIDEWALK_DEPTH / 2;
    if (inNorthSidewalk || inSouthSidewalk) return MARKET_SIDEWALK_TOP_Y;
  }

  if (
    Math.abs(x - MARKET_GANG_CENTER_X) <= MARKET_GANG_WIDTH / 2 &&
    z >= MARKET_GANG_CENTER_Z - MARKET_GANG_DEPTH / 2 &&
    z <= MARKET_GANG_CENTER_Z + MARKET_GANG_DEPTH / 2
  ) {
    return MARKET_GANG_TOP_Y;
  }

  if (
    Math.abs(x) <= MARKET_PATIO_WIDTH / 2 &&
    z >= MARKET_PATIO_CENTER_Z - MARKET_PATIO_DEPTH / 2 &&
    z <= MARKET_PATIO_CENTER_Z + MARKET_PATIO_DEPTH / 2
  ) {
    return MARKET_PATIO_TOP_Y;
  }

  return MARKET_GROUND_Y;
}
