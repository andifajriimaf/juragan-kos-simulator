// D-35: Kartu "Kelola Semua Kamar" di aplikasi Kamar Kos.
// Ringkasan kondisi 12 kamar (Blok A/B Lt.1–2) + aksi massal sekali ketuk:
// pasang semua stok, tagih semua yang jatuh tempo, & servis semua.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { buildRoomBatchOverview, planBulkStockInstall } from '../../game/economy/roomBatchManager.ts';
import { computeBulkRoomMaintenanceSummary } from '../../game/economy/roomRent.ts';
import { getEligibleRentReminderIndices } from '../../game/core/quickActions.ts';
import { escapeHtml } from '../html.ts';

/** HTML kartu pengelolaan semua kamar sekaligus. */
export function renderRoomBatchCard(st: GameState): string {
  const overview = buildRoomBatchOverview(st);
  if (overview.total === 0) return '';
  const remindCount = getEligibleRentReminderIndices(st).length;
  const bulkMaint = computeBulkRoomMaintenanceSummary(st);
  const canAffordMaint = Boolean(st.testMode || st.money >= bulkMaint.totalCost);

  const issueRank = (row: (typeof overview.rows)[number]): number =>
    (row.rentStatus === 'late' ? 50 : row.rentStatus === 'due' ? 30 : 0) +
    (row.lampBroken ? 15 : 0) + row.damagedFurniture * 5 + (row.needsBed ? 10 : 0);
  const rows = [...overview.rows].sort((a,b) => issueRank(b) - issueRank(a) || a.roomId - b.roomId)
    .map((row) => {
      const badge = row.occupied
        ? row.rentStatus === 'late'
          ? '<span class="pill-tag bad">Nunggak</span>'
          : row.rentStatus === 'due'
            ? '<span class="pill-tag">Jatuh tempo</span>'
            : '<span class="pill-tag ok">Terisi</span>'
        : row.readyToRent
          ? '<span class="pill-tag ok">Siap disewa</span>'
          : '<span class="pill-tag bad">Butuh kasur</span>';
      const issues: string[] = [];
      if (row.lampBroken) issues.push('💡 mati');
      if (row.damagedFurniture > 0) issues.push(`🔧 ${row.damagedFurniture} rusak`);
      if (row.nearBrokenFurniture > 0) issues.push(`🛠️ ${row.nearBrokenFurniture} aus`);
      const tenant = row.tenantName ? ` · ${escapeHtml(row.tenantName)}` : '';
      return `<div class="phone-batch-row" data-batch-room="${row.roomId}">
        <span class="phone-batch-id">K.${row.roomId} · ${row.block}/Lt.${row.floor}</span>
        <span class="phone-batch-tenant">${badge}${tenant}${issues.length ? ` · ${issues.join(' · ')}` : ''}</span>
        <button type="button" class="phone-ops-mini-btn" data-map-room="${row.roomId}" aria-label="Fokus ke Kamar ${row.roomId}" title="Lihat kartu kamar">🔎</button>
      </div>`;
    })
    .join('');

  const bulkBtns: string[] = [];
  if (overview.installableItems > 0) {
    bulkBtns.push(
      `<button type="button" class="phone-shop-btn buy" data-batch-install="1">📦 Pasang Semua Stok (${overview.installableItems})</button>`
    );
  }
  if (remindCount > 0) {
    bulkBtns.push(
      `<button type="button" class="phone-shop-btn buy" data-batch-remind="1">💰 Tagih Semua (${remindCount})</button>`
    );
  }
  if (bulkMaint.totalItems > 0) {
    bulkBtns.push(
      `<button type="button" class="phone-shop-btn ${canAffordMaint ? 'buy' : 'locked'}" data-batch-maintain="1" ${canAffordMaint ? '' : 'disabled'}>🔧 Servis Semua (${bulkMaint.totalItems} · −${formatRp(bulkMaint.totalCost)})</button>`
    );
  }

  const plan = planBulkStockInstall(st);
  const preview = plan.totalItems > 0
    ? `<details data-phone-section="batch-plan"><summary>Rencana pasang ${plan.totalItems} stok di ${plan.roomsTouched} kamar</summary>
      ${plan.steps.map(step => `<div>K.${step.roomId} · ${escapeHtml(step.name)}</div>`).join('')}</details>` : '';
  return `<details class="hp-card phone-batch-card" data-room-batch="1" data-phone-section="room-batch">
    <summary>🏘️ Kelola Semua Kamar (${overview.total}) — ${escapeHtml(overview.summary)}</summary>
    ${preview}
    ${bulkBtns.length > 0 ? `<div class="phone-batch-actions">${bulkBtns.join('')}</div>` : '<div class="phone-quick-sub">Semua kamar sudah beres — tidak ada aksi massal yang perlu dilakukan.</div>'}
    <div class="phone-batch-list">${rows}</div>
  </details>`;
}
