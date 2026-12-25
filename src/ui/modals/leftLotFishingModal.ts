// Overlay ringkas Mancing ala Roblox Fish It untuk Danau / Lubang Es Lahan Kiri.
// Diposisikan sebagai bar kompak di bawah layar (ramah HP landscape 844×390) supaya
// animasi 3D joran, tali, pelampung, cipratan, & ikan melompat tetap terlihat jelas!
// PENTING: TIDAK ada tombol jual langsung — semua tangkapan disimpan ke Tas pemain.

import type { FishingBaitId, FishingCatchId, GameState } from '../../types.ts';
import type { FishingAnimPhase } from '../../world/sideZone/fishingPondBuilder.ts';
import {
  canCastFishingLine,
  computeReelTapGain,
  consumeActiveFishingBait,
  ensureLeftLotFishing,
  FISHING_BAITS,
  FISHING_BAIT_IDS,
  FISHING_CATCHES,
  FISHING_ENERGY_COST,
  FISHING_MAX_CASTS_PER_DAY,
  getActiveFishingBait,
  getFishingBaitStock,
  hasOwnedFishingRod,
  isFishingGoldenHour,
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
import { FISHING_CAST_DURATION_MS } from '../../game/sideZone/fishingCastAnim.ts';
import { sfx } from '../../audio/index.ts';
import { playActionJuice } from '../hud/actionJuice.ts';

export interface LeftLotFishingModalHost {
  state: GameState;
  getWeather: () => string;
  setFishingAnimState: (phase: FishingAnimPhase, rarityColorHex?: number, reelTension?: number) => void;
  openBagModal: () => void;
  openShopModal: () => void;
  toast: (msg: string, tone?: 'ok' | 'warn' | 'danger') => void;
  syncAndSave: () => void;
}

type UiPhase = 'cast' | 'casting' | 'wait' | 'bite' | 'reel' | 'result' | 'escaped';

let activeOverlay: HTMLDivElement | null = null;
let activeCleanup: (() => void) | null = null;
let activePhase: UiPhase = 'cast';

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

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
  let activeBaitUsed: FishingBaitId | null = null;
  let activeIsTrophy = false;
  let activeIsNewRecord = false;
  let activeWeightKg = 1.0;
  let sweetSpotHit = false;

  // State mini-game reel (Fase 3: tap-tap sederhana sampai 100% penuh, tanpa zona hijau)
  let reelProgress = 20;
  let lastFrameTime = 0;
  let lastSplashMilestone = 25;
  let handleTapReel: (() => void) | null = null;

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
    handleTapReel = null;
    window.removeEventListener('keydown', onKeyDown);
    host.setFishingAnimState('idle');
  };
  activeCleanup = cleanup;

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      closeLeftLotFishingOverlay();
      return;
    }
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
    phase = 'result';
    host.setFishingAnimState('caught', activeCatch.rarityColorHex, 1);
  }

  const render = () => {
    activePhase = phase;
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

    if (phase === 'escaped' && activeCatch) {
      const rarityCss = hexToCss(activeCatch.rarityColorHex);
      card.innerHTML = `
        ${headerHtml}
        <div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:rgba(120,53,15,0.45);border:1px solid ${rarityCss};margin-bottom:8px;">
          <div style="font-size:28px;line-height:1;">💨</div>
          <div style="flex:1;min-width:0;">
            <div style="font-size:13px;font-weight:800;color:#fef3c7;">
              Waduh! ${activeCatch.name} terlalu licin dan berhasil lepas di ujung joran!
            </div>
            <div style="font-size:11px;color:#fde68a;margin-top:2px;">
              Kuota tangkapan harian tidak berkurang (${check.remainingCasts}/${FISHING_MAX_CASTS_PER_DAY}). Coba lempar lagi!
            </div>
          </div>
        </div>
        <button id="fi-retry-cast" style="width:100%;padding:9px 12px;border-radius:10px;border:none;background:linear-gradient(135deg,#0284c7,#10b981);color:#fff;font-weight:800;font-size:13px;cursor:pointer;">
          🎣 Lempar Lagi
        </button>
      `;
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
      const rarityCss = hexToCss(activeCatch.rarityColorHex);
      const trophyBadge = activeIsTrophy
        ? `<span style="padding:1px 6px;border-radius:999px;background:#f59e0b;color:#0f172a;font-size:10px;font-weight:900;">🏆 Ikan Babon +20%</span>`
        : '';
      const recordBadge = activeIsNewRecord
        ? `<span style="padding:1px 6px;border-radius:999px;background:#10b981;color:#0f172a;font-size:10px;font-weight:900;">🆕 Rekor Berat!</span>`
        : '';
      card.innerHTML = `
        ${headerHtml}
        <div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:rgba(30,41,59,0.85);border:1px solid ${rarityCss};margin-bottom:8px;">
          <div style="font-size:28px;line-height:1;">${activeCatch.emoji}</div>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span style="font-size:13.5px;font-weight:800;color:#f8fafc;">${activeCatch.name}</span>
              <span style="padding:1px 6px;border-radius:999px;background:${rarityCss};color:#0f172a;font-size:10px;font-weight:800;">${activeCatch.rarity}</span>
              ${trophyBadge}${recordBadge}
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
        const res = storeCatchInBag(st, activeCatch.id, activeWeightKg);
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
            <span>Tas penuh (${bag.used}/${bag.capacity})! Setor dulu ke Kotak Kirim atau upgrade Tas.</span>
            ${
              bag.nextLevel
                ? `<button id="fi-upgrade-shop" style="flex-shrink:0;padding:4px 8px;border-radius:7px;border:none;background:#f59e0b;color:#0f172a;font-size:10.5px;font-weight:800;cursor:pointer;">🛒 Upgrade</button>`
                : ''
            }
          </div>`
        : !check.ok
          ? `<div style="padding:6px 9px;border-radius:9px;background:rgba(120,53,15,0.5);border:1px solid rgba(251,191,36,0.4);font-size:11px;color:#fde68a;margin-bottom:7px;">${check.reason}</div>`
          : '';

      const goldenActive = isFishingGoldenHour(st.timeOfDay);
      const rainActive = host.getWeather() === 'rain';
      const bonusBadges: string[] = [];
      if (goldenActive) bonusBadges.push('✨ Golden Hour (+35% Langka)');
      if (rainActive) bonusBadges.push('🌧️ Hujan (Ikan Lebih Besar)');
      const bonusBarHtml =
        bonusBadges.length > 0
          ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:6px;">${bonusBadges
              .map(
                (b) =>
                  `<span style="padding:2px 7px;border-radius:999px;background:rgba(250,204,21,0.2);border:1px solid rgba(250,204,21,0.5);color:#fde047;font-size:10px;font-weight:800;">${b}</span>`
              )
              .join('')}</div>`
          : '';

      const baitStock = getFishingBaitStock(st);
      const activeBait = getActiveFishingBait(st);
      const baitPillsHtml = `
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-bottom:7px;font-size:10.5px;">
          <span style="color:#94a3b8;font-weight:700;">Umpan:</span>
          <button type="button" data-fi-bait="none" style="padding:2px 7px;border-radius:999px;border:1px solid ${activeBait === null ? '#38bdf8' : '#334155'};background:${activeBait === null ? 'rgba(56,189,248,0.25)' : 'rgba(30,41,59,0.7)'};color:#e2e8f0;font-size:10px;font-weight:700;cursor:pointer;">Tanpa</button>
          ${FISHING_BAIT_IDS.map((bid) => {
            const sp = FISHING_BAITS[bid];
            const cnt = baitStock[bid];
            const sel = activeBait === bid;
            return `<button type="button" data-fi-bait="${bid}" ${cnt > 0 ? '' : 'disabled'} style="padding:2px 7px;border-radius:999px;border:1px solid ${sel ? '#facc15' : '#334155'};background:${sel ? 'rgba(250,204,21,0.25)' : 'rgba(30,41,59,0.7)'};color:${cnt > 0 ? '#f8fafc' : '#64748b'};font-size:10px;font-weight:700;cursor:${cnt > 0 ? 'pointer' : 'not-allowed'};">${sp.emoji} ${bid === 'cacing' ? 'Cacing' : 'Pelet Emas'} (${cnt})</button>`;
          }).join('')}
        </div>
      `;

      card.innerHTML = `
        ${headerHtml}
        ${bonusBarHtml}
        ${baitPillsHtml}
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
          ${!check.ok && !hasOwnedFishingRod(st) ? '🔒 Belum Punya Joran (Beli di Pasar RT 04)' : !check.ok && (st.timeOfDay < 6 || st.timeOfDay >= 18) ? '🌙 Mancing Tutup (Buka 06.00–18.00)' : isSnow ? '❄️ Lempar Kail ke Lubang Es' : '🎣 Lempar Pancing'}
        </button>
      `;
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
        const spent = spendFishingCastAttempt(host.state);
        if (!spent.ok) {
          host.toast(spent.reason ?? 'Belum bisa mancing sekarang.', 'warn');
          render();
          return;
        }
        activeBaitUsed = consumeActiveFishingBait(host.state);
        host.syncAndSave();
        sweetSpotHit = powerPos >= 0.4 && powerPos <= 0.64;
        // Pre-roll ikan target supaya kelincahan & warna animasi 3D sesuai ikan yang menyambar
        activeCatch = rollFishingCatch(Math.random(), sweetSpotHit, Boolean(host.state.toolUpgrades?.proFishingRod), {
          timeOfDay: host.state.timeOfDay,
          baitId: activeBaitUsed,
        });
        activeWeightKg = rollCatchWeightKg(activeCatch, Math.random(), host.getWeather());
        activeIsTrophy = isTrophyFishWeight(activeCatch, activeWeightKg);
        activeIsNewRecord = false;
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
        }, FISHING_CAST_DURATION_MS);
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
        reelProgress = 20;
        lastSplashMilestone = 35;
        host.setFishingAnimState('reeling', activeCatch?.rarityColorHex, 0.25);
        render();
      };
      card.querySelector<HTMLButtonElement>('#fi-bite-btn')?.addEventListener('click', startReel);
      // Jika pemain agak telat 2.1 detik, tetap lanjut ke fase reel agar tidak hang
      timerId = window.setTimeout(startReel, 2100);
      return;
    }

    if (phase === 'reel' && activeCatch) {
      const tapGain = computeReelTapGain(activeCatch.reelAgility);
      const decayPerSec = 5.5;

      card.innerHTML = `
        ${headerHtml}
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#cbd5e1;margin-bottom:4px;">
          <span>Tap-tap <b>🎣 TARIK!</b> sampai bar penuh 100%!</span>
          <span id="fi-prog-label" style="font-weight:800;color:#4ade80;">20%</span>
        </div>
        <div style="height:14px;border-radius:999px;background:#0f172a;border:1px solid #475569;overflow:hidden;margin-bottom:8px;">
          <div id="fi-prog-fill" style="height:100%;width:20%;background:linear-gradient(90deg,#22c55e,#38bdf8);transition:width 60ms linear;"></div>
        </div>
        <button id="fi-reel-btn" style="width:100%;padding:11px 12px;border-radius:10px;border:none;background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff;font-weight:900;font-size:14.5px;cursor:pointer;touch-action:manipulation;user-select:none;">
          🎣 TAP TARIK!
        </button>
      `;
      bindCommonButtons();

      const progFillEl = card.querySelector<HTMLDivElement>('#fi-prog-fill');
      const progLabelEl = card.querySelector<HTMLSpanElement>('#fi-prog-label');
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
          host.toast('💨 Waduh! Ikan terlalu licin dan berhasil lepas di ujung joran!', 'warn');
          host.syncAndSave();
          render();
          return;
        }
        activeIsTrophy = Boolean(outcome.isTrophy);
        activeIsNewRecord = Boolean(outcome.isNewRecord);
        sfx.playCheer();
        playActionJuice({ text: `🐟 +1 ${activeCatch.name}!`, tone: 'fish', hapticMs: 20 });
        phase = 'result';
        host.setFishingAnimState('caught', activeCatch.rarityColorHex, 1);
        host.syncAndSave();
        render();
      };

      const syncBarUi = () => {
        if (progFillEl) progFillEl.style.width = `${reelProgress.toFixed(1)}%`;
        if (progLabelEl) {
          progLabelEl.textContent = `${Math.round(reelProgress)}%`;
          progLabelEl.style.color = reelProgress >= 65 ? '#4ade80' : '#38bdf8';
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
        host.setFishingAnimState('reeling', activeCatch.rarityColorHex, reelProgress / 100);
        syncBarUi();
        if (reelBtn) {
          reelBtn.style.transform = 'scale(0.97)';
          window.setTimeout(() => {
            if (reelBtn) reelBtn.style.transform = 'scale(1)';
          }, 70);
        }
        if (reelProgress >= 100) {
          finishCatch();
        }
      };
      handleTapReel = onTap;

      reelBtn?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        onTap();
      });

      lastFrameTime = performance.now();
      const tickReel = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.004, (now - lastFrameTime) / 1000));
        lastFrameTime = now;

        // Decay pelan agar terasa hidup tapi tetap super mudah ditap-tap sampai penuh
        reelProgress = Math.max(5, reelProgress - decayPerSec * dt);
        host.setFishingAnimState('reeling', activeCatch?.rarityColorHex, reelProgress / 100);
        syncBarUi();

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
