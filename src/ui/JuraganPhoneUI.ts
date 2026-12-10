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

import { formatClock } from '../data';
import { sfx } from '../audio';
import { renderBillingTab } from './phone/billingTab.ts';
import { renderBankTab } from './phone/bankTab.ts';
import { renderHomeTab } from './phone/homeTab.ts';
import { renderCalendarTab } from './phone/calendarTab.ts';
import { renderRivalTab } from './phone/rivalTab.ts';
import { renderWhatsAppTab } from './phone/whatsAppTab.ts';
import { renderShopTab } from './phone/shopTab.ts';
import { makeUniqueNpcAvatar } from './npcAvatar.ts';

export type PhoneAppTab = 'home' | 'wa' | 'calendar' | 'billing' | 'bank' | 'shop' | 'rival';
export type { ShopCategoryTab };
import type { ShopCategoryTab } from './phone/shopTab.ts';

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
      if (this.shopRoomIdx >= st.rooms.length) this.shopRoomIdx = 0;
      this.screenEl.innerHTML = renderShopTab(st, {
        shopCategory: this.shopCategory,
        shopRoomIdx: this.shopRoomIdx,
        renovasiFilter: this.renovasiFilter,
        showShopGuide: this.showShopGuide,
      });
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
