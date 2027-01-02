// Modal "Ringkasan Malam → Pagi": kartu pemasukan/pengeluaran kemarin, laba
// bersih, saldo & reputasi, tier rating, tagihan 10 hari, kepuasan penghuni,
// gosip kampung, daftar kejadian, target hari ini, dan cliffhanger. Dipindah
// dari `advanceToNextDay` di `main.ts` supaya modal punya modul sendiri; teks,
// warna, & urutan kartunya tidak diubah.

import { activityRecap } from '../../game/core/activityRecap.ts';
import type { GameState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { getRatingTierInfo } from '../../data/economyConfig.ts';
import { getDailyVillageGossip } from '../../story/gossip.ts';
import { getNightCliffhanger, getTomorrowTargets } from '../../story/hints.ts';
import { warungSpecial } from '../../game/sideZone/warungSpecial.ts';
import { getDailyHotItem } from '../../game/sideZone/shippingBinRules.ts';
import { getSeasonForDay } from '../../game/core/seasons.ts';
import { SEASONAL_FESTIVAL_DAY } from '../../story/events.ts';
import {
  buildDayChangeMoneyReport,
  formatMoneyChangeRow,
  type DayChangeMoneyReport,
} from '../../game/economy/dayChangeMoneyReport.ts';
import { escapeHtml } from '../html.ts';
import { sfx } from '../../audio/index.ts';

const FESTIVAL_LABELS: Readonly<Record<'spring' | 'summer' | 'autumn' | 'winter', string>> = {
  spring: 'Festival Tanam & Gotong Royong',
  summer: 'Lomba 17-an & Pasar Malam',
  autumn: 'Syukuran Panen',
  winter: 'Malam Wedang Hangat',
};

/** Highlight pagi: Hot Item Bang Ucok hari ini & hitung mundur H-X Festival musiman. */
export function buildMorningHighlightHtml(day: number, state?: GameState): string {
  const hot = getDailyHotItem(day, state);
  const bonusPct = Math.round(hot.bonusRate * 100);
  const season = getSeasonForDay(day);
  const daysLeft = SEASONAL_FESTIVAL_DAY - season.dayInSeason;
  const festName = FESTIVAL_LABELS[season.id];
  const festPill =
    daysLeft === 0
      ? `<span class="ds-hi-pill fest">🏮 <b>HARI INI:</b> ${festName} RT 04!</span>`
      : daysLeft > 0 && daysLeft <= 3
        ? `<span class="ds-hi-pill fest">🏮 <b>H-${daysLeft}</b> menuju ${festName}</span>`
        : `<span class="ds-hi-pill season">${season.icon} ${season.label} · Hari ${season.dayInSeason}/10</span>`;
  return `
      <div class="ds-morning-highlights">
        <span class="ds-hi-pill hot">🔥 Hot Item Bang Ucok: <b>${hot.emoji} ${hot.label}</b> (+${bonusPct}%)</span>
        ${festPill}
      </div>
    `;
}

/** D-33: rincian perubahan uang (per kategori, transaksi terbesar, saldo sebelum → sesudah). */
export function buildMoneyChangeReportHtml(report: DayChangeMoneyReport): string {
  const head = `<b>🧾 Rincian Perubahan Uang Hari ${report.day}:</b> ${escapeHtml(report.summary)}`;
  if (report.txCount === 0) {
    return `<div class="ds-bill-note" style="background:#f8fafc;">${head}</div>`;
  }
  const rowsHtml = report.rows
    .map((row) => `<div style="font-size:11.5px;line-height:1.4;">${escapeHtml(formatMoneyChangeRow(row))}</div>`)
    .join('');
  return `<div class="ds-bill-note" style="background:#f8fafc;">
    ${head}
    <div style="margin:4px 0;">${rowsHtml}</div>
    <div style="font-size:11.5px;">Saldo sebelum → sesudah: <b>${formatRupiah(report.balanceBefore)}</b> → <b>${formatRupiah(report.balanceAfter)}</b></div>
    <div style="font-size:11.5px;color:#475569;margin-top:2px;">${escapeHtml(report.advice)}</div>
  </div>`;
}

/** Bagian `JuraganKosGame` yang dipakai kartu ringkasan malam. */
export interface DaySummaryModalHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  /** Setelah kartu ditutup: kartu dilema / tantangan mingguan / insiden. */
  maybeTriggerDilemmaOrWeeklyOrIncident(): void;
  /** Setelah kartu ditutup: ending Bab 6 kalau syaratnya sudah terpenuhi. */
  maybeShowBab6Ending(): void;
}

/** Kartu ringkasan malam kemarin → pagi hari ini, plus tombol mulai aktivitas. */
export function openDaySummaryModal(
  host: DaySummaryModalHost,
  events: string[],
  monthlyBillSummaryHtml: string
): void {
  const st = host.currentState();
  const tierFinal = getRatingTierInfo(st.rating);

  // Enhanced Night/Morning Summary Card (Pemasukan/Pengeluaran, Rating Tier, Kepuasan Penghuni, Target Besok, & Cliffhanger!)
  const prevDay = Math.max(1, st.day - 1);
  const prevTxs = (st.bankHistory ?? []).filter((tx) => tx.day === prevDay);
  const incomeYesterday = prevTxs.filter((tx) => tx.amount > 0).reduce((acc, tx) => acc + tx.amount, 0);
  const expenseYesterday = prevTxs.filter((tx) => tx.amount < 0).reduce((acc, tx) => acc + Math.abs(tx.amount), 0);
  const netYesterday = incomeYesterday - expenseYesterday;
  const netColor = netYesterday >= 0 ? '#15803d' : '#dc2626';
  const netSign = netYesterday >= 0 ? '+' : '−';

  const satRows = st.rooms
    .filter((r) => r.tenant)
    .map((r) => {
      const t = r.tenant!;
      const delta = t.lastSatisfactionDelta ?? 0;
      const dStr =
        delta > 0
          ? `<span style="color:#15803d;">+${delta}%</span>`
          : delta < 0
            ? `<span style="color:#dc2626;">${delta}%</span>`
            : `<span style="color:#64748b;">0%</span>`;
      return `<span style="display:inline-block;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:3px 7px;margin:2px;font-size:11.5px;"><b>${t.name}</b> (${r.id}): ${t.satisfaction ?? 74}% (${dStr})</span>`;
    })
    .join('');
  const highlight = activityRecap(st);
  const targetsHtml = getTomorrowTargets(st)
    .map((tg) => `<li>${tg}</li>`)
    .join('');
  const cliffhanger = getNightCliffhanger(st);
  const listHtml = events.map((e) => `<li>${e}</li>`).join('');
  const morningHighlightHtml = buildMorningHighlightHtml(st.day, st);
  const special = warungSpecial(st);
  const moneyReport = buildDayChangeMoneyReport(st, prevDay);
  const moneyChangeHtml = buildMoneyChangeReportHtml(moneyReport);

  sfx.playMorningChime();

  host.openModal(
    `Ringkasan Malam → Pagi Hari ${st.day}`,
    `
        <div class="daily-summary-grid">
          <div class="ds-box">
            <div class="ds-label">Pemasukan Hari ${prevDay}</div>
            <div class="ds-val in">+${formatRupiah(incomeYesterday)}</div>
          </div>
          <div class="ds-box">
            <div class="ds-label">Pengeluaran Hari ${prevDay}</div>
            <div class="ds-val out">−${formatRupiah(expenseYesterday)}</div>
          </div>
          <div class="ds-box">
            <div class="ds-label">Laba Bersih Hari ${prevDay}</div>
            <div class="ds-val" style="color:${netColor};">${netSign}${formatRupiah(Math.abs(netYesterday))}</div>
          </div>
          <div class="ds-box">
            <div class="ds-label">Saldo &amp; Reputasi</div>
            <div class="ds-val">${formatRupiah(st.money)} &bull; ★${st.rating.toFixed(2)}</div>
          </div>
        </div>
        ${highlight ? `<div class="ds-bill-note">${escapeHtml(highlight)}</div>` : ''}
        ${moneyChangeHtml}
        <div class="ds-bill-note" style="border-left:4px solid ${tierFinal.badgeColor};background:#f8fafc;">
          <b style="color:${tierFinal.badgeColor};">${tierFinal.label}</b> — ${tierFinal.effectsSummary}
        </div>
        ${morningHighlightHtml}
        <div class="ds-bill-note">🍽️ Bu Dewi · 17.00 · ${special.ingredients} biasa → ${formatRupiah(special.price)}</div>
        ${monthlyBillSummaryHtml}
        ${satRows ? `<div style="margin:6px 0;"><div style="font-size:11.5px;font-weight:700;color:#475569;margin-bottom:3px;">Kepuasan Penghuni:</div>${satRows}</div>` : ''}
        <div class="ds-bill-note" style="background:#fef3c7;border-color:#fde68a;color:#92400e;">📰 ${getDailyVillageGossip(st)}</div>
        <div class="dialog-bubble" style="margin-bottom:6px;">
          <strong>Kejadian Hari Ini:</strong>
          <ul style="margin:5px 0 0 18px; line-height:1.45; font-size:12.5px;">${listHtml}</ul>
        </div>
        <div class="dialog-bubble" style="background:#eff6ff;border-color:#bfdbfe;margin-bottom:6px;">
          <strong style="color:#1d4ed8;">🎯 Target Hari ${st.day}:</strong>
          <ul style="margin:5px 0 0 18px; line-height:1.45; font-size:12.5px;">${targetsHtml}</ul>
        </div>
        <div style="font-style:italic;font-size:12.5px;color:#6d28d9;background:#f5f3ff;border:1px dashed #c4b5fd;border-radius:10px;padding:7px 10px;margin-bottom:8px;">
          ✨ ${escapeHtml(cliffhanger)}
        </div>
        <button class="btn-primary" id="btn-start-day">Mulai Aktivitas Hari ${st.day}</button>
      `
  );
  document.getElementById('btn-start-day')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
    host.maybeTriggerDilemmaOrWeeklyOrIncident();
    host.maybeShowBab6Ending();
  });
}
