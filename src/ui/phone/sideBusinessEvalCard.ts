// Kartu "Evaluasi Usaha Sampingan" di HP Juragan → Usaha Saya (P4-31..P4-38):
// antrean & frekuensi pelanggan Laundry, laba bersih (gaji, listrik, air,
// bahan baku), perbandingan usaha sampingan, relevansi bisnis kos, otomatis vs
// manual, & harga hasil kebun/ikan per waktu. Hanya merender HTML dari angka
// modul murni `sideBusinessAudit.ts`; tanpa alokasi di render loop.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import {
  computeLaundryNetProfit,
  estimateLaundryDailyProfit,
  evaluateLaundryArrivalFrequency,
  evaluateLaundryAutoVsManual,
  evaluateLaundryQueue,
  getLaundryQueueCapacityParts,
} from '../../game/economy/laundryAudit.ts';
import {
  compareSideBusinessProfits,
  evaluateGardenFishPrices,
  evaluateKosRelevance,
} from '../../game/economy/sideBusinessAudit.ts';
import { escapeHtml } from '../html.ts';

/** Kartu ringkas evaluasi & balancing seluruh usaha sampingan di HP Juragan. */
export function renderSideBusinessEvalCard(st: GameState): string {
  const queue = evaluateLaundryQueue(st);
  const partsText = getLaundryQueueCapacityParts(st)
    .map((p) => `${escapeHtml(p.label)} +${p.capacity}`)
    .join(' · ');
  const freq = evaluateLaundryArrivalFrequency(st);
  const today = computeLaundryNetProfit(st);
  const est = estimateLaundryDailyProfit(st);
  const cmp = compareSideBusinessProfits(st);
  const relevance = evaluateKosRelevance(st);
  const auto = evaluateLaundryAutoVsManual(st);
  const prices = evaluateGardenFishPrices();

  const cmpRows = cmp.rows
    .map(
      (r) =>
        `${r.icon} ${escapeHtml(r.label)}: <b>${r.available ? formatRp(r.dailyProfit) : 'belum ada'}</b>${r.id === cmp.bestId ? ' ⭐' : ''}<br><small>${escapeHtml(r.note)}</small>`
    )
    .join('<br>');

  const topGarden = prices.garden
    .slice(0, 3)
    .map(
      (g) =>
        `${g.emoji} ${escapeHtml(g.name)}: ${formatRp(g.sellPrice)} ÷ ${g.growDays} hari = ${formatRp(g.pricePerDay)}/hari (untung ${formatRp(g.profitPerDay)}/hari)`
    )
    .join('<br>');

  const fishRows = prices.fish
    .map(
      (f) =>
        `${f.emoji} ${escapeHtml(f.name)}: ${f.chancePct}% × ${formatRp(f.sellPrice)} = ${formatRp(f.expectedValue)}`
    )
    .join('<br>');

  return `<details class="hp-card"><summary>📊 Evaluasi Usaha Sampingan</summary>
      <p><b>🧺 Antrean Laundry:</b> ${queue.queue}/${queue.capacity} (${queue.verdict})<br>${escapeHtml(queue.advice)}<br><small>Kapasitas: ${partsText}</small></p>
      <p><b>🚶 Frekuensi pelanggan:</b><br>${escapeHtml(freq.detail)}<br>${escapeHtml(freq.advice)}</p>
      <p><b>💰 Laba bersih Laundry hari ini:</b><br>Omzet ${formatRp(today.revenue)} − bahan ${formatRp(today.supplyCost)} − listrik ${formatRp(today.electricityCost)} − air ${formatRp(today.waterCost)} − gaji ${formatRp(today.wageCost)} = <b>${formatRp(today.netProfit)}</b> (${today.marginPct}%)<br><small>Perkiraan 1 hari penuh: ±${est.customersServed} pelanggan → laba <b>${formatRp(est.netProfit)}</b></small></p>
      <p><b>⚖️ Bandingkan usaha sampingan (per hari):</b><br>${cmpRows}</p>
      <p><b>🏠 Relevansi bisnis kos:</b> ${relevance.rentSharePct}% sewa · ${100 - relevance.rentSharePct}% sampingan<br>${escapeHtml(relevance.advice)}<br><small>Sewa ${formatRp(relevance.rentPerCycle)} vs sampingan ${formatRp(relevance.sidePerCycle)} per 10 hari</small></p>
      <p><b>🤖 Otomatis vs manual:</b><br>Manual ${formatRp(auto.manualNetProfit)} (${auto.savedMinutesPerDay} mnt kerja) · Otomatis ${formatRp(auto.autoNetProfit)} (gaji ${formatRp(auto.dailyWage)})<br>${escapeHtml(auto.advice)}</p>
      <p><b>🌱 Harga kebun per hari:</b><br>${topGarden}</p>
      <p><b>🎣 Harga ikan per lemparan:</b><br>${fishRows}<br>Rata-rata <b>${formatRp(prices.expectedFishPerCast)}</b>/cast · ${prices.castsPerDay} cast/hari</p>
      <small>${escapeHtml(prices.note)}</small>
    </details>`;
}
