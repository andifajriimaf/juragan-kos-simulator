// Kartu overlay Mancing di Danau / Lubang Es Lahan Kiri.
// Diposisikan sebagai bar kompak di bawah layar (ramah HP landscape 844×390) supaya
// animasi 3D joran, tali, pelampung, cipratan, & ikan melompat tetap terlihat jelas.
// Menampilkan peluang tangkapan (ikan & sampah) yang sama persis dengan rollFishingCatch.
// PENTING: TIDAK ada tombol jual langsung — semua tangkapan disimpan ke Tas pemain.

import type { FishingBaitId, GameState } from '../../types.ts';
import type { FishingAnimPhase } from '../../world/sideZone/fishingPondBuilder.ts';
import {
  canCastFishingLine,
  computeFishingCatchChances,
  computeFishingEscapeChance,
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
  getFishingRodTier,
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

const CARD_STYLE =
  'pointer-events:auto;width:min(430px,96vw);background:linear-gradient(180deg,rgba(15,23,42,0.94),rgba(9,16,32,0.96));' +
  'color:#f8fafc;border:1px solid rgba(125,211,252,0.3);border-radius:16px;padding:10px 12px 11px;' +
  'box-shadow:0 14px 34px rgba(0,0,0,0.5);backdrop-filter:blur(8px);font-family:inherit;';
const PRIMARY_BTN_STYLE =
  'width:100%;min-height:42px;padding:9px 12px;border-radius:11px;border:none;color:#fff;font-weight:800;' +
  'font-size:13px;letter-spacing:0.2px;cursor:pointer;';
const SECONDARY_BTN_STYLE =
  'padding:3px 8px;border-radius:8px;border:1px solid rgba(100,116,139,0.45);background:rgba(15,23,42,0.6);' +
  'font-size:10px;font-weight:700;cursor:pointer;white-space:nowrap;';

let activeOverlay: HTMLDivElement | null = null;
let activeCleanup: (() => void) | null = null;
let activePhase: UiPhase = 'cast';

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function formatChancePct(pct: number): string {
  if (!Number.isFinite(pct) || pct <= 0) return '0%';
  if (pct < 1) return '<1%';
  return `${Math.round(pct)}%`;
}

/** Susun panel "Peluang Tangkapan" (ikan & sampah) dari bobot roll yang sebenarnya. */
function buildOddsHtml(state: GameState, sweetSpotHit: boolean, baitId: FishingBaitId | null): string {
  const chances = computeFishingCatchChances(sweetSpotHit, Boolean(state.toolUpgrades?.proFishingRod), {
    timeOfDay: state.timeOfDay,
    baitId,
  });
  let fishPct = 0;
  let trashPct = 0;
  const fishChips: string[] = [];
  const trashChips: string[] = [];
  for (let i = 0; i < chances.length; i++) {
    const row = chances[i];
    const spec = row.spec;
    if (spec.isTrash) trashPct += row.chancePct;
    else fishPct += row.chancePct;
    const chip = spec.isTrash
      ? `<span title="${spec.name}" style="display:inline-flex;align-items:center;gap:2px;padding:1px 5px;border-radius:999px;background:rgba(30,41,59,0.75);border:1px solid rgba(100,116,139,0.45);font-size:9.5px;font-weight:700;color:#a8b6c8;white-space:nowrap;">${spec.emoji} ${spec.shortName} <b style="color:#e2e8f0;">${formatChancePct(row.chancePct)}</b></span>`
      : `<span title="${spec.name}" style="display:inline-flex;align-items:center;gap:2px;padding:1px 5px;border-radius:999px;background:rgba(8,47,73,0.7);border:1px solid rgba(56,189,248,0.4);font-size:9.5px;font-weight:700;color:#bae6fd;white-space:nowrap;">${spec.emoji} ${spec.shortName} <b style="color:${hexToCss(spec.rarityColorHex)};">${formatChancePct(row.chancePct)}</b></span>`;
    if (spec.isTrash) trashChips.push(chip);
    else fishChips.push(chip);
  }
  return `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
      <span style="font-size:10px;font-weight:800;color:#7dd3fc;letter-spacing:0.2px;">📊 Peluang Tangkapan</span>
      <span style="font-size:9.5px;font-weight:700;color:#94a3b8;">🐟 Ikan ${Math.round(fishPct)}% · 🗑️ Sampah ${Math.round(trashPct)}%</span>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:3px;margin-bottom:3px;">${fishChips.join('')}</div>
    <div style="display:flex;flex-wrap:wrap;gap:3px;">${trashChips.join('')}</div>
  `;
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
  overlay.id = 'fishing-overlay';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:85;pointer-events:none;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;padding:8px 10px 10px;';

  const card = document.createElement('div');
  card.style.cssText = CARD_STYLE;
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
  let reelProgress = REEL_START_PROGRESS;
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
    const isSnow = host.getWeather() === 'snow';
    const energy = Math.round(st.energy ?? 100);
    const bagColor = bag.isFull ? '#fca5a5' : bag.used >= bag.capacity * 0.8 ? '#fde68a' : '#86efac';

    const headerHtml = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;">
        <div style="display:flex;align-items:center;gap:7px;min-width:0;">
          <div style="width:30px;height:30px;border-radius:10px;background:rgba(56,189,248,0.16);border:1px solid rgba(125,211,252,0.35);display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0;">
            ${isSnow ? '❄️' : '🎣'}
          </div>
          <div style="min-width:0;">
            <div style="font-size:13px;font-weight:800;letter-spacing:0.2px;color:#e0f2fe;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${isSnow ? 'Mancing di Lubang Es' : 'Mancing di Danau'}
            </div>
            <div style="display:flex;gap:6px;font-size:10px;color:#94a3b8;margin-top:1px;">
              <span>⚡ ${energy}</span>
              <span>🎯 ${check.remainingCasts}/${FISHING_MAX_CASTS_PER_DAY}</span>
            </div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
          <button id="fi-open-bag" style="${SECONDARY_BTN_STYLE}color:${bagColor};">🎒 ${bag.used}/${bag.capacity}</button>
          <button id="fi-close" aria-label="Tutup" style="${SECONDARY_BTN_STYLE}color:#e2e8f0;font-size:11px;">✕</button>
        </div>
      </div>
    `;

    if (phase === 'escaped' && activeCatch) {
      const rarityCss = hexToCss(activeCatch.rarityColorHex);
      card.innerHTML = `
        ${headerHtml}
        <div style="display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:12px;background:linear-gradient(135deg,rgba(120,53,15,0.5),rgba(30,41,59,0.75));border:1px solid ${rarityCss};margin-bottom:8px;">
          <div style="width:40px;height:40px;border-radius:12px;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;font-size:22px;flex-shrink:0;">💨</div>
          <div style="flex:1;min-width:0;">
            <div style="font-size:12.5px;font-weight:800;color:#fef3c7;line-height:1.25;">
              Waduh! ${activeCatch.name} terlalu licin dan lepas di ujung joran!
            </div>
            <div style="font-size:10.5px;color:#fde68a;margin-top:2px;">
              Kuota tidak berkurang (${check.remainingCasts}/${FISHING_MAX_CASTS_PER_DAY}). Coba lempar lagi!
            </div>
          </div>
        </div>
        <button id="fi-retry-cast" style="${PRIMARY_BTN_STYLE}background:linear-gradient(135deg,#0284c7,#10b981);box-shadow:0 6px 16px rgba(2,132,199,0.32);">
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
        ? `<span style="padding:1px 6px;border-radius:999px;background:#f59e0b;color:#0f172a;font-size:9.5px;font-weight:900;">🏆 Ikan Babon +20%</span>`
        : '';
      const recordBadge = activeIsNewRecord
        ? `<span style="padding:1px 6px;border-radius:999px;background:#10b981;color:#0f172a;font-size:9.5px;font-weight:900;">🆕 Rekor Berat!</span>`
        : '';
      card.innerHTML = `
        ${headerHtml}
        <div style="display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:12px;background:rgba(30,41,59,0.85);border:1px solid ${rarityCss};margin-bottom:8px;">
          <div style="width:46px;height:46px;border-radius:14px;background:rgba(15,23,42,0.55);border:1px solid ${rarityCss};display:flex;align-items:center;justify-content:center;font-size:26px;flex-shrink:0;">
            ${activeCatch.emoji}
          </div>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span style="font-size:14px;font-weight:800;color:#f8fafc;">${activeCatch.name}</span>
              <span style="padding:1px 6px;border-radius:999px;background:${rarityCss};color:#0f172a;font-size:9.5px;font-weight:800;">${activeCatch.rarity}</span>
              ${trophyBadge}${recordBadge}
            </div>
            <div style="font-size:11px;color:#cbd5e1;margin-top:3px;line-height:1.3;">
              Berat <b>${activeWeightKg.toFixed(1)} kg</b> · ${activeCatch.flavor}
            </div>
          </div>
        </div>
        <button id="fi-store-bag" style="${PRIMARY_BTN_STYLE}background:linear-gradient(135deg,#0284c7,#0ea5e9);box-shadow:0 6px 16px rgba(2,132,199,0.3);">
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
        ? `<div style="padding:7px 9px;border-radius:10px;background:rgba(127,29,29,0.5);border:1px solid rgba(252,165,165,0.45);font-size:10.5px;color:#fecaca;margin-bottom:7px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span>Tas penuh (${bag.used}/${bag.capacity})! Setor dulu ke Kotak Kirim atau upgrade Tas.</span>
            ${
              bag.nextLevel
                ? `<button id="fi-upgrade-shop" style="flex-shrink:0;padding:4px 8px;border-radius:8px;border:none;background:#f59e0b;color:#0f172a;font-size:10px;font-weight:800;cursor:pointer;">🛒 Upgrade</button>`
                : ''
            }
          </div>`
        : !check.ok
          ? `<div style="padding:6px 9px;border-radius:10px;background:rgba(120,53,15,0.45);border:1px solid rgba(251,191,36,0.4);font-size:10.5px;color:#fde68a;margin-bottom:7px;">${check.reason ?? ''}</div>`
          : '';

      const goldenActive = isFishingGoldenHour(st.timeOfDay);
      const rainActive = host.getWeather() === 'rain';
      const bonusBadges: string[] = [];
      if (goldenActive) bonusBadges.push('✨ Golden Hour: peluang langka +35%');
      if (rainActive) bonusBadges.push('🌧️ Hujan: ikan lebih besar');
      const bonusBarHtml =
        bonusBadges.length > 0
          ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:6px;">${bonusBadges
              .map(
                (b) =>
                  `<span style="padding:2px 7px;border-radius:999px;background:rgba(250,204,21,0.16);border:1px solid rgba(250,204,21,0.45);color:#fde047;font-size:9.5px;font-weight:800;">${b}</span>`
              )
              .join('')}</div>`
          : '';

      const baitStock = getFishingBaitStock(st);
      const activeBait = getActiveFishingBait(st);
      const baitPillStyle = (selected: boolean, enabled: boolean): string =>
        `padding:3px 8px;border-radius:999px;border:1px solid ${selected ? '#facc15' : 'rgba(100,116,139,0.5)'};` +
        `background:${selected ? 'rgba(250,204,21,0.2)' : 'rgba(15,23,42,0.6)'};` +
        `color:${enabled ? '#e2e8f0' : '#64748b'};font-size:10px;font-weight:700;` +
        `cursor:${enabled ? 'pointer' : 'not-allowed'};white-space:nowrap;`;
      const baitPillsHtml = `
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-bottom:7px;font-size:10px;">
          <span style="color:#94a3b8;font-weight:700;">Umpan:</span>
          <button type="button" data-fi-bait="none" title="Mancing tanpa umpan — lebih banyak sampah nyangkut." style="${baitPillStyle(activeBait === null, true)}">Tanpa</button>
          ${FISHING_BAIT_IDS.map((bid) => {
            const sp = FISHING_BAITS[bid];
            const cnt = baitStock[bid];
            const sel = activeBait === bid;
            const label = bid === 'cacing' ? 'Cacing' : 'Pelet Emas';
            return `<button type="button" data-fi-bait="${bid}" title="${sp.description}" ${cnt > 0 ? '' : 'disabled'} style="${baitPillStyle(sel, cnt > 0)}">${sp.emoji} ${label} (${cnt})</button>`;
          }).join('')}
        </div>
      `;

      const normalOddsHtml = buildOddsHtml(st, false, activeBait);
      const sweetOddsHtml = buildOddsHtml(st, true, activeBait);

      card.innerHTML = `
        ${headerHtml}
        ${bonusBarHtml}
        ${baitPillsHtml}
        ${fullWarningHtml}
        <div style="border-radius:11px;background:rgba(2,6,23,0.55);border:1px solid rgba(56,189,248,0.24);padding:6px 8px 7px;margin-bottom:7px;">
          <div id="fi-odds">${normalOddsHtml}</div>
        </div>
        <div style="margin-bottom:7px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:10px;color:#94a3b8;margin-bottom:3px;">
            <span id="fi-zone-hint" style="font-weight:600;">Zona Emas: peluang langka naik, sampah −50%</span>
            <span style="white-space:nowrap;">Biaya −${FISHING_ENERGY_COST} ⚡</span>
          </div>
          <div style="position:relative;height:15px;border-radius:999px;background:#1e293b;border:1px solid #334155;overflow:hidden;">
            <div style="position:absolute;left:${(POWER_SWEET_MIN * 100).toFixed(0)}%;width:${((POWER_SWEET_MAX - POWER_SWEET_MIN) * 100).toFixed(0)}%;top:0;bottom:0;background:linear-gradient(180deg,rgba(250,204,21,0.6),rgba(245,158,11,0.5));border-left:1px solid #fde047;border-right:1px solid #fde047;"></div>
            <div id="fi-power-marker" style="position:absolute;left:${(powerPos * 100).toFixed(1)}%;top:1px;bottom:1px;width:8px;margin-left:-4px;border-radius:999px;background:#38bdf8;box-shadow:0 0 8px #38bdf8;"></div>
          </div>
        </div>
        <button id="fi-cast-btn" ${check.ok ? '' : 'disabled'} style="${PRIMARY_BTN_STYLE}min-height:40px;background:${check.ok ? 'linear-gradient(135deg,#0284c7,#10b981)' : '#334155'};color:${check.ok ? '#fff' : '#94a3b8'};cursor:${check.ok ? 'pointer' : 'not-allowed'};box-shadow:${check.ok ? '0 6px 16px rgba(2,132,199,0.32)' : 'none'};">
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
      const oddsEl = card.querySelector<HTMLDivElement>('#fi-odds');
      const hintEl = card.querySelector<HTMLSpanElement>('#fi-zone-hint');
      const castBtn = card.querySelector<HTMLButtonElement>('#fi-cast-btn');
      if (check.ok && markerEl) {
        const marker = markerEl;
        let zoneActive = powerPos >= POWER_SWEET_MIN && powerPos <= POWER_SWEET_MAX;
        const applyZoneUi = (inZone: boolean) => {
          if (oddsEl) oddsEl.innerHTML = inZone ? sweetOddsHtml : normalOddsHtml;
          if (hintEl) {
            hintEl.textContent = inZone
              ? '✨ Zona Emas aktif: langka naik, sampah −50%'
              : 'Zona Emas: peluang langka naik, sampah −50%';
            hintEl.style.color = inZone ? '#fde047' : '#94a3b8';
            hintEl.style.fontWeight = inZone ? '800' : '600';
          }
          marker.style.background = inZone ? '#fde047' : '#38bdf8';
          marker.style.boxShadow = inZone ? '0 0 10px #fde047' : '0 0 8px #38bdf8';
        };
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
          marker.style.left = `${(powerPos * 100).toFixed(1)}%`;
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

        timerId = window.setTimeout(() => {
          sfx.playSplash();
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
        ${headerHtml}
        <div style="display:flex;align-items:center;justify-content:center;gap:8px;padding:12px 8px;border-radius:11px;background:rgba(8,47,73,0.45);border:1px solid rgba(56,189,248,0.25);font-size:12px;color:#bae6fd;font-weight:700;">
          <span style="font-size:16px;">${phase === 'casting' ? '🌊' : isSnow ? '❄️' : '🎣'}</span>
          <span>${phase === 'casting' ? 'Melempar pancing ke danau…' : isSnow ? 'Menunggu ikan di lubang es…' : 'Pelampung di air… tunggu sambaran ikan!'}</span>
        </div>
      `;
      bindCommonButtons();
      return;
    }

    if (phase === 'bite') {
      card.innerHTML = `
        ${headerHtml}
        <button id="fi-bite-btn" style="${PRIMARY_BTN_STYLE}min-height:44px;border:2px solid #fef08a;background:linear-gradient(135deg,#dc2626,#f59e0b);font-weight:900;font-size:15px;letter-spacing:0.4px;box-shadow:0 0 18px rgba(245,158,11,0.5);">
          ❗ TARIK SEKARANG!
        </button>
      `;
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
      const escapeChance = computeFishingEscapeChance(activeCatch, getFishingRodTier(host.state), activeBaitUsed);
      const escapePct = Math.round(escapeChance * 100);
      const riskText = activeCatch.isTrash ? '🧹 Rongsokan tidak bisa lepas' : `⚠️ Risiko lepas ${escapePct}%`;

      card.innerHTML = `
        ${headerHtml}
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:10.5px;color:#cbd5e1;margin-bottom:4px;">
          <span>Tarik terus <b>🎣 TARIK!</b> sampai bar penuh</span>
          <span id="fi-prog-label" style="font-weight:800;color:#4ade80;">${REEL_START_PROGRESS}%</span>
        </div>
        <div style="height:14px;border-radius:999px;background:#0f172a;border:1px solid #475569;overflow:hidden;margin-bottom:5px;">
          <div id="fi-prog-fill" style="height:100%;width:${REEL_START_PROGRESS}%;background:linear-gradient(90deg,#22c55e,#38bdf8);transition:width 60ms linear;"></div>
        </div>
        <div style="display:flex;justify-content:space-between;gap:6px;font-size:10px;color:#94a3b8;margin-bottom:8px;">
          <span>Jaga tali tetap kencang!</span>
          <span>${riskText}</span>
        </div>
        <button id="fi-reel-btn" style="${PRIMARY_BTN_STYLE}min-height:44px;background:linear-gradient(135deg,#0284c7,#2563eb);font-weight:900;font-size:14.5px;touch-action:manipulation;user-select:none;-webkit-user-select:none;">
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
        host.setFishingAnimState('reeling', activeCatch.rarityColorHex, reelProgress / 100, activeCatch.id);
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
        reelProgress = Math.max(REEL_MIN_PROGRESS, reelProgress - REEL_DECAY_PER_SEC * dt);
        host.setFishingAnimState('reeling', activeCatch?.rarityColorHex, reelProgress / 100, activeCatch?.id);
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
