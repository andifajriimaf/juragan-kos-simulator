// Modal "Kasir Laundry": struk cucian yang sudah selesai, pembayaran QRIS atau
// tunai (siapkan kembalian dari pecahan uang), lalu serahkan cucian & tagih
// bonus wangi. Dipindah dari `main.ts` supaya modal punya modul sendiri;
// struk, tarif, & alurnya tidak diubah.

import type { GameState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { consumeLaundrySupplies, laundryPricePerItem } from '../../game/economy/laundryService.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { escapeHtml } from '../html.ts';
import { sfx } from '../../audio/index.ts';

/** Kategori mutasi m-Banking (sama dengan `logBankTx` di main). */
export type BankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

/** Bagian `JuraganKosGame` yang dipakai kasir Laundry. */
export interface LaundryCashierModalHost {
  currentState(): GameState;
  ensureRisk(): NonNullable<GameState['risk']>;
  ensureLaundry(): NonNullable<GameState['laundry']>;
  elModalBody: HTMLElement;
  openModal(title: string, html: string): void;
  closeModal(): void;
  /** Buka ulang panel Laundry setelah pelanggan dilayani dari panel. */
  openLaundryPanelModal(): void;
  /** Tandai panel Laundry sedang tertutup karena kasir menggantikannya. */
  setLaundryPanelOpen(open: boolean): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction'): void;
  playPlayerGesture(gesture: 'wave', duration?: number): void;
  spawnPlayerFeedback(kind: 'cash'): void;
}

/** Kasir Laundry: struk cucian selesai, bayar QRIS / tunai, lalu serahkan cucian. */
export function openLaundryCashierModal(
  host: LaundryCashierModalHost,
  slotIdx: number,
  returnToLaundryPanel = false
): void {
  const st = host.currentState();
  const laundry = host.ensureLaundry();
  const cust = laundry.customers[slotIdx];
  const held = laundry.held;
  if (!cust || !held || !held.clean || held.customerId !== cust.id) return;

  const pricePerItem = laundryPricePerItem(Boolean(st.upgrades.laundry_mewah));
  const basePay = cust.clothesCount * pricePerItem;
  const softenerTip = held.fragrant ? 2_000 : 0;
  const totalDue = basePay + softenerTip;
  const method: 'cash' | 'qris' = cust.paymentMethod ?? (Math.random() < 0.42 ? 'qris' : 'cash');
  const cashGiven = Math.max(
    totalDue,
    cust.cashGiven ?? Math.ceil(totalDue / 10_000) * 10_000 + (totalDue % 10_000 === 0 ? 10_000 : 0)
  );
  const exactChange = Math.max(0, cashGiven - totalDue);

  let givenChange = 0;
  let qrisVerified = false;

  const completeCheckout = () => {
    const risk = host.ensureRisk();
    if (!st.testMode) {
      risk.laundrySupplies = consumeLaundrySupplies(risk.laundrySupplies ?? 0, cust.clothesCount);
    }
    st.money += totalDue;
    st.totalEarned += totalDue;
    laundry.todayCustomersServed += 1;
    laundry.todayClothesWashed += cust.clothesCount;
    laundry.todayRevenue += totalDue;
    laundry.totalRevenue += totalDue;
    laundry.held = null;
    laundry.customers.splice(slotIdx, 1);
    const sp = ensureStoryProgress(st);
    sp.laundryServedCount = (sp.laundryServedCount ?? 0) + 1;
    host.logBankTx(
      `Laundry ${method === 'qris' ? 'QRIS' : 'Tunai'}: ${cust.name} (${cust.clothesCount} ptg${held.fragrant ? ' +Wangi' : ''})`,
      totalDue,
      'usaha'
    );
    host.clampRating(held.fragrant ? 0.045 : 0.03, 'routine');
    sfx.playCash();
    host.playPlayerGesture('wave', 0.9);
    host.spawnPlayerFeedback('cash');
    host.toast(
      method === 'qris'
        ? `Pembayaran QRIS ${cust.name} berhasil! +${formatRupiah(totalDue)} masuk saldo.`
        : `Kembalian pas diserahkan ke ${cust.name}! Terima +${formatRupiah(totalDue)}${held.fragrant ? ' (termasuk tip wangi!)' : ''}.`
    );
    host.syncAndSave();
    if (returnToLaundryPanel) {
      host.openLaundryPanelModal();
    } else {
      host.closeModal();
    }
  };

  const renderCashier = () => {
    const receiptHtml = `
        <div class="dialog-bubble" style="background:#f8fafc; border-color:#cbd5e1; margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong>🧾 Struk Laundry — ${cust.name}</strong>
            <span class="pill-tag ${method === 'qris' ? 'ok' : ''}">${method === 'qris' ? '📱 QRIS' : '💵 TUNAI'}</span>
          </div>
          <div style="font-size:13px; color:#334155; margin-top:6px; line-height:1.55;">
            Cuci &amp; Keringkan (${cust.clothesCount} pakaian × ${formatRupiah(pricePerItem)}): <b>${formatRupiah(basePay)}</b><br/>
            ${held.fragrant ? `🌸 Bonus Pewangi Ekstra: <b style="color:#16a34a;">+${formatRupiah(softenerTip)}</b><br/>` : ''}
            <span style="font-size:14.5px;">Total Tagihan: <b style="color:#0f172a;">${formatRupiah(totalDue)}</b></span>
          </div>
        </div>
      `;

    let payHtml = '';
    if (method === 'qris') {
      payHtml = `
          <div style="background:linear-gradient(135deg,#f0f9ff,#e0f2fe); border:2px solid #0284c7; border-radius:14px; padding:14px; text-align:center; margin-bottom:10px;">
            <div style="font-weight:800; color:#0369a1; font-size:13px; letter-spacing:0.06em;">QRIS · ${escapeHtml((st.kosName || 'JURAGAN KOS').toUpperCase())} LAUNDRY</div>
            <div style="display:inline-grid; grid-template-columns:repeat(5,14px); gap:3px; background:#fff; padding:12px; border-radius:10px; border:2px solid #0f172a; margin:10px auto;">
              ${[1,1,1,0,1, 1,0,1,1,0, 1,1,0,1,1, 0,1,1,0,1, 1,0,1,1,1]
                .map((c) => `<span style="width:14px;height:14px;border-radius:2px;background:${c ? '#0f172a' : '#f1f5f9'};display:block;"></span>`)
                .join('')}
            </div>
            <div style="font-size:13.5px; color:#0f172a; font-weight:700;">Nominal Scan: ${formatRupiah(totalDue)}</div>
            <div style="font-size:12.5px; margin-top:6px; color:${qrisVerified ? '#15803d' : '#475569'}; font-weight:${qrisVerified ? '700' : '500'};">
              ${
                qrisVerified
                  ? `✅ Notifikasi Masuk! ${cust.name} sudah bayar ${formatRupiah(totalDue)} via QRIS.`
                  : `${cust.name} siap scan QRIS dari HP-nya. Ketuk tombol di bawah untuk tunjukkan kode!`
              }
            </div>
          </div>
          <div class="btn-row" style="display:flex; gap:8px; flex-wrap:wrap;">
            ${
              !qrisVerified
                ? `<button class="btn-primary" id="btn-qris-scan" style="flex:1;">📱 Tunjukkan QRIS ke Pelanggan</button>`
                : `<button class="btn-success" id="btn-qris-done" style="flex:1;">✓ Konfirmasi QRIS &amp; Serahkan Cucian</button>`
            }
          </div>
        `;
    } else {
      const diff = givenChange - exactChange;
      const statusColor = diff === 0 ? '#15803d' : diff > 0 ? '#dc2626' : '#b45309';
      const statusMsg =
        exactChange === 0
          ? 'Pelanggan bayar uang pas — langsung serahkan cucian!'
          : diff === 0
            ? '✅ Kembalian sudah PAS! Siap diserahkan.'
            : diff < 0
              ? `Kurang ${formatRupiah(-diff)} lagi.`
              : `Kelebihan ${formatRupiah(diff)} — tekan Ulang ya!`;
      payHtml = `
          <div style="background:#fffbeb; border:2px solid #f59e0b; border-radius:14px; padding:12px; margin-bottom:10px;">
            <div style="display:flex; justify-content:space-between; font-size:13.5px; margin-bottom:4px;">
              <span>Uang dari ${cust.name}:</span>
              <b style="color:#0f172a;">${formatRupiah(cashGiven)}</b>
            </div>
            <div style="display:flex; justify-content:space-between; font-size:13.5px; margin-bottom:6px;">
              <span>Kembalian yang Harus Diberikan:</span>
              <b style="color:#b45309;">${formatRupiah(exactChange)}</b>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; background:#fff; border-radius:10px; padding:8px 10px; border:1px solid #fde68a;">
              <span style="font-size:13px; color:#475569;">Kembalian Disiapkan:</span>
              <strong style="font-size:16px; color:${statusColor};">${formatRupiah(givenChange)}</strong>
            </div>
            <div style="font-size:12px; color:${statusColor}; font-weight:700; margin-top:6px;">${statusMsg}</div>
          </div>
          <div style="font-size:12px; color:#475569; font-weight:700; margin-bottom:6px;">Pilih Pecahan Uang Kembalian:</div>
          <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-bottom:10px;">
            ${[1_000, 2_000, 5_000, 10_000, 20_000, 50_000]
              .map(
                (denom) =>
                  `<button class="btn-secondary" data-denom="${denom}" style="padding:8px 4px; font-size:12.5px; font-weight:700;">+${formatRupiah(denom)}</button>`
              )
              .join('')}
          </div>
          <div class="btn-row" style="display:flex; gap:8px;">
            <button class="btn-secondary" id="btn-change-reset">↺ Ulang</button>
            <button class="btn-success" id="btn-change-confirm" style="flex:1;" ${diff === 0 ? '' : 'disabled'}>
              💵 Serahkan Kembalian &amp; Cucian
            </button>
          </div>
        `;
    }

    host.setLaundryPanelOpen(false);
    host.openModal('Kasir Laundry — Pembayaran Pelanggan', receiptHtml + payHtml);

    document.getElementById('btn-qris-scan')?.addEventListener('click', () => {
      sfx.playBell();
      qrisVerified = true;
      renderCashier();
    });
    document.getElementById('btn-qris-done')?.addEventListener('click', () => {
      completeCheckout();
    });
    host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-denom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.playClick();
        givenChange += Number(btn.dataset.denom);
        renderCashier();
      });
    });
    document.getElementById('btn-change-reset')?.addEventListener('click', () => {
      sfx.playClick();
      givenChange = 0;
      renderCashier();
    });
    document.getElementById('btn-change-confirm')?.addEventListener('click', () => {
      if (givenChange !== exactChange) {
        sfx.playAlert();
        return;
      }
      completeCheckout();
    });
  };

  renderCashier();
}
