// Pemasangan router WiFi: jalankan FX di dunia + orbit sinematik, tampilkan banner
// progres "Memasang ..." yang bisa dilewati, lalu bunyikan bel saat selesai.
// Dipisah dari main.ts; host menyediakan dunia, kontrol kamera, & toast.

import { sfx } from '../audio/index';
import { escapeHtml } from './html';
import { beginHudActivity, endHudActivity } from './hud/activityProgress';
import { isActionJuiceReducedMotion } from './hud/actionJuice';

/** Bagian JuraganKosGame yang dipakai animasi pemasangan router. */
export interface RouterInstallFxHost {
  readonly world: {
    playRouterInstallFx(): { targetX: number; targetY: number; targetZ: number; radius: number; height: number };
    cancelRouterInstallFx(): void;
  };
  readonly controls: {
    startCinematicOrbit(
      targetX: number,
      targetY: number,
      targetZ: number,
      radius: number,
      height: number,
      duration: number
    ): void;
    stopCinematicOrbit(): void;
  };
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
}

export function triggerRouterInstallFx(host: RouterInstallFxHost, label: string): void {
  const reduced = isActionJuiceReducedMotion();
  const focus = host.world.playRouterInstallFx();
  if (!reduced) {
    host.controls.startCinematicOrbit(
      focus.targetX,
      focus.targetY,
      focus.targetZ,
      focus.radius,
      focus.height,
      1.6,
    );
  }
  sfx.playRepair();

  document.querySelectorAll('.hud-build-progress').forEach((el) => el.remove());
  const banner = document.createElement('div');
  banner.className = 'hud-build-progress';
  const skipId = 'btn-skip-router-install';
  const fillId = 'hud-router-install-fill';
  banner.innerHTML = `
      <div class="hud-build-head">
        <div class="hud-build-title">📡 Memasang ${escapeHtml(label)}...</div>
        <button type="button" class="hud-build-skip" id="${skipId}">Lewati</button>
      </div>
      <div class="hud-build-track"><div class="hud-build-fill" id="${fillId}"></div></div>
    `;
  document.body.appendChild(banner);
  const fill = document.getElementById(fillId);
  const durationMs = reduced ? 250 : 1600;
  beginHudActivity(`📡 Memasang ${label}`, durationMs / 1000);

  let finished = false;
  let rafId = 0;
  const startAt = performance.now();
  const finish = (skipped: boolean) => {
    if (finished) return;
    finished = true;
    if (rafId) window.cancelAnimationFrame(rafId);
    endHudActivity();
    banner.remove();
    if (skipped || reduced) {
      host.world.cancelRouterInstallFx();
      host.controls.stopCinematicOrbit();
    }
    sfx.playBell();
    host.toast(`📡 ${label} terpasang! WiFi kos makin kencang & jarang gangguan.`);
  };
  document.getElementById(skipId)?.addEventListener('click', () => {
    sfx.playClick();
    finish(true);
  });
  const tickBar = () => {
    if (finished) return;
    const pct = Math.min(100, Math.round(((performance.now() - startAt) / durationMs) * 100));
    if (fill) fill.style.width = `${pct}%`;
    if (pct < 100) rafId = window.requestAnimationFrame(tickBar);
    else finish(false);
  };
  rafId = window.requestAnimationFrame(tickBar);
}
