import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { sfx } from '../../audio/index.ts';
import { playActionJuice } from '../hud/actionJuice.ts';
import { shopSection, OWNER_FURNITURE_CATALOG, OWNER_FURNITURE_LIMIT, readOwnerFurniture } from '../../game/core/ownerFurniture.ts';
import { ownerMarketSkus, quoteOwnerMarketItem, buyOwnerFurnitureInMarket, type OwnerMarketShop } from '../../game/sideZone/ownerFurnitureMarket.ts';
import { MARKET_SHOP_INFO } from '../../game/sideZone/marketHours.ts';
import type { MarketShopModalHost } from './marketShopModal.ts';

export function renderMarketDestinationTabs(active: 'tenant' | 'owner'): string {
  return `<div class="owner-shop-tabs" style="margin-bottom:10px;" role="group" aria-label="Tujuan pembelian">
    <button type="button" class="btn-secondary" data-mkt-destination="tenant" aria-pressed="${active === 'tenant'}">🏠 Kamar Penghuni</button>
    <button type="button" class="btn-secondary" data-mkt-destination="owner" aria-pressed="${active === 'owner'}">🛋️ Rumah Juragan</button>
  </div>`;
}

export function bindMarketDestinationTabs(active: 'tenant' | 'owner', switchTab: () => void): void {
  document.querySelector<HTMLButtonElement>(`[data-mkt-destination="${active === 'owner' ? 'tenant' : 'owner'}"]`)
    ?.addEventListener('click', () => { sfx.playClick(); switchTab(); }, { once: true });
}

const mountLabel = { ceiling:'Plafon', floor: 'Lantai', surface: 'Meja, nakas atau rak', wall: 'Dinding', window: 'Jendela utama' };
export function renderMarketOwnerFurnitureRows(state: GameState, shop: OwnerMarketShop, affordableOnly: boolean): string {
  const inventory = readOwnerFurniture(state.ownerFurniture);
  let category = '';
  return ownerMarketSkus(shop).sort((a,b) => shopSection(a).localeCompare(shopSection(b))).map(sku => {
    const item = OWNER_FURNITURE_CATALOG[sku];
    const quote = quoteOwnerMarketItem(state, shop, sku);
    if (!quote.ok || (affordableOnly && !quote.canBuy)) return '';
    const owned = inventory.items.filter(p => p.sku === sku);
    const stored = owned.filter(p => !state.ownerDecor?.[p.id]).length;
    const heading = shopSection(sku) !== category ? `<h4 style="margin:6px 0 0;">${shopSection(sku)}</h4>` : '';
    category = shopSection(sku);
    return `${heading}<div class="card-row" style="justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;">
      <div style="flex:1;min-width:0;">
        <div style="font-weight:700;font-size:13.5px;color:#1c1917;">${item.name} <span class="pill-tag">Dimiliki: ${owned.length}</span></div>
        <div style="font-size:11.5px;color:#57534e;">${mountLabel[item.mount]} · Gudang: ${stored} · Terpasang: ${owned.length-stored}</div>
        ${quote.price < item.price ? `<small style="color:#b91c1c;"><s>${formatRp(item.price)}</s> · Promo</small>` : ''}
      </div>
      <button type="button" class="btn-success" data-mkt-owner-buy="${sku}" ${quote.canBuy ? '' : 'disabled'} style="min-height:44px;padding:7px 12px;font-size:12px;white-space:nowrap;">Beli (${formatRp(quote.price)})</button>
    </div>`;
  }).join('');
}

type OwnerShopHost = Pick<MarketShopModalHost, 'currentState' | 'openModal' | 'closeModal' | 'toast' | 'logBankTx' | 'syncAndSave' | 'refreshPhone'>;
interface OwnerShopOptions {
  affordableOnly: boolean;
  filterHtml: string;
  promoHtml: string;
  emptyHtml: string;
  reopen(): void;
  openTenant(): void;
}

export function openMarketOwnerFurnitureModal(host: OwnerShopHost, shop: OwnerMarketShop, options: OwnerShopOptions): void {
  const state = host.currentState();
  const inventory = readOwnerFurniture(state.ownerFurniture);
  const stored = inventory.items.filter(p => !state.ownerDecor?.[p.id]).length;
  const rows = renderMarketOwnerFurnitureRows(state, shop, options.affordableOnly);
  const full = inventory.items.length >= OWNER_FURNITURE_LIMIT || inventory.nextId > 999999999;
  const info = MARKET_SHOP_INFO[shop];
  host.openModal(`${info.emoji} ${info.name}`, `
    ${renderMarketDestinationTabs('owner')}
    <div style="margin-bottom:8px;">${options.promoHtml}</div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
      <div style="font-size:12px;color:#57534e;">Saldo: <b>${formatRp(state.money)}</b> · Furnitur: <b>${inventory.items.length}/${OWNER_FURNITURE_LIMIT}</b> · Gudang: <b>${stored}</b></div>
      ${options.filterHtml}
    </div>
    <p style="font-size:12px;margin:0 0 10px;color:#57534e;">${full ? 'Kapasitas penuh. Jual barang dari gudang terlebih dahulu.' : 'Tanpa ongkir. Barang masuk gudang Rumah Juragan; pasang lewat Dekor Rumah.'}</p>
    <div style="display:flex;flex-direction:column;gap:8px;">${rows || (full ? '' : options.emptyHtml)}</div>
    <div class="btn-row" style="margin-top:12px;"><button type="button" class="btn-secondary" id="btn-market-cat-close">Tutup</button></div>
  `);
  bindMarketDestinationTabs('owner', options.openTenant);
  document.querySelectorAll<HTMLButtonElement>('[data-mkt-owner-buy]').forEach(btn => {
    btn.addEventListener('click', () => {
      const result = buyOwnerFurnitureInMarket(host.currentState(), shop, btn.dataset.mktOwnerBuy ?? '');
      if (!result.ok) {
        sfx.playAlert();
        host.toast(result.reason, 'warn');
        options.reopen();
        return;
      }
      host.logBankTx(`Beli ${result.name} (Rumah Juragan · Pasar RT 04)`, -result.amount, 'belanja');
      sfx.playPlace();
      playActionJuice({ text: `🛍️ +1 ${result.name}`, tone: 'item' });
      host.syncAndSave();
      host.refreshPhone();
      host.toast(`🛍️ ${result.name} masuk gudang Rumah Juragan!`, 'ok');
      options.reopen();
    }, { once: true });
  });
  document.getElementById('btn-market-cat-close')?.addEventListener('click', () => host.closeModal(), { once: true });
}
