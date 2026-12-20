// Game Feel / Juice ringan: floating action text (+Rp, +Bibit, +Panen, Strike!)
// dan getaran haptik opsional (navigator.vibrate) mengikuti setelan Pengaturan (getHapticsEnabled).

import { getHapticsEnabled } from '../settings/touchControlsPref.ts';
import { getMotionPreference, resolveReducedMotion } from '../settings/motionPref.ts';

export type ActionJuiceTone = 'money' | 'item' | 'harvest' | 'fish';

const MAX_ACTIVE_FLOATS = 4;

export function isActionJuiceReducedMotion(storage?: Pick<Storage, 'getItem'>): boolean {
  const pref = getMotionPreference(storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined));
  const osReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bodyReduced = typeof document !== 'undefined' && document.body?.classList.contains('reduce-motion');
  return Boolean(bodyReduced) || resolveReducedMotion(pref, osReduced);
}

/** Getaran haptik singkat (default 15ms) bila fitur Haptik aktif di Pengaturan & didukung perangkat. */
export function triggerActionHaptic(durationMs = 15, storage?: Storage): boolean {
  if (!getHapticsEnabled(storage)) return false;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  try {
    return navigator.vibrate(durationMs);
  } catch {
    return false;
  }
}

let floatContainer: HTMLDivElement | null = null;

function ensureFloatContainer(): HTMLDivElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  if (floatContainer && document.body.contains(floatContainer)) return floatContainer;
  const el = document.createElement('div');
  el.id = 'action-juice-floats';
  el.className = 'action-juice-layer';
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  floatContainer = el;
  return el;
}

/** Tampilkan teks melayang singkat di layar (GPU-composited transform/opacity, auto-hapus). */
export function spawnFloatingActionText(text: string, tone: ActionJuiceTone = 'money'): void {
  const host = ensureFloatContainer();
  if (!host) return;
  while (host.childElementCount >= MAX_ACTIVE_FLOATS && host.firstElementChild) {
    host.firstElementChild.remove();
  }
  const reduced = isActionJuiceReducedMotion();
  const badge = document.createElement('div');
  badge.className = reduced ? `action-juice-float tone-${tone} reduced-motion` : `action-juice-float tone-${tone}`;
  badge.textContent = text;
  host.appendChild(badge);
  window.setTimeout(() => {
    badge.remove();
  }, reduced ? 650 : 1150);
}

export interface ActionJuiceOptions {
  readonly text: string;
  readonly tone?: ActionJuiceTone;
  readonly hapticMs?: number;
  readonly onBurst?: () => void;
}

/** Gabungkan floating text + optional particle burst + optional haptic (15ms). */
export function playActionJuice(opts: ActionJuiceOptions): void {
  spawnFloatingActionText(opts.text, opts.tone ?? 'money');
  if (opts.onBurst) opts.onBurst();
  triggerActionHaptic(opts.hapticMs ?? 15);
}
