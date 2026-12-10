// Satu listener klik untuk seluruh layar HP (event delegation). Semua tombol
// `[data-*]` dan `#id` di layar HP ditangani di sini, dikelompokkan per aplikasi
// (Navigasi, WhatsApp, Kalender, Tagihan, Rival, m-Banking, Toko, dll).
// Dipindah dari `JuraganPhoneUI.handleScreenClick` supaya kelas shell HP tinggal
// render + state; perilakunya tidak diubah.

import type { FurnitureType, GameState, GlobalUpgradeType, KosThemeId, StaffId, WallPaintId, YardDecorId } from '../../types.ts';
import { sfx } from '../../audio/index.ts';
import type { PhoneAppTab, PhoneCallbacks } from './JuraganPhoneUI.ts';
import type { ShopCategoryTab } from './shopTab.ts';

/** State HP yang boleh dibaca/diubah handler klik (disediakan oleh shell HP). */
export interface PhoneScreenHost {
  state: GameState | null;
  cb: PhoneCallbacks;
  screenEl: HTMLElement;
  activeTab: PhoneAppTab;
  activeWaMsgId: string | null;
  selectedCalDate: number | null;
  shopCategory: ShopCategoryTab;
  shopRoomIdx: number;
  renovasiFilter: 'all' | 'fasad' | 'ekspansi' | 'fasilitas';
  bankTab: 'ringkasan' | 'pinjaman' | 'mutasi';
  rivalTab: 'rival' | 'cerita' | 'prestasi';
  rivalAchTab: 'active' | 'claimed' | 'all';
  showPhoneGuide: boolean;
  showWaGuide: boolean;
  showShopGuide: boolean;
  showInstallmentForm: boolean;
  phoneTheme: 'daylight' | 'glass' | 'superapp';
  render(): void;
}

/** Menangani satu klik di layar HP: tombol mana yang kena, lalu aksi/ callback-nya. */
export function handlePhoneScreenClick(ev: MouseEvent, host: PhoneScreenHost): void {
  const st = host.state;
  const start = ev.target instanceof Element ? ev.target : (ev.target as Node | null)?.parentElement ?? null;
  if (!st || !start) return;

  const pick = (sel: string): HTMLElement | null => {
    const el = start.closest<HTMLElement>(sel);
    return el && host.screenEl.contains(el) ? el : null;
  };
  const click = () => sfx.playClick();
  const goHome = () => {
    host.activeTab = 'home';
    host.activeWaMsgId = null;
    host.render();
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
    host.showPhoneGuide = false;
    host.render();
    return;
  }
  if (pick('#btn-open-phone-guide')) {
    click();
    host.showPhoneGuide = true;
    host.render();
    return;
  }
  if (pick('#btn-toggle-wa-guide')) {
    click();
    host.showWaGuide = !host.showWaGuide;
    host.render();
    return;
  }
  if (pick('#btn-dismiss-wa-guide')) {
    click();
    host.showWaGuide = false;
    host.render();
    return;
  }
  if (pick('#btn-toggle-shop-guide')) {
    click();
    host.showShopGuide = !host.showShopGuide;
    host.render();
    return;
  }
  if (pick('#btn-dismiss-shop-guide')) {
    click();
    host.showShopGuide = false;
    host.render();
    return;
  }

  // ── Layar utama ──
  const themeBtn = pick('[data-phone-theme]');
  if (themeBtn) {
    const next = themeBtn.dataset.phoneTheme as 'daylight' | 'glass' | 'superapp';
    if (next === host.phoneTheme) return;
    click();
    host.phoneTheme = next;
    try {
      localStorage.setItem('juragan_kos_phone_theme_v1', next);
    } catch {
      // ignore
    }
    host.render();
    return;
  }
  const appBtn = pick('[data-app]');
  if (appBtn) {
    click();
    if (appBtn.dataset.app === 'rooms') {
      host.cb.onOpenRooms?.();
      return;
    }
    const app = appBtn.dataset.app as PhoneAppTab;
    host.activeTab = app;
    host.activeWaMsgId = null;
    if (app === 'wa') host.cb.onMarkWaRead();
    host.render();
    return;
  }

  // ── WhatsApp ──
  const waAction = pick('[data-wa-action]');
  if (waAction) {
    const roomIdx = Number(waAction.dataset.waRoom ?? 0);
    switch (waAction.dataset.waAction) {
      case 'repair':
        host.cb.onResolvePaidComplaint(roomIdx);
        break;
      case 'chase-rent':
        host.cb.onSendRentReminder(roomIdx);
        break;
      case 'claim':
        host.cb.onClaimWishReward(roomIdx);
        break;
      case 'shop': {
        click();
        const kind = waAction.dataset.waKind;
        host.shopRoomIdx = roomIdx;
        if (kind === 'paint') {
          host.shopCategory = 'dekor_cat';
        } else if (kind === 'ac') {
          host.shopCategory = 'furnitur';
        } else if (kind === 'wifi_pro') {
          host.shopCategory = 'renovasi';
          host.renovasiFilter = 'fasilitas';
        }
        host.activeTab = 'shop';
        host.render();
        requestAnimationFrame(() => {
          const hl = host.screenEl.querySelector('.shop-requested');
          if (hl) hl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
        break;
      }
    }
    return;
  }
  if (pick('#wa-back')) {
    click();
    host.activeWaMsgId = null;
    host.render();
    return;
  }
  if (pick('#wa-btn-notify-pkg')) {
    click();
    host.cb.onNotifyDoorPackage?.();
    return;
  }
  const waItem = pick('[data-mid]');
  if (waItem) {
    click();
    host.activeWaMsgId = waItem.dataset.mid || null;
    host.render();
    return;
  }

  // ── Kalender ──
  const calDateBtn = pick('[data-cal-date]');
  if (calDateBtn) {
    click();
    host.selectedCalDate = Number(calDateBtn.dataset.calDate);
    host.render();
    return;
  }
  const calRemindBtn = pick('[data-cal-remind]');
  if (calRemindBtn) {
    click();
    host.cb.onSendRentReminder(Number(calRemindBtn.dataset.calRemind));
    return;
  }

  // ── Tagihan ──
  const remindBtn = pick('[data-remind]');
  if (remindBtn) {
    host.cb.onSendRentReminder(Number(remindBtn.dataset.remind));
    return;
  }

  // ── Rival & Prestasi ──
  const rivalTabBtn = pick('[data-rival-tab]');
  if (rivalTabBtn) {
    click();
    host.rivalTab = rivalTabBtn.dataset.rivalTab as 'rival' | 'cerita' | 'prestasi';
    host.render();
    return;
  }
  const achTabBtn = pick('[data-ach-tab]');
  if (achTabBtn) {
    click();
    host.rivalAchTab = achTabBtn.dataset.achTab as 'active' | 'claimed' | 'all';
    host.render();
    return;
  }
  const claimAchBtn = pick('[data-claim-ach]');
  if (claimAchBtn) {
    click();
    host.cb.onClaimAchievement(claimAchBtn.dataset.claimAch!);
    return;
  }
  if (pick('#phone-buy-melati')) {
    click();
    host.cb.onBuyKosMelati();
    host.render();
    return;
  }
  if (pick('#phone-claim-weekly')) {
    click();
    host.cb.onClaimWeeklyChallenge?.();
    host.render();
    return;
  }
  if (pick('#phone-pay-thr')) {
    click();
    host.cb.onPayLebaranThr?.();
    host.render();
    return;
  }

  // ── m-Banking ──
  const bankTabBtn = pick('[data-bank-tab]');
  if (bankTabBtn) {
    click();
    host.bankTab = bankTabBtn.dataset.bankTab as 'ringkasan' | 'pinjaman' | 'mutasi';
    host.render();
    return;
  }
  if (pick('[data-open-bank-loan]')) {
    click();
    host.activeTab = 'bank';
    host.bankTab = 'pinjaman';
    host.render();
    return;
  }
  if (pick('#phone-toggle-promo')) {
    click();
    host.cb.onTogglePromo();
    return;
  }
  if (pick('#phone-buy-supplies')) {
    click();
    host.cb.onBuySupplies(st.sideBusiness === 'laundry' ? 'laundry' : 'warung');
    return;
  }
  if (pick('#phone-loan-kur')) {
    click();
    host.cb.onTakeLoan('kur');
    return;
  }
  if (pick('#phone-loan-bank')) {
    click();
    host.cb.onTakeLoan('bank');
    return;
  }
  if (pick('#phone-loan-shark')) {
    click();
    host.cb.onTakeLoan('rentenir');
    return;
  }
  if (pick('#phone-toggle-loan-autodebit')) {
    click();
    host.cb.onToggleLoanAutoDebit?.();
    host.render();
    return;
  }
  if (pick('#phone-repay-full')) {
    click();
    host.showInstallmentForm = false;
    host.cb.onRepayLoan();
    return;
  }
  if (pick('#phone-toggle-installment')) {
    click();
    host.showInstallmentForm = !host.showInstallmentForm;
    host.render();
    return;
  }
  if (pick('#phone-repay-custom')) {
    click();
    const inputEl = host.screenEl.querySelector<HTMLInputElement>('#phone-installment-input');
    host.cb.onRepayLoan(inputEl ? Number(inputEl.value) : 0);
    return;
  }
  const quickChip = pick('.loan-quick-chip');
  if (quickChip) {
    click();
    const inputEl = host.screenEl.querySelector<HTMLInputElement>('#phone-installment-input');
    if (inputEl && quickChip.dataset.cicil) inputEl.value = quickChip.dataset.cicil;
    return;
  }
  if (pick('#phone-emg-sell')) {
    click();
    host.cb.onEmergencySellFurniture();
    return;
  }
  if (pick('#phone-emg-daily')) {
    click();
    host.cb.onEmergencyDailyRent();
    return;
  }
  if (pick('#phone-emg-advance')) {
    click();
    host.cb.onEmergencyAdvanceRent();
    return;
  }

  // ── Toko Online ──
  const shopCatBtn = pick('[data-shop-cat]');
  if (shopCatBtn) {
    click();
    host.shopCategory = shopCatBtn.dataset.shopCat as ShopCategoryTab;
    host.render();
    return;
  }
  const renovBtn = pick('[data-renov-filter]');
  if (renovBtn) {
    click();
    host.renovasiFilter = renovBtn.dataset.renovFilter as 'all' | 'fasad' | 'ekspansi' | 'fasilitas';
    host.render();
    return;
  }
  const shopRoomBtn = pick('[data-shop-room]');
  if (shopRoomBtn) {
    click();
    host.shopRoomIdx = Number(shopRoomBtn.dataset.shopRoom);
    host.render();
    return;
  }
  const paintBtn = pick('[data-shop-paint]');
  if (paintBtn) {
    host.cb.onBuyPaint(host.shopRoomIdx, paintBtn.dataset.shopPaint as WallPaintId);
    return;
  }
  const stockBtn = pick('[data-shop-stock]');
  if (stockBtn) {
    host.cb.onInstallStock(host.shopRoomIdx, stockBtn.dataset.shopStock as FurnitureType);
    return;
  }
  const buyBtn = pick('[data-shop-buy]');
  if (buyBtn) {
    host.cb.onBuyFurniture(host.shopRoomIdx, buyBtn.dataset.shopBuy as FurnitureType);
    return;
  }
  const extPaintBtn = pick('[data-ext-paint]');
  if (extPaintBtn) {
    host.cb.onBuyExteriorPaint(
      extPaintBtn.dataset.extPaint as 'default' | 'putih' | 'sage' | 'terakota' | 'biru' | 'krem_cerah'
    );
    return;
  }
  const upgBtn = pick('[data-shop-upg]');
  if (upgBtn) {
    host.cb.onBuyUpgrade(upgBtn.dataset.shopUpg as GlobalUpgradeType);
    return;
  }
  if (pick('#phone-shop-side-biz')) {
    click();
    host.cb.onOpenSideBusiness();
    return;
  }
  if (pick('#phone-adopt-cat')) {
    host.cb.onAdoptPetCat();
    return;
  }
  if (pick('#phone-adopt-dog')) {
    host.cb.onAdoptPetDog();
    return;
  }
  if (pick('#phone-hire-staff')) {
    host.cb.onHireStaff();
    return;
  }
  if (pick('#phone-hire-laundry-staff')) {
    host.cb.onHireLaundryStaff();
    return;
  }
  const salaryBtn = pick('[data-staff-salary]');
  if (salaryBtn) {
    click();
    host.cb.onNegotiateStaffSalary?.(
      salaryBtn.dataset.staffSalary as StaffId,
      Number(salaryBtn.dataset.staffOffer ?? 0)
    );
    host.render();
    return;
  }
  const payArrearsBtn = pick('[data-pay-staff-arrears]');
  if (payArrearsBtn) {
    click();
    host.cb.onPayStaffArrears?.();
    host.render();
    return;
  }
  const buyPlantBtn = pick('[data-buy-plant]');
  if (buyPlantBtn) {
    host.cb.onBuyPlant(buyPlantBtn.dataset.buyPlant as 'bonsai' | 'maple');
    return;
  }
  const placePlantBtn = pick('[data-place-plant]');
  if (placePlantBtn) {
    host.cb.onPlacePlant(placePlantBtn.dataset.placePlant as 'bonsai' | 'maple');
    return;
  }
  if (pick('#phone-remove-nearest-plant')) {
    host.cb.onRemoveNearestPlant();
    return;
  }
  const kosThemeBtn = pick('[data-kos-theme]');
  if (kosThemeBtn) {
    host.cb.onBuyKosTheme?.(kosThemeBtn.dataset.kosTheme as KosThemeId);
    host.render();
    return;
  }
  const yardDecorBtn = pick('[data-yard-decor]');
  if (yardDecorBtn) {
    host.cb.onBuyYardDecor?.(yardDecorBtn.dataset.yardDecor as YardDecorId);
    host.render();
  }
}
