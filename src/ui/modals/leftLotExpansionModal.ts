// Modal ringkas Ekspansi Petak "TANAH DIJUAL" Lahan Kiri (Opsi C: Hybrid 2+2 Bertahap):
// menampilkan syarat/harga beli saat terkunci, serta status panen, bonus Rumah Kaca salju,
// & olahan 2x nilai jual (Selai Buah / Ikan Asap) ke Kotak Kirim saat sudah dibuka.

import type { GameState, LeftLotExpansionPlotId } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { sfx } from '../../audio/index.ts';
import { getBagStatus } from '../../game/sideZone/bagRules.ts';
import {
  ARTISAN_PRODUCTS,
  EXPANSION_LAND_MAX_LEVEL,
  EXPANSION_PLOT_SPECS,
  EXPANSION_SALE_OPEN,
  MAX_READY_BATCHES_PER_PLOT,
  canUnlockExpansionPlot,
  canUpgradeExpansionLand,
  ensureLeftLotExpansion,
  getExpansionHarvestUnitPrice,
  getExpansionLandLevel,
  getExpansionLandLevelSpec,
  harvestExpansionPlot,
  isValidExpansionPlotId,
  processArtisanBatchToBag,
  processBagItemToArtisan,
  unlockExpansionPlot,
  upgradeExpansionLand,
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
      if (!EXPANSION_SALE_OPEN && !st.testMode) {
        const html = `
          <div style="display:flex;flex-direction:column;gap:8px;">
            <div style="padding:9px 10px;border-radius:10px;background:#fef3c7;border:1px solid #f59e0b;font-size:12px;color:#78350f;">
              <b>🪧 TANAH DIJUAL — Lahan Ekspansi</b>
              <div style="margin-top:3px;">${spec.description}</div>
            </div>
            <div style="padding:8px 10px;border-radius:10px;background:#f8fafc;border:1px solid #cbd5e1;font-size:11.5px;color:#334155;">
              🔒 Lahan ini <b>belum dibuka untuk dijual</b>. Masih disiapkan untuk pembaruan berikutnya — tunggu yaaaa!
              <div style="margin-top:3px;">Nanti lahan bisa <b>diperluas ke belakang</b> bertahap sampai Lv.${EXPANSION_LAND_MAX_LEVEL} biar makin luas.</div>
            </div>
            <button id="exp-close-btn" class="btn-secondary" style="width:100%;">Oke, Siap!</button>
          </div>
        `;
        host.openModal('🪧 Tanah Dijual — Lahan Ekspansi', html);
        document.getElementById('exp-close-btn')?.addEventListener('click', () => host.closeModal());
        return;
      }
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
        sfx.playPlace();
        host.playExpansionAnim?.('plant', plotId, 0xfde68a);
        host.toast(`🎉 ${spec.name} resmi terbuka! Hasil akan siap panen besok/lusa.`, 'ok');
        host.syncExpansionVisuals();
        host.syncAndSave();
        host.refreshPhone();
        render();
      });
      return;
    }

    const ready = plot.readyBatches;
    const bag = getBagStatus(st);
    const isGreenhouse = plotId === 'greenhouse';
    const isSmokehouse = plotId === 'fish_smokehouse';
    const isMainLand = plotId === 'extra_veggie';
    const landLevel = getExpansionLandLevel(plot);
    const landLevelSpec = getExpansionLandLevelSpec(landLevel);
    const nextLandSpec =
      landLevel < EXPANSION_LAND_MAX_LEVEL ? getExpansionLandLevelSpec(landLevel + 1) : null;
    const landUpgradeCheck = isMainLand && nextLandSpec ? canUpgradeExpansionLand(st) : null;
    const landUpgradeHtml = isMainLand
      ? nextLandSpec && landUpgradeCheck
        ? `<div style="padding:8px 10px;border-radius:10px;background:#eff6ff;border:1px solid #93c5fd;font-size:11.5px;color:#1e3a8a;display:flex;flex-direction:column;gap:6px;">
            <b>📐 Luas Lahan ${landLevel}/${EXPANSION_LAND_MAX_LEVEL} — ${landLevelSpec.name}</b>
            <div>Kedalaman ${landLevelSpec.depthMeters} m ke belakang · ${landLevelSpec.bedRows} bedeng · hasil panen ×${landLevelSpec.yieldMultiplier}.</div>
            <div>Perluas ke belakang → <b>${nextLandSpec.name}</b>: ${nextLandSpec.depthMeters} m · ${nextLandSpec.bedRows} bedeng · hasil panen ×${nextLandSpec.yieldMultiplier}.</div>
            <button id="exp-land-upgrade-btn" class="btn-primary" style="font-size:11.5px;padding:6px 8px;" ${landUpgradeCheck.ok ? '' : 'disabled'}>
              ⬆️ Lebarkan ke Belakang (${st.testMode ? 'Gratis (Mode Tes)' : formatRp(nextLandSpec.upgradeCost)})
            </button>
            ${
              !landUpgradeCheck.ok && landUpgradeCheck.reason
                ? `<div style="color:#b91c1c;font-weight:700;">🔒 ${landUpgradeCheck.reason}</div>`
                : ''
            }
          </div>`
        : `<div style="padding:8px 10px;border-radius:10px;background:#f0fdf4;border:1px solid #86efac;font-size:11.5px;color:#166534;">
            🏆 <b>Lahan sudah paling luas (Lv.${landLevel}/${EXPANSION_LAND_MAX_LEVEL} — ${landLevelSpec.name})</b>
            · ${landLevelSpec.depthMeters} m ke belakang · ${landLevelSpec.bedRows} bedeng · hasil panen ×${landLevelSpec.yieldMultiplier}.
          </div>`
      : '';
    const hasFruitReady = exp.plots.fruit_orchard.unlocked && exp.plots.fruit_orchard.readyBatches > 0;
    const weatherBadge = isGreenhouse
      ? `<span style="color:#15803d;font-weight:700;">❄️ Rumah Kaca aktif — tetap tumbuh cepat tiap hari meski musim salju!</span>`
      : isSnow && !isSmokehouse
        ? `<span style="color:#0369a1;">❄️ Musim salju memperlambat tumbuh 50% di luar ruangan.</span>`
        : `<span style="color:#475569;">Siklus panen: tiap ${spec.daysPerBatch} hari · Total panen: ${plot.totalHarvested}×</span>`;

    // Sisa panen save lama (petak yang dulu terpisah) tetap bisa diambil lewat lahan tunggal ini.
    const legacyIds: LeftLotExpansionPlotId[] =
      plotId === 'extra_veggie'
        ? ['fruit_orchard', 'greenhouse']
        : plotId === 'greenhouse'
          ? ['fish_smokehouse']
          : [];
    const legacyClaimHtml = legacyIds
      .filter((id) => exp.plots[id].readyBatches > 0)
      .map((id) => {
        const legacyReady = exp.plots[id].readyBatches;
        return `<div style="padding:7px 9px;border-radius:9px;background:#ecfdf5;border:1px solid #6ee7b7;font-size:11.5px;color:#065f46;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span>Sisa panen save lama (${EXPANSION_PLOT_SPECS[id].emoji} ${legacyReady} batch) siap diambil:</span>
            <button class="btn-secondary" data-exp-legacy="${id}" style="font-size:11px;padding:5px 8px;" ${bag.isFull ? 'disabled' : ''}>🎒 Ambil ke Tas</button>
          </div>`;
      })
      .join('');

    const fullNote = bag.isFull
      ? `<div style="padding:7px 9px;border-radius:9px;background:#fef2f2;border:1px solid #fca5a5;font-size:11.5px;color:#b91c1c;">
          Tas penuh (${bag.used}/${bag.capacity})! Setor dulu ke Kotak Kirim atau upgrade Tas.
        </div>`
      : '';

    // Meja Olahan ikut tampil di lahan utama bila save lama sudah membuka Rumah Kaca.
    const hasArtisanTable =
      isGreenhouse || isSmokehouse || (plotId === 'extra_veggie' && exp.plots.greenhouse.unlocked);
    const artisanHtml = hasArtisanTable
      ? `
        <div style="padding:8px 10px;border-radius:10px;background:#fff7ed;border:1px solid #fdba74;font-size:11.5px;color:#9a3412;display:flex;flex-direction:column;gap:6px;">
          <b>🔥 Meja Olahan 2× Nilai Jual (Olah dari Tas → Setor ke Kotak Kirim)</b>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button id="exp-bag-artisan-fish" class="btn-primary" style="flex:1;font-size:11.5px;padding:6px 8px;">
              🔥 Olah Ikan di Tas → Ikan Asap (${formatRp(ARTISAN_PRODUCTS.ikan_asap.shippedPrice)})
            </button>
            <button id="exp-bag-artisan-jam" class="btn-secondary" style="flex:1;font-size:11.5px;padding:6px 8px;">
              🍓 Olah Panen di Tas → Selai Buah (${formatRp(ARTISAN_PRODUCTS.selai_buah.shippedPrice)})
            </button>
          </div>
          ${
            isSmokehouse
              ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button id="exp-artisan-fish" class="btn-secondary" style="flex:1;font-size:11px;padding:5px 7px;" ${ready > 0 ? '' : 'disabled'}>
                    🔥 Olah Batch Tambak
                  </button>
                  <button id="exp-artisan-jam" class="btn-secondary" style="flex:1;font-size:11px;padding:5px 7px;" ${hasFruitReady ? '' : 'disabled'}>
                    🍓 Olah Batch Kebun Buah
                  </button>
                </div>`
              : ''
          }
        </div>
      `
        : '';

    const html = `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="padding:8px 10px;border-radius:10px;background:#f0fdf4;border:1px solid #86efac;font-size:12px;">
          <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;">
            <span><b>${spec.emoji} ${spec.name}</b> · Siap panen: <b>${ready}/${MAX_READY_BATCHES_PER_PLOT} batch</b></span>
            <span>🎒 Tas: <b>${bag.used}/${bag.capacity}</b></span>
          </div>
          <div style="font-size:11px;margin-top:3px;">${weatherBadge}</div>
        </div>
        ${fullNote}
        ${legacyClaimHtml}
        ${landUpgradeHtml}
        ${artisanHtml}
        <button id="exp-bag-btn" class="btn-primary" style="width:100%;font-size:12px;" ${ready > 0 ? '' : 'disabled'}>
          🎒 Panen ke Tas (${ready} batch · est. Kotak Kirim ${formatRp(getExpansionHarvestUnitPrice(st, plotId) * Math.max(1, ready))})
        </button>
        <div style="font-size:11px;color:#64748b;">
          Hasil panen masuk ke Tas dulu — setor sendiri ke <b>Kotak Kirim</b> untuk cair besok pagi + bonus Bang Ucok!
        </div>
        <button id="exp-close-btn" class="btn-secondary" style="width:100%;">Tutup</button>
      </div>
    `;

    host.openModal(`${spec.emoji} ${spec.name}`, html);
    document.getElementById('exp-close-btn')?.addEventListener('click', () => host.closeModal());

    document.getElementById('exp-land-upgrade-btn')?.addEventListener('click', () => {
      const cur = host.currentState();
      const res = upgradeExpansionLand(cur);
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Belum bisa memperluas lahan.', 'warn');
        render();
        return;
      }
      const newLevel = res.newLevel ?? 1;
      const newSpec = getExpansionLandLevelSpec(newLevel);
      if ((res.costPaid ?? 0) > 0) {
        host.logBankTx(`Perluas Lahan: ${spec.name} Lv.${newLevel}`, -(res.costPaid ?? 0), 'belanja');
      }
      sfx.playCash();
      sfx.playPlace();
      host.playExpansionAnim?.('plant', plotId, 0x86efac);
      host.toast(
        `⬆️ Lahan diperluas ke belakang! Sekarang ${newSpec.name} (Lv.${newLevel}/${EXPANSION_LAND_MAX_LEVEL}) — ${newSpec.depthMeters} m · ${newSpec.bedRows} bedeng · hasil ×${newSpec.yieldMultiplier}.`,
        'ok'
      );
      host.syncExpansionVisuals();
      host.syncAndSave();
      host.refreshPhone();
      render();
    });

    document.getElementById('exp-bag-btn')?.addEventListener('click', () => {
      const cur = host.currentState();
      const res = harvestExpansionPlot(cur, plotId, 'bag');
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Belum siap panen.', 'warn');
        return;
      }
      sfx.playHarvestPop();
      const afterBag = getBagStatus(cur);
      const remNote =
        (res.remainingBatches ?? 0) > 0
          ? ` (${res.remainingBatches} batch masih tersisa di petak karena Tas penuh)`
          : '';
      host.toast(
        `🎒 ${res.batchesHarvested} batch masuk Tas (${afterBag.used}/${afterBag.capacity})!${remNote}`,
        'ok'
      );
      host.syncExpansionVisuals();
      host.playExpansionAnim?.('harvest', plotId, plotId === 'fruit_orchard' ? 0xf97316 : 0x4ade80);
      host.syncAndSave();
      host.refreshPhone();
      host.closeModal();
    });

    document.querySelectorAll<HTMLButtonElement>('[data-exp-legacy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const legacyId = btn.dataset.expLegacy;
        if (!isValidExpansionPlotId(legacyId)) return;
        const cur = host.currentState();
        const res = harvestExpansionPlot(cur, legacyId, 'bag');
        if (!res.ok) {
          sfx.playAlert();
          host.toast(res.reason ?? 'Gagal mengambil sisa panen save lama.', 'warn');
          return;
        }
        sfx.playHarvestPop();
        host.toast(
          `🎒 ${res.batchesHarvested} batch sisa panen save lama masuk Tas! Setor ke Kotak Kirim Kebun & Danau.`,
          'ok'
        );
        host.syncExpansionVisuals();
        host.syncAndSave();
        render();
      });
    });

    document.getElementById('exp-bag-artisan-fish')?.addEventListener('click', () => {
      const cur = host.currentState();
      const res = processBagItemToArtisan(cur, 'ikan_asap');
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Belum ada ikan di Tas untuk diasap.', 'warn');
        return;
      }
      sfx.playHarvestPop();
      host.toast(
        `🔥 1× ${res.consumedLabel ?? 'Ikan'} diolah jadi Ikan Asap 2× (${formatRp(ARTISAN_PRODUCTS.ikan_asap.shippedPrice)})! Setor ke Kotak Kirim Kebun & Danau.`,
        'ok'
      );
      host.syncExpansionVisuals();
      host.syncAndSave();
      render();
    });

    document.getElementById('exp-bag-artisan-jam')?.addEventListener('click', () => {
      const cur = host.currentState();
      const res = processBagItemToArtisan(cur, 'selai_buah');
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Belum ada hasil panen di Tas untuk dibuat Selai Buah.', 'warn');
        return;
      }
      sfx.playHarvestPop();
      host.toast(
        `🍓 1× ${res.consumedLabel ?? 'Hasil Panen'} diolah jadi Selai Buah 2× (${formatRp(ARTISAN_PRODUCTS.selai_buah.shippedPrice)})! Setor ke Kotak Kirim Kebun & Danau.`,
        'ok'
      );
      host.syncExpansionVisuals();
      host.syncAndSave();
      render();
    });

    document.getElementById('exp-artisan-fish')?.addEventListener('click', () => {
      const cur = host.currentState();
      const res = processArtisanBatchToBag(cur, 'ikan_asap');
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Belum ada ikan tambak siap olah.', 'warn');
        return;
      }
      sfx.playHarvestPop();
      const afterBag = getBagStatus(cur);
      host.toast(
        `🔥 ${res.batchesHarvested} Ikan Asap 2× masuk Tas (${afterBag.used}/${afterBag.capacity})! Setor ke Kotak Kirim.`,
        'ok'
      );
      host.syncExpansionVisuals();
      host.syncAndSave();
      render();
    });

    document.getElementById('exp-artisan-jam')?.addEventListener('click', () => {
      const cur = host.currentState();
      const res = processArtisanBatchToBag(cur, 'selai_buah');
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Belum ada buah siap olah di Kebun Buah.', 'warn');
        return;
      }
      sfx.playHarvestPop();
      const afterBag = getBagStatus(cur);
      host.toast(
        `🍓 ${res.batchesHarvested} Selai Buah 2× masuk Tas (${afterBag.used}/${afterBag.capacity})! Setor ke Kotak Kirim.`,
        'ok'
      );
      host.syncExpansionVisuals();
      host.syncAndSave();
      render();
    });
  };

  render();
}
