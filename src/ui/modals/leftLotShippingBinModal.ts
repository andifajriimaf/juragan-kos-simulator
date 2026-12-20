// Modal ringkas Kotak Kirim (Shipping Bin) Lahan Kiri:
// menampilkan daftar panen/ikan yang dititipkan untuk dijemput Bang Ucok esok pagi,
// rincian bonus harga pengepul (+15%) & bonus borongan (+10% bila >= 3 item), dan riwayat setor.

import type { GameState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { escapeHtml } from '../html.ts';
import {
  SHIPPING_BIN_BULK_THRESHOLD,
  calculateShippingBinPayout,
  ensureLeftLotShippingBin,
} from '../../game/sideZone/shippingBinRules.ts';

export interface LeftLotShippingBinModalHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
}

export function openLeftLotShippingBinModal(host: LeftLotShippingBinModalHost): void {
  const st = host.currentState();
  const bin = ensureLeftLotShippingBin(st);
  const quote = calculateShippingBinPayout(bin);

  let itemsHtml = '';
  if (bin.items.length === 0) {
    itemsHtml = `
      <div style="padding:10px;border-radius:10px;background:#fafaf9;border:1px dashed #d6d3d1;font-size:12.5px;color:#57534e;">
        Kotak kirim masih kosong. Masukkan hasil <b>panen kebun</b> atau <b>ikan pancingan</b> ke sini — setiap pagi saat ganti hari, <b>Bang Ucok</b> otomatis menjemput & membayar dengan harga pengepul <b>+15%</b> (jadi <b>+25%</b> kalau setor ≥${SHIPPING_BIN_BULK_THRESHOLD} item sekaligus!).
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

    itemsHtml = `
      <div style="display:flex;flex-direction:column;gap:5px;max-height:130px;overflow-y:auto;">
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
        <div style="display:flex;justify-content:space-between;padding-top:4px;margin-top:2px;border-top:1px solid #a7f3d0;font-size:13.5px;color:#065f46;">
          <b>Estimasi Cair Besok Pagi</b>
          <b>${formatRupiah(quote.totalPayout)}</b>
        </div>
      </div>
    `;
  }

  const lastPayoutNote =
    bin.lastPayoutDay && (bin.lastPayoutAmount ?? 0) > 0
      ? ` · Terakhir cair Hari ${bin.lastPayoutDay}: <b>${formatRupiah(bin.lastPayoutAmount ?? 0)}</b>`
      : '';

  host.openModal(
    'Kotak Kirim · Lahan Kiri',
    `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="font-size:11.5px;color:#78716c;">
          Total terkirim: <b>${bin.totalShippedCount} item</b> (${formatRupiah(bin.totalShippedEarned)})${lastPayoutNote}
        </div>
        ${itemsHtml}
        <button id="btn-shipping-bin-close" class="btn-primary" style="width:100%;">Sip, Tutup</button>
      </div>
    `
  );

  document.getElementById('btn-shipping-bin-close')?.addEventListener('click', () => {
    host.closeModal();
  });
}
