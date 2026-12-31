import { computeBulkRoomMaintenanceSummary } from '../../game/economy/roomRent.ts';
// Konfirmasi transaksi besar dalam HP Juragan; callback pembelian tetap menjadi
// sumber validasi dan mutasi state. Preview tidak pernah mengurangi saldo.
import type { GameState } from '../../types.ts';
import { FURNITURE_CATALOG, GLOBAL_UPGRADES, formatRp } from '../../data/data.ts';
import { computeOnlinePrice } from '../../game/sideZone/marketRules.ts';
import { escapeHtml } from '../html.ts';

export const LARGE_PURCHASE_RP = 500_000;

export interface PurchasePreview {
  key: string;
  title: string;
  cost: number;
  balance: number;
  consequence: string;
}

export function furniturePurchasePreview(st: GameState, roomIndex: number, id: string): PurchasePreview | null {
  const item = FURNITURE_CATALOG.find(x => x.id === id);
  const room = st.rooms[roomIndex];
  if (!item || !room || room.furniture[item.id]) return null;
  const quote = computeOnlinePrice(item.price);
  const cost = st.testMode ? 0 : quote.totalPrice;
  if (cost < LARGE_PURCHASE_RP) return null;
  return { key: `furniture:${room.id}:${item.id}`, title: `${item.name} · Kamar ${room.id}`,
    cost, balance: st.money, consequence: `Harga ${formatRp(quote.basePrice)} + ongkir ${formatRp(quote.shippingFee)}. Kurir mengantar besok.` };
}

export function upgradePurchasePreview(st: GameState, id: string): PurchasePreview | null {
  const item = GLOBAL_UPGRADES.find(x => x.id === id);
  if (!item || st.upgrades[item.id] || item.price < LARGE_PURCHASE_RP) return null;
  return { key: `upgrade:${item.id}`, title: item.name, cost: item.price, balance: st.money,
    consequence: `${item.description} · bonus rating +${item.ratingBonus.toFixed(2)}★.` };
}

export function maintenancePurchasePreview(st: GameState): PurchasePreview | null {
  const summary = computeBulkRoomMaintenanceSummary(st);
  const cost = st.testMode ? 0 : summary.totalCost;
  if (cost < LARGE_PURCHASE_RP) return null;
  return { key: `maintenance:${summary.brokenFurnitureCount}:${summary.brokenLampCount}`, title: 'Servis Semua Kamar',
    cost, balance: st.money, consequence: `${summary.brokenFurnitureCount} barang dan ${summary.brokenLampCount} lampu diperbaiki.` };
}

export function renderPurchasePreview(quote: PurchasePreview): string {
  return `<div class="purchase-copy"><strong>${escapeHtml(quote.title)}</strong>
    <p>${escapeHtml(quote.consequence)}</p></div>
    <div class="purchase-totals">Biaya <b>${formatRp(quote.cost)}</b><br>Saldo setelah <b>${formatRp(quote.balance - quote.cost)}</b></div>`;
}

// Simpan posisi daftar selama konfirmasi, termasuk saat harga atau saldo berubah.
const purchaseOrigins = new WeakMap<HTMLElement, { source: HTMLElement; top: number }>();

export function dismissPurchasePreview(root: HTMLElement): boolean {
  const panel = root.querySelector<HTMLElement>('[data-purchase-preview]');
  if (!panel) return false;
  const origin = purchaseOrigins.get(panel);
  const list = panel.parentElement;
  panel.remove();
  if (origin && list) {
    list.scrollTop = origin.top;
    if (root.contains(origin.source)) origin.source.focus({ preventScroll: true });
  }
  return true;
}

/** True hanya ketika aksi boleh diteruskan. Harga/target/saldo diperiksa ulang saat konfirmasi. */
export function approvePurchase(root: HTMLElement, source: HTMLElement, quote: PurchasePreview | null): boolean {
  if (!quote) return true;
  const signature = `${quote.key}:${quote.cost}:${quote.balance}`;
  const existing = root.querySelector<HTMLElement>('[data-purchase-preview]');
  if (source.dataset.confirmPurchase === signature && existing?.contains(source) && quote.balance >= quote.cost) {
    existing.remove();
    return true;
  }
  if (!root.contains(source)) return false;
  const origin = existing?.contains(source) ? purchaseOrigins.get(existing) : undefined;
  existing?.remove();
  // Tampilkan pratinjau selebar isi aplikasi, bukan di kartu produk yang sempit.
  const container = root.querySelector<HTMLElement>('.phone-scroll-body, .phone-shop-body, .phone-home') ?? root;
  const panel = document.createElement('div');
  panel.className = 'hp-card';
  panel.style.flex = '0 0 auto';
  panel.setAttribute('data-purchase-preview', '1');
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Konfirmasi pembelian');
  panel.innerHTML = renderPurchasePreview(quote);
  const actions = document.createElement('div');
  actions.className = 'hp-tools';
  const confirm = document.createElement('button');
  confirm.type = 'button';
  // Gunakan atribut aksi asli agar event delegation dan guard produksi tetap berlaku.
  for (const key of ['shopBuy', 'shopUpg', 'batchMaintain', 'quickAction'] as const) {
    const value = source.dataset[key];
    if (value !== undefined) confirm.dataset[key] = value;
  }
  confirm.dataset.confirmPurchase = signature;
  confirm.textContent = quote.balance >= quote.cost ? 'Konfirmasi' : 'Saldo kurang';
  confirm.disabled = quote.balance < quote.cost;
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.setAttribute('data-cancel-purchase', '1');
  cancel.textContent = 'Batal';
  actions.append(confirm, cancel);
  panel.append(actions);
  purchaseOrigins.set(panel, origin ?? { source, top: container.scrollTop });
  container.prepend(panel);
  panel.scrollIntoView({ block: 'start', behavior: 'instant' });
  return false;
}
