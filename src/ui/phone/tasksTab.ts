// Layar aplikasi Tugas di HP Juragan: header hijau tua "Tugas Hari Ini" dengan
// persentase progres di kanan, kartu progress bar tipis, lalu daftar baris tugas
// berikon (centang hijau bila selesai, latar krem hangat untuk yang belum).

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { buildRecentTaskHistory, computeDailyTaskSummary } from '../../game/core/dailyTaskList.ts';
import { getCommunityOrderProgress } from '../../game/sideZone/communityOrderRules.ts';
import { GARDEN_CROPS } from '../../game/sideZone/gardenRules.ts';
import { getCollectionBookSummary } from '../../story/collectionBook.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { escapeHtml } from '../html.ts';

function renderTaskHistory(st: GameState): string {
  const days = buildRecentTaskHistory(st);
  const cells = days
    .map((d) => {
      const value = d.hasData ? `${d.done}/${d.total}` : '–';
      const label = d.isToday ? 'Hari ini' : d.day >= 1 ? `Hari ${d.day}` : '—';
      const ariaLabel = d.isToday
        ? `Hari ini: ${value} tugas selesai`
        : d.hasData
          ? `Hari ${d.day}: ${value} tugas selesai`
          : d.day >= 1
            ? `Hari ${d.day}: belum ada data`
            : 'Belum ada data';
      const cls = `task-history-day${d.isToday ? ' today' : ''}${d.hasData ? '' : ' empty'}`;
      return `
          <div class="${cls}" role="listitem" data-task-history-day="${d.day}" aria-label="${ariaLabel}">
            <span class="task-history-count">${value}</span>
            <span class="task-history-label">${label}</span>
          </div>`;
    })
    .join('');
  return `
        <div class="task-history">
          <div class="task-history-title">Riwayat 7 Hari</div>
          <div class="task-history-strip" role="list" aria-label="Riwayat 7 hari tugas harian">${cells}
          </div>
        </div>`;
}

/** HTML layar Tugas Harian di HP Juragan. */
export function renderTasksTab(st: GameState): string {
  const summary = computeDailyTaskSummary(st);
  const rows = summary.tasks
    .map((task) => {
      const cls = task.done ? 'task-row done' : 'task-row';
      const checkCls = task.done ? 'task-row-check done' : 'task-row-check';
      return `
        <button type="button" class="${cls}" data-task="${task.id}" aria-pressed="${task.done ? 'true' : 'false'}">
          <span class="task-row-ico" aria-hidden="true">${task.icon}</span>
          <span class="task-row-copy">
            <span class="task-row-title">${task.title}</span>
            <span class="task-row-hint">${task.hint}</span>
          </span>
          <span class="${checkCls}" aria-hidden="true">✓</span>
        </button>`;
    })
    .join('');
  return `
      <div class="phone-app-header task-header">
        <div class="phone-header-copy phone-header-summary">
          <div>
            <div class="wa-chat-name">Tugas Hari Ini</div>
            <div class="wa-chat-sub">${summary.doneCount}/${summary.total} tugas selesai</div>
          </div>
          <span class="task-percent">${summary.percent}%</span>
        </div>
      </div>
      <div class="phone-scroll-body phone-clean-body task-body">
        <div class="task-progress-card">
          <div class="task-progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${summary.percent}">
            <span style="width:${summary.percent}%"></span>
          </div>
        </div>
        <div class="task-list">${rows}</div>
        ${renderCommunityOrderCard(st)}
        ${renderTaskHistory(st)}
        ${renderCollectionAlbumCard(st)}
      </div>
    `;
}

/** Kartu Pesanan Komunitas Mingguan RT 04 (target 3 hari sayur/ikan dari Tas). */
export function renderCommunityOrderCard(st: GameState): string {
  const prog = getCommunityOrderProgress(st);
  const { order } = prog;
  const seedName = GARDEN_CROPS[order.rewardSeedCropId]?.name ?? order.rewardSeedCropId;
  const reqRows = prog.items
    .map(
      (it) => `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;padding:2px 0;color:${it.met ? '#15803d' : '#334155'};">
        <span>${it.met ? '✅' : '▫️'} ${escapeHtml(it.req.label)}</span>
        <b>${it.have}/${it.req.qty} di Tas</b>
      </div>`
    )
    .join('');

  const actionHtml = order.completed
    ? `<div style="margin-top:5px;font-size:11px;font-weight:700;color:#15803d;">✅ Pesanan selesai! Pesanan RT 04 baru muncul siklus berikutnya.</div>`
    : `<button id="phone-fulfill-community-order" type="button" class="btn-primary" ${prog.canFulfill ? '' : 'disabled'} style="width:100%;margin-top:6px;padding:6px 10px;font-size:11.5px;${prog.canFulfill ? '' : 'opacity:0.55;cursor:not-allowed;'}">
        ${prog.canFulfill ? '📦 Serahkan dari Tas & Klaim Hadiah' : '🎒 Kumpulkan Bahan di Tas Dulu'}
      </button>`;

  return `
    <div class="task-history" style="margin-top:8px;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:8px 10px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">
        <div class="task-history-title" style="margin:0;color:#92400e;">📣 Pesanan Komunitas RT 04</div>
        <span style="font-size:10.5px;font-weight:800;color:#b45309;">${order.completed ? 'Selesai' : `Sisa ${prog.daysLeft} hari`}</span>
      </div>
      <div style="font-size:11.5px;font-weight:800;color:#78350f;">${escapeHtml(order.title)}</div>
      <div style="font-size:10.5px;color:#57534e;margin:2px 0 5px;">${escapeHtml(order.description)}</div>
      ${reqRows}
      <div style="font-size:10.5px;color:#92400e;margin-top:4px;">
        🎁 Hadiah: <b>${formatRp(order.rewardMoney)}</b> · Reputasi <b>+${order.rewardReputation}</b> · <b>${order.rewardSeedQty}× Bibit ${escapeHtml(seedName)}</b>
      </div>
      ${actionHtml}
    </div>`;
}

/** Kartu ringkas Buku Koleksi / Album RT 04 (Ikan, Panen Kebun, & Kenangan Heart Events). */
export function renderCollectionAlbumCard(st: GameState): string {
  const col = getCollectionBookSummary(st);
  const fishChips = col.fish
    .map(
      (f) =>
        `<span style="display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:${f.discovered ? '#ecfdf5' : '#f1f5f9'};color:${f.discovered ? '#047857' : '#94a3b8'};border:1px solid ${f.discovered ? '#a7f3d0' : '#e2e8f0'};">${f.discovered ? f.emoji : '❓'} ${f.discovered ? f.name : '???'}${f.discovered && typeof f.bestWeightKg === 'number' ? ` · 🏆 ${f.bestWeightKg.toFixed(1)}kg` : ''}</span>`
    )
    .join('');
  const cropChips = col.crops
    .map(
      (c) =>
        `<span style="display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:${c.discovered ? '#fefce8' : '#f1f5f9'};color:${c.discovered ? '#a16207' : '#94a3b8'};border:1px solid ${c.discovered ? '#fde68a' : '#e2e8f0'};">${c.discovered ? c.emoji : '❓'} ${c.discovered ? c.name : '???'}</span>`
    )
    .join('');
  const heartItems = col.hearts
    .filter((h) => h.unlocked)
    .map(
      (h) =>
        `<div style="font-size:10.5px;color:#9d174d;padding:2px 0;">♥ <b>${h.npcName}</b> — ${h.title}</div>`
    )
    .join('');

  return `
    <div class="task-history" style="margin-top:8px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;">
        <div class="task-history-title" style="margin:0;">📖 Buku Koleksi / Album RT 04</div>
        <span style="font-size:11px;font-weight:800;color:#0f766e;">${col.totalFound}/${col.totalItems} (${col.percent}%)</span>
      </div>
      <div style="font-size:10.5px;font-weight:700;color:#475569;margin-bottom:4px;">🐟 Ikan Danau (${col.fishFound}/${col.fishTotal})</div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;">${fishChips}</div>
      <div style="font-size:10.5px;font-weight:700;color:#475569;margin-bottom:4px;">🥬 Panen Kebun (${col.cropsFound}/${col.cropsTotal})</div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;">${cropChips}</div>
      <div style="font-size:10.5px;font-weight:700;color:#475569;margin-bottom:3px;">♥ Kenangan Heart Events (${col.heartsFound}/${col.heartsTotal})</div>
      ${heartItems || '<div style="font-size:10.5px;color:#94a3b8;">Beri bingkisan favorit ke warga RT 04 untuk membuka kenangan Heart Event!</div>'}
      ${(() => {
        const bdayMemories: string[] = ensureStoryProgress(st).birthdayMemories ?? [];
        if (bdayMemories.length === 0) return '';
        return `<div style="font-size:10.5px;font-weight:700;color:#475569;margin:6px 0 3px;">🎂 Kartu Kenangan Ulang Tahun (${bdayMemories.length})</div>` +
          bdayMemories.map((m: string) => `<div style="font-size:10.5px;color:#be185d;padding:2px 0;">🎂 ${escapeHtml(m)}</div>`).join('');
      })()}
      <div style="font-size:10.5px;font-weight:700;color:#475569;margin:6px 0 4px;">★ Favorit Bingkisan Warga & Penghuni</div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;">
        ${col.npcFavorites
          .map(
            (fav) =>
              `<span style="display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:999px;font-size:10px;font-weight:700;background:${fav.discovered ? '#fdf2f8' : '#f1f5f9'};color:${fav.discovered ? '#9d174d' : '#64748b'};border:1px solid ${fav.discovered ? '#fbcfe8' : '#e2e8f0'};"><b>${escapeHtml(fav.npcName)}:</b> ${escapeHtml(fav.favoriteLabel)}</span>`
          )
          .join('')}
      </div>
      <div style="font-size:10.5px;font-weight:700;color:#475569;margin:6px 0 4px;">🏆 Milestone Koleksi Album RT 04</div>
      <div style="display:flex;flex-direction:column;gap:5px;">
        ${col.milestones
          .map((m) => {
            const btn = m.claimed
              ? `<span style="font-size:10.5px;font-weight:800;color:#15803d;">✅ Diklaim</span>`
              : m.unlocked
                ? `<button type="button" data-claim-album-milestone="${m.def.id}" class="btn-primary" style="padding:4px 8px;font-size:10.5px;">🎁 Klaim</button>`
                : `<span style="font-size:10px;color:#94a3b8;">Butuh ${m.def.requiredPercent}%</span>`;
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 7px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;">
                <div style="min-width:0;">
                  <div style="font-size:11px;font-weight:800;color:#0f172a;">${escapeHtml(m.def.title)}</div>
                  <div style="font-size:10px;color:#475569;">${formatRp(m.def.rewardMoney)} · Rep +${m.def.rewardReputation} · ${escapeHtml(m.def.collectorBonusLabel)}</div>
                </div>
                <div style="flex-shrink:0;">${btn}</div>
              </div>`;
          })
          .join('')}
      </div>
    </div>`;
}
