// Ketinggian permukaan yang bisa dipijak di Pasar RT 04: trotoar ubin utara/selatan, patio semen
// depan ruko, jalan kerikil gang, & tanah. Satu sumber kebenaran untuk MarketZone (saat menaruh mesh)
// dan PlayerControls.customGroundY (saat mengangkat kaki Juragan) supaya kaki tidak tenggelam di trotoar.
// Murni (tanpa THREE/DOM) agar mudah dites & nol alokasi saat dipanggil tiap frame.

export const MARKET_GROUND_Y = 0;

/** Trotoar ubin beton: permukaan atas 12 cm di atas tanah (sama dengan trotoar KosKita). */
export const MARKET_SIDEWALK_TOP_Y = 0.12;
export const MARKET_SIDEWALK_THICKNESS = 0.12;
export const MARKET_SIDEWALK_WIDTH = 56;
export const MARKET_NORTH_SIDEWALK_CENTER_Z = 5.95;
export const MARKET_NORTH_SIDEWALK_DEPTH = 4.1;
export const MARKET_SOUTH_SIDEWALK_CENTER_Z = 16.3;
export const MARKET_SOUTH_SIDEWALK_DEPTH = 3.6;

/** Empat toko utara tetap pada posisi awal; hanya tiga toko seberang maju. */
export const MARKET_NORTH_SHOP_CENTER_Z = 0.8;
export const MARKET_SOUTH_SIDEWALK_BACK_Z =
  MARKET_SOUTH_SIDEWALK_CENTER_Z + MARKET_SOUTH_SIDEWALK_DEPTH / 2;
// Model V4 punya pajangan sampai 2,62 m di depan pusatnya. Sisakan 0,03 m
// agar semua pajangan berhenti di belakang trotoar, bukan di jalur pejalan kaki.
export const MARKET_SOUTH_SHOP_CENTER_Z = MARKET_SOUTH_SIDEWALK_BACK_Z + 2.65;
export const MARKET_SOUTH_SHOP_COLLIDER_FRONT_Z = MARKET_SOUTH_SIDEWALK_BACK_Z - 0.1;
export const MARKET_SOUTH_SHOP_COLLIDER_BACK_Z = MARKET_SOUTH_SHOP_CENTER_Z + 2.8;
// Fallback procedural lebih dalam dari model V4; rapatkan ke footprint yang sama.
export const MARKET_SOUTH_SHOP_FALLBACK_DEPTH_SCALE = 0.66;
export const MARKET_SOUTH_SELLER_Z = 17.35;

/** Vertices GLB V4 memakai koordinat dunia lama, bukan koordinat lokal ruko. */
export function getMarketShopAssetOffsetZ(centerZ: number, facing: 1 | -1): number {
  return centerZ - (facing === 1 ? 0.8 : 21.4);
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
