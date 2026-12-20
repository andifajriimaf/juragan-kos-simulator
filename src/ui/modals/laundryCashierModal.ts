// Modal "Kasir Laundry": struk cucian yang sudah selesai, pembayaran QRIS atau
// tunai (siapkan kembalian dari pecahan uang), lalu serahkan cucian & tagih
// bonus wangi. Dipindah dari `main.ts` supaya modal punya modul sendiri;
// struk, tarif, & alurnya tidak diubah.

import type { GameState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import {
  LAUNDRY_KILAT_ONTIME_TIP,
  applyTenantLaundryReward,
  consumeLaundrySupplies,
  laundryPricePerItem,
} from '../../game/economy/laundryService.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import {
  LAUNDRY_FOLD_DURATION_SEC,
  LAUNDRY_FOLD_TARGET_HITS,
  evaluateLaundryFoldResult,
} from '../../game/core/minigameBonuses.ts';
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
  const session = new LaundryCashierSession(host, slotIdx, returnToLaundryPanel, st, laundry, cust, held);
  if (cust.serviceTier === 'kilat') {
    session.renderFoldIronMinigame();
  } else {
    session.renderCashier();
  }
}

class LaundryCashierSession {
  private givenChange = 0;
  private qrisVerified = false;
  private completed = false;
  private rapiEkstra = false;
  private rapiEkstraTip = 0;
  private rapiEkstraRating = 0;
  private readonly pricePerItem: number;
  private readonly basePay: number;
  private readonly kilatOnTimeTip: number;
  private softenerTip: number;
  private totalDue: number;
  private readonly method: 'cash' | 'qris';
  private cashGiven: number;
  private exactChange: number;

  constructor(
    private readonly host: LaundryCashierModalHost,
    private readonly slotIdx: number,
    private readonly returnToLaundryPanel: boolean,
    private readonly st: GameState,
    private readonly laundry: NonNullable<GameState['laundry']>,
    private readonly cust: NonNullable<GameState['laundry']>['customers'][number],
    private readonly held: NonNullable<NonNullable<GameState['laundry']>['held']>
  ) {

  const serviceTier = this.cust.serviceTier ?? 'reguler';
  this.pricePerItem = laundryPricePerItem(Boolean(this.st.upgrades.laundry_mewah), serviceTier);
  this.basePay = this.cust.clothesCount * this.pricePerItem;
  this.kilatOnTimeTip =
    serviceTier === 'kilat' && (this.cust.deadlineSeconds ?? 0) > 0
      ? LAUNDRY_KILAT_ONTIME_TIP
      : 0;
  this.softenerTip =
    (this.held.fragrant ? 2_000 : 0) +
    (this.held.stainBonus ? 2_000 : 0) +
    (this.held.ironBonus ? 2_000 : 0) +
    this.kilatOnTimeTip;
  this.totalDue = this.basePay + this.softenerTip;
  this.method = this.cust.paymentMethod ?? (Math.random() < 0.42 ? 'qris' : 'cash');
  this.cashGiven = Math.max(
    this.totalDue,
    this.cust.cashGiven ?? Math.ceil(this.totalDue / 10_000) * 10_000 + (this.totalDue % 10_000 === 0 ? 10_000 : 0)
  );
  this.exactChange = Math.max(0, this.cashGiven - this.totalDue);
  }

  private completeCheckout(): void {
    if (this.completed) return;
    const activeIdx = this.laundry.customers.findIndex((c) => c.id === this.cust.id);
    if (activeIdx < 0 || !this.laundry.held || this.laundry.held.customerId !== this.cust.id) {
      this.host.closeModal();
      return;
    }
    this.completed = true;
    const risk = this.host.ensureRisk();
    if (!this.st.testMode) {
      risk.laundrySupplies = consumeLaundrySupplies(risk.laundrySupplies ?? 0, this.cust.clothesCount);
    }
    this.st.money += this.totalDue;
    this.st.totalEarned += this.totalDue;
    this.laundry.todayCustomersServed += 1;
    this.laundry.todayClothesWashed += this.cust.clothesCount;
    this.laundry.todayRevenue += this.totalDue;
    this.laundry.totalRevenue += this.totalDue;
    this.laundry.held = null;
    this.laundry.customers.splice(activeIdx, 1);
    const tenantReward = applyTenantLaundryReward(this.st, this.cust.tenantRoomId);
    const sp = ensureStoryProgress(this.st);
    sp.laundryServedCount = (sp.laundryServedCount ?? 0) + 1;
    const tierSuffix = this.cust.serviceTier === 'kilat' ? ' Kilat' : '';
    this.host.logBankTx(
      `Laundry${tierSuffix} ${this.method === 'qris' ? 'QRIS' : 'Tunai'}: ${this.cust.name} (${this.cust.clothesCount} ptg${this.held.fragrant ? ' +Wangi' : ''})`,
      this.totalDue,
      'usaha'
    );
    this.host.clampRating(
      (this.held.fragrant || this.kilatOnTimeTip > 0 ? 0.045 : 0.03) + this.rapiEkstraRating,
      'routine'
    );
    if (this.rapiEkstra) {
      this.st.reputation = Math.min(100, (this.st.reputation ?? 0) + 2);
    }
    sfx.playCash();
    this.host.playPlayerGesture('wave', 0.9);
    this.host.spawnPlayerFeedback('cash');
    const tenantNote = tenantReward.applied
      ? ` · Penghuni K.${tenantReward.roomId} makin puas (+8%)!`
      : '';
    this.host.toast(
      this.method === 'qris'
        ? `Pembayaran QRIS ${this.cust.name} berhasil! +${formatRupiah(this.totalDue)} masuk saldo${tenantNote}`
        : `Kembalian pas diserahkan ke ${this.cust.name}! Terima +${formatRupiah(this.totalDue)}${this.held.fragrant ? ' (termasuk tip wangi!)' : ''}${tenantNote}`
    );
    this.host.syncAndSave();
    if (this.returnToLaundryPanel) {
      this.host.openLaundryPanelModal();
    } else {
      this.host.closeModal();
    }
  }

  /** Mini-game opsional 3 ketukan ritme 4 detik sebelum serah Laundry Kilat (#42). */
  renderFoldIronMinigame(): void {
    let hits = 0;
    let finished = false;
    let rafId = 0;
    const startTs = performance.now();
    const steps = ['Lipat Kerah', 'Setrika Uap', 'Kemas Rapi'];

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    };

    const proceedToCashier = (elapsedSec: number) => {
      if (finished) return;
      finished = true;
      cleanup();
      const res = evaluateLaundryFoldResult(hits, elapsedSec);
      if (res.rapiEkstra) {
        this.rapiEkstra = true;
        this.rapiEkstraTip = res.tipBonus;
        this.rapiEkstraRating = res.ratingBonus;
        this.softenerTip += res.tipBonus;
        this.totalDue = this.basePay + this.softenerTip;
        this.cashGiven = Math.max(
          this.totalDue,
          this.cust.cashGiven ?? Math.ceil(this.totalDue / 10_000) * 10_000 + (this.totalDue % 10_000 === 0 ? 10_000 : 0)
        );
        this.exactChange = Math.max(0, this.cashGiven - this.totalDue);
        sfx.playCash();
        this.host.toast(`✨ Label "Rapi Ekstra" aktif! +${formatRupiah(res.tipBonus)} tip & reputasi Laundry naik!`);
      }
      this.renderCashier();
    };

    this.host.setLaundryPanelOpen(false);
    this.host.openModal(
      '👔 Lipat & Setrika Kilat (Opsional)',
      `
        <div class="dialog-bubble" style="background:#f0fdf4; border-color:#86efac; margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center; font-weight:800; color:#166534;">
            <span>Pesanan Kilat — ${escapeHtml(this.cust.name)}</span>
            <span id="fold-timer" style="color:#b45309;">⏱ ${LAUNDRY_FOLD_DURATION_SEC.toFixed(1)} dtk</span>
          </div>
          <div style="font-size:12px; color:#334155; margin-top:4px;">
            Ketuk <b>${LAUNDRY_FOLD_TARGET_HITS}× ritme</b> dalam 4 detik untuk label <b>✨ Rapi Ekstra</b> (+Rp 3.000 tip &amp; reputasi Laundry)!
          </div>
        </div>
        <div style="background:#e2e8f0; border-radius:999px; height:12px; overflow:hidden; margin-bottom:8px;">
          <div id="fold-bar" style="height:100%; width:0%; background:linear-gradient(90deg,#38bdf8,#22c55e); transition:width 0.12s;"></div>
        </div>
        <div id="fold-status" style="text-align:center; font-size:12.5px; font-weight:700; color:#0f766e; min-height:18px; margin-bottom:10px;">
          Langkah 1/${LAUNDRY_FOLD_TARGET_HITS}: ${steps[0]}
        </div>
        <div class="btn-row" style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn-success" id="btn-fold-tap" style="flex:1; font-size:14px; padding:10px;">
            👔 Ketuk Ritme (${steps[0]} · 0/${LAUNDRY_FOLD_TARGET_HITS})
          </button>
          <button class="btn-secondary" id="btn-fold-skip" style="padding:10px 12px;">
            ⚡ Serah Cepat
          </button>
        </div>
      `
    );

    const timerEl = document.getElementById('fold-timer') as HTMLElement | null;
    const barEl = document.getElementById('fold-bar') as HTMLElement | null;
    const statusEl = document.getElementById('fold-status') as HTMLElement | null;
    const tapBtn = document.getElementById('btn-fold-tap') as HTMLButtonElement | null;
    const skipBtn = document.getElementById('btn-fold-skip') as HTMLButtonElement | null;

    const tick = (now: number) => {
      if (finished) return;
      const elapsed = (now - startTs) / 1000;
      const left = Math.max(0, LAUNDRY_FOLD_DURATION_SEC - elapsed);
      if (timerEl) timerEl.textContent = `⏱ ${left.toFixed(1)} dtk`;
      if (left <= 0) {
        proceedToCashier(elapsed);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    tapBtn?.addEventListener('click', () => {
      if (finished) return;
      hits += 1;
      sfx.playClick();
      const pct = Math.min(100, Math.round((hits / LAUNDRY_FOLD_TARGET_HITS) * 100));
      if (barEl) barEl.style.width = `${pct}%`;
      if (hits >= LAUNDRY_FOLD_TARGET_HITS) {
        proceedToCashier((performance.now() - startTs) / 1000);
        return;
      }
      const nextStep = steps[hits] ?? 'Kemas Rapi';
      if (statusEl) statusEl.textContent = `Langkah ${hits + 1}/${LAUNDRY_FOLD_TARGET_HITS}: ${nextStep}`;
      tapBtn.textContent = `👔 Ketuk Ritme (${nextStep} · ${hits}/${LAUNDRY_FOLD_TARGET_HITS})`;
    });

    skipBtn?.addEventListener('click', () => {
      sfx.playClick();
      proceedToCashier(LAUNDRY_FOLD_DURATION_SEC + 1);
    });
  }

  renderCashier(): void {
    const bonusParts: string[] = [];
    if (this.held.fragrant) bonusParts.push('Pewangi');
    if (this.held.stainBonus) bonusParts.push('Noda Kinclong');
    if (this.held.ironBonus) bonusParts.push('Setrika Rapi');
    if (this.kilatOnTimeTip > 0) bonusParts.push('⚡ Kilat Tepat Waktu');
    if (this.rapiEkstra && this.rapiEkstraTip > 0) bonusParts.push('✨ Rapi Ekstra');
    const bonusLine =
      this.softenerTip > 0
        ? `✨ Bonus Tip (${bonusParts.join(' + ')}): <b style="color:#16a34a;">+${formatRupiah(this.softenerTip)}</b><br/>`
        : '';
    const receiptHtml = `
        <div class="dialog-bubble" style="background:#f8fafc; border-color:#cbd5e1; margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong>🧾 Struk Laundry — ${this.cust.name}</strong>
            <span class="pill-tag ${this.method === 'qris' ? 'ok' : ''}">${this.method === 'qris' ? '📱 QRIS' : '💵 TUNAI'}</span>
          </div>
          <div style="font-size:13px; color:#334155; margin-top:6px; line-height:1.55;">
            Cuci &amp; Keringkan (${this.cust.clothesCount} pakaian × ${formatRupiah(this.pricePerItem)}): <b>${formatRupiah(this.basePay)}</b><br/>
            ${bonusLine}
            <span style="font-size:14.5px;">Total Tagihan: <b style="color:#0f172a;">${formatRupiah(this.totalDue)}</b></span>
          </div>
        </div>
      `;

    let payHtml = '';
    if (this.method === 'qris') {
      payHtml = `
          <div style="background:linear-gradient(135deg,#f0f9ff,#e0f2fe); border:2px solid #0284c7; border-radius:14px; padding:14px; text-align:center; margin-bottom:10px;">
            <div style="font-weight:800; color:#0369a1; font-size:13px; letter-spacing:0.06em;">QRIS · ${escapeHtml((this.st.kosName || 'JURAGAN KOS').toUpperCase())} LAUNDRY</div>
            <div style="display:inline-grid; grid-template-columns:repeat(5,14px); gap:3px; background:#fff; padding:12px; border-radius:10px; border:2px solid #0f172a; margin:10px auto;">
              ${[1,1,1,0,1, 1,0,1,1,0, 1,1,0,1,1, 0,1,1,0,1, 1,0,1,1,1]
                .map((c) => `<span style="width:14px;height:14px;border-radius:2px;background:${c ? '#0f172a' : '#f1f5f9'};display:block;"></span>`)
                .join('')}
            </div>
            <div style="font-size:13.5px; color:#0f172a; font-weight:700;">Nominal Scan: ${formatRupiah(this.totalDue)}</div>
            <div style="font-size:12.5px; margin-top:6px; color:${this.qrisVerified ? '#15803d' : '#475569'}; font-weight:${this.qrisVerified ? '700' : '500'};">
              ${
                this.qrisVerified
                  ? `✅ Notifikasi Masuk! ${this.cust.name} sudah bayar ${formatRupiah(this.totalDue)} via QRIS.`
                  : `${this.cust.name} siap scan QRIS dari HP-nya. Ketuk tombol di bawah untuk tunjukkan kode!`
              }
            </div>
          </div>
          <div class="btn-row" style="display:flex; gap:8px; flex-wrap:wrap;">
            ${
              !this.qrisVerified
                ? `<button class="btn-primary" id="btn-qris-scan" style="flex:1;">📱 Tunjukkan QRIS ke Pelanggan</button>`
                : `<button class="btn-success" id="btn-qris-done" style="flex:1;">✓ Konfirmasi QRIS &amp; Serahkan Cucian</button>`
            }
          </div>
        `;
    } else {
      const diff = this.givenChange - this.exactChange;
      const statusColor = diff === 0 ? '#15803d' : diff > 0 ? '#dc2626' : '#b45309';
      const statusMsg =
        this.exactChange === 0
          ? 'Pelanggan bayar uang pas — langsung serahkan cucian!'
          : diff === 0
            ? '✅ Kembalian sudah PAS! Siap diserahkan.'
            : diff < 0
              ? `Kurang ${formatRupiah(-diff)} lagi.`
              : `Kelebihan ${formatRupiah(diff)} — tekan Ulang ya!`;
      payHtml = `
          <div style="background:#fffbeb; border:2px solid #f59e0b; border-radius:14px; padding:12px; margin-bottom:10px;">
            <div style="display:flex; justify-content:space-between; font-size:13.5px; margin-bottom:4px;">
              <span>Uang dari ${this.cust.name}:</span>
              <b style="color:#0f172a;">${formatRupiah(this.cashGiven)}</b>
            </div>
            <div style="display:flex; justify-content:space-between; font-size:13.5px; margin-bottom:6px;">
              <span>Kembalian yang Harus Diberikan:</span>
              <b style="color:#b45309;">${formatRupiah(this.exactChange)}</b>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; background:#fff; border-radius:10px; padding:8px 10px; border:1px solid #fde68a;">
              <span style="font-size:13px; color:#475569;">Kembalian Disiapkan:</span>
              <strong style="font-size:16px; color:${statusColor};">${formatRupiah(this.givenChange)}</strong>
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

    this.host.setLaundryPanelOpen(false);
    this.host.openModal('Kasir Laundry — Pembayaran Pelanggan', receiptHtml + payHtml);

    document.getElementById('btn-qris-scan')?.addEventListener('click', () => {
      sfx.playBell();
      this.qrisVerified = true;
      this.renderCashier();
    });
    document.getElementById('btn-qris-done')?.addEventListener('click', () => {
      this.completeCheckout();
    });
    this.host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-denom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.playClick();
        this.givenChange += Number(btn.dataset.denom);
        this.renderCashier();
      });
    });
    document.getElementById('btn-change-reset')?.addEventListener('click', () => {
      sfx.playClick();
      this.givenChange = 0;
      this.renderCashier();
    });
    document.getElementById('btn-change-confirm')?.addEventListener('click', () => {
      if (this.givenChange !== this.exactChange) {
        sfx.playAlert();
        return;
      }
      this.completeCheckout();
    });
  }
}
