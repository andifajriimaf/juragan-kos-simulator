import { ownerRoomSize } from '../../game/core/ownerRoom.ts';
import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import {
  OWNER_HOUSE_CATALOG, OWNER_HOUSE_KEYS, OWNER_HOUSE_TIER_LABELS,
  normalizeOwnerHouse, quoteOwnerHouseUpgrade, buyOwnerHouseUpgrade,
  type OwnerHouseKey, type OwnerHouseTier,
} from '../../game/core/ownerHouseProgress.ts';
import { openOwnerFurnitureShop } from './ownerFurnitureShop.ts';
import { sfx } from '../../audio/index.ts';

export interface OwnerHouseModalHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  onPurchased(label: string, amount: number): void;
  openDecorShop?: () => void;
  onFurnitureTrade?: (label: string, amount: number) => void;
  toast(message: string, variant?: 'ok' | 'warn' | 'danger'): void;
}

const TITLE = 'Renovasi Rumah Juragan';

function dimensions(tier: OwnerHouseTier) {
  const { width, depth } = ownerRoomSize(tier);
  return `${width.toFixed(1)} × ${depth.toFixed(1)} m`.replaceAll('.', ',');
}

export function renderOwnerHouseModal(state: GameState): string {
  const progress = normalizeOwnerHouse(state.ownerHouse);
  return `
    <div class="dialog-bubble"><strong>Rumah Lv. ${progress.house} · ${OWNER_HOUSE_TIER_LABELS[progress.house - 1]} · ${dimensions(progress.house)}</strong>
      <div>Saldo: ${formatRp(state.money)} · Renovasi pribadi, tidak mengubah kamar kos.</div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:8px;margin:8px 0">
      ${OWNER_HOUSE_KEYS.map((key) => {
        const item = OWNER_HOUSE_CATALOG[key];
        const current = progress[key];
        const quote = quoteOwnerHouseUpgrade(progress, key);
        const locked = key === 'lounge' && progress.house === 1;
        const detail = key === 'house'
          ? item.names.slice(0, current).join(' · ')
          : locked ? 'Belum tersedia' : item.names[current - 1];
        return `<div class="dialog-bubble" style="margin:0;min-width:0">
          <strong>${item.label} · Lv. ${locked ? '–' : current}/4</strong>
          <div style="font-size:12px;margin:4px 0">${detail}</div>
          ${quote.ok
            ? `<button class="btn-secondary" style="width:100%;min-height:44px" id="owner-house-upgrade-${key}" ${state.money < quote.price ? 'disabled' : ''}>${quote.name}<br>${formatRp(quote.price)}</button>`
            : `<div style="font-size:12px">${quote.reason}</div>`}
        </div>`;
      }).join('')}
    </div>
    <button class="btn-primary" id="owner-house-shop" style="width:100%;margin-bottom:8px">Toko Furnitur &amp; Gudang</button>
    <button class="btn-secondary" id="owner-house-close">Selesai</button>
  `;
}

function confirmUpgrade(host: OwnerHouseModalHost, key: OwnerHouseKey, target: OwnerHouseTier): void {
  const state = host.currentState();
  const quote = quoteOwnerHouseUpgrade(normalizeOwnerHouse(state.ownerHouse), key);
  if (!quote.ok || quote.target !== target || state.money < quote.price) {
    openOwnerHouseModal(host);
    return;
  }
  host.openModal(TITLE, `
    <div class="dialog-bubble">
      <strong>${OWNER_HOUSE_CATALOG[key].label}: ${quote.name} (Lv. ${target})</strong>
      <p>Biaya ${formatRp(quote.price)}. Saldo setelah renovasi: ${formatRp(state.money - quote.price)}.</p>
      <p>${key === 'house' ? `Rumah melebar ke kanan dan ke belakang hingga ${dimensions(target)}. Atur sekat lewat Perabot → Partisi.` : 'Furnitur baru langsung terpasang.'}</p>
    </div>
    <div style="display:flex;gap:8px;margin-top:8px">
      <button class="btn-primary" id="owner-house-confirm">Renovasi</button>
      <button class="btn-secondary" id="owner-house-back">Batal</button>
    </div>
  `);
  document.getElementById('owner-house-confirm')?.addEventListener('click', () => {
    const result = buyOwnerHouseUpgrade(host.currentState(), key, target);
    if (result.ok) {
      sfx.playClick();
      host.onPurchased(result.name, result.price);
      host.toast(`Renovasi selesai: ${result.name}!`, 'ok');
    } else {
      host.toast(result.reason, 'warn');
    }
    openOwnerHouseModal(host);
  }, { once: true });
  document.getElementById('owner-house-back')?.addEventListener('click', () => openOwnerHouseModal(host), { once: true });
}

export function openOwnerHouseModal(host: OwnerHouseModalHost): void {
  const state = host.currentState();
  host.openModal(TITLE, renderOwnerHouseModal(state));
  if (typeof document === 'undefined') return;
  const progress = normalizeOwnerHouse(state.ownerHouse);
  for (const key of OWNER_HOUSE_KEYS) {
    const quote = quoteOwnerHouseUpgrade(progress, key);
    if (!quote.ok) continue;
    document.getElementById(`owner-house-upgrade-${key}`)?.addEventListener('click', () => {
      sfx.playClick();
      confirmUpgrade(host, key, quote.target);
    }, { once: true });
  }
  const shop = document.getElementById('owner-house-shop');
  if (shop && host.openDecorShop) shop.addEventListener('click', host.openDecorShop, { once: true });
  else if (shop && host.onFurnitureTrade) shop.addEventListener('click', () => openOwnerFurnitureShop({
    ...host, onTrade: host.onFurnitureTrade!, back: () => openOwnerHouseModal(host),
  }), { once: true });
  else shop?.remove();
  document.getElementById('owner-house-close')?.addEventListener('click', () => host.closeModal(), { once: true });
}
