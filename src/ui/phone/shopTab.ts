// Layar Toko Online di HP Juragan (tab "shop"): furnitur, kamar mandi, dekor & cat,
// renovasi (fasad/taman, ekspansi, fasilitas), peliharaan, dan staf (gaji + moral).
// Dipindah dari `JuraganPhoneUI.renderShop` supaya tiap aplikasi HP punya modul
// sendiri (SRP). Isi & perilakunya tidak diubah, hanya pindah file.

import type { FurnitureType, GameState, GlobalUpgradeType, RoomState, StaffId, WallPaintId } from '../../types.ts';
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
import {
  canNegotiateStaffSalary,
  getStaffMorale,
  getStaffSalary,
  salaryOfferOptions,
} from '../../game/economy/staffSalary.ts';
import { escapeHtml } from '../html.ts';

export type ShopCategoryTab = 'furnitur' | 'kamar_mandi' | 'dekor_cat' | 'renovasi' | 'peliharaan' | 'staf';

/** Kartu gaji staf yang sudah direkrut: gaji sekarang, moral, dan 4 pilihan tawaran. */
function staffSalaryPanel(id: StaffId, st: GameState): string {
  const salary = getStaffSalary(st, id);
  const morale = getStaffMorale(st, id);
  const moraleColor = morale >= 65 ? '#15803d' : morale >= 40 ? '#b45309' : '#b91c1c';
  const moraleLabel = morale >= 85 ? 'Sangat senang' : morale >= 65 ? 'Senang' : morale >= 40 ? 'Biasa' : 'Kurang senang';
  const offers = salaryOfferOptions(id, salary);
  const cd = canNegotiateStaffSalary(st, id, st.day);
  const arrears = st.risk?.unpaidStaffSalary ?? 0;
  const canPayArrears = arrears > 0 && st.money >= arrears;
  const arrearsHtml =
    arrears > 0
      ? `<div style="margin-top:6px;padding:6px 8px;border-radius:8px;background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;font-size:11px;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <span>⚠️ Tunggakan gaji: <b>${formatRp(arrears)}</b></span>
          <button data-pay-staff-arrears="1" class="phone-shop-btn ${canPayArrears ? 'buy' : 'locked'}" style="padding:4px 8px;font-size:10.5px;" ${canPayArrears ? '' : 'disabled'}>Lunasi</button>
        </div>`
      : '';
  return `
    <div class="cal-detail-desc" style="margin-top:4px;">
      Gaji: <b>${formatRp(salary)}</b>/10 hari · Moral: <b style="color:${moraleColor};">${morale}% (${moraleLabel})</b>
      ${!cd.allowed ? `<br/><span style="color:#b45309;font-size:10.5px;">Negosiasi berikutnya dalam ${cd.daysLeft} hari</span>` : ''}
    </div>
    ${arrearsHtml}
    <div class="phone-staff-offers">
      ${offers
        .map((offer) => {
          const diff = offer - salary;
          const label = diff === 0 ? 'Tetap' : `${diff > 0 ? '+' : '−'}${formatRp(Math.abs(diff))}`;
          return `<button data-staff-salary="${id}" data-staff-offer="${offer}" class="phone-shop-btn ${!cd.allowed ? 'locked' : diff > 0 ? 'buy' : diff === 0 ? 'done' : 'locked'}" style="font-size:11px;padding:7px 6px;" ${cd.allowed ? '' : 'disabled'}>
            ${label}
          </button>`;
        })
        .join('')}
    </div>
  `;
}

export interface ShopTabView {
  shopCategory: ShopCategoryTab;
  /** Indeks kamar tujuan belanja (sudah dijepit ke rentang kamar oleh shell). */
  shopRoomIdx: number;
  renovasiFilter: 'all' | 'fasad' | 'ekspansi' | 'fasilitas';
  showShopGuide: boolean;
}

/** HTML layar Toko Online sesuai kategori aktif. */
export function renderShopTab(st: GameState, view: ShopTabView): string {
  const shopRoomIdx = view.shopRoomIdx;
  const activeRoom = st.rooms[shopRoomIdx];
  const ownedCount = (id: FurnitureType) => st.inventory[id] ?? 0;

  const activeReq = activeRoom.tenant?.complaint;
  const requestedPaint =
    activeReq && !activeReq.resolved && activeReq.kind === 'paint' && activeRoom.wallPaint !== activeReq.targetPaint
      ? activeReq.targetPaint
      : null;
  const requestedAc = Boolean(
    activeReq && !activeReq.resolved && activeReq.kind === 'ac' && !activeRoom.furniture.ac
  );
  const requestedWifiRoom = !st.upgrades.wifi_pro
    ? st.rooms.find(
        (r) => r.tenant?.complaint && !r.tenant.complaint.resolved && r.tenant.complaint.kind === 'wifi_pro'
      )
    : undefined;

  const roomPills = st.rooms
    .map((r, i) => {
      const c = r.tenant?.complaint;
      const hasReq = Boolean(
        c &&
          !c.resolved &&
          ((c.kind === 'paint' && r.wallPaint !== c.targetPaint) ||
            (c.kind === 'ac' && !r.furniture.ac))
      );
      return `
          <button class="phone-room-pill ${i === shopRoomIdx ? 'active' : ''}${hasReq ? ' has-req' : ''}" data-shop-room="${i}">
            <span class="room-pill-dot ${r.tenant ? 'occ' : 'empty'}"></span>K.${r.id}${hasReq ? ' ★' : ''}
          </button>
        `;
    })
    .join('');

  const tabs: { id: ShopCategoryTab; label: string }[] = [
    { id: 'furnitur', label: 'Furnitur' },
    { id: 'kamar_mandi', label: 'K. Mandi' },
    { id: 'dekor_cat', label: 'Dekor & Cat' },
    { id: 'renovasi', label: 'Renovasi' },
    { id: 'peliharaan', label: 'Peliharaan' },
    { id: 'staf', label: 'Staf' },
  ];
  const tabsHtml = tabs
    .map(
      (t) => `
          <button class="phone-shop-tab ${view.shopCategory === t.id ? 'active' : ''}" data-shop-cat="${t.id}">
            ${t.label}
          </button>
        `
    )
    .join('');

  const bathIds: FurnitureType[] = ['kloset', 'shower', 'wastafel'];
  const decorIds: FurnitureType[] = ['karpet', 'tanaman', 'poster'];
  const furnIds: FurnitureType[] = ['kasur', 'kasur_mewah', 'kipas', 'meja', 'meja_bagus', 'lemari', 'ac'];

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

  const renderCatalogCards = (ids: FurnitureType[]) => {
    const items = FURNITURE_CATALOG.filter((c) => ids.includes(c.id));
    return `
        <div class="phone-shop-list">
          ${items
            .map((item) => {
              const installed = !!activeRoom.furniture[item.id];
              const stock = ownedCount(item.id);
              const canBuy = !installed && st.money >= item.price;
              let btnHtml = '';
              if (installed) {
                btnHtml = `<button class="phone-shop-btn done shop-row-cta" disabled>✓ Terpasang</button>`;
              } else if (stock > 0) {
                btnHtml = `<button class="phone-shop-btn stock shop-row-cta" data-shop-stock="${item.id}">Pasang (${stock})</button>`;
              } else {
                btnHtml = `<button class="phone-shop-btn ${canBuy ? 'buy' : 'locked'} shop-row-cta" data-shop-buy="${item.id}" ${canBuy ? '' : 'disabled'}>${formatRp(item.price)}</button>`;
              }
              // Bulk install: furniture is per-room, but one tap can fit every room that
              // lacks it (existing stock is consumed first, the rest is bought at once).
              if (!installed) {
                const missingRooms = st.rooms.filter((r) => !r.furniture[item.id]);
                if (missingRooms.length >= 2) {
                  const needBuy = Math.max(0, missingRooms.length - stock);
                  const bulkCost = needBuy * item.price;
                  const bulkDisabled = st.money < bulkCost;
                  btnHtml = `<span style="display:flex;flex-direction:column;gap:4px;">${btnHtml}<button class="phone-shop-btn ${bulkDisabled ? 'locked' : 'stock'} shop-row-cta" data-shop-buy-all="${item.id}" ${bulkDisabled ? 'disabled' : ''}>Semua Kamar ×${missingRooms.length} · ${bulkCost > 0 ? formatRp(bulkCost) : 'Stok'}</button></span>`;
                }
              }
              const isReqItem = item.id === 'ac' && requestedAc;
              return `
                <div class="phone-shop-row ${installed ? 'installed' : ''}${isReqItem ? ' shop-requested' : ''}">
                  <span class="phone-shop-card-ico" aria-hidden="true">${furnIcons[item.id] || '📦'}</span>
                  <div class="phone-shop-row-info">
                    <div class="phone-shop-card-name">${item.name}${isReqItem ? ` <span class="shop-req-badge">Diminta K.${activeRoom.id}</span>` : ''}</div>
                    <span class="phone-shop-card-meta">+${formatRp(item.rentBonus * 4)}/10 hari</span>
                  </div>
                  ${btnHtml}
                </div>
              `;
            })
            .join('')}
        </div>
      `;
  };

  const ctx: ShopSectionCtx = { st, view, activeRoom, requestedPaint, requestedAc, requestedWifiRoom, renderCatalogCards, decorIds };
  let bodyHtml = '';
  if (view.shopCategory === 'furnitur') {
    bodyHtml = renderCatalogCards(furnIds);
  } else if (view.shopCategory === 'kamar_mandi') {
    bodyHtml = renderCatalogCards(bathIds);
  } else if (view.shopCategory === 'dekor_cat') {
    bodyHtml = renderShopDecorCatSection(ctx);
  } else if (view.shopCategory === 'renovasi') {
    bodyHtml = renderShopRenovasiSection(ctx);
  } else if (view.shopCategory === 'peliharaan') {
    bodyHtml = renderShopPetSection(ctx);
  } else if (view.shopCategory === 'staf') {
    bodyHtml = renderShopStaffSection(ctx);

  }

  const shopGuideHtml = view.showShopGuide
    ? `
        <div class="phone-guide-card shop-guide-card">
          <h4>Panduan Toko Online</h4>
          <ul class="phone-guide-list">
            <li><b>1. Pilih Kamar:</b> Ketuk <b>K.101 / K.102 / K.103</b> di atas (kamar kosong butuh Kasur dulu biar bisa dihuni).</li>
            <li><b>2. Beli &amp; Langsung Pasang:</b> Ketuk tombol harga — barang terpasang di kamar terpilih. Tombol <b>Semua Kamar</b> memasang furnitur yang sama ke semua kamar yang belum punya (stok dipakai dulu, sisanya dibeli sekaligus).</li>
            <li><b>3. Tab Renovasi, Peliharaan, &amp; Staf:</b> Upgrade bangunan &amp; tema di Renovasi, adopsi hewan di Peliharaan, dan rekrut/atur gaji staf di tab Staf.</li>
          </ul>
          <button type="button" class="phone-guide-btn" id="btn-dismiss-shop-guide">Tutup Panduan</button>
        </div>
      `
    : '';

  return `
      <div class="phone-app-header shop-header">
        <button id="phone-go-home" class="phone-back-btn">←</button>
        <div style="flex:1; min-width:0;">
          <div class="wa-chat-name">Toko Online</div>
        </div>
        <div class="shop-bal-pill">${formatRp(st.money)}</div>
        <button id="btn-toggle-shop-guide" class="phone-back-btn shop-help-btn" title="Panduan Toko">?</button>
      </div>
      <div class="phone-shop-tabs">${tabsHtml}</div>
      ${
        view.shopCategory !== 'renovasi' && view.shopCategory !== 'peliharaan' && view.shopCategory !== 'staf'
          ? `
            <div class="phone-room-bar">
              <span class="phone-room-bar-lbl">Kamar:</span>
              <div class="phone-room-pills">${roomPills}</div>
            </div>
          `
          : ''
      }
      <div class="phone-scroll-body phone-shop-body">
        ${shopGuideHtml}
        ${bodyHtml}
      </div>
    `;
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

function renderShopDecorCatSection(ctx: ShopSectionCtx): string {
  const { st, view, activeRoom, requestedPaint, requestedAc, requestedWifiRoom, renderCatalogCards, decorIds } = ctx;
    const paintHtml = WALL_PAINT_CATALOG.map((p) => {
      const isCurrent = activeRoom.wallPaint === p.id;
      const isReqPaint = p.id === requestedPaint;
      const canBuy = !isCurrent && st.money >= p.price;
      return `
          <button class="phone-paint-chip ${isCurrent ? 'active' : ''}${isReqPaint ? ' shop-requested' : ''}" data-shop-paint="${p.id}" ${isCurrent || !canBuy ? 'disabled' : ''}>
            <span class="phone-paint-dot" style="background:${p.cssHex};"></span>
            <span class="phone-paint-info">
              <b>${p.name}</b>
              <small>${isCurrent ? 'Aktif' : p.price === 0 ? 'Gratis' : formatRp(p.price)}</small>
              ${isReqPaint ? `<span class="shop-req-badge">Diminta K.${activeRoom.id}</span>` : ''}
            </span>
          </button>
        `;
    }).join('');
    return `
        <div class="phone-sub-heading" style="margin-top:2px;">Cat Dinding K.${activeRoom.id}</div>
        <div class="phone-paint-grid">${paintHtml}</div>
        <div class="phone-sub-heading" style="margin-top:10px;">Dekorasi K.${activeRoom.id}</div>
        ${renderCatalogCards(decorIds)}
      `;
}

function renderShopRenovasiSection(ctx: ShopSectionCtx): string {
  const { st, view, activeRoom, requestedPaint, requestedAc, requestedWifiRoom, renderCatalogCards, decorIds } = ctx;
    const curBiz = SIDE_BUSINESS_CATALOG.find((b) => b.id === st.sideBusiness);
    const bizCard = st.upgrades.lahan_baru
      ? `
          <div class="phone-shop-biz">
            <div>
              <div class="phone-shop-card-name">Usaha Blok B</div>
              <div class="phone-shop-card-meta">${curBiz ? curBiz.name : 'Warung / Laundry'}</div>
            </div>
            <button id="phone-shop-side-biz" class="phone-shop-btn stock">${curBiz ? 'Kelola' : 'Buka'}</button>
          </div>
        `
      : '';
    const upgCategoryOf = (id: GlobalUpgradeType): 'fasad' | 'ekspansi' | 'fasilitas' => {
      if (id === 'fasad_mewah' || id === 'taman_mewah' || id === 'kolam_mewah' || id === 'rumah_juragan_dasar' || id === 'rumah_juragan_rapi' || id === 'rumah_juragan_mewah' || id === 'plang_kos_mewah') return 'fasad';
      if (id === 'lantai_2' || id === 'lahan_baru' || id === 'blok_b_lantai_2') return 'ekspansi';
      return 'fasilitas';
    };
    const upgBadgeLabel = (cat: 'fasad' | 'ekspansi' | 'fasilitas') =>
      cat === 'fasad' ? 'Fasad & Taman' : cat === 'ekspansi' ? 'Ekspansi' : 'Fasilitas';
    const rf = view.renovasiFilter;
    const filterBar = `
        <div class="phone-renov-filters">
          <button class="phone-renov-chip ${rf === 'all' ? 'active' : ''}" data-renov-filter="all">Semua</button>
          <button class="phone-renov-chip ${rf === 'fasad' ? 'active' : ''}" data-renov-filter="fasad">Fasad &amp; Taman</button>
          <button class="phone-renov-chip ${rf === 'ekspansi' ? 'active' : ''}" data-renov-filter="ekspansi">Ekspansi</button>
          <button class="phone-renov-chip ${rf === 'fasilitas' ? 'active' : ''}" data-renov-filter="fasilitas">Fasilitas</button>
        </div>
      `;
    const blockARooms = st.rooms.filter((r) => r.block === 'A');
    const blockBUnlocked =
      Boolean(st.upgrades.lantai_2) &&
      blockARooms.length >= 6 &&
      blockARooms.every((r) => r.tenant !== null);
    const filteredUpgrades = GLOBAL_UPGRADES.filter((u) => rf === 'all' || upgCategoryOf(u.id) === rf);
    const upgCards = filteredUpgrades.map((upg) => {
      const bought = st.upgrades[upg.id];
      const buyOnSiteOnly = upg.id === 'lahan_baru' && !bought;
      const needsZone2 = upg.id === 'kolam_mewah' && !st.upgrades.lahan_baru;
      const needsBlockBPre = upg.id === 'blok_b_lantai_2' && (!st.upgrades.lahan_baru || !st.upgrades.lantai_2);
      const buyJuraganLandOnSite = upg.id === 'rumah_juragan_dasar' && !bought;
      const needsJuraganPre0 =
        upg.id === 'rumah_juragan_dasar' && ((st.tenantsServed ?? 0) < 2 || st.money < 3_000_000);
      const needsJuraganPre1 = upg.id === 'rumah_juragan_rapi' && !st.upgrades.rumah_juragan_dasar;
      const needsJuraganPre2 =
        upg.id === 'rumah_juragan_mewah' && (!st.upgrades.rumah_juragan_rapi || (st.tenantsServed ?? 0) < 8);
      const lockedByPre = needsZone2 || needsBlockBPre || needsJuraganPre0 || needsJuraganPre1 || needsJuraganPre2 || buyOnSiteOnly || buyJuraganLandOnSite;
      const canBuy = !bought && !lockedByPre && st.money >= upg.price;
      const cat = upgCategoryOf(upg.id);
      const btnText = bought
        ? 'Dimiliki'
        : buyOnSiteOnly
          ? blockBUnlocked
            ? 'Beli di Papan Lahan Sebelah'
            : 'Butuh Blok A Lt.2 & Penuh'
          : needsZone2
            ? 'Buka Zona 2 Dulu'
            : needsBlockBPre
              ? 'Butuh Lt.2 & Blok B'
              : buyJuraganLandOnSite
                ? 'Beli di Tanahnya (Seberang Jalan)'
                : needsJuraganPre0
                ? (st.tenantsServed ?? 0) < 2
                  ? 'Layani 2 Penyewa Dulu'
                  : 'Kumpulkan Saldo Rp3jt Dulu'
                : needsJuraganPre1
                  ? 'Beli Tanah Dulu'
                  : needsJuraganPre2
                    ? 'Butuh Tahap Rapi & 8 Penyewa'
                    : formatRp(upg.price);
      const isReqUpg = upg.id === 'wifi_pro' && Boolean(requestedWifiRoom);
      const showLoanHint = upg.id === 'lantai_2' && !bought && !lockedByPre && !canBuy;
      return `
          <div class="phone-shop-card ${bought ? 'installed' : ''}${isReqUpg ? ' shop-requested' : ''}">
            <span class="phone-renov-tag tag-${cat}">${upgBadgeLabel(cat)}</span>
            <div class="phone-shop-card-name">${upg.name}${isReqUpg && requestedWifiRoom ? ` <span class="shop-req-badge">Diminta K.${requestedWifiRoom.id}</span>` : ''}</div>
            <div class="phone-shop-card-meta">+${upg.ratingBonus.toFixed(2)} Rating</div>
            <button class="phone-shop-btn ${bought ? 'done' : canBuy ? 'buy' : 'locked'}" data-shop-upg="${upg.id}" ${canBuy ? '' : 'disabled'}>
              ${btnText}
            </button>
            ${showLoanHint ? `<button type="button" class="phone-shop-btn" data-open-bank-loan="1" style="margin-top:4px;background:#eff6ff;color:#1d4ed8;border:1px solid #93c5fd;font-size:10.5px;">🏦 Uang kurang? Pinjam di Bank</button>` : ''}
          </div>
        `;
    }).join('');
    const bonsaiStock = st.plantStock?.bonsai ?? 0;
    const mapleStock = st.plantStock?.maple ?? 0;
    const placedPlants = st.customPlants?.length ?? 0;
    const showFasadPlants = rf === 'all' || rf === 'fasad';
    const plantCards = showFasadPlants ? `
        <div class="phone-shop-card">
          <span class="phone-renov-tag tag-fasad">Tanaman Hias</span>
          <div class="phone-shop-card-name">Pohon Bonsai (${bonsaiStock} stok)</div>
          <div class="phone-shop-card-meta">Taruh bebas di halaman</div>
          <div style="display:flex;gap:5px;margin-top:4px;">
            <button data-buy-plant="bonsai" class="phone-shop-btn ${st.money >= 250_000 ? 'buy' : 'locked'}" style="flex:1;" ${st.money >= 250_000 ? '' : 'disabled'}>Beli ${formatRp(250_000)}</button>
            <button data-place-plant="bonsai" class="phone-shop-btn ${bonsaiStock > 0 ? 'install' : 'locked'}" style="flex:1;" ${bonsaiStock > 0 ? '' : 'disabled'}>Taruh Sini</button>
          </div>
        </div>
        <div class="phone-shop-card">
          <span class="phone-renov-tag tag-fasad">Tanaman Hias</span>
          <div class="phone-shop-card-name">Japanese Maple (${mapleStock} stok)</div>
          <div class="phone-shop-card-meta">Terpasang: ${placedPlants} pohon</div>
          <div style="display:flex;gap:5px;margin-top:4px;">
            <button data-buy-plant="maple" class="phone-shop-btn ${st.money >= 375_000 ? 'buy' : 'locked'}" style="flex:1;" ${st.money >= 375_000 ? '' : 'disabled'}>Beli ${formatRp(375_000)}</button>
            <button data-place-plant="maple" class="phone-shop-btn ${mapleStock > 0 ? 'install' : 'locked'}" style="flex:1;" ${mapleStock > 0 ? '' : 'disabled'}>Taruh Sini</button>
          </div>
          ${placedPlants > 0 ? `<button id="phone-remove-nearest-plant" class="phone-shop-btn" style="margin-top:5px;width:100%;background:#fee2e2;color:#b91c1c;">Cabut Terdekat</button>` : ''}
        </div>
      ` : '';
    const playerLvl = st.testMode ? 10 : getCurrentPlayerLevel(st);
    const unlockedThemes = st.unlockedThemes ?? ['klasik'];
    const themeCards = showFasadPlants
      ? KOS_THEME_CATALOG.filter((t) => t.id !== 'klasik')
          .map((t) => {
            const isOwned = unlockedThemes.includes(t.id);
            const isActive = (st.kosTheme ?? 'klasik') === t.id;
            const isLocked = playerLvl < t.unlockLevel;
            const canBuy = !isLocked && (isOwned || st.testMode || st.money >= t.price);
            return `
                <div class="phone-shop-card ${isActive ? 'installed' : ''}">
                  <span class="phone-renov-tag tag-fasad">Tema Fasad · Lv.${t.unlockLevel}</span>
                  <div class="phone-shop-card-name">${t.name}</div>
                  <div class="phone-shop-card-meta">${t.description}</div>
                  <button data-kos-theme="${t.id}" class="phone-shop-btn ${isActive ? 'done' : isLocked ? 'locked' : canBuy ? 'buy' : 'locked'}" ${isActive || !canBuy ? 'disabled' : ''}>
                    ${isActive ? 'Aktif' : isLocked ? `Terkunci (Lv.${t.unlockLevel})` : isOwned ? 'Pakai Tema' : formatRp(t.price)}
                  </button>
                </div>
              `;
          })
          .join('') +
        YARD_DECOR_CATALOG.map((d) => {
          const isOwned = Boolean(st.yardDecor?.[d.id]);
          const isLocked = playerLvl < d.unlockLevel;
          const canBuy = !isOwned && !isLocked && (st.testMode || st.money >= d.price);
          return `
              <div class="phone-shop-card ${isOwned ? 'installed' : ''}">
                <span class="phone-renov-tag tag-fasad">Hiasan Halaman · Lv.${d.unlockLevel}</span>
                <div class="phone-shop-card-name">${d.name}</div>
                <div class="phone-shop-card-meta">${d.description}</div>
                <button data-yard-decor="${d.id}" class="phone-shop-btn ${isOwned ? 'done' : isLocked ? 'locked' : canBuy ? 'buy' : 'locked'}" ${isOwned || !canBuy ? 'disabled' : ''}>
                  ${isOwned ? 'Terpasang' : isLocked ? `Terkunci (Lv.${d.unlockLevel})` : formatRp(d.price)}
                </button>
              </div>
            `;
        }).join('')
      : '';
    const specialCards = `${themeCards}${plantCards}`;
    const curExtPaint = st.exteriorPaint || 'default';
    const showExtPaint = rf === 'all' || rf === 'fasad';
    const extPaintHtml = showExtPaint
      ? `
          <div class="phone-sub-heading" style="margin:6px 0 6px;">Cat Luar Bangunan Kos</div>
          <div class="phone-paint-grid" style="margin-bottom:10px;">
            ${EXTERIOR_PAINT_CATALOG.map((p) => {
              const active = curExtPaint === p.id;
              const canAfford = active || st.money >= p.price;
              return `
                <button class="phone-paint-chip ${active ? 'active' : ''}" data-ext-paint="${p.id}" ${canAfford ? '' : 'disabled'}>
                  <span class="phone-paint-dot" style="background:${p.swatch};"></span>
                  <span>${p.name}</span>
                  <small>${active ? 'Dipakai' : p.price === 0 ? 'Gratis' : formatRp(p.price)}</small>
                </button>
              `;
            }).join('')}
          </div>
        `
      : '';
    return `${bizCard}${filterBar}${extPaintHtml}<div class="phone-shop-grid">${upgCards}${specialCards}</div>`;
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
            <div class="phone-shop-card-meta">Elus +Rating &amp; Energi</div>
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

function renderShopStaffSection(ctx: ShopSectionCtx): string {
  const { st, view, activeRoom, requestedPaint, requestedAc, requestedWifiRoom, renderCatalogCards, decorIds } = ctx;
    const staffOwned = Boolean(st.staffHired);
    const canBuyStaff = !staffOwned && st.money >= 1_000_000;
    const laundryStaffOwned = Boolean(st.laundryStaffHired);
    const hasLaundry = st.sideBusiness === 'laundry';
    const canBuyLaundryStaff = !laundryStaffOwned && hasLaundry && st.money >= 1_500_000;
    return `
        <div class="phone-shop-staff-grid">
          <div class="phone-shop-card ${staffOwned ? 'installed' : ''}">
            <span class="phone-renov-tag tag-staf">Staf Kos</span>
            <div class="phone-shop-card-name">Kang Ujang (Staf Kos)</div>
            <div class="phone-shop-card-meta">Auto sapu halaman &amp; jaga kos</div>
            ${
              staffOwned
                ? staffSalaryPanel('ujang', st)
                : `<button id="phone-hire-staff" class="phone-shop-btn ${canBuyStaff ? 'buy' : 'locked'}" ${canBuyStaff ? '' : 'disabled'}>
              ${formatRp(1_000_000)}
            </button>`
            }
          </div>
          <div class="phone-shop-card ${laundryStaffOwned ? 'installed' : ''}">
            <span class="phone-renov-tag tag-staf">Staf Laundry</span>
            <div class="phone-shop-card-name">Mbak Rini (Staf Laundry)</div>
            <div class="phone-shop-card-meta">Auto terima &amp; cuci laundry</div>
            ${
              laundryStaffOwned
                ? staffSalaryPanel('rini', st)
                : `<button id="phone-hire-laundry-staff" class="phone-shop-btn ${canBuyLaundryStaff ? 'buy' : 'locked'}" ${canBuyLaundryStaff ? '' : 'disabled'}>
              ${!hasLaundry ? 'Buka Laundry dulu' : formatRp(1_500_000)}
            </button>`
            }
          </div>
        </div>
      `;
}

