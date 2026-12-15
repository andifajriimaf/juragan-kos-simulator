// Modal "Kasir Warung Tenda": pelanggan bayar tunai (siapkan kembalian dengan
// pecahan uang) atau QRIS (tunjukkan kode, lalu konfirmasi). Dipindah dari
// `main.ts` supaya modal punya modul sendiri; teks & alurnya tidak diubah.

import type { GameState, WarungCustomer } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { sfx } from '../../audio/index.ts';

/** Kategori mutasi m-Banking (sama dengan `logBankTx` di main). */
export type BankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

/** Bagian `JuraganKosGame` yang dipakai kasir Warung Tenda. */
export interface WarungCashierModalHost {
  currentState(): GameState;
  ensureRisk(): NonNullable<GameState['risk']>;
  ensureWarung(): NonNullable<GameState['warung']>;
  elModalBody: HTMLElement;
  openModal(title: string, html: string): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction'): void;
  playPlayerGesture(gesture: 'wave', duration?: number): void;
  spawnPlayerFeedback(kind: 'cash'): void;
}

/** Kasir Warung Tenda: pembayaran tunai (kembalian) atau QRIS pelanggan. */
export function openWarungCashierModal(
  host: WarungCashierModalHost,
  slotIdx: number,
  cust: WarungCustomer,
  cookTip = 0
): void {
  const st = host.currentState();
  const risk = host.ensureRisk();
  const recipeBonus =
    st.story?.mbahDarmiRecipeUnlocked || risk.bonusStarterRecipe
      ? ECONOMY_CONFIG.sideBusiness.mbahDarmiRecipeBonusPerServe
      : 0;
  const total = cust.price + recipeBonus + cookTip;
  const method = cust.paymentMethod ?? 'cash';

  let finalized = false;
  const finalize = (note: string) => {
    if (finalized) return;
    const w = host.ensureWarung();
    const idx = w.customers.findIndex((c) => c.id === cust.id);
    if (idx < 0) {
      host.closeModal();
      return;
    }
    finalized = true;
    w.customers.splice(idx, 1);
    if (!st.testMode) risk.warungSupplies = Math.max(0, (risk.warungSupplies ?? 1) - 1);
    w.todayServed += 1;
    w.todayRevenue += total;
    w.totalRevenue += total;
    st.money += total;
    st.totalEarned += total;
    const sp = ensureStoryProgress(st);
    sp.warungServedCount = (sp.warungServedCount ?? 0) + 1;
    host.logBankTx(`Warung Tenda: ${cust.itemName} (${cust.name})`, total, 'usaha');
    host.clampRating(0.03, 'routine');
    sfx.playCash();
    host.playPlayerGesture('wave', 0.95);
    host.spawnPlayerFeedback('cash');
    host.toast(`Layani ${cust.name} (${cust.itemName}) +${formatRupiah(total)} ${note}`);
    host.syncAndSave();
    host.closeModal();
    // Warteg-style chain: if another customer is waiting, let user jump right in via toast or click!
  };

  if (method === 'qris') {
    let qrisScanned = false;
    const renderQris = () => {
      host.openModal(
        `📱 Kasir QRIS Warung — ${cust.name}`,
        `
            <div class="dialog-bubble">
              <b>${cust.name}</b> bayar <b>${cust.itemName}</b> pakai <b>QRIS</b>.
            </div>
            <div style="text-align:center;background:#fff;border:2px solid #ea580c;border-radius:12px;padding:12px;margin:10px 0;">
              <div style="font-weight:800;color:#c2410c;font-size:13px;">QRIS WARUNG TENDA JURAGAN</div>
              <div style="font-size:40px;line-height:1.1;margin:6px 0;">⬛⬜⬛<br/>⬜⬛⬜</div>
              <div style="font-weight:800;font-size:16px;color:#0f172a;">Total: ${formatRupiah(total)}</div>
              <div style="font-size:12px;margin-top:4px;color:${qrisScanned ? '#15803d' : '#64748b'};font-weight:700;">
                ${qrisScanned ? '✅ Pembayaran QRIS Masuk!' : 'Menunggu pelanggan scan QR...'}
              </div>
            </div>
            ${!qrisScanned
              ? `<button id="btn-wqris-scan" class="btn-primary" style="width:100%;">📱 Tunjukkan QRIS ke Pelanggan</button>`
              : `<button id="btn-wqris-ok" class="btn-primary" style="width:100%;">✅ Konfirmasi & Selesai (+${formatRupiah(total)})</button>`}
          `
      );
      document.getElementById('btn-wqris-scan')?.addEventListener('click', () => {
        qrisScanned = true;
        sfx.playBell();
        renderQris();
      });
      document.getElementById('btn-wqris-ok')?.addEventListener('click', () => finalize('(QRIS)'));
    };
    renderQris();
    return;
  }

  const cashGiven = Math.max(total, cust.cashGiven ?? total);
  const changeDue = cashGiven - total;
  let givenChange = 0;
  const renderCash = () => {
    const diff = givenChange - changeDue;
    const statusText =
      diff === 0
        ? `<span style="color:#15803d;font-weight:800;">✅ Kembalian Pas!</span>`
        : diff < 0
          ? `<span style="color:#b45309;font-weight:700;">Kurang ${formatRupiah(-diff)}</span>`
          : `<span style="color:#dc2626;font-weight:700;">Kelebihan ${formatRupiah(diff)} (Reset dulu)</span>`;
    host.openModal(
      `💵 Kasir Tunai Warung — ${cust.name}`,
      `
          <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:10px;margin-bottom:10px;font-size:13px;">
            <div>Pesanan: <b>${cust.itemName}</b></div>
            <div>Total Tagihan: <b>${formatRupiah(total)}</b></div>
            <div>Uang Pelanggan: <b>${formatRupiah(cashGiven)}</b></div>
            <div style="font-size:15px;color:#c2410c;margin-top:4px;">Kembalian Harus Diberi: <b>${formatRupiah(changeDue)}</b></div>
          </div>
          <div style="text-align:center;margin-bottom:8px;font-size:13px;">
            Kembalian disiapkan: <b>${formatRupiah(givenChange)}</b> · ${statusText}
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px;">
            <button class="btn-secondary btn-wdenom" data-d="1000">+1 rb</button>
            <button class="btn-secondary btn-wdenom" data-d="2000">+2 rb</button>
            <button class="btn-secondary btn-wdenom" data-d="5000">+5 rb</button>
            <button class="btn-secondary btn-wdenom" data-d="10000">+10 rb</button>
            <button class="btn-secondary btn-wdenom" data-d="20000">+20 rb</button>
            <button class="btn-secondary btn-wdenom" data-d="50000">+50 rb</button>
          </div>
          <div style="display:flex;gap:8px;">
            <button id="btn-wcash-reset" class="btn-secondary" style="flex:1;">Reset</button>
            <button id="btn-wcash-ok" class="btn-primary" style="flex:2;" ${diff === 0 ? '' : 'disabled'}>✅ Beri Kembalian & Selesai</button>
          </div>
        `
    );
    host.elModalBody.querySelectorAll<HTMLButtonElement>('.btn-wdenom').forEach((b) => {
      b.addEventListener('click', () => {
        givenChange += Number(b.dataset.d);
        sfx.playClick();
        renderCash();
      });
    });
    document.getElementById('btn-wcash-reset')?.addEventListener('click', () => {
      givenChange = 0;
      sfx.playClick();
      renderCash();
    });
    document.getElementById('btn-wcash-ok')?.addEventListener('click', () => {
      if (givenChange !== changeDue) return;
      finalize('(Tunai Pas)');
    });
  };
  renderCash();
}
