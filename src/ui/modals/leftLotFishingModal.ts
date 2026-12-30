// Bar mancing di bagian bawah layar. Tangkapan tetap disimpan lewat Tas.
import type { FishingBaitId, GameState } from '../../types.ts';
import type { FishingAnimPhase } from '../../world/sideZone/fishingPondBuilder.ts';
import {
  canCastFishingLine,
  computeReelTapGain,
  consumeActiveFishingBait,
  ensureLeftLotFishing,
  FISHING_BAIT_IDS,
  FISHING_CATCHES,
  FISHING_ENERGY_COST,
  getActiveFishingBait,
  getFishingBaitStock,
  isTrophyFishWeight,
  isValidFishingCatchId,
  resolveFishingReelCompletion,
  rollCatchWeightKg,
  rollFishingCatch,
  selectActiveFishingBait,
  spendFishingCastAttempt,
  storeCatchInBag,
  type FishingCatchSpec,
} from '../../game/sideZone/fishingRules.ts';
import { getBagStatus } from '../../game/sideZone/bagRules.ts';
import { FISHING_CAST_DURATION_MS, FISHING_CAST_LAND_P } from '../../game/sideZone/fishingCastAnim.ts';
import { sfx } from '../../audio/index.ts';
import { playActionJuice } from '../hud/actionJuice.ts';

export interface LeftLotFishingModalHost {
  state: GameState;
  getWeather: () => string;
  setFishingAnimState: (
    phase: FishingAnimPhase,
    rarityColorHex?: number,
    reelTension?: number,
    catchId?: string
  ) => void;
  openBagModal: () => void;
  openShopModal: () => void;
  toast: (msg: string, tone?: 'ok' | 'warn' | 'danger') => void;
  syncAndSave: () => void;
}

type UiPhase = 'cast' | 'casting' | 'wait' | 'bite' | 'reel' | 'result' | 'escaped';

const POWER_SWEET_MIN = 0.4;
const POWER_SWEET_MAX = 0.64;
const POWER_SWING_SPEED = 1.15;
const REEL_DECAY_PER_SEC = 5.5;
const REEL_START_PROGRESS = 20;
const REEL_MIN_PROGRESS = 5;
const BITE_WAIT_MIN_MS = 1100;
const BITE_WAIT_SPREAD_MS = 900;
const BITE_AUTO_REEL_MS = 2100;

const CLOSE_BUTTON = '<button id="fi-close" aria-label="Tutup mancing">✕</button>';

let activeOverlay: HTMLDivElement | null = null;
let activeCleanup: (() => void) | null = null;
let activePhase: UiPhase = 'cast';

export function isLeftLotFishingOverlayOpen(): boolean {
  return activeOverlay !== null;
}

export function isLeftLotFishingCastInProgress(): boolean {
  return (
    activeOverlay !== null &&
    (activePhase === 'casting' || activePhase === 'wait' || activePhase === 'bite' || activePhase === 'reel')
  );
}

export function closeLeftLotFishingOverlay(): void {
  activePhase = 'cast';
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
  overlay.id = 'fishing-overlay';
  const card = document.createElement('div');
  card.role = 'group';
  card.ariaLabel = 'Mancing';
  overlay.appendChild(card);
  document.body.appendChild(overlay);
  activeOverlay = overlay;

  let rafId = 0;
  let timerId = 0;
  let landingTimer = 0;
  let phase: UiPhase = 'cast';

  // State power bar (Fase 1)
  let powerPos = 0.25;
  let powerDir = 1;

  // State tangkapan aktif (Fase 3 & 4)
  let activeCatch: FishingCatchSpec | null = null;
  let activeBaitUsed: FishingBaitId | null = null;
  let activeIsTrophy = false;
  let activeIsNewRecord = false;
  let activeWeightKg = 1.0;
  let sweetSpotHit = false;

  // State mini-game reel (Fase 3: tap-tap sederhana sampai 100% penuh, tanpa zona hijau)
  let reelProgress = REEL_START_PROGRESS;
  let lastFrameTime = 0;
  let lastSplashMilestone = 25;
  let handleTapReel: (() => void) | null = null;

  const stopLoops = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (landingTimer) {
      window.clearTimeout(landingTimer);
      landingTimer = 0;
    }
    if (timerId) {
      window.clearTimeout(timerId);
      timerId = 0;
    }
  };

  const cleanup = () => {
    stopLoops();
    handleTapReel = null;
    window.removeEventListener('keydown', onKeyDown);
    host.setFishingAnimState('idle');
  };
  activeCleanup = cleanup;

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.code === 'Space' && phase === 'reel' && !ev.repeat) {
      ev.preventDefault();
      handleTapReel?.();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  // Restore pending catch kalau pemain sempat menutup overlay sebelum menekan "Simpan ke Tas"
  const initFishing = ensureLeftLotFishing(host.state);
  if (isValidFishingCatchId(initFishing.pendingCatchId)) {
    activeCatch = FISHING_CATCHES[initFishing.pendingCatchId];
    activeWeightKg = initFishing.pendingWeightKg ?? rollCatchWeightKg(activeCatch, 0.5);
    activeIsTrophy = isTrophyFishWeight(activeCatch, activeWeightKg);
    phase = 'result';
    host.setFishingAnimState('caught', activeCatch.rarityColorHex, 1, activeCatch.id);
  }

  const render = () => {
    activePhase = phase;
    stopLoops();
    const st = host.state;
    ensureLeftLotFishing(st);
    const bag = getBagStatus(st);
    const check = canCastFishingLine(st);
    card.className = `fi-card fi-${phase}`;
    const bagButton = `
      <button id="fi-open-bag" aria-label="Tas, ${bag.used} dari ${bag.capacity} terisi">
        🎒 ${bag.used}/${bag.capacity}
      </button>`;

    if (phase === 'escaped' && activeCatch) {
      card.innerHTML = `
        <div class="fi-row">
          <strong class="fi-grow">${activeCatch.name} lepas!</strong>
          <button class="fi-action" id="fi-retry-cast">Coba lagi</button>
          ${CLOSE_BUTTON}
        </div>`;
      bindCommonButtons();
      card.querySelector<HTMLButtonElement>('#fi-retry-cast')?.addEventListener('click', () => {
        sfx.playClick();
        activeCatch = null;
        phase = 'cast';
        host.setFishingAnimState('idle');
        render();
      });
      return;
    }

    if (phase === 'result' && activeCatch) {
      const badge = activeIsNewRecord ? ' · Rekor baru!' : activeIsTrophy ? ' · Babon!' : '';
      card.innerHTML = `
        <div class="fi-row">
          <span class="fi-catch" aria-hidden="true">${activeCatch.emoji}</span>
          <div class="fi-grow">
            <strong>${activeCatch.name}</strong>
            <small>${activeWeightKg.toFixed(1)} kg${badge}</small>
          </div>
          <button class="fi-action" id="fi-store-bag">Simpan ke Tas</button>
          ${bag.isFull ? bagButton : ''}
          ${CLOSE_BUTTON}
        </div>`;
      bindCommonButtons();
      card.querySelector<HTMLButtonElement>('#fi-store-bag')?.addEventListener('click', () => {
        if (!activeCatch) return;
        const res = storeCatchInBag(st, activeCatch.id, activeWeightKg);
        if (!res.ok) {
          host.toast(res.reason ?? 'Tas penuh!', 'warn');
          render();
          return;
        }
        sfx.playPlace();
        host.toast(`${activeCatch.emoji} ${activeCatch.name} masuk tas!`, 'ok');
        activeCatch = null;
        phase = 'cast';
        host.setFishingAnimState('idle');
        host.syncAndSave();
        render();
      });
      return;
    }

    if (phase === 'cast') {
      const baitStock = getFishingBaitStock(st);
      const activeBait = getActiveFishingBait(st);
      const castRow = check.ok
        ? `<div class="fi-row">
            <div class="fi-grow fi-aim">
              <span>Bidik warna emas</span>
              <div class="fi-track">
                <div class="fi-gold" style="left:${POWER_SWEET_MIN * 100}%;width:${(POWER_SWEET_MAX - POWER_SWEET_MIN) * 100}%"></div>
                <div id="fi-power-marker" style="transform:translateX(${powerPos * 100}%)"></div>
              </div>
            </div>
            <button class="fi-action" id="fi-cast-btn">Lempar <span>−${FISHING_ENERGY_COST} ⚡</span></button>
          </div>`
        : `<div class="fi-row fi-warning">
            <span class="fi-grow">${bag.isFull ? 'Tas penuh! Setor ke Kotak Kirim.' : check.reason}</span>
            ${bag.isFull && bag.nextLevel ? '<button id="fi-upgrade-shop">Upgrade</button>' : ''}
          </div>`;
      card.innerHTML = `
        <div class="fi-row">
          <div class="fi-baits fi-grow" role="group" aria-label="Umpan">
            <button data-fi-bait="none" aria-pressed="${!activeBait}">Tanpa umpan</button>
            ${FISHING_BAIT_IDS.map((id) => {
              const count = baitStock[id];
              const label = id === 'cacing' ? 'Cacing' : 'Pelet Emas';
              return `<button data-fi-bait="${id}" aria-pressed="${activeBait === id}" ${count ? '' : 'disabled'}>${label} · ${count}</button>`;
            }).join('')}
          </div>
          ${bagButton}
          ${CLOSE_BUTTON}
        </div>
        ${castRow}`;
      bindCommonButtons();
      card.querySelector<HTMLButtonElement>('#fi-upgrade-shop')?.addEventListener('click', () => {
        closeLeftLotFishingOverlay();
        host.openShopModal();
      });
      card.querySelectorAll<HTMLButtonElement>('[data-fi-bait]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.fiBait;
          selectActiveFishingBait(host.state, val === 'cacing' || val === 'pelet_emas' ? val : null);
          sfx.playClick();
          host.syncAndSave();
          render();
        });
      });

      const markerEl = card.querySelector<HTMLDivElement>('#fi-power-marker');
      const castBtn = card.querySelector<HTMLButtonElement>('#fi-cast-btn');
      if (check.ok && markerEl) {
        const marker = markerEl;
        let zoneActive = powerPos >= POWER_SWEET_MIN && powerPos <= POWER_SWEET_MAX;
        const applyZoneUi = (inZone: boolean) => card.classList.toggle('fi-on-target', inZone);
        applyZoneUi(zoneActive);
        lastFrameTime = performance.now();
        const tickPower = (now: number) => {
          const dt = Math.min(0.05, Math.max(0.004, (now - lastFrameTime) / 1000));
          lastFrameTime = now;
          powerPos += powerDir * dt * POWER_SWING_SPEED;
          if (powerPos >= 0.96) {
            powerPos = 0.96;
            powerDir = -1;
          } else if (powerPos <= 0.04) {
            powerPos = 0.04;
            powerDir = 1;
          }
          marker.style.transform = `translateX(${(powerPos * 100).toFixed(1)}%)`;
          const inZone = powerPos >= POWER_SWEET_MIN && powerPos <= POWER_SWEET_MAX;
          if (inZone !== zoneActive) {
            zoneActive = inZone;
            applyZoneUi(inZone);
          }
          rafId = requestAnimationFrame(tickPower);
        };
        rafId = requestAnimationFrame(tickPower);
      }

      castBtn?.addEventListener('click', () => {
        const spent = spendFishingCastAttempt(host.state);
        if (!spent.ok) {
          host.toast(spent.reason ?? 'Belum bisa mancing sekarang.', 'warn');
          render();
          return;
        }
        activeBaitUsed = consumeActiveFishingBait(host.state);
        host.syncAndSave();
        sweetSpotHit = powerPos >= POWER_SWEET_MIN && powerPos <= POWER_SWEET_MAX;
        // Pre-roll hasil tangkapan supaya kelincahan & warna animasi 3D sesuai yang menyambar kail
        activeCatch = rollFishingCatch(Math.random(), sweetSpotHit, Boolean(host.state.toolUpgrades?.proFishingRod), {
          timeOfDay: host.state.timeOfDay,
          baitId: activeBaitUsed,
        });
        activeWeightKg = rollCatchWeightKg(activeCatch, Math.random(), host.getWeather());
        activeIsTrophy = isTrophyFishWeight(activeCatch, activeWeightKg);
        activeIsNewRecord = false;
        sfx.playClick();
        phase = 'casting';
        host.setFishingAnimState('casting', activeCatch.rarityColorHex, 0.2, activeCatch.id);
        render();

        landingTimer = window.setTimeout(() => sfx.playSplash(), FISHING_CAST_DURATION_MS * FISHING_CAST_LAND_P);
        timerId = window.setTimeout(() => {
          phase = 'wait';
          host.setFishingAnimState('waiting', activeCatch?.rarityColorHex, 0.2, activeCatch?.id);
          render();

          const waitMs = BITE_WAIT_MIN_MS + Math.floor(Math.random() * BITE_WAIT_SPREAD_MS);
          timerId = window.setTimeout(() => {
            sfx.playAlert();
            phase = 'bite';
            host.setFishingAnimState('bite', activeCatch?.rarityColorHex, 0.5, activeCatch?.id);
            render();
          }, waitMs);
        }, FISHING_CAST_DURATION_MS);
      });
      return;
    }

    if (phase === 'casting' || phase === 'wait') {
      card.innerHTML = `
        <div class="fi-row">
          <span class="fi-grow fi-waiting" role="status">${phase === 'casting' ? 'Melempar…' : 'Menunggu ikan…'}</span>
          ${CLOSE_BUTTON}
        </div>`;
      bindCommonButtons();
      return;
    }

    if (phase === 'bite') {
      card.innerHTML = `
        <div class="fi-row">
          <strong class="fi-grow">Disambar!</strong>
          <button id="fi-bite-btn" class="fi-action">Tarik!</button>
          ${CLOSE_BUTTON}
        </div>`;
      bindCommonButtons();
      const startReel = () => {
        if (phase !== 'bite') return;
        sfx.playSplash();
        phase = 'reel';
        reelProgress = REEL_START_PROGRESS;
        lastSplashMilestone = 35;
        host.setFishingAnimState('reeling', activeCatch?.rarityColorHex, 0.25, activeCatch?.id);
        render();
      };
      card.querySelector<HTMLButtonElement>('#fi-bite-btn')?.addEventListener('click', startReel);
      // Jika pemain agak telat, tetap lanjut ke fase reel agar tidak hang
      timerId = window.setTimeout(startReel, BITE_AUTO_REEL_MS);
      return;
    }

    if (phase === 'reel' && activeCatch) {
      const tapGain = computeReelTapGain(activeCatch.reelAgility);
      card.innerHTML = `
        <div class="fi-row">
          <div class="fi-grow fi-aim">
            <span>Ketuk terus</span>
            <div class="fi-track">
              <div id="fi-prog-fill" style="transform:scaleX(${reelProgress / 100})"></div>
            </div>
          </div>
          <button id="fi-reel-btn" class="fi-action">Gulung</button>
          ${CLOSE_BUTTON}
        </div>`;
      bindCommonButtons();

      const progFillEl = card.querySelector<HTMLDivElement>('#fi-prog-fill');
      const reelBtn = card.querySelector<HTMLButtonElement>('#fi-reel-btn');

      const finishCatch = () => {
        if (!activeCatch || phase !== 'reel') return;
        handleTapReel = null;
        stopLoops();
        const outcome = resolveFishingReelCompletion(
          host.state,
          activeCatch.id,
          sweetSpotHit,
          activeWeightKg,
          Math.random,
          activeBaitUsed
        );
        sfx.playSplash();
        if (outcome.escaped) {
          sfx.playFishEscape();
          phase = 'escaped';
          host.setFishingAnimState('idle');
          host.syncAndSave();
          render();
          return;
        }
        activeIsTrophy = Boolean(outcome.isTrophy);
        activeIsNewRecord = Boolean(outcome.isNewRecord);
        if (activeCatch.isTrash) {
          sfx.playPlace();
          playActionJuice({ text: `${activeCatch.emoji} +1 ${activeCatch.name}`, tone: 'item', hapticMs: 15 });
        } else {
          sfx.playCheer();
          playActionJuice({ text: `${activeCatch.emoji} +1 ${activeCatch.name}!`, tone: 'fish', hapticMs: 20 });
        }
        phase = 'result';
        host.setFishingAnimState('caught', activeCatch.rarityColorHex, 1, activeCatch.id);
        host.syncAndSave();
        render();
      };

      let lastFill = -1;
      const syncBarUi = () => {
        const fill = Math.round(reelProgress * 10);
        if (progFillEl && lastFill !== fill) {
          progFillEl.style.transform = `scaleX(${fill / 1000})`;
          lastFill = fill;
        }
      };

      const onTap = () => {
        if (phase !== 'reel' || !activeCatch) return;
        reelProgress = Math.min(100, reelProgress + tapGain);
        sfx.playReelTick(reelProgress / 100);
        if (reelProgress >= lastSplashMilestone) {
          lastSplashMilestone += 25;
          sfx.playSplash();
        }
        host.setFishingAnimState('reeling', activeCatch.rarityColorHex, reelProgress / 100, activeCatch.id);
        syncBarUi();
        if (reelProgress >= 100) {
          finishCatch();
        }
      };
      handleTapReel = onTap;

      reelBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        onTap();
      });

      lastFrameTime = performance.now();
      const tickReel = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.004, (now - lastFrameTime) / 1000));
        lastFrameTime = now;

        // Decay pelan agar terasa hidup tapi tetap super mudah ditap-tap sampai penuh
        reelProgress = Math.max(REEL_MIN_PROGRESS, reelProgress - REEL_DECAY_PER_SEC * dt);
        host.setFishingAnimState('reeling', activeCatch?.rarityColorHex, reelProgress / 100, activeCatch?.id);
        syncBarUi();

        rafId = requestAnimationFrame(tickReel);
      };
      rafId = requestAnimationFrame(tickReel);
      return;
    }

    // Fallback aman
    card.innerHTML = CLOSE_BUTTON;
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
