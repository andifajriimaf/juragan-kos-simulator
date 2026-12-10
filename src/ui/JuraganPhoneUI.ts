import {
  FurnitureType,
  GameState,
  GlobalUpgradeType,
  KosThemeId,
  RoomState,
  StaffId,
  WallPaintId,
  YardDecorId,
} from '../types';

import { escapeHtml as escHtml } from './html.ts';
import {
  computeRoomRent,
  EXTERIOR_PAINT_CATALOG,
  formatClock,
  formatRp,
  FURNITURE_CATALOG,
  GLOBAL_UPGRADES,
  KOS_THEME_CATALOG,
  SIDE_BUSINESS_CATALOG,
  WALL_PAINT_CATALOG,
  YARD_DECOR_CATALOG,
} from '../data';
import { sfx } from '../audio';
import { getCurrentPlayerLevel } from '../story';
import { ECONOMY_CONFIG } from '../economyConfig';
import {
  canNegotiateStaffSalary,
  getStaffMorale,
  getStaffSalary,
  salaryOfferOptions,
} from '../game/staffSalary';
import { renderBillingTab } from './phone/billingTab.ts';
import { renderBankTab } from './phone/bankTab.ts';
import { renderHomeTab } from './phone/homeTab.ts';
import { renderCalendarTab } from './phone/calendarTab.ts';
import { renderRivalTab } from './phone/rivalTab.ts';
import { renderWhatsAppTab } from './phone/whatsAppTab.ts';
import { makeUniqueNpcAvatar } from './npcAvatar.ts';

export type PhoneAppTab = 'home' | 'wa' | 'calendar' | 'billing' | 'bank' | 'shop' | 'rival';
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

export { makeUniqueNpcAvatar };

export interface PhoneCallbacks {
  onResolvePaidComplaint: (roomIndex: number) => void;
  onClaimWishReward: (roomIndex: number) => void;
  onOpenShop: () => void;
  onSendRentReminder: (roomIndex: number) => void;
  onNotifyDoorPackage?: () => void;
  onMarkWaRead: () => void;
  onBuyPaint: (roomIndex: number, paintId: WallPaintId) => void;
  onBuyExteriorPaint: (paintId: 'default' | 'putih' | 'sage' | 'terakota' | 'biru' | 'krem_cerah') => void;
  onTogglePromo: () => void;
  onInstallStock: (roomIndex: number, itemId: FurnitureType) => void;
  onBuyFurniture: (roomIndex: number, itemId: FurnitureType) => void;
  onBuyUpgrade: (upgId: GlobalUpgradeType) => void;
  onOpenSideBusiness: () => void;
  onClaimAchievement: (achievementId: string) => void;
  onAdoptPetCat: () => void;
  onAdoptPetDog: () => void;
  onHireStaff: () => void;
  onHireLaundryStaff: () => void;
  onNegotiateStaffSalary?: (id: StaffId, offer: number) => void;
  onPayStaffArrears?: () => void;
  onBuyPlant: (kind: 'bonsai' | 'maple') => void;
  onPlacePlant: (kind: 'bonsai' | 'maple') => void;
  onRemoveNearestPlant: () => void;
  onBuyKosMelati: () => void;
  onTakeLoan: (kind: 'bank' | 'rentenir' | 'kur') => void;
  onRepayLoan: (amount?: number) => void;
  onToggleLoanAutoDebit?: () => void;
  onBuySupplies: (kind: 'laundry' | 'warung') => void;
  onEmergencySellFurniture: () => void;
  onEmergencyDailyRent: () => void;
  onEmergencyAdvanceRent: () => void;
  onBuyKosTheme?: (themeId: KosThemeId) => void;
  onBuyYardDecor?: (decorId: YardDecorId) => void;
  onClaimWeeklyChallenge?: () => void;
  onPayLebaranThr?: () => void;
  onClose: () => void;
}

export class JuraganPhoneUI {
  private overlay: HTMLElement;
  private screenEl: HTMLElement;
  private activeTab: PhoneAppTab = 'home';
  private activeWaMsgId: string | null = null;
  private selectedCalDate: number | null = null;
  private shopCategory: ShopCategoryTab = 'furnitur';
  private bankTab: 'ringkasan' | 'pinjaman' | 'mutasi' = 'ringkasan';
  private rivalTab: 'rival' | 'cerita' | 'prestasi' = 'rival';
  private renovasiFilter: 'all' | 'fasad' | 'ekspansi' | 'fasilitas' = 'all';
  private shopRoomIdx = 0;
  private showPhoneGuide = false;
  private showShopGuide = false;
  private showWaGuide = false;
  private showInstallmentForm = false;
  private phoneTheme: 'daylight' | 'glass' | 'superapp' = 'daylight';
  private deviceEl: HTMLElement | null = null;
  private state: GameState | null = null;
  private cb: PhoneCallbacks;

  constructor(cb: PhoneCallbacks) {
    this.cb = cb;
    this.overlay = document.getElementById('phone-overlay')!;
    this.screenEl = document.getElementById('phone-screen-body')!;
    this.deviceEl = document.getElementById('phone-device');
    try {
      const savedTheme = localStorage.getItem('juragan_kos_phone_theme_v1');
      if (savedTheme === 'glass' || savedTheme === 'daylight' || savedTheme === 'superapp') {
        this.phoneTheme = savedTheme;
      }
    } catch {
      // ignore storage errors
    }

    document.getElementById('phone-close-btn')?.addEventListener('click', () => {
      sfx.playClick();
      this.close();
    });
    document.getElementById('phone-home-bar')?.addEventListener('click', () => {
      sfx.playClick();
      this.activeTab = 'home';
      this.activeWaMsgId = null;
      this.render();
    });
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) {
        sfx.playClick();
        this.close();
      }
    });
    // Satu listener untuk seluruh isi layar HP (event delegation).
    // Render cukup mengganti innerHTML, jadi tidak ada listener baru tiap render.
    this.screenEl.addEventListener('click', (e) => this.handleScreenClick(e));
  }

  public get visible(): boolean {
    return !this.overlay.classList.contains('hidden');
  }

  public open(state: GameState, tab: PhoneAppTab = 'home') {
    this.state = state;
    this.activeTab = tab;
    this.activeWaMsgId = null;
    this.overlay.classList.remove('hidden');
    if (tab === 'wa') {
      this.cb.onMarkWaRead();
    }
    this.render();
  }

  public refresh(state: GameState) {
    this.state = state;
    if (this.visible) this.render();
  }

  public close() {
    this.overlay.classList.add('hidden');
    this.cb.onClose();
  }

  private lastRenderedTab: PhoneAppTab | null = null;

  private render() {
    const st = this.state;
    if (!st) return;

    // Pertahankan posisi scroll & angka cicilan yang sedang diketik saat refresh() dipanggil pada tab yang sama
    const sameTab = this.lastRenderedTab === this.activeTab;
    const prevScreenScroll = sameTab ? this.screenEl.scrollTop : 0;
    const prevBodyScroll = sameTab
      ? (this.screenEl.querySelector<HTMLElement>('.phone-scroll-body')?.scrollTop ?? 0)
      : 0;
    const prevInst = sameTab
      ? (document.getElementById('phone-installment-input') as HTMLInputElement | null)
      : null;
    const prevInstVal = prevInst ? prevInst.value : null;
    const prevInstFocused = Boolean(prevInst && document.activeElement === prevInst);
    const prevSelStart = prevInstFocused ? prevInst!.selectionStart : null;
    const prevSelEnd = prevInstFocused ? prevInst!.selectionEnd : null;

    const statusTime = document.getElementById('phone-status-time');
    if (statusTime) statusTime.textContent = formatClock(st.timeOfDay);
    const statusWeather = document.getElementById('phone-status-weather');
    if (statusWeather) statusWeather.textContent = st.weather === 'rain' ? 'Hujan' : st.weather === 'snow' ? 'Salju' : 'Cerah';
    if (this.deviceEl) this.deviceEl.dataset.phoneTheme = this.phoneTheme;

    if (this.activeTab === 'home') {
      this.screenEl.innerHTML = renderHomeTab(st, {
        phoneTheme: this.phoneTheme,
        showPhoneGuide: this.showPhoneGuide,
      });
    } else if (this.activeTab === 'wa') {
      const out = renderWhatsAppTab(st, {
        activeWaMsgId: this.activeWaMsgId,
        showWaGuide: this.showWaGuide,
      });
      this.screenEl.innerHTML = out.html;
      if (out.scrollThreadToBottom) {
        const threadScroll = document.getElementById('wa-thread-scroll');
        if (threadScroll) threadScroll.scrollTop = threadScroll.scrollHeight;
      }
    } else if (this.activeTab === 'calendar') {
      const out = renderCalendarTab(st, this.selectedCalDate);
      this.selectedCalDate = out.selectedCalDate;
      this.screenEl.innerHTML = out.html;
    } else if (this.activeTab === 'billing') {
      this.screenEl.innerHTML = renderBillingTab(st);
    } else if (this.activeTab === 'bank') {
      this.screenEl.innerHTML = renderBankTab(st, {
        bankTab: this.bankTab,
        showInstallmentForm: this.showInstallmentForm,
      });
    } else if (this.activeTab === 'shop') {
      this.renderShop(st);
    } else if (this.activeTab === 'rival') {
      this.screenEl.innerHTML = renderRivalTab(st, {
        rivalTab: this.rivalTab,
        rivalAchTab: this.rivalAchTab,
      });
    }

    this.lastRenderedTab = this.activeTab;

    if (sameTab) {
      if (prevScreenScroll > 0) this.screenEl.scrollTop = prevScreenScroll;
      if (prevBodyScroll > 0 && !(this.activeTab === 'wa' && this.activeWaMsgId)) {
        const nextBody = this.screenEl.querySelector<HTMLElement>('.phone-scroll-body');
        if (nextBody) nextBody.scrollTop = prevBodyScroll;
      }
      if (prevInstVal !== null) {
        const nextInst = document.getElementById('phone-installment-input') as HTMLInputElement | null;
        if (nextInst) {
          nextInst.value = prevInstVal;
          if (prevInstFocused) {
            nextInst.focus({ preventScroll: true });
            if (prevSelStart !== null && prevSelEnd !== null) {
              try {
                nextInst.setSelectionRange(prevSelStart, prevSelEnd);
              } catch {
                /* abaikan pada input type="number" yang tidak mendukung selectionRange */
              }
            }
          }
        }
      }
    }
  }

  private rivalAchTab: 'active' | 'claimed' | 'all' = 'active';

  private renderShop(st: GameState) {
    if (this.shopRoomIdx >= st.rooms.length) this.shopRoomIdx = 0;
    const activeRoom = st.rooms[this.shopRoomIdx];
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
          <button class="phone-room-pill ${i === this.shopRoomIdx ? 'active' : ''}${hasReq ? ' has-req' : ''}" data-shop-room="${i}">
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
          <button class="phone-shop-tab ${this.shopCategory === t.id ? 'active' : ''}" data-shop-cat="${t.id}">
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

    let bodyHtml = '';
    if (this.shopCategory === 'furnitur') {
      bodyHtml = renderCatalogCards(furnIds);
    } else if (this.shopCategory === 'kamar_mandi') {
      bodyHtml = renderCatalogCards(bathIds);
    } else if (this.shopCategory === 'dekor_cat') {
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
      bodyHtml = `
        <div class="phone-sub-heading" style="margin-top:2px;">Cat Dinding K.${activeRoom.id}</div>
        <div class="phone-paint-grid">${paintHtml}</div>
        <div class="phone-sub-heading" style="margin-top:10px;">Dekorasi K.${activeRoom.id}</div>
        ${renderCatalogCards(decorIds)}
      `;
    } else if (this.shopCategory === 'renovasi') {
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
        if (id === 'fasad_mewah' || id === 'taman_mewah' || id === 'kolam_mewah') return 'fasad';
        if (id === 'lantai_2' || id === 'lahan_baru' || id === 'blok_b_lantai_2') return 'ekspansi';
        return 'fasilitas';
      };
      const upgBadgeLabel = (cat: 'fasad' | 'ekspansi' | 'fasilitas') =>
        cat === 'fasad' ? 'Fasad & Taman' : cat === 'ekspansi' ? 'Ekspansi' : 'Fasilitas';
      const rf = this.renovasiFilter;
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
        const lockedByPre = needsZone2 || needsBlockBPre || buyOnSiteOnly;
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
            <button data-buy-plant="bonsai" class="phone-shop-btn ${st.money >= 75_000 ? 'buy' : 'locked'}" style="flex:1;" ${st.money >= 75_000 ? '' : 'disabled'}>Beli ${formatRp(75_000)}</button>
            <button data-place-plant="bonsai" class="phone-shop-btn ${bonsaiStock > 0 ? 'install' : 'locked'}" style="flex:1;" ${bonsaiStock > 0 ? '' : 'disabled'}>Taruh Sini</button>
          </div>
        </div>
        <div class="phone-shop-card">
          <span class="phone-renov-tag tag-fasad">Tanaman Hias</span>
          <div class="phone-shop-card-name">Japanese Maple (${mapleStock} stok)</div>
          <div class="phone-shop-card-meta">Terpasang: ${placedPlants} pohon</div>
          <div style="display:flex;gap:5px;margin-top:4px;">
            <button data-buy-plant="maple" class="phone-shop-btn ${st.money >= 180_000 ? 'buy' : 'locked'}" style="flex:1;" ${st.money >= 180_000 ? '' : 'disabled'}>Beli ${formatRp(180_000)}</button>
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
      bodyHtml = `${bizCard}${filterBar}${extPaintHtml}<div class="phone-shop-grid">${upgCards}${specialCards}</div>`;
    } else if (this.shopCategory === 'peliharaan') {
      const catOwned = Boolean(st.hasPetCat);
      const canBuyCat = !catOwned && st.money >= 150_000;
      const dogOwned = Boolean(st.hasPetDog);
      const canBuyDog = !dogOwned && st.money >= 150_000;
      bodyHtml = `
        <div class="phone-shop-grid">
          <div class="phone-shop-card ${catOwned ? 'installed' : ''}">
            <span class="phone-renov-tag tag-pet">Peliharaan</span>
            <div class="phone-shop-card-name">${catOwned && st.petCatName ? `Kucing (${escHtml(st.petCatName)})` : 'Kucing Peliharaan'}</div>
            <div class="phone-shop-card-meta">Elus +Rating &amp; Energi</div>
            <button id="phone-adopt-cat" class="phone-shop-btn ${catOwned ? 'done' : canBuyCat ? 'buy' : 'locked'}" ${canBuyCat ? '' : 'disabled'}>
              ${catOwned ? 'Diadopsi' : formatRp(150_000)}
            </button>
          </div>
          <div class="phone-shop-card ${dogOwned ? 'installed' : ''}">
            <span class="phone-renov-tag tag-pet">Peliharaan</span>
            <div class="phone-shop-card-name">${dogOwned && st.petDogName ? `Anjing Pug (${escHtml(st.petDogName)})` : 'Anjing Pug'}</div>
            <div class="phone-shop-card-meta">Elus +Rating &amp; Energi</div>
            <button id="phone-adopt-dog" class="phone-shop-btn ${dogOwned ? 'done' : canBuyDog ? 'buy' : 'locked'}" ${canBuyDog ? '' : 'disabled'}>
              ${dogOwned ? 'Diadopsi' : formatRp(150_000)}
            </button>
          </div>
        </div>
      `;
    } else if (this.shopCategory === 'staf') {
      const staffOwned = Boolean(st.staffHired);
      const canBuyStaff = !staffOwned && st.money >= 2_500_000;
      const laundryStaffOwned = Boolean(st.laundryStaffHired);
      const hasLaundry = st.sideBusiness === 'laundry';
      const canBuyLaundryStaff = !laundryStaffOwned && hasLaundry && st.money >= 1_500_000;
      bodyHtml = `
        <div class="phone-shop-staff-grid">
          <div class="phone-shop-card ${staffOwned ? 'installed' : ''}">
            <span class="phone-renov-tag tag-staf">Staf Kos</span>
            <div class="phone-shop-card-name">Kang Ujang (Staf Kos)</div>
            <div class="phone-shop-card-meta">Auto sapu halaman &amp; jaga kos</div>
            ${
              staffOwned
                ? staffSalaryPanel('ujang', st)
                : `<button id="phone-hire-staff" class="phone-shop-btn ${canBuyStaff ? 'buy' : 'locked'}" ${canBuyStaff ? '' : 'disabled'}>
              ${formatRp(2_500_000)}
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

    const shopGuideHtml = this.showShopGuide
      ? `
        <div class="phone-guide-card shop-guide-card">
          <h4>Panduan Toko Online</h4>
          <ul class="phone-guide-list">
            <li><b>1. Pilih Kamar:</b> Ketuk <b>K.101 / K.102 / K.103</b> di atas (kamar kosong butuh Kasur dulu biar bisa dihuni).</li>
            <li><b>2. Beli &amp; Langsung Pasang:</b> Ketuk tombol harga — barang otomatis terpasang di kamar terpilih!</li>
            <li><b>3. Tab Renovasi, Peliharaan, &amp; Staf:</b> Upgrade bangunan &amp; tema di Renovasi, adopsi hewan di Peliharaan, dan rekrut/atur gaji staf di tab Staf.</li>
          </ul>
          <button type="button" class="phone-guide-btn" id="btn-dismiss-shop-guide">Tutup Panduan</button>
        </div>
      `
      : '';

    this.screenEl.innerHTML = `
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
        this.shopCategory !== 'renovasi' && this.shopCategory !== 'peliharaan' && this.shopCategory !== 'staf'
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

  // Semua tombol di dalam layar HP ditangani di sini lewat satu listener
  // (event delegation di constructor), jadi render tidak perlu memasang
  // ulang listener tiap kali innerHTML diganti.
  private handleScreenClick(ev: MouseEvent): void {
    const st = this.state;
    const start = ev.target instanceof Element ? ev.target : (ev.target as Node | null)?.parentElement ?? null;
    if (!st || !start) return;

    const pick = (sel: string): HTMLElement | null => {
      const el = start.closest<HTMLElement>(sel);
      return el && this.screenEl.contains(el) ? el : null;
    };
    const click = () => sfx.playClick();
    const goHome = () => {
      this.activeTab = 'home';
      this.activeWaMsgId = null;
      this.render();
    };

    // ── Navigasi & panduan ──
    if (pick('#phone-go-home')) {
      click();
      goHome();
      return;
    }
    if (pick('#btn-dismiss-phone-guide')) {
      click();
      try {
        localStorage.setItem('juragan_kos_phone_tour_v1', '1');
      } catch {
        // ignore
      }
      this.showPhoneGuide = false;
      this.render();
      return;
    }
    if (pick('#btn-open-phone-guide')) {
      click();
      this.showPhoneGuide = true;
      this.render();
      return;
    }
    if (pick('#btn-toggle-wa-guide')) {
      click();
      this.showWaGuide = !this.showWaGuide;
      this.render();
      return;
    }
    if (pick('#btn-dismiss-wa-guide')) {
      click();
      this.showWaGuide = false;
      this.render();
      return;
    }
    if (pick('#btn-toggle-shop-guide')) {
      click();
      this.showShopGuide = !this.showShopGuide;
      this.render();
      return;
    }
    if (pick('#btn-dismiss-shop-guide')) {
      click();
      this.showShopGuide = false;
      this.render();
      return;
    }

    // ── Layar utama ──
    const themeBtn = pick('[data-phone-theme]');
    if (themeBtn) {
      const next = themeBtn.dataset.phoneTheme as 'daylight' | 'glass' | 'superapp';
      if (next === this.phoneTheme) return;
      click();
      this.phoneTheme = next;
      try {
        localStorage.setItem('juragan_kos_phone_theme_v1', next);
      } catch {
        // ignore
      }
      this.render();
      return;
    }
    const appBtn = pick('[data-app]');
    if (appBtn) {
      click();
      const app = appBtn.dataset.app as PhoneAppTab;
      this.activeTab = app;
      this.activeWaMsgId = null;
      if (app === 'wa') this.cb.onMarkWaRead();
      this.render();
      return;
    }

    // ── WhatsApp ──
    const waAction = pick('[data-wa-action]');
    if (waAction) {
      const roomIdx = Number(waAction.dataset.waRoom ?? 0);
      switch (waAction.dataset.waAction) {
        case 'repair':
          this.cb.onResolvePaidComplaint(roomIdx);
          break;
        case 'chase-rent':
          this.cb.onSendRentReminder(roomIdx);
          break;
        case 'claim':
          this.cb.onClaimWishReward(roomIdx);
          break;
        case 'shop': {
          click();
          const kind = waAction.dataset.waKind;
          this.shopRoomIdx = roomIdx;
          if (kind === 'paint') {
            this.shopCategory = 'dekor_cat';
          } else if (kind === 'ac') {
            this.shopCategory = 'furnitur';
          } else if (kind === 'wifi_pro') {
            this.shopCategory = 'renovasi';
            this.renovasiFilter = 'fasilitas';
          }
          this.activeTab = 'shop';
          this.render();
          requestAnimationFrame(() => {
            const hl = this.screenEl.querySelector('.shop-requested');
            if (hl) hl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          });
          break;
        }
      }
      return;
    }
    if (pick('#wa-back')) {
      click();
      this.activeWaMsgId = null;
      this.render();
      return;
    }
    if (pick('#wa-btn-notify-pkg')) {
      click();
      this.cb.onNotifyDoorPackage?.();
      return;
    }
    const waItem = pick('[data-mid]');
    if (waItem) {
      click();
      this.activeWaMsgId = waItem.dataset.mid || null;
      this.render();
      return;
    }

    // ── Kalender ──
    const calDateBtn = pick('[data-cal-date]');
    if (calDateBtn) {
      click();
      this.selectedCalDate = Number(calDateBtn.dataset.calDate);
      this.render();
      return;
    }
    const calRemindBtn = pick('[data-cal-remind]');
    if (calRemindBtn) {
      click();
      this.cb.onSendRentReminder(Number(calRemindBtn.dataset.calRemind));
      return;
    }

    // ── Tagihan ──
    const remindBtn = pick('[data-remind]');
    if (remindBtn) {
      this.cb.onSendRentReminder(Number(remindBtn.dataset.remind));
      return;
    }

    // ── Rival & Prestasi ──
    const rivalTabBtn = pick('[data-rival-tab]');
    if (rivalTabBtn) {
      click();
      this.rivalTab = rivalTabBtn.dataset.rivalTab as 'rival' | 'cerita' | 'prestasi';
      this.render();
      return;
    }
    const achTabBtn = pick('[data-ach-tab]');
    if (achTabBtn) {
      click();
      this.rivalAchTab = achTabBtn.dataset.achTab as 'active' | 'claimed' | 'all';
      this.render();
      return;
    }
    const claimAchBtn = pick('[data-claim-ach]');
    if (claimAchBtn) {
      click();
      this.cb.onClaimAchievement(claimAchBtn.dataset.claimAch!);
      return;
    }
    if (pick('#phone-buy-melati')) {
      click();
      this.cb.onBuyKosMelati();
      this.render();
      return;
    }
    if (pick('#phone-claim-weekly')) {
      click();
      this.cb.onClaimWeeklyChallenge?.();
      this.render();
      return;
    }
    if (pick('#phone-pay-thr')) {
      click();
      this.cb.onPayLebaranThr?.();
      this.render();
      return;
    }

    // ── m-Banking ──
    const bankTabBtn = pick('[data-bank-tab]');
    if (bankTabBtn) {
      click();
      this.bankTab = bankTabBtn.dataset.bankTab as 'ringkasan' | 'pinjaman' | 'mutasi';
      this.render();
      return;
    }
    if (pick('[data-open-bank-loan]')) {
      click();
      this.activeTab = 'bank';
      this.bankTab = 'pinjaman';
      this.render();
      return;
    }
    if (pick('#phone-toggle-promo')) {
      click();
      this.cb.onTogglePromo();
      return;
    }
    if (pick('#phone-buy-supplies')) {
      click();
      this.cb.onBuySupplies(st.sideBusiness === 'laundry' ? 'laundry' : 'warung');
      return;
    }
    if (pick('#phone-loan-kur')) {
      click();
      this.cb.onTakeLoan('kur');
      return;
    }
    if (pick('#phone-loan-bank')) {
      click();
      this.cb.onTakeLoan('bank');
      return;
    }
    if (pick('#phone-loan-shark')) {
      click();
      this.cb.onTakeLoan('rentenir');
      return;
    }
    if (pick('#phone-toggle-loan-autodebit')) {
      click();
      this.cb.onToggleLoanAutoDebit?.();
      this.render();
      return;
    }
    if (pick('#phone-repay-full')) {
      click();
      this.showInstallmentForm = false;
      this.cb.onRepayLoan();
      return;
    }
    if (pick('#phone-toggle-installment')) {
      click();
      this.showInstallmentForm = !this.showInstallmentForm;
      this.render();
      return;
    }
    if (pick('#phone-repay-custom')) {
      click();
      const inputEl = this.screenEl.querySelector<HTMLInputElement>('#phone-installment-input');
      this.cb.onRepayLoan(inputEl ? Number(inputEl.value) : 0);
      return;
    }
    const quickChip = pick('.loan-quick-chip');
    if (quickChip) {
      click();
      const inputEl = this.screenEl.querySelector<HTMLInputElement>('#phone-installment-input');
      if (inputEl && quickChip.dataset.cicil) inputEl.value = quickChip.dataset.cicil;
      return;
    }
    if (pick('#phone-emg-sell')) {
      click();
      this.cb.onEmergencySellFurniture();
      return;
    }
    if (pick('#phone-emg-daily')) {
      click();
      this.cb.onEmergencyDailyRent();
      return;
    }
    if (pick('#phone-emg-advance')) {
      click();
      this.cb.onEmergencyAdvanceRent();
      return;
    }

    // ── Toko Online ──
    const shopCatBtn = pick('[data-shop-cat]');
    if (shopCatBtn) {
      click();
      this.shopCategory = shopCatBtn.dataset.shopCat as ShopCategoryTab;
      this.render();
      return;
    }
    const renovBtn = pick('[data-renov-filter]');
    if (renovBtn) {
      click();
      this.renovasiFilter = renovBtn.dataset.renovFilter as 'all' | 'fasad' | 'ekspansi' | 'fasilitas';
      this.render();
      return;
    }
    const shopRoomBtn = pick('[data-shop-room]');
    if (shopRoomBtn) {
      click();
      this.shopRoomIdx = Number(shopRoomBtn.dataset.shopRoom);
      this.render();
      return;
    }
    const paintBtn = pick('[data-shop-paint]');
    if (paintBtn) {
      this.cb.onBuyPaint(this.shopRoomIdx, paintBtn.dataset.shopPaint as WallPaintId);
      return;
    }
    const stockBtn = pick('[data-shop-stock]');
    if (stockBtn) {
      this.cb.onInstallStock(this.shopRoomIdx, stockBtn.dataset.shopStock as FurnitureType);
      return;
    }
    const buyBtn = pick('[data-shop-buy]');
    if (buyBtn) {
      this.cb.onBuyFurniture(this.shopRoomIdx, buyBtn.dataset.shopBuy as FurnitureType);
      return;
    }
    const extPaintBtn = pick('[data-ext-paint]');
    if (extPaintBtn) {
      this.cb.onBuyExteriorPaint(
        extPaintBtn.dataset.extPaint as 'default' | 'putih' | 'sage' | 'terakota' | 'biru' | 'krem_cerah'
      );
      return;
    }
    const upgBtn = pick('[data-shop-upg]');
    if (upgBtn) {
      this.cb.onBuyUpgrade(upgBtn.dataset.shopUpg as GlobalUpgradeType);
      return;
    }
    if (pick('#phone-shop-side-biz')) {
      click();
      this.cb.onOpenSideBusiness();
      return;
    }
    if (pick('#phone-adopt-cat')) {
      this.cb.onAdoptPetCat();
      return;
    }
    if (pick('#phone-adopt-dog')) {
      this.cb.onAdoptPetDog();
      return;
    }
    if (pick('#phone-hire-staff')) {
      this.cb.onHireStaff();
      return;
    }
    if (pick('#phone-hire-laundry-staff')) {
      this.cb.onHireLaundryStaff();
      return;
    }
    const salaryBtn = pick('[data-staff-salary]');
    if (salaryBtn) {
      click();
      this.cb.onNegotiateStaffSalary?.(
        salaryBtn.dataset.staffSalary as StaffId,
        Number(salaryBtn.dataset.staffOffer ?? 0)
      );
      this.render();
      return;
    }
    const payArrearsBtn = pick('[data-pay-staff-arrears]');
    if (payArrearsBtn) {
      click();
      this.cb.onPayStaffArrears?.();
      this.render();
      return;
    }
    const buyPlantBtn = pick('[data-buy-plant]');
    if (buyPlantBtn) {
      this.cb.onBuyPlant(buyPlantBtn.dataset.buyPlant as 'bonsai' | 'maple');
      return;
    }
    const placePlantBtn = pick('[data-place-plant]');
    if (placePlantBtn) {
      this.cb.onPlacePlant(placePlantBtn.dataset.placePlant as 'bonsai' | 'maple');
      return;
    }
    if (pick('#phone-remove-nearest-plant')) {
      this.cb.onRemoveNearestPlant();
      return;
    }
    const kosThemeBtn = pick('[data-kos-theme]');
    if (kosThemeBtn) {
      this.cb.onBuyKosTheme?.(kosThemeBtn.dataset.kosTheme as KosThemeId);
      this.render();
      return;
    }
    const yardDecorBtn = pick('[data-yard-decor]');
    if (yardDecorBtn) {
      this.cb.onBuyYardDecor?.(yardDecorBtn.dataset.yardDecor as YardDecorId);
      this.render();
    }
  }
}

export function roomFurnishSummary(room: RoomState): number {
  return Object.values(room.furniture).filter(Boolean).length;
}
