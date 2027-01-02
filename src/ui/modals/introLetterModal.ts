import type { StarterTraitId } from '../../types';
import { introName, INTRO_LETTER, INTRO_MOTIVATIONS, type IntroMotivation } from '../../story/introNarrative.ts';

export interface StarterTraitOption {
  id: StarterTraitId;
  label: string;
  perk: string;
}

export const STARTER_TRAIT_OPTIONS: readonly StarterTraitOption[] = [
  { id: 'ramah', label: 'Ramah', perk: '+0,15 Rating awal' },
  { id: 'cekatan', label: 'Cekatan', perk: 'Hemat 20% energi' },
  { id: 'hemat', label: 'Hemat', perk: '+Rp 50rb modal awal' },
] as const;

function escapeHtml(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Two pages of the desk journal. No modal or automatic dismissal. */
export function renderIntroLetterModalHtml(
  playerName: string,
  selectedTrait: StarterTraitId,
  motivation: IntroMotivation = 'warisan',
  traitLocked = false,
): string {
  return `
    <section class="hc-letter" aria-label="Surat Ayah dan Ibu">
      <div class="hc-page"><h2>Untuk ${escapeHtml(introName(playerName, 'anak kami'))} tersayang,</h2>
        <p>${escapeHtml(INTRO_LETTER[0])}</p>
        <p>${escapeHtml(INTRO_LETTER[1])}</p>
      </div>
      <div class="hc-page"><h2>Pesan kami</h2>
        <p>${escapeHtml(INTRO_LETTER[2])}</p><p>${escapeHtml(INTRO_LETTER[3])}</p>
        <p class="hc-sign">Ayah &amp; Ibu ♡</p>
        <button id="hc-keep" type="button" aria-label="Simpan surat titipan Pak RT Hendra">Simpan surat</button>
      </div>
    </section>
    <section class="hc-choices" aria-label="Catatan pertama">
      <h2>Catatan pertamaku</h2>
      <fieldset><legend>Bakat awalku</legend>
        <div>${STARTER_TRAIT_OPTIONS.map((t) => `<button type="button" data-trait="${t.id}" aria-pressed="${t.id === selectedTrait}" ${traitLocked ? 'disabled' : ''}>${t.label}<small>${t.perk}</small></button>`).join('')}</div>
      </fieldset>
      <fieldset><legend>Aku pulang untuk…</legend>
        <div>${INTRO_MOTIVATIONS.map((m) => `<button type="button" data-motivation="${m.id}" aria-pressed="${m.id === motivation}">${m.label}</button>`).join('')}</div>
      </fieldset>
      <button id="btn-start-intro-walk" type="button">Tutup buku</button>
    </section>`;
}
