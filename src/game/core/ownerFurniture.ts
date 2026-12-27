import type { GameState } from '../../types.ts';
import type { Layout } from './ownerDecor.ts';

export const OWNER_FURNITURE_CATALOG = {
  plant: { name: 'Monstera terakota', category: 'Dekorasi', price: 65000, width: .44, depth: .4, solid: true, flat: false },
  rug: { name: 'Karpet tenun kecil', category: 'Dekorasi', price: 95000, width: 1.44, depth: .93, solid: false, flat: true },
  chair: { name: 'Kursi kayu', category: 'Furnitur', price: 125000, width: .46, depth: .46, solid: true, flat: false },
  nightstand: { name: 'Nakas kayu', category: 'Furnitur', price: 160000, width: .46, depth: .4, solid: true, flat: false },
  wardrobe: { name: 'Lemari kayu', category: 'Furnitur', price: 380000, width: .64, depth: 1.22, solid: true, flat: false },
  fan: { name: 'Kipas retro', category: 'Elektronik', price: 175000, width: .5, depth: .5, solid: true, flat: false },
  hamper: { name: 'Keranjang anyaman', category: 'Dekorasi', price: 45000, width: .5, depth: .5, solid: true, flat: false },
  bin: { name: 'Tempat sampah mini', category: 'Dekorasi', price: 25000, width: .25, depth: .25, solid: false, flat: false },
} as const;
export type FurnitureSku = keyof typeof OWNER_FURNITURE_CATALOG;
export type OwnedId = `owned-${number}`;
export interface OwnedFurniture { id: OwnedId; sku: FurnitureSku }
export interface OwnerFurnitureInventory { nextId: number; items: OwnedFurniture[] }
export const OWNER_FURNITURE_LIMIT = 30;
export const isOwnedId = (id: string): id is OwnedId => /^owned-[1-9]\d{0,8}$/.test(id);
const isSku = (sku: unknown): sku is FurnitureSku =>
  typeof sku === 'string' && Object.hasOwn(OWNER_FURNITURE_CATALOG, sku);

export function readOwnerFurniture(raw: unknown): OwnerFurnitureInventory {
  const items: OwnedFurniture[] = [];
  let nextId = 1;
  if (raw && typeof raw === 'object') {
    if ('nextId' in raw && typeof raw.nextId === 'number' && Number.isSafeInteger(raw.nextId) &&
        raw.nextId > 0 && raw.nextId <= 1000000000) nextId = raw.nextId;
    if ('items' in raw && Array.isArray(raw.items)) {
      const seen = new Set<string>();
      for (const p of raw.items) {
        if (items.length >= OWNER_FURNITURE_LIMIT) break;
        if (!p || typeof p.id !== 'string' || !isOwnedId(p.id) || !isSku(p.sku) || seen.has(p.id)) continue;
        seen.add(p.id);
        items.push({ id: p.id, sku: p.sku });
        nextId = Math.max(nextId, Number(p.id.slice(6)) + 1);
      }
    }
  }
  return { nextId, items };
}

export function filterOwnedLayout(layout: Layout, inventory: OwnerFurnitureInventory): Layout {
  const valid = new Set(inventory.items.map(p => p.id));
  return Object.fromEntries(Object.entries(layout).filter(([id]) => !isOwnedId(id) || valid.has(id)));
}
type Wallet = Pick<GameState, 'money' | 'ownerDecor' | 'ownerFurniture'>;
type Trade = { ok: true; name: string; amount: number } | { ok: false; reason: string };
export const resalePrice = (sku: FurnitureSku) => Math.floor(OWNER_FURNITURE_CATALOG[sku].price / 2);
export function buyOwnerFurniture(state: Wallet, sku: FurnitureSku): Trade {
  if (!isSku(sku)) return { ok: false, reason: 'Barang tidak tersedia.' };
  const inventory = readOwnerFurniture(state.ownerFurniture);
  const item = OWNER_FURNITURE_CATALOG[sku];
  if (inventory.items.length >= OWNER_FURNITURE_LIMIT || inventory.nextId > 999999999)
    return { ok: false, reason: 'Kapasitas furnitur penuh.' };
  if (!Number.isFinite(state.money) || state.money < item.price) return { ok: false, reason: 'Saldo tidak cukup.' };
  const id: OwnedId = `owned-${inventory.nextId}`;
  state.ownerFurniture = { nextId: inventory.nextId + 1, items: [...inventory.items, { id, sku }] };
  state.money -= item.price;
  return { ok: true, name: item.name, amount: item.price };
}

export function sellOwnerFurniture(state: Wallet, id: OwnedId): Trade {
  const inv = readOwnerFurniture(state.ownerFurniture);
  const item = inv.items.find(p => p.id === id);
  if (!item) return { ok: false, reason: 'Barang tidak ditemukan.' };
  if (state.ownerDecor?.[id]) return { ok: false, reason: 'Simpan barang ke gudang lewat Dekor terlebih dahulu.' };
  if (!Number.isFinite(state.money)) return { ok: false, reason: 'Saldo tidak valid.' };
  const amount = resalePrice(item.sku);
  state.ownerFurniture = { ...inv, items: inv.items.filter(p => p.id !== id) };
  state.money += amount;
  return { ok: true, name: OWNER_FURNITURE_CATALOG[item.sku].name, amount };
}
