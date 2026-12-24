// Animasi pembangunan/renovasi ekspansi: jalankan FX dunia + orbit sinematik,
// tampilkan banner progres "Membangun ..." yang bisa dilewati, bunyikan palu tiap
// beberapa detik, lalu toast selesai sesuai jenis konstruksi. Dipisah dari main.ts.

import { sfx } from '../audio/index';
import { escapeHtml } from './html';
import { CONSTRUCTION_DURATION_SEC, type ConstructionKind } from '../world/constructionAnimation';
import { beginHudActivity, endHudActivity } from './hud/activityProgress';
import { isActionJuiceReducedMotion } from './hud/actionJuice';

let buildBannerSeq = 0;

/** Bagian JuraganKosGame yang dipakai animasi konstruksi ekspansi. */
export interface ExpansionConstructionHost {
  readonly world: {
    playConstructionAnimation(
      kind: ConstructionKind,
      durationSec?: number
    ): {
      targetX: number;
      targetY: number;
      targetZ: number;
      radius: number;
      height: number;
    };
    cancelConstructionAnimation(): void;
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

export function triggerExpansionConstructionFx(
  host: ExpansionConstructionHost,
  kind: ConstructionKind,
  label: string,
  durationSec: number = CONSTRUCTION_DURATION_SEC
): void {
  const reduced = isActionJuiceReducedMotion();
  const effectiveDuration = reduced ? 0.25 : durationSec;
  const focus = host.world.playConstructionAnimation(kind, effectiveDuration);
  if (!reduced) {
    host.controls.startCinematicOrbit(
      focus.targetX,
      focus.targetY,
      focus.targetZ,
      focus.radius,
      focus.height,
      effectiveDuration,
    );
  }
  sfx.playRepair();

  // Floating construction progress banner on HUD with optional Skip button
  document.querySelectorAll('.hud-build-progress').forEach((el) => el.remove());
  const bannerId = `hud-build-progress-${++buildBannerSeq}`;
  const skipId = `btn-skip-construction-${buildBannerSeq}`;
  const fillId = `hud-build-fill-${buildBannerSeq}`;
  const banner = document.createElement('div');
  banner.id = bannerId;
  banner.className = 'hud-build-progress';
  const actionVerb =
    kind === 'cat_bangunan'
      ? 'Mengecat'
      : kind === 'fasad_mewah'
        ? 'Merenovasi'
        : kind === 'tema_kos'
          ? 'Mengganti'
          : kind === 'rak_sepatu' || kind === 'dispenser_bersama' || kind === 'fasilitas'
            ? 'Memasang'
            : 'Membangun';
  banner.innerHTML = `
      <div class="hud-build-head">
        <div class="hud-build-title">🏗️ ${actionVerb} ${escapeHtml(label)}...</div>
        <button type="button" class="hud-build-skip" id="${skipId}">Lewati</button>
      </div>
      <div class="hud-build-track"><div class="hud-build-fill" id="${fillId}"></div></div>
    `;
  document.body.appendChild(banner);
  const fill = document.getElementById(fillId);
  // Bar progres kecil di HUD: nama aktivitas + sisa waktu (hilang saat selesai/dilewati).
  beginHudActivity(`🏗️ ${actionVerb} ${label}`, effectiveDuration);

  let finished = false;
  let rafId = 0;
  const startAt = performance.now();
  const durationMs = effectiveDuration * 1000;
  const hammerDelays = reduced
    ? []
    : [400, 1250, 2150, 3050, 3950, 4650].filter((ms) => ms < durationMs - 300);
  const timers: number[] = [];
  for (const ms of hammerDelays) {
    timers.push(window.setTimeout(() => {
      if (!finished) sfx.playPlace();
    }, ms));
  }

  const finishConstruction = (skipped: boolean) => {
    if (finished) return;
    finished = true;
    if (rafId) window.cancelAnimationFrame(rafId);
    endHudActivity();
    for (const tid of timers) window.clearTimeout(tid);
    banner.remove();
    if (skipped || reduced) {
      host.world.cancelConstructionAnimation();
      host.controls.stopCinematicOrbit();
    }
    sfx.playBell();
    if (kind === 'lahan_baru') {
      host.toast(
        `🎉 ${label} selesai dibangun! Fitur baru terbuka: warga yang lewat di jalan kadang menawarkan Promo Furnitur Keliling (-30%)!`,
      );
    } else if (kind === 'lift') {
      host.toast(`🎉 ${label} siap dipakai! Penghuni & Juragan kini bisa naik-turun lewat Lift Kaca!`);
    } else if (kind === 'laundry' || kind === 'laundry_mewah') {
      host.toast(`🎉 ${label} selesai dibangun & siap melayani pelanggan!`);
    } else if (kind === 'fasad_mewah') {
      host.toast(`✨ ${label} selesai! Tiang marmer, lampu LED, & fasad mewah aktif!`);
    } else if (kind === 'tema_kos') {
      host.toast(`🎨 ${label} berhasil diterapkan ke seluruh bangunan kos!`);
    } else if (kind === 'cat_bangunan') {
      host.toast(`🎨 ${label} selesai! Tampilan bangunan kos makin segar!`);
    } else if (kind === 'taman_mewah' || kind === 'kolam_mewah' || kind === 'yard_decor') {
      host.toast(`🌿 ${label} selesai dibangun di halaman kos! Makin asri & nyaman!`);
    } else if (kind === 'rak_sepatu' || kind === 'dispenser_bersama' || kind === 'fasilitas') {
      host.toast(`🔧 ${label} selesai dipasang & langsung aktif untuk seluruh penghuni!`);
    } else {
      host.toast(`🎉 ${label} resmi selesai dibangun! Kamar baru siap disewakan, Juragan!`);
    }
  };

  document.getElementById(skipId)?.addEventListener('click', () => {
    sfx.playClick();
    finishConstruction(true);
  });

  const tickBar = () => {
    if (finished) return;
    const pct = Math.min(100, Math.round(((performance.now() - startAt) / durationMs) * 100));
    if (fill) fill.style.width = `${pct}%`;
    if (pct < 100) {
      rafId = window.requestAnimationFrame(tickBar);
    } else {
      finishConstruction(false);
    }
  };
  rafId = window.requestAnimationFrame(tickBar);
}
