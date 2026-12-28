// Obrolan penjual NPC di tiap kios Pasar Kampung RT 04: Juragan membeli barang
// dengan mengobrol ke penjualnya lalu memilih tombol beli yang membuka dagangan ruko itu.
// Murni (tanpa DOM/Three.js) supaya mudah dites.

import type { MarketShopId } from '../../types.ts';
import { isMarketCategoryOnPromo } from './marketRules.ts';

interface MarketSellerTalkSpec {
  readonly greeting: string;
  readonly buyLabel: string;
  readonly buySublabel: string;
}

const MARKET_SELLER_TALK: Readonly<Record<MarketShopId, MarketSellerTalkSpec>> = {
  seed: {
    greeting:
      'Mau tanam apa hari ini, Juragan? Sini, pilih bibit musim ini. Pupuknya juga ada.',
    buyLabel: '🌱 Beli Bibit & Pupuk',
    buySublabel: 'Buka dagangan Kios Bibit & Tani',
  },
  fishing: {
    greeting:
      'Mau ke danau, Juragan? Coba pegang dulu jorannya. Umpan dan tas juga ada, lho.',
    buyLabel: '🎣 Beli Joran, Umpan & Tas',
    buySublabel: 'Buka dagangan Toko Pancing & Tas',
  },
  furniture: {
    greeting:
      'Cari kasur buat anak kos, Juragan? Lihat-lihat dulu, ya. Nanti kami antar gratis.',
    buyLabel: '🛋️ Beli Furnitur & Mebel',
    buySublabel: 'Buka dagangan Toko Furnitur & Mebel',
  },
  electronics: {
    greeting:
      'Kamarnya gerah, Juragan? Ada kipas dan AC. Kalau mau pasang WiFi Pro atau lift juga bisa.',
    buyLabel: '❄️ Beli Elektronik & Fasilitas',
    buySublabel: 'Buka dagangan Toko Elektronik',
  },
  sanitation: {
    greeting:
      'Lagi beresin kamar mandi kos, ya? Pilih saja kloset, shower, atau wastafelnya. Ongkir ke gudang gratis, kok.',
    buyLabel: '🚿 Beli Perlengkapan Kamar Mandi',
    buySublabel: 'Buka dagangan Toko Sanitasi',
  },
  decor_material: {
    greeting:
      'Mau ganti suasana kos, Juragan? Coba pilih warna cat dulu, nanti kita cocokkan sama tanaman hiasnya.',
    buyLabel: '🎨 Beli Cat, Dekor & Material',
    buySublabel: 'Buka dagangan Toko Cat & Material',
  },
  pet: {
    greeting:
      'Mau kenalan sama kucing dan anjing kampung di sini, Juragan? Siapa tahu ada yang cocok buat diadopsi.',
    buyLabel: '🐾 Adopsi Peliharaan',
    buySublabel: 'Buka Pet Shop RT 04',
  },
};

/** Sapaan penjual saat Juragan mengobrol dengannya di depan tokonya. */
export function getMarketSellerGreeting(shop: MarketShopId): string {
  return MARKET_SELLER_TALK[shop].greeting;
}

/** Label tombol beli di dialog penjual (membuka dagangan ruko tempatnya menjaga). */
export function getMarketSellerBuyLabel(shop: MarketShopId): string {
  return MARKET_SELLER_TALK[shop].buyLabel;
}

/** Sub-label tombol beli: ingatkan Promo Harian -15% bila ruko ini sedang promo. */
export function getMarketSellerBuySublabel(shop: MarketShopId, day: number): string {
  const base = MARKET_SELLER_TALK[shop].buySublabel;
  return isMarketCategoryOnPromo(day, shop) ? `${base} · 🏷️ Promo -15% hari ini!` : base;
}
