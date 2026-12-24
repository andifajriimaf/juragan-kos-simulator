// Interaksi papan pemberitahuan di depan ruko Pasar RT 04 saat tokonya tutup.
// Meneruskan ke modal toko (yang menampilkan "Toko Belum Buka / Toko Sudah Tutup").

import type { InteractableInfo, MarketShopId } from '../../types.ts';
import { sfx } from '../../audio/index.ts';

export interface MarketShopNoticeHost {
  openMarketShop(shop: MarketShopId): void;
}

/** Papan "Toko Tutup / Belum Buka" di depan ruko: buka kartu info jam buka tokonya. */
export function performMarketShopNoticeInteraction(host: MarketShopNoticeHost, target: InteractableInfo): void {
  const shop = target.marketShop;
  if (!shop) return;
  sfx.playClick();
  host.openMarketShop(shop);
}
