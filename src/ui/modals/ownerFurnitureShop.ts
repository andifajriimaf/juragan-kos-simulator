import { roomIcons } from '../../game/core/ownerRoomProducts.ts';
import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import {
  ROOM_ICONS, ROOM_MENUS, shopSection, OWNER_FURNITURE_CATALOG, OWNER_FURNITURE_LIMIT, readOwnerFurniture,
  buyOwnerFurniture, sellOwnerFurniture, resalePrice,
  type FurnitureSku, type OwnedId,
} from '../../game/core/ownerFurniture.ts';
import { sfx } from '../../audio/index.ts';

export interface FurnitureShopHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  onTrade(label: string, amount: number): void;
  toast(message: string, variant?: 'ok' | 'warn' | 'danger'): void;
  back(): void;
}
type Tab = 'catalog' | 'warehouse';
const TITLE = 'Toko Furnitur Juragan';
const categories = [...Object.keys(ROOM_MENUS), 'Furnitur', 'Elektronik', 'Dekorasi', 'Dinding'] as const;
const icons: Record<FurnitureSku, string> = { ...roomIcons,...ROOM_ICONS, lantern:'🏮', orchid:'🪻', rattanLamp:'💡', stool:'🪑', bed:'🛏️', desk:'🪵', chair:'🪑', wardrobe:'🚪', nightstand:'🗄️', bookshelf:'📚', fan:'🌬️', tv:'📺', desk_lamp:'💡', ac:'❄️', radio:'📻', laptop:'💻', plant:'🪴', rug:'🧶', hamper:'🧺', bin:'🗑️', beanbag:'🛋️', shoe_rack:'👟', wall_clock:'🕰️', family_photo:'🖼️', mirror:'🪞', curtains:'🪟', wall_shelf:'📚', painting:'🎨' };
const mountLabel = { ceiling:'Plafon', floor:'Lantai', surface:'Meja, nakas atau rak', wall:'Dinding', window:'Jendela utama' };

export function renderFurnitureShop(state: GameState, tab: Tab = 'catalog'): string {
  const inventory = readOwnerFurniture(state.ownerFurniture);
  const placed = inventory.items.filter(p => state.ownerDecor?.[p.id]).length;
  const stored = inventory.items.length - placed;
  return `<section class="owner-shop">
  <div class="owner-shop-header"><div><small>Saldo kamu</small><strong>${formatRp(state.money)}</strong></div><div><small>Furnitur dimiliki</small><strong>${inventory.items.length}/${OWNER_FURNITURE_LIMIT}</strong></div></div>
  <div class="owner-shop-tabs"><button class="btn-secondary" id="of-catalog" aria-pressed="${tab === 'catalog'}">Katalog</button><button class="btn-secondary" id="of-warehouse" aria-pressed="${tab === 'warehouse'}">Gudang (${stored})</button></div>
  ${tab === 'catalog' ? `<p class="owner-shop-note">Barang masuk gudang setelah dibeli. Pasang dan atur posisinya lewat Dekor Rumah.</p>
    ${categories.filter(category => Object.keys(OWNER_FURNITURE_CATALOG).some(id => shopSection(id as FurnitureSku) === category)).map(category => `<h4>${category}</h4><div class="owner-shop-grid">${Object.entries(OWNER_FURNITURE_CATALOG).filter(([id]) => shopSection(id as FurnitureSku) === category).map(([id,p]) => `
      <article class="owner-shop-card"><span class="owner-shop-icon" aria-hidden="true">${icons[id as FurnitureSku]}</span><strong>${p.name}</strong><small>${mountLabel[p.mount]} · ${Math.round(p.width * 100)} × ${Math.round(p.depth * 100)} cm · Dimiliki ${inventory.items.filter(q => q.sku === id).length}</small>
      <button class="btn-primary" id="of-buy-${id}" ${state.money < p.price || inventory.items.length >= OWNER_FURNITURE_LIMIT ? 'disabled' : ''}>Beli · ${formatRp(p.price)}</button></article>`).join('')}</div>`).join('')}` :
    `<p class="owner-shop-note">${stored} di gudang · ${placed} terpasang. Harga jual kembali 50% dari harga toko.</p>
    ${inventory.items.length ? inventory.items.map(p => `<article class="owner-shop-row"><span aria-hidden="true">${icons[p.sku]}</span><div><strong>${OWNER_FURNITURE_CATALOG[p.sku].name} #${p.id.slice(6)}</strong><small>${state.ownerDecor?.[p.id] ? 'Terpasang di rumah' : 'Di gudang'}</small></div><button class="btn-secondary" id="of-sell-${p.id}" ${state.ownerDecor?.[p.id] ? 'disabled' : ''}>Jual ${formatRp(resalePrice(p.sku))}</button></article>`).join('') : '<p>Gudang masih kosong. Pilih furnitur di katalog.</p>'}`}
  <button class="btn-secondary" id="of-back">Kembali ke renovasi</button>
  </section>`;
}

export function openOwnerFurnitureShop(host: FurnitureShopHost, tab: Tab = 'catalog'): void {
  host.openModal(TITLE, renderFurnitureShop(host.currentState(), tab));
  const bind = (id: string, action: () => void) => document.getElementById(id)?.addEventListener('click', action, { once: true });
  bind('of-catalog', () => openOwnerFurnitureShop(host, 'catalog'));
  bind('of-warehouse', () => openOwnerFurnitureShop(host, 'warehouse'));
  bind('of-back', host.back);
  const confirm = (label: string, price: number, action: () => ReturnType<typeof buyOwnerFurniture>, next: Tab) => {
    host.openModal(TITLE, `<div class="dialog-bubble"><strong>${label}</strong><p>${formatRp(price)}</p><p>${next === 'catalog' ? 'Barang akan masuk gudang.' : 'Barang akan dihapus permanen dari gudang.'}</p></div><button class="btn-primary" id="of-confirm">Konfirmasi</button> <button class="btn-secondary" id="of-cancel">Batal</button>`);
    bind('of-cancel', () => openOwnerFurnitureShop(host, next));
    bind('of-confirm', () => {
      const result = action();
      if (result.ok) {
        sfx.playClick();
        host.onTrade(result.name, next === 'catalog' ? -result.amount : result.amount);
        host.toast(next === 'catalog' ? 'Masuk gudang: ' + result.name : 'Terjual: ' + result.name, 'ok');
      } else host.toast(result.reason, 'warn');
      openOwnerFurnitureShop(host, next);
    });
  };
  if (tab === 'catalog') {
    for (const sku of Object.keys(OWNER_FURNITURE_CATALOG) as FurnitureSku[]) {
      const p = OWNER_FURNITURE_CATALOG[sku];
      bind('of-buy-' + sku, () => confirm('Beli ' + p.name + '?', p.price, () => buyOwnerFurniture(host.currentState(), sku), 'catalog'));
    }
  } else {
    for (const p of readOwnerFurniture(host.currentState().ownerFurniture).items) {
      bind('of-sell-' + p.id, () => confirm('Jual ' + OWNER_FURNITURE_CATALOG[p.sku].name + '?', resalePrice(p.sku), () => sellOwnerFurniture(host.currentState(), p.id as OwnedId), 'warehouse'));
    }
  }
}
