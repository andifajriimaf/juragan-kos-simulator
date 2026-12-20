// Layar m-Banking di HP Juragan (tab "bank"): saldo, laporan, tagihan, stok usaha,
// promo, pinjaman + cicilan, dan riwayat mutasi. Dipindah dari
// `JuraganPhoneUI.renderBank` supaya tiap aplikasi HP punya modul sendiri (SRP).
// Isi & perilakunya tidak diubah, hanya pindah file.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { computeMinInstallment, ECONOMY_CONFIG, getRatingTierInfo } from '../../data/economyConfig.ts';
import { getStaffSalary } from '../../game/economy/staffSalary.ts';
import { supplyPackCost } from '../../game/economy/supplyService.ts';
import { escapeHtml } from '../html.ts';
import { renderFinanceBody } from './financeTab.ts';

export type BankSubTab = 'ringkasan' | 'keuangan' | 'pinjaman' | 'mutasi';

export interface BankTabView {
  bankTab: BankSubTab;
  showInstallmentForm: boolean;
}

/** HTML layar m-Banking sesuai sub-tab aktif. */
export function renderBankTab(st: GameState, view: BankTabView): string {
  const allTx = st.bankHistory || [];
  const history = [...allTx].reverse().slice(0, 25);
  const sewaIn = allTx.filter((t) => t.amount > 0 && t.category === 'sewa').reduce((s, t) => s + t.amount, 0);
  const usahaIn = allTx.filter((t) => t.amount > 0 && t.category !== 'sewa').reduce((s, t) => s + t.amount, 0);
  const totalOut = st.totalSpent || allTx.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0);
  const netProfit = st.totalEarned - totalOut;
  const promoOn = Boolean(st.promoDiscountActive);
  const tier = getRatingTierInfo(st.rating);
  const occRooms = st.rooms.filter((r) => r.tenant);
  const acCount = occRooms.filter((r) => r.furniture.ac).length;
  const fanCount = occRooms.filter((r) => r.furniture.kipas || r.block === 'B').length;
  const mb = ECONOMY_CONFIG.monthlyBills;
  const estElec = mb.baseElectricity + acCount * mb.perAcElectricity + fanCount * mb.perFanOrTvElectricity;
  const estWater = mb.baseWater + occRooms.length * mb.perOccupiedRoomWater;
  const estStaff =
    (st.staffHired ? getStaffSalary(st, 'ujang') : 0) +
    (st.laundryStaffHired && st.sideBusiness === 'laundry' ? getStaffSalary(st, 'rini') : 0);
  const estMonthlyTotal = estElec + estWater + mb.rtAndTrashFee + estStaff;
  const risk = st.risk;
  const loanBal = risk?.loanBalance ?? 0;
  const loanSource = risk?.loanSource ?? 'none';
  const unpaidStaffArrears = risk?.unpaidStaffSalary ?? 0;
  const laundryPackCost = supplyPackCost('laundry', Boolean(st.story?.ucokCourierActive));
  const warungPackCost = supplyPackCost('warung', Boolean(st.story?.ucokCourierActive));
  const criticalLeft =
    risk?.criticalDebtStartDay != null
      ? Math.max(0, ECONOMY_CONFIG.debt.criticalDebtDays - (st.day - risk.criticalDebtStartDay))
      : null;
  const txHtml = renderBankTxList(history);
  const loanCardHtml = renderBankLoanCard(st, view, loanBal, loanSource, unpaidStaffArrears, criticalLeft, risk, tier, occRooms);
  const ctx: BankTabContentCtx = { st, view, sewaIn, usahaIn, totalOut, netProfit, estMonthlyTotal, acCount, fanCount, estElec, estWater, mb, estStaff, laundryPackCost, warungPackCost, promoOn, tier, loanCardHtml, txHtml, history, risk };
  const bankTabContent = renderBankTabContent(ctx);
  return `
      <div class="phone-app-header bank-header">
        <div class="phone-header-copy phone-header-summary">
          <div>
            <div class="wa-chat-name">m-Banking</div>
            <div class="wa-chat-sub">${escapeHtml(st.player.name)}</div>
          </div>
          <div class="shop-bal-pill">${formatRp(st.money)}</div>
        </div>
      </div>
      <div class="phone-sub-tabs bank-tabs">
        <button type="button" class="phone-sub-tab ${view.bankTab === 'ringkasan' ? 'active' : ''}" data-bank-tab="ringkasan">Ringkasan</button>
        <button type="button" class="phone-sub-tab ${view.bankTab === 'keuangan' ? 'active' : ''}" data-bank-tab="keuangan">Keuangan</button>
        <button type="button" class="phone-sub-tab ${view.bankTab === 'pinjaman' ? 'active' : ''}" data-bank-tab="pinjaman">Pinjaman${loanBal > 0 ? ' <span class="sub-tab-dot danger">!</span>' : ''}</button>
        <button type="button" class="phone-sub-tab ${view.bankTab === 'mutasi' ? 'active' : ''}" data-bank-tab="mutasi">Mutasi</button>
      </div>
      <div class="phone-scroll-body phone-clean-body">
        ${bankTabContent}
      </div>
    `;
}
interface BankTabContentCtx {
  st: GameState;
  view: BankTabView;
  sewaIn: number;
  usahaIn: number;
  totalOut: number;
  netProfit: number;
  estMonthlyTotal: number;
  acCount: number;
  fanCount: number;
  estElec: number;
  estWater: number;
  mb: typeof ECONOMY_CONFIG.monthlyBills;
  estStaff: number;
  laundryPackCost: number;
  warungPackCost: number;
  promoOn: boolean;
  tier: ReturnType<typeof getRatingTierInfo>;
  loanCardHtml: string;
  txHtml: string;
  history: NonNullable<GameState['bankHistory']>;
  risk: GameState['risk'];
}

function renderBankTabContent(ctx: BankTabContentCtx): string {
  const { st, view, sewaIn, usahaIn, totalOut, netProfit, estMonthlyTotal, acCount, fanCount, estElec, estWater, mb, estStaff, laundryPackCost, warungPackCost, promoOn, tier, loanCardHtml, txHtml, history, risk } = ctx;
  return     view.bankTab === 'keuangan'
      ? renderFinanceBody(st)
      : view.bankTab === 'ringkasan'
      ? `
          <div class="bank-card">
            <div class="bank-card-lbl">SALDO REKENING AKTIF</div>
            <div class="bank-card-bal">${formatRp(st.money)}</div>
            <div class="bank-card-stats">
              <div class="bank-card-stat">
                <span class="bank-card-stat-lbl">Masuk</span>
                <b class="bank-card-stat-val in">${formatRp(st.totalEarned)}</b>
              </div>
              <div class="bank-card-stat">
                <span class="bank-card-stat-lbl">Keluar</span>
                <b class="bank-card-stat-val out">${formatRp(totalOut)}</b>
              </div>
            </div>
          </div>
          <div class="bank-report-grid">
            <div class="bank-report-box">
              <div class="bank-report-lbl">Sewa Kos</div>
              <div class="bank-report-val in">+${formatRp(sewaIn)}</div>
            </div>
            <div class="bank-report-box">
              <div class="bank-report-lbl">Usaha &amp; Bonus</div>
              <div class="bank-report-val in">+${formatRp(usahaIn)}</div>
            </div>
            <div class="bank-report-box">
              <div class="bank-report-lbl">Laba Bersih</div>
              <div class="bank-report-val ${netProfit >= 0 ? 'in' : 'out'}">${netProfit >= 0 ? '+' : '−'}${formatRp(Math.abs(netProfit))}</div>
            </div>
          </div>
          <div class="bill-card bank-section-card">
            <div class="phone-detail-row bank-section-head">
              <strong>⚡ Estimasi Tagihan (10 Hari)</strong>
              <span class="bank-section-amt">${formatRp(estMonthlyTotal)}/10 hari</span>
            </div>
            <div class="cal-detail-desc bank-section-desc">
              Listrik (${acCount} AC, ${fanCount} Kipas): <b>${formatRp(estElec)}</b> · Air: <b>${formatRp(estWater)}</b><br/>
              Iuran RT: <b>${formatRp(mb.rtAndTrashFee)}</b>${estStaff > 0 ? ` · Staf: <b>${formatRp(estStaff)}</b>` : ''} · PBB/thn: <b>${formatRp(mb.annualPbbTax)}</b>
            </div>
          </div>
          ${
            st.sideBusiness !== 'none'
              ? `<div class="bill-card bank-section-card" style="background:#ecfeff;border-color:#a5f3fc;">
                  <div class="bank-section-title" style="color:#155e75;">📦 Stok Bahan Usaha (${st.story?.ucokCourierActive ? 'Diskon 20%!' : 'Untung ±30%'})</div>
                  <div class="cal-detail-desc bank-section-desc">
                    ${st.sideBusiness === 'laundry' ? `Stok Deterjen: <b>${risk?.laundrySupplies ?? 0} pakaian</b>` : `Stok Warung: <b>${risk?.warungSupplies ?? 0} porsi</b>`}
                  </div>
                  <button id="phone-buy-supplies" class="phone-shop-btn buy bank-section-btn">
                    ${st.sideBusiness === 'laundry' ? `Beli Stok Deterjen +${ECONOMY_CONFIG.sideBusiness.laundrySupplyPackUnits} pcs (${st.testMode ? 'GRATIS' : formatRp(laundryPackCost)})` : `Beli Bahan Warung +${ECONOMY_CONFIG.sideBusiness.warungSupplyPackUnits} porsi (${st.testMode ? 'GRATIS' : formatRp(warungPackCost)})`}
                  </button>
                </div>`
              : ''
          }
          <div class="bank-promo-card ${promoOn ? 'active' : ''}">
            <div style="min-width:0;">
              <div class="bank-promo-title">Promo Diskon 15% Kamar</div>
              <div class="bank-promo-sub">${promoOn ? 'Aktif — calon penyewa 2× lebih cepat!' : 'Tarik calon penghuni 2× lebih cepat'}</div>
            </div>
            <button id="phone-toggle-promo" class="phone-shop-btn ${promoOn ? 'done' : 'buy'} bank-promo-btn">
              ${promoOn ? 'Aktif ✓' : 'Aktifkan'}
            </button>
          </div>
        `
      : view.bankTab === 'pinjaman'
      ? `
          ${loanCardHtml}
          <div class="bill-card bank-section-card" style="border-left:4px solid ${tier.badgeColor};">
            <div class="cal-detail-top">
              <strong style="color:${tier.badgeColor};font-size:10.5px;">${tier.label}</strong>
              <span style="font-size:9.5px;font-weight:700;color:#475569;">Reputasi ${st.reputation ?? 60}/100</span>
            </div>
            <div class="cal-detail-desc bank-section-desc">${tier.effectsSummary}</div>
          </div>
        `
      : `
          <div class="phone-sub-heading" style="margin-top:0;">Riwayat Mutasi (${history.length})</div>
          ${txHtml}
        `;;
}

function renderBankTxList(history: NonNullable<GameState['bankHistory']>): string {
  return     history.length === 0
      ? `<div class="phone-empty">Belum ada mutasi transaksi rekening.</div>`
      : history
          .map(
            (tx) => `
              <div class="bank-tx-row">
                <div>
                  <div class="bank-tx-title">${tx.title}</div>
                  <div class="bank-tx-sub">Hari ${tx.day} · ${tx.category.toUpperCase()}</div>
                </div>
                <div class="bank-tx-amt ${tx.amount >= 0 ? 'in' : 'out'}">
                  ${tx.amount >= 0 ? '+' : '−'}${formatRp(Math.abs(tx.amount))}
                </div>
              </div>
            `
          )
          .join('');;
}

function renderBankLoanCard(st: GameState, view: BankTabView, loanBal: number, loanSource: NonNullable<GameState['risk']>['loanSource'], unpaidStaffArrears: number, criticalLeft: number | null, risk: GameState['risk'], tier: ReturnType<typeof getRatingTierInfo>, occRooms: GameState['rooms']): string {
  return `
      <div class="bill-card bank-section-card" style="background:${loanBal > 0 || st.money < 0 ? '#fef2f2' : '#ffffff'};border-color:${loanBal > 0 || st.money < 0 ? '#fca5a5' : '#e2e8f0'};">
        <div class="bank-section-title" style="color:${loanBal > 0 || st.money < 0 ? '#991b1b' : '#0f172a'};">
          🏦 Pinjaman &amp; Penyelamatan Kas ${criticalLeft !== null ? `· KRITIS ${criticalLeft} HARI LAGI!` : ''}
        </div>
        <div class="cal-detail-desc bank-section-desc">
          Utang Aktif: <b>${formatRp(loanBal)}</b>${loanBal > 0 ? ` (${loanSource === 'rentenir' ? 'Rentenir 20%/bln' : loanSource === 'kur' ? 'KUR Ekspansi 5%/bln' : 'Bank/RT 10%/bln'})` : ' (Bebas utang)'}
        </div>
        ${
          unpaidStaffArrears > 0
            ? `<div style="margin-top:6px;padding:7px 9px;border-radius:8px;background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;font-size:11px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span>⚠️ Tunggakan Gaji Staf: <b>${formatRp(unpaidStaffArrears)}</b></span>
                <button data-pay-staff-arrears="1" class="phone-shop-btn ${st.money >= unpaidStaffArrears ? 'buy' : 'locked'}" style="padding:4px 10px;font-size:11px;" ${st.money >= unpaidStaffArrears ? '' : 'disabled'}>Lunasi Gaji</button>
              </div>`
            : ''
        }
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
          ${
            loanBal > 0
              ? (() => {
                  const minCicil = computeMinInstallment(loanBal);
                  const quarter = Math.min(loanBal, Math.max(minCicil, Math.round((loanBal * 0.25) / 10_000) * 10_000));
                  const half = Math.min(loanBal, Math.max(minCicil, Math.round((loanBal * 0.5) / 10_000) * 10_000));
                  const defaultCicil = Math.min(loanBal, Math.max(minCicil, Math.min(Math.max(0, st.money), quarter)));
                  const autoDebitOn = Boolean(risk?.loanAutoDebit);
                  return `
                    <div style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:9px;background:${autoDebitOn ? '#f0fdf4' : '#f8fafc'};border:1px solid ${autoDebitOn ? '#86efac' : '#cbd5e1'};margin-bottom:4px;">
                      <div style="font-size:11px;line-height:1.35;color:#1e293b;">
                        <b>Auto-Debit Bulanan:</b> <span style="color:${autoDebitOn ? '#15803d' : '#64748b'};font-weight:800;">${autoDebitOn ? 'AKTIF' : 'NONAKTIF'}</span><br/>
                        <span style="color:#64748b;font-size:10px;">Potong otomatis min. ${formatRp(minCicil)} tiap 30 hari jika saldo cukup</span>
                      </div>
                      <button type="button" id="phone-toggle-loan-autodebit" class="phone-shop-btn ${autoDebitOn ? 'buy' : ''}" style="white-space:nowrap;width:auto;padding:5px 10px;font-size:11px;${autoDebitOn ? 'background:#16a34a;' : 'background:#e2e8f0;color:#334155;'}">${autoDebitOn ? 'ON' : 'OFF'}</button>
                    </div>
                    <button id="phone-repay-full" class="phone-shop-btn buy" style="flex:1;background:linear-gradient(135deg,#16a34a,#15803d);">Lunasin (${formatRp(loanBal)})</button>
                    <button id="phone-toggle-installment" class="phone-shop-btn" style="flex:1;background:${view.showInstallmentForm ? '#0f172a' : '#ea580c'};color:#fff;">${view.showInstallmentForm ? 'Tutup Cicilan' : 'Nyicil Utang'}</button>
                    ${
                      view.showInstallmentForm
                        ? `
                          <div class="loan-installment-box" style="width:100%;margin-top:6px;padding:8px;border-radius:10px;background:#fff;border:1px solid #fecaca;">
                            <div class="phone-detail-row" style="font-size:11px;color:#475569;margin-bottom:5px;">
                              <span>Minimal cicil: <b style="color:#b91c1c;">${formatRp(minCicil)}</b></span>
                              <span>Kas: <b style="color:#0f172a;">${formatRp(Math.max(0, st.money))}</b></span>
                            </div>
                            <div class="phone-card-actions">
                              <input id="phone-installment-input" type="number" inputmode="numeric" min="${minCicil}" max="${loanBal}" step="10000" value="${defaultCicil}" style="min-width:0;padding:7px 9px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:13px;font-weight:700;color:#0f172a;" />
                              <button id="phone-repay-custom" class="phone-shop-btn buy">Bayar Cicilan</button>
                            </div>
                            <div class="phone-card-actions">
                              <button type="button" class="loan-quick-chip" data-cicil="${minCicil}">Min (${formatRp(minCicil)})</button>
                              <button type="button" class="loan-quick-chip" data-cicil="${quarter}">25%</button>
                              <button type="button" class="loan-quick-chip" data-cicil="${half}">50%</button>
                            </div>
                          </div>
                        `
                        : ''
                    }
                  `;
                })()
              : tier.loanAllowed
              ? `${
                  !st.upgrades.lantai_2 && occRooms.length >= 3
                    ? `<button id="phone-loan-kur" class="phone-shop-btn buy" style="flex:1;background:linear-gradient(135deg,#15803d,#16a34a);">🏗️ KUR Lantai 2 +Rp 2.500.000 (5%/bln)</button>`
                    : ''
                }<button id="phone-loan-bank" class="phone-shop-btn buy" style="flex:1;">Pinjam Bank +${formatRp(ECONOMY_CONFIG.debt.bankLoanAmount)} (10%/bln)</button>`
              : `<button id="phone-loan-shark" class="phone-shop-btn buy" style="flex:1;background:#b91c1c;">Bank Menolak! Pinjam Rentenir +${formatRp(ECONOMY_CONFIG.debt.sharkLoanAmount)} (20%/bln)</button>`
          }
        </div>
        ${
          st.money < 0 || criticalLeft !== null || loanBal > 0
            ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:7px;">
                <button id="phone-emg-sell" class="phone-shop-btn" style="flex:1;background:#f59e0b;color:#fff;font-size:10.5px;">Jual Barang (50%)</button>
                <button id="phone-emg-daily" class="phone-shop-btn" style="flex:1;background:#0284c7;color:#fff;font-size:10.5px;">Sewa Harian</button>
                <button id="phone-emg-advance" class="phone-shop-btn" style="flex:1;background:#7c3aed;color:#fff;font-size:10.5px;">Bayar Muka</button>
              </div>`
            : ''
        }
      </div>
    `;;
}

