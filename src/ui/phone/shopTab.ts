import { visitsUnlocked } from '../../game/core/visitingCat.ts';
import { agendaIcon, agendaMenu } from './agendaUi.ts';
import { phoneIcon, slimMenu } from './slimControls.ts';
import { evaluateRentVsOperationalCosts } from '../../game/economy/economyBalanceAudit.ts';
// Layar Toko Online di HP Juragan (tab "shop"): furnitur, kamar mandi, dekor & cat,
// renovasi (fasad/taman, ekspansi, fasilitas), dan peliharaan.
// Dipindah dari `JuraganPhoneUI.renderShop` supaya tiap aplikasi HP punya modul
// sendiri (SRP). Isi & perilakunya tidak diubah, hanya pindah file.

import type { FurnitureType, GameState, GlobalUpgradeType, RoomState, WallPaintId } from '../../types.ts';
import {
  EXTERIOR_PAINT_CATALOG,
  formatRp,
  FURNITURE_CATALOG,
  GLOBAL_UPGRADES,
  KOS_THEME_CATALOG,
  SIDE_BUSINESS_CATALOG,
  WALL_PAINT_CATALOG,
  YARD_DECOR_CATALOG,
} from '../../data/data.ts';
import { getCurrentPlayerLevel } from '../../story/story.ts';

import { escapeHtml } from '../html.ts';
import {
  estimateFurniturePayback,
  estimateGlobalUpgradePayback,
  estimatePaintPayback,
  estimateThemePayback,
  formatPaybackCompact,
  formatPaybackShort,
  FULL_OCCUPANCY_NOTE,
} from '../../game/economy/renovationPayback.ts';
import {
  compareFurnitureUpgrade,
  compareGlobalUpgrade,
  comparePaintUpgrade,
} from '../../game/economy/upgradeComparison.ts';
import { getBagStatus } from '../../game/sideZone/bagRules.ts';
import { DECOR_PLANT_PRICES, computeOnlinePrice, getPendingOnlineOrderCount, hasPendingOnlineOrder } from '../../game/sideZone/marketRules.ts';
import {
  getDaysUntilFleaMarket,
  getWeekendFleaMarketOffers,
  isWeekendFleaMarketDay,
} from '../../game/economy/fleaMarket.ts';
import {
  canBuyToolUpgrade,
  isToolUpgradeOwned,
  toolOffer,
  type ToolUpgradeId,
} from '../../game/core/automationUpgrades.ts';
import {
  blockBFloor1Filled,
  canBuildBlockBFloor2,
  canBuildFloor2,
  canBuildLift,
  canBuyFasadMewah,
  canBuyRakSepatu,
  canBuyTamanMewah,
  canBuyWifiPro,
  canOpenBlockB,
  canOpenLaundry,
  canUpgradeLaundryMewah,
  canUseKosTheme,
  ESSENTIAL_FURNITURE_SUMMARY,
  floor2RoomsFilled,
  getUpgradeRequirements,
  isBuildingPainted,
  isHiddenUpgrade,
  occupiedCount,
} from '../../game/progressionRules.ts';

export type ShopCategoryTab = 'cari' | 'furnitur' | 'kamar_mandi' | 'dekorasi' | 'dekor_cat' | 'renovasi' | 'peliharaan' | 'staf';

export { renderStaffApp } from './staffTab.ts';

export type RenovasiFilter = 'kategori' | 'all' | 'fasad' | 'tema' | 'taman' | 'ekspansi' | 'fasilitas';

export interface ShopTabView {
  shopCategory: ShopCategoryTab;
  /** Indeks kamar tujuan belanja (sudah dijepit ke rentang kamar oleh shell). */
  shopRoomIdx: number;
  renovasiFilter: RenovasiFilter;
  showShopGuide: boolean;
  showInstalledItems?: boolean;
}

function renderShoppingBudget(st: GameState): string {
  if (st.testMode || !st.rooms.some(r => r.tenant)) return '';
  const { totalCostPerCycle } = evaluateRentVsOperationalCosts(st);
  const available = st.money - totalCostPerCycle;
  return `<div class="hp-card" data-shop-reserve>
    <b>${available < 0 ? 'Cadangan kurang ' + formatRp(-available) : 'Anggaran belanja ' + formatRp(available)}</b>
    <br><small>Sisihkan ${formatRp(totalCostPerCycle)} untuk biaya 10 hari sebelum belanja tambahan.</small>
  </div>`;
}

/** HTML layar Toko Online sesuai kategori aktif. */
export function renderShopTab(st: GameState, view: ShopTabView): string {
  const shopRoomIdx = view.shopRoomIdx;
  const activeRoom = st.rooms[shopRoomIdx];
  const ownedCount = (id: FurnitureType) => st.inventory[id] ?? 0;

  const activeReq = activeRoom.tenant?.complaint;
  // Calon penghuni yang menunggu di gerbang juga dianggap meminta barang/cat yang belum ada
  // di kamar kosong, supaya tombol "Beli ..." dari modal calon penghuni langsung bisa dipakai.
  const prospect = !activeRoom.tenant ? st.prospectiveTenant : null;
  const prospectFurn = prospect?.preferredFurniture ?? [];
  const prospectAc = Boolean(prospect && (prospect.needsAC || prospectFurn.includes('ac')));
  const prospectSpringbed = Boolean(prospect && prospectFurn.includes('kasur_mewah'));
  const requestedPaint =
    activeReq && !activeReq.resolved && activeReq.kind === 'paint' && activeRoom.wallPaint !== activeReq.targetPaint
      ? activeReq.targetPaint
      : prospect?.preferredPaint && activeRoom.wallPaint !== prospect.preferredPaint
        ? prospect.preferredPaint
        : null;
  const requestedAc = Boolean(
    (activeReq && !activeReq.resolved && activeReq.kind === 'ac' && !activeRoom.furniture.ac) ||
      (prospectAc && !activeRoom.furniture.ac)
  );
  const requestedSpringbed = Boolean(
    (activeReq && !activeReq.resolved && activeReq.kind === 'kasur_mewah' && !activeRoom.furniture.kasur_mewah) ||
      (prospectSpringbed && !activeRoom.furniture.kasur_mewah)
  );
  const requestedWifiRoom = !st.upgrades.wifi_pro
    ? st.rooms.find(
        (r) => r.tenant?.complaint && !r.tenant.complaint.resolved && r.tenant.complaint.kind === 'wifi_pro'
      )
    : undefined;

  const bathIds: FurnitureType[] = ['kloset', 'shower', 'wastafel'];
  const decorIds: FurnitureType[] = ['karpet', 'tanaman', 'poster'];
  const furnIds: FurnitureType[] = ['kasur', 'kasur_mewah', 'kipas', 'meja', 'meja_bagus', 'lemari', 'ac'];
  const allRoomItemIds: FurnitureType[] = [...furnIds, ...bathIds, ...decorIds];

  const roomOptions = st.rooms
    .map((r, i) => {
      const c = r.tenant?.complaint;
      const hasReq = Boolean(
        c &&
          !c.resolved &&
          ((c.kind === 'paint' && r.wallPaint !== c.targetPaint) ||
            (c.kind === 'ac' && !r.furniture.ac) ||
            (c.kind === 'kasur_mewah' && !r.furniture.kasur_mewah))
      );
      const blk = r.block === 'B' || r.id >= 300 ? 'B' : 'A';
      const fl = typeof r.floor === 'number' ? r.floor : (r.id >= 200 && r.id < 300) || r.id >= 400 ? 2 : 1;
      const filled = allRoomItemIds.filter((fid) => !!r.furniture[fid]).length;
      const dot = r.tenant ? '🟢' : '⚪';
      return `<option value="${i}" ${i === shopRoomIdx ? 'selected' : ''}>${dot} K.${r.id} · Blok ${blk} Lt.${fl} (${filled}/${allRoomItemIds.length})${hasReq ? ' ★' : ''}</option>`;
    })
    .join('');

  const tabs: { id: ShopCategoryTab; label: string; ico: string }[] = [
    { id: 'cari', label: 'Cari barang', ico: '🔎' },
    { id: 'furnitur', label: 'Furnitur', ico: '🛋️' },
    { id: 'kamar_mandi', label: 'K. Mandi', ico: '🚿' },
    { id: 'dekor_cat', label: 'Cat Dinding', ico: '🎨' },
    { id: 'dekorasi', label: 'Dekorasi', ico: '🪴' },
    { id: 'peliharaan', label: 'Peliharaan', ico: '🐱' },
  ];
  const activeShopCat: ShopCategoryTab =
    view.shopCategory === 'renovasi' || view.shopCategory === 'staf' ? 'furnitur' : view.shopCategory;
  const tabsHtml = tabs
    .map(
      (t) => `
          <button type="button" class="phone-shop-tab ${activeShopCat === t.id ? 'active' : ''}" data-shop-cat="${t.id}">
            <span>${t.ico}</span> ${t.label}
          </button>
        `
    )
    .join('');

  const furnIcons: Record<FurnitureType, string> = {
    kasur: '🛏️',
    kasur_mewah: '🛌',
    kipas: '🌀',
    meja: '🪑',
    meja_bagus: '💻',
    lemari: '🚪',
    ac: '❄️',
    kloset: '🚽',
    shower: '🚿',
    wastafel: '🚰',
    karpet: '🧶',
    tanaman: '🪴',
    poster: '🖼️',
  };

  const shortName: Record<FurnitureType, string> = {
    kasur: 'Kasur Busa', kasur_mewah: 'Springbed', kipas: 'Kipas Berdiri',
    meja: 'Meja Belajar', meja_bagus: 'Meja Estetik', lemari: 'Lemari Kayu',
    ac: 'AC ½ PK', kloset: 'Kloset Duduk', shower: 'Shower', wastafel: 'Wastafel',
    karpet: 'Karpet Bulu', tanaman: 'Monstera', poster: 'Lukisan',
  };

  const upgradeHint = (id: FurnitureType): string | null => {
    if (id === 'kasur_mewah' && activeRoom.furniture.kasur) return 'UPGRADE KASUR';
    if (id === 'meja_bagus' && activeRoom.furniture.meja) return 'UPGRADE MEJA';
    if (id === 'ac' && activeRoom.furniture.kipas) return 'UPGRADE KIPAS';
    return null;
  };

  const renderCatalogCards = (ids: FurnitureType[]) => {
    const items = FURNITURE_CATALOG.filter((c) => ids.includes(c.id));
    const buyable = items.filter((item) => !activeRoom.furniture[item.id]);
    const installed = items.filter((item) => !!activeRoom.furniture[item.id]);
    const showInstalled = !!view.showInstalledItems;

    const pendingOrdersCount = getPendingOnlineOrderCount(st);
    const shippingBannerHtml = `
      <div style="font-size:11px;line-height:1.35;padding:7px 10px;border-radius:10px;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;margin-bottom:8px;">
        🚚 <b>Besok pagi +15% · Instan +30%</b>. Beli langsung tanpa ongkir di <b>Pasar RT 04</b>!${
          pendingOrdersCount > 0
            ? ` <span style="display:inline-block;margin-left:4px;padding:1px 6px;border-radius:999px;background:#fb923c;color:#fff;font-weight:700;">📦 ${pendingOrdersCount} dikirim</span>`
            : ''
        }
      </div>
    `;

    const buyableHtml =
      buyable.length > 0
        ? `
          <div class="shop-grid-2">
            ${buyable
              .map((item) => {
                const stock = ownedCount(item.id);
                const onlineQuote = computeOnlinePrice(item.price);
                const canBuy = st.testMode || st.money >= onlineQuote.totalPrice;
                const upgTag = upgradeHint(item.id);
                const isProspectWish = (() => {
                  if (!prospect) return false;
                  const wishes = [...prospectFurn];
                  if (prospect.needsAC && !wishes.includes('ac')) wishes.push('ac');
                  return wishes.some((fId) => {
                    const satisfied =
                      Boolean(activeRoom.furniture[fId]) ||
                      (fId === 'kasur' && Boolean(activeRoom.furniture.kasur_mewah)) ||
                      (fId === 'meja' && Boolean(activeRoom.furniture.meja_bagus)) ||
                      (fId === 'kipas' && Boolean(activeRoom.furniture.ac));
                    if (satisfied) return false;
                    return (
                      fId === item.id ||
                      (fId === 'kasur' && item.id === 'kasur_mewah') ||
                      (fId === 'meja' && item.id === 'meja_bagus') ||
                      (fId === 'kipas' && item.id === 'ac')
                    );
                  });
                })();
                const isTenantReq = Boolean(
                  activeReq &&
                    !activeReq.resolved &&
                    ((item.id === 'ac' && activeReq.kind === 'ac') ||
                      (item.id === 'kasur_mewah' && activeReq.kind === 'kasur_mewah'))
                );
                const isReqItem =
                  (item.id === 'ac' && requestedAc) ||
                  (item.id === 'kasur_mewah' && requestedSpringbed) ||
                  isProspectWish;
                const reqTagText = isTenantReq ? `Diminta K.${activeRoom.id}` : `Diminta Calon K.${activeRoom.id}`;
                const needsWaRequest =
                  !st.testMode &&
                  stock === 0 &&
                  ((item.id === 'ac' && !requestedAc) || (item.id === 'kasur_mewah' && !requestedSpringbed));
                const payback = formatPaybackCompact(
                  estimateFurniturePayback(st, activeRoom, item.id, onlineQuote.totalPrice)
                );
                const compareLine = compareFurnitureUpgrade(st, activeRoom, item.id).line;
                const pending = hasPendingOnlineOrder(st, 'furniture', item.id, shopRoomIdx);
                let btnHtml = '';
                if (stock > 0) {
                  btnHtml = `<button type="button" class="phone-shop-btn stock shop-grid-cta" data-shop-stock="${item.id}">Pasang (${stock})</button>`;
                } else if (pending) {
                  btnHtml = `<button type="button" class="phone-shop-btn locked shop-grid-cta" disabled>📦 Dipesan (Besok)</button>`;
                } else if (needsWaRequest) {
                  btnHtml = `<button type="button" class="phone-shop-btn locked shop-grid-cta" disabled>Tunggu Request WA</button>`;
                } else {
                  btnHtml = `<button type="button" class="phone-shop-btn ${canBuy ? 'buy' : 'locked'} shop-grid-cta${upgTag ? ' is-upg' : ''}" data-shop-buy="${item.id}" ${canBuy ? '' : 'disabled'}>${canBuy ? `Pesan ${formatRp(onlineQuote.totalPrice)}` : `Saldo kurang · ${formatRp(onlineQuote.totalPrice)}`}</button>`;
                }
                return `
                  <details data-product-name="${escapeHtml(item.name)}" data-phone-section="product-${item.id}" class="shop-grid-card${upgTag ? ' is-upgrade' : ''}${isReqItem ? ' shop-requested' : ''}">
                    <summary>
                      <span class="slim-art art-${item.id}" aria-hidden="true"><span>${furnIcons[item.id]}</span></span>
                      <b>${shortName[item.id]}</b>
                      <span class="slim-price">${stock > 0 ? `Pasang (${stock})` : pending ? 'Dipesan' : formatRp(onlineQuote.totalPrice)}</span>
                    </summary>
                    <div class="slim-product">
                      ${isReqItem ? `<span class="shop-grid-tag req">${reqTagText}</span>` : needsWaRequest ? `<span class="shop-grid-tag upg">Khusus Request WA</span>` : upgTag ? `<span class="shop-grid-tag upg">${upgTag}</span>` : ''}
                      <div class="shop-grid-name">${item.name}</div>
                      <span class="shop-grid-rent">+${formatRp(item.rentBonus * 4)}/10 hr</span>
                      <span class="shop-grid-payback" style="font-size:var(--label);line-height:1.25;color:#0f766e;text-align:center;">${payback}</span>
                      ${compareLine ? `<span class="shop-grid-compare" style="font-size:var(--label);line-height:1.25;color:#1d4ed8;text-align:center;">${escapeHtml(compareLine)}</span>` : ''}
                      ${btnHtml}
                    </div>
                  </details>
                `;
              })
              .join('')}
          </div>
        `
        : `<div class="shop-all-done">✓ Semua item kategori ini sudah terpasang di K.${activeRoom.id}!</div>`;

    const installedHtml =
      installed.length > 0
        ? `
          <div class="shop-installed-drawer">
            <button type="button" class="shop-installed-head" data-shop-toggle-installed="1">
              <span>✓ Sudah Terpasang (${installed.length})</span>
              <span>${showInstalled ? '▴ Tutup' : '▾ Lihat'}</span>
            </button>
            ${
              showInstalled
                ? `<div class="shop-installed-pills">${installed
                    .map((it) => `<span class="shop-installed-pill">${furnIcons[it.id] || '✓'} ${it.name}</span>`)
                    .join('')}</div>`
                : ''
            }
          </div>
        `
        : '';

    return `${buyableHtml}${installedHtml}
      <details class="hp-card shop-facts" data-phone-section="delivery">
        <summary>Ongkir +15% · Tiba besok${pendingOrdersCount ? ` · ${pendingOrdersCount} dikirim` : ''}</summary>
        ${shippingBannerHtml}
        <div class="shop-payback-note">Estimasi balik modal dari kenaikan sewa aktual — ${FULL_OCCUPANCY_NOTE}</div>
      </details>`;
  };

  const renderFleaMarketSection = (): string => {
    if (!isWeekendFleaMarketDay(st.day)) {
      const daysLeft = getDaysUntilFleaMarket(st.day);
      return `<div style="margin-bottom:8px;padding:7px 10px;border-radius:10px;background:#fefce8;border:1px solid #fde047;color:#854d0e;font-size:11px;">🏷️ <b>Pasar Loak Akhir Pekan RT 04</b> buka Sabtu–Minggu (${daysLeft} hari lagi · diskon 35–50% furnitur bekas &amp; dekor kolektor).</div>`;
    }
    const offers = getWeekendFleaMarketOffers(st);
    if (offers.length === 0) return '';
    const cards = offers
      .map((o) => {
        const canAfford = st.testMode || st.money >= o.price;
        const alreadyInRoom = o.kind === 'furniture' && Boolean(activeRoom.furniture[o.itemId as FurnitureType]);
        const disabled = o.bought || alreadyInRoom || !canAfford;
        const btnLabel = o.bought
          ? 'Terbeli ✓'
          : alreadyInRoom
            ? `Sudah Ada di K.${activeRoom.id}`
            : canAfford
              ? `Beli ${formatRp(o.price)}`
              : 'Saldo Kurang';
        return `
          <div style="padding:7px 9px;border-radius:9px;background:#fff;border:1px solid #fed7aa;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="min-width:0;">
              <div style="font-size:11.5px;font-weight:700;color:#7c2d12;">${escapeHtml(o.name)} <span style="background:#ef4444;color:#fff;padding:1px 5px;border-radius:999px;font-size:9.5px;">−${o.discountPct}%</span></div>
              <div style="font-size:10px;color:#9a3412;"><s>${formatRp(o.originalPrice)}</s> → <b>${formatRp(o.price)}</b> · ${escapeHtml(o.note)}</div>
            </div>
            <button data-flea-buy="${o.id}" class="phone-shop-btn ${o.bought ? 'done' : disabled ? 'locked' : 'buy'}" style="padding:5px 8px;font-size:10.5px;white-space:nowrap;" ${disabled ? 'disabled' : ''}>${btnLabel}</button>
          </div>
        `;
      })
      .join('');
    return `
      <div style="margin-bottom:10px;padding:9px 10px;border-radius:11px;background:linear-gradient(135deg,#fff7ed,#fef3c7);border:1px solid #fb923c;">
        <div style="font-size:12px;font-weight:800;color:#9a3412;margin-bottom:6px;">🏷️ Pasar Loak Akhir Pekan RT 04 — Diskon 35–50%!</div>
        <div style="display:flex;flex-direction:column;gap:6px;">${cards}</div>
      </div>
    `;
  };

  const ctx: ShopSectionCtx = { st, view, activeRoom, requestedPaint, requestedAc, requestedWifiRoom, renderCatalogCards, decorIds };
  let bodyHtml = '';
  if (activeShopCat === 'cari') {
    bodyHtml = `<div class="catalog-options">
        <input type="search" data-hp-filter="product" placeholder="Cari furnitur atau cat" aria-label="Cari furnitur atau cat">
        <select data-hp-filter="need" aria-label="Kebutuhan kamar">
          <option value="">Semua barang</option><option value="requested">Diminta penghuni</option>
        </select>
      </div>
      <p hidden data-empty-catalog>Tidak ada barang yang cocok untuk kamar ini.</p>
      ${renderCatalogCards(allRoomItemIds)}${renderPaintSection(ctx)}`;
  } else if (activeShopCat === 'furnitur') {
    bodyHtml = `${renderCatalogCards(furnIds)}${renderFleaMarketSection()}`;
  } else if (activeShopCat === 'kamar_mandi') {
    bodyHtml = renderCatalogCards(bathIds);
  } else if (activeShopCat === 'dekor_cat') {
    bodyHtml = renderPaintSection(ctx);
  } else if (activeShopCat === 'dekorasi') {
    bodyHtml = `${renderCatalogCards(decorIds)}${renderFleaMarketSection()}`;
  } else if (activeShopCat === 'peliharaan') {
    bodyHtml = renderShopPetSection(ctx);
  }

  const shopGuideHtml = view.showShopGuide
    ? `
        <div class="phone-guide-card shop-guide-card">
          <h4>Panduan Toko Online</h4>
          <ul class="phone-guide-list">
            <li><b>1. Pilih Kamar:</b> Pilih kamar lewat menu dropdown di atas (kamar kosong butuh Kasur dulu biar bisa dihuni).</li>
            <li><b>2. Pesan / Beli:</b> Pilih pengiriman ke gudang saat memesan. Reguler tiba besok pagi (+15%), Instan langsung masuk (+30%). Di Pasar RT 04 bebas ongkir.</li>
            <li><b>3. Pasang ke Kamar:</b> Ketuk tombol <b>Pasang</b> di kartu barang untuk kamar terpilih, atau lewat HP → Kamar Kos.</li>
            <li><b>4. Renovasi &amp; Staf:</b> Sekarang punya aplikasi sendiri di Beranda HP Juragan supaya lebih lega.</li>
          </ul>
          <button type="button" class="phone-guide-btn" id="btn-dismiss-shop-guide">Tutup Panduan</button>
        </div>
      `
    : '';

  return `
      <div class="phone-app-header shop-header">
        ${phoneIcon('shop')}
        <div class="phone-header-copy">
          <div class="wa-chat-name">Toko Online</div>
          <div class="wa-chat-sub">${formatRp(st.money)}</div>
        </div>
        <button id="btn-toggle-shop-guide" type="button" aria-label="Panduan Toko">${phoneIcon('info')}</button>
      </div>
      <div class="slim-tools">
        ${slimMenu('Kategori', (tabs.find(t => t.id === activeShopCat)?.label ?? 'Kategori') + phoneIcon('down'), tabsHtml)}
        ${activeShopCat !== 'peliharaan' ? `
          <label class="slim-target">K. ${activeRoom.id} ${phoneIcon('down')}
            <select id="phone-shop-room-select" aria-label="Pilih Kamar Tujuan">${roomOptions}</select>
          </label>` : ''}
      </div>
      <div class="phone-scroll-body phone-shop-body">
        ${shopGuideHtml}
        ${bodyHtml}
        ${renderShoppingBudget(st)}
      </div>
    `;
}

/** Aplikasi Renovasi Kos terpisah di Beranda HP. */
export function renderRenovasiApp(st: GameState, view: ShopTabView): string {
  const filter = view.renovasiFilter;
  if (filter === 'kategori') {
    const tiles = RENOVATION_TILES.map(([key, icon, label]) =>
      `<button type="button" data-renov-filter="${key}">${agendaIcon(icon)}<span>${label}</span></button>`
    ).join('');
    return `<div class="phone-app-header" data-agenda="renov">
        ${agendaIcon('paint')}
        <div class="agenda-copy">Renovasi<small>${formatRp(st.money)}</small></div>
        ${agendaMenu('Anggaran', 'info', `<div class="renov-info">${renovationBudget(st)}</div>`)}
      </div>
      <div class="phone-scroll-body agenda-body compact remodel">
        <div class="renov-tiles">${tiles}</div>
      </div>`;
  }
  const activeRoom = st.rooms[view.shopRoomIdx] ?? st.rooms[0];
  const requestedWifiRoom = !st.upgrades.wifi_pro
    ? st.rooms.find(r => r.tenant?.complaint && !r.tenant.complaint.resolved && r.tenant.complaint.kind === 'wifi_pro')
    : undefined;
  const ctx: ShopSectionCtx = {
    st,
    view,
    activeRoom,
    requestedPaint: null,
    requestedAc: false,
    requestedWifiRoom,
    renderCatalogCards: () => '',
    decorIds: [],
  };
  const categories = Object.entries(RENOVATION_LABELS).map(([key, title]) =>
    `<button class="agenda-card" data-renov-filter="${key}" aria-pressed="${key === filter}">${title}</button>`
  ).join('');
  return `
    <div class="phone-app-header" data-agenda="renov">
      ${agendaIcon('paint')}
      <div class="agenda-copy">Renovasi Kos<small>${formatRp(st.money)}</small></div>
      ${agendaMenu('Kategori', 'filter', categories)}
    </div>
    <div class="phone-scroll-body agenda-body compact remodel">
      <select class="renov-options" data-hp-filter="renov" aria-label="Saring renovasi">
        <option value="">${filter === 'all' ? 'Semua renovasi' : RENOVATION_LABELS[filter]}</option>
        <option value="buy">Bisa dibeli</option>
        <option value="new">Belum terpasang</option>
      </select>
      <p hidden data-empty-catalog>Belum ada yang cocok di kategori ini.</p>
      ${renderShopRenovasiSection(ctx)}
      <details class="mini-fold"><summary>Anggaran &amp; estimasi</summary>${renovationBudget(st)}</details>
    </div>`;
}

function renovationBudget(st: GameState): string {
  return `${renderShoppingBudget(st)}
    <p>Estimasi balik modal dari kenaikan sewa aktual · ${FULL_OCCUPANCY_NOTE}</p>`;
}

const RENOVATION_TILES: readonly [RenovasiFilter, Parameters<typeof agendaIcon>[0], string][] = [
  ['fasad', 'paint', 'Cat &amp; Fasad'], ['tema', 'home', 'Tema Kos'],
  ['taman', 'water', 'Taman'], ['ekspansi', 'map', 'Ekspansi'],
  ['fasilitas', 'bolt', 'Fasilitas'], ['all', 'book', 'Semua'],
];

const RENOVATION_LABELS: Record<RenovasiFilter, string> = {
  kategori: 'Pilih kategori',
  all: 'Semua', fasad: 'Cat &amp; Fasad', tema: 'Tema Kos',
  taman: 'Taman &amp; Hiasan', ekspansi: 'Ekspansi', fasilitas: 'Fasilitas',
};

function renovationTitle(icon: Parameters<typeof agendaIcon>[0], name: string, cost: string) {
  return `<summary class="agenda-card">
    <span class="agenda-tile">${agendaIcon(icon)}</span>
    <span class="agenda-copy">${name}<small>${cost}</small></span>${agendaIcon('next')}
  </summary>`;
}

function themePreviewHex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

function renderKosThemeCardsHtml(st: GameState): string {
  const playerLvl = st.testMode ? 10 : getCurrentPlayerLevel(st);
  const hasFloor2 = Boolean(st.upgrades.lantai_2);
  const floor2Full = floor2RoomsFilled(st);
  const unlockedThemes = st.unlockedThemes ?? ['klasik'];
  const activeTheme = st.kosTheme ?? 'klasik';
  return KOS_THEME_CATALOG.map((t) => {
    const isKlasik = t.id === 'klasik';
    const isOwned = isKlasik || unlockedThemes.includes(t.id);
    const isActive = activeTheme === t.id;
    const needsThemePre = !isKlasik && !canUseKosTheme(st) && !st.testMode;
    const isLocked = !isKlasik && (needsThemePre || playerLvl < t.unlockLevel);
    const canBuy = !isLocked && (isOwned || st.testMode || st.money >= t.price);
    const lockText = !hasFloor2 && !st.testMode
      ? 'Terkunci · Bangun Lantai 2 dulu'
      : !floor2Full && !st.testMode
        ? 'Terkunci · Penuhi Kamar 201–203'
        : `Terkunci (Lv.${t.unlockLevel})`;
    const previewStateClass = isActive ? 'is-active' : isLocked ? 'is-locked' : '';
    const previewStateLabel = isActive ? 'Aktif' : isLocked ? 'Terkunci' : '';
    const previewColors =
      `--theme-preview-wall:${themePreviewHex(t.wallHex)};` +
      `--theme-preview-roof:${themePreviewHex(t.roofHex)};` +
      `--theme-preview-lis:${themePreviewHex(t.fasciaHex)};`;
    return `
      <details data-phone-section="theme-${t.id}" data-owned="${isOwned}" class="renov-item ${isActive ? 'installed' : ''}">
        ${renovationTitle('home', t.name, isActive ? 'Aktif' : isOwned ? 'Dimiliki' : formatRp(t.price))}
        <span class="phone-renov-tag tag-fasad">${isKlasik ? 'Tema Bawaan' : `Tema Fasad · ${needsThemePre ? 'Syarat Lt.2 Penuh' : `Lv.${t.unlockLevel}`}`}</span>
        <div class="phone-theme-preview ${previewStateClass}" data-theme-preview="${t.id}" style="${previewColors}" role="img" aria-label="Pratinjau warna ${escapeHtml(t.name)}: dinding, genteng, dan lis${isActive ? ', aktif' : isLocked ? ', terkunci' : ''}">
          <div class="phone-theme-preview-scene" aria-hidden="true">
            <div class="phone-theme-preview-roof"></div>
            <div class="phone-theme-preview-wall"><span class="phone-theme-preview-window"></span><span class="phone-theme-preview-door"></span></div>
            <div class="phone-theme-preview-lis"></div>
          </div>
          <div class="phone-theme-preview-legend" aria-hidden="true">
            <span><i class="preview-wall-key"></i>Dinding</span>
            <span><i class="preview-roof-key"></i>Genteng</span>
            <span><i class="preview-lis-key"></i>Lis</span>
          </div>
          ${previewStateLabel ? `<span class="phone-theme-preview-state" aria-hidden="true">${previewStateLabel}</span>` : ''}
        </div>
        <div class="phone-shop-card-meta">${t.description}</div>
        <div class="phone-shop-card-meta" style="color:#0f766e;">${formatPaybackCompact(estimateThemePayback(st, t.id))}</div>
        <button data-kos-theme="${t.id}" class="phone-shop-btn ${isActive ? 'done' : isLocked ? 'locked' : canBuy ? 'buy' : 'locked'}" ${isActive || !canBuy ? 'disabled' : ''}>
          ${isActive ? 'Aktif ✓' : isLocked ? lockText : isOwned ? 'Pakai Tema' : formatRp(t.price)}
        </button>
      </details>
    `;
  }).join('');
}

/** Aplikasi Tema Kos (fallback jika masih dibuka langsung). */
export function renderKosThemeApp(st: GameState): string {
  return `
    <div class="phone-app-header" data-agenda="renov">
      ${agendaIcon('home')}<div class="agenda-copy">Tema Fasad Kos<small>${formatRp(st.money)}</small></div>
    </div>
    <div class="phone-scroll-body agenda-body compact remodel">${renderKosThemeCardsHtml(st)}</div>`;
}

interface ShopSectionCtx {
  st: GameState;
  view: ShopTabView;
  activeRoom: RoomState;
  requestedPaint: WallPaintId | null | undefined;
  requestedAc: boolean;
  requestedWifiRoom: RoomState | undefined;
  renderCatalogCards: (ids: FurnitureType[]) => string;
  decorIds: FurnitureType[];
}

function renderPaintSection({ st, activeRoom, requestedPaint }: ShopSectionCtx): string {
    const prospectPaint = !activeRoom.tenant && st.prospectiveTenant?.preferredPaint === requestedPaint;
    const paintHtml = WALL_PAINT_CATALOG.map((p) => {
      const isCurrent = activeRoom.wallPaint === p.id;
      const isReqPaint = p.id === requestedPaint;
      const canBuy = !isCurrent && st.money >= p.price;
      const paybackShort = formatPaybackShort(estimatePaintPayback(st, activeRoom, p.id));
      const paintCompareLine = comparePaintUpgrade(st, activeRoom, p.id).line;
      return `
          <details data-phone-section="paint-${p.id}" class="shop-grid-card paint-option${isReqPaint ? ' shop-requested' : ''}"${isReqPaint ? ' open' : ''}>
            <summary>
              <span class="paint-swatch" style="background:${p.cssHex};"></span>
              <b>${escapeHtml(p.name)}</b>
              <span class="slim-price">${isCurrent ? 'Aktif' : p.price === 0 ? 'Gratis' : formatRp(p.price)}</span>
              ${isReqPaint ? `<span class="shop-req-badge">${prospectPaint ? `Diminta Calon K.${activeRoom.id}` : `Diminta K.${activeRoom.id}`}</span>` : ''}
            </summary>
            <div class="slim-product">
              <small class="phone-paint-payback">${paybackShort}</small>
              ${paintCompareLine ? `<small class="phone-paint-compare">${escapeHtml(paintCompareLine)}</small>` : ''}
              <button class="phone-paint-chip${isCurrent ? ' active' : ''}${isReqPaint ? ' shop-requested' : ''}" data-shop-paint="${p.id}" ${isCurrent || !canBuy ? 'disabled' : ''}>
                ${isCurrent ? 'Sudah dipakai' : !canBuy ? 'Saldo kurang' : `Pakai · ${formatRp(p.price)}`}
              </button>
            </div>
          </details>
        `;
    }).join('');
    return `
        <div class="phone-sub-heading" style="margin-top:2px;">Cat Dinding K.${activeRoom.id}</div>
        <div class="phone-paint-grid shop-grid-2">${paintHtml}</div>
        <details class="hp-card shop-facts"><summary>Estimasi balik modal</summary>${FULL_OCCUPANCY_NOTE}</details>
      `;
}

function renderShopRenovasiSection(ctx: ShopSectionCtx): string {
  const { st, view, activeRoom, requestedPaint, requestedAc, requestedWifiRoom, renderCatalogCards, decorIds } = ctx;
    const curBiz = st.sideBusiness === 'laundry' ? SIDE_BUSINESS_CATALOG.find((b) => b.id === 'laundry') : undefined;
    const blockBFloor1Rooms = st.rooms.filter((r) => (r.block ?? 'A') === 'B' && r.floor === 1);
    const blockBFloor1Total = Math.max(blockBFloor1Rooms.length, 3);
    const laundryBizReqs = curBiz
      ? []
      : [
          { met: Boolean(st.upgrades.lahan_baru), label: 'Lahan Blok B sudah dibeli' },
          {
            met: blockBFloor1Filled(st),
            label: st.upgrades.lahan_baru
              ? `Kamar Lt.1 Blok B (301–303) penuh (${occupiedCount(blockBFloor1Rooms)}/${blockBFloor1Total})`
              : 'Kamar Lt.1 Blok B (301–303) penuh (0/3)',
          },
          { met: Boolean(st.staffHired), label: 'Penjaga Kos (Kang Ujang) sudah direkrut' },
        ];
    const showLaundryReqBox = laundryBizReqs.some((r) => !r.met);
    const laundryReqHtml = showLaundryReqBox
      ? `<div class="phone-req-list">${laundryBizReqs
          .map(
            (r) =>
              `<div class="phone-req-item ${r.met ? 'met' : 'unmet'}"><span>${r.met ? '✓' : '✗'}</span><span>${r.label}</span></div>`,
          )
          .join('')}</div>`
      : '';
    const bizCanOpen = Boolean(curBiz) || canOpenLaundry(st);
    const bizCardHtml = `
          <details data-phone-section="reno-laundry" class="renov-item ${curBiz ? 'installed' : ''}">
            ${renovationTitle('wash', 'Laundry Kiloan Blok B', curBiz ? 'Kelola' : bizCanOpen ? 'Buka usaha' : 'Lihat syarat')}
            <span class="phone-renov-tag tag-ekspansi">Ekspansi</span>
            <div class="phone-shop-card-meta">${curBiz ? curBiz.name : 'Usaha sampingan di depan Blok B'}</div>
            ${laundryReqHtml}
            <button id="phone-shop-side-biz" class="phone-shop-btn ${curBiz ? 'install' : bizCanOpen ? 'buy' : 'locked'}" ${bizCanOpen ? '' : 'disabled'}>${curBiz ? 'Kelola' : bizCanOpen ? 'Buka Usaha' : 'Syarat Belum Lengkap'}</button>
          </details>
        `;
    const upgCategoryOf = (id: GlobalUpgradeType): 'fasad' | 'taman' | 'ekspansi' | 'fasilitas' => {
      if (id === 'fasad_mewah') return 'fasad';
      if (id === 'taman_mewah' || id === 'kolam_mewah') return 'taman';
      if (
        id === 'lantai_2' ||
        id === 'lahan_baru' ||
        id === 'blok_b_lantai_2' ||
        id === 'lift' ||
        id === 'laundry_mewah'
      ) {
        return 'ekspansi';
      }
      return 'fasilitas';
    };
    const rf = view.renovasiFilter;
    // Aturan progresi: Blok B butuh Lantai 2 dibangun + kamar Lt.2 Blok A penuh.
    const blockBUnlocked = canOpenBlockB(st);
    const requestedRakRoom = !st.upgrades.rak_sepatu
      ? st.rooms.find(
          (r) => r.tenant?.complaint && !r.tenant.complaint.resolved && r.tenant.complaint.kind === 'rak_sepatu'
        )
      : undefined;
    const filteredUpgrades = GLOBAL_UPGRADES.filter(
      (u) => !isHiddenUpgrade(u.id) && (rf === 'all' || upgCategoryOf(u.id) === rf)
    );
    const upgCards = filteredUpgrades.map((upg) => {
      const bought = st.upgrades[upg.id];
      const buyOnSiteOnly = upg.id === 'lahan_baru' && !bought;
      const needsWifiPre = upg.id === 'wifi_pro' && !canBuyWifiPro(st);
      const needsRakPre = upg.id === 'rak_sepatu' && !canBuyRakSepatu(st);
      const needsTamanPre = upg.id === 'taman_mewah' && !canBuyTamanMewah(st);
      const needsFasadPre = upg.id === 'fasad_mewah' && !canBuyFasadMewah(st);
      const needsZone2 = upg.id === 'kolam_mewah' && !st.upgrades.lahan_baru;
      // Lantai 2 Blok A: wajib kamar dasar penuh + furnitur dasar lengkap (aturan 1).
      const needsFloor2Pre = upg.id === 'lantai_2' && !canBuildFloor2(st);
      // Lantai 2 Blok B: wajib Blok B Lt.1 penuh (aturan 2).
      const needsBlockBPre = upg.id === 'blok_b_lantai_2' && !canBuildBlockBFloor2(st);
      const needsLiftPre = upg.id === 'lift' && !canBuildLift(st);
      const needsLaundryPre = upg.id === 'laundry_mewah' && !canUpgradeLaundryMewah(st);
      const lockedByPre =
        needsWifiPre ||
        needsRakPre ||
        needsTamanPre ||
        needsFasadPre ||
        needsZone2 ||
        needsFloor2Pre ||
        needsBlockBPre ||
        needsLiftPre ||
        needsLaundryPre ||
        buyOnSiteOnly;
      const canBuy = !bought && !lockedByPre && st.money >= upg.price;
      const cat = upgCategoryOf(upg.id);
      const btnText = bought
        ? 'Dimiliki'
        : buyOnSiteOnly
          ? blockBUnlocked
            ? 'Beli di Papan Lahan Sebelah'
            : 'Syarat Belum Lengkap'
          : needsWifiPre
            ? 'Tunggu Komplain WiFi'
            : needsRakPre
              ? 'Tunggu Diminta Anak Kos'
              : needsTamanPre
                ? 'Cat Bangunan Dulu'
                : needsFasadPre
                  ? 'Syarat Belum Lengkap'
                  : needsZone2
                    ? 'Buka Blok B Dulu'
                    : needsFloor2Pre
                      ? 'Syarat Belum Lengkap'
                      : needsBlockBPre
                        ? 'Syarat Belum Lengkap'
                        : needsLiftPre
                          ? 'Syarat Belum Lengkap'
                          : needsLaundryPre
                            ? 'Syarat Belum Lengkap'
                            : canBuy ? formatRp(upg.price) : `Saldo kurang · ${formatRp(upg.price)}`;
      const reqs = bought ? [] : getUpgradeRequirements(st, upg.id);
      const showReqBox = reqs.length > 0 && reqs.some((r) => !r.met);
      const needsEssentialsHint =
        showReqBox &&
        (upg.id === 'lantai_2' || upg.id === 'lahan_baru' || upg.id === 'blok_b_lantai_2');
      const reqListHtml = showReqBox
        ? `<div class="phone-req-list">${reqs
            .map(
              (r) =>
                `<div class="phone-req-item ${r.met ? 'met' : 'unmet'}"><span>${r.met ? '✓' : '✗'}</span><span>${r.label}</span></div>`,
            )
            .join('')}${
            needsEssentialsHint
              ? `<div class="phone-req-note">5 pokok: ${ESSENTIAL_FURNITURE_SUMMARY}</div>`
              : ''
          }</div>`
        : '';
      const reqRoomForUpg =
        upg.id === 'wifi_pro'
          ? requestedWifiRoom
          : upg.id === 'rak_sepatu'
            ? requestedRakRoom
            : undefined;
      const isReqUpg = Boolean(reqRoomForUpg);
      const icon = cat === 'taman' ? 'water' : cat === 'fasilitas' ? 'bolt' : 'home';
      const price = bought ? 'Dimiliki' : formatRp(upg.price);
      const badge = reqRoomForUpg ? `Diminta K.${reqRoomForUpg.id} · ${price}` : price;
      const showLoanHint = upg.id === 'lantai_2' && !bought && !lockedByPre && !canBuy;
      const paybackLine = formatPaybackCompact(estimateGlobalUpgradePayback(st, upg.id));
      const compareLine = compareGlobalUpgrade(st, upg.id).line;
      return `
          <details data-phone-section="reno-upg-${upg.id}" class="renov-item ${bought ? 'installed' : ''}${isReqUpg ? ' shop-requested' : ''}">
            ${renovationTitle(icon, upg.name, badge)}
            <span class="phone-renov-tag tag-${cat}">${RENOVATION_LABELS[cat]}</span>
            <div class="phone-shop-card-meta">+${upg.ratingBonus.toFixed(2)} Rating</div>
            <div class="phone-shop-card-meta" style="color:#0f766e;">${paybackLine}</div>
            ${compareLine ? `<div class="phone-shop-card-meta" style="color:#1d4ed8;">${escapeHtml(compareLine)}</div>` : ''}
            ${reqListHtml}
            <button class="phone-shop-btn ${bought ? 'done' : canBuy ? 'buy' : 'locked'}" data-shop-upg="${upg.id}" ${canBuy ? '' : 'disabled'}>
              ${btnText}
            </button>
            ${showLoanHint ? `<button type="button" class="phone-shop-btn" data-open-bank-loan="1" style="margin-top:4px;background:#eff6ff;color:#1d4ed8;border:1px solid #93c5fd;font-size:10.5px;">🏦 Uang kurang? Pinjam di Bank</button>` : ''}
          </details>
        `;
    }).join('');
    const bonsaiStock = st.plantStock?.bonsai ?? 0;
    const mapleStock = st.plantStock?.maple ?? 0;
    const bonsaiOnlinePrice = computeOnlinePrice(DECOR_PLANT_PRICES.bonsai).totalPrice;
    const mapleOnlinePrice = computeOnlinePrice(DECOR_PLANT_PRICES.maple).totalPrice;
    const canBuyBonsaiOnline = st.testMode || st.money >= bonsaiOnlinePrice;
    const canBuyMapleOnline = st.testMode || st.money >= mapleOnlinePrice;
    const placedPlants = st.customPlants?.length ?? 0;
    const showTaman = rf === 'all' || rf === 'taman';
    const plantCards = showTaman ? `
        <details data-phone-section="plant-bonsai" class="renov-item">
          ${renovationTitle('water', `Pohon Bonsai (${bonsaiStock} stok)`, formatRp(bonsaiOnlinePrice))}
          <span class="phone-renov-tag tag-fasad">Tanaman Hias</span>
          <div class="phone-shop-card-meta">Taruh bebas di halaman · Besok +15% atau Instan +30%</div>
          <div class="phone-card-actions">
            <button data-buy-plant="bonsai" class="phone-shop-btn ${canBuyBonsaiOnline ? 'buy' : 'locked'}" ${canBuyBonsaiOnline ? '' : 'disabled'}>Pesan ${formatRp(bonsaiOnlinePrice)}</button>
            <button data-place-plant="bonsai" class="phone-shop-btn ${bonsaiStock > 0 ? 'install' : 'locked'}" ${bonsaiStock > 0 ? '' : 'disabled'}>Taruh Sini</button>
          </div>
        </details>
        <details data-phone-section="plant-maple" class="renov-item">
          ${renovationTitle('water', `Japanese Maple (${mapleStock} stok)`, formatRp(mapleOnlinePrice))}
          <span class="phone-renov-tag tag-fasad">Tanaman Hias</span>
          <div class="phone-shop-card-meta">Terpasang: ${placedPlants} pohon · Besok +15% atau Instan +30%</div>
          <div class="phone-card-actions">
            <button data-buy-plant="maple" class="phone-shop-btn ${canBuyMapleOnline ? 'buy' : 'locked'}" ${canBuyMapleOnline ? '' : 'disabled'}>Pesan ${formatRp(mapleOnlinePrice)}</button>
            <button data-place-plant="maple" class="phone-shop-btn ${mapleStock > 0 ? 'install' : 'locked'}" ${mapleStock > 0 ? '' : 'disabled'}>Taruh Sini</button>
          </div>
          ${placedPlants > 0 ? `<button id="phone-remove-nearest-plant" class="phone-shop-btn" style="margin-top:5px;width:100%;background:#fee2e2;color:#b91c1c;">Cabut Terdekat</button>` : ''}
        </details>
      ` : '';
    const playerLvl = st.testMode ? 10 : getCurrentPlayerLevel(st);
    const yardDecorCards = showTaman
      ? YARD_DECOR_CATALOG.map((d) => {
          const isOwned = Boolean(st.yardDecor?.[d.id]);
          const isLevelLocked = playerLvl < d.unlockLevel;
          const requiredUpgradeItem = d.requiredUpgrade
            ? GLOBAL_UPGRADES.find((u) => u.id === d.requiredUpgrade)
            : undefined;
          const isUpgradeLocked = Boolean(d.requiredUpgrade && !st.upgrades[d.requiredUpgrade]);
          const isLocked = isLevelLocked || isUpgradeLocked;
          const lockLabel = isLevelLocked ? `Terkunci (Lv.${d.unlockLevel})` : 'Terkunci';
          const canBuy = !isOwned && !isLocked && (st.testMode || st.money >= d.price);
          return `
              <details data-phone-section="reno-yard-${d.id}" class="renov-item ${isOwned ? 'installed' : ''}">
                ${renovationTitle('water', d.name, isOwned ? 'Terpasang' : formatRp(d.price))}
                <span class="phone-renov-tag tag-fasad">Hiasan Halaman · Lv.${d.unlockLevel}</span>
                <div class="phone-shop-card-meta">${d.description}</div>
                ${isUpgradeLocked && requiredUpgradeItem ? `<div class="phone-shop-card-meta" style="color:#b45309;">Syarat: ${escapeHtml(requiredUpgradeItem.name)} dulu</div>` : ''}
                <button data-yard-decor="${d.id}" class="phone-shop-btn ${isOwned ? 'done' : isLocked ? 'locked' : canBuy ? 'buy' : 'locked'}" ${isOwned || !canBuy ? 'disabled' : ''}>
                  ${isOwned ? 'Terpasang' : isLocked ? lockLabel : formatRp(d.price)}
                </button>
              </details>
            `;
        }).join('')
      : '';
    const specialCards = `${yardDecorCards}${plantCards}`;
    const showExtPaint = rf === 'all' || rf === 'fasad';
    const paintItem = EXTERIOR_PAINT_CATALOG.find((p) => p.id === 'krem_cerah') ?? EXTERIOR_PAINT_CATALOG[1];
    const alreadyPainted = isBuildingPainted(st);
    const canBuyPaint = !alreadyPainted && st.money >= paintItem.price;
    const extPaintCardHtml = showExtPaint
      ? `
          <details data-phone-section="reno-paint" class="renov-item ${alreadyPainted ? 'installed' : ''}">
            ${renovationTitle('paint', 'Rapikan &amp; Cat Bangunan Kos', alreadyPainted ? 'Sudah dicat' : formatRp(paintItem.price))}
            <span class="phone-renov-tag tag-fasad">Cat &amp; Fasad</span>
            <div class="phone-shop-card-meta">Bersihkan dinding kusam &amp; cat ulang fasad jadi Krem Hangat rapi (+0.08★)</div>
            <button class="phone-shop-btn ${alreadyPainted ? 'done' : canBuyPaint ? 'buy' : 'locked'}" data-ext-paint="${paintItem.id}" ${canBuyPaint ? '' : 'disabled'}>
              ${alreadyPainted ? 'Sudah Dicat ✓' : formatRp(paintItem.price)}
            </button>
          </details>
        `
      : '';
    const showBizCard = rf === 'all' || rf === 'ekspansi';
    const showBagCard = rf === 'all' || rf === 'fasilitas';
    const bagStatus = getBagStatus(st);
    const bagNext = bagStatus.nextLevel;
    const bagCanBuy = Boolean(bagNext && (st.testMode || st.money >= bagNext.price));
    const bagUpgradeCardHtml = showBagCard
      ? `
          <details data-phone-section="reno-bag" class="renov-item ${bagNext ? '' : 'installed'}">
            ${renovationTitle('swap', bagNext ? `Upgrade ke ${bagNext.name}` : bagStatus.name, bagNext ? formatRp(bagNext.price) : 'Maksimal')}
            <span class="phone-renov-tag tag-fasilitas">Tas Kebun &amp; Danau</span>
            <div class="phone-shop-card-meta">Kapasitas sekarang: <b>${bagStatus.used}/${bagStatus.capacity}</b>${bagNext ? ` → naik jadi <b>${bagNext.capacity} item</b>` : ' (Lv.3 Maksimal)'}</div>
            <button data-upgrade-bag="1" class="phone-shop-btn ${!bagNext ? 'done' : bagCanBuy ? 'buy' : 'locked'}" ${!bagNext || !bagCanBuy ? 'disabled' : ''}>
              ${!bagNext ? 'Maksimal ✓' : formatRp(bagNext.price)}
            </button>
          </details>
          ${(['autoSprinkler'] as ToolUpgradeId[])
            .map((tid) => {
              const spec = toolOffer(st, tid);
              const owned = isToolUpgradeOwned(st, tid);
              const check = canBuyToolUpgrade(st, tid);
              return `
                <details data-phone-section="reno-tool-${tid}" class="renov-item ${owned ? 'installed' : ''}">
                  ${renovationTitle('bolt', spec.name, owned ? 'Terpasang' : formatRp(spec.price))}
                  <span class="phone-renov-tag tag-fasilitas">Alat Kebun &amp; Danau</span>
                  <div class="phone-shop-card-meta">${spec.description}</div>
                  <button data-tool-upgrade="${tid}" class="phone-shop-btn ${owned ? 'done' : check.ok ? 'buy' : 'locked'}" ${owned || !check.ok ? 'disabled' : ''}>
                    ${owned ? 'Terpasang ✓' : formatRp(spec.price)}
                  </button>
                </details>
              `;
            })
            .join('')}
        `
      : '';
    const kosThemeCardsHtml = rf === 'tema' || rf === 'all' ? renderKosThemeCardsHtml(st) : '';
    return `${extPaintCardHtml}${upgCards}${showBizCard ? bizCardHtml : ''}${bagUpgradeCardHtml}${kosThemeCardsHtml}${specialCards}`;

}

function renderShopPetSection(ctx: ShopSectionCtx): string {
  const { st, view, activeRoom, requestedPaint, requestedAc, requestedWifiRoom, renderCatalogCards, decorIds } = ctx;
    const catOwned = Boolean(st.hasPetCat);
    const canBuyCat = !catOwned && st.money >= 150_000;
    const dogOwned = Boolean(st.hasPetDog);
    const canBuyDog = !dogOwned && st.money >= 150_000;
    return `
        <div class="phone-shop-grid">
          <div class="phone-shop-card ${catOwned ? 'installed' : ''}">
            <span class="phone-renov-tag tag-pet">Peliharaan</span>
            <div class="phone-shop-card-name">${catOwned && st.petCatName ? `Kucing (${escapeHtml(st.petCatName)})` : 'Kucing Peliharaan'}</div>
            <div class="phone-shop-card-meta">${visitsUnlocked(st)
              ? (st.catVisits?.meals === 3 ? 'Ajak Oyen di halaman · 16–20' : `Oyen · Beri makan 16–20 · ${st.catVisits?.meals ?? 0}/3`)
              : catOwned ? 'Rumah Juragan · Halaman 16–18' : 'Elus +Rating &amp; Energi'}</div>
            <button id="phone-adopt-cat" class="phone-shop-btn ${catOwned ? 'done' : canBuyCat ? 'buy' : 'locked'}" ${canBuyCat ? '' : 'disabled'}>
              ${catOwned ? 'Diadopsi' : formatRp(150_000)}
            </button>
          </div>
          <div class="phone-shop-card ${dogOwned ? 'installed' : ''}">
            <span class="phone-renov-tag tag-pet">Peliharaan</span>
            <div class="phone-shop-card-name">${dogOwned && st.petDogName ? `Anjing Pug (${escapeHtml(st.petDogName)})` : 'Anjing Pug'}</div>
            <div class="phone-shop-card-meta">Elus +Rating &amp; Energi</div>
            <button id="phone-adopt-dog" class="phone-shop-btn ${dogOwned ? 'done' : canBuyDog ? 'buy' : 'locked'}" ${canBuyDog ? '' : 'disabled'}>
              ${dogOwned ? 'Diadopsi' : formatRp(150_000)}
            </button>
          </div>
        </div>
      `;
}
