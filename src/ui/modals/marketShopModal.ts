// Modal Toko Pasar Kampung RT 04:
// 1. Kios Bibit & Tani RT 04 (beli stok bibit sayur & Pupuk Subur)
// 2. Toko Pancing & Tas RT 04 (beli Joran Pemula, Upgrade Joran Pro, & Upgrade Tas 10 -> 20 -> 35)

import type {
  FishingBaitId,
  FurnitureType,
  GameState,
  GardenCropId,
  GlobalUpgradeType,
  KosThemeId,
  MarketShopId,
  YardDecorId,
} from '../../types.ts';
import {
  EXTERIOR_PAINT_CATALOG,
  FURNITURE_CATALOG,
  GLOBAL_UPGRADES,
  KOS_THEME_CATALOG,
  YARD_DECOR_CATALOG,
  formatRp as formatRupiah,
} from '../../data/data.ts';
import { sfx } from '../../audio/index.ts';
import { playActionJuice } from '../hud/actionJuice.ts';
import { escapeHtml } from '../html.ts';
import {
  FERTILIZER_PRICE,
  GARDEN_CROP_LIST,
  buyFertilizerInMarket,
  buyGardenSeedsInMarket,
  getGardenFertilizerStock,
  getGardenSeedStock,
  isCropInSeason,
} from '../../game/sideZone/gardenRules.ts';
import { getDailyHotItem } from '../../game/sideZone/shippingBinRules.ts';
import {
  FISHING_BAITS,
  FISHING_BAIT_IDS,
  FISHING_ROD_PRO_PRICE,
  FISHING_ROD_STARTER_PRICE,
  buyFishingBaitInMarket,
  buyFishingRodInMarket,
  getFishingBaitStock,
  getFishingRodTier,
} from '../../game/sideZone/fishingRules.ts';
import { getBagStatus, upgradeBagInShop } from '../../game/sideZone/bagRules.ts';
import {
  canBuildBlockBFloor2,
  canBuildFloor2,
  canBuildLift,
  canBuyFasadMewah,
  canBuyRakSepatu,
  canBuyTamanMewah,
  canBuyWifiPro,
  canOpenBlockB,
  canUpgradeLaundryMewah,
  isHiddenUpgrade,
} from '../../game/progressionRules.ts';
import {
  DECOR_PLANT_LABELS,
  DECOR_PLANT_PRICES,
  applyMarketDailyPromoPrice,
  buyFurnitureInMarket,
  buyPlantInMarket,
  getDailyMarketPromo,
  getFurnitureMarketCategory,
  isMarketCategoryOnPromo,
  type MarketPromoCategoryId,
  getMarketKeeperDialogue,
} from '../../game/sideZone/marketRules.ts';
import {
  TOOL_UPGRADE_CATALOG,
  buyToolUpgrade,
  canBuyToolUpgrade,
  isToolUpgradeOwned,
} from '../../game/core/automationUpgrades.ts';
import {
  estimateGlobalUpgradePayback,
  formatPaybackCompact,
  FULL_OCCUPANCY_NOTE,
} from '../../game/economy/renovationPayback.ts';
import { getMarketShopStatus } from '../../game/sideZone/marketHours.ts';
import { openMarketShopClosedModal } from './marketShopClosedModal.ts';
import { type OwnerMarketShop } from '../../game/sideZone/ownerFurnitureMarket.ts';
import { renderMarketDestinationTabs, bindMarketDestinationTabs, openMarketOwnerFurnitureModal } from './marketOwnerFurnitureModal.ts';

export type MarketBankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

let marketAffordableOnly = false;

export function isMarketAffordableFilterOn(): boolean {
  return marketAffordableOnly;
}

export function setMarketAffordableFilter(on: boolean): void {
  marketAffordableOnly = Boolean(on);
}

export function renderMarketAffordableToggleHtml(active = marketAffordableOnly): string {
  return `
    <div class="mkt-filter-bar">
      <button
        type="button"
        class="mkt-filter-toggle${active ? ' active' : ''}"
        data-mkt-filter-affordable="1"
        aria-pressed="${active ? 'true' : 'false'}"
      >${active ? '✓ 💰 Bisa Dibeli' : '💰 Bisa Dibeli'}</button>
    </div>
  `;
}

function bindMarketAffordableToggle(reopen: () => void): void {
  document.querySelectorAll<HTMLButtonElement>('[data-mkt-filter-affordable]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.playClick();
      marketAffordableOnly = !marketAffordableOnly;
      reopen();
    });
  });
}

function renderEmptyAffordableNotice(): string {
  return `<div class="mkt-empty-filter">💰 Belum ada item yang bisa dibeli dengan saldo saat ini — ketuk <b>Bisa Dibeli</b> untuk menampilkan semua item.</div>`;
}

export interface MarketShopModalHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  logBankTx(title: string, amount: number, category: MarketBankTxCategory): void;
  syncAndSave(): void;
  refreshPhone(): void;
  buyGlobalUpgrade?: (id: GlobalUpgradeType) => void;
  buyExteriorPaint?: (paintId: NonNullable<GameState['exteriorPaint']>) => void;
  buyOrEquipKosTheme?: (themeId: KosThemeId) => void;
  buyYardDecor?: (decorId: YardDecorId) => void;
  openAdoptPetModal?: (kind: 'cat' | 'dog', price: number) => void;
}

export function openMarketSeedShopModal(host: MarketShopModalHost): void {
  const st = host.currentState();
  const stock = getGardenSeedStock(st);
  const fertStock = getGardenFertilizerStock(st);
  const hotItem = getDailyHotItem(st.day, st);
  const keeper = getMarketKeeperDialogue(st.day, st.weather, 'seed');

  const affordableOnly = marketAffordableOnly;
  const cropRowsList = GARDEN_CROP_LIST.map((crop) => {
    const owned = stock[crop.id];
    const inSeason = st.testMode || isCropInSeason(crop, st.day, st.weather);
    const unitPrice = st.testMode ? 0 : applyMarketDailyPromoPrice(crop.seedCost, st.day, 'seed');
    const bulkPrice = unitPrice * 5;
    const canBuy1 = inSeason && (st.testMode || st.money >= unitPrice);
    const canBuy5 = inSeason && (st.testMode || st.money >= bulkPrice);
    if (affordableOnly && !canBuy1) return '';
    const seasonBadge = crop.seasonLabel
      ? `<span style="margin-left:4px;padding:1px 6px;border-radius:999px;background:${inSeason ? '#fef3c7' : '#e2e8f0'};color:${inSeason ? '#92400e' : '#64748b'};font-size:10px;font-weight:700;">${crop.seasonLabel}${inSeason ? '' : ' · Tutup'}</span>`
      : '';
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:${inSeason ? '#f0fdf4' : '#f8fafc'};border:1px solid ${inSeason ? '#bbf7d0' : '#e2e8f0'};${inSeason ? '' : 'opacity:0.72;'}">
        <div style="min-width:0;">
          <div style="font-weight:800;font-size:13px;color:#14532d;display:flex;align-items:center;flex-wrap:wrap;gap:3px;">
            <span>${crop.emoji} Bibit ${crop.name}</span>
            <span style="padding:1px 7px;border-radius:999px;background:#dcfce7;color:#166534;font-size:11px;">Stok: ${owned}</span>
            ${seasonBadge}
          </div>
          <div style="font-size:11.5px;color:#4b5563;">
            Tumbuh ${crop.growDays} hari · Jual panen ${formatRupiah(crop.sellPrice)} · ${unitPrice === 0 ? 'Gratis (Mode Tes)' : `${formatRupiah(unitPrice)}/bibit`}
          </div>
        </div>
        <div style="display:flex;gap:5px;flex-shrink:0;">
          <button
            type="button"
            class="btn-primary market-buy-seed"
            data-crop="${crop.id}"
            data-qty="1"
            ${canBuy1 ? '' : 'disabled'}
            style="padding:6px 9px;font-size:11.5px;${canBuy1 ? '' : 'opacity:0.5;cursor:not-allowed;'}"
          >+1</button>
          <button
            type="button"
            class="btn-secondary market-buy-seed"
            data-crop="${crop.id}"
            data-qty="5"
            ${canBuy5 ? '' : 'disabled'}
            style="padding:6px 9px;font-size:11.5px;${canBuy5 ? '' : 'opacity:0.5;cursor:not-allowed;'}"
          >+5</button>
        </div>
      </div>
    `;
  }).filter(Boolean);
  const cropRows = cropRowsList.join('');

  const fertPrice = st.testMode ? 0 : applyMarketDailyPromoPrice(FERTILIZER_PRICE, st.day, 'seed');
  const canFert1 = st.testMode || st.money >= fertPrice;
  const canFert3 = st.testMode || st.money >= fertPrice * 3;
  const showFert = !affordableOnly || canFert1;
  const fertCardHtml = showFert
    ? `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:#fefce8;border:1px solid #fde68a;">
          <div style="min-width:0;">
            <div style="font-weight:800;font-size:13px;color:#854d0e;">
              🧪 Pupuk Subur (+1 Hari Tumbuh)
              <span style="margin-left:6px;padding:1px 7px;border-radius:999px;background:#fef08a;color:#713f12;font-size:11px;">Stok: ${fertStock}</span>
            </div>
            <div style="font-size:11.5px;color:#6b7280;">
              Mempercepat panen bedeng kebun secara instan · ${fertPrice === 0 ? 'Gratis (Mode Tes)' : `${formatRupiah(fertPrice)}/bungkus`}
            </div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0;">
            <button
              type="button"
              class="btn-primary market-buy-fert"
              data-qty="1"
              ${canFert1 ? '' : 'disabled'}
              style="padding:6px 9px;font-size:11.5px;${canFert1 ? '' : 'opacity:0.5;cursor:not-allowed;'}"
            >+1</button>
            <button
              type="button"
              class="btn-secondary market-buy-fert"
              data-qty="3"
              ${canFert3 ? '' : 'disabled'}
              style="padding:6px 9px;font-size:11.5px;${canFert3 ? '' : 'opacity:0.5;cursor:not-allowed;'}"
            >+3</button>
          </div>
        </div>
      `
    : '';
  const seedEmptyHtml = cropRowsList.length === 0 && !showFert ? renderEmptyAffordableNotice() : '';

  host.openModal(
    '🌱 Kios Bibit & Tani RT 04',
    `
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${renderMarketPromoBanner(st.day, 'seed')}
        <div style="padding:6px 9px;border-radius:9px;background:${keeper.isFestivalCountdown ? '#fdf2f8' : '#f0fdfa'};border:1px solid ${keeper.isFestivalCountdown ? '#f9a8d4' : '#99f6e4'};font-size:11.5px;color:#134e4a;">
          <b>${escapeHtml(keeper.speaker)}:</b> ${escapeHtml(keeper.quote)}
        </div>
        <div style="padding:6px 9px;border-radius:9px;background:#fff7ed;border:1px solid #fdba74;font-size:11.5px;color:#9a3412;">
          🔥 <b>Papan Hot Item Bang Ucok Hari Ini:</b> ${hotItem.emoji} <b>${escapeHtml(hotItem.label)}</b> (+35% di Kotak Kirim!)
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:#57534e;background:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;padding:6px 10px;">
          <span>Saldo: <b>${formatRupiah(st.money)}</b></span>
          ${renderMarketAffordableToggleHtml(affordableOnly)}
        </div>
        ${cropRows}
        ${fertCardHtml}
        ${seedEmptyHtml}
        <button id="btn-market-seed-close" type="button" class="btn-secondary" style="width:100%;">
          Tutup
        </button>
      </div>
    `
  );
  bindMarketAffordableToggle(() => openMarketSeedShopModal(host));

  document.querySelectorAll<HTMLButtonElement>('.market-buy-seed').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cropId = btn.dataset.crop as GardenCropId | undefined;
      const qty = Number(btn.dataset.qty ?? '1');
      if (!cropId) return;
      const res = buyGardenSeedsInMarket(st, cropId, qty);
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Gagal membeli bibit.', 'warn');
        return;
      }
      if ((res.costPaid ?? 0) > 0 && res.crop) {
        host.logBankTx(`Beli ${res.quantity}× Bibit ${res.crop.name} (Pasar RT 04)`, -(res.costPaid ?? 0), 'belanja');
      }
      sfx.playCash();
      playActionJuice({ text: `+${res.quantity} Bibit ${res.crop?.name ?? 'Sayur'}`, tone: 'item' });
      host.syncAndSave();
      host.refreshPhone();
      host.toast(`🌱 Membeli ${res.quantity}× Bibit ${res.crop?.name ?? 'sayur'}! Siap tanam di Kebun & Danau.`);
      openMarketSeedShopModal(host);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.market-buy-fert').forEach((btn) => {
    btn.addEventListener('click', () => {
      const qty = Number(btn.dataset.qty ?? '1');
      const res = buyFertilizerInMarket(st, qty);
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Gagal membeli pupuk.', 'warn');
        return;
      }
      if ((res.costPaid ?? 0) > 0) {
        host.logBankTx(`Beli ${res.quantity}× Pupuk Subur (Pasar RT 04)`, -(res.costPaid ?? 0), 'belanja');
      }
      sfx.playCash();
      playActionJuice({ text: `+${res.quantity} Pupuk Subur`, tone: 'item' });
      host.syncAndSave();
      host.refreshPhone();
      host.toast(`🧪 Membeli ${res.quantity}× Pupuk Subur!`);
      openMarketSeedShopModal(host);
    });
  });

  document.getElementById('btn-market-seed-close')?.addEventListener('click', () => {
    host.closeModal();
  });
}

export function openMarketFishingShopModal(host: MarketShopModalHost): void {
  const st = host.currentState();
  const rodTier = getFishingRodTier(st);
  const bag = getBagStatus(st);

  const starterPrice = st.testMode ? 0 : FISHING_ROD_STARTER_PRICE;
  const proPrice = st.testMode ? 0 : FISHING_ROD_PRO_PRICE;
  const canBuyStarter = rodTier === 0 && (st.testMode || st.money >= starterPrice);
  const canBuyPro = rodTier === 1 && (st.testMode || st.money >= proPrice);

  const rodSectionHtml =
    rodTier === 0
      ? `
        <div style="padding:10px;border-radius:10px;background:#f0f9ff;border:1px solid #bae6fd;">
          <div style="font-weight:800;font-size:13.5px;color:#0c4a6e;">🎣 Joran Pancing Pemula</div>
          <p style="margin:4px 0 8px;font-size:12px;color:#475569;">
            Wajib dimiliki agar bisa mulai memancing di Kebun &amp; Danau (buka 06.00–18.00).
          </p>
          <button id="btn-buy-rod-starter" type="button" class="btn-primary" ${canBuyStarter ? '' : 'disabled'} style="width:100%;${canBuyStarter ? '' : 'opacity:0.55;cursor:not-allowed;'}">
            ${canBuyStarter ? `Beli Joran Pemula (${starterPrice === 0 ? 'Gratis · Mode Tes' : formatRupiah(starterPrice)})` : `🔒 Saldo Belum Cukup (${formatRupiah(starterPrice)})`}
          </button>
        </div>
      `
      : rodTier === 1
        ? `
          <div style="padding:10px;border-radius:10px;background:#f0f9ff;border:1px solid #7dd3fc;">
            <div style="font-weight:800;font-size:13.5px;color:#0c4a6e;">✨ Upgrade ke Joran Pancing Pro</div>
            <p style="margin:4px 0 8px;font-size:12px;color:#475569;">
              Status saat ini: <b>Joran Pemula</b>. Upgrade ke <b>Joran Pro</b> untuk peluang ikan Segar (Patin) & Langka (Gurame Babon) jauh lebih besar!
            </p>
            <button id="btn-buy-rod-pro" type="button" class="btn-primary" ${canBuyPro ? '' : 'disabled'} style="width:100%;${canBuyPro ? '' : 'opacity:0.55;cursor:not-allowed;'}">
              ${canBuyPro ? `Upgrade Joran Pro (${proPrice === 0 ? 'Gratis · Mode Tes' : formatRupiah(proPrice)})` : `🔒 Saldo Belum Cukup (${formatRupiah(proPrice)})`}
            </button>
          </div>
        `
        : `
          <div style="padding:10px;border-radius:10px;background:#ecfdf5;border:1px solid #86efac;font-size:12.5px;color:#166534;font-weight:700;">
            ✅ Joran Pancing Pro (Level Maksimal) sudah terpasang!
          </div>
        `;

  const nextBag = bag.nextLevel;
  const bagPrice = nextBag ? (st.testMode ? 0 : nextBag.price) : 0;
  const canBuyBag = Boolean(nextBag) && (st.testMode || st.money >= bagPrice);
  const bagSectionHtml = nextBag
    ? `
      <div style="padding:10px;border-radius:10px;background:#fffbeb;border:1px solid #fde68a;">
        <div style="font-weight:800;font-size:13.5px;color:#92400e;">
          🎒 Upgrade Tas: ${nextBag.name} (${nextBag.capacity} slot)
        </div>
        <p style="margin:4px 0 8px;font-size:12px;color:#57534e;">
          Tas saat ini: <b>${bag.name}</b> (${bag.used}/${bag.capacity} slot terpakai). ${nextBag.description}
        </p>
        <button id="btn-market-upgrade-bag" type="button" class="btn-primary" ${canBuyBag ? '' : 'disabled'} style="width:100%;${canBuyBag ? '' : 'opacity:0.55;cursor:not-allowed;'}">
          ${canBuyBag ? `Upgrade ke ${nextBag.name} (${bagPrice === 0 ? 'Gratis · Mode Tes' : formatRupiah(bagPrice)})` : `🔒 Saldo Belum Cukup (${formatRupiah(bagPrice)})`}
        </button>
      </div>
    `
    : `
      <div style="padding:10px;border-radius:10px;background:#ecfdf5;border:1px solid #86efac;font-size:12.5px;color:#166534;font-weight:700;">
        🎒 Tas kamu sudah maksimal: ${bag.name} (${bag.capacity} slot)!
      </div>
    `;

  const hotItem = getDailyHotItem(st.day, st);
  const keeper = getMarketKeeperDialogue(st.day, st.weather, 'fishing');
  const isFishingPromo = isMarketCategoryOnPromo(st.day, 'fishing');
  const dailyPromo = getDailyMarketPromo(st.day);
  const promoBannerHtml = isFishingPromo
    ? `<div style="padding:6px 9px;border-radius:9px;background:#fef2f2;border:1px solid #fca5a5;font-size:11.5px;color:#b91c1c;font-weight:800;">🏷️ PROMO HARI INI: Diskon 15% untuk Umpan Pancing di ruko ini!</div>`
    : `<div style="padding:5px 9px;border-radius:9px;background:#f8fafc;border:1px solid #e2e8f0;font-size:11px;color:#475569;">🏷️ Promo Pasar Hari Ini (-15%): <b>${dailyPromo.emoji} ${escapeHtml(dailyPromo.shopName)}</b></div>`;

  const affordableOnly = marketAffordableOnly;
  const baitStock = getFishingBaitStock(st);
  const baitRows = FISHING_BAIT_IDS.map((bid) => {
        const sp = FISHING_BAITS[bid];
        const unit = st.testMode ? 0 : applyMarketDailyPromoPrice(sp.price, st.day, 'fishing');
        const unit5 = unit * 5;
        const can1 = st.testMode || st.money >= unit;
        const can5 = st.testMode || st.money >= unit5;
        if (affordableOnly && !can1) return '';
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;background:#fff;border:1px solid #dcfce7;">
            <div style="flex:1;min-width:0;">
              <div style="font-weight:700;font-size:12px;color:#14532d;">${sp.emoji} ${sp.name} <span class="pill-tag">Stok: ${baitStock[bid]}</span></div>
              <div style="font-size:10.5px;color:#475569;">${sp.description}</div>
            </div>
            <div style="display:flex;gap:4px;flex-shrink:0;">
              <button type="button" class="btn-success market-buy-bait" data-bait="${bid}" data-qty="1" ${can1 ? '' : 'disabled'} style="padding:5px 8px;font-size:11px;">+1 (${formatRupiah(unit)})</button>
              <button type="button" class="btn-secondary market-buy-bait" data-bait="${bid}" data-qty="5" ${can5 ? '' : 'disabled'} style="padding:5px 8px;font-size:11px;">+5</button>
            </div>
          </div>
        `;
      }).filter(Boolean).join('');
  const baitSectionHtml = baitRows
    ? `
    <div style="padding:9px 10px;border-radius:10px;background:#f0fdf4;border:1px solid #86efac;display:flex;flex-direction:column;gap:6px;">
      <div style="font-weight:800;font-size:12.5px;color:#166534;">🪱 Umpan Pancing Habis Pakai</div>
      ${baitRows}
    </div>
  `
    : '';
  const showRodSection = !affordableOnly || canBuyStarter || canBuyPro;
  const showBagSection = !affordableOnly || canBuyBag;
  const fishEmptyHtml = !showRodSection && !baitSectionHtml && !showBagSection ? renderEmptyAffordableNotice() : '';

  host.openModal(
    '🎣 Toko Pancing & Tas RT 04',
    `
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${promoBannerHtml}
        <div style="padding:6px 9px;border-radius:9px;background:${keeper.isFestivalCountdown ? '#fdf2f8' : '#f0f9ff'};border:1px solid ${keeper.isFestivalCountdown ? '#f9a8d4' : '#bae6fd'};font-size:11.5px;color:#0c4a6e;">
          <b>${escapeHtml(keeper.speaker)}:</b> ${escapeHtml(keeper.quote)}
        </div>
        <div style="padding:6px 9px;border-radius:9px;background:#fff7ed;border:1px solid #fdba74;font-size:11.5px;color:#9a3412;">
          🔥 <b>Hot Item Bang Ucok Hari Ini:</b> ${hotItem.emoji} <b>${escapeHtml(hotItem.label)}</b> (+35% di Kotak Kirim Kebun & Danau!)
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:#57534e;background:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;padding:6px 10px;">
          <span>Saldo: <b>${formatRupiah(st.money)}</b> · Tas: <b>${bag.used}/${bag.capacity}</b></span>
          ${renderMarketAffordableToggleHtml(affordableOnly)}
        </div>
        ${showRodSection ? rodSectionHtml : ''}
        ${baitSectionHtml}
        ${showBagSection ? bagSectionHtml : ''}
        ${fishEmptyHtml}
        <button id="btn-market-fish-close" type="button" class="btn-secondary" style="width:100%;">
          Tutup
        </button>
      </div>
    `
  );
  bindMarketAffordableToggle(() => openMarketFishingShopModal(host));

  document.querySelectorAll<HTMLButtonElement>('.market-buy-bait').forEach((btn) => {
    btn.addEventListener('click', () => {
      const baitId = btn.dataset.bait as FishingBaitId | undefined;
      const qty = Number(btn.dataset.qty ?? '1');
      if (!baitId) return;
      const res = buyFishingBaitInMarket(st, baitId, qty);
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Gagal membeli umpan.', 'warn');
        return;
      }
      if ((res.costPaid ?? 0) > 0) {
        host.logBankTx(`Beli ${qty}× ${res.baitName ?? 'Umpan'} (Pasar RT 04)`, -(res.costPaid ?? 0), 'belanja');
      }
      sfx.playCash();
      playActionJuice({ text: `+${qty} ${res.baitName ?? 'Umpan'}`, tone: 'item' });
      host.syncAndSave();
      host.refreshPhone();
      host.toast(`🪱 Membeli ${qty}× ${res.baitName ?? 'Umpan'}! Pasang di modal mancing Kebun & Danau.`);
      openMarketFishingShopModal(host);
    });
  });

  document.getElementById('btn-buy-rod-starter')?.addEventListener('click', () => {
    const res = buyFishingRodInMarket(st, 1);
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Gagal membeli joran.', 'warn');
      return;
    }
    if ((res.costPaid ?? 0) > 0) {
      host.logBankTx('Beli Joran Pancing Pemula (Pasar RT 04)', -(res.costPaid ?? 0), 'belanja');
    }
    sfx.playCash();
    playActionJuice({ text: '🎣 +Joran Pemula!', tone: 'fish' });
    host.syncAndSave();
    host.refreshPhone();
    host.toast('🎣 Joran Pancing Pemula terbeli! Sekarang kamu bisa mancing di Kebun & Danau.');
    openMarketFishingShopModal(host);
  });

  document.getElementById('btn-buy-rod-pro')?.addEventListener('click', () => {
    const res = buyFishingRodInMarket(st, 2);
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Gagal upgrade joran.', 'warn');
      return;
    }
    if ((res.costPaid ?? 0) > 0) {
      host.logBankTx('Upgrade Joran Pancing Pro (Pasar RT 04)', -(res.costPaid ?? 0), 'belanja');
    }
    sfx.playCheer();
    playActionJuice({ text: '✨ Joran Pro Aktif!', tone: 'fish' });
    host.syncAndSave();
    host.refreshPhone();
    host.toast('✨ Joran Pancing Pro aktif! Peluang ikan Langka & Segar makin mantap.');
    openMarketFishingShopModal(host);
  });

  document.getElementById('btn-market-upgrade-bag')?.addEventListener('click', () => {
    const res = upgradeBagInShop(st);
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Gagal upgrade Tas.', 'warn');
      return;
    }
    if ((res.costPaid ?? 0) > 0 && res.spec) {
      host.logBankTx(`Upgrade ${res.spec.name} (Pasar RT 04)`, -(res.costPaid ?? 0), 'belanja');
    }
    sfx.playCheer();
    playActionJuice({ text: `🎒 ${res.spec?.name ?? 'Tas Baru'} (${res.spec?.capacity ?? 20} slot)`, tone: 'item' });
    host.syncAndSave();
    host.refreshPhone();
    host.toast(`🎒 Tas di-upgrade jadi ${res.spec?.name ?? 'baru'} (${res.spec?.capacity ?? 20} slot)!`);
    openMarketFishingShopModal(host);
  });

  document.getElementById('btn-market-fish-close')?.addEventListener('click', () => {
    host.closeModal();
  });
}

function renderMarketPromoBanner(day: number, category: MarketPromoCategoryId): string {
  const promo = getDailyMarketPromo(day);
  if (promo.category === category) {
    return `<div style="padding:6px 9px;border-radius:9px;background:#fef2f2;border:1px solid #fca5a5;font-size:11.5px;color:#b91c1c;font-weight:800;">🏷️ PROMO HARIAN PASAR: Diskon 15% khusus belanja langsung di ruko ini hari ini!</div>`;
  }
  return `<div style="padding:5px 9px;border-radius:9px;background:#f8fafc;border:1px solid #e2e8f0;font-size:11px;color:#475569;">🏷️ Promo Diskon 15% Hari Ini: <b>${promo.emoji} ${escapeHtml(promo.shopName)}</b></div>`;
}

export function renderMarketFurnitureRows(
  st: GameState,
  ids: readonly FurnitureType[],
  affordableOnly = marketAffordableOnly
): string {
  const promoCategory = getDailyMarketPromo(st.day).category;
  const rows = ids
    .map((id) => {
      const spec = FURNITURE_CATALOG.find((c) => c.id === id);
      if (!spec) return '';
      const stock = st.inventory[id] ?? 0;
      const cat = getFurnitureMarketCategory(id);
      const isPromo = cat === promoCategory;
      const unitPrice = applyMarketDailyPromoPrice(spec.price, st.day, cat);
      const cost1 = st.testMode ? 0 : unitPrice;
      const canBuy1 = st.money >= cost1;
      if (affordableOnly && !canBuy1) return '';
      const priceLabel = isPromo
        ? `<s style="color:#94a3b8;">${formatRupiah(spec.price)}</s> <b style="color:#dc2626;">${formatRupiah(unitPrice)} (-15%)</b>`
        : `<b>${formatRupiah(unitPrice)}</b> (tanpa ongkir)`;
      return `
        <div class="card-row" style="justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:700;font-size:13.5px;color:#1c1917;">
              ${spec.name}
              <span class="pill-tag" style="margin-left:4px;">Stok: ${stock}</span>
            </div>
            <div style="font-size:11.5px;color:#57534e;">
              +${formatRupiah(spec.rentBonus * 4)}/10 hr &bull; ${priceLabel}
            </div>
          </div>
          <button type="button" class="btn-success" data-mkt-buy-furn="${id}" ${canBuy1 ? '' : 'disabled'} style="padding:7px 12px;font-size:12px;white-space:nowrap;">
            Beli (${formatRupiah(unitPrice)})
          </button>
        </div>
      `;
    })
    .filter(Boolean);
  return rows.join('');
}

function bindMarketFurnitureBuyButtons(host: MarketShopModalHost, reopen: () => void): void {
  document.querySelectorAll<HTMLButtonElement>('[data-mkt-buy-furn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.mktBuyFurn as FurnitureType | undefined;
      if (!id) return;
      const st = host.currentState();
      const res = buyFurnitureInMarket(st, id, 1);
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Gagal membeli barang.', 'warn');
        return;
      }
      if ((res.costPaid ?? 0) > 0) {
        host.logBankTx(`Beli ${res.label ?? id} (Pasar RT 04)`, -(res.costPaid ?? 0), 'belanja');
      }
      sfx.playPlace();
      playActionJuice({ text: `🛍️ +1 ${res.label ?? id}`, tone: 'item' });
      host.syncAndSave();
      host.refreshPhone();
      host.toast(`🛍️ ${res.label ?? id} masuk stok gudang! (Stok: ${res.newStock ?? 1})`);
      reopen();
    });
  });
}

function openOwnerDestination(host: MarketShopModalHost, shop: OwnerMarketShop, openTenant: () => void): void {
  if (getMarketShopStatus(shop, host.currentState().timeOfDay) !== 'open') {
    openMarketShopClosedModal(host, shop);
    return;
  }
  const reopen = () => openOwnerDestination(host, shop, openTenant);
  openMarketOwnerFurnitureModal(host, shop, {
    affordableOnly: marketAffordableOnly,
    filterHtml: renderMarketAffordableToggleHtml(),
    promoHtml: renderMarketPromoBanner(host.currentState().day, shop),
    emptyHtml: renderEmptyAffordableNotice(),
    reopen,
    openTenant,
  });
  bindMarketAffordableToggle(reopen);
}

/** 3. Toko Furnitur & Mebel Pasar RT 04: kasur, kasur_mewah, meja, meja_bagus, lemari. */
export function openMarketFurnitureShopModal(host: MarketShopModalHost): void {
  const st = host.currentState();
  const ids: readonly FurnitureType[] = ['kasur', 'kasur_mewah', 'meja', 'meja_bagus', 'lemari'];
  const rowsHtml = renderMarketFurnitureRows(st, ids, marketAffordableOnly);
  const html = `
    ${renderMarketDestinationTabs('tenant')}
    <div style="margin-bottom:8px;">${renderMarketPromoBanner(st.day, 'furniture')}</div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 10px;">
      <p style="font-size:12.5px;color:#57534e;margin:0;">
        Furnitur <b>0% ongkir</b> langsung masuk gudang! Saldo: <b>${formatRupiah(st.money)}</b>
      </p>
      ${renderMarketAffordableToggleHtml(marketAffordableOnly)}
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${rowsHtml || renderEmptyAffordableNotice()}
    </div>
    <div class="btn-row" style="margin-top:12px;">
      <button type="button" class="btn-secondary" id="btn-market-cat-close">Tutup</button>
    </div>
  `;
  host.openModal('🛋️ Toko Furnitur & Mebel RT 04', html);
  bindMarketDestinationTabs('tenant', () => openOwnerDestination(host, 'furniture', () => openMarketShopModalByKind(host, 'furniture')));
  bindMarketAffordableToggle(() => openMarketFurnitureShopModal(host));
  bindMarketFurnitureBuyButtons(host, () => openMarketFurnitureShopModal(host));
  document.getElementById('btn-market-cat-close')?.addEventListener('click', () => host.closeModal());
}

/** Cek apakah global upgrade benar-benar bisa dibeli sekarang (saldo + prasyarat progresi). */
export function canPurchaseMarketGlobalUpgrade(st: GameState, uid: GlobalUpgradeType): boolean {
  const upg = GLOBAL_UPGRADES.find((u) => u.id === uid);
  if (!upg || isHiddenUpgrade(uid) || st.upgrades[uid]) return false;
  if (uid === 'wifi_pro' && !canBuyWifiPro(st)) return false;
  if (uid === 'rak_sepatu' && !canBuyRakSepatu(st)) return false;
  if (uid === 'taman_mewah' && !canBuyTamanMewah(st)) return false;
  if (uid === 'fasad_mewah' && !canBuyFasadMewah(st)) return false;
  if (uid === 'kolam_mewah' && !st.upgrades.lahan_baru) return false;
  if (uid === 'lantai_2' && !canBuildFloor2(st)) return false;
  if (uid === 'lahan_baru' && !canOpenBlockB(st)) return false;
  if (uid === 'blok_b_lantai_2' && !canBuildBlockBFloor2(st)) return false;
  if (uid === 'lift' && !canBuildLift(st)) return false;
  if (uid === 'laundry_mewah' && !canUpgradeLaundryMewah(st)) return false;
  return Boolean(st.testMode) || st.money >= upg.price;
}

/** 4. Toko Elektronik RT 04: kipas, ac, plus fasilitas elektronik (WiFi Pro, CCTV, Lift, Penyiram Otomatis). */
export function openMarketElectronicsShopModal(host: MarketShopModalHost): void {
  const st = host.currentState();
  const affordableOnly = marketAffordableOnly;
  const furnIds: readonly FurnitureType[] = ['kipas', 'ac'];
  const elecUpgradeIds: readonly GlobalUpgradeType[] = ['wifi_pro', 'dispenser_bersama', 'lift'];
  const upgRows = elecUpgradeIds
    .map((uid) => {
      const upg = GLOBAL_UPGRADES.find((u) => u.id === uid);
      if (!upg) return '';
      const owned = Boolean(st.upgrades[uid]);
      const needsBlockB = uid === 'lift' && !canBuildLift(st);
      const canBuy = canPurchaseMarketGlobalUpgrade(st, uid);
      if (affordableOnly && !canBuy) return '';
      return `
        <div class="card-row" style="justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:700;font-size:13.5px;color:#1c1917;">
              ${upg.name}
              <span class="pill-tag" style="margin-left:4px;">Stok: ${owned ? '1' : '0'}</span>
            </div>
            <div style="font-size:11.5px;color:#57534e;">${upg.description}${needsBlockB ? ' (Butuh Blok B & Lt.2)' : ''}</div>
          </div>
          <button type="button" class="${owned ? 'btn-secondary' : 'btn-success'}" data-mkt-buy-upg="${uid}" ${canBuy ? '' : 'disabled'} style="padding:7px 12px;font-size:12px;white-space:nowrap;">
            ${owned ? 'Terpasang ✓' : formatRupiah(upg.price)}
          </button>
        </div>
      `;
    })
    .filter(Boolean)
    .join('');

  const sprinkler = TOOL_UPGRADE_CATALOG.autoSprinkler;
  const sprinklerOwned = isToolUpgradeOwned(st, 'autoSprinkler');
  const sprinklerCheck = canBuyToolUpgrade(st, 'autoSprinkler');
  const showSprinkler = !affordableOnly || (!sprinklerOwned && sprinklerCheck.ok);
  const furnRows = renderMarketFurnitureRows(st, furnIds, affordableOnly);
  const sprinklerHtml = showSprinkler
    ? `
      <div class="card-row" style="justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;">
        <div style="flex:1;min-width:0;">
          <div style="font-weight:700;font-size:13.5px;color:#1c1917;">
            ${sprinkler.icon} ${sprinkler.name}
            <span class="pill-tag" style="margin-left:4px;">Stok: ${sprinklerOwned ? '1' : '0'}</span>
          </div>
          <div style="font-size:11.5px;color:#57534e;">${sprinkler.description}</div>
        </div>
        <button type="button" class="${sprinklerOwned ? 'btn-secondary' : 'btn-success'}" id="btn-mkt-sprinkler" ${sprinklerOwned || !sprinklerCheck.ok ? 'disabled' : ''} style="padding:7px 12px;font-size:12px;white-space:nowrap;">
          ${sprinklerOwned ? 'Terpasang ✓' : formatRupiah(sprinkler.price)}
        </button>
      </div>
    `
    : '';
  const allElecHtml = `${furnRows}${upgRows}${sprinklerHtml}` || renderEmptyAffordableNotice();

  const html = `
    ${renderMarketDestinationTabs('tenant')}
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 10px;">
      <p style="font-size:12.5px;color:#57534e;margin:0;">
        Elektronik kamar & fasilitas pintar (0% ongkir)! Saldo: <b>${formatRupiah(st.money)}</b>
      </p>
      ${renderMarketAffordableToggleHtml(affordableOnly)}
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${allElecHtml}
    </div>
    <div class="btn-row" style="margin-top:12px;">
      <button type="button" class="btn-secondary" id="btn-market-cat-close">Tutup</button>
    </div>
  `;
  host.openModal('❄️ Toko Elektronik RT 04', html);
  bindMarketDestinationTabs('tenant', () => openOwnerDestination(host, 'electronics', () => openMarketShopModalByKind(host, 'electronics')));
  bindMarketAffordableToggle(() => openMarketElectronicsShopModal(host));
  bindMarketFurnitureBuyButtons(host, () => openMarketElectronicsShopModal(host));
  document.querySelectorAll<HTMLButtonElement>('[data-mkt-buy-upg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const uid = btn.dataset.mktBuyUpg as GlobalUpgradeType | undefined;
      if (!uid || !host.buyGlobalUpgrade) return;
      host.buyGlobalUpgrade(uid);
      openMarketElectronicsShopModal(host);
    });
  });
  document.getElementById('btn-mkt-sprinkler')?.addEventListener('click', () => {
    const res = buyToolUpgrade(host.currentState(), 'autoSprinkler');
    if (!res.ok) {
      sfx.playAlert();
      host.toast(res.reason ?? 'Gagal memasang Penyiram Otomatis.', 'warn');
      return;
    }
    if (res.cost > 0) host.logBankTx(`Beli ${sprinkler.name} (Pasar RT 04)`, -res.cost, 'belanja');
    sfx.playCheer();
    playActionJuice({ text: `🚿 ${sprinkler.name} Aktif!`, tone: 'item' });
    host.syncAndSave();
    host.refreshPhone();
    host.toast(`🚿 ${sprinkler.name} aktif di Kebun KosKita!`);
    openMarketElectronicsShopModal(host);
  });
  document.getElementById('btn-market-cat-close')?.addEventListener('click', () => host.closeModal());
}

/** 5. Toko Sanitasi & Kamar Mandi RT 04: kloset, shower, wastafel. */
export function openMarketSanitationShopModal(host: MarketShopModalHost): void {
  const st = host.currentState();
  const ids: readonly FurnitureType[] = ['kloset', 'shower', 'wastafel'];
  const rowsHtml = renderMarketFurnitureRows(st, ids, marketAffordableOnly);
  const html = `
    <div style="margin-bottom:8px;">${renderMarketPromoBanner(st.day, 'sanitation')}</div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 10px;">
      <p style="font-size:12.5px;color:#57534e;margin:0;">
        Perlengkapan kamar mandi <b>0% ongkir</b> masuk gudang! Saldo: <b>${formatRupiah(st.money)}</b>
      </p>
      ${renderMarketAffordableToggleHtml(marketAffordableOnly)}
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${rowsHtml || renderEmptyAffordableNotice()}
    </div>
    <div class="btn-row" style="margin-top:12px;">
      <button type="button" class="btn-secondary" id="btn-market-cat-close">Tutup</button>
    </div>
  `;
  host.openModal('🚿 Toko Sanitasi & K. Mandi RT 04', html);
  bindMarketAffordableToggle(() => openMarketSanitationShopModal(host));
  bindMarketFurnitureBuyButtons(host, () => openMarketSanitationShopModal(host));
  document.getElementById('btn-market-cat-close')?.addEventListener('click', () => host.closeModal());
}

/** 6. Toko Cat, Dekor & Material RT 04: dekor kamar, tanaman halaman, cat luar, renovasi bangunan, tema & dekor taman. */
export function openMarketDecorMaterialShopModal(host: MarketShopModalHost): void {
  const st = host.currentState();
  const affordableOnly = marketAffordableOnly;
  const decorIds: readonly FurnitureType[] = ['karpet', 'tanaman', 'poster'];
  const plantStock = st.plantStock ?? { bonsai: 0, maple: 0 };
  const plantRows = (['bonsai', 'maple'] as const)
    .map((kind) => {
      const price = DECOR_PLANT_PRICES[kind];
      const canBuy = st.testMode || st.money >= price;
      if (affordableOnly && !canBuy) return '';
      return `
        <div class="card-row" style="justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:700;font-size:13.5px;color:#1c1917;">
              ${kind === 'maple' ? '🍁' : '🪴'} ${DECOR_PLANT_LABELS[kind]}
              <span class="pill-tag" style="margin-left:4px;">Stok: ${plantStock[kind] || 0}</span>
            </div>
            <div style="font-size:11.5px;color:#57534e;">Tanaman hias halaman KosKita · Harga Pasar ${formatRupiah(price)}</div>
          </div>
          <button type="button" class="btn-success" data-mkt-buy-plant="${kind}" ${canBuy ? '' : 'disabled'} style="padding:7px 12px;font-size:12px;white-space:nowrap;">
            Beli (${formatRupiah(price)})
          </button>
        </div>
      `;
    })
    .filter(Boolean)
    .join('');

  const renovIds: readonly GlobalUpgradeType[] = [
    'rak_sepatu',
    'jemuran_bersama',
    'lantai_2',
    'lahan_baru',
    'fasad_mewah',
    'taman_mewah',
    'kolam_mewah',
  ];
  const renovRows = renovIds
    .map((uid) => {
      const upg = GLOBAL_UPGRADES.find((u) => u.id === uid);
      if (!upg) return '';
      const owned = Boolean(st.upgrades[uid]);
      const canBuy = canPurchaseMarketGlobalUpgrade(st, uid);
      if (affordableOnly && !canBuy) return '';
      return `
        <div class="card-row" style="justify-content:space-between;align-items:center;gap:10px;padding:9px 12px;">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:700;font-size:13px;color:#1c1917;">
              🏗️ ${upg.name}
              <span class="pill-tag" style="margin-left:4px;">Stok: ${owned ? '1' : '0'}</span>
            </div>
            <div style="font-size:11.5px;color:#57534e;">${upg.description}</div>
            <div style="font-size:10.5px;color:#0f766e;margin-top:2px;">${formatPaybackCompact(estimateGlobalUpgradePayback(st, uid))}</div>
          </div>
          <button type="button" class="${owned ? 'btn-secondary' : 'btn-success'}" data-mkt-buy-upg="${uid}" ${canBuy ? '' : 'disabled'} style="padding:6px 10px;font-size:12px;white-space:nowrap;">
            ${owned ? 'Aktif ✓' : formatRupiah(upg.price)}
          </button>
        </div>
      `;
    })
    .filter(Boolean)
    .join('');

  const extPaintBtns = EXTERIOR_PAINT_CATALOG.map((p) => {
    const active = (st.exteriorPaint || 'default') === p.id;
    const canBuy = !active && (st.testMode || st.money >= p.price);
    if (affordableOnly && !canBuy) return '';
    return `<button type="button" class="${active ? 'btn-secondary' : 'btn-success'}" data-mkt-ext-paint="${p.id}" ${canBuy ? '' : 'disabled'} style="padding:6px 10px;font-size:11.5px;">${p.name}${active ? ' ✓' : ` (${formatRupiah(p.price)})`}</button>`;
  })
    .filter(Boolean)
    .join('');

  const themeBtns = KOS_THEME_CATALOG.map((t) => {
    const owned = t.id === 'klasik' || Boolean(st.unlockedThemes?.includes(t.id));
    const equipped = (st.kosTheme || 'klasik') === t.id;
    const canBuy = equipped ? false : owned || st.testMode || st.money >= t.price;
    if (affordableOnly && !canBuy) return '';
    return `<button type="button" class="${equipped ? 'btn-secondary' : 'btn-success'}" data-mkt-theme="${t.id}" ${canBuy ? '' : 'disabled'} style="padding:6px 10px;font-size:11.5px;">${t.name}${equipped ? ' (Aktif)' : owned ? ' (Pasang)' : ` (${formatRupiah(t.price)})`}</button>`;
  })
    .filter(Boolean)
    .join('');

  const decorYardBtns = YARD_DECOR_CATALOG.map((d) => {
    const owned = Boolean(st.yardDecor?.[d.id]);
    const canBuy = !owned && (st.testMode || st.money >= d.price);
    if (affordableOnly && !canBuy) return '';
    return `<button type="button" class="${owned ? 'btn-secondary' : 'btn-success'}" data-mkt-yard-decor="${d.id}" ${canBuy ? '' : 'disabled'} style="padding:6px 10px;font-size:11.5px;">${d.name}${owned ? ' ✓' : ` (${formatRupiah(d.price)})`}</button>`;
  })
    .filter(Boolean)
    .join('');

  const decorFurnRows = renderMarketFurnitureRows(st, decorIds, affordableOnly);
  const extPaintSection = extPaintBtns
    ? `
      <div class="card-row" style="flex-direction:column;align-items:stretch;gap:6px;padding:10px 12px;">
        <div style="font-weight:700;font-size:13px;color:#1c1917;">🎨 Cat Luar Bangunan Kos</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">${extPaintBtns}</div>
      </div>
    `
    : '';
  const themeSection = themeBtns
    ? `
      <div class="card-row" style="flex-direction:column;align-items:stretch;gap:6px;padding:10px 12px;">
        <div style="font-weight:700;font-size:13px;color:#1c1917;">🏛️ Tema Arsitektur KosKita</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">${themeBtns}</div>
      </div>
    `
    : '';
  const decorYardSection = decorYardBtns
    ? `
      <div class="card-row" style="flex-direction:column;align-items:stretch;gap:6px;padding:10px 12px;">
        <div style="font-weight:700;font-size:13px;color:#1c1917;">🏡 Dekorasi Halaman & Taman</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">${decorYardBtns}</div>
      </div>
    `
    : '';
  const allDecorHtml =
    `${decorFurnRows}${plantRows}${renovRows}${extPaintSection}${themeSection}${decorYardSection}` ||
    renderEmptyAffordableNotice();
  const html = `
    ${renderMarketDestinationTabs('tenant')}
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 10px;">
      <p style="font-size:12.5px;color:#57534e;margin:0;">
        Dekor, tanaman, cat, tema, & renovasi (0% ongkir)! Saldo: <b>${formatRupiah(st.money)}</b>
      </p>
      ${renderMarketAffordableToggleHtml(affordableOnly)}
    </div>
    <div style="font-size:10.5px;line-height:1.35;padding:6px 9px;border-radius:9px;background:#f8fafc;border:1px solid #e2e8f0;color:#475569;margin-bottom:8px;">
      ↩ Estimasi balik modal dari kenaikan sewa aktual — ${FULL_OCCUPANCY_NOTE}
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${allDecorHtml}
    </div>
    <div class="btn-row" style="margin-top:12px;">
      <button type="button" class="btn-secondary" id="btn-market-cat-close">Tutup</button>
    </div>
  `;
  host.openModal('🎨 Toko Cat, Dekor & Material RT 04', html);
  bindMarketDestinationTabs('tenant', () => openOwnerDestination(host, 'decor_material', () => openMarketShopModalByKind(host, 'decor_material')));
  bindMarketAffordableToggle(() => openMarketDecorMaterialShopModal(host));
  bindMarketFurnitureBuyButtons(host, () => openMarketDecorMaterialShopModal(host));
  document.querySelectorAll<HTMLButtonElement>('[data-mkt-buy-plant]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.mktBuyPlant === 'maple' ? 'maple' : 'bonsai';
      const res = buyPlantInMarket(host.currentState(), kind);
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Gagal membeli tanaman.', 'warn');
        return;
      }
      if ((res.costPaid ?? 0) > 0) {
        host.logBankTx(`Beli ${res.label ?? kind} (Pasar RT 04)`, -(res.costPaid ?? 0), 'belanja');
      }
      sfx.playPlace();
      playActionJuice({ text: `🪴 +1 ${res.label ?? kind}`, tone: 'item' });
      host.syncAndSave();
      host.refreshPhone();
      host.toast(`🪴 ${res.label} masuk stok! (Stok: ${res.newStock ?? 1})`);
      openMarketDecorMaterialShopModal(host);
    });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-mkt-buy-upg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const uid = btn.dataset.mktBuyUpg as GlobalUpgradeType | undefined;
      if (!uid || !host.buyGlobalUpgrade) return;
      host.buyGlobalUpgrade(uid);
      openMarketDecorMaterialShopModal(host);
    });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-mkt-ext-paint]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.mktExtPaint as NonNullable<GameState['exteriorPaint']> | undefined;
      if (!pid || !host.buyExteriorPaint) return;
      host.buyExteriorPaint(pid);
      openMarketDecorMaterialShopModal(host);
    });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-mkt-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.mktTheme as KosThemeId | undefined;
      if (!tid || !host.buyOrEquipKosTheme) return;
      host.buyOrEquipKosTheme(tid);
      openMarketDecorMaterialShopModal(host);
    });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-mkt-yard-decor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const did = btn.dataset.mktYardDecor as YardDecorId | undefined;
      if (!did || !host.buyYardDecor) return;
      host.buyYardDecor(did);
      openMarketDecorMaterialShopModal(host);
    });
  });
  document.getElementById('btn-market-cat-close')?.addEventListener('click', () => host.closeModal());
}

/** 7. Pet Shop RT 04: adopsi peliharaan langsung (Kucing Kampung & Anjing Kampung). */
export function openMarketPetShopModal(host: MarketShopModalHost): void {
  const st = host.currentState();
  const catOwned = Boolean(st.hasPetCat || st.petCatName);
  const dogOwned = Boolean(st.hasPetDog || st.petDogName);
  const catNameSafe = escapeHtml(st.petCatName || 'Kucing Kos');
  const dogNameSafe = escapeHtml(st.petDogName || 'Anjing Pug');
  const petOffers: readonly { kind: 'cat' | 'dog'; ico: string; name: string; desc: string; price: number; owned: boolean; ownedLabel: string }[] = [
    { kind: 'cat', ico: '🐱', name: 'Kucing Kampung Oren', desc: 'Manja & bikin penghuni makin betah di halaman kos.', price: 350_000, owned: catOwned, ownedLabel: catNameSafe },
    { kind: 'dog', ico: '🐶', name: 'Anjing Kampung Setia', desc: 'Menjaga halaman kos & ramah menyapa penghuni.', price: 450_000, owned: dogOwned, ownedLabel: dogNameSafe },
  ];
  const affordableOnly = marketAffordableOnly;
  const rows = petOffers
    .map((p) => {
      const canBuy = !p.owned && (st.testMode || st.money >= p.price);
      if (affordableOnly && !canBuy) return '';
      return `
        <div class="card-row" style="justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:700;font-size:13.5px;color:#1c1917;">
              ${p.ico} ${p.name}
              <span class="pill-tag" style="margin-left:4px;">Stok: ${p.owned ? '1' : '0'}</span>
            </div>
            <div style="font-size:11.5px;color:#57534e;">${p.desc}</div>
          </div>
          <button type="button" class="${p.owned ? 'btn-secondary' : 'btn-success'}" data-mkt-adopt-pet="${p.kind}" data-mkt-pet-price="${p.price}" ${canBuy ? '' : 'disabled'} style="padding:7px 12px;font-size:12px;white-space:nowrap;">
            ${p.owned ? `Dipelihara (${p.ownedLabel})` : `Adopsi ${formatRupiah(p.price)}`}
          </button>
        </div>
      `;
    })
    .filter(Boolean)
    .join('');

  const adoptedLabels = [catOwned ? `🐱 ${catNameSafe}` : '', dogOwned ? `🐶 ${dogNameSafe}` : '']
    .filter(Boolean)
    .join(', ');

  const html = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 10px;">
      <p style="font-size:12.5px;color:#57534e;margin:0;">
        ${adoptedLabels ? `Peliharaan di KosKita: <b>${adoptedLabels}</b>. ` : ''}Adopsi langsung di Pet Shop RT 04! Saldo: <b>${formatRupiah(st.money)}</b>
      </p>
      ${renderMarketAffordableToggleHtml(affordableOnly)}
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${rows || renderEmptyAffordableNotice()}
    </div>
    <div class="btn-row" style="margin-top:12px;">
      <button type="button" class="btn-secondary" id="btn-market-cat-close">Tutup</button>
    </div>
  `;
  host.openModal('🐾 Pet Shop RT 04', html);
  bindMarketAffordableToggle(() => openMarketPetShopModal(host));
  document.querySelectorAll<HTMLButtonElement>('[data-mkt-adopt-pet]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.mktAdoptPet === 'dog' ? 'dog' : 'cat';
      const price = Number(btn.dataset.mktPetPrice ?? 0);
      if (!host.openAdoptPetModal) return;
      host.openAdoptPetModal(kind, price);
    });
  });
  document.getElementById('btn-market-cat-close')?.addEventListener('click', () => host.closeModal());
}

/** Buka dagangan ruko Pasar RT 04 sesuai penjual yang sedang diajak ngobrol. */
export function openMarketShopModalByKind(host: MarketShopModalHost, shop: MarketShopId): void {
  // Di luar jam buka, penjaga toko sudah pulang & ruko menampilkan kartu info tutup.
  if (getMarketShopStatus(shop, host.currentState().timeOfDay) !== 'open') {
    openMarketShopClosedModal(host, shop);
    return;
  }
  switch (shop) {
    case 'seed':
      openMarketSeedShopModal(host);
      break;
    case 'fishing':
      openMarketFishingShopModal(host);
      break;
    case 'furniture':
      openMarketFurnitureShopModal(host);
      break;
    case 'electronics':
      openMarketElectronicsShopModal(host);
      break;
    case 'sanitation':
      openMarketSanitationShopModal(host);
      break;
    case 'decor_material':
      openMarketDecorMaterialShopModal(host);
      break;
    case 'pet':
      openMarketPetShopModal(host);
      break;
  }
}
