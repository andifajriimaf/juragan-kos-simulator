// Modal ringkas Ekspansi Petak "TANAH DIJUAL" Lahan Kiri (Opsi C: Hybrid 2+2 Bertahap):
// menampilkan syarat/harga beli saat terkunci, serta status panen, bonus Rumah Kaca salju,
// & olahan 2x nilai jual (Selai Buah / Ikan Asap) ke Kotak Kirim saat sudah dibuka.

import type { GameState, LeftLotExpansionPlotId } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { sfx } from '../../audio/index.ts';
import {
  ARTISAN_PRODUCTS,
  canUnlockExpansionPlot,
  ensureLeftLotExpansion,
  EXPANSION_PLOT_SPECS,
  harvestExpansionPlot,
  MAX_READY_BATCHES_PER_PLOT,
  processArtisanBatchToShippingBin,
  unlockExpansionPlot,
} from '../../game/sideZone/leftLotExpansionRules.ts';

export interface LeftLotExpansionModalHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  logBankTx(title: string, amount: number, category: 'belanja' | 'usaha'): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
  syncExpansionVisuals(): void;
  syncShippingBinVisuals(): void;
  playExpansionAnim?(kind: 'plant' | 'water' | 'harvest', plotId: LeftLotExpansionPlotId, colorHex?: number): void;
  syncAndSave(): void;
  refreshPhone(): void;
}

export function openLeftLotExpansionModal(
  host: LeftLotExpansionModalHost,
  plotId: LeftLotExpansionPlotId
): void {
  const render = () => {
    const st = host.currentState();
    const exp = ensureLeftLotExpansion(st);
    const spec = EXPANSION_PLOT_SPECS[plotId];
    const plot = exp.plots[plotId];
    const isSnow = st.weather === 'snow';

    if (!plot.unlocked) {
      const check = canUnlockExpansionPlot(st, plotId);
      const gardenPlots = st.leftLotGarden?.plots ?? [];
      const unlockedGardenCount = gardenPlots.filter((p) => p.unlocked).length;
      const gardenOk = unlockedGardenCount >= spec.requiredInitialGardenPlots;
      const reqPlotSpec = spec.requiredPlotId ? EXPANSION_PLOT_SPECS[spec.requiredPlotId] : null;
      const reqPlotOk = !spec.requiredPlotId || exp.plots[spec.requiredPlotId].unlocked;
      const ratingOk = spec.minRating <= 0 || st.rating >= spec.minRating;
      const moneyOk = Boolean(st.testMode) || st.money >= spec.price;

      const reqItems: string[] = [
        `${gardenOk ? '✅' : '❌'} Buka ${spec.requiredInitialGardenPlots} bedeng Kebun KosKita awal (${unlockedGardenCount}/${spec.requiredInitialGardenPlots})`,
      ];
      if (reqPlotSpec) {
        reqItems.push(`${reqPlotOk ? '✅' : '❌'} Beli ${reqPlotSpec.name} terlebih dulu`);
      }
      if (spec.minRating > 0) {
        reqItems.push(
          `${ratingOk ? '✅' : '❌'} Rating kos minimal ${spec.minRating.toFixed(1)}★ (sekarang ${st.rating.toFixed(1)}★)`
        );
      }
      reqItems.push(
        `${moneyOk ? '✅' : '❌'} Saldo ${st.testMode ? 'Gratis (Mode Tes)' : formatRp(spec.price)} (sekarang ${formatRp(st.money)})`
      );

      const buyBtnStyle = check.ok
        ? 'flex:1;'
        : 'flex:1;opacity:0.55;cursor:not-allowed;background:#94a3b8;color:#f8fafc;border-color:#94a3b8;';

      const html = `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div style="padding:9px 10px;border-radius:10px;background:#fef3c7;border:1px solid #f59e0b;font-size:12px;color:#78350f;">
            <b>🪧 TANAH DIJUAL — ${spec.tier === 'mid' ? 'Petak Kiri (Mid-Game)' : 'Petak Seberang (Late-Game Sultan)'}</b>
            <div style="margin-top:3px;">${spec.description}</div>
          </div>
          <div style="padding:8px 10px;border-radius:10px;background:#f8fafc;border:1px solid #cbd5e1;font-size:11.5px;color:#334155;">
            <div style="font-weight:700;margin-bottom:4px;">Syarat Pembelian Lahan:</div>
            <div style="display:flex;flex-direction:column;gap:2px;">${reqItems.map((line) => `<div>${line}</div>`).join('')}</div>
            ${
              !check.ok
                ? `<div style="margin-top:6px;padding:6px 8px;border-radius:8px;background:#fef2f2;border:1px solid #fca5a5;color:#b91c1c;font-weight:700;">🔒 ${check.reason}</div>`
                : ''
            }
          </div>
          <div style="display:flex;gap:8px;">
            <button id="exp-buy-btn" class="btn-primary" style="${buyBtnStyle}" ${check.ok ? '' : 'disabled'}>
              ${check.ok ? `${spec.emoji} Beli Lahan (${st.testMode ? 'Gratis' : formatRp(spec.price)})` : '🔒 Belum Memenuhi Syarat'}
            </button>
            <button id="exp-close-btn" class="btn-secondary">Tutup</button>
          </div>
        </div>
      `;

      host.openModal(`🪧 ${spec.name}`, html);
      if (!check.ok && check.reason) {
        host.toast(`🔒 ${spec.name}: ${check.reason}`, 'warn');
      }
      document.getElementById('exp-close-btn')?.addEventListener('click', () => host.closeModal());
      document.getElementById('exp-buy-btn')?.addEventListener('click', () => {
        const res = unlockExpansionPlot(host.currentState(), plotId);
        if (!res.ok) {
          sfx.playAlert();
          host.toast(res.reason ?? 'Belum bisa membeli petak ini.', 'warn');
          return;
        }
        if (res.costPaid && res.costPaid > 0) {
          host.logBankTx(`Beli Lahan: ${spec.name}`, -res.costPaid, 'belanja');
        }
        sfx.playCash();
        host.toast(`🎉 ${spec.name} resmi terbuka! Hasil akan siap panen besok/lusa.`, 'ok');
        host.syncExpansionVisuals();
        host.syncAndSave();
        host.refreshPhone();
        render();
      });
      return;
    }

    const ready = plot.readyBatches;
    const isGreenhouse = plotId === 'greenhouse';
    const isSmokehouse = plotId === 'fish_smokehouse';
    const hasFruitReady = exp.plots.fruit_orchard.unlocked && exp.plots.fruit_orchard.readyBatches > 0;
    const weatherBadge = isGreenhouse
      ? `<span style="color:#15803d;font-weight:700;">❄️ Rumah Kaca aktif — tetap tumbuh cepat tiap hari meski musim salju!</span>`
      : isSnow && !isSmokehouse
        ? `<span style="color:#0369a1;">❄️ Musim salju memperlambat tumbuh 50% di luar ruangan.</span>`
        : `<span style="color:#475569;">Siklus panen: tiap ${spec.daysPerBatch} hari · Total panen: ${plot.totalHarvested}×</span>`;

    const artisanHtml = isSmokehouse
      ? `
        <div style="padding:8px 10px;border-radius:10px;background:#fff7ed;border:1px solid #fdba74;font-size:11.5px;color:#9a3412;display:flex;flex-direction:column;gap:6px;">
          <b>🔥 Gubuk Olahan 2× (Langsung Masuk Kotak Kirim)</b>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button id="exp-artisan-fish" class="btn-primary" style="flex:1;font-size:11.5px;padding:6px 8px;" ${ready > 0 ? '' : 'disabled'}>
              🔥 Olah Ikan Asap (${formatRp(ARTISAN_PRODUCTS.ikan_asap.shippedPrice)}/batch)
            </button>
            <button id="exp-artisan-jam" class="btn-secondary" style="flex:1;font-size:11.5px;padding:6px 8px;" ${hasFruitReady ? '' : 'disabled'}>
              🍓 Olah Selai Buah (${formatRp(ARTISAN_PRODUCTS.selai_buah.shippedPrice)}/batch)
            </button>
          </div>
        </div>
      `
      : '';

    const html = `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="padding:8px 10px;border-radius:10px;background:#f0fdf4;border:1px solid #86efac;font-size:12px;">
          <div><b>${spec.emoji} ${spec.name}</b> · Siap panen: <b>${ready}/${MAX_READY_BATCHES_PER_PLOT} batch</b></div>
          <div style="font-size:11px;margin-top:3px;">${weatherBadge}</div>
        </div>
        ${artisanHtml}
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button id="exp-ship-btn" class="btn-primary" style="flex:1;font-size:12px;" ${ready > 0 ? '' : 'disabled'}>
            📦 Masuk Kotak Kirim (${formatRp(spec.baseHarvestPrice * (isSmokehouse ? 2 : 1) * Math.max(1, ready))})
          </button>
          <button id="exp-warung-btn" class="btn-secondary" style="flex:1;font-size:12px;" ${ready > 0 ? '' : 'disabled'}>
            🍛 Stok Warung (+${spec.warungPortions * Math.max(1, ready)} porsi)
          </button>
        </div>
        <button id="exp-close-btn" class="btn-secondary" style="width:100%;">Tutup</button>
      </div>
    `;

    host.openModal(`${spec.emoji} ${spec.name}`, html);
    document.getElementById('exp-close-btn')?.addEventListener('click', () => host.closeModal());

    document.getElementById('exp-ship-btn')?.addEventListener('click', () => {
      const res = harvestExpansionPlot(host.currentState(), plotId, 'shipping_bin');
      if (!res.ok) {
        host.toast(res.reason ?? 'Belum siap panen.', 'warn');
        return;
      }
      sfx.playShippingBox();
      host.toast(
        `${res.batchesHarvested} batch masuk Kotak Kirim (${formatRp(res.shippedValue ?? 0)} + bonus Bang Ucok)!`,
        'ok'
      );
      host.syncExpansionVisuals();
      host.syncShippingBinVisuals();
      host.playExpansionAnim?.('harvest', plotId, plotId === 'fruit_orchard' ? 0xf97316 : 0x4ade80);
      host.syncAndSave();
      host.closeModal();
    });

    document.getElementById('exp-warung-btn')?.addEventListener('click', () => {
      const res = harvestExpansionPlot(host.currentState(), plotId, 'warung_stock');
      if (!res.ok) {
        host.toast(res.reason ?? 'Belum siap panen.', 'warn');
        return;
      }
      sfx.playPlace();
      host.toast(`+${res.warungPortionsAdded ?? 0} porsi masuk stok Warung Pecel!`, 'ok');
      host.syncExpansionVisuals();
      host.playExpansionAnim?.('harvest', plotId, plotId === 'fruit_orchard' ? 0xef4444 : 0x22c55e);
      host.syncAndSave();
      host.closeModal();
    });

    document.getElementById('exp-artisan-fish')?.addEventListener('click', () => {
      const res = processArtisanBatchToShippingBin(host.currentState(), 'ikan_asap');
      if (!res.ok) {
        host.toast(res.reason ?? 'Belum ada ikan tambak siap olah.', 'warn');
        return;
      }
      sfx.playShippingBox();
      host.toast(`🔥 Ikan Asap 2× (${formatRp(res.shippedValue ?? 0)}) masuk Kotak Kirim!`, 'ok');
      host.syncExpansionVisuals();
      host.syncShippingBinVisuals();
      host.syncAndSave();
      render();
    });

    document.getElementById('exp-artisan-jam')?.addEventListener('click', () => {
      const res = processArtisanBatchToShippingBin(host.currentState(), 'selai_buah');
      if (!res.ok) {
        host.toast(res.reason ?? 'Belum ada buah siap olah di Kebun Buah.', 'warn');
        return;
      }
      sfx.playShippingBox();
      host.toast(`🍓 Selai Buah 2× (${formatRp(res.shippedValue ?? 0)}) masuk Kotak Kirim!`, 'ok');
      host.syncExpansionVisuals();
      host.syncShippingBinVisuals();
      host.syncAndSave();
      render();
    });
  };

  render();
}
