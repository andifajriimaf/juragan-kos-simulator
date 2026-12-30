import type { GameState, FurnitureType } from '../../types.ts';
import { formatRp, FURNITURE_CATALOG } from '../../data/data.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { supplyPackCost } from '../../game/economy/supplyService.ts';
import { computeLaundryNetProfit, getLaundryQueueCapacity } from '../../game/economy/laundryAudit.ts';
import { escapeHtml } from '../html.ts';
import { businessSummary } from './hubData.ts';
import { PHONE_GUIDE_STEPS } from './homeTab.ts';
import { renderSideBusinessEvalCard } from './sideBusinessEvalCard.ts';
import { renderRandomEventEvalCard } from './randomEventEvalCard.ts';
import {
  classifyNotificationAction,
  type NotificationAction,
} from '../notifications/notificationActions.ts';
import { notificationToneClass, resolveNotificationVisual } from '../notifications/notificationVisuals.ts';
import { renderUiState } from '../uiStates.ts';

function page(title: string, html: string) {
  return `<div class="phone-app-header rooms-header"><strong>${title}</strong></div>
    <div class="phone-scroll-body phone-clean-body hp-hub">${html}</div>`;
}

export function renderGuide() {
  return page('Panduan Juragan', PHONE_GUIDE_STEPS.map(step =>
    `<button class="hp-card" data-app="${step.appId}"><strong>${escapeHtml(step.title)}</strong>
      <span>${escapeHtml(step.desc)}</span></button>`).join(''));
}

export function renderNotices(
  rows: readonly { level: string; message: string; action?: NotificationAction | null }[],
  st?: Pick<GameState, 'rooms' | 'bankHistory'>
) {
  const complaints = st?.rooms.flatMap(room => {
    const issue = room.tenant?.complaint;
    if (!issue) return [];
    return [`<div class="hp-card"><strong>Kamar ${room.id} · ${issue.resolved ? 'Selesai' : 'Perlu ditangani'}</strong>
      <span>${escapeHtml(issue.message)}</span></div>`];
  }) ?? [];
  const transactions = st?.bankHistory?.slice(-30).reverse().map(tx =>
    `<div class="hp-card"><strong>Hari ${tx.day} · ${tx.amount < 0 ? 'Pengeluaran −' : 'Pemasukan +'}${formatRp(Math.abs(tx.amount))}</strong>
      <span>${escapeHtml(tx.title)}</span></div>`
  ) ?? [];
  const cards = rows
    .map((n) => {
      const visual = resolveNotificationVisual(n.level);
      const action = n.action ?? classifyNotificationAction(n.level, n.message);
      const actionHtml = action
        ? action.roomId !== undefined && action.app !== 'rooms'
          ? `<button type="button" class="phone-ops-mini-btn phone-notice-action" data-rec-app="${escapeHtml(action.app)}" data-rec-room="${action.roomId}">${escapeHtml(action.label)} →</button>`
          : action.roomId !== undefined
          ? `<button type="button" class="phone-ops-mini-btn phone-notice-action" data-map-room="${action.roomId}">${escapeHtml(action.label)} →</button>`
          : `<button type="button" class="phone-ops-mini-btn phone-notice-action" data-app="${escapeHtml(action.app)}">${escapeHtml(action.label)} →</button>`
        : '';
      return `<div class="hp-card phone-notice-card ${notificationToneClass(n.level)}" data-notice-level="${visual.level}"><div class="phone-notice-head"><span class="phone-notice-icon" aria-hidden="true">${visual.icon}</span><strong class="phone-notice-level">${escapeHtml(visual.label)}</strong></div>
      <span>${escapeHtml(n.message)}</span>${actionHtml ? `<div class="phone-notice-actions">${actionHtml}</div>` : ''}</div>`;
    })
    .join('');
  const emptyHtml = renderUiState('empty', 'Belum ada kabar.', {
    hint: 'Notifikasi penting, pengingat, & pencapaian akan muncul di sini.',
  });
  return page(
    'Notifikasi',
    `<details class="hp-card"><summary>Keluhan penghuni (${complaints.length})</summary>
      ${complaints.join('') || 'Belum ada keluhan.'}<button data-app="wa">Buka WhatsApp</button></details>
    <details class="hp-card"><summary>Pemasukan &amp; pengeluaran</summary>
      ${transactions.join('') || 'Belum ada transaksi.'}<button data-app="bank">Buka Bank</button></details>
    <p>Riwayat notifikasi sesi ini</p>
    ${cards || emptyHtml}
    <button data-app="billing">Tagihan</button> <button data-app="wa">WhatsApp</button>`
  );
}

export function renderBusiness(st: GameState) {
  const cost = st.testMode ? 0 : supplyPackCost('laundry', !!st.story?.ucokCourierActive);
  const stock = st.risk?.laundrySupplies ?? 0;
  const machines = st.laundry?.machines ?? [];
  const queueCap = getLaundryQueueCapacity(st);
  const profit = computeLaundryNetProfit(st);
  const laundry = st.sideBusiness === 'laundry' ? `
    <div class="hp-card"><strong>Laundry · ${st.laundry?.customers.length ?? 0}/${queueCap} pelanggan</strong>
    <span>${st.laundry?.acceptingOrders ? 'BUKA' : 'TUTUP'} · Ketuk papan di samping pintu untuk ${st.laundry?.acceptingOrders ? 'tutup' : 'buka'}.</span>
    <span>Mesin aktif ${machines.filter(m => m.status !== 'idle').length}/${machines.length} · Mbak Rini ${st.laundryStaffHired ? 'direkrut' : 'belum direkrut'}</span>
    ${machines.map((m,i) => `<span>Mesin ${i+1} · kondisi ${Math.round(m.condition ?? 100)}%</span>`).join('')}
    <span>Deterjen untuk ${stock} pakaian${stock < 8 ? ' · Stok menipis' : ''}</span>
    <span>Laba bersih hari ini ${formatRp(profit.netProfit)} (omzet ${formatRp(profit.revenue)} − bahan ${formatRp(profit.supplyCost)} − listrik ${formatRp(profit.electricityCost)} − air ${formatRp(profit.waterCost)} − gaji ${formatRp(profit.wageCost)})</span>
    <button id="phone-buy-supplies">Beli stok +${ECONOMY_CONFIG.sideBusiness.laundrySupplyPackUnits} · ${formatRp(cost)}</button></div>`
    : '<button data-app="renovasi">Lihat renovasi Laundry</button>';
  return page('Usaha Saya', `${laundry}
    <div class="hp-card"><strong>Kios Teras</strong><span>Galon · ${st.galonStock ?? '—'}</span>
    <span>Kuota token · ${st.tokenQuota == null ? '—' : formatRp(st.tokenQuota)}</span></div>
    <button data-app="staf">Staf Kos</button> <button data-app="peta">Peta</button>
    <button data-app="laporan">Laporan</button>
    ${renderSideBusinessEvalCard(st)}
    ${renderRandomEventEvalCard(st)}`);
}

export function renderBreakdown(st: GameState, start: number, end: number) {
  const groups = businessSummary((st.bankHistory ?? []).filter(tx => tx.day >= start && tx.day <= end));
  return `<details class="hp-card"><summary>Arus kas usaha · Hari ${start}–${end}</summary>
    ${groups.map(g => `<p><b>${g.name}</b> · Masuk ${formatRp(g.masuk)} · Keluar ${formatRp(g.keluar)} · Selisih ${formatRp(g.masuk-g.keluar)}</p>`).join('') || '<p>Belum ada transaksi usaha.</p>'}
    <small>Estimasi dari kategori dan judul mutasi tersimpan. Belanja hanya mencakup stok deterjen. Biaya bersama belum dibagi.</small></details>`;
}

export function maintenance(st: GameState) {
  return `<details class="hp-card hp-care"><summary>Perawatan kos · Kondisi fasilitas</summary>
    ${st.rooms.map(room => {
      const parts = (Object.keys(room.furniture) as FurnitureType[]).filter(k => room.furniture[k]).map(k => {
        const name = FURNITURE_CATALOG.find(f => f.id === k)?.name ?? k;
        return escapeHtml(name) + ' ' + Math.round(room.furnitureCondition?.[k] ?? 100) + '%';
      });
      return `<p><b>Kamar ${room.id}</b> · ${room.lampBroken ? 'Lampu mati' : 'Lampu OK'}<br>${parts.join(' · ')}</p>`;
    }).join('')}<small>Gunakan tombol servis pada daftar kamar untuk barang rusak.</small></details>`;
}
