// Tas Juragan mengelompokkan barang sejenis tanpa mengubah kapasitas.
import type { ExpansionBagItemId, FishingCatchId, GameState, GardenCropId } from '../../types.ts';
import {
  consumeFishFromBag,
  discardTrashFromBag,
  FISHING_CATCH_LIST,
  getFishBagStock,
} from '../../game/sideZone/fishingRules.ts';
import {
  consumeGardenHarvestFromBag,
  GARDEN_CROP_LIST,
  getGardenGoldHarvestBagStock,
  getGardenHarvestBagStock,
  getGoldHarvestPrice,
} from '../../game/sideZone/gardenRules.ts';
import {
  consumeExpansionHarvestFromBag,
  EXPANSION_BAG_ITEM_IDS,
  EXPANSION_BAG_ITEM_SPECS,
  getExpansionBagUnitPrice,
  getExpansionHarvestBagStock,
} from '../../game/sideZone/leftLotExpansionRules.ts';
import {
  depositAllFromBagToShippingBin,
  getBagStatus,
  getTotalShippableInBag,
} from '../../game/sideZone/bagRules.ts';
import { getEstimatedShippingUnitPrice } from '../../game/sideZone/shippingBinRules.ts';
import { formatRp } from '../../data/data.ts';
import { sfx } from '../../audio/index.ts';

export interface LeftLotBagModalHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  openShopModal(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
}

const CROP_EMOJI: Readonly<Record<GardenCropId, string>> = {
  kangkung: '🥬',
  cabai: '🌶️',
  tomat: '🍅',
  jagung: '🌽',
  sawi: '🥬',
  wortel: '🥕',
};

interface BagSlot {
  kind: 'garden' | 'garden_gold' | 'fish' | 'expansion';
  id: GardenCropId | FishingCatchId | ExpansionBagItemId;
  name: string;
  emoji: string;
  qty: number;
  label: string;
  price: number | null;
}

function bagSlots(st: GameState): BagSlot[] {
  const slots: BagSlot[] = [];
  const garden = getGardenHarvestBagStock(st);
  const gold = getGardenGoldHarvestBagStock(st);
  for (const spec of GARDEN_CROP_LIST) {
    const { id, name } = spec;
    const crop = { id, name, emoji: CROP_EMOJI[id] };
    if (garden[id]) slots.push({ ...crop, kind: 'garden', qty: garden[id], label: 'Kebun', price: spec.sellPrice });
    if (gold[id]) slots.push({ ...crop, kind: 'garden_gold', qty: gold[id], label: '★ Emas · 1,5×', price: getGoldHarvestPrice(spec) });
  }
  const expansion = getExpansionHarvestBagStock(st);
  for (const id of EXPANSION_BAG_ITEM_IDS) {
    if (!expansion[id]) continue;
    const { name, emoji, isProcessed } = EXPANSION_BAG_ITEM_SPECS[id];
    slots.push({ kind: 'expansion', id, name, emoji, qty: expansion[id],
      label: isProcessed ? 'Olahan 2×' : 'Ekspansi', price: getExpansionBagUnitPrice(st, id) });
  }
  const fish = getFishBagStock(st);
  for (const spec of FISHING_CATCH_LIST) {
    const { id, name, emoji } = spec;
    if (fish[id]) slots.push({ kind: 'fish', id, name, emoji, qty: fish[id],
      label: spec.isTrash ? 'Rongsokan' : spec.rarity, price: spec.isTrash ? null : spec.sellPrice });
  }
  return slots;
}

export function openLeftLotBagModal(host: LeftLotBagModalHost): void {
  let selected: BagSlot | undefined;
  const render = () => {
    const st = host.currentState();
    const bag = getBagStatus(st);
    const slots = bagSlots(st);
    const totalShippable = getTotalShippableInBag(st);
    const next = bag.nextLevel;
    const cells = slots.map((slot) => `
      <button class="bag-slot" aria-label="${slot.name}, ${slot.label}, ${slot.qty}">
        ${slot.kind === 'garden_gold' ? '<b>★</b>' : ''}
        ${slot.emoji}<span>×${slot.qty}</span>
      </button>`).join('');
    const html = `
      <div class="bag-summary">
        <strong>${bag.name} · Lv.${bag.level}</strong>
        <progress value="${bag.used}" max="${bag.capacity}" aria-label="Isi tas"></progress>
        <strong>${bag.isFull ? 'Penuh ' : ''}${bag.used}/${bag.capacity}</strong>
      </div>
      ${slots.length ? `
        <div class="bag-content">
          <div class="bag-grid">${cells}</div>
          <div class="bag-detail">
            <div aria-live="polite"></div>
            <button data-bag-act=""></button>
          </div>
        </div>` : '<div class="bag-empty">Tas masih kosong. Yuk, panen atau mancing!</div>'}
      <div class="modal-sticky-footer bag-footer">
        ${next ? `<button id="bag-open-shop" class="btn-secondary" title="${next.name} · Pasar RT 04">Tas ${next.capacity} slot · ${formatRp(next.price)}</button>` : ''}
        ${totalShippable ? `<button id="bag-ship-all" class="btn-primary">Setor Semua (${totalShippable})</button>` : ''}
        <button id="bag-close" class="btn-secondary">Tutup</button>
      </div>
    `;

    host.openModal('🎒 Tas Juragan', html);
    const el = document.getElementById('modal-body') ?? document;
    const buttons = el.querySelectorAll<HTMLButtonElement>('.bag-slot');
    const detail = el.querySelector('.bag-detail div');
    const action = el.querySelector<HTMLButtonElement>('[data-bag-act]');
    const select = (index: number) => {
      const slot = slots[index];
      if (!slot || !detail || !action) return;
      selected = slot;
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(index === i)));
      const discard = slot.price === null;
      const hint = slot.price === null ? 'Tidak bisa dijual' :
        `~${formatRp(getEstimatedShippingUnitPrice(slot.price))}/item<br>Cair besok pagi`;
      detail.innerHTML = `<small>${slot.label}</small><strong>${slot.name} ×${slot.qty}</strong>${hint}`;
      action.dataset.bagKind = slot.kind;
      action.dataset.bagId = slot.id;
      action.dataset.bagAct = discard ? 'discard' : 'ship';
      action.className = discard ? 'btn-secondary' : 'btn-primary';
      action.textContent = discard ? 'Buang 1' : '📦 Setor 1';
    };
    buttons.forEach((button, i) => button.addEventListener('click', () => select(i)));
    const current = slots.findIndex(slot => slot.kind === selected?.kind && slot.id === selected.id);
    select(Math.max(0, current));
    if (current > 0) buttons[current]?.scrollIntoView({ block: 'nearest' });
    el.querySelector<HTMLButtonElement>('#bag-close')?.addEventListener('click', () => {
      host.closeModal();
    });
    el.querySelector<HTMLButtonElement>('#bag-open-shop')?.addEventListener('click', () => {
      host.closeModal();
      host.openShopModal();
    });
    el.querySelector<HTMLButtonElement>('#bag-ship-all')?.addEventListener('click', () => {
      const res = depositAllFromBagToShippingBin(host.currentState());
      if (!res.ok) {
        host.toast(res.reason ?? 'Tidak ada hasil panen atau ikan segar di Tas.', 'warn');
        return;
      }
      sfx.playShippingBox();
      host.toast(`${res.totalMoved} item dari Tas masuk Kotak Kirim — Bang Ucok jemput besok pagi!`, 'ok');
      host.syncAndSave();
      render();
    });
    el.querySelectorAll<HTMLButtonElement>('[data-bag-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.bagKind;
        const act = btn.dataset.bagAct;
        const id = btn.dataset.bagId;
        if (!kind || !act || !id) return;
        const cur = host.currentState();
        if (kind === 'fish') {
          const fishId = id as FishingCatchId;
          if (act === 'ship') {
            const res = consumeFishFromBag(cur, fishId, 'shipping_bin', 1);
            if (!res.ok) {
              host.toast(res.reason ?? 'Gagal setor ke Kotak Kirim.', 'warn');
              return;
            }
            sfx.playShippingBox();
            host.toast(`${res.catchSpec?.name ?? 'Ikan'} dimasukkan ke Kotak Kirim!`, 'ok');
          } else if (act === 'discard') {
            const res = discardTrashFromBag(cur, fishId);
            if (!res.ok) {
              host.toast(res.reason ?? 'Gagal membuang rongsokan.', 'warn');
              return;
            }
            sfx.playClick();
            host.toast(`${res.catchSpec?.name ?? 'Rongsokan'} dibuang dari Tas.`, 'ok');
          }
        } else if ((kind === 'garden' || kind === 'garden_gold') && act === 'ship') {
          const isGold = kind === 'garden_gold';
          const res = consumeGardenHarvestFromBag(cur, id as GardenCropId, 'shipping_bin', 1, isGold);
          if (!res.ok) {
            host.toast(res.reason ?? 'Gagal setor panen kebun ke Kotak Kirim.', 'warn');
            return;
          }
          sfx.playShippingBox();
          host.toast(`${res.crop?.name ?? 'Hasil kebun'}${isGold ? ' ★ Emas' : ''} dimasukkan ke Kotak Kirim!`, 'ok');
        } else if (kind === 'expansion' && act === 'ship') {
          const itemId = id as ExpansionBagItemId;
          const res = consumeExpansionHarvestFromBag(cur, itemId, 1);
          if (!res.ok) {
            host.toast(res.reason ?? 'Gagal setor hasil ekspansi ke Kotak Kirim.', 'warn');
            return;
          }
          sfx.playShippingBox();
          host.toast(`${EXPANSION_BAG_ITEM_SPECS[itemId].name} dimasukkan ke Kotak Kirim!`, 'ok');
        }
        host.syncAndSave();
        render();
      });
    });
  };

  render();
}
