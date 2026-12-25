import { isReducedMotionActive } from '../settings/motionPref.ts';

export interface CinematicOptions {
  title: string;
  subtitle?: string;
  body?: string;
  accent?: string;
  /** Lama tampil sebelum fade-out (ms). Default 2600. */
  holdMs?: number;
}

function esc(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Cutscene sinematik sederhana: letterbox + judul besar yang fade in/out.
 * Dipakai untuk momen besar (ending, akuisisi Kos Melati). Tap untuk mempercepat.
 */
export function playCinematic(opts: CinematicOptions): void {
  if (typeof document === 'undefined') return;
  const reduced = isReducedMotionActive();

  const overlay = document.createElement('div');
  overlay.className = 'cinematic-overlay';
  overlay.setAttribute('role', 'presentation');
  overlay.innerHTML = `
    <div class="cinematic-bar cinematic-bar-top"></div>
    <div class="cinematic-bar cinematic-bar-bottom"></div>
    <div class="cinematic-stage">
      <div class="cinematic-eyebrow">KOSKITA SIMULATOR</div>
      <div class="cinematic-title" style="color:${opts.accent || '#fde68a'};">${esc(opts.title)}</div>
      ${opts.subtitle ? `<div class="cinematic-sub">${esc(opts.subtitle)}</div>` : ''}
      ${opts.body ? `<div class="cinematic-body">${esc(opts.body)}</div>` : ''}
      <div class="cinematic-hint">Tap untuk lanjut</div>
    </div>
  `;
  document.body.appendChild(overlay);

  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    overlay.classList.remove('show');
    window.setTimeout(() => overlay.remove(), reduced ? 60 : 480);
  };

  requestAnimationFrame(() => overlay.classList.add('show'));
  const hold = reduced ? 1200 : Math.max(1200, opts.holdMs ?? 2600);
  const timer = window.setTimeout(finish, hold);
  overlay.addEventListener('click', () => {
    window.clearTimeout(timer);
    finish();
  });
}
