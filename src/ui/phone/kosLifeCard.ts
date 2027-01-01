import type { GameState } from '../../types.ts';
import { alumniLetter, availableVisit } from '../../game/tenant/kosLife.ts';
import { escapeHtml } from '../html.ts';

export function renderKosLife(st: GameState): string {
  const sp = st.story;
  if (!sp || st.testMode) return '';
  const pending = sp.alumni?.find(a => a.visit && !a.visit.completed);
  const offer = availableVisit(st);
  const history = Array.isArray(sp.kosMoments) ? sp.kosMoments : [];
  const card = pending
    ? `<div class="cal-detail-card">🎓 ${escapeHtml(pending.name)} · Hari ${Number(pending.visit!.day)} · ${pending.visit!.kind === 'reuni' ? 'Sarapan bersama' : 'Berbagi cerita di RT'}</div>`
    : offer ? `<div class="cal-detail-card">
        <b>🎓 Kabar dari ${escapeHtml(offer.person.name)}</b>
        <p>“${escapeHtml(alumniLetter(st, offer.person))}”</p>
        Undang besok pagi
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">
          <button class="btn-success" style="flex:1 1 145px;min-height:44px" data-invite-alumni="reuni" data-alumni-index="${offer.index}">Sarapan bersama<br>+5 kepuasan penghuni<br>Jika kos kosong +0,03★</button>
          <button class="btn-primary" style="flex:1 1 145px;min-height:44px" data-invite-alumni="berbagi" data-alumni-index="${offer.index}">Berbagi cerita di RT<br>+0,08★</button>
        </div></div>` : '';
  const journal = history.length ? `<details class="mini-fold"><summary>💌 Kenangan kos (${history.length})</summary>
    ${history.slice(-8).reverse().map(m => `<p><b>Hari ${Number(m.day)} · ${escapeHtml(m.sender)}</b><br>${escapeHtml(m.text)}</p>`).join('')}
    </details>` : '';
  return card + journal;
}
