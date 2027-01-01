import { computeBulkRoomMaintenanceSummary } from '../../game/economy/roomRent.ts';
// Konfirmasi transaksi besar dalam HP Juragan; callback pembelian tetap menjadi
// sumber validasi dan mutasi state. Preview tidak pernah mengurangi saldo.
import type { GameState } from '../../types.ts';
import { FURNITURE_CATALOG, GLOBAL_UPGRADES, formatRp } from '../../data/data.ts';
import { computeOnlinePrice, DECOR_PLANT_LABELS, DECOR_PLANT_PRICES, type DeliveryMode } from '../../game/sideZone/marketRules.ts';
import { escapeHtml } from '../html.ts';

export const LARGE_PURCHASE_RP = 500_000;

export interface PurchasePreview {
  key: string;
  title: string;
  cost: number;
  balance: number;
  consequence: string;
  delivery?: { mode: DeliveryMode; regular: number; instant: number };
}

function onlinePreview(st: GameState, key: string, title: string, price: number, mode: DeliveryMode): PurchasePreview {
  const base = st.testMode ? 0 : price;
  const regular = computeOnlinePrice(base);
  const instant = computeOnlinePrice(base, 'instant');
  return {
    key: `${key}:${mode}`, title, balance: st.money,
    cost: mode === 'instant' ? instant.totalPrice : regular.totalPrice,
    consequence: `Harga ${formatRp(base)} · Pilih ongkir`,
    delivery: { mode, regular: regular.shippingFee, instant: instant.shippingFee },
  };
}

export function furniturePurchasePreview(st: GameState, roomIndex: number, id: string, mode: DeliveryMode = 'regular'): PurchasePreview | null {
  const item = FURNITURE_CATALOG.find(x => x.id === id);
  const room = st.rooms[roomIndex];
  if (!item || !room || room.furniture[item.id]) return null;
  return onlinePreview(st, `furniture:${room.id}:${item.id}`, `${item.name} · Kamar ${room.id}`, item.price, mode);
}

export function plantPurchasePreview(st: GameState, kind: 'bonsai' | 'maple', mode: DeliveryMode): PurchasePreview {
  return onlinePreview(st, `plant:${kind}`, DECOR_PLANT_LABELS[kind], DECOR_PLANT_PRICES[kind], mode);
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
  if (quote.delivery) {
    const { mode, regular, instant } = quote.delivery;
    const rest = quote.balance - quote.cost;
    return `<div class="purchase-copy"><strong>${escapeHtml(quote.title)}</strong>
      <div>Saldo awal ${formatRp(quote.balance)}</div><div>${quote.consequence}</div></div>
      <div class="delivery-choices" role="group" aria-label="Pilih pengiriman">
        <button type="button" data-delivery="regular" aria-pressed="${mode === 'regular'}">Besok pagi<br>+${formatRp(regular)}</button>
        <button type="button" data-delivery="instant" aria-pressed="${mode === 'instant'}">Instan<br>+${formatRp(instant)}</button>
      </div>
      <div class="purchase-totals" aria-live="polite">Total <b>${formatRp(quote.cost)}</b> · ${rest < 0 ? 'Kurang' : 'Saldo setelah'} <b>${formatRp(Math.abs(rest))}</b></div>`;
  }
  return `<div class="purchase-copy"><strong>${escapeHtml(quote.title)}</strong>
    <p>Saldo awal ${formatRp(quote.balance)}</p><p>${escapeHtml(quote.consequence)}</p></div>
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
  const options = panel.querySelectorAll<HTMLButtonElement>('[data-delivery]');
  for (const key of ['shopBuy', 'buyPlant', 'shopUpg', 'batchMaintain', 'quickAction'] as const) {
    const value = source.dataset[key];
    if (value === undefined) continue;
    confirm.dataset[key] = value;
    options.forEach(button => { button.dataset[key] = value; });
  }
  if (quote.delivery) confirm.dataset.delivery = quote.delivery.mode;
  confirm.dataset.confirmPurchase = signature;
  confirm.textContent = quote.balance < quote.cost ? 'Saldo kurang' : quote.delivery ? 'Bayar' : 'Konfirmasi';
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
  if (quote.delivery) panel.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
  return false;
}
