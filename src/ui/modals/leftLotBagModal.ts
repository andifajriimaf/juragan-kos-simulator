// Modal Tas Pemain (🎒 Tas Lahan Kiri): menampilkan seluruh isi Tas
// (ikan hasil mancing + hasil panen kebun + hasil panen ekspansi/olahan 2×),
// indikator kapasitas Tas (X / Y), tombol setor ke Kotak Kirim, buang rongsokan,
// & pintasan Upgrade Tas di Toko Online.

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

export function openLeftLotBagModal(host: LeftLotBagModalHost): void {
  const render = () => {
    const st = host.currentState();
    const bag = getBagStatus(st);
    const fishStock = getFishBagStock(st);
    const gardenStock = getGardenHarvestBagStock(st);
    const gardenGoldStock = getGardenGoldHarvestBagStock(st);
    const expStock = getExpansionHarvestBagStock(st);

    const fishEntries = FISHING_CATCH_LIST.filter((spec) => fishStock[spec.id] > 0);
    const gardenEntries = GARDEN_CROP_LIST.filter(
      (spec) => gardenStock[spec.id] > 0 || gardenGoldStock[spec.id] > 0
    );
    const expEntries = EXPANSION_BAG_ITEM_IDS.map((id) => EXPANSION_BAG_ITEM_SPECS[id]).filter(
      (spec) => expStock[spec.id] > 0
    );

    const totalShippable = getTotalShippableInBag(st);
    const capPct = Math.min(100, Math.round((bag.used / bag.capacity) * 100));
    const capColor = bag.isFull ? '#dc2626' : capPct >= 80 ? '#d97706' : '#16a34a';

    const sections: string[] = [];

    if (gardenEntries.length > 0) {
      const rowList: string[] = [];
      for (let i = 0; i < gardenEntries.length; i++) {
        const spec = gardenEntries[i];
        const qty = gardenStock[spec.id];
        if (qty > 0) {
          const shipEst = getEstimatedShippingUnitPrice(spec.sellPrice);
          rowList.push(`
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:10px;border:1px solid #bbf7d0;background:#ffffff;margin-bottom:5px;flex-wrap:wrap;">
              <div style="min-width:140px;">
                <div style="font-size:12.5px;font-weight:700;color:#0f172a;">
                  ${CROP_EMOJI[spec.id]} ${spec.name} <span style="color:#15803d;">×${qty}</span>
                  <span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;background:#dcfce7;color:#166534;margin-left:4px;">Kebun</span>
                </div>
                <div style="font-size:10.5px;color:#64748b;margin-top:2px;">
                  Kotak Kirim ~${formatRp(shipEst)}/panen (+bonus borongan ≥3 item)
                </div>
              </div>
              <button data-bag-kind="garden" data-bag-act="ship" data-bag-id="${spec.id}" class="btn-primary" style="padding:5px 8px;font-size:11px;">📦 Kotak Kirim</button>
            </div>
          `);
        }
        const gQty = gardenGoldStock[spec.id];
        if (gQty > 0) {
          const goldEst = getEstimatedShippingUnitPrice(getGoldHarvestPrice(spec));
          rowList.push(`
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:10px;border:1px solid #fde047;background:#fefce8;margin-bottom:5px;flex-wrap:wrap;">
              <div style="min-width:140px;">
                <div style="font-size:12.5px;font-weight:700;color:#713f12;">
                  ${CROP_EMOJI[spec.id]} ${spec.name} ★ Emas <span style="color:#a16207;">×${gQty}</span>
                  <span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;background:#fef08a;color:#854d0e;margin-left:4px;">1,5× Harga</span>
                </div>
                <div style="font-size:10.5px;color:#854d0e;margin-top:2px;">
                  Kotak Kirim ~${formatRp(goldEst)}/panen (+bonus Bang Ucok)
                </div>
              </div>
              <button data-bag-kind="garden_gold" data-bag-act="ship" data-bag-id="${spec.id}" class="btn-primary" style="padding:5px 8px;font-size:11px;">📦 Kotak Kirim</button>
            </div>
          `);
        }
      }
      const rows = rowList.join('');
      sections.push(`
        <div style="margin-bottom:6px;">
          <div style="font-size:11px;font-weight:800;color:#166534;margin:2px 0 4px;">🥬 Hasil Kebun KosKita</div>
          ${rows}
        </div>
      `);
    }

    if (expEntries.length > 0) {
      const rows = expEntries
        .map((spec) => {
          const qty = expStock[spec.id];
          const shipEst = getEstimatedShippingUnitPrice(spec.shippingBasePrice);
          return `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:10px;border:1px solid #fed7aa;background:#ffffff;margin-bottom:5px;flex-wrap:wrap;">
              <div style="min-width:140px;">
                <div style="font-size:12.5px;font-weight:700;color:#0f172a;">
                  ${spec.emoji} ${spec.name} <span style="color:#c2410c;">×${qty}</span>
                  <span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;background:#ffedd5;color:#9a3412;margin-left:4px;">${spec.isProcessed ? 'Olahan 2×' : 'Ekspansi'}</span>
                </div>
                <div style="font-size:10.5px;color:#64748b;margin-top:2px;">
                  Kotak Kirim ~${formatRp(shipEst)}/batch (+bonus Bang Ucok)
                </div>
              </div>
              <button data-bag-kind="expansion" data-bag-act="ship" data-bag-id="${spec.id}" class="btn-primary" style="padding:5px 8px;font-size:11px;">📦 Kotak Kirim</button>
            </div>
          `;
        })
        .join('');
      sections.push(`
        <div style="margin-bottom:6px;">
          <div style="font-size:11px;font-weight:800;color:#9a3412;margin:2px 0 4px;">🌾 Hasil Lahan Ekspansi & Olahan</div>
          ${rows}
        </div>
      `);
    }

    if (fishEntries.length > 0) {
      const rows = fishEntries
        .map((spec) => {
          const qty = fishStock[spec.id];
          const shipEst = getEstimatedShippingUnitPrice(spec.sellPrice);
          return `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:10px;border:1px solid #cbd5e1;background:#ffffff;margin-bottom:5px;flex-wrap:wrap;">
              <div style="min-width:140px;">
                <div style="font-size:12.5px;font-weight:700;color:#0f172a;">
                  ${spec.emoji} ${spec.name} <span style="color:#0369a1;">×${qty}</span>
                  <span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;background:#f1f5f9;color:#475569;margin-left:4px;">${spec.rarity}</span>
                </div>
                <div style="font-size:10.5px;color:#64748b;margin-top:2px;">
                  ${
                    spec.isTrash
                      ? 'Rongsokan danau — tidak laku dijual, buang untuk kosongkan Tas.'
                      : `Kotak Kirim ~${formatRp(shipEst)}/ekor · Bingkisan warga`
                  }
                </div>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                ${
                  spec.isTrash
                    ? `<button data-bag-kind="fish" data-bag-act="discard" data-bag-id="${spec.id}" class="btn-secondary" style="padding:5px 8px;font-size:11px;">🗑️ Buang 1</button>`
                    : `<button data-bag-kind="fish" data-bag-act="ship" data-bag-id="${spec.id}" class="btn-primary" style="padding:5px 8px;font-size:11px;">📦 Kotak Kirim</button>`
                }
              </div>
            </div>
          `;
        })
        .join('');
      sections.push(`
        <div style="margin-bottom:6px;">
          <div style="font-size:11px;font-weight:800;color:#0369a1;margin:2px 0 4px;">🐟 Hasil Mancing Danau</div>
          ${rows}
        </div>
      `);
    }

    const rowsHtml =
      sections.length > 0
        ? `<div style="max-height:175px;overflow-y:auto;padding-right:2px;">${sections.join('')}</div>`
        : `
          <div style="padding:14px 10px;border-radius:10px;border:1px dashed #cbd5e1;background:#f8fafc;text-align:center;font-size:12px;color:#64748b;margin-bottom:8px;">
            Tas masih kosong. Yuk panen Kebun KosKita, Lahan Ekspansi, atau mancing di Danau Lahan Kiri!
          </div>
        `;

    const upgradeCardHtml = bag.nextLevel
      ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:9px;background:#fffbeb;border:1px solid #fcd34d;margin-bottom:8px;font-size:11.5px;color:#92400e;">
          <span>Ingin muat lebih banyak? <b>${bag.nextLevel.name}</b> (${bag.nextLevel.capacity} slot) tersedia di Toko Online (${formatRp(bag.nextLevel.price)}).</span>
          <button id="bag-open-shop" class="btn-primary" style="padding:5px 9px;font-size:11px;white-space:nowrap;">🛒 Toko</button>
        </div>`
      : '';

    const html = `
      <div style="padding:8px 10px;border-radius:10px;background:#f0f9ff;border:1px solid #bae6fd;margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;margin-bottom:4px;">
          <span>🎒 <b>${bag.name}</b> (Lv.${bag.level})</span>
          <span style="font-weight:800;color:${capColor};">${bag.used} / ${bag.capacity} item</span>
        </div>
        <div style="height:7px;border-radius:999px;background:#e2e8f0;overflow:hidden;">
          <div style="height:100%;width:${capPct}%;background:${capColor};"></div>
        </div>
        <div style="font-size:10.5px;color:#475569;margin-top:5px;">
          💡 Semua hasil panen kebun, lahan ekspansi, & ikan masuk Tas dulu — setor ke <b>Kotak Kirim</b> (cair besok pagi + bonus Bang Ucok) atau jadikan <b>bingkisan warga</b>.
        </div>
      </div>
      ${upgradeCardHtml}
      ${rowsHtml}
      <div style="display:flex;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap;">
        ${
          totalShippable > 0
            ? `<button id="bag-ship-all" class="btn-primary" style="padding:7px 11px;font-size:12px;">📦 Setor Semua Hasil Panen & Ikan (${totalShippable})</button>`
            : '<span></span>'
        }
        <button id="bag-close" class="btn-secondary" style="padding:7px 12px;font-size:12px;">Tutup</button>
      </div>
    `;

    host.openModal('🎒 Tas Juragan · Hasil Panen & Mancing', html);
    const el = document.getElementById('modal-body') ?? document;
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
