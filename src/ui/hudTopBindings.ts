// Binding tombol HUD bagian atas: preset jarak kamera, kecepatan waktu, kartu jam,
// kartu reputasi, dan tombol kopi. Dipindah dari `main.ts`; teks, urutan cek, dan
// perilaku tidak diubah.

import type { CameraDistancePreset, GameState } from '../types.ts';
import { sfx } from '../audio/index.ts';
import { formatRp as formatRupiah } from '../data/data.ts';
import { isCameraDistancePreset } from '../controls/cameraPresets.ts';
import { getRatingTierInfo } from '../data/economyConfig.ts';
import { getActiveChapter, getCurrentPlayerLevel, MAX_STORY_LEVEL } from '../story/story.ts';
import { canSleepNow, EARLY_SLEEP_HOUR } from '../game/core/sleepRules.ts';

export interface HudTopBindingsHost {
  readonly started: boolean;
  readonly pakRtIntroLocked: boolean;
  readonly modalOpen: boolean;
  readonly state: GameState;
  /** Daftar tombol preset yang diisi sekali saat binding. */
  readonly cameraPresetBtns: HTMLButtonElement[];
  /** Nilai `timeSpeed` orkestrator (1×/2×/3×). */
  getTimeSpeed(): 1 | 2 | 3;
  setTimeSpeed(next: 1 | 2 | 3): void;
  getLastCameraPresetUi(): CameraDistancePreset | null;
  setLastCameraPresetUi(preset: CameraDistancePreset): void;
  getControlsCameraPreset(): CameraDistancePreset;
  setControlsCameraPreset(preset: CameraDistancePreset, instant: boolean): void;
  setStateCameraPreset(preset: CameraDistancePreset): void;

  save(): void;
  syncAndSave(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  openModal(title: string, html: string): void;
  closeModal(): void;
  openPhone(tab?: 'calendar' | 'home' | 'wa' | 'shop' | 'renovasi' | 'billing' | 'bank' | 'staf' | 'rival'): void;
  openStoryChaptersModal(): void;
  logBankTx(title: string, amount: number, category: 'sewa' | 'usaha' | 'belanja' | 'perbaikan' | 'lainnya'): void;
  startSleepSequence(): void;
  playPlayerGesture(gesture: 'celebrate', duration?: number): void;
  spawnPlayerFeedback(kind: 'sparkle'): void;
}

/** Tiga tombol preset jarak kamera di panel kamera HUD (dekat / sedang / lebar). */
export function bindCameraPresetButtons(host: HudTopBindingsHost): void {
  const btns = document.querySelectorAll<HTMLButtonElement>('#camera-panel [data-cam-preset]');
  for (const btn of Array.from(btns)) {
    host.cameraPresetBtns.push(btn);
    btn.addEventListener('click', () => {
      if (!host.started || host.pakRtIntroLocked) return;
      const preset = btn.dataset.camPreset;
      if (!isCameraDistancePreset(preset)) return;
      sfx.playClick();
      host.setStateCameraPreset(preset);
      host.setControlsCameraPreset(preset, false);
      syncCameraPresetUi(host, preset);
      host.save();
    });
  }
  syncCameraPresetUi(host, host.getControlsCameraPreset());
}

/** Tandai tombol preset aktif (hanya menulis DOM saat pilihannya berubah). */
export function syncCameraPresetUi(host: HudTopBindingsHost, preset: CameraDistancePreset): void {
  if (host.getLastCameraPresetUi() === preset) return;
  host.setLastCameraPresetUi(preset);
  for (const btn of host.cameraPresetBtns) {
    const on = btn.dataset.camPreset === preset;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

/** Binding tombol HUD atas: kecepatan waktu, kartu jam, kartu reputasi, tombol kopi. */
export function bindHudTopButtons(host: HudTopBindingsHost): void {
  const openObjectiveModal = () => {
    sfx.playClick();
    host.openStoryChaptersModal();
  };
  const hudObjEl = document.getElementById('hud-objective');
  hudObjEl?.addEventListener('click', openObjectiveModal);
  hudObjEl?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      openObjectiveModal();
    }
  });

  const btnTimeSpeed = document.getElementById('btn-time-speed');
  btnTimeSpeed?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!host.started || host.pakRtIntroLocked) return;
    sfx.playClick();
    const cur = host.getTimeSpeed();
    const next: 1 | 2 | 3 = cur === 1 ? 2 : cur === 2 ? 3 : 1;
    host.setTimeSpeed(next);
    btnTimeSpeed.textContent = `${next}×`;
    btnTimeSpeed.classList.toggle('fast', next > 1);
    host.toast(
      next === 1 ? 'Kecepatan waktu normal (1×).' : `Kecepatan waktu dipercepat ${next}×!`
    );
  });

  const openClockCalendar = () => {
    if (!host.started || host.modalOpen || host.pakRtIntroLocked) return;
    sfx.playClick();
    host.openPhone('calendar');
  };
  const hudClockCard = document.getElementById('hud-clock-card');
  hudClockCard?.addEventListener('click', openClockCalendar);
  hudClockCard?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openClockCalendar();
    }
  });

  const openReputationPopup = () => {
    if (!host.started || host.modalOpen || host.pakRtIntroLocked) return;
    sfx.playClick();
    const rating = host.state.rating;
    const tier = getRatingTierInfo(rating);
    const lvl = getCurrentPlayerLevel(host.state);
    const activeChapter = getActiveChapter(host.state);
    const curEnergy = Math.round(host.state.energy ?? 100);
    const occupied = host.state.rooms.filter((r) => r.tenant).length;
    const totalRooms = host.state.rooms.length;
    const nextGoalHtml = activeChapter
      ? `<div style="font-size:12.5px;margin-top:4px;color:#334155;">
          <strong>Lv.${activeChapter.id} — ${activeChapter.title}</strong><br/>
          <span>🎯 ${activeChapter.objectiveLabel}</span>
        </div>`
      : `<div style="font-size:12.5px;margin-top:4px;color:#15803d;"><strong>🏆 Semua ${MAX_STORY_LEVEL} level sudah tuntas!</strong></div>`;
    host.openModal(
      '⭐ Ringkasan Reputasi & Level Kos',
      `
        <div style="display:grid;gap:8px;font-size:13px;">
          <div class="dialog-bubble" style="margin:0;padding:9px 11px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong>★ ${rating.toFixed(1)} / 5.0 · Lv.${lvl}/${MAX_STORY_LEVEL}</strong>
              <span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:${tier.badgeColor};color:#fff;">${tier.label}</span>
            </div>
            <div style="font-size:12px;color:#475569;margin-top:4px;">${tier.effectsSummary}</div>
            <div style="font-size:11.5px;color:#64748b;margin-top:3px;">🏠 Kamar terisi: <strong>${occupied}/${totalRooms}</strong></div>
          </div>
          <div class="dialog-bubble" style="margin:0;padding:9px 11px;">
            <strong>📈 Syarat Naik Level Berikutnya</strong>
            ${nextGoalHtml}
          </div>
          <div class="dialog-bubble" style="margin:0;padding:9px 11px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong>⚡ Energi Juragan</strong>
              <strong>${curEnergy}%</strong>
            </div>
            <div style="height:8px;border-radius:999px;background:#e2e8f0;overflow:hidden;margin-top:5px;">
              <div style="height:100%;width:${Math.max(0, Math.min(100, curEnergy))}%;background:${curEnergy <= 25 ? '#ef4444' : curEnergy <= 55 ? '#f59e0b' : '#22c55e'};border-radius:999px;"></div>
            </div>
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
          <button class="btn-primary" id="btn-rep-open-missions" style="flex:1;min-width:120px;">📋 Misi &amp; Level</button>
          <button class="btn-success" id="btn-rep-open-coffee" style="flex:1;min-width:120px;">☕ Ngopi / Tidur</button>
          <button class="btn-secondary" id="btn-rep-close">Tutup</button>
        </div>
      `
    );
    document.getElementById('btn-rep-open-missions')?.addEventListener('click', () => {
      sfx.playClick();
      host.closeModal();
      host.openStoryChaptersModal();
    });
    document.getElementById('btn-rep-open-coffee')?.addEventListener('click', () => {
      sfx.playClick();
      host.closeModal();
      document.getElementById('btn-coffee')?.click();
    });
    document.getElementById('btn-rep-close')?.addEventListener('click', () => {
      sfx.playClick();
      host.closeModal();
    });
  };
  const hudRepCard = document.getElementById('hud-reputation-card');
  hudRepCard?.addEventListener('click', openReputationPopup);
  hudRepCard?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openReputationPopup();
    }
  });
  // Chip rating di kanan atas membuka popup reputasi & level yang sama.
  const hudRatingChip = document.getElementById('hud-rating-chip');
  hudRatingChip?.addEventListener('click', openReputationPopup);
  hudRatingChip?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openReputationPopup();
    }
  });

  document.getElementById('btn-coffee')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!host.started || host.pakRtIntroLocked) return;
    const cur = Math.round(host.state.energy ?? 100);
    const coffeePrice = host.state.testMode ? 0 : 15_000;
    const canBuy = host.state.money >= coffeePrice;
    const canSleepModal = canSleepNow(host.state.timeOfDay, cur, Boolean(host.state.testMode));
    host.openModal(
      '☕ Istirahat & Pulihkan Energi',
      `
        <div class="dialog-bubble">
          <strong>Energi saat ini: ${cur}%</strong>
          <p style="margin:6px 0 0;font-size:13.5px;">Pilih mau beli kopi panas untuk lanjut beraktivitas atau pulang tidur untuk memulihkan energi 100% keesokan harinya.</p>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
          <button class="btn-success" id="btn-opt-buy-coffee" ${canBuy && cur < 98 ? '' : 'disabled'}>
            ☕ Beli Kopi Panas (+45% Energi · ${coffeePrice === 0 ? 'GRATIS · Mode Tes' : `Bayar ${formatRupiah(coffeePrice)}`})${cur >= 98 ? ' — Energi Penuh' : !canBuy ? ' — Saldo Kurang' : ''}
          </button>
          <button class="btn-primary" id="btn-opt-go-sleep" ${canSleepModal ? '' : 'disabled style="opacity:0.5;"'}>
            ${canSleepModal ? '🛏️ Tidur / Pulang (Pulih 100% → Ganti Hari)' : `🛏️ Tidur Aktif Mulai Jam ${EARLY_SLEEP_HOUR}.00 (atau Energi 0%)`}
          </button>
          <button class="btn-secondary" id="btn-opt-cancel-coffee">Nanti dulu</button>
        </div>
      `
    );
    document.getElementById('btn-opt-buy-coffee')?.addEventListener('click', () => {
      if (host.state.money < coffeePrice || cur >= 98) return;
      host.state.money -= coffeePrice;
      host.state.energy = Math.min(100, cur + 45);
      if (coffeePrice > 0) host.logBankTx('Beli Kopi Panas (+45 Energi)', -coffeePrice, 'lainnya');
      sfx.playCash();
      host.playPlayerGesture('celebrate', 0.85);
      host.spawnPlayerFeedback('sparkle');
      host.toast(`Segar! Beli kopi panas${coffeePrice > 0 ? ' −Rp 15.000' : ''} (+45 Energi, sekarang ${Math.round(host.state.energy)}%).`);
      host.closeModal();
      host.syncAndSave();
    });
    document.getElementById('btn-opt-go-sleep')?.addEventListener('click', () => {
      sfx.playClick();
      host.closeModal();
      host.startSleepSequence();
    });
    document.getElementById('btn-opt-cancel-coffee')?.addEventListener('click', () => {
      sfx.playClick();
      host.closeModal();
    });
  });
}
