import { showLaundryKilatReport } from '../../game/economy/laundryService.ts';
import { LOW_DETERGENT, riniStatus } from '../../game/economy/laundryOperations.ts';
import { machineStatus } from '../laundryStatus.ts';
import { agendaIcon, agendaSheet } from './agendaUi.ts';
import type { GameState, FurnitureType } from '../../types.ts';
import { formatRp, FURNITURE_CATALOG } from '../../data/data.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { supplyPackCost } from '../../game/economy/supplyService.ts';
import { computeLaundryNetProfit, evaluateLaundryQueue } from '../../game/economy/laundryAudit.ts';
import { escapeHtml } from '../html.ts';
import { businessSummary } from './hubData.ts';
import { visibleSections } from './homeTab.ts';
import { renderSideBusinessEvalCard } from './sideBusinessEvalCard.ts';
import { renderRandomEventEvalCard } from './randomEventEvalCard.ts';
import {
  classifyNotificationAction,
  type NotificationAction,
} from '../notifications/notificationActions.ts';
import { notificationToneClass, resolveNotificationVisual } from '../notifications/notificationVisuals.ts';
import { renderUiState } from '../uiStates.ts';

function page(icon: 'book' | 'store' | 'bell', title: string, subtitle: string, html: string) {
  return `<div class="phone-app-header" data-agenda="${icon}">
      ${agendaIcon(icon)}<div class="agenda-copy">${title}<small>${subtitle}</small></div>
    </div>
    <div class="phone-scroll-body agenda-body compact hub-list">${html}</div>`;
}

function hubRow(icon: Parameters<typeof agendaIcon>[0], title: string, note = '') {
  return `<span class="agenda-card"><span class="agenda-tile">${agendaIcon(icon)}</span>
    <span class="agenda-copy">${title}${note ? `<small>${note}</small>` : ''}</span>${agendaIcon('next')}</span>`;
}

export function renderGuide() {
  const groups = visibleSections.map(({ title, apps }, index) => {
    const links = apps.filter(app => app.appId !== 'panduan').map(step =>
      `<button type="button" class="agenda-card" data-app="${step.appId}"><span class="agenda-copy">${escapeHtml(step.title)}
        <small>${escapeHtml(step.desc)}</small></span>${agendaIcon('next')}</button>`
    ).join('');
    return links ? `<details class="mini-fold" data-phone-section="guide-${index}">
      <summary>${escapeHtml(title)}</summary>${links}</details>` : '';
  });
  return page('book', 'Panduan Juragan', 'Pilih aplikasi', groups.join('') +
    `<button type="button" class="agenda-card" data-app="notices"><span class="agenda-copy">Notifikasi
      <small>Buka kabar terbaru dan cek keluhan penghuni.</small></span>${agendaIcon('next')}</button>`);
}

export function renderNotices(
  rows: readonly { level: string; message: string; action?: NotificationAction | null }[],
  st?: Pick<GameState, 'rooms' | 'bankHistory'>
) {
  const complaints = st?.rooms.flatMap(room => {
    const issue = room.tenant?.complaint;
    if (!issue) return [];
    return [`<button type="button" class="hp-card hp-complaint" data-map-room="${room.id}"><strong>Kamar ${room.id} · ${issue.resolved ? 'Selesai' : 'Perlu ditangani'}</strong>
      <span>${escapeHtml(issue.message)}</span><small>Lihat kamar →</small></button>`];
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
  const complaintsPanel = agendaSheet('Keluhan penghuni', hubRow('staff', `Keluhan penghuni (${complaints.length})`),
    (complaints.join('') || renderUiState('empty', 'Belum ada keluhan.', { icon: agendaIcon('home'), hint: 'Kalau penghuni butuh bantuan, kabarnya muncul di sini.' })) + '<button data-app="wa">Buka WhatsApp</button>');
  const ledger = agendaSheet('Pemasukan &amp; pengeluaran', hubRow('swap', 'Arus kas'),
    (transactions.join('') || renderUiState('empty', 'Belum ada transaksi.', { icon: agendaIcon('book'), hint: 'Pemasukan dan pengeluaran pertamamu akan tercatat di sini.' })) + '<button data-app="bank">Buka Bank</button>');
  return page('bell', 'Notifikasi', `${rows.length} kabar sesi ini`, `
    ${complaintsPanel}${ledger}
    <strong class="mini-heading">Riwayat notifikasi sesi ini</strong>
    ${cards || emptyHtml}
    <div class="compact-links"><button data-app="billing">Tagihan</button><button data-app="wa">WhatsApp</button></div>`);
}

export function renderBusiness(st: GameState) {
  const cost = st.testMode ? 0 : supplyPackCost('laundry', !!st.story?.ucokCourierActive);
  const stock = st.risk?.laundrySupplies ?? 0;
  const machines = st.laundry?.machines ?? [];
  const { capacity: queueCap, waitingDropoff: waiting } = evaluateLaundryQueue(st);
  const profit = computeLaundryNetProfit(st);
  const active = machines.filter(m => m.status !== 'idle').length;
  const queue = st.laundry?.customers ?? [];
  const open = st.sideBusiness === 'laundry';
  const laundry = open ? `
    <div class="hub-hero"><small>Laba bersih hari ini</small><strong>${formatRp(profit.netProfit)}</strong>
      Laundry ${st.upgrades.laundry_mewah ? 'Mewah' : 'Biasa'} · ${queue.length}/${queueCap} pelanggan<br>
      <small>${st.laundry?.acceptingOrders ? 'BUKA' : 'TUTUP'} · ${st.laundryStaffHired ? 'Izin via WA Rini' : 'Papan di pintu'}</small></div>
    <div class="supply-card">
      <b>Deterjen untuk ${stock} pakaian</b>${stock < LOW_DETERGENT ? '<small>Stok menipis</small>' : ''}
      <button id="phone-buy-supplies">Beli stok +${ECONOMY_CONFIG.sideBusiness.laundrySupplyPackUnits} · ${formatRp(cost)}</button>
    </div>
    ${agendaSheet('Laundry', hubRow('wash', 'Mesin laundry', `${active}/${machines.length} aktif`),
      `<p><b>Mbak Rini</b><br>${escapeHtml(riniStatus(st))}</p>
      ${machines.map((m,i) => `<p><b>Mesin ${i+1} · kondisi ${Math.round(m.condition ?? 100)}%</b><br>
        ${escapeHtml(m.customerName ? m.customerName + ' · ' : '')}${machineStatus(st, m)}</p>`).join('')}
      <button id="phone-shop-side-biz">Buka panel Laundry</button>`)}
    ${agendaSheet('Antrean', hubRow('staff', 'Antrean', `${waiting} menunggu · ${queue.length - waiting} diterima`),
      queue.map(c => `<p><b>${escapeHtml(c.name)}</b> · ${c.clothesCount} pakaian<br>
      ${c.status === 'waiting_dropoff' ? 'Menunggu' : 'Diterima'} · ${c.serviceTier === 'kilat'
        ? `Kilat ${Math.ceil(c.deadlineSeconds ?? 0)} dtk` : 'Reguler'}</p>`).join('') || '<p>Belum ada pelanggan.</p>')}
    ${agendaSheet('Laba hari ini', hubRow('chart', 'Rincian laba'), `
      <p>${profit.customersServed} dilayani${showLaundryKilatReport(st) ? ` · ${st.laundry?.todayLate ?? 0} Kilat terlambat` : ''}</p>
      <p>Omzet ${formatRp(profit.revenue)}</p>
      <p>Bahan ${formatRp(profit.supplyCost)}<br>Listrik ${formatRp(profit.electricityCost)}
      <br>Air ${formatRp(profit.waterCost)}<br>Gaji ${formatRp(profit.wageCost)}
      <br>Servis ${formatRp(profit.repairCost)}</p><p>Total biaya ${formatRp(profit.totalCost)}</p>
      <strong>Bersih ${formatRp(profit.netProfit)}</strong>`)}`
    : '<button data-app="renovasi" data-laundry-renov>Lihat renovasi Laundry</button>';
  return page('store', 'Usaha Saya', `Saldo ${formatRp(st.money)}`, `${laundry}
    <div class="hub-hero kiosk"><strong>Kios Teras</strong>Galon · ${st.galonStock ?? '—'}<br>
      Token · <span>${st.tokenQuota == null ? '—' : `${st.tokenQuota} transaksi`}</span></div>
    <div class="compact-links"><button data-app="staf">Staf Kos</button><button data-app="peta">Peta</button>
      <button data-app="laporan">Laporan</button></div>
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
