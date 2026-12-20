// Layar aplikasi Tugas di HP Juragan: header hijau tua "Tugas Hari Ini" dengan
// persentase progres di kanan, kartu progress bar tipis, lalu daftar baris tugas
// berikon (centang hijau bila selesai, latar krem hangat untuk yang belum).

import type { GameState } from '../../types.ts';
import { buildRecentTaskHistory, computeDailyTaskSummary } from '../../game/core/dailyTaskList.ts';
import { getCollectionBookSummary } from '../../story/collectionBook.ts';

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
        ${renderTaskHistory(st)}
        ${renderCollectionAlbumCard(st)}
      </div>
    `;
}

/** Kartu ringkas Buku Koleksi / Album RT 04 (Ikan, Panen Kebun, & Kenangan Heart Events). */
export function renderCollectionAlbumCard(st: GameState): string {
  const col = getCollectionBookSummary(st);
  const fishChips = col.fish
    .map(
      (f) =>
        `<span style="display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:${f.discovered ? '#ecfdf5' : '#f1f5f9'};color:${f.discovered ? '#047857' : '#94a3b8'};border:1px solid ${f.discovered ? '#a7f3d0' : '#e2e8f0'};">${f.discovered ? f.emoji : '❓'} ${f.discovered ? f.name : '???'}</span>`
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
    </div>`;
}
