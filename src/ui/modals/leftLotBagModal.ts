// Modal Tas Pemain (🎒 Tas Lahan Kiri): menampilkan stok ikan hasil mancing,
// ringkasan panen kebun, indikator kapasitas Tas (X / Y), tombol setor ke Kotak Kirim /
// Warung Pecel, buang rongsokan, & pintasan Upgrade Tas di Toko Online.

import type { FishingCatchId, GameState } from '../../types.ts';
import {
  consumeFishFromBag,
  depositAllFishFromBagToShippingBin,
  discardTrashFromBag,
  FISHING_CATCH_LIST,
  getFishBagStock,
} from '../../game/sideZone/fishingRules.ts';
import { getBagStatus } from '../../game/sideZone/bagRules.ts';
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

export function openLeftLotBagModal(host: LeftLotBagModalHost): void {
  const render = () => {
    const st = host.currentState();
    const bag = getBagStatus(st);
    const stock = getFishBagStock(st);
    const hasWarung = st.sideBusiness === 'warung' && Boolean(st.upgrades.lahan_baru);
    const harvestedTotal = st.leftLotGarden?.totalHarvested ?? 0;

    const entries = FISHING_CATCH_LIST.filter((spec) => stock[spec.id] > 0);
    const totalFreshFish = entries.reduce((sum, spec) => (spec.isTrash ? sum : sum + stock[spec.id]), 0);
    const capPct = Math.min(100, Math.round((bag.used / bag.capacity) * 100));
    const capColor = bag.isFull ? '#dc2626' : capPct >= 80 ? '#d97706' : '#16a34a';

    const rowsHtml =
      entries.length > 0
        ? entries
            .map((spec) => {
              const qty = stock[spec.id];
              const shipEst = getEstimatedShippingUnitPrice(spec.sellPrice);
              return `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:10px;border:1px solid #cbd5e1;background:#ffffff;margin-bottom:6px;flex-wrap:wrap;">
                  <div style="min-width:140px;">
                    <div style="font-size:12.5px;font-weight:700;color:#0f172a;">
                      ${spec.emoji} ${spec.name} <span style="color:#0369a1;">×${qty}</span>
                      <span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;background:#f1f5f9;color:#475569;margin-left:4px;">${spec.rarity}</span>
                    </div>
                    <div style="font-size:10.5px;color:#64748b;margin-top:2px;">
                      ${
                        spec.isTrash
                          ? 'Rongsokan danau — tidak laku dijual, buang untuk kosongkan Tas.'
                          : `Kotak Kirim ~${formatRp(shipEst)}/ekor · Warung +${spec.warungPortions} porsi · Bingkisan warga`
                      }
                    </div>
                  </div>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;">
                    ${
                      spec.isTrash
                        ? `<button data-bag-act="discard" data-bag-id="${spec.id}" class="btn-secondary" style="padding:5px 8px;font-size:11px;">🗑️ Buang 1</button>`
                        : `
                          <button data-bag-act="ship" data-bag-id="${spec.id}" class="btn-primary" style="padding:5px 8px;font-size:11px;">📦 Kotak Kirim</button>
                          <button data-bag-act="warung" data-bag-id="${spec.id}" class="btn-secondary" style="padding:5px 8px;font-size:11px;" ${hasWarung ? '' : 'disabled title="Buka Warung Pecel dulu"'}>🍛 Warung (+${spec.warungPortions})</button>
                        `
                    }
                  </div>
                </div>
              `;
            })
            .join('')
        : `
          <div style="padding:14px 10px;border-radius:10px;border:1px dashed #cbd5e1;background:#f8fafc;text-align:center;font-size:12px;color:#64748b;margin-bottom:8px;">
            Tas masih kosong. Yuk mancing di Danau Lahan Kiri atau panen Kebun KosKita!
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
          💡 Ikan tidak dijual langsung saat mancing — setor lewat <b>Kotak Kirim</b> (dijemput pagi +bonus), jadikan <b>stok Warung Pecel</b>, atau beri sebagai <b>bingkisan warga</b>.
          ${harvestedTotal > 0 ? ` · Total panen kebun: <b>${harvestedTotal}×</b>` : ''}
        </div>
      </div>
      ${upgradeCardHtml}
      ${rowsHtml}
      <div style="display:flex;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap;">
        ${
          totalFreshFish > 0
            ? `<button id="bag-ship-all" class="btn-primary" style="padding:7px 11px;font-size:12px;">📦 Setor Semua Ikan ke Kotak Kirim (${totalFreshFish})</button>`
            : '<span></span>'
        }
        <button id="bag-close" class="btn-secondary" style="padding:7px 12px;font-size:12px;">Tutup</button>
      </div>
    `;

    host.openModal('🎒 Tas Juragan · Hasil Mancing & Kebun', html);
    const el = document.getElementById('modal-body') ?? document;
    el.querySelector<HTMLButtonElement>('#bag-close')?.addEventListener('click', () => {
      host.closeModal();
    });
    el.querySelector<HTMLButtonElement>('#bag-open-shop')?.addEventListener('click', () => {
      host.closeModal();
      host.openShopModal();
    });
    el.querySelector<HTMLButtonElement>('#bag-ship-all')?.addEventListener('click', () => {
      const res = depositAllFishFromBagToShippingBin(host.currentState());
      if (!res.ok) {
        host.toast(res.reason ?? 'Tidak ada ikan segar di Tas.', 'warn');
        return;
      }
      sfx.playShippingBox();
      host.toast(`${res.totalMoved} ikan masuk Kotak Kirim — Bang Ucok jemput besok pagi!`, 'ok');
      host.syncAndSave();
      render();
    });
    el.querySelectorAll<HTMLButtonElement>('[data-bag-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.bagAct;
        const id = btn.dataset.bagId as FishingCatchId | undefined;
        if (!act || !id) return;
        const cur = host.currentState();
        if (act === 'ship') {
          const res = consumeFishFromBag(cur, id, 'shipping_bin', 1);
          if (!res.ok) {
            host.toast(res.reason ?? 'Gagal setor ke Kotak Kirim.', 'warn');
            return;
          }
          sfx.playShippingBox();
          host.toast(`${res.catchSpec?.name ?? 'Ikan'} dimasukkan ke Kotak Kirim!`, 'ok');
        } else if (act === 'warung') {
          const res = consumeFishFromBag(cur, id, 'warung_stock', 1);
          if (!res.ok) {
            host.toast(res.reason ?? 'Gagal setor ke Warung Pecel.', 'warn');
            return;
          }
          sfx.playPlace();
          host.toast(`+${res.warungPortionsAdded ?? 0} porsi stok Warung Pecel dari Tas!`, 'ok');
        } else if (act === 'discard') {
          const res = discardTrashFromBag(cur, id);
          if (!res.ok) {
            host.toast(res.reason ?? 'Gagal membuang rongsokan.', 'warn');
            return;
          }
          sfx.playClick();
          host.toast(`${res.catchSpec?.name ?? 'Rongsokan'} dibuang dari Tas.`, 'ok');
        }
        host.syncAndSave();
        render();
      });
    });
  };

  render();
}
