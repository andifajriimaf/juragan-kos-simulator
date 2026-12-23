// Game Feel / Juice ringan: floating action text (+Rp, +Bibit, +Panen, Strike!)
// dan getaran haptik opsional (navigator.vibrate) mengikuti setelan Pengaturan (getHapticsEnabled).

import { getHapticsEnabled } from '../settings/touchControlsPref.ts';
import { isReducedMotionActive } from '../settings/motionPref.ts';

export type ActionJuiceTone = 'money' | 'item' | 'harvest' | 'fish';

const MAX_ACTIVE_FLOATS = 4;

export function isActionJuiceReducedMotion(storage?: Pick<Storage, 'getItem'>): boolean {
  return isReducedMotionActive(storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined));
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

const floatTimers = new WeakMap<Element, number>();

function removeFloat(badge: Element): void {
  const tid = floatTimers.get(badge);
  if (tid !== undefined) window.clearTimeout(tid);
  floatTimers.delete(badge);
  badge.remove();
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
    removeFloat(host.firstElementChild);
  }
  const reduced = isActionJuiceReducedMotion();
  const badge = document.createElement('div');
  badge.className = reduced ? `action-juice-float tone-${tone} reduced-motion` : `action-juice-float tone-${tone}`;
  badge.textContent = text;
  host.appendChild(badge);
  floatTimers.set(badge, window.setTimeout(() => removeFloat(badge), reduced ? 650 : 1150));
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
