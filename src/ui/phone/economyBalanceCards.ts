// Kartu-kartu audit & prediksi ekonomi di layar Keuangan HP Juragan (A-1..A-10):
// - Prediksi arus kas 10 hari (A-6)
// - Estimasi balik modal seluruh investasi (A-7)
// - Evaluasi ekonomi & balancing (A-1, A-3, A-4, A-8, A-9, A-10)
// Hanya merender HTML dari modul murni; tanpa alokasi di render loop.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { escapeHtml } from '../html.ts';
import { forecastCashFlow, CASH_FORECAST_MAX_DAYS } from '../../game/economy/cashFlowForecast.ts';
import { buildInvestmentPaybackAudit } from '../../game/economy/investmentPaybackAudit.ts';
import {
  evaluateNextRoomCost,
  evaluateRentVsOperationalCosts,
} from '../../game/economy/economyBalanceAudit.ts';
import {
  evaluateSideBusinessEarnings,
  evaluateWealthUsage,
} from '../../game/economy/economyWealthAudit.ts';

const ROW_STYLE =
  'padding:6px 8px;border-radius:8px;margin-top:5px;font-size:11px;line-height:1.35;';

/** A-6: kartu prediksi arus kas 5–10 hari ke depan di layar Keuangan. */
export function renderCashFlowForecastCard(st: GameState): string {
  const forecast = forecastCashFlow(st, CASH_FORECAST_MAX_DAYS);
  const rows = forecast.rows
    .map((row) => {
      const negative = row.balance < 0;
      const netTone = row.net > 0 ? '#15803d' : row.net < 0 ? '#b91c1c' : '#64748b';
      const netText =
        row.net === 0 ? 'Rp 0' : `${row.net > 0 ? '+' : '−'}${formatRp(Math.abs(row.net))}`;
      const notes = row.notes.map((n) => escapeHtml(n)).join(' · ') || 'Tidak ada transaksi.';
      return `
        <details class="fin-entry">
          <summary>Hari ${row.day} <b style="color:${negative ? '#b91c1c' : netTone}">${netText}</b></summary>
        <div class="fin-detail-row" style="${ROW_STYLE}background:${negative ? '#fef2f2' : '#ffffff'};border:1px solid ${negative ? '#fca5a5' : '#e2e8f0'};">
          <div style="min-width:0;color:#1e293b;">
            <b>Hari ${row.day}</b> <span style="color:#64748b;font-size:10px;">(+${row.offset} hr)</span><br/>
            <span style="font-size:10px;color:#475569;">${notes}</span>
          </div>
          <div style="text-align:right;">
            <b style="color:${netTone};">${netText}</b><br/>
            <span style="font-size:10px;font-weight:700;color:${negative ? '#b91c1c' : '#0f172a'};">Saldo ${formatRp(row.balance)}</span>
          </div>
        </div></details>`;
    })
    .join('');

  return `
    <details class="hp-card fin-card" data-phone-section="forecast">
      <summary>Prediksi Arus Kas ${forecast.days} Hari
        <span style="font-size:10px;font-weight:800;color:${forecast.safe ? '#15803d' : '#b91c1c'};">${forecast.safe ? 'AMAN' : 'RAWAN'}</span>
      </summary>
      <div class="cal-detail-desc bank-section-desc">${escapeHtml(forecast.summary)}</div>
      ${rows}
      <div class="cal-detail-desc" style="margin-top:6px;font-size:10.5px;color:${forecast.safe ? '#475569' : '#b91c1c'};font-weight:700;">${escapeHtml(forecast.advice)}</div>
    </details>`;
}

/** A-7: kartu estimasi balik modal seluruh investasi yang belum dimiliki. */
export function renderInvestmentPaybackCard(st: GameState): string {
  const audit = buildInvestmentPaybackAudit(st);
  const shown = audit.rows.slice(0, 8);
  const rows = shown
    .map((row) => {
      const isBest = row.id === audit.bestId;
      const gain =
        row.gainPerCycle > 0
          ? `+${formatRp(row.gainPerCycle)}/10 hr`
          : row.kind === 'late_investment'
            ? 'target akhir'
            : '—';
      const payback =
        row.days === null
          ? 'belum langsung balik'
          : `±${row.days} hari (${row.cycles} siklus)`;
      return `
        <details class="fin-entry">
          <summary>${escapeHtml(row.label)}${isBest ? ' ⭐' : ''} <b>${row.days === null ? 'Rincian' : `±${row.days} hari`}</b></summary>
        <div class="fin-detail-row" style="${ROW_STYLE}background:${isBest ? '#f0fdf4' : '#ffffff'};border:1px solid ${isBest ? '#86efac' : '#e2e8f0'};">
          <div style="min-width:0;color:#1e293b;">
            <b>${escapeHtml(row.icon)} ${escapeHtml(row.label)}</b>${isBest ? ' ⭐' : ''}<br/>
            <span style="font-size:10px;color:#475569;">${escapeHtml(row.note)}</span>
          </div>
          <div style="text-align:right;">
            <b>${formatRp(row.cost)}</b><br/>
            <span style="font-size:10px;color:#475569;">${escapeHtml(gain)}</span><br/>
            <span style="font-size:10px;font-weight:700;color:${row.days === null ? '#94a3b8' : '#0f172a'};">${escapeHtml(payback)}</span>
          </div>
        </div></details>`;
    })
    .join('');

  return `
    <details class="hp-card fin-card" data-phone-section="payback">
      <summary>Estimasi Balik Modal Investasi (${audit.rows.length})</summary>
      <div class="cal-detail-desc bank-section-desc">${escapeHtml(audit.summary)}</div>
      ${
        rows ||
        '<div class="phone-empty" style="padding:6px 0;font-size:11px;">Semua investasi yang tersedia sudah dimiliki.</div>'
      }
      ${
        audit.rows.length > shown.length
          ? `<div class="cal-detail-desc" style="margin-top:5px;font-size:10px;color:#64748b;">+${audit.rows.length - shown.length} investasi lain di daftar lengkap.</div>`
          : ''
      }
      <div class="cal-detail-desc" style="margin-top:6px;font-size:10.5px;color:#475569;">${escapeHtml(audit.advice)}</div>
    </details>`;
}

function rowsText(items: readonly string[]): string {
  return items.join(' · ');
}

/** A-1, A-3, A-4, A-8, A-9, A-10: kartu evaluasi ekonomi & balancing (dilipat). */
export function renderEconomyBalanceAuditCard(st: GameState): string {
  const rentOps = evaluateRentVsOperationalCosts(st);
  const nextRoom = evaluateNextRoomCost(st);
  const side = evaluateSideBusinessEarnings(st);
  const wealth = evaluateWealthUsage(st);

  // Jangan jalankan simulasi multi-tahun ketika pemain membuka Keuangan.
  const freeCash = st.money - rentOps.totalCostPerCycle;
  const reserveAdvice = freeCash < 0
    ? `Tunda belanja opsional. Cadangan satu siklus kurang ${formatRp(-freeCash)}.`
    : `Setelah menyisihkan biaya satu siklus, tersisa ${formatRp(freeCash)} untuk belanja.`;

  const sideRows = rowsText(
    side.rows.map((r) => {
      if (!r.available) return `${escapeHtml(r.icon)} ${escapeHtml(r.label)}: belum dibuka`;
      const payback =
        r.paybackDays === null
          ? ''
          : r.paybackDays === 0
            ? ' · tanpa modal'
            : ` · balik modal ±${r.paybackDays} hari`;
      return `${escapeHtml(r.icon)} ${escapeHtml(r.label)}: ${formatRp(r.dailyProfit)}/hari (${formatRp(r.perCycleProfit)}/10 hr)${payback}`;
    })
  );

  return `<details class="hp-card"><summary>📊 Biaya &amp; rencana belanja</summary>
      <p><b>Cadangan 10 hari</b><br>${escapeHtml(reserveAdvice)}</p>
      <p><b>🧾 Sewa vs biaya operasional:</b> ${escapeHtml(rentOps.verdict.toUpperCase())}<br>${escapeHtml(rentOps.summary)}<br><small>${escapeHtml(rentOps.advice)}</small></p>
      <p><b>🛏️ Biaya buka kamar berikutnya:</b><br>${escapeHtml(nextRoom.summary)}<br><small>${escapeHtml(nextRoom.advice)}</small></p>
      <p><b>⚖️ Evaluasi keuntungan usaha sampingan:</b><br>${escapeHtml(side.summary)}<br><small>${escapeHtml(sideRows)}</small><br>${escapeHtml(side.advice)}</p>
      <p><b>💰 Penggunaan uang berlebih:</b><br>${escapeHtml(wealth.summary)}<br><small>${escapeHtml(wealth.advice)}</small></p>
    </details>`;
}
