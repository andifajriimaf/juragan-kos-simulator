// Modal interaksi ringkas Kebun KosKita (Lahan Kiri):
// buka bedeng bertahap, tanam kangkung/cabai/tomat, siram harian, dan panen
// (jual cepat atau simpan jadi stok bahan Warung). Tab "Lahan Ekspansi" di halaman
// yang sama dipakai untuk membeli & memperluas lahan seberang jalan.

import type { DebtAndRiskState, GameState, GardenCropId, LeftLotExpansionPlotId } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { sfx } from '../../audio/index.ts';
import { playActionJuice } from '../hud/actionJuice.ts';
import {
  CAN_CAPACITY, EMPTY_CAN_HINT, gardenWater,
  GARDEN_CROP_LIST,
  GARDEN_CROPS,
  applyFertilizerToPlot,
  computeGoldHarvestChance,
  ensureLeftLotGarden,
  getGardenFertilizerStock,
  getGardenDaysRemaining,
  getGardenGrowthRatio,
  getGardenGrowthStageLabel,
  getGardenSeedStock,
  getPlotUnlockCost,
  hoeGardenPlot,
  getPlotVisualStage,
  harvestGardenPlot,
  plantGardenCrop,
  syncRainAutoWater,
  unlockGardenPlot,
  waterGardenPlot,
} from '../../game/sideZone/gardenRules.ts';
import { GARDEN_FIELD_MAX, GARDEN_FIELD_LEVELS, gardenFieldSpec } from '../../game/sideZone/gardenField.ts';
import { ensureLeftLotExpansion, MAIN_EXPANSION_PLOT_ID } from '../../game/sideZone/leftLotExpansionRules.ts';
import { getBagStatus } from '../../game/sideZone/bagRules.ts';
import { getEstimatedShippingUnitPrice } from '../../game/sideZone/shippingBinRules.ts';
import {
  bindLeftLotExpansionPanelEvents,
  buildLeftLotExpansionPanel,
} from './leftLotExpansionModal.ts';

export type GardenBankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

/** Tab khusus "Lahan Ekspansi" di halaman Kebun KosKita. */
export const GARDEN_EXPANSION_TAB = 'expansion' as const;
export type GardenModalTab = number | typeof GARDEN_EXPANSION_TAB;

export interface LeftLotGardenModalHost {
  currentState(): GameState;
  ensureRisk(): DebtAndRiskState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  logBankTx(title: string, amount: number, category: GardenBankTxCategory): void;
  syncGardenVisuals(): void;
  syncShippingBinVisuals(): void;
  syncExpansionVisuals(): void;
  playGardenAnim?(kind: 'hoe' | 'plant' | 'water' | 'harvest', plotIndex: number, colorHex?: number, crop?: GardenCropId): void;
  playExpansionAnim?(
    kind: 'plant' | 'water' | 'harvest',
    plotId: LeftLotExpansionPlotId,
    colorHex?: number
  ): void;
  syncAndSave(): void;
  refreshPhone(): void;
}

function cropAnimColorHex(cropId?: GardenCropId | null): number {
  if (cropId === 'cabai') return 0xef4444;
  if (cropId === 'tomat' || cropId === 'wortel') return 0xf97316;
  if (cropId === 'jagung') return 0xeab308;
  return 0x4ade80;
}

export interface GardenPlotTabInfo {
  readonly index: number;
  readonly num: number;
  readonly stage: ReturnType<typeof getPlotVisualStage>;
  readonly icon: string;
  readonly needsWater: boolean;
  readonly isReady: boolean;
}

export function getGardenPlotTabSummary(st: GameState): GardenPlotTabInfo[] {
  const garden = ensureLeftLotGarden(st);
  return garden.plots.map((plot, index) => {
    const stage = getPlotVisualStage(plot);
    const isReady = stage === 'ready' && Boolean(plot.crop);
    const needsWater = stage !== 'locked' && stage !== 'empty' && !isReady && Boolean(plot.crop) && !plot.wateredToday;
    const icon =
      stage === 'locked'
        ? '🔒'
        : isReady
          ? '🌾'
          : needsWater
            ? '💧'
            : stage === 'empty'
              ? '🌱'
              : '✅';
    return { index, num: index + 1, stage, icon, needsWater, isReady };
  });
}

export function waterAllGardenPlots(st: GameState): { wateredIndices: number[] } {
  syncRainAutoWater(st);
  const garden = ensureLeftLotGarden(st);
  const wateredIndices: number[] = [];
  for (let i = 0; i < garden.plots.length; i++) {
    const plot = garden.plots[i];
    const stage = getPlotVisualStage(plot);
    if (stage === 'locked' || stage === 'empty' || stage === 'ready' || plot.wateredToday) continue;
    if (!gardenWater(garden)) break;
    const res = waterGardenPlot(st, i);
    if (res.ok) wateredIndices.push(i);
  }
  return { wateredIndices };
}

export function harvestAllGardenPlotsToBag(st: GameState): {
  harvestedIndices: number[];
  goldCount: number;
  stoppedByFullBag: boolean;
} {
  const garden = ensureLeftLotGarden(st);
  const harvestedIndices: number[] = [];
  let goldCount = 0;
  let stoppedByFullBag = false;
  for (let i = 0; i < garden.plots.length; i++) {
    const plot = garden.plots[i];
    if (getPlotVisualStage(plot) !== 'ready' || !plot.crop) continue;
    const res = harvestGardenPlot(st, i, 'bag');
    if (!res.ok) {
      if (getBagStatus(st).isFull) stoppedByFullBag = true;
      break;
    }
    harvestedIndices.push(i);
    if (res.isGold) goldCount += 1;
  }
  return { harvestedIndices, goldCount, stoppedByFullBag };
}

export function openLeftLotGardenModal(host: LeftLotGardenModalHost, tab: GardenModalTab): void {
  const st = host.currentState();
  syncRainAutoWater(st);
  const garden = ensureLeftLotGarden(st);
  const bag = getBagStatus(st);
  const isExpansionTab = tab === GARDEN_EXPANSION_TAB;
  const plotIndex = tab === GARDEN_EXPANSION_TAB ? -1 : tab;
  const plot = tab === GARDEN_EXPANSION_TAB ? null : garden.plots[plotIndex];
  if (!isExpansionTab && !plot) return;

  const plotNum = plotIndex + 1;
  const stage = plot ? getPlotVisualStage(plot) : null;

  let bodyHtml = '';

  if (isExpansionTab) {
    bodyHtml = buildLeftLotExpansionPanel(host, MAIN_EXPANSION_PLOT_ID).html;
  } else if (plot && stage === 'locked') {
    const nextField = garden.fieldLevel !== undefined ? GARDEN_FIELD_LEVELS[gardenFieldSpec(garden.fieldLevel).level] : undefined;
    const cost = nextField?.cost ?? getPlotUnlockCost(plotIndex);
    const costLabel = st.testMode ? 'Gratis (Mode Tes)' : formatRupiah(cost);
    bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <p style="margin:0;font-size:13px;color:#57534e;">
          ${nextField ? `Perluas ke ${nextField.name} · ${nextField.count} petak. Butuh Level ${nextField.minLevel} atau ${nextField.harvests} kali panen.` : `Bedeng #${plotNum} masih terkunci.`}
        </p>
        <button id="btn-garden-unlock" class="btn-primary" style="width:100%;">
          ${nextField ? `Upgrade ke ${nextField.count} petak` : `Buka Bedeng #${plotNum}`} (${costLabel})
        </button>
      </div>
    `;
  } else if (plot && stage === 'empty' && plot.tilled === false) {
    bodyHtml = '<p>Tanah masih berumput. Cangkul untuk menyiapkan petak.</p><button id="btn-garden-hoe" class="btn-primary">⛏️ Cangkul tanah</button>';
  } else if (plot && stage === 'empty') {
    const seedStock = getGardenSeedStock(st);
    const totalSeeds = GARDEN_CROP_LIST.reduce((acc, c) => acc + (seedStock[c.id] ?? 0), 0);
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
            <b>${crop.emoji} ${crop.name}</b>
            <small style="display:block;color:#57534e;">
              ${crop.growDays} hari · Kotak Kirim ~${formatRupiah(getEstimatedShippingUnitPrice(crop.sellPrice))}+${crop.seasonLabel ? ` · ${crop.seasonLabel}` : ''}
            </small>
          </span>
          <b style="white-space:nowrap;color:${canPlant ? '#166534' : '#b45309'};">${badgeLabel}</b>
        </button>
      `;
    }).join('');

    const emptyNoticeHtml =
      !st.testMode && totalSeeds <= 0
        ? `<div style="padding:7px 9px;border-radius:9px;background:#fef3c7;border:1px solid #f59e0b;font-size:12px;color:#92400e;">
            🌱 Stok bibit habis! Beli dulu di <b>Toko Tanaman Pasar RT 04</b> (ujung jalan sebelah kanan kos).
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
  } else if (plot && stage === 'ready' && plot.crop) {
    const spec = GARDEN_CROPS[plot.crop];
    const shipEst = getEstimatedShippingUnitPrice(spec.sellPrice);
    const goldPct = Math.round(computeGoldHarvestChance(plot) * 100);
    const fullNote = bag.isFull
      ? `<div style="padding:7px 9px;border-radius:9px;background:#fef2f2;border:1px solid #fca5a5;font-size:11.5px;color:#b91c1c;">
          Tas penuh (${bag.used}/${bag.capacity})! Setor dulu ke Kotak Kirim atau upgrade Tas.
        </div>`
      : '';
    bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <p style="margin:0;font-size:13px;color:#166534;font-weight:700;">
          ${spec.emoji} ${spec.name} di Bedeng #${plotNum} sudah ranum & siap dipanen!
        </p>
        <div style="font-size:11.5px;color:#854d0e;background:#fefce8;border:1px solid #fde68a;border-radius:8px;padding:5px 8px;">
          ★ Peluang Panen Kualitas Emas (1,5× harga): <b>${goldPct}%</b>
        </div>
        ${fullNote}
        <button id="btn-garden-harvest-bag" class="btn-primary" style="width:100%;">
          🎒 Panen ke Tas (${bag.used}/${bag.capacity}) · est. Kotak Kirim ${formatRupiah(shipEst)}+
        </button>
        <p style="margin:0;font-size:11px;color:#64748b;">
          Hasil panen masuk ke Tas dulu — setor sendiri ke <b>Kotak Kirim</b> untuk cair besok pagi + bonus Bang Ucok!
        </p>
      </div>
    `;
  } else if (plot && plot.crop) {
    const spec = GARDEN_CROPS[plot.crop];
    const progressText = `${plot.growthDays}/${spec.growDays} hari tumbuh`;
    const progressPct = Math.round(getGardenGrowthRatio(plot) * 100);
    const daysLeft = getGardenDaysRemaining(plot);
    const stageLabel = getGardenGrowthStageLabel(plot);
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
          <span><b>${spec.emoji} ${spec.name}</b> · ${progressText}</span>
          ${
            isRainWatered
              ? `<span style="padding:2px 7px;border-radius:999px;background:#dbeafe;color:#1d4ed8;font-size:11px;font-weight:700;">🌧️ Tersiram Hujan</span>`
              : ''
          }
        </div>
        <div class="garden-growth-block">
          <div class="garden-growth-meta">
            <span>Tahap: <b>${stageLabel}</b></span>
            <span>${daysLeft > 0 ? `Sisa ±${daysLeft} hari` : 'Siap dipanen'}</span>
          </div>
          <div class="garden-growth-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progressPct}">
            <div class="garden-growth-fill" style="width:${progressPct}%"></div>
          </div>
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

  const plotTabs = getGardenPlotTabSummary(st);
  const waterableCount = plotTabs.filter((t) => t.needsWater).length;
  const readyCount = plotTabs.filter((t) => t.isReady).length;
  const expansionPlot = ensureLeftLotExpansion(st).plots[MAIN_EXPANSION_PLOT_ID];
  const expansionTabIcon = !expansionPlot.unlocked
    ? '🔒'
    : expansionPlot.readyBatches > 0
      ? '🌾'
      : '🌿';
  const field = garden.fieldLevel !== undefined ? gardenFieldSpec(garden.fieldLevel) : null;
  const tabsHtml = field ? `
    <div class="garden-plot-tabs garden-field-tabs" role="group" aria-label="Pilih petak kebun">
      <select id="garden-field-select" aria-label="Pilih petak" class="garden-plot-tab">
        ${plotIndex<0||plotIndex>=field.count?'<option selected disabled>Pilih petak</option>':''}
        ${plotTabs.filter(t=>t.index<field.count).map(t=>`<option value="${t.index}" ${t.index===plotIndex?'selected':''}>${t.icon} Petak #${t.num}</option>`).join('')}
      </select>
      ${field.level<5?`<button class="garden-plot-tab" data-garden-tab="${field.count}">Perluas</button>`:''}
      <button class="garden-plot-tab garden-plot-tab-expansion" data-garden-tab="${GARDEN_EXPANSION_TAB}">${expansionTabIcon} Lahan</button>
    </div>
    <div style="font-size:12px;color:#496342;font-weight:700;">${field.name} · ${field.count}/${GARDEN_FIELD_MAX} petak</div>` : `
    <div class="garden-plot-tabs" role="tablist" aria-label="Pilih bedeng kebun & lahan">
      ${plotTabs
        .map(
          (t) => `<button type="button" class="garden-plot-tab${!isExpansionTab && t.index === plotIndex ? ' active' : ''}" data-garden-tab="${t.index}" aria-selected="${!isExpansionTab && t.index === plotIndex ? 'true' : 'false'}">${t.icon} #${t.num}</button>`
        )
        .join('')}
      <button type="button" class="garden-plot-tab garden-plot-tab-expansion${isExpansionTab ? ' active' : ''}" data-garden-tab="${GARDEN_EXPANSION_TAB}" aria-selected="${isExpansionTab ? 'true' : 'false'}">${expansionTabIcon} Lahan</button>
    </div>
  `;
  const stickyFooterHtml = isExpansionTab
    ? ''
    : `
    <div class="garden-sticky-footer">
      <button type="button" id="btn-garden-water-all" class="btn-secondary" ${waterableCount === 0 || (field && field.level<2) ? 'disabled' : ''}>
        💧 Siram Semua${field && field.level<2 ? ' · Tahap 2' : waterableCount > 0 ? ` (${waterableCount})` : ''}
      </button>
      <button type="button" id="btn-garden-harvest-all" class="btn-primary" ${readyCount === 0 || (field && field.level<3) ? 'disabled' : ''}>
        🧺 Panen Semua ke Tas${field && field.level<3 ? ' · Tahap 3' : readyCount > 0 ? ` (${readyCount})` : ''}
      </button>
    </div>
  `;
  const statusRowHtml = isExpansionTab
    ? `
        <div style="font-size:12px;color:#57534e;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span>Saldo: <b>${formatRupiah(st.money)}</b></span>
          <span>🎒 Tas: <b>${bag.used}/${bag.capacity}</b></span>
        </div>`
    : `
        <div style="font-size:12px;color:#57534e;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span>Saldo: <b>${formatRupiah(st.money)}</b></span>
          <span>💧 Air <b>${gardenWater(garden)}/${CAN_CAPACITY}</b></span>
          <span>🎒 Tas: <b>${bag.used}/${bag.capacity}</b> · Panen: <b>${garden.totalHarvested}×</b></span>
        </div>`;

  host.openModal(
    isExpansionTab ? 'Lahan' : `Kebun Juragan · ${field?'Petak':'Bedeng'} #${plotNum}`,
    `
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${tabsHtml}
        ${statusRowHtml}
        ${field ? bodyHtml.replaceAll('Bedeng','Petak').replaceAll('bedeng','petak') : bodyHtml}
        ${stickyFooterHtml}
      </div>
    `
  );

  document.getElementById('garden-field-select')?.addEventListener('change', event => {
    const select = event.currentTarget;
    if (select instanceof HTMLSelectElement) openLeftLotGardenModal(host, Number(select.value));
  });
  document.getElementById('btn-garden-hoe')?.addEventListener('click', () => {
    const res = hoeGardenPlot(st, plotIndex);
    if (!res.ok) { host.toast(res.reason ?? 'Gagal mencangkul.', 'warn'); return; }
    sfx.playPlace(); host.syncGardenVisuals(); host.playGardenAnim?.('hoe',plotIndex); host.syncAndSave();
    openLeftLotGardenModal(host, plotIndex);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-garden-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rawTab = btn.dataset.gardenTab;
      const nextTab: GardenModalTab =
        rawTab === GARDEN_EXPANSION_TAB ? GARDEN_EXPANSION_TAB : Number(rawTab);
      if (nextTab === GARDEN_EXPANSION_TAB) {
        if (isExpansionTab) return;
      } else if (!isExpansionTab && nextTab === plotIndex) {
        return;
      }
      sfx.playClick();
      openLeftLotGardenModal(host, nextTab);
    });
  });

  if (isExpansionTab) {
    bindLeftLotExpansionPanelEvents(host, MAIN_EXPANSION_PLOT_ID, () =>
      openLeftLotGardenModal(host, GARDEN_EXPANSION_TAB)
    );
  }

  document.getElementById('btn-garden-water-all')?.addEventListener('click', () => {
    const res = waterAllGardenPlots(st);
    if (res.wateredIndices.length === 0) {
      sfx.playAlert();
      host.toast(gardenWater(garden) ? 'Semua petak aktif sudah disiram hari ini!' : EMPTY_CAN_HINT, 'warn');
      return;
    }
    sfx.playWaterPlant();
    host.syncGardenVisuals();
    for (const idx of res.wateredIndices) {
      host.playGardenAnim?.('water', idx, 0x38bdf8);
    }
    host.syncAndSave();
    const count = res.wateredIndices.length;
    host.toast(`💧 ${count} petak disiram. ${count < waterableCount ? EMPTY_CAN_HINT : ''}`);
    openLeftLotGardenModal(host, plotIndex);
  });

  document.getElementById('btn-garden-harvest-all')?.addEventListener('click', () => {
    const crops = garden.plots.map(p => p.crop);
    const res = harvestAllGardenPlotsToBag(st);
    if (res.harvestedIndices.length === 0) {
      sfx.playAlert();
      host.toast(
        res.stoppedByFullBag
          ? 'Tas sudah penuh! Setor hasil panen ke Kotak Kirim dulu.'
          : 'Belum ada bedeng yang siap dipanen.',
        'warn'
      );
      return;
    }
    sfx.playHarvestPop();
    playActionJuice({ text: `🎒 +${res.harvestedIndices.length} Panen Kebun`, tone: 'harvest' });
    host.syncGardenVisuals();
    for (const idx of res.harvestedIndices) {
      host.playGardenAnim?.('harvest', idx, 0x4ade80, crops[idx] ?? undefined);
    }
    host.syncAndSave();
    host.refreshPhone();
    const afterBag = getBagStatus(st);
    const goldNote = res.goldCount > 0 ? ` (${res.goldCount}× ★ Emas!)` : '';
    const fullTail = res.stoppedByFullBag ? ' Tas penuh — sisa bedeng belum terpanen.' : '';
    host.toast(
      `🧺 ${res.harvestedIndices.length} bedeng dipanen ke Tas (${afterBag.used}/${afterBag.capacity})${goldNote}!${fullTail}`,
      res.stoppedByFullBag ? 'warn' : 'ok'
    );
    openLeftLotGardenModal(host, plotIndex);
  });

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
    host.toast(garden.fieldLevel !== undefined ? `Kebun kini memiliki ${gardenFieldSpec(garden.fieldLevel).count} petak!` : `Bedeng #${plotNum} terbuka! Siap ditanami sayur.`);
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
    host.toast(`💧 ${field?'Petak':'Bedeng'} #${plotNum} disiram segar!`);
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

  document.getElementById('btn-garden-harvest-bag')?.addEventListener('click', () => {
    const res = harvestGardenPlot(st, plotIndex, 'bag');
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Gagal memanen ke Tas.', 'warn');
      return;
    }
    sfx.playHarvestPop();
    playActionJuice({ text: `🎒 +Panen ${res.crop?.name ?? 'Sayur'}`, tone: 'harvest' });
    host.syncGardenVisuals();
    host.playGardenAnim?.('harvest', plotIndex, cropAnimColorHex(res.crop?.id), res.crop?.id);
    host.syncAndSave();
    host.refreshPhone();
    const afterBag = getBagStatus(st);
    const goldTag = res.isGold ? ' ★ Kualitas Emas (1,5× harga)!' : '';
    host.toast(
      `🎒 Panen ${res.crop?.name ?? 'sayur'}${goldTag} masuk Tas (${afterBag.used}/${afterBag.capacity})! Setor ke Kotak Kirim untuk cair besok pagi.`
    );
    host.closeModal();
  });
}
