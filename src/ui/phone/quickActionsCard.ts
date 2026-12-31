import { getFavoriteTasks } from './favoriteTasks.ts';
// D-36: Strip "Aksi Cepat" di Beranda HP Juragan.
// Satu ketukan untuk aksi kontekstual (paket, tagih semua, restok deterjen)
// tanpa membuka menu lain dulu. Aktivitas rutin disembunyikan di Beranda.

import type { GameState } from '../../types.ts';
import { getQuickActions, type QuickActionId } from '../../game/core/quickActions.ts';
import { escapeHtml } from '../html.ts';

/** Aktivitas rutin yang tidak ditawarkan lagi di Beranda HP (sapu, siram, servis). */
const HOME_HIDDEN_QUICK_ACTIONS: readonly QuickActionId[] = ['sweep', 'water', 'bulk_maintain'];

/** HTML tombol aksi cepat (string kosong bila tidak ada aksi yang bisa dipakai). */
export function renderQuickActionsCard(st: GameState): string {
  const actions = getQuickActions(st, getFavoriteTasks())
    .filter((action) => !HOME_HIDDEN_QUICK_ACTIONS.includes(action.id));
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
  return `<details class="hp-card phone-rec-card" data-phone-section="quick-actions" open>
    <summary>🌿 Aksi Cepat (${actions.length})</summary>
    <div class="phone-quick-actions" data-quick-actions="1" role="group" aria-label="Aksi Cepat">${buttons}</div>
  </details>`;
}
