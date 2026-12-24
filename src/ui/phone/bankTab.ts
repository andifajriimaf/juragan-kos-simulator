// Layar m-Banking di HP Juragan (tab "bank"): saldo, laporan, tagihan, stok usaha,
// promo, pinjaman + cicilan, dan riwayat mutasi. Dipindah dari
// `JuraganPhoneUI.renderBank` supaya tiap aplikasi HP punya modul sendiri (SRP).
// Isi & perilakunya tidak diubah, hanya pindah file.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { computeMinInstallment, ECONOMY_CONFIG, getRatingTierInfo } from '../../data/economyConfig.ts';
import { getStaffSalary } from '../../game/economy/staffSalary.ts';

import { escapeHtml } from '../html.ts';
import { renderUiState } from '../uiStates.ts';
import { transactionIconFor } from '../hud/transactionFeedback.ts';
import { renderFinanceBody } from './financeTab.ts';
import { buildCashRecoveryPlan, type CashRecoveryPlan } from '../../game/economy/cashRecoveryPlan.ts';
import {
  getActiveInvestmentGoal,
  getCompletedInvestmentGoals,
  isInvestmentGoalCompleted,
  LATE_GAME_INVESTMENT_CATALOG,
  LATE_GAME_INVESTMENT_IDS,
} from '../../game/economy/lateGameInvestment.ts';

export type BankSubTab = 'ringkasan' | 'keuangan' | 'pinjaman' | 'mutasi';

export interface BankTabView {
  bankTab: BankSubTab;
  showInstallmentForm: boolean;
}

/** HTML layar m-Banking sesuai sub-tab aktif. */
export function renderBankTab(st: GameState, view: BankTabView): string {
  const allTx = st.bankHistory || [];
  const history = [...allTx].reverse();
  const sewaIn = allTx.filter((t) => t.amount > 0 && t.category === 'sewa').reduce((s, t) => s + t.amount, 0);
  const usahaIn = allTx.filter((t) => t.amount > 0 && t.category !== 'sewa').reduce((s, t) => s + t.amount, 0);
  const totalOut = st.totalSpent || allTx.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0);
  const netProfit = st.totalEarned - totalOut;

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

  const criticalLeft =
    risk?.criticalDebtStartDay != null
      ? Math.max(0, ECONOMY_CONFIG.debt.criticalDebtDays - (st.day - risk.criticalDebtStartDay))
      : null;
  const txHtml = renderBankTxList(history, st.day);
  const loanCardHtml = renderBankLoanCard(st, view, loanBal, loanSource, unpaidStaffArrears, criticalLeft, risk, tier, occRooms);
  const recoveryPlan = buildCashRecoveryPlan(st);
  const recoveryCardHtml = recoveryPlan.active ? renderRecoveryPlanCard(recoveryPlan) : '';
  const investmentCardHtml = renderInvestmentGoalCard(st);
  const ctx: BankTabContentCtx = { st, view, sewaIn, usahaIn, totalOut, netProfit, estMonthlyTotal, acCount, fanCount, estElec, estWater, mb, estStaff, tier, loanCardHtml, recoveryCardHtml, investmentCardHtml, txHtml, history, risk };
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

  tier: ReturnType<typeof getRatingTierInfo>;
  loanCardHtml: string;
  /** Rencana penyelamatan kas saat saldo minus (kosong bila saldo aman). */
  recoveryCardHtml: string;
  /** Kartu target investasi akhir permainan (opsional). */
  investmentCardHtml: string;
  txHtml: string;
  history: NonNullable<GameState['bankHistory']>;
  risk: GameState['risk'];
}

function renderBankTabContent(ctx: BankTabContentCtx): string {
  const { st, view, sewaIn, usahaIn, totalOut, netProfit, estMonthlyTotal, acCount, fanCount, estElec, estWater, mb, estStaff, tier, loanCardHtml, recoveryCardHtml, investmentCardHtml, txHtml, history } = ctx;
  return     view.bankTab === 'keuangan'
      ? renderFinanceBody(st)
      : view.bankTab === 'ringkasan'
      ? `
          <div class="bank-card">
            <div class="bank-card-lbl">SALDO REKENING AKTIF</div>
            <div class="bank-card-bal">${formatRp(st.money)}</div>
            <div class="bank-card-stats">
              <div class="bank-card-stat">
                <span class="bank-card-stat-lbl">Total masuk</span>
                <b class="bank-card-stat-val in">${formatRp(st.totalEarned)}</b>
              </div>
              <div class="bank-card-stat">
                <span class="bank-card-stat-lbl">Total keluar</span>
                <b class="bank-card-stat-val out">${formatRp(totalOut)}</b>
              </div>
            </div>
          </div>
          <div class="bank-report-grid">
            <div class="bank-report-box">
              <div class="bank-report-lbl">Sewa (mutasi)</div>
              <div class="bank-report-val in">+${formatRp(sewaIn)}</div>
            </div>
            <div class="bank-report-box">
              <div class="bank-report-lbl">Non-sewa (mutasi)</div>
              <div class="bank-report-val in">+${formatRp(usahaIn)}</div>
            </div>
            <div class="bank-report-box">
              <div class="bank-report-lbl">Selisih total</div>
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
          ${investmentCardHtml}
        `
      : view.bankTab === 'pinjaman'
      ? `
          ${recoveryCardHtml}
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
          <div class="hp-tools">
            <input type="search" aria-label="Cari mutasi" placeholder="Cari transaksi" data-hp-filter="txquery"><select aria-label="Urutkan mutasi" data-hp-filter="txsort"><option value="">Terbaru</option><option value="old">Terlama</option><option value="amount">Nominal terbesar</option></select>
            <select aria-label="Arah mutasi" data-hp-filter="flow"><option value="">Semua</option><option value="in">Masuk</option><option value="out">Keluar</option></select>
            <select aria-label="Kategori" data-hp-filter="cat"><option value="">Kategori</option>${['sewa','perbaikan','usaha','belanja','lainnya'].map(c => '<option>'+c+'</option>').join('')}</select>
            <select aria-label="Periode" data-hp-filter="age"><option value="">Riwayat</option><option value="1">Hari ini</option><option value="7">7 hari</option><option value="10">10 hari</option><option value="30">30 hari</option></select>
          </div><small data-hp-empty hidden>Tidak ada transaksi yang cocok.</small>
          <div class="bank-tx-list">${txHtml}</div>
        `;;
}

function renderBankTxList(history: NonNullable<GameState['bankHistory']>, today: number): string {
  return     history.length === 0
      ? renderUiState('empty', 'Belum ada mutasi transaksi rekening.', {
          hint: 'Transaksi sewa, belanja, & usaha akan tercatat di sini.',
          extraClass: 'phone-empty',
        })
      : history
          .map(
            (tx) => `
              <div class="bank-tx-row" data-flow="${tx.amount >= 0 ? 'in' : 'out'}" data-cat="${tx.category}" data-age="${today - tx.day}" data-tx-amount="${Math.abs(tx.amount)}">
                <div>
                  <div class="bank-tx-title">${transactionIconFor(tx.category, tx.title).icon} ${escapeHtml(tx.title)}</div>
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

/** Kartu rencana penyelamatan kas saat saldo minus (tiket fd159ad7). */
function renderRecoveryPlanCard(plan: CashRecoveryPlan): string {
  const rows = plan.options
    .map((o) => {
      const tag = o.recommended
        ? '<span style="margin-left:4px;padding:1px 5px;border-radius:999px;background:#16a34a;color:#fff;font-size:9px;font-weight:700;">Disarankan</span>'
        : '';
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:8px;background:${o.available ? '#ffffff' : '#f8fafc'};border:1px solid ${o.recommended ? '#86efac' : '#e2e8f0'};margin-top:5px;${o.available ? '' : 'opacity:0.72;'}">
          <div style="min-width:0;font-size:11px;line-height:1.3;color:#1e293b;">
            <b>${escapeHtml(o.title)}</b>${tag}<br/>
            <span style="font-size:10px;color:${o.available ? '#475569' : '#b45309'};">${escapeHtml(o.available ? o.effectLabel : (o.reason ?? o.effectLabel))}</span>
          </div>
          <span style="font-size:11px;font-weight:800;color:${o.available ? '#15803d' : '#94a3b8'};white-space:nowrap;">${o.available ? `+${formatRp(o.cash)}` : '—'}</span>
        </div>
      `;
    })
    .join('');
  return `
    <div class="bill-card bank-section-card" style="background:#fff7ed;border-color:#fdba74;">
      <div class="phone-detail-row bank-section-head">
        <strong>🛟 Rencana Penyelamatan Kas</strong>
        <span class="bank-section-amt">${plan.daysLeft !== null ? `${plan.daysLeft} hari lagi` : 'Saldo minus'}</span>
      </div>
      <div class="cal-detail-desc bank-section-desc">${escapeHtml(plan.headline)}</div>
      ${
        plan.strategyNote
          ? `<div class="cal-detail-desc" style="margin-top:4px;font-size:10.5px;color:#9a3412;font-weight:700;">${escapeHtml(plan.strategyNote)}</div>`
          : ''
      }
      ${rows}
      <div class="cal-detail-desc" style="margin-top:5px;font-size:10px;color:#64748b;">Opsi tak tersedia ditandai alasannya. Sewa harian hanya −0,04★; pinjaman menambah utang & bunga 30 hari.</div>
    </div>
  `;
}

/** Kartu target investasi akhir permainan yang opsional (tiket b7067e3b). */
function renderInvestmentGoalCard(st: GameState): string {
  const active = getActiveInvestmentGoal(st);
  const completed = getCompletedInvestmentGoals(st);
  const completedRows = completed
    .map(
      (spec) => `
        <div style="margin-top:5px;padding:6px 8px;border-radius:8px;background:#f0fdf4;border:1px solid #86efac;font-size:10.5px;color:#166534;line-height:1.3;">
          ✓ <b>${spec.icon} ${escapeHtml(spec.name)}</b> selesai · ${escapeHtml(spec.benefitLabel)}
        </div>
      `
    )
    .join('');

  if (active) {
    const { spec, saved, progressPct } = active;
    const remaining = Math.max(0, spec.target - saved);
    const quickAmounts = new Set<number>();
    quickAmounts.add(Math.min(remaining, spec.minDeposit));
    quickAmounts.add(
      Math.min(remaining, Math.max(spec.minDeposit, Math.round((spec.target * 0.25) / 10_000) * 10_000))
    );
    quickAmounts.add(remaining);
    const depositBtns = [...quickAmounts]
      .filter((amt) => amt > 0)
      .map((amt) => {
        const canPay = st.testMode || st.money >= amt;
        return `<button type="button" data-invest-deposit="${amt}" class="phone-shop-btn ${canPay ? 'buy' : 'locked'}" style="flex:1;font-size:10.5px;padding:5px 6px;" ${canPay ? '' : 'disabled'}>Setor ${formatRp(amt)}</button>`;
      })
      .join('');
    return `
      <div class="bill-card bank-section-card" style="background:#f0f9ff;border-color:#7dd3fc;">
        <div class="phone-detail-row bank-section-head">
          <strong>🎯 Target Investasi Akhir (Opsional)</strong>
          <span class="bank-section-amt">${formatRp(saved)}/${formatRp(spec.target)}</span>
        </div>
        <div class="cal-detail-desc bank-section-desc" style="font-weight:700;color:#0c4a6e;">${spec.icon} ${escapeHtml(spec.name)} · progres ${progressPct}%</div>
        <div style="margin-top:5px;height:8px;border-radius:999px;background:#e0f2fe;overflow:hidden;">
          <div style="width:${progressPct}%;height:100%;background:linear-gradient(90deg,#0ea5e9,#2563eb);"></div>
        </div>
        <div class="cal-detail-desc bank-section-desc">Sisa target <b>${formatRp(remaining)}</b> · manfaat: ${escapeHtml(spec.benefitLabel)}</div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px;">${depositBtns}</div>
        <button type="button" data-invest-cancel="1" class="phone-shop-btn" style="width:100%;margin-top:5px;background:#e2e8f0;color:#334155;font-size:10.5px;">Batalkan Target (kembalikan ${formatRp(saved)})</button>
        <div class="cal-detail-desc" style="margin-top:4px;font-size:10px;color:#64748b;">Setor bertahap kapan saja — tidak wajib. ${escapeHtml(spec.description)}</div>
        ${completedRows}
      </div>
    `;
  }

  const optionRows = LATE_GAME_INVESTMENT_IDS.filter((id) => !isInvestmentGoalCompleted(st, id))
    .map((id) => {
      const spec = LATE_GAME_INVESTMENT_CATALOG[id];
      return `
        <div style="margin-top:6px;padding:7px 8px;border-radius:9px;background:#ffffff;border:1px solid #bae6fd;">
          <div style="font-size:11.5px;font-weight:800;color:#0c4a6e;">${spec.icon} ${escapeHtml(spec.name)} <span style="font-weight:700;color:#0f766e;">· ${formatRp(spec.target)}</span></div>
          <div style="font-size:10px;line-height:1.35;color:#475569;">${escapeHtml(spec.description)}</div>
          <div style="font-size:10px;line-height:1.35;color:#166534;font-weight:700;">${escapeHtml(spec.benefitLabel)}</div>
          <button type="button" data-invest-goal="${spec.id}" class="phone-shop-btn buy" style="width:100%;margin-top:5px;font-size:10.5px;padding:5px 6px;">Pilih Target</button>
        </div>
      `;
    })
    .join('');

  return `
    <div class="bill-card bank-section-card" style="background:#f0f9ff;border-color:#7dd3fc;">
      <div class="phone-detail-row bank-section-head">
        <strong>🎯 Target Investasi Akhir (Opsional)</strong>
        <span class="bank-section-amt">${completed.length}/${LATE_GAME_INVESTMENT_IDS.length} selesai</span>
      </div>
      <div class="cal-detail-desc bank-section-desc">Target jangka panjang untuk kas berlebih. Tidak wajib &amp; tidak ada penalti bila memilih menyimpan uang.</div>
      ${completedRows}
      ${optionRows || '<div class="cal-detail-desc" style="margin-top:6px;color:#166534;font-weight:700;">✓ Semua target investasi sudah selesai!</div>'}
    </div>
  `;
}

