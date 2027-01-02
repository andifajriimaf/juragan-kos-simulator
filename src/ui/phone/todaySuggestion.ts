import { nextLocalActivity } from '../../game/core/activityRecap.ts';
import { renderFavoriteTasks } from './favoriteTasks.ts';
import type { GameState } from '../../types.ts';
import { evaluateFirst30Minutes } from '../../game/core/firstSessionAudit.ts';
import { evaluateLateGameActivities } from '../../game/core/lateGameProgressAudit.ts';
import { getDailyTaskFocusOption } from '../../game/core/dailyTaskVariety.ts';
import { evaluateDailyRepetition } from '../../game/core/playLoopAudit.ts';
import { escapeHtml } from '../html.ts';

const routes: Record<string, [string, string]> = {
  lamp: ['rooms', 'Buka kamar'], furniture: ['shop', 'Buka toko'], tenant: ['peta', 'Lihat peta'],
  wa: ['wa', 'Buka pesan'], rent: ['billing', 'Cek tagihan'],
  garden: ['peta', 'Lihat peta'], fishing: ['peta', 'Lihat peta'],
  laundry: ['usaha', 'Cek usaha'], late_investment: ['bank', 'Buka bank'],

};

function card(id: string, title: string, hint: string): string {
  const route = routes[id];
  const order = id === 'community_order' ? '<button type="button" class="hp-card" data-show-order>Lihat pesanan →</button>' : '';
  return `<section class="hp-card"><strong>${escapeHtml(title)}</strong>
    <p>${escapeHtml(hint)}</p>
    ${route ? `<button type="button" class="hp-card" data-app="${route[0]}">${route[1]} →</button>` : order}
  </section>`;
}

/** Satu langkah relevan, tanpa mengubah fokus atau mengklaim hadiah otomatis. */
function renderTodaySuggestionCard(st: GameState): string {
  const tip = nextLocalActivity(st);
  if (tip && st.story?.claimedChapters?.length) return card(tip.id, tip.title, tip.hint);
  if (st.rooms.length >= 12 && st.sideBusiness === 'laundry') {
    const choices = evaluateLateGameActivities(st).rows.filter(r => r.unlocked && (routes[r.id] || r.id === 'community_order'));
    const pick = choices.length ? choices[(st.day - 1) % choices.length] : undefined;
    if (pick) return card(pick.id, pick.icon + ' ' + pick.label, pick.note);
  }
  if (!st.story?.claimedChapters?.length) {
    const next = evaluateFirst30Minutes(st).next;
    if (next) return card(next.id, next.icon + ' ' + next.label, next.hint);
  }
  const routine = evaluateDailyRepetition(st);
  if (routine.verdict !== 'monoton') return '';
  const option = getDailyTaskFocusOption(routine.suggestedFocus);
  return `<section class="hp-card"><strong>Coba rutinitas berbeda</strong>
    <p>${escapeHtml(option.hint)}</p>
    <button class="hp-card" type="button" data-task-focus="${option.id}">Pilih ${escapeHtml(option.label)}</button>
  </section>`;
}

export function renderTodaySuggestion(st: GameState): string {
  return renderTodaySuggestionCard(st) + renderFavoriteTasks(st);
}
