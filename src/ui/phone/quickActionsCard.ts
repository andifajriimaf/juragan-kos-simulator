import { getFavoriteTasks } from './favoriteTasks.ts';
// D-36: Strip "Aksi Cepat" di Beranda HP Juragan.
// Satu ketukan untuk aktivitas yang sering dilakukan (sapu, siram, kopi,
// tagih semua, servis semua, restok deterjen) tanpa membuka menu lain dulu.

import type { GameState } from '../../types.ts';
import { getQuickActions } from '../../game/core/quickActions.ts';
import { escapeHtml } from '../html.ts';

/** HTML tombol aksi cepat (string kosong bila tidak ada aksi yang bisa dipakai). */
export function renderQuickActionsCard(st: GameState): string {
  const actions = getQuickActions(st, getFavoriteTasks());
  if (actions.length === 0) return '';
  const buttons = actions
    .map((action) => {
      const disabled = Boolean(action.disabled);
      const reason = disabled ? 'Saldo kurang' : '';
      const aria = escapeHtml(reason ? `${action.hint} · ${reason}` : action.hint);
      return `<button type="button" class="phone-quick-act-btn${disabled ? ' is-disabled' : ''}" data-quick-action="${action.id}" aria-label="${aria}" title="${aria}" ${disabled ? 'disabled' : ''}>
        <span class="phone-quick-act-ico" aria-hidden="true">${action.icon}</span>
        <span class="phone-quick-act-lbl">${escapeHtml(action.label)}</span>
        ${reason ? `<span class="phone-quick-act-reason">${reason}</span>` : ''}
      </button>`;
    })
    .join('');
  return `<div class="phone-quick-actions" data-quick-actions="1" role="group" aria-label="Aksi Cepat">${buttons}</div>`;
}
