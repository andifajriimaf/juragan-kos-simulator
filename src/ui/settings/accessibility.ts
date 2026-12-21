import { applyReducedMotionToBody, getMotionPreference, resolveReducedMotion } from './motionPref.ts';

export type AccessOption = 'contrast' | 'steady';
const keys = {contrast:'juragan_kos_contrast_v1', steady:'juragan_kos_steady_v1'};
export function accessEnabled(option: AccessOption, storage: Pick<Storage,'getItem'>) {
  try { return storage.getItem(keys[option]) === '1'; } catch { return false; }
}

export function setAccess(option: AccessOption, enabled: boolean, storage: Pick<Storage,'setItem'>,
  classes: {toggle(name: string, force: boolean): void} = document.body.classList) {
  try { storage.setItem(keys[option], enabled ? '1' : '0'); } catch { /* Berlaku selama sesi ini. */ }
  classes.toggle(option === 'contrast' ? 'high-contrast' : 'steady-camera', enabled);
}

export function bindAccessibility(signal: AbortSignal) {
  const body = document.body;
  body.classList.toggle('high-contrast', accessEnabled('contrast', localStorage));
  body.classList.toggle('steady-camera', accessEnabled('steady', localStorage));
  const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const syncMotion = () => applyReducedMotionToBody(
    resolveReducedMotion(getMotionPreference(localStorage), media?.matches ?? false), body.classList);
  syncMotion();
  media?.addEventListener?.('change', syncMotion, {signal});

  const viewport = window.visualViewport;
  if (!viewport) return;
  let frame = 0;
  const reposition = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const el = document.activeElement;
      const editing = el instanceof HTMLElement && el.matches('input:not([type=range]):not([type=checkbox]),textarea,[contenteditable=true]');
      const clipped = editing && viewport.scale === 1 && viewport.height < window.innerHeight - 60;
      body.classList.toggle('keyboard-visible', clipped);
      if (!editing) return;
      if (clipped) {
        body.style.setProperty('--usable-height', viewport.height+'px');
        body.style.setProperty('--usable-top', viewport.offsetTop+'px');
      }
      const bounds = el.getBoundingClientRect();
      if (bounds.bottom > viewport.offsetTop + viewport.height - 8 || bounds.top < viewport.offsetTop + 8)
        el.scrollIntoView({block:'center', inline:'nearest', behavior:'instant'});
    });
  };
  viewport.addEventListener('resize', reposition, {signal});
  document.addEventListener('focusin', reposition, {signal});
  document.addEventListener('focusout', reposition, {signal});
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), {once:true});
}
