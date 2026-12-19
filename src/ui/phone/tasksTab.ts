// Layar aplikasi Tugas di HP Juragan: header hijau tua "Tugas Hari Ini" dengan
// persentase progres di kanan, kartu progress bar tipis, lalu daftar baris tugas
// berikon (centang hijau bila selesai, latar krem hangat untuk yang belum).

import type { GameState } from '../../types.ts';
import { computeDailyTaskSummary } from '../../game/core/dailyTaskList.ts';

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
      </div>
    `;
}
