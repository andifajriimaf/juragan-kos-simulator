import type { StarterTraitId } from '../../types';
import { INTRO_LETTER, INTRO_MEMORY, INTRO_MOTIVATIONS, type IntroMotivation } from '../../story/introNarrative.ts';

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

function renderVintagePolaroidSvg(): string {
  return `
    <div style="float:right;width:98px;margin:2px 0 6px 10px;background:#fff;padding:6px 6px 14px;border-radius:6px;box-shadow:0 4px 12px rgba(68,64,60,0.18);transform:rotate(-2.2deg);border:1px solid #e7e5e4;text-align:center;">
      <svg viewBox="0 0 120 82" width="84" height="57" aria-label="Foto kenangan kos lama" style="display:block;border-radius:3px;">
        <defs>
          <linearGradient id="polaroid-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#fde68a"/>
            <stop offset="100%" stop-color="#fef3c7"/>
          </linearGradient>
        </defs>
        <rect width="120" height="82" fill="url(#polaroid-sky)"/>
        <circle cx="96" cy="18" r="9" fill="#fbbf24" opacity="0.85"/>
        <rect y="60" width="120" height="22" fill="#d6c5a3"/>
        <ellipse cx="18" cy="48" rx="14" ry="13" fill="#65a30d" opacity="0.85"/>
        <rect x="16" y="54" width="4" height="12" fill="#78350f"/>
        <polygon points="24,38 64,20 104,38" fill="#b45309"/>
        <rect x="28" y="38" width="72" height="26" fill="#fef3c7" stroke="#a16207" stroke-width="1"/>
        <rect x="35" y="45" width="11" height="19" rx="1" fill="#92400e"/>
        <rect x="58" y="45" width="11" height="19" rx="1" fill="#92400e"/>
        <rect x="81" y="45" width="11" height="19" rx="1" fill="#92400e"/>
        <rect x="48" y="46" width="7" height="8" fill="#fde68a" stroke="#92400e" stroke-width="0.9"/>
        <rect x="71" y="46" width="7" height="8" fill="#fde68a" stroke="#92400e" stroke-width="0.9"/>
        <rect width="120" height="82" fill="#78350f" opacity="0.08"/>
      </svg>
      <div style="font-size:9.5px;font-style:italic;color:#78716c;margin-top:4px;font-weight:700;">Kos dulu</div>
    </div>
  `;
}

export function renderIntroLetterModalHtml(playerName: string, selectedTrait: StarterTraitId, motivation: IntroMotivation = 'warisan', traitLocked = false): string {
  const safeName = escapeHtml(playerName || 'Nak');
  return `
    <div class="welcome-letter">
      <article class="welcome-note" tabindex="0" aria-label="Surat keluarga">
        ${renderVintagePolaroidSvg()}
        <p class="welcome-memory">${escapeHtml(INTRO_MEMORY)}</p>
        <strong>Untuk ${safeName} tersayang,</strong>
        ${INTRO_LETTER.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('')}
        <p>Pak RT Hendra akan menunggumu.</p>
        <footer>— Ayah &amp; Ibu</footer>
      </article>
      <div class="welcome-choices">
        <fieldset>
          <legend>${traitLocked ? 'Bakatmu' : 'Pilih bakat awalmu'}</legend>
          <div id="intro-trait-list">
            ${STARTER_TRAIT_OPTIONS.map((t) => `
              <button type="button" class="intro-trait-btn" data-trait="${t.id}" aria-pressed="${t.id === selectedTrait}" ${traitLocked ? 'disabled' : ''}>
                <strong>${t.label}</strong><span>${t.perk}</span>
              </button>
            `).join('')}
          </div>
        </fieldset>
        <fieldset>
          <legend>Apa alasanmu pulang?</legend>
          <div class="welcome-reasons">
            ${INTRO_MOTIVATIONS.map((m) => `<button type="button" class="intro-motivation-btn" data-motivation="${m.id}" aria-pressed="${m.id === motivation}">${m.label}</button>`).join('')}
          </div>
          <small>Pilihan ini hanya memengaruhi cerita.</small>
        </fieldset>
        <button id="btn-start-intro-walk" class="btn-primary" type="button">Mulai Hari Pertama</button>
      </div>
    </div>
  `;
}
