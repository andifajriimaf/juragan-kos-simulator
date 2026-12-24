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
      'Mampir Juragan! Bibit sayur musiman & Pupuk Subur Kios Bibit & Tani RT 04 lagi lengkap — mau tanam apa di kebun hari ini?',
    buyLabel: '🌱 Beli Bibit & Pupuk',
    buySublabel: 'Buka dagangan Kios Bibit & Tani',
  },
  fishing: {
    greeting:
      'Halo Juragan! Joran Pemula, Joran Pro, umpan, sampai upgrade Tas ada semua di Toko Pancing & Tas RT 04.',
    buyLabel: '🎣 Beli Joran, Umpan & Tas',
    buySublabel: 'Buka dagangan Toko Pancing & Tas',
  },
  furniture: {
    greeting:
      'Silakan mampir, Juragan! Kasur, meja, lemari, sampai springbed mewah Toko Furnitur & Mebel semua 0% ongkir.',
    buyLabel: '🛋️ Beli Furnitur & Mebel',
    buySublabel: 'Buka dagangan Toko Furnitur & Mebel',
  },
  electronics: {
    greeting:
      'Butuh kipas, AC, WiFi Pro, sampai lift, Juragan? Semua elektronik & fasilitas pintar ada di Toko Elektronik RT 04!',
    buyLabel: '❄️ Beli Elektronik & Fasilitas',
    buySublabel: 'Buka dagangan Toko Elektronik',
  },
  sanitation: {
    greeting:
      'Kloset, shower, atau wastafel buat kamar mandi kos? Toko Sanitasi RT 04 siap antar 0% ongkir ke gudang, Juragan!',
    buyLabel: '🚿 Beli Perlengkapan Kamar Mandi',
    buySublabel: 'Buka dagangan Toko Sanitasi',
  },
  decor_material: {
    greeting:
      'Mau cat fasad, tema kos, tanaman hias, atau renovasi? Toko Cat, Dekor & Material RT 04 lengkap semua, Juragan!',
    buyLabel: '🎨 Beli Cat, Dekor & Material',
    buySublabel: 'Buka dagangan Toko Cat & Material',
  },
  pet: {
    greeting:
      'Cari teman bulu buat halaman kos? Pet Shop RT 04 ada Kucing Kampung & Anjing Kampung yang siap diadopsi, Juragan!',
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
