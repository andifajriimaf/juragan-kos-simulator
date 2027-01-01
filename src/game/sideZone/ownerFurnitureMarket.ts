// Katalog Rumah Juragan di ruko existing; gudangnya sama dengan toko rumah di HP.
import type { GameState } from '../../types.ts';
import {
  OWNER_FURNITURE_CATALOG, OWNER_FURNITURE_LIMIT, buyOwnerFurniture,
  readOwnerFurniture, type FurnitureSku,
} from '../core/ownerFurniture.ts';
import { applyMarketDailyPromoPrice } from './marketRules.ts';
import { isMarketShopOpen } from './marketHours.ts';

export type OwnerMarketShop = 'furniture' | 'electronics' | 'decor_material';
const SHOP_CATEGORIES: Record<OwnerMarketShop, readonly string[]> = {
  furniture: ['Furnitur','Kamar mandi','Dapur','Ruang keluarga','Kamar tidur'],
  electronics: ['Elektronik'],
  decor_material: ['Dekorasi', 'Dinding'],
};

export function ownerMarketSkus(shop: OwnerMarketShop): FurnitureSku[] {
  return (Object.keys(OWNER_FURNITURE_CATALOG) as FurnitureSku[])
    .filter(sku => SHOP_CATEGORIES[shop].includes(OWNER_FURNITURE_CATALOG[sku].category));
}

type MarketWallet = Pick<GameState, 'day' | 'timeOfDay' | 'money' | 'ownerFurniture' | 'ownerDecor'>;

export function quoteOwnerMarketItem(state: MarketWallet, shop: OwnerMarketShop, sku: string) {
  const itemSku = ownerMarketSkus(shop).find(id => id === sku);
  if (!itemSku) return { ok: false, reason: 'Barang tidak tersedia di toko ini.' } as const;
  const price = applyMarketDailyPromoPrice(OWNER_FURNITURE_CATALOG[itemSku].price, state.day, shop);
  const inventory = readOwnerFurniture(state.ownerFurniture);
  const reason = !isMarketShopOpen(shop, state.timeOfDay) ? 'Toko sedang tutup.'
    : inventory.items.length >= OWNER_FURNITURE_LIMIT || inventory.nextId > 999999999 ? 'Kapasitas furnitur penuh.'
    : !Number.isFinite(state.money) || state.money < price ? 'Saldo tidak cukup.' : '';
  return { ok: true, sku: itemSku, price, canBuy: !reason, reason } as const;
}

export function buyOwnerFurnitureInMarket(state: MarketWallet, shop: OwnerMarketShop, sku: string) {
  const quote = quoteOwnerMarketItem(state, shop, sku);
  if (!quote.ok || !quote.canBuy) return { ok: false, reason: quote.reason } as const;
  return buyOwnerFurniture(state, quote.sku, quote.price);
}
