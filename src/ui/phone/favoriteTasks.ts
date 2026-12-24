// Favorit adalah preferensi perangkat, tidak mengubah save, reward, atau progres tugas.
import { isDailyTaskId, type DailyTaskId } from '../../game/core/dailyTaskList.ts';
import type { GameState } from '../../types.ts';
import { taskStep } from '../../game/core/questAgenda.ts';
import { escapeHtml } from '../html.ts';

const KEY = 'koskita.phone.favoriteTasks.v1';
const TASKS: ReadonlyArray<{ id: DailyTaskId; label: string }> = [
  { id: 'sweep', label: 'Sapu' }, { id: 'water', label: 'Siram' },
  { id: 'coffee', label: 'Kopi' }, { id: 'package', label: 'Paket' },
];
let session: DailyTaskId[] = [];
let initialized = false;

export function parseFavoriteTasks(raw: string | null): DailyTaskId[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(value) ? [...new Set(value.filter(isDailyTaskId))] : [];
  } catch { return []; }
}
export function getFavoriteTasks(): DailyTaskId[] {
  try {
    if (!initialized && typeof localStorage !== 'undefined') {
      session = parseFavoriteTasks(localStorage.getItem(KEY));
      initialized = true;
    }
  } catch { /* gunakan preferensi sesi */ }
  return [...session];
}
export function toggleFavoriteTask(id: DailyTaskId): void {
  const current = getFavoriteTasks();
  session = current.includes(id) ? current.filter(x => x !== id) : [...current, id];
  try { localStorage.setItem(KEY, JSON.stringify(session)); } catch { /* sesi saja */ }
}
export function renderFavoriteTasks(st: GameState): string {
  const favorites = getFavoriteTasks();
  return `<details class="hp-card" data-phone-section="favorite-tasks">
    <summary>★ Aktivitas favorit · ${favorites.length}/${TASKS.length}</summary>
    <p>Favorit yang tersedia muncul lebih dulu di Aksi Cepat. Pilih bintang untuk mengubah.</p>
    ${TASKS.map(task => {
      const selected = favorites.includes(task.id);
      const step = taskStep(st, task.id);
      return `<div class="hp-tools"><button type="button" data-task-favorite="${task.id}" aria-pressed="${selected}">${selected ? '★' : '☆'} ${task.label}</button>
      <small>${escapeHtml(step.status)} · ${escapeHtml(step.hint)}</small></div>`;
    }).join('')}
  </details>`;
}
