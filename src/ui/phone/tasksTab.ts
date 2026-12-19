// Layar aplikasi Tugas di HP Juragan: header hijau tua "Tugas Hari Ini" dengan
// persentase progres di kanan, kartu progress bar tipis, lalu daftar baris tugas
// berikon (centang hijau bila selesai, latar krem hangat untuk yang belum).

import type { GameState } from '../../types.ts';
import { buildRecentTaskHistory, computeDailyTaskSummary } from '../../game/core/dailyTaskList.ts';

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
      </div>
    `;
}
