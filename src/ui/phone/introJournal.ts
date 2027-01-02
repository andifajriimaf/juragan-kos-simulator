import type { GameState } from '../../types.ts';
import { HENDRA_MESSAGE, INTRO_LETTER, INTRO_MEMORY, INTRO_PROMISE, INTRO_MOTIVATIONS, getIntroMemory } from '../../story/introNarrative.ts';
import { escapeHtml } from '../html.ts';

/** Bacaan ulang tanpa menjalankan ulang cutscene, bonus, atau tutorial. */
export function renderIntroJournal(state: GameState): string {
  if (!state.story?.prologueSeen) return '';
  const progress = state.introNarrative;
  const motivation = INTRO_MOTIVATIONS.find((m) => m.id === progress?.motivation);
  const memories = (progress?.memories ?? []).map((id) => {
    const note = getIntroMemory(id, state);
    return `<details style="margin:8px 0;"><summary><b>${escapeHtml(note.title)}</b></summary><p>${escapeHtml(note.text)}</p></details>`;
  }).join('');
  return `<div class="bill-card cerita-card">
    <div class="cerita-card-title">📖 Jurnal Warisan</div>
    <details><summary><b>Prolog — Pulang ke RT 04</b></summary>
      <p>${escapeHtml(INTRO_MEMORY)}</p><p>Pak RT Hendra — “${escapeHtml(HENDRA_MESSAGE)}”</p>
      ${motivation ? `<p>${escapeHtml(motivation.line)}</p>` : ''}
      <p>${escapeHtml(INTRO_PROMISE)}</p>
    </details>
    <details><summary><b>Surat Ayah &amp; Ibu</b></summary>
      ${INTRO_LETTER.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
      <p><i>— Ayah &amp; Ibu</i></p>
    </details>
    <details><summary><b>Kenang-kenangan keluarga</b></summary>
      <p>Foto kos lama, kunci warisan Ayah, dan buku catatan Ibu — pengingat dari mana perjalanan ini bermula.</p>
    </details>
    ${memories}
    ${progress ? '<p style="font-size:11px;">Kenangan terbuka mengikuti kehidupanmu di RT 04.</p>' : ''}
  </div>`;
}
