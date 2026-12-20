// Modal interaktif Mancing di Sungai Lahan Kiri:
// lempar pancing dengan mini-bar tarikan santai (nyaman di HP landscape pendek),
// hasil tangkapan bisa langsung dijual atau dimasukkan ke stok Warung Pecel.

import type { DebtAndRiskState, FishingCatchId, GameState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { sfx } from '../../audio/index.ts';
import {
  FISHING_CATCHES,
  FISHING_ENERGY_COST,
  FISHING_MAX_CASTS_PER_DAY,
  canCastFishingLine,
  ensureLeftLotFishing,
  isValidFishingCatchId,
  performFishingCast,
  resolveFishingCatch,
} from '../../game/sideZone/fishingRules.ts';
import { getEstimatedShippingUnitPrice } from '../../game/sideZone/shippingBinRules.ts';

export type FishingBankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

export interface LeftLotFishingModalHost {
  currentState(): GameState;
  ensureRisk(): DebtAndRiskState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  logBankTx(title: string, amount: number, category: FishingBankTxCategory): void;
  syncShippingBinVisuals?(): void;
  syncAndSave(): void;
  refreshPhone(): void;
}

let activeFishingRaf = 0;

function stopFishingAnim(): void {
  if (activeFishingRaf) {
    cancelAnimationFrame(activeFishingRaf);
    activeFishingRaf = 0;
  }
}

export function openLeftLotFishingModal(host: LeftLotFishingModalHost): void {
  stopFishingAnim();
  const st = host.currentState();
  const fishing = ensureLeftLotFishing(st);
  const risk = host.ensureRisk();
  const check = canCastFishingLine(st);
  const energy = Math.round(st.energy ?? 100);
  const warungStock = risk.warungSupplies ?? 0;
  const bestLabel = fishing.bestCatchId ? FISHING_CATCHES[fishing.bestCatchId].name : 'Belum ada';
  const energyNote = st.testMode ? 'Gratis (Mode Tes)' : `−${FISHING_ENERGY_COST} Energi`;

  const isSnow = st.weather === 'snow';
  const isRain = st.weather === 'rain';
  const modalTitle = isSnow ? '❄️ Ice Fishing Danau Beku · Lahan Kiri' : 'Danau Pancing · Lahan Kiri';
  const introText = isSnow
    ? '❄️ Danau sedang membeku ala musim salju! Lempar kail lewat <b>lubang es</b> di ujung dermaga lalu tarik pas pelampung di <b>zona hijau</b>.'
    : isRain
      ? '🌧️ Air danau beriak kena hujan, ikan sering naik ke permukaan! Tarik kail pas pelampung di <b>zona hijau</b> biar tangkapan makin segar.'
      : 'Danau Lahan Kiri lagi tenang. Lempar pancing dari dermaga lalu tarik pas pelampung di <b>zona hijau</b> biar peluang ikan segar makin besar!';
  const castBtnLabel = isSnow ? `❄️ Lempar Kail ke Lubang Es (${energyNote})` : `🎣 Lempar Pancing (${energyNote})`;

  host.openModal(
    modalTitle,
    `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="font-size:12px;color:#57534e;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span>Energi: <b>${energy}%</b> · Sisa hari ini: <b>${check.remainingCasts}/${FISHING_MAX_CASTS_PER_DAY}</b></span>
          <span>Total ikan: <b>${fishing.totalCaught}</b> · Rekor: <b>${bestLabel}</b></span>
        </div>
        <div id="fishing-stage-area" style="display:flex;flex-direction:column;gap:8px;">
          <p style="margin:0;font-size:12.5px;color:#44403c;">
            ${introText}
          </p>
          ${
            check.ok
              ? `<button id="btn-fishing-cast" class="btn-primary" style="width:100%;">${castBtnLabel}</button>`
              : `<div style="font-size:12.5px;color:#b45309;font-weight:600;">${check.reason ?? 'Belum bisa mancing sekarang.'}</div>
                 <button id="btn-fishing-close" class="btn-secondary" style="width:100%;">Tutup</button>`
          }
        </div>
        <div style="font-size:11.5px;color:#78716c;">
          Stok Warung sekarang: <b>${warungStock} porsi</b> · Ikan tangkapan bisa dijual langsung atau jadi bahan Warung.
        </div>
      </div>
    `
  );

  document.getElementById('btn-fishing-close')?.addEventListener('click', () => {
    stopFishingAnim();
    host.closeModal();
  });

  document.getElementById('btn-fishing-cast')?.addEventListener('click', () => {
    startFishingMiniBar(host);
  });

  if (isValidFishingCatchId(fishing.pendingCatchId)) {
    renderCatchResult(host, fishing.pendingCatchId, Boolean(fishing.pendingSweetSpot), false);
  }
}

function startFishingMiniBar(host: LeftLotFishingModalHost): void {
  const stage = document.getElementById('fishing-stage-area');
  if (!stage) return;

  sfx.playClick();
  stage.innerHTML = `
    <div style="font-size:12.5px;color:#0369a1;font-weight:700;">
      Pelampung mulai bergerak! Ketuk "Tarik Pancing!" saat indikator di zona hijau:
    </div>
    <div style="position:relative;height:22px;border-radius:11px;background:#e2e8f0;overflow:hidden;border:1.5px solid #94a3b8;">
      <div style="position:absolute;left:36%;width:28%;top:0;bottom:0;background:#86efac;"></div>
      <div id="fishing-cursor" style="position:absolute;left:50%;top:2px;bottom:2px;width:12px;margin-left:-6px;border-radius:6px;background:#dc2626;"></div>
    </div>
    <button id="btn-fishing-pull" class="btn-primary" style="width:100%;">Tarik Pancing!</button>
  `;

  const cursorEl = document.getElementById('fishing-cursor');
  let pos = 0.1;
  let dir = 1;
  let lastTs = performance.now();

  const tick = (now: number) => {
    // Stop automatically if modal was closed externally
    if (!cursorEl || !cursorEl.isConnected) {
      stopFishingAnim();
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    pos += dir * dt * 1.15;
    if (pos >= 0.95) {
      pos = 0.95;
      dir = -1;
    } else if (pos <= 0.05) {
      pos = 0.05;
      dir = 1;
    }
    cursorEl.style.left = `${(pos * 100).toFixed(1)}%`;
    activeFishingRaf = requestAnimationFrame(tick);
  };
  activeFishingRaf = requestAnimationFrame(tick);

  document.getElementById('btn-fishing-pull')?.addEventListener('click', () => {
    stopFishingAnim();
    const sweetSpotHit = pos >= 0.36 && pos <= 0.64;
    const st = host.currentState();
    const castRes = performFishingCast(st, Math.random(), sweetSpotHit);
    if (!castRes.ok || !castRes.catchSpec) {
      sfx.playAlert();
      host.toast(castRes.reason ?? 'Gagal menarik pancing.', 'warn');
      openLeftLotFishingModal(host);
      return;
    }
    host.syncAndSave();
    renderCatchResult(host, castRes.catchSpec.id, sweetSpotHit);
  });
}

function renderCatchResult(
  host: LeftLotFishingModalHost,
  catchId: FishingCatchId,
  sweetSpotHit: boolean,
  playIntroSfx = true
): void {
  const stage = document.getElementById('fishing-stage-area');
  if (!stage) return;
  const spec = FISHING_CATCHES[catchId];
  const st = host.currentState();
  const risk = host.ensureRisk();
  const warungStock = risk.warungSupplies ?? 0;

  if (playIntroSfx) {
    if (spec.isTrash) {
      sfx.playAlert();
    } else {
      sfx.playCash();
    }
  }

  const badge = sweetSpotHit && !spec.isTrash
    ? '<span style="color:#15803d;font-weight:700;">Tarikan Pas!</span> · '
    : '';

  const shipEst = !spec.isTrash ? getEstimatedShippingUnitPrice(spec.sellPrice) : 0;

  stage.innerHTML = `
    <div style="padding:8px 10px;border-radius:10px;background:${spec.isTrash ? '#fef3c7' : '#ecfdf5'};border:1px solid ${spec.isTrash ? '#f59e0b' : '#34d399'};">
      <div style="font-size:14px;font-weight:800;color:#1c1917;">${spec.emoji} Dapat ${spec.name}!</div>
      <div style="font-size:12px;color:#44403c;margin-top:2px;">${badge}${spec.flavor}</div>
    </div>
    <div style="display:flex;flex-direction:column;gap:6px;">
      ${
        !spec.isTrash
          ? `<button id="btn-fishing-ship" class="btn-primary" style="width:100%;">
               📦 Masuk Kotak Kirim (est. ${formatRupiah(shipEst)}+ · Cair Pagi)
             </button>`
          : ''
      }
      <button id="btn-fishing-sell" class="${spec.isTrash ? 'btn-primary' : 'btn-secondary'}" style="width:100%;">
        ${spec.isTrash ? 'Jual Loak' : 'Jual Cepat Sekarang'} (+${formatRupiah(spec.sellPrice)})
      </button>
      ${
        !spec.isTrash && spec.warungPortions > 0
          ? `<button id="btn-fishing-warung" class="btn-secondary" style="width:100%;">
               Simpan ke Stok Warung (+${spec.warungPortions} porsi · sekarang ${warungStock})
             </button>`
          : ''
      }
    </div>
  `;

  document.getElementById('btn-fishing-ship')?.addEventListener('click', () => {
    const res = resolveFishingCatch(st, catchId, 'shipping_bin');
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Gagal simpan ke Kotak Kirim.', 'warn');
      return;
    }
    sfx.playClick();
    host.syncShippingBinVisuals?.();
    host.syncAndSave();
    host.refreshPhone();
    host.toast(`${spec.name} masuk Kotak Kirim! Besok pagi Bang Ucok jemput.`);
    openLeftLotFishingModal(host);
  });

  document.getElementById('btn-fishing-sell')?.addEventListener('click', () => {
    const res = resolveFishingCatch(st, catchId, 'sell');
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Gagal menjual tangkapan.', 'warn');
      return;
    }
    const earned = res.earned ?? 0;
    if (earned > 0) {
      host.logBankTx(`Hasil Mancing: ${spec.name}`, earned, 'usaha');
    }
    sfx.playCash();
    host.syncAndSave();
    host.refreshPhone();
    host.toast(`${spec.name} laku ${formatRupiah(earned)}!`);
    openLeftLotFishingModal(host);
  });

  document.getElementById('btn-fishing-warung')?.addEventListener('click', () => {
    const res = resolveFishingCatch(st, catchId, 'warung_stock');
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Gagal simpan ke stok Warung.', 'warn');
      return;
    }
    sfx.playClick();
    host.syncAndSave();
    host.refreshPhone();
    host.toast(`${spec.name} masuk stok Warung (+${res.warungPortionsAdded ?? 0} porsi)!`);
    openLeftLotFishingModal(host);
  });
}
