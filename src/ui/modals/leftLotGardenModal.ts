// Modal interaksi ringkas Kebun KosKita (Lahan Kiri):
// buka bedeng bertahap, tanam kangkung/cabai/tomat, siram harian, dan panen
// (jual cepat atau simpan jadi stok bahan Warung).

import type { DebtAndRiskState, GameState, GardenCropId } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { sfx } from '../../audio/index.ts';
import { playActionJuice } from '../hud/actionJuice.ts';
import {
  GARDEN_CROP_LIST,
  GARDEN_CROPS,
  applyFertilizerToPlot,
  ensureLeftLotGarden,
  getGardenFertilizerStock,
  getGardenSeedStock,
  getPlotUnlockCost,
  getPlotVisualStage,
  harvestGardenPlot,
  plantGardenCrop,
  syncRainAutoWater,
  unlockGardenPlot,
  waterGardenPlot,
} from '../../game/sideZone/gardenRules.ts';
import { getEstimatedShippingUnitPrice } from '../../game/sideZone/shippingBinRules.ts';

export type GardenBankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

export interface LeftLotGardenModalHost {
  currentState(): GameState;
  ensureRisk(): DebtAndRiskState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  logBankTx(title: string, amount: number, category: GardenBankTxCategory): void;
  syncGardenVisuals(): void;
  syncShippingBinVisuals?(): void;
  playGardenAnim?(kind: 'plant' | 'water' | 'harvest', plotIndex: number, colorHex?: number): void;
  syncAndSave(): void;
  refreshPhone(): void;
}

function cropAnimColorHex(cropId?: GardenCropId | null): number {
  if (cropId === 'cabai') return 0xef4444;
  if (cropId === 'tomat') return 0xf97316;
  return 0x4ade80;
}

export function openLeftLotGardenModal(host: LeftLotGardenModalHost, plotIndex: number): void {
  const st = host.currentState();
  syncRainAutoWater(st);
  const garden = ensureLeftLotGarden(st);
  const plot = garden.plots[plotIndex];
  if (!plot) return;

  const risk = host.ensureRisk();
  const plotNum = plotIndex + 1;
  const stage = getPlotVisualStage(plot);
  const warungStock = risk.warungSupplies ?? 0;

  let bodyHtml = '';

  if (stage === 'locked') {
    const cost = getPlotUnlockCost(plotIndex);
    const costLabel = st.testMode ? 'Gratis (Mode Tes)' : formatRupiah(cost);
    bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <p style="margin:0;font-size:13px;color:#57534e;">
          Bedeng #${plotNum} masih ditutup papan. Buka bedeng ini supaya bisa tanam lebih banyak sayur sekaligus!
        </p>
        <button id="btn-garden-unlock" class="btn-primary" style="width:100%;">
          Buka Bedeng #${plotNum} (${costLabel})
        </button>
      </div>
    `;
  } else if (stage === 'empty') {
    const seedStock = getGardenSeedStock(st);
    const totalSeeds = seedStock.kangkung + seedStock.cabai + seedStock.tomat;
    const cropButtons = GARDEN_CROP_LIST.map((crop) => {
      const owned = seedStock[crop.id];
      const canPlant = Boolean(st.testMode) || owned > 0;
      const badgeLabel = st.testMode ? 'Mode Tes' : `Stok: ${owned}`;
      return `
        <button
          type="button"
          class="btn-secondary garden-plant-btn"
          data-crop="${crop.id}"
          ${canPlant ? '' : 'disabled'}
          style="width:100%;text-align:left;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;${canPlant ? '' : 'opacity:0.55;cursor:not-allowed;'}"
        >
          <span>
            <b>${crop.name}</b>
            <small style="display:block;color:#57534e;">
              ${crop.growDays} hari · Jual ${formatRupiah(crop.sellPrice)} / +${crop.warungPortions} porsi Warung
            </small>
          </span>
          <b style="white-space:nowrap;color:${canPlant ? '#166534' : '#b45309'};">${badgeLabel}</b>
        </button>
      `;
    }).join('');

    const emptyNoticeHtml =
      !st.testMode && totalSeeds <= 0
        ? `<div style="padding:7px 9px;border-radius:9px;background:#fef3c7;border:1px solid #f59e0b;font-size:12px;color:#92400e;">
            🌱 Stok bibit habis! Beli dulu di <b>Toko Tanaman Pasar RT 04</b> (ujung jalan kanan KosKita).
          </div>`
        : '';

    bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:7px;">
        <p style="margin:0;font-size:12.5px;color:#57534e;">
          Tanah gembur siap tanam. Gunakan stok bibit dari Pasar RT 04, lalu siram 1× tiap hari (atau tunggu hujan).
        </p>
        ${emptyNoticeHtml}
        ${cropButtons}
      </div>
    `;
  } else if (stage === 'ready' && plot.crop) {
    const spec = GARDEN_CROPS[plot.crop];
    const shipEst = getEstimatedShippingUnitPrice(spec.sellPrice);
    bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <p style="margin:0;font-size:13px;color:#166534;font-weight:700;">
          ${spec.name} di Bedeng #${plotNum} sudah ranum & siap dipanen!
        </p>
        <div style="display:flex;flex-direction:column;gap:6px;">
          <button id="btn-garden-harvest-ship" class="btn-primary" style="width:100%;">
            📦 Masuk Kotak Kirim (est. ${formatRupiah(shipEst)}+ · Cair Pagi)
          </button>
          <button id="btn-garden-harvest-sell" class="btn-secondary" style="width:100%;">
            Jual Cepat Sekarang (+${formatRupiah(spec.sellPrice)})
          </button>
          <button id="btn-garden-harvest-warung" class="btn-secondary" style="width:100%;">
            Simpan ke Stok Warung (+${spec.warungPortions} porsi · sekarang ${warungStock})
          </button>
        </div>
      </div>
    `;
  } else if (plot.crop) {
    const spec = GARDEN_CROPS[plot.crop];
    const progressText = `${plot.growthDays}/${spec.growDays} hari tumbuh`;
    const isRainWatered = st.weather === 'rain' && plot.wateredToday;
    const waterStatus = isRainWatered
      ? '🌧️ Tersiram Hujan — tanaman otomatis basah hari ini, tidak perlu disiram lagi!'
      : plot.wateredToday
        ? '💧 Sudah disiram hari ini — tunggu besok pagi untuk tumbuh.'
        : 'Belum disiram hari ini. Siram supaya besok makin besar!';
    const fertStock = getGardenFertilizerStock(st);
    const fertBtnHtml =
      fertStock > 0 || st.testMode
        ? `<button id="btn-garden-fertilize" class="btn-secondary" style="width:100%;">🧪 Pakai Pupuk Subur (+1 Hari Tumbuh · Stok: ${st.testMode ? '∞' : fertStock})</button>`
        : '';
    bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="font-size:13px;color:#292524;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <span><b>${spec.name}</b> · ${progressText}</span>
          ${
            isRainWatered
              ? `<span style="padding:2px 7px;border-radius:999px;background:#dbeafe;color:#1d4ed8;font-size:11px;font-weight:700;">🌧️ Tersiram Hujan</span>`
              : ''
          }
        </div>
        <p style="margin:0;font-size:12.5px;color:${isRainWatered ? '#1d4ed8' : plot.wateredToday ? '#15803d' : '#b45309'};">
          ${waterStatus}
        </p>
        ${fertBtnHtml}
        ${
          plot.wateredToday
            ? `<div style="display:flex;gap:6px;">
                <button class="btn-secondary" disabled style="flex:1;opacity:0.6;cursor:not-allowed;">${isRainWatered ? '🌧️ Tersiram Hujan' : '💧 Sudah Disiram'}</button>
                <button id="btn-garden-close" class="btn-secondary">Tutup</button>
              </div>`
            : `<button id="btn-garden-water" class="btn-primary" style="width:100%;">💧 Siram Bedeng #${plotNum}</button>`
        }
      </div>
    `;
  }

  host.openModal(
    `Kebun KosKita · Bedeng #${plotNum}`,
    `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="font-size:12px;color:#57534e;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span>Saldo: <b>${formatRupiah(st.money)}</b></span>
          <span>Stok Warung: <b>${warungStock} porsi</b> · Panen: <b>${garden.totalHarvested}×</b></span>
        </div>
        ${bodyHtml}
      </div>
    `
  );

  document.getElementById('btn-garden-unlock')?.addEventListener('click', () => {
    const res = unlockGardenPlot(st, plotIndex);
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Gagal membuka bedeng.', 'warn');
      return;
    }
    if ((res.cost ?? 0) > 0) {
      host.logBankTx(`Buka Bedeng Kebun #${plotNum}`, -(res.cost ?? 0), 'belanja');
    }
    sfx.playCash();
    host.syncGardenVisuals();
    host.syncAndSave();
    host.refreshPhone();
    host.toast(`Bedeng #${plotNum} terbuka! Siap ditanami sayur.`);
    openLeftLotGardenModal(host, plotIndex);
  });

  document.querySelectorAll<HTMLButtonElement>('.garden-plant-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cropId = btn.dataset.crop as GardenCropId | undefined;
      if (!cropId) return;
      const res = plantGardenCrop(st, plotIndex, cropId);
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Gagal menanam bibit.', 'warn');
        return;
      }
      if ((res.cost ?? 0) > 0 && res.crop) {
        host.logBankTx(`Bibit ${res.crop.name} (Bedeng #${plotNum})`, -(res.cost ?? 0), 'belanja');
      }
      sfx.playPlace();
      host.syncGardenVisuals();
      host.playGardenAnim?.('plant', plotIndex, cropAnimColorHex(cropId));
      host.syncAndSave();
      host.refreshPhone();
      host.toast(`🌱 Bibit ${res.crop?.name ?? 'sayur'} ditanam! Jangan lupa disiram ya.`);
      host.closeModal();
    });
  });

  document.getElementById('btn-garden-water')?.addEventListener('click', () => {
    const res = waterGardenPlot(st, plotIndex);
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Gagal menyiram.', 'warn');
      return;
    }
    sfx.playWaterPlant();
    host.syncGardenVisuals();
    host.playGardenAnim?.('water', plotIndex, 0x38bdf8);
    host.syncAndSave();
    host.toast(`💧 Bedeng #${plotNum} disiram segar!`);
    host.closeModal();
  });

  document.getElementById('btn-garden-fertilize')?.addEventListener('click', () => {
    const res = applyFertilizerToPlot(st, plotIndex);
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Gagal memberi pupuk.', 'warn');
      return;
    }
    sfx.playCheer();
    host.syncGardenVisuals();
    host.syncAndSave();
    host.toast(`🧪 Pupuk Subur ditabur! ${res.crop?.name ?? 'Tanaman'} tumbuh +1 hari lebih cepat.`);
    openLeftLotGardenModal(host, plotIndex);
  });

  document.getElementById('btn-garden-close')?.addEventListener('click', () => {
    host.closeModal();
  });

  document.getElementById('btn-garden-harvest-ship')?.addEventListener('click', () => {
    const res = harvestGardenPlot(st, plotIndex, 'shipping_bin');
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Belum siap dipanen.', 'warn');
      return;
    }
    sfx.playShippingBox();
    playActionJuice({ text: `📦 +Panen ${res.crop?.name ?? 'Sayur'}`, tone: 'harvest' });
    host.syncGardenVisuals();
    host.syncShippingBinVisuals?.();
    host.playGardenAnim?.('harvest', plotIndex, cropAnimColorHex(res.crop?.id));
    host.syncAndSave();
    host.refreshPhone();
    host.toast(`Panen ${res.crop?.name ?? 'sayur'} masuk Kotak Kirim! Besok pagi Bang Ucok jemput.`);
    host.closeModal();
  });

  document.getElementById('btn-garden-harvest-sell')?.addEventListener('click', () => {
    const res = harvestGardenPlot(st, plotIndex, 'sell');
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Belum siap dipanen.', 'warn');
      return;
    }
    const earned = res.earned ?? 0;
    if (earned > 0 && res.crop) {
      host.logBankTx(`Panen ${res.crop.name} (Bedeng #${plotNum})`, earned, 'usaha');
    }
    sfx.playCash();
    playActionJuice({ text: `+${formatRupiah(earned)}`, tone: 'money' });
    host.syncGardenVisuals();
    host.playGardenAnim?.('harvest', plotIndex, cropAnimColorHex(res.crop?.id));
    host.syncAndSave();
    host.refreshPhone();
    host.toast(`Panen ${res.crop?.name ?? 'sayur'} laku ${formatRupiah(earned)}!`);
    host.closeModal();
  });

  document.getElementById('btn-garden-harvest-warung')?.addEventListener('click', () => {
    const res = harvestGardenPlot(st, plotIndex, 'warung_stock');
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Belum siap dipanen.', 'warn');
      return;
    }
    sfx.playCheer();
    playActionJuice({ text: `🌾 +${res.warungPortionsAdded ?? 0} Porsi Warung`, tone: 'harvest' });
    host.syncGardenVisuals();
    host.playGardenAnim?.('harvest', plotIndex, cropAnimColorHex(res.crop?.id));
    host.syncAndSave();
    host.refreshPhone();
    host.toast(
      `Panen ${res.crop?.name ?? 'sayur'} masuk stok Warung (+${res.warungPortionsAdded ?? 0} porsi)!`
    );
    host.closeModal();
  });
}
