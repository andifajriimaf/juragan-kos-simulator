// Modal ringkas Kotak Kirim (Shipping Bin) Lahan Kiri:
// pemain menyetor sendiri hasil panen kebun, hasil panen ekspansi/olahan, & ikan dari Tas
// (per item maupun "Setor Semua Hasil Panen & Ikan dari Tas"), dengan rincian bonus
// pengepul Bang Ucok (+15%) & borongan (+10% bila >= 3 item) yang cair besok pagi.

import type { ExpansionBagItemId, FishingCatchId, GameState, GardenCropId } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { escapeHtml } from '../html.ts';
import {
  SHIPPING_BIN_BULK_THRESHOLD,
  calculateShippingBinPayout,
  ensureLeftLotShippingBin,
  getAlbumCollectorBonusRate,
  getDailyHotItem,
} from '../../game/sideZone/shippingBinRules.ts';
import {
  consumeFishFromBag,
  FISHING_CATCH_LIST,
  getFishBagStock,
} from '../../game/sideZone/fishingRules.ts';
import {
  consumeGardenHarvestFromBag,
  GARDEN_CROP_LIST,
  getGardenGoldHarvestBagStock,
  getGardenHarvestBagStock,
} from '../../game/sideZone/gardenRules.ts';
import {
  consumeExpansionHarvestFromBag,
  EXPANSION_BAG_ITEM_IDS,
  EXPANSION_BAG_ITEM_SPECS,
  getExpansionHarvestBagStock,
} from '../../game/sideZone/leftLotExpansionRules.ts';
import {
  depositAllFromBagToShippingBin,
  getBagStatus,
  getTotalShippableInBag,
} from '../../game/sideZone/bagRules.ts';
import { sfx } from '../../audio/index.ts';
import { playActionJuice } from '../hud/actionJuice.ts';

export interface LeftLotShippingBinModalHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  openBagModal?: () => void;
  toast?: (msg: string, tone?: 'ok' | 'warn' | 'danger') => void;
  syncAndSave?: () => void;
}

const CROP_EMOJI: Readonly<Record<GardenCropId, string>> = {
  kangkung: '🥬',
  cabai: '🌶️',
  tomat: '🍅',
  jagung: '🌽',
  sawi: '🥬',
  wortel: '🥕',
};

export function openLeftLotShippingBinModal(host: LeftLotShippingBinModalHost): void {
  const st = host.currentState();
  const bin = ensureLeftLotShippingBin(st);
  const hotItem = getDailyHotItem(st.day, st);
  const tomorrow = getDailyHotItem(st.day + 1, st);
  const albumRate = getAlbumCollectorBonusRate(st);
  const quote = calculateShippingBinPayout(bin, st.day, albumRate, st);
  const bag = getBagStatus(st);
  const totalShippable = getTotalShippableInBag(st);

  const fishStock = getFishBagStock(st);
  const gardenStock = getGardenHarvestBagStock(st);
  const gardenGoldStock = getGardenGoldHarvestBagStock(st);
  const expStock = getExpansionHarvestBagStock(st);

  const bagRows: string[] = [];
  for (let i = 0; i < GARDEN_CROP_LIST.length; i++) {
    const spec = GARDEN_CROP_LIST[i];
    const qty = gardenStock[spec.id];
    if (qty > 0) {
      bagRows.push(`
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:4px 7px;border-radius:7px;background:#ffffff;border:1px solid #bae6fd;font-size:11.5px;">
          <span>${CROP_EMOJI[spec.id]} <b>${escapeHtml(spec.name)}</b> ×${qty}</span>
          <button data-ship-kind="garden" data-ship-id="${spec.id}" class="btn-secondary" style="padding:3px 8px;font-size:11px;">📦 Setor 1</button>
        </div>
      `);
    }
    const gQty = gardenGoldStock[spec.id];
    if (gQty > 0) {
      bagRows.push(`
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:4px 7px;border-radius:7px;background:#fefce8;border:1px solid #fde047;font-size:11.5px;">
          <span>${CROP_EMOJI[spec.id]} <b>${escapeHtml(spec.name)} ★ Emas</b> ×${gQty}</span>
          <button data-ship-kind="garden_gold" data-ship-id="${spec.id}" class="btn-secondary" style="padding:3px 8px;font-size:11px;">📦 Setor 1</button>
        </div>
      `);
    }
  }
  for (let i = 0; i < EXPANSION_BAG_ITEM_IDS.length; i++) {
    const id = EXPANSION_BAG_ITEM_IDS[i];
    const qty = expStock[id];
    if (qty <= 0) continue;
    const spec = EXPANSION_BAG_ITEM_SPECS[id];
    bagRows.push(`
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:4px 7px;border-radius:7px;background:#ffffff;border:1px solid #bae6fd;font-size:11.5px;">
        <span>${spec.emoji} <b>${escapeHtml(spec.name)}</b> ×${qty}</span>
        <button data-ship-kind="expansion" data-ship-id="${spec.id}" class="btn-secondary" style="padding:3px 8px;font-size:11px;">📦 Setor 1</button>
      </div>
    `);
  }
  for (let i = 0; i < FISHING_CATCH_LIST.length; i++) {
    const spec = FISHING_CATCH_LIST[i];
    if (spec.isTrash) continue;
    const qty = fishStock[spec.id];
    if (qty <= 0) continue;
    bagRows.push(`
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:4px 7px;border-radius:7px;background:#ffffff;border:1px solid #bae6fd;font-size:11.5px;">
        <span>${spec.emoji} <b>${escapeHtml(spec.name)}</b> ×${qty}</span>
        <button data-ship-kind="fish" data-ship-id="${spec.id}" class="btn-secondary" style="padding:3px 8px;font-size:11px;">📦 Setor 1</button>
      </div>
    `);
  }

  let itemsHtml = '';
  if (bin.items.length === 0) {
    itemsHtml = `
      <div style="padding:10px;border-radius:10px;background:#fafaf9;border:1px dashed #d6d3d1;font-size:12.5px;color:#57534e;">
        Kotak kirim masih kosong. Setor hasil <b>panen kebun</b>, <b>panen lahan ekspansi</b>, atau <b>ikan dari Tas</b> ke sini — setiap pagi saat ganti hari, <b>Bang Ucok</b> otomatis menjemput & membayar dengan harga pengepul <b>+15%</b> (jadi <b>+25%</b> kalau setor ≥${SHIPPING_BIN_BULK_THRESHOLD} item sekaligus!).
      </div>
    `;
  } else {
    const rows = bin.items
      .map((it) => {
        const icon = it.source === 'garden' ? '🥬' : '🐟';
        const lineTotal = it.basePrice * it.quantity;
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 8px;border-radius:8px;background:#ffffff;border:1px solid #e7e5e4;font-size:12.5px;">
            <span>${icon} <b>${escapeHtml(it.label)}</b> ×${it.quantity}</span>
            <span style="color:#57534e;">${formatRupiah(lineTotal)}</span>
          </div>
        `;
      })
      .join('');

    const bulkHint =
      quote.bulkBonus > 0
        ? `<div style="display:flex;justify-content:space-between;color:#15803d;"><span>Bonus Borongan (≥${SHIPPING_BIN_BULK_THRESHOLD} item · +10%)</span><b>+${formatRupiah(quote.bulkBonus)}</b></div>`
        : `<div style="font-size:11.5px;color:#b45309;">Tambah ${SHIPPING_BIN_BULK_THRESHOLD - quote.itemCount} item lagi biar dapat Bonus Borongan +10% (total +25%)!</div>`;

    const hotLine =
      quote.hotItemBonus > 0
        ? `<div style="display:flex;justify-content:space-between;color:#c2410c;"><span>🔥 Bonus Hot Item (${escapeHtml(quote.hotItemLabel ?? hotItem.label)} · +35%)</span><b>+${formatRupiah(quote.hotItemBonus)}</b></div>`
        : '';
    const albumLine =
      quote.albumBonus > 0
        ? `<div style="display:flex;justify-content:space-between;color:#0f766e;"><span>📖 Bonus Permanen Album RT 04 (+${Math.round(albumRate * 100)}%)</span><b>+${formatRupiah(quote.albumBonus)}</b></div>`
        : '';

    itemsHtml = `
      <div style="display:flex;flex-direction:column;gap:5px;max-height:110px;overflow-y:auto;">
        ${rows}
      </div>
      <div style="padding:8px 10px;border-radius:10px;background:#ecfdf5;border:1px solid #6ee7b7;font-size:12.5px;display:flex;flex-direction:column;gap:3px;">
        <div style="display:flex;justify-content:space-between;color:#44403c;">
          <span>Harga dasar (${quote.itemCount} item)</span>
          <span>${formatRupiah(quote.baseTotal)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;color:#15803d;">
          <span>Bonus Pengepul Bang Ucok (+15%)</span>
          <b>+${formatRupiah(quote.collectorBonus)}</b>
        </div>
        ${bulkHint}
        ${hotLine}
        ${albumLine}
        <div style="display:flex;justify-content:space-between;padding-top:4px;margin-top:2px;border-top:1px solid #a7f3d0;font-size:13.5px;color:#065f46;">
          <b>Estimasi Cair Besok Pagi</b>
          <b>${formatRupiah(quote.totalPayout)}</b>
        </div>
      </div>
    `;
  }

  const bagDepositHtml =
    totalShippable > 0
      ? `<div style="display:flex;flex-direction:column;gap:6px;padding:8px 9px;border-radius:10px;background:#f0f9ff;border:1px solid #bae6fd;font-size:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span>🎒 Di Tas siap setor: <b>${totalShippable} item</b> (${bag.used}/${bag.capacity})</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;max-height:110px;overflow-y:auto;">
            ${bagRows.join('')}
          </div>
        </div>`
      : '';

  const lastPayoutNote =
    bin.lastPayoutDay && (bin.lastPayoutAmount ?? 0) > 0
      ? ` · Terakhir cair Hari ${bin.lastPayoutDay}: <b>${formatRupiah(bin.lastPayoutAmount ?? 0)}</b>`
      : '';

  host.openModal(
    'Kotak Kirim · Kebun & Danau',
    `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="padding:6px 9px;border-radius:9px;background:#fff7ed;border:1px solid #fdba74;font-size:11.5px;color:#9a3412;">
          🔥 <b>Hot Item Bang Ucok Hari Ini:</b> ${hotItem.emoji} <b>${escapeHtml(hotItem.label)}</b> — bonus <b>+35%</b> ekstra saat cair pagi!
          <br>Perkiraan besok · ${tomorrow.emoji} ${escapeHtml(tomorrow.label)} +35% jika disetor besok.
        </div>
        <div style="font-size:11.5px;color:#78716c;">
          Total terkirim: <b>${bin.totalShippedCount} item</b> (${formatRupiah(bin.totalShippedEarned)})${lastPayoutNote}
        </div>
        ${bagDepositHtml}
        ${itemsHtml}
        <div class="modal-sticky-footer">
          ${
            totalShippable > 0
              ? `<button id="btn-shipping-deposit-bag" class="btn-primary modal-touch-btn" style="flex:1 1 100%;">📦 Setor Semua dari Tas (${totalShippable})</button>`
              : ''
          }
          ${host.openBagModal ? `<button id="btn-shipping-open-bag" class="btn-secondary modal-touch-btn" style="flex:1;">🎒 Tas (${bag.used}/${bag.capacity})</button>` : ''}
          <button id="btn-shipping-bin-close" class="btn-secondary modal-touch-btn" style="flex:1;">Tutup</button>
        </div>
      </div>
    `
  );

  document.getElementById('btn-shipping-deposit-bag')?.addEventListener('click', () => {
    const res = depositAllFromBagToShippingBin(st);
    if (!res.ok) {
      host.toast?.(res.reason ?? 'Tidak ada hasil panen atau ikan segar di Tas.', 'warn');
      return;
    }
    sfx.playShippingBox();
    playActionJuice({ text: `📦 +${res.totalMoved} Item ke Kotak Kirim`, tone: 'harvest' });
    host.toast?.(`${res.totalMoved} hasil panen & ikan dari Tas masuk Kotak Kirim!`, 'ok');
    host.syncAndSave?.();
    openLeftLotShippingBinModal(host);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-ship-kind]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.shipKind;
      const id = btn.dataset.shipId;
      if (!kind || !id) return;
      if (kind === 'garden' || kind === 'garden_gold') {
        const isGold = kind === 'garden_gold';
        const res = consumeGardenHarvestFromBag(st, id as GardenCropId, 'shipping_bin', 1, isGold);
        if (!res.ok) {
          host.toast?.(res.reason ?? 'Gagal setor hasil kebun.', 'warn');
          return;
        }
        sfx.playShippingBox();
        host.toast?.(`${res.crop?.name ?? 'Hasil kebun'}${isGold ? ' ★ Emas' : ''} disetor ke Kotak Kirim!`, 'ok');
      } else if (kind === 'expansion') {
        const itemId = id as ExpansionBagItemId;
        const res = consumeExpansionHarvestFromBag(st, itemId, 1);
        if (!res.ok) {
          host.toast?.(res.reason ?? 'Gagal setor hasil ekspansi.', 'warn');
          return;
        }
        sfx.playShippingBox();
        host.toast?.(`${EXPANSION_BAG_ITEM_SPECS[itemId].name} disetor ke Kotak Kirim!`, 'ok');
      } else if (kind === 'fish') {
        const res = consumeFishFromBag(st, id as FishingCatchId, 'shipping_bin', 1);
        if (!res.ok) {
          host.toast?.(res.reason ?? 'Gagal setor ikan.', 'warn');
          return;
        }
        sfx.playShippingBox();
        host.toast?.(`${res.catchSpec?.name ?? 'Ikan'} disetor ke Kotak Kirim!`, 'ok');
      }
      host.syncAndSave?.();
      openLeftLotShippingBinModal(host);
    });
  });

  document.getElementById('btn-shipping-open-bag')?.addEventListener('click', () => {
    host.closeModal();
    host.openBagModal?.();
  });

  document.getElementById('btn-shipping-bin-close')?.addEventListener('click', () => {
    host.closeModal();
  });
}
