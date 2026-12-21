// Pemasangan router WiFi: jalankan FX di dunia + orbit sinematik, tampilkan banner
// progres "Memasang ..." yang bisa dilewati, lalu bunyikan bel saat selesai.
// Dipisah dari main.ts; host menyediakan dunia, kontrol kamera, & toast.

import { sfx } from '../audio/index';
import { escapeHtml } from './html';
import { beginHudActivity, endHudActivity } from './hud/activityProgress';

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
  const focus = host.world.playRouterInstallFx();
  host.controls.startCinematicOrbit(
    focus.targetX,
    focus.targetY,
    focus.targetZ,
    focus.radius,
    focus.height,
    1.6,
  );
  sfx.playRepair();

  document.getElementById('hud-build-progress')?.remove();
  const banner = document.createElement('div');
  banner.id = 'hud-build-progress';
  banner.className = 'hud-build-progress';
  banner.innerHTML = `
      <div class="hud-build-head">
        <div class="hud-build-title">📡 Memasang ${escapeHtml(label)}...</div>
        <button type="button" class="hud-build-skip" id="btn-skip-construction">Lewati</button>
      </div>
      <div class="hud-build-track"><div class="hud-build-fill" id="hud-build-fill"></div></div>
    `;
  document.body.appendChild(banner);
  beginHudActivity(`📡 Memasang ${label}`, 1.6);

  let finished = false;
  const startAt = performance.now();
  const durationMs = 1600;
  const finish = (skipped: boolean) => {
    if (finished) return;
    finished = true;
    endHudActivity();
    banner.remove();
    if (skipped) {
      host.world.cancelRouterInstallFx();
      host.controls.stopCinematicOrbit();
    }
    sfx.playBell();
    host.toast(`📡 ${label} terpasang! WiFi kos makin kencang & jarang gangguan.`);
  };
  document.getElementById('btn-skip-construction')?.addEventListener('click', () => {
    sfx.playClick();
    finish(true);
  });
  const tickBar = () => {
    if (finished) return;
    const pct = Math.min(100, Math.round(((performance.now() - startAt) / durationMs) * 100));
    const fill = document.getElementById('hud-build-fill');
    if (fill) fill.style.width = `${pct}%`;
    if (pct < 100) window.requestAnimationFrame(tickBar);
    else finish(false);
  };
  window.requestAnimationFrame(tickBar);
}
