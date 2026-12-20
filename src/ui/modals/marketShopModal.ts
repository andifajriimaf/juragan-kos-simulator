// Modal Toko Pasar Kampung RT 04:
// 1. Kios Bibit & Tani RT 04 (beli stok bibit sayur & Pupuk Subur)
// 2. Toko Pancing & Tas RT 04 (beli Joran Pemula, Upgrade Joran Pro, & Upgrade Tas 10 -> 20 -> 35)

import type { GameState, GardenCropId } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { sfx } from '../../audio/index.ts';
import { playActionJuice } from '../hud/actionJuice.ts';
import {
  FERTILIZER_PRICE,
  GARDEN_CROP_LIST,
  buyFertilizerInMarket,
  buyGardenSeedsInMarket,
  getGardenFertilizerStock,
  getGardenSeedStock,
} from '../../game/sideZone/gardenRules.ts';
import {
  FISHING_ROD_PRO_PRICE,
  FISHING_ROD_STARTER_PRICE,
  buyFishingRodInMarket,
  getFishingRodTier,
} from '../../game/sideZone/fishingRules.ts';
import { getBagStatus, upgradeBagInShop } from '../../game/sideZone/bagRules.ts';

export type MarketBankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

export interface MarketShopModalHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  logBankTx(title: string, amount: number, category: MarketBankTxCategory): void;
  syncAndSave(): void;
  refreshPhone(): void;
}

export function openMarketSeedShopModal(host: MarketShopModalHost): void {
  const st = host.currentState();
  const stock = getGardenSeedStock(st);
  const fertStock = getGardenFertilizerStock(st);

  const cropRows = GARDEN_CROP_LIST.map((crop) => {
    const owned = stock[crop.id];
    const unitPrice = st.testMode ? 0 : crop.seedCost;
    const bulkPrice = unitPrice * 5;
    const canBuy1 = st.testMode || st.money >= unitPrice;
    const canBuy5 = st.testMode || st.money >= bulkPrice;
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:#f0fdf4;border:1px solid #bbf7d0;">
        <div style="min-width:0;">
          <div style="font-weight:800;font-size:13px;color:#14532d;">
            🌱 Bibit ${crop.name}
            <span style="margin-left:6px;padding:1px 7px;border-radius:999px;background:#dcfce7;color:#166534;font-size:11px;">Stok: ${owned}</span>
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
  }).join('');

  const fertPrice = st.testMode ? 0 : FERTILIZER_PRICE;
  const canFert1 = st.testMode || st.money >= fertPrice;
  const canFert3 = st.testMode || st.money >= fertPrice * 3;

  host.openModal(
    '🌱 Kios Bibit & Tani RT 04',
    `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#57534e;background:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;padding:6px 10px;">
          <span>Saldo: <b>${formatRupiah(st.money)}</b></span>
          <span>Bawa bibit ke <b>Kebun Lahan Usaha</b> untuk ditanam!</span>
        </div>
        ${cropRows}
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
        <button id="btn-market-seed-close" type="button" class="btn-secondary" style="width:100%;">
          Tutup
        </button>
      </div>
    `
  );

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
      host.toast(`🌱 Membeli ${res.quantity}× Bibit ${res.crop?.name ?? 'sayur'}! Siap tanam di Lahan Usaha.`);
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
            Wajib dimiliki agar bisa mulai memancing di Danau Lahan Usaha (buka 06.00–18.00).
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

  host.openModal(
    '🎣 Toko Pancing & Tas RT 04',
    `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#57534e;background:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;padding:6px 10px;">
          <span>Saldo: <b>${formatRupiah(st.money)}</b></span>
          <span>Joran: <b>${rodTier === 0 ? 'Belum Punya' : rodTier === 1 ? 'Pemula' : 'Pro ✨'}</b> · Tas: <b>Lv.${bag.level}</b></span>
        </div>
        ${rodSectionHtml}
        ${bagSectionHtml}
        <button id="btn-market-fish-close" type="button" class="btn-secondary" style="width:100%;">
          Tutup
        </button>
      </div>
    `
  );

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
    host.toast('🎣 Joran Pancing Pemula terbeli! Sekarang kamu bisa mancing di Danau Lahan Usaha.');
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
