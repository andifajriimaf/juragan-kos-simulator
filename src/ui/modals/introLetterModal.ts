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
    <div style="flex:0 0 118px;background:#fff;padding:6px 6px 14px;border-radius:6px;box-shadow:0 4px 12px rgba(68,64,60,0.18);transform:rotate(-2.2deg);border:1px solid #e7e5e4;text-align:center;">
      <svg viewBox="0 0 120 82" width="106" height="72" aria-label="Foto kenangan kos lama" style="display:block;border-radius:3px;">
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
      <div style="font-size:9.5px;font-style:italic;color:#78716c;margin-top:4px;font-weight:700;">Kos Lama · Dulu Ramai</div>
    </div>
  `;
}

export function renderIntroLetterModalHtml(playerName: string, selectedTrait: StarterTraitId, motivation: IntroMotivation = 'warisan', traitLocked = false): string {
  const safeName = escapeHtml(playerName || 'Nak');
  const traitButtons = STARTER_TRAIT_OPTIONS.map((t) => {
    const active = t.id === selectedTrait;
    return `
      <button type="button" class="intro-trait-btn" data-trait="${t.id}" aria-pressed="${active}" ${traitLocked ? 'disabled' : ''} style="
        flex:1 1 0;min-width:92px;padding:7px 8px;border-radius:10px;cursor:pointer;text-align:left;
        border:2px solid ${active ? '#b45309' : '#d6d3d1'};
        background:${active ? '#fef3c7' : '#ffffff'};
        color:#292524;transition:border-color 0.15s,background 0.15s;
      ">
        <div style="font-size:12px;font-weight:800;color:${active ? '#92400e' : '#292524'};">${t.label}</div>
        <div style="font-size:10.5px;color:#57534e;line-height:1.25;margin-top:2px;">${t.perk}</div>
      </button>
    `;
  }).join('');

  return `
    <p style="margin:0 0 8px;font-size:12.5px;line-height:1.4;font-style:italic;color:#57534e;">${escapeHtml(INTRO_MEMORY)}</p>
    <div style="background:#fefce8;border:1.5px solid #e7d5a8;border-radius:14px;padding:12px 14px;text-align:left;color:#44403c;line-height:1.48;font-size:12.8px;margin-bottom:10px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
      ${renderVintagePolaroidSvg()}
      <div style="flex:1 1 190px;min-width:170px;">
        <div style="font-weight:800;color:#78350f;margin-bottom:4px;">Untuk ${safeName} tersayang,</div>
        ${INTRO_LETTER.map((paragraph) => `<p style="margin:0 0 5px;">${escapeHtml(paragraph)}</p>`).join('')}
        <p style="margin:0;font-size:11.5px;">Pak RT Hendra akan menunggumu.</p>
        <div style="text-align:right;font-style:italic;color:#78716c;margin-top:5px;font-size:11.5px;">— Ayah &amp; Ibu</div>
      </div>
    </div>
    <div style="text-align:left;margin-bottom:10px;">
      <div style="font-size:11.5px;font-weight:800;color:#57534e;margin-bottom:5px;">Pilih Bakat Awal Juragan:</div>
      <div id="intro-trait-list" style="display:flex;gap:6px;flex-wrap:wrap;">${traitButtons}</div>
    </div>
    <fieldset style="border:0;padding:0;margin:0 0 10px;text-align:left;">
      <legend style="font-size:11.5px;font-weight:800;color:#57534e;margin-bottom:5px;">Apa alasanmu kembali?</legend>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        ${INTRO_MOTIVATIONS.map((m) => `<button type="button" class="intro-motivation-btn" data-motivation="${m.id}" aria-pressed="${m.id === motivation}" style="flex:1 1 92px;padding:7px 8px;border-radius:10px;border:2px solid ${m.id === motivation ? '#b45309' : '#d6d3d1'};background:${m.id === motivation ? '#fef3c7' : '#fff'};color:#292524;font-size:12px;font-weight:700;cursor:pointer;">${m.label}</button>`).join('')}
      </div>
      <p style="font-size:11px;color:#57534e;margin:5px 0 0;">Pilihan cerita saja; tidak mengubah gameplay.</p>
    </fieldset>
    <button id="btn-start-intro-walk" class="btn-primary" style="width:100%;">
      Masuk ke Halaman Kos (Hari 1)
    </button>
  `;
}
