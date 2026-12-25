// Titik masuk pembangun fasad & etalase semua ruko Pasar RT 04.
// Pasar memilih builder sesuai jenis toko (bibit, pancing, mebel, elektronik,
// sanitasi, cat/dekor, atau pet shop) supaya tiap ruko punya wujud khasnya.

import type { MarketShopId } from '../../types';
import type { MarketShopContext } from './marketShopfrontKit';
import {
  buildElectronicsShopfront,
  buildFishingShopfront,
  buildFurnitureShopfront,
  buildSeedShopfront,
} from './marketShopfrontsNorth';
import {
  buildDecorMaterialShopfront,
  buildPetShopfront,
  buildSanitationShopfront,
} from './marketShopfrontsSouth';

const SHOPFRONT_BUILDERS: Readonly<Record<MarketShopId, (ctx: MarketShopContext) => void>> = {
  seed: buildSeedShopfront,
  fishing: buildFishingShopfront,
  furniture: buildFurnitureShopfront,
  electronics: buildElectronicsShopfront,
  sanitation: buildSanitationShopfront,
  decor_material: buildDecorMaterialShopfront,
  pet: buildPetShopfront,
};

/** Bangun fasad, etalase kaca, pintu, kanopi, & pajangan depan ruko `ctx.shop`. */
export function buildMarketShopfront(ctx: MarketShopContext): void {
  SHOPFRONT_BUILDERS[ctx.shop](ctx);
}
