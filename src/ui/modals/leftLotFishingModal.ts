// Overlay ringkas Mancing ala Roblox Fish It untuk Danau / Lubang Es Lahan Kiri.
// Diposisikan sebagai bar kompak di bawah layar (ramah HP landscape 844×390) supaya
// animasi 3D joran, tali, pelampung, cipratan, & ikan melompat tetap terlihat jelas!
// PENTING: TIDAK ada tombol jual langsung — semua tangkapan disimpan ke Tas pemain.

import type { FishingCatchId, GameState } from '../../types.ts';
import type { FishingAnimPhase } from '../../world/sideZone/fishingPondBuilder.ts';
import {
  canCastFishingLine,
  ensureLeftLotFishing,
  FISHING_CATCHES,
  FISHING_ENERGY_COST,
  FISHING_MAX_CASTS_PER_DAY,
  isValidFishingCatchId,
  performFishingCast,
  rollCatchWeightKg,
  rollFishingCatch,
  storeCatchInBag,
  type FishingCatchSpec,
} from '../../game/sideZone/fishingRules.ts';
import { getBagStatus } from '../../game/sideZone/bagRules.ts';
import { sfx } from '../../audio/index.ts';

export interface LeftLotFishingModalHost {
  state: GameState;
  getWeather: () => string;
  setFishingAnimState: (phase: FishingAnimPhase, rarityColorHex?: number, reelTension?: number) => void;
  openBagModal: () => void;
  openShopModal: () => void;
  toast: (msg: string, tone?: 'ok' | 'warn' | 'danger') => void;
  syncAndSave: () => void;
}

type UiPhase = 'cast' | 'casting' | 'wait' | 'bite' | 'reel' | 'result';

let activeOverlay: HTMLDivElement | null = null;
let activeCleanup: (() => void) | null = null;

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

export function closeLeftLotFishingOverlay(): void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  if (activeOverlay) {
    activeOverlay.remove();
    activeOverlay = null;
  }
}

export function openLeftLotFishingModal(host: LeftLotFishingModalHost): void {
  closeLeftLotFishingOverlay();

  const overlay = document.createElement('div');
  overlay.id = 'fishit-overlay';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:85;pointer-events:none;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;padding:8px 10px 10px;';

  const card = document.createElement('div');
  card.style.cssText =
    'pointer-events:auto;width:min(420px,96vw);background:rgba(15,23,42,0.9);color:#f8fafc;border:1px solid rgba(148,163,184,0.35);border-radius:14px;padding:10px 12px;box-shadow:0 10px 28px rgba(0,0,0,0.45);backdrop-filter:blur(6px);font-family:inherit;';
  overlay.appendChild(card);
  document.body.appendChild(overlay);
  activeOverlay = overlay;

  let rafId = 0;
  let timerId = 0;
  let phase: UiPhase = 'cast';

  // State power bar (Fase 1)
  let powerPos = 0.25;
  let powerDir = 1;

  // State tangkapan aktif (Fase 3 & 4)
  let activeCatch: FishingCatchSpec | null = null;
  let activeWeightKg = 1.0;
  let sweetSpotHit = false;

  // State mini-game reel (Fase 3)
  let indicatorPos = 0.45;
  let indicatorVel = 0;
  let zonePos = 0.5;
  let zoneVel = 0.28;
  let zoneTargetTimer = 0;
  let reelProgress = 24;
  let isHoldingReel = false;
  let lastFrameTime = 0;
  let lastSplashMilestone = 25;

  const stopLoops = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (timerId) {
      window.clearTimeout(timerId);
      timerId = 0;
    }
  };

  const cleanup = () => {
    stopLoops();
    isHoldingReel = false;
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    host.setFishingAnimState('idle');
  };
  activeCleanup = cleanup;

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      closeLeftLotFishingOverlay();
      return;
    }
    if (ev.code === 'Space' && phase === 'reel') {
      ev.preventDefault();
      isHoldingReel = true;
    }
  };
  const onKeyUp = (ev: KeyboardEvent) => {
    if (ev.code === 'Space') {
      isHoldingReel = false;
    }
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // Restore pending catch kalau pemain sempat menutup overlay sebelum menekan "Simpan ke Tas"
  const initFishing = ensureLeftLotFishing(host.state);
  if (isValidFishingCatchId(initFishing.pendingCatchId)) {
    activeCatch = FISHING_CATCHES[initFishing.pendingCatchId];
    activeWeightKg = initFishing.pendingWeightKg ?? rollCatchWeightKg(activeCatch, 0.5);
    phase = 'result';
    host.setFishingAnimState('caught', activeCatch.rarityColorHex, 1);
  }

  const render = () => {
    stopLoops();
    const st = host.state;
    const f = ensureLeftLotFishing(st);
    const bag = getBagStatus(st);
    const check = canCastFishingLine(st);
    const isSnow = host.getWeather() === 'snow';
    const energy = Math.round(st.energy ?? 100);
    const bagColor = bag.isFull ? '#fca5a5' : bag.used >= bag.capacity * 0.8 ? '#fde68a' : '#86efac';

    const headerHtml = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:7px;font-size:11.5px;">
        <div style="font-weight:700;color:#e0f2fe;">
          ${isSnow ? '❄️ Ice Fishing' : '🎣 Mancing Fish It'}
          <span style="font-weight:500;color:#94a3b8;margin-left:4px;">⚡${energy} · ${check.remainingCasts}/${FISHING_MAX_CASTS_PER_DAY}</span>
        </div>
        <div style="display:flex;align-items:center;gap:5px;">
          <button id="fi-open-bag" style="padding:3px 7px;border-radius:7px;border:1px solid rgba(148,163,184,0.35);background:rgba(30,41,59,0.9);color:${bagColor};font-size:11px;font-weight:700;cursor:pointer;">
            🎒 ${bag.used}/${bag.capacity}
          </button>
          <button id="fi-close" aria-label="Tutup" style="padding:2px 7px;border-radius:7px;border:1px solid rgba(148,163,184,0.3);background:rgba(51,65,85,0.75);color:#e2e8f0;font-size:12px;font-weight:700;cursor:pointer;">✕</button>
        </div>
      </div>
    `;

    if (phase === 'result' && activeCatch) {
      const rarityCss = hexToCss(activeCatch.rarityColorHex);
      card.innerHTML = `
        ${headerHtml}
        <div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:rgba(30,41,59,0.85);border:1px solid ${rarityCss};margin-bottom:8px;">
          <div style="font-size:28px;line-height:1;">${activeCatch.emoji}</div>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span style="font-size:13.5px;font-weight:800;color:#f8fafc;">${activeCatch.name}</span>
              <span style="padding:1px 6px;border-radius:999px;background:${rarityCss};color:#0f172a;font-size:10px;font-weight:800;">${activeCatch.rarity}</span>
            </div>
            <div style="font-size:11px;color:#cbd5e1;margin-top:2px;">
              Berat: <b>${activeWeightKg.toFixed(1)} kg</b> · ${activeCatch.flavor}
            </div>
          </div>
        </div>
        <button id="fi-store-bag" style="width:100%;padding:9px 12px;border-radius:10px;border:none;background:linear-gradient(135deg,#0284c7,#0ea5e9);color:#fff;font-weight:800;font-size:13px;cursor:pointer;">
          🎒 Simpan ke Tas (${bag.used + 1}/${bag.capacity})
        </button>
      `;
      bindCommonButtons();
      card.querySelector<HTMLButtonElement>('#fi-store-bag')?.addEventListener('click', () => {
        if (!activeCatch) return;
        const res = storeCatchInBag(st, activeCatch.id);
        if (!res.ok) {
          host.toast(res.reason ?? 'Tas penuh!', 'warn');
          render();
          return;
        }
        sfx.playPlace();
        const afterBag = getBagStatus(st);
        host.toast(
          `${activeCatch.emoji} ${activeCatch.name} (${activeWeightKg.toFixed(1)} kg) masuk Tas (${afterBag.used}/${afterBag.capacity})!`,
          'ok'
        );
        activeCatch = null;
        phase = 'cast';
        host.setFishingAnimState('idle');
        host.syncAndSave();
        render();
      });
      return;
    }

    if (phase === 'cast') {
      const fullWarningHtml = bag.isFull
        ? `<div style="padding:7px 9px;border-radius:9px;background:rgba(127,29,29,0.55);border:1px solid rgba(252,165,165,0.45);font-size:11px;color:#fecaca;margin-bottom:7px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span>Tas penuh (${bag.used}/${bag.capacity})! Setor ke Kotak Kirim / Warung atau upgrade Tas di Toko.</span>
            ${
              bag.nextLevel
                ? `<button id="fi-upgrade-shop" style="flex-shrink:0;padding:4px 8px;border-radius:7px;border:none;background:#f59e0b;color:#0f172a;font-size:10.5px;font-weight:800;cursor:pointer;">🛒 Upgrade</button>`
                : ''
            }
          </div>`
        : !check.ok
          ? `<div style="padding:6px 9px;border-radius:9px;background:rgba(120,53,15,0.5);border:1px solid rgba(251,191,36,0.4);font-size:11px;color:#fde68a;margin-bottom:7px;">${check.reason}</div>`
          : '';

      card.innerHTML = `
        ${headerHtml}
        ${fullWarningHtml}
        <div style="margin-bottom:7px;">
          <div style="display:flex;justify-content:space-between;font-size:10.5px;color:#94a3b8;margin-bottom:3px;">
            <span>Power Lemparan (Zona Emas = peluang langka!)</span>
            <span>Biaya −${FISHING_ENERGY_COST} ⚡</span>
          </div>
          <div style="position:relative;height:14px;border-radius:999px;background:#1e293b;border:1px solid #334155;overflow:hidden;">
            <div style="position:absolute;left:40%;width:24%;top:0;bottom:0;background:rgba(250,204,21,0.55);border-left:1px solid #fde047;border-right:1px solid #fde047;"></div>
            <div id="fi-power-marker" style="position:absolute;left:25%;top:1px;bottom:1px;width:8px;margin-left:-4px;border-radius:999px;background:#38bdf8;box-shadow:0 0 8px #38bdf8;"></div>
          </div>
        </div>
        <button id="fi-cast-btn" ${check.ok ? '' : 'disabled'} style="width:100%;padding:9px 12px;border-radius:10px;border:none;background:${check.ok ? 'linear-gradient(135deg,#0284c7,#10b981)' : '#334155'};color:${check.ok ? '#fff' : '#94a3b8'};font-weight:800;font-size:13px;cursor:${check.ok ? 'pointer' : 'not-allowed'};">
          ${isSnow ? '❄️ Lempar Kail ke Lubang Es' : '🎣 Lempar Pancing'}
        </button>
      `;
      bindCommonButtons();
      card.querySelector<HTMLButtonElement>('#fi-upgrade-shop')?.addEventListener('click', () => {
        closeLeftLotFishingOverlay();
        host.openShopModal();
      });

      const markerEl = card.querySelector<HTMLDivElement>('#fi-power-marker');
      const castBtn = card.querySelector<HTMLButtonElement>('#fi-cast-btn');
      if (check.ok && markerEl) {
        lastFrameTime = performance.now();
        const tickPower = (now: number) => {
          const dt = Math.min(0.05, Math.max(0.004, (now - lastFrameTime) / 1000));
          lastFrameTime = now;
          powerPos += powerDir * dt * 1.15;
          if (powerPos >= 0.96) {
            powerPos = 0.96;
            powerDir = -1;
          } else if (powerPos <= 0.04) {
            powerPos = 0.04;
            powerDir = 1;
          }
          markerEl.style.left = `${(powerPos * 100).toFixed(1)}%`;
          rafId = requestAnimationFrame(tickPower);
        };
        rafId = requestAnimationFrame(tickPower);
      }

      castBtn?.addEventListener('click', () => {
        const recheck = canCastFishingLine(host.state);
        if (!recheck.ok) {
          host.toast(recheck.reason ?? 'Belum bisa mancing sekarang.', 'warn');
          render();
          return;
        }
        sweetSpotHit = powerPos >= 0.4 && powerPos <= 0.64;
        // Pre-roll ikan target supaya kelincahan & warna animasi 3D sesuai ikan yang menyambar
        activeCatch = rollFishingCatch(Math.random(), sweetSpotHit);
        activeWeightKg = rollCatchWeightKg(activeCatch, Math.random());
        sfx.playClick();
        phase = 'casting';
        host.setFishingAnimState('casting', activeCatch.rarityColorHex, 0.2);
        render();

        timerId = window.setTimeout(() => {
          sfx.playSplash();
          phase = 'wait';
          host.setFishingAnimState('waiting', activeCatch?.rarityColorHex, 0.2);
          render();

          const waitMs = 1100 + Math.floor(Math.random() * 900);
          timerId = window.setTimeout(() => {
            sfx.playAlert();
            phase = 'bite';
            host.setFishingAnimState('bite', activeCatch?.rarityColorHex, 0.5);
            render();
          }, waitMs);
        }, 560);
      });
      return;
    }

    if (phase === 'casting' || phase === 'wait') {
      card.innerHTML = `
        ${headerHtml}
        <div style="text-align:center;padding:8px 6px;font-size:12.5px;color:#bae6fd;font-weight:700;">
          ${phase === 'casting' ? '🌊 Melempar pancing ke danau…' : isSnow ? '❄️ Menunggu ikan di lubang es…' : '🌊 Pelampung di air… tunggu sambaran ikan!'}
        </div>
      `;
      bindCommonButtons();
      return;
    }

    if (phase === 'bite') {
      card.innerHTML = `
        ${headerHtml}
        <button id="fi-bite-btn" style="width:100%;padding:11px 12px;border-radius:11px;border:2px solid #fef08a;background:linear-gradient(135deg,#dc2626,#f59e0b);color:#fff;font-weight:900;font-size:15px;letter-spacing:0.4px;cursor:pointer;box-shadow:0 0 18px rgba(245,158,11,0.55);">
          ❗ TARIK SEKARANG!
        </button>
      `;
      bindCommonButtons();
      const startReel = () => {
        if (phase !== 'bite') return;
        sfx.playSplash();
        phase = 'reel';
        indicatorPos = 0.45;
        indicatorVel = 0;
        zonePos = 0.5;
        zoneVel = 0.24 * (activeCatch?.reelAgility ?? 1);
        zoneTargetTimer = 0.8;
        reelProgress = 26;
        isHoldingReel = false;
        lastSplashMilestone = 30;
        host.setFishingAnimState('reeling', activeCatch?.rarityColorHex, 0.4);
        render();
      };
      card.querySelector<HTMLButtonElement>('#fi-bite-btn')?.addEventListener('click', startReel);
      // Jika pemain agak telat 2.1 detik, tetap lanjut ke fase reel agar tidak hang
      timerId = window.setTimeout(startReel, 2100);
      return;
    }

    if (phase === 'reel' && activeCatch) {
      const agility = activeCatch.reelAgility;
      const zoneWidth = Math.max(0.22, 0.34 - (agility - 1) * 0.14);
      const halfZone = zoneWidth * 0.5;

      card.innerHTML = `
        ${headerHtml}
        <div style="display:flex;justify-content:space-between;font-size:10.5px;color:#cbd5e1;margin-bottom:3px;">
          <span>Tahan / Tap <b>🎣 TARIK</b> agar kursor tetap di zona hijau!</span>
          <span id="fi-prog-label" style="font-weight:800;color:#4ade80;">26%</span>
        </div>
        <div style="position:relative;height:18px;border-radius:999px;background:#1e293b;border:1px solid #475569;overflow:hidden;margin-bottom:6px;">
          <div id="fi-zone" style="position:absolute;top:1px;bottom:1px;left:35%;width:${(zoneWidth * 100).toFixed(1)}%;border-radius:999px;background:rgba(34,197,94,0.65);border:1px solid #86efac;"></div>
          <div id="fi-cursor" style="position:absolute;top:1px;bottom:1px;left:45%;width:10px;margin-left:-5px;border-radius:999px;background:#f8fafc;box-shadow:0 0 8px #ffffff;"></div>
        </div>
        <div style="height:7px;border-radius:999px;background:#0f172a;border:1px solid #334155;overflow:hidden;margin-bottom:8px;">
          <div id="fi-prog-fill" style="height:100%;width:26%;background:linear-gradient(90deg,#22c55e,#38bdf8);"></div>
        </div>
        <button id="fi-reel-btn" style="width:100%;padding:10px 12px;border-radius:10px;border:none;background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff;font-weight:900;font-size:14px;cursor:pointer;touch-action:none;user-select:none;">
          🎣 TARIK (Tahan / Tap)
        </button>
      `;
      bindCommonButtons();

      const zoneEl = card.querySelector<HTMLDivElement>('#fi-zone');
      const cursorEl = card.querySelector<HTMLDivElement>('#fi-cursor');
      const progFillEl = card.querySelector<HTMLDivElement>('#fi-prog-fill');
      const progLabelEl = card.querySelector<HTMLSpanElement>('#fi-prog-label');
      const reelBtn = card.querySelector<HTMLButtonElement>('#fi-reel-btn');

      const setHold = (v: boolean) => {
        isHoldingReel = v;
        if (reelBtn) {
          reelBtn.style.background = v
            ? 'linear-gradient(135deg,#16a34a,#0ea5e9)'
            : 'linear-gradient(135deg,#0284c7,#2563eb)';
        }
      };

      reelBtn?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        setHold(true);
      });
      reelBtn?.addEventListener('pointerup', () => setHold(false));
      reelBtn?.addEventListener('pointerleave', () => setHold(false));
      reelBtn?.addEventListener('pointercancel', () => setHold(false));

      lastFrameTime = performance.now();
      const tickReel = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.004, (now - lastFrameTime) / 1000));
        lastFrameTime = now;

        // Gerak kursor pemain: naik kanan saat ditahan, turun kiri saat dilepas
        const accel = isHoldingReel ? 1.85 : -1.55;
        indicatorVel = Math.max(-0.95, Math.min(0.95, indicatorVel + accel * dt));
        indicatorPos += indicatorVel * dt;
        if (indicatorPos < 0.03) {
          indicatorPos = 0.03;
          indicatorVel = Math.max(0, indicatorVel * -0.2);
        } else if (indicatorPos > 0.97) {
          indicatorPos = 0.97;
          indicatorVel = Math.min(0, indicatorVel * -0.2);
        }

        // Gerak zona hijau ikan (ikan langka lebih gesit sedikit, tetap adil)
        zoneTargetTimer -= dt;
        if (zoneTargetTimer <= 0) {
          zoneTargetTimer = 0.55 + Math.random() * 0.7;
          const speed = (0.18 + Math.random() * 0.24) * agility;
          zoneVel = (Math.random() < 0.5 ? -1 : 1) * speed;
        }
        zonePos += zoneVel * dt;
        const minZone = halfZone + 0.02;
        const maxZone = 1 - halfZone - 0.02;
        if (zonePos < minZone) {
          zonePos = minZone;
          zoneVel = Math.abs(zoneVel);
        } else if (zonePos > maxZone) {
          zonePos = maxZone;
          zoneVel = -Math.abs(zoneVel);
        }

        const inGreen = Math.abs(indicatorPos - zonePos) <= halfZone + 0.025;
        if (inGreen) {
          reelProgress = Math.min(100, reelProgress + dt * 36);
        } else {
          reelProgress = Math.max(0, reelProgress - dt * 16);
        }

        host.setFishingAnimState('reeling', activeCatch?.rarityColorHex, reelProgress / 100);

        if (reelProgress >= lastSplashMilestone) {
          lastSplashMilestone += 25;
          sfx.playSplash();
        }

        if (zoneEl) zoneEl.style.left = `${((zonePos - halfZone) * 100).toFixed(1)}%`;
        if (cursorEl) cursorEl.style.left = `${(indicatorPos * 100).toFixed(1)}%`;
        if (progFillEl) progFillEl.style.width = `${reelProgress.toFixed(1)}%`;
        if (progLabelEl) {
          progLabelEl.textContent = `${Math.round(reelProgress)}%`;
          progLabelEl.style.color = inGreen ? '#4ade80' : '#fbbf24';
        }

        if (reelProgress >= 100) {
          // Resmi catat lemparan & pendingCatchId di GameState (potong energi & kuota harian)
          const rolled = performFishingCast(host.state, Math.random(), sweetSpotHit);
          if (!rolled.ok) {
            host.toast(rolled.reason ?? 'Gagal menarik ikan.', 'warn');
            phase = 'cast';
            host.setFishingAnimState('idle');
            render();
            return;
          }
          // Pastikan hasil yang disimpan persis sama dengan ikan yang tadi ditarik
          const fState = ensureLeftLotFishing(host.state);
          if (activeCatch) {
            fState.pendingCatchId = activeCatch.id as FishingCatchId;
            fState.pendingWeightKg = activeWeightKg;
            if (
              !activeCatch.isTrash &&
              (!fState.bestCatchId ||
                !isValidFishingCatchId(fState.bestCatchId) ||
                activeCatch.sellPrice > FISHING_CATCHES[fState.bestCatchId].sellPrice)
            ) {
              fState.bestCatchId = activeCatch.id;
            }
          }
          sfx.playSplash();
          sfx.playCheer();
          phase = 'result';
          host.setFishingAnimState('caught', activeCatch?.rarityColorHex, 1);
          host.syncAndSave();
          render();
          return;
        }

        if (reelProgress <= 0) {
          sfx.playAlert();
          host.toast('Yah, ikan lepas! Coba lempar pancing lagi ya.', 'warn');
          activeCatch = null;
          phase = 'cast';
          host.setFishingAnimState('idle');
          render();
          return;
        }

        rafId = requestAnimationFrame(tickReel);
      };
      rafId = requestAnimationFrame(tickReel);
      return;
    }

    // Fallback aman
    card.innerHTML = headerHtml;
    bindCommonButtons();
  };

  const bindCommonButtons = () => {
    card.querySelector<HTMLButtonElement>('#fi-close')?.addEventListener('click', () => {
      closeLeftLotFishingOverlay();
    });
    card.querySelector<HTMLButtonElement>('#fi-open-bag')?.addEventListener('click', () => {
      closeLeftLotFishingOverlay();
      host.openBagModal();
    });
  };

  render();
}
