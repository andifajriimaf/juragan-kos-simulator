import { setFinder, setOverview, toggleFavorite } from './appShortcuts.ts';
import { closeSlimMenu } from './slimControls.ts';
import { approvePurchase, dismissPurchasePreview, furniturePurchasePreview, plantPurchasePreview, upgradePurchasePreview, maintenancePurchasePreview } from './purchasePreview.ts';
import { getRoomBlock } from '../../game/economy/roomRent.ts';
import { getWhatsAppThreadKey } from './whatsAppTab.ts';
import { toggleFavoriteTask } from './favoriteTasks.ts';
import { togglePin } from '../../game/core/questAgenda.ts';
// Satu listener klik untuk seluruh layar HP (event delegation). Semua tombol
// `[data-*]` dan `#id` di layar HP ditangani di sini, dikelompokkan per aplikasi
// (Navigasi, WhatsApp, Kalender, Tagihan, Rival, m-Banking, Toko, dll).
// Dipindah dari `JuraganPhoneUI.handleScreenClick` supaya kelas shell HP tinggal
// render + state; perilakunya tidak diubah.

import type {
  EndgameGoalId,
  FurnitureType,
  GameState,
  GlobalUpgradeType,
  KosThemeId,
  LateGameInvestmentGoalId,
  StaffId,
  WallPaintId,
  YardDecorId,
} from '../../types.ts';
import { sfx } from '../../audio/index.ts';
import type { PhoneAppTab, PhoneCallbacks } from './JuraganPhoneUI.ts';
import type { RenovasiFilter, ShopCategoryTab } from './shopTab.ts';
import { getEligibleBillingReminderIndices, type BillingBlockFilter } from './billingTab.ts';
import type { WaFilterMode } from './whatsAppTab.ts';
import { PHONE_THEME_ENABLED, isPhoneTheme, PHONE_THEME_KEY, type PhoneTheme } from './themeTab.ts';
import {
  dismissContextualPhoneTip,
  isPhoneTourActive,
  markPhoneTourDismissed,
  PHONE_GUIDE_STEPS,
} from './homeTab.ts';
import type { BankSubTab } from './bankTab.ts';
import type { FastTravelTargetId } from '../../game/core/kosMap.ts';
import { isMapPinId, type MapPinId } from './mapLayout.ts';
import { isDailyTaskId } from '../../game/core/dailyTaskList.ts';
import { isDailyTaskFocusId } from '../../game/core/dailyTaskVariety.ts';
import { createTapDebounce } from '../../game/core/qaResilience.ts';
import { getActiveRoomFilter, isRoomStatusFilter, setActiveRoomFilter } from '../modals/roomsModal.ts';

const allowMoneyTap = createTapDebounce(280);

/** State HP yang boleh dibaca/diubah handler klik (disediakan oleh shell HP). */
export interface PhoneScreenHost {
  state: GameState | null;
  cb: PhoneCallbacks;
  screenEl: HTMLElement;
  activeTab: PhoneAppTab;
  activeWaMsgId: string | null;
  selectedCalDate: number | null;
  /** Laporan Mingguan: offset minggu aktif & hari yang rinciannya dibuka. */
  reportWeekOffset: number;
  selectedReportDay: number | null;
  roomsFocusRoomId: number | null;
  /** Pin lokasi terpilih di layar Peta Kos. */
  mapSelectedPin: MapPinId | null;
  billingBlock: BillingBlockFilter;
  shopCategory: ShopCategoryTab;
  taskView: string;
  shopRoomIdx: number;
  renovasiFilter: RenovasiFilter;
  bankTab: BankSubTab;
  rivalTab: 'rival' | 'cerita' | 'prestasi';
  rivalAchTab: 'active' | 'claimed' | 'all';
  showPhoneGuide: boolean;
  phoneGuideStep: number;
  showWaGuide: boolean;
  waFilter: WaFilterMode;
  showShopGuide: boolean;
  showInstalledItems: boolean;
  showInstallmentForm: boolean;
  phoneTheme: PhoneTheme;
  navigateBack(): void;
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
  if (pick('[data-slim-close]')) {
    closeSlimMenu(host.screenEl);
    return;
  }
  if (pick('[data-cancel-purchase]')) {
    dismissPurchasePreview(host.screenEl);
    return;
  }
  const close = pick('.agenda-close');
  if (close) {
    const sheet = close.closest('details');
    if (sheet) {
      sheet.open = false;
      sheet.querySelector('summary')?.focus({ preventScroll: true });
    }
    return;
  }
  const tipBtn = pick('#btn-dismiss-phone-tip');
  if (tipBtn) {
    const appId = tipBtn.dataset.tipApp;
    if (appId) dismissContextualPhoneTip(appId);
    sfx.playClick();
    host.render();
    return;
  }

  // Kunci semua menu/tombol lain selama Panduan HP aktif di beranda.
  if (host.activeTab === 'home' && isPhoneTourActive(host.showPhoneGuide)) {
    const allowedGuideBtn =
      pick('#btn-next-phone-guide') ||
      pick('#btn-prev-phone-guide') ||
      pick('#btn-dismiss-phone-guide');
    if (!allowedGuideBtn) return;
  }
  // Anti double-tap pada tombol aksi/transaksi di layar sentuh HP (tab navigasi tetap instan).
  const clickedBtn = pick('button');
  if (clickedBtn) {
    const ds = clickedBtn.dataset;
    const isNavOnly = Boolean(
      (ds.delivery && !ds.confirmPurchase) ||
      ds.launch || ds.overview !== undefined || ds.findApp !== undefined || ds.favoriteApp || ds.taskView || ds.weatherBack !== undefined || ds.mid || ds.roomFilter || clickedBtn.id === 'wa-back' || ds.openApp || ds.app || ds.waFilter || ds.shopCat || ds.shopRoom || ds.billingBlock || ds.bankTab || ds.rivalTab || ds.renovFilter || ds.calDate || ds.waOpen || ds.mapRoom || ds.mapPin || ds.mapPlace || ds.mapPinClose !== undefined || ds.mapExpand !== undefined || ds.mapDismiss !== undefined || clickedBtn.id === 'phone-go-home' || clickedBtn.id === 'btn-next-phone-guide' || clickedBtn.id === 'btn-prev-phone-guide' || clickedBtn.id === 'btn-dismiss-phone-guide' || clickedBtn.id === 'btn-open-phone-guide'
    );
    if (!isNavOnly) {
      const tapKey = `${clickedBtn.id || ''}|${JSON.stringify(ds)}|${clickedBtn.textContent?.trim().slice(0, 24) || ''}`;
      if (!allowMoneyTap(tapKey)) return;
    }
  }
  const click = () => sfx.playClick();
  const goHome = () => {
    host.activeTab = 'home';
    host.activeWaMsgId = null;
    host.render();
  };

  const ctx: PhoneClickCtx = { host, st, pick, click, goHome };
  if (handlePhoneNavSection(ctx)) return;
  if (handlePhoneHomeSection(ctx)) return;
  if (handlePhoneQuickActionsSection(ctx)) return;
  if (handlePhoneTasksSection(ctx)) return;
  if (handlePhoneReportSection(ctx)) return;
  if (handlePhoneWeatherSection(ctx)) return;
  if (handlePhoneMapSection(ctx)) return;
  if (handlePhoneRoomsSection(ctx)) return;
  if (handlePhoneWaSection(ctx)) return;
  if (handlePhoneCalendarSection(ctx)) return;
  if (handlePhoneBillingSection(ctx)) return;
  if (handlePhoneRivalSection(ctx)) return;
  if (handlePhoneBankSection(ctx)) return;
  if (handlePhoneShopSection(ctx)) return;
}

interface PhoneClickCtx {
  host: PhoneScreenHost;
  st: GameState;
  pick: (sel: string) => HTMLElement | null;
  click: () => void;
  goHome: () => void;
}

function handlePhoneNavSection(ctx: PhoneClickCtx): boolean {
  const { host, st, pick, click, goHome } = ctx;
  // ── Navigasi & panduan ──
  if (pick('#phone-go-home')) {
    click();
    goHome();
    return true;
  }
  if (pick('#btn-dismiss-phone-guide')) {
    click();
    // Lewati panduan opsional hanya menutup overlay tanpa menulis PHONE_TOUR_SEEN_KEY agar tips kontekstual aplikasi tetap aktif.
    host.showPhoneGuide = false;
    host.phoneGuideStep = 0;
    host.render();
    return true;
  }
  if (pick('#btn-next-phone-guide')) {
    click();
    if (host.phoneGuideStep + 1 >= PHONE_GUIDE_STEPS.length) {
      markPhoneTourDismissed();
      host.showPhoneGuide = false;
      host.phoneGuideStep = 0;
    } else {
      host.phoneGuideStep += 1;
    }
    host.render();
    return true;
  }
  if (pick('#btn-prev-phone-guide')) {
    click();
    host.phoneGuideStep = Math.max(0, host.phoneGuideStep - 1);
    host.render();
    return true;
  }
  if (pick('#btn-open-phone-guide')) {
    click();
    host.showPhoneGuide = true;
    host.phoneGuideStep = 0;
    host.render();
    return true;
  }
  if (pick('#btn-toggle-wa-guide')) {
    click();
    host.showWaGuide = !host.showWaGuide;
    host.render();
    return true;
  }
  if (pick('#btn-dismiss-wa-guide')) {
    click();
    host.showWaGuide = false;
    host.render();
    return true;
  }
  if (pick('#btn-toggle-shop-guide')) {
    click();
    host.showShopGuide = !host.showShopGuide;
    host.render();
    return true;
  }
  if (pick('#btn-dismiss-shop-guide')) {
    click();
    host.showShopGuide = false;
    host.render();
    return true;
  }
  return false;
}

function handlePhoneHomeSection(ctx: PhoneClickCtx): boolean {
  const { host, st, pick, click, goHome } = ctx;
  // ── Layar utama ──
  const themeBtn = pick('[data-phone-theme]');
  if (PHONE_THEME_ENABLED && themeBtn) {
    const next = themeBtn.dataset.phoneTheme;
    if (!isPhoneTheme(next) || next === host.phoneTheme) return true;
    click();
    host.phoneTheme = next;
    try {
      localStorage.setItem(PHONE_THEME_KEY, next);
    } catch {
      // ignore
    }
    host.render();
    host.screenEl.querySelector<HTMLElement>(`[data-phone-theme="${next}"]`)?.focus({ preventScroll: true });
    return true;
  }
  if (pick('#hp-settings')) {
    click();
    host.cb.onSettings?.();
    return true;
  }
  const legacy = pick('[data-legacy]')?.dataset.legacy;
  if (legacy) {
    host.cb.onLegacyPath?.(legacy);
    host.render();
    host.screenEl.querySelector('[data-legacy][aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
    return true;
  }
  const taskView = pick('[data-task-view]')?.dataset.taskView;
  if (taskView || pick('[data-agenda-more]')) {
    click();
    host.taskView = taskView ?? 'story';
    host.render();
    return true;
  }
  if (pick('[data-show-order]')) {
    host.taskView = 'story';
    host.render();
    click();
    const order = host.screenEl.querySelector<HTMLDetailsElement>('[data-phone-section="order"]');
    if (order) {
      order.open = true;
      order.querySelector('summary')?.focus();
    }
    return true;
  }
  const rec = pick('[data-rec-app][data-rec-room]');
  if (rec) {
    const roomIndex = st.rooms.findIndex(r => r.id === Number(rec.dataset.recRoom));
    if (roomIndex < 0) return true;
    const room = st.rooms[roomIndex];
    const app = rec.dataset.recApp;
    if (app !== 'billing' && app !== 'wa' && app !== 'shop') return true;
    click();
    host.activeTab = app;
    host.activeWaMsgId = null;
    if (app === 'billing') host.billingBlock = getRoomBlock(room);
    if (app === 'shop') { host.shopRoomIdx = roomIndex; host.shopCategory = 'furnitur'; }
    if (app === 'wa') {
      host.waFilter = 'all';
      const msg = st.whatsappMessages?.find(m => m.roomId === room.id && m.senderName === room.tenant?.name);
      if (msg) {
        host.activeWaMsgId = getWhatsAppThreadKey(msg);
        host.cb.onMarkWaRead(host.activeWaMsgId);
      }
    }
    host.render();
    return true;
  }
  if (pick('[data-overview]')) {
    setOverview(host.screenEl, true);
    return true;
  }
  const finder = pick('[data-find-app]');
  if (finder) {
    setFinder(host.screenEl, finder.getAttribute('aria-expanded') !== 'true');
    return true;
  }
  const favorite = pick('[data-favorite-app]');
  if (favorite) {
    toggleFavorite(host.screenEl, favorite.dataset.favoriteApp!);
    return true;
  }
  const appBtn = pick('[data-app], [data-launch]');
  if (appBtn) {
    click();
    if (appBtn.dataset.app === 'rooms') {
      host.roomsFocusRoomId = null;
      host.activeTab = 'rooms';
      host.activeWaMsgId = null;
      host.render();
      return true;
    }
    const app = (appBtn.dataset.app ?? appBtn.dataset.launch) as PhoneAppTab;
    if (app === 'peta') host.mapSelectedPin = null;
    const laundry = app === 'renovasi' && appBtn.hasAttribute('data-laundry-renov');
    if (app === 'renovasi') host.renovasiFilter = laundry ? 'ekspansi' : 'kategori';
    if (!PHONE_THEME_ENABLED && app === 'theme') return true;
    host.activeTab = app;
    host.activeWaMsgId = null;
    if (app === 'bank') host.bankTab = 'ringkasan';
    if (app === 'wa') host.cb.onMarkWaRead();
    host.render();
    if (laundry) {
      const filter = host.screenEl.querySelector<HTMLSelectElement>('[data-hp-filter="renov"]');
      if (filter) {
        filter.value = '';
        filter.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const card = host.screenEl.querySelector('#phone-shop-side-biz')?.closest('details');
      if (card) {
        card.open = true;
        card.scrollIntoView({ block: 'start' });
      }
    }
    return true;
  }
  return false;
}

function handlePhoneQuickActionsSection(ctx: PhoneClickCtx): boolean {
  const { host, st, pick, click } = ctx;
  // ── Aksi Cepat di Beranda HP (D-36): satu ketuk untuk aktivitas sering ──
  const favorite = pick('[data-task-favorite]');
  if (favorite && isDailyTaskId(favorite.dataset.taskFavorite)) {
    click();
    toggleFavoriteTask(favorite.dataset.taskFavorite);
    // Perubahan pilihan harus tetap terlihat bahkan tanpa preferensi view Phase 8A.
    const section = favorite.closest('details');
    host.render();
    if (section) {
      const next = host.screenEl.querySelector<HTMLDetailsElement>('[data-phone-section="favorite-tasks"]');
      if (next) next.open = true;
    }
    return true;
  }
  const quickBtn = pick('[data-quick-action]');
  if (!quickBtn) return false;
  if (quickBtn.hasAttribute('disabled')) return true;
  const id = quickBtn.dataset.quickAction;
  if (isDailyTaskId(id)) {
    click();
    host.cb.onTapDailyTask?.(id);
    return true;
  }
  if (id === 'chase_rent') {
    const eligible = getEligibleBillingReminderIndices(st);
    if (eligible.length > 0) {
      click();
      for (const idx of eligible) host.cb.onSendRentReminder(idx);
    }
    return true;
  }
  if (id === 'bulk_maintain') {
    if (!approvePurchase(host.screenEl, quickBtn, maintenancePurchasePreview(st))) return true;
    click();
    host.cb.onRoomsBulkMaintain?.();
    host.render();
    return true;
  }
  if (id === 'buy_supplies') {
    click();
    host.cb.onBuySupplies('laundry');
    return true;
  }
  return false;
}

function handlePhoneTasksSection(ctx: PhoneClickCtx): boolean {
  const { host, pick, click } = ctx;
  // ── Tugas Harian ──
  // P4-03: pilih fokus target aktivitas harian sesuai strategi pemain.
  const focusBtn = pick('[data-task-focus]');
  if (focusBtn) {
    const focusId = focusBtn.dataset.taskFocus;
    if (!isDailyTaskFocusId(focusId)) return true;
    click();
    host.cb.onSelectDailyTaskFocus?.(focusId);
    host.render();
    return true;
  }
  // P4-05: klaim hadiah tantangan aktivitas harian late game.
  const claimChallenge = pick('[data-claim-daily-challenge]');
  if (claimChallenge) {
    click();
    host.cb.onClaimDailyTaskChallenge?.();
    host.render();
    return true;
  }
  // P4-21/22: klaim hadiah target akhir (setelah fasilitas lengkap / pasca level maksimal).
  const claimEndgame = pick('[data-claim-endgame]');
  if (claimEndgame) {
    const goalId = claimEndgame.dataset.claimEndgame;
    if (!goalId) return true;
    click();
    host.cb.onClaimEndgameGoal?.(goalId as EndgameGoalId);
    host.render();
    return true;
  }
  const pin = pick('[data-pin-task]');
  if (pin && isDailyTaskId(pin.dataset.pinTask)) {
    click();
    togglePin(ctx.st, pin.dataset.pinTask);
    host.render();
    return true;
  }
  const taskRow = pick('[data-task]');
  if (!taskRow) return false;
  click();
  const id = taskRow.dataset.task;
  if (isDailyTaskId(id)) host.cb.onTapDailyTask?.(id);
  return true;
}

function handlePhoneReportSection(ctx: PhoneClickCtx): boolean {
  const { host, st, pick, click } = ctx;
  // ── Laporan Mingguan ──
  const weekBtn = pick('[data-report-week]');
  if (weekBtn) {
    click();
    const delta = Number(weekBtn.dataset.reportWeek);
    const currentWeekIndex = Math.floor((Math.max(1, st.day) - 1) / 7);
    const rawNext = host.reportWeekOffset + (Number.isFinite(delta) ? delta : 0);
    host.reportWeekOffset = Math.max(-currentWeekIndex, Math.min(0, rawNext));
    host.selectedReportDay = null;
    host.render();
    return true;
  }
  const dayRow = pick('[data-report-day]');
  if (dayRow) {
    click();
    const day = Number(dayRow.dataset.reportDay);
    if (Number.isFinite(day) && day > 0) {
      host.selectedReportDay = host.selectedReportDay === day ? null : day;
      host.render();
      if (host.selectedReportDay) {
        host.screenEl.querySelector('[data-report-day][aria-expanded="true"]')?.scrollIntoView({ block: 'start' });
      }
    }
    return true;
  }
  return false;
}

function handlePhoneWeatherSection(ctx: PhoneClickCtx): boolean {
  const { pick, host } = ctx;
  // ── Cuaca & Jam: tombol kembali di header ──
  if (!pick('[data-weather-back]')) return false;
  host.navigateBack();
  return true;
}

function handlePhoneMapSection(ctx: PhoneClickCtx): boolean {
  const { host, pick, click } = ctx;
  // ── Peta Kos ──
  const project = pick('[data-village-project]');
  if (project) {
    click();
    host.cb.onVillageFund?.(Number(project.dataset.villageProject));
    host.render();
    return true;
  }
  const closePin = pick('[data-map-pin-close]');
  if (closePin) {
    click();
    host.mapSelectedPin = null;
    host.render();
    return true;
  }
  if (pick('[data-map-expand]')) {
    host.screenEl.querySelector<HTMLDialogElement>('dialog.village')?.showModal();
    return true;
  }
  if (pick('[data-map-dismiss]')) {
    host.screenEl.querySelector<HTMLDialogElement>('dialog.village')?.close();
    return true;
  }
  const pinBtn = pick('[data-map-pin], [data-map-place]');
  if (pinBtn) {
    if (pinBtn.hasAttribute('disabled')) return true;
    const pinId = pinBtn.dataset.mapPin ?? pinBtn.dataset.mapPlace;
    if (!isMapPinId(pinId)) return true;
    click();
    host.mapSelectedPin = host.mapSelectedPin === pinId ? null : pinId;
    host.render();
    return true;
  }
  const openRoomsBtn = pick('[data-map-open-rooms]');
  if (openRoomsBtn) {
    click();
    host.roomsFocusRoomId = null;
    host.activeTab = 'rooms';
    host.activeWaMsgId = null;
    host.render();
    return true;
  }
  const ownerBtn = pick('[data-map-owner-room]');
  if (ownerBtn) {
    if (ownerBtn.hasAttribute('disabled')) return true;
    click();
    host.cb.onOpenOwnerRoom?.();
    return true;
  }
  const ftBtn = pick('[data-fast-travel]');
  if (ftBtn) {
    if (ftBtn.hasAttribute('disabled')) return true;
    const targetId = ftBtn.dataset.fastTravel as FastTravelTargetId | undefined;
    if (targetId) {
      click();
      host.cb.onFastTravel?.(targetId);
    }
    return true;
  }
  const roomBtn = pick('[data-map-room]');
  if (!roomBtn) return false;
  click();
  const roomId = Number(roomBtn.dataset.mapRoom);
  host.roomsFocusRoomId = Number.isFinite(roomId) ? roomId : null;
  host.activeTab = 'rooms';
  host.activeWaMsgId = null;
  host.render();
  return true;
}

function handlePhoneRoomsSection(ctx: PhoneClickCtx): boolean {
  const { host, st, pick, click } = ctx;
  const focus = pick('[data-kos-focus]')?.dataset.kosFocus;
  if (focus) {
    click();
    host.cb.onKosFocus?.(focus);
    host.render();
    for (const selector of ['.rooms-header .slim-menu', '.kos-identity']) {
      const card = host.screenEl.querySelector<HTMLDetailsElement>(selector);
      if (card) card.open = true;
    }
    return true;
  }
  // ── Kamar Kos (di dalam layar HP) ──
  // D-35: aksi massal untuk semua kamar (pasang stok, tagih semua, servis semua).
  if (pick('[data-batch-install]')) {
    click();
    host.cb.onRoomsBulkInstall?.();
    host.render();
    return true;
  }
  if (pick('[data-batch-remind]')) {
    const eligible = getEligibleBillingReminderIndices(st);
    if (eligible.length > 0) {
      click();
      for (const idx of eligible) host.cb.onSendRentReminder(idx);
    }
    return true;
  }
  const batchMaintainBtn = pick('[data-batch-maintain]');
  if (batchMaintainBtn) {
    if (!batchMaintainBtn.hasAttribute('disabled')) {
      closeSlimMenu(host.screenEl);
      if (!approvePurchase(host.screenEl, batchMaintainBtn, maintenancePurchasePreview(st))) return true;
      click();
      host.cb.onRoomsBulkMaintain?.();
      host.render();
    }
    return true;
  }
  const filterBtn = pick('[data-room-filter]');
  if (filterBtn) {
    const next = filterBtn.dataset.roomFilter;
    closeSlimMenu(host.screenEl);
    if (!isRoomStatusFilter(next) || next === getActiveRoomFilter()) return true;
    click();
    setActiveRoomFilter(next);
    host.roomsFocusRoomId = null;
    host.render();
    host.screenEl.querySelector('.phone-rooms-body')?.scrollTo(0, 0);
    return true;
  }
  if (pick('#btn-rent-down') || pick('#btn-rent-reset') || pick('#btn-rent-up')) {
    const current = Math.max(-20, Math.min(25, st.risk?.rentMarkupPct ?? 0));
    const next = pick('#btn-rent-reset') ? 0 : pick('#btn-rent-down') ? current - 5 : current + 5;
    click();
    host.cb.onRoomsMarkup?.(next);
    host.render();
    return true;
  }
  const deltaBtn = pick('[data-room-delta]');
  if (deltaBtn) {
    const rIdx = Number(deltaBtn.dataset.roomDelta);
    const step = Number(deltaBtn.dataset.delta);
    if (Number.isFinite(rIdx) && Number.isFinite(step)) {
      click();
      host.cb.onRoomsRentDelta?.(rIdx, step);
      host.render();
    }
    return true;
  }
  const installBtn = pick('[data-install-room]');
  if (installBtn) {
    const rIdx = Number(installBtn.dataset.installRoom);
    const ft = installBtn.dataset.installType as FurnitureType;
    click();
    host.cb.onRoomsInstall?.(rIdx, ft);
    host.render();
    return true;
  }
  const repairBtn = pick('[data-repair-room]');
  if (repairBtn) {
    const rIdx = Number(repairBtn.dataset.repairRoom);
    const ft = repairBtn.dataset.repairFurn as FurnitureType;
    click();
    host.cb.onRoomsRepair?.(rIdx, ft);
    host.render();
    return true;
  }
  if (pick('#btn-rooms-bulk-maintain')) {
    click();
    host.cb.onRoomsBulkMaintain?.();
    host.render();
    return true;
  }
  const lampBtn = pick('[data-fix-lamp-room]');
  if (lampBtn) {
    const rIdx = Number(lampBtn.dataset.fixLampRoom);
    click();
    host.cb.onRoomsFixLamp?.(rIdx);
    host.render();
    return true;
  }
  const layoutBtn = pick('[data-layout-room]');
  if (layoutBtn) {
    const rIdx = Number(layoutBtn.dataset.layoutRoom);
    if (Number.isFinite(rIdx)) {
      click();
      host.cb.onRoomsLayout?.(rIdx);
    }
    return true;
  }
  return false;
}

function handlePhoneWaSection(ctx: PhoneClickCtx): boolean {
  const { host, st, pick, click, goHome } = ctx;
  // ── WhatsApp ──
  const waAction = pick('[data-wa-action]');
  if (waAction) {
    const roomIdx = Number(waAction.dataset.waRoom ?? 0);
    switch (waAction.dataset.waAction) {
      case 'laundry-allow':
      case 'laundry-later':
        click();
        host.cb.onLaundryPermission?.(waAction.dataset.waMsgId ?? '', waAction.dataset.waAction === 'laundry-allow');
        break;
      case 'repair':
        host.cb.onResolvePaidComplaint(roomIdx);
        break;
      case 'chase-rent':
        host.cb.onSendRentReminder(roomIdx);
        break;
      case 'rent-nego-accept':
        click();
        host.cb.onResolveRentNegotiation?.(roomIdx, 'accept_offer');
        break;
      case 'rent-nego-counter':
        click();
        host.cb.onResolveRentNegotiation?.(roomIdx, 'counter_middle');
        break;
      case 'rent-nego-insist':
        click();
        host.cb.onResolveRentNegotiation?.(roomIdx, 'insist_full');
        break;
      case 'budewi-accept':
        click();
        host.cb.onBuDewiWaAction?.(roomIdx, 'accept');
        break;
      case 'budewi-decline':
        click();
        host.cb.onBuDewiWaAction?.(roomIdx, 'decline');
        break;
      case 'budewi-cancel':
        click();
        host.cb.onBuDewiWaAction?.(roomIdx, 'cancel');
        break;
      case 'quick-reply': {
        click();
        const msgId = waAction.dataset.waMsgId ?? '';
        const replyText = waAction.dataset.waReply ?? '';
        if (msgId && replyText) {
          closeSlimMenu(host.screenEl);
          host.cb.onQuickReplyWa?.(msgId, replyText);
        }
        break;
      }
      case 'claim':
        host.cb.onClaimWishReward(roomIdx);
        break;
      case 'shop': {
        click();
        const kind = waAction.dataset.waKind;
        host.shopRoomIdx = roomIdx;
        if (kind === 'paint') {
          host.shopCategory = 'dekor_cat';
          host.activeTab = 'shop';
        } else if (kind === 'ac' || kind === 'kasur_mewah') {
          host.shopCategory = 'furnitur';
          host.activeTab = 'shop';
        } else if (kind === 'wifi_pro' || kind === 'rak_sepatu') {
          host.renovasiFilter = 'fasilitas';
          host.activeTab = 'renovasi';
        } else {
          host.activeTab = 'shop';
        }
        host.render();
        const filter = host.screenEl.querySelector<HTMLSelectElement>('[data-hp-filter="renov"]');
        if (filter && filter.value) {
          filter.value = '';
          filter.dispatchEvent(new Event('change', { bubbles: true }));
        }
        if (kind === 'paint') {
          // Setelah render memulihkan scroll lama, prioritaskan permintaan WA sebelum layar tampil.
          const list = host.screenEl.querySelector<HTMLElement>('.phone-shop-body');
          const paint = list?.querySelector('[data-shop-paint].shop-requested');
          const detail = paint?.closest('details');
          if (detail) detail.open = true;
          if (paint) paint.scrollIntoView({ behavior: 'instant', block: 'center' });
          else if (list) list.scrollTop = 0;
          break;
        }
        requestAnimationFrame(() => {
          const hl = host.screenEl.querySelector('.shop-requested');
          if (hl) hl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
        break;
      }
    }
    return true;
  }
  if (pick('#wa-back')) {
    click();
    host.activeWaMsgId = null;
    host.render();
    return true;
  }
  if (pick('#wa-btn-notify-pkg')) {
    click();
    host.cb.onNotifyDoorPackage?.();
    return true;
  }
  const waFilterBtn = pick('[data-wa-filter]');
  if (waFilterBtn) {
    click();
    const f = waFilterBtn.dataset.waFilter;
    if (f === 'all' || f === 'unread' || f === 'urgent') {
      host.waFilter = f;
      host.render();
    }
    return true;
  }
  const waItem = pick('[data-mid]');
  if (waItem) {
    click();
    const mid = waItem.dataset.mid || null;
    host.activeWaMsgId = mid;
    if (mid) host.cb.onMarkWaRead(mid);
    host.render();
    return true;
  }
  return false;
}

function handlePhoneCalendarSection(ctx: PhoneClickCtx): boolean {
  const { host, st, pick, click, goHome } = ctx;
  // ── Kalender ──
  if (pick('[data-festival-today]')) {
    click();
    host.cb.onFestivalToday?.();
    return true;
  }
  const calDateBtn = pick('[data-cal-date]');
  if (calDateBtn) {
    click();
    host.selectedCalDate = Number(calDateBtn.dataset.calDate);
    host.render();
    return true;
  }
  const calRemindBtn = pick('[data-cal-remind]');
  if (calRemindBtn) {
    click();
    host.cb.onSendRentReminder(Number(calRemindBtn.dataset.calRemind));
    return true;
  }
  return false;
}

function handlePhoneBillingSection(ctx: PhoneClickCtx): boolean {
  const { host, pick, click } = ctx;
  // ── Tagihan ──
  const blockTab = pick('[data-bill-block]');
  if (blockTab) {
    click();
    const blk = blockTab.dataset.billBlock;
    if (blk === 'A' || blk === 'B' || blk === 'all') {
      host.billingBlock = blk;
      host.render();
    }
    return true;
  }
  const sendAll = pick('#btn-bill-remind-all');
  if (sendAll) {
    const block = sendAll.dataset.block;
    if (block !== 'A' && block !== 'B' && block !== 'all') return true;
    const eligible = getEligibleBillingReminderIndices(ctx.st, block);
    if (eligible.length > 0) {
      click();
      for (const idx of eligible) {
        host.cb.onSendRentReminder(idx);
      }
    }
    return true;
  }
  const remindBtn = pick('[data-remind]');
  if (remindBtn) {
    host.cb.onSendRentReminder(Number(remindBtn.dataset.remind));
    return true;
  }
  return false;
}

function handlePhoneRivalSection(ctx: PhoneClickCtx): boolean {
  const { host, st, pick, click, goHome } = ctx;
  // ── Rival & Prestasi ──
  const somad = pick('[data-somad]')?.dataset.somad;
  if (somad === 'duel' || somad === 'team') {
    click();
    host.cb.onSomadChoice?.(somad);
    host.render();
    return true;
  }
  const rivalTabBtn = pick('[data-rival-tab]');
  if (rivalTabBtn) {
    click();
    host.rivalTab = rivalTabBtn.dataset.rivalTab as 'rival' | 'cerita' | 'prestasi';
    host.render();
    return true;
  }
  const achTabBtn = pick('[data-ach-tab]');
  if (achTabBtn) {
    click();
    host.rivalAchTab = achTabBtn.dataset.achTab as 'active' | 'claimed' | 'all';
    host.render();
    return true;
  }
  const claimAchBtn = pick('[data-claim-ach]');
  if (claimAchBtn) {
    click();
    host.cb.onClaimAchievement(claimAchBtn.dataset.claimAch!);
    return true;
  }
  const offer = pick('[data-kos-choice]');
  if (offer) {
    click();
    host.cb.onKosChoice?.(Number(offer.dataset.day), offer.dataset.offer ?? '', Number(offer.dataset.kosChoice));
    host.render();
    return true;
  }
  const invite = pick('[data-invite-alumni]');
  if (invite) {
    const kind = invite.dataset.inviteAlumni;
    if (kind === 'reuni' || kind === 'berbagi') {
      click();
      host.cb.onInviteAlumni?.(Number(invite.dataset.alumniIndex), kind);
      host.render();
    }
    return true;
  }
  if (pick('#phone-buy-melati')) {
    click();
    host.cb.onBuyKosMelati();
    host.render();
    return true;
  }
  const choice = pick('[data-weekly-choice]');
  if (choice) {
    click();
    host.cb.onChooseWeekly?.(choice.dataset.weeklyChoice ?? '', Number(choice.dataset.week));
    host.render();
    const card = host.screenEl.querySelector<HTMLDetailsElement>('[data-phone-section="weekly"]');
    if (card) {
      card.open = true;
      card.scrollIntoView({ block: 'nearest' });
    }
    return true;
  }
  if (pick('#phone-claim-weekly')) {
    click();
    host.cb.onClaimWeeklyChallenge?.();
    host.render();
    return true;
  }
  if (pick('#phone-fulfill-community-order')) {
    click();
    host.cb.onFulfillCommunityOrder?.();
    host.render();
    return true;
  }
  const albumMsBtn = pick('[data-claim-album-milestone]');
  if (albumMsBtn) {
    const id = albumMsBtn.dataset.claimAlbumMilestone;
    if (id === 'half' || id === 'full') {
      click();
      host.cb.onClaimAlbumMilestone?.(id);
      host.render();
      return true;
    }
  }
  if (pick('#phone-pay-thr')) {
    click();
    host.cb.onPayLebaranThr?.();
    host.render();
    return true;
  }
  return false;
}

function handlePhoneBankSection(ctx: PhoneClickCtx): boolean {
  const { host, st, pick, click, goHome } = ctx;
  // ── m-Banking ──
  const bankTabBtn = pick('[data-bank-tab]');
  if (bankTabBtn) {
    click();
    host.bankTab = bankTabBtn.dataset.bankTab as BankSubTab;
    host.render();
    return true;
  }
  if (pick('[data-open-bank-loan]')) {
    click();
    host.activeTab = 'bank';
    host.bankTab = 'pinjaman';
    host.render();
    return true;
  }
  if (pick('#phone-toggle-promo')) {
    click();
    host.cb.onTogglePromo();
    return true;
  }
  if (pick('#phone-buy-supplies')) {
    click();
    host.cb.onBuySupplies('laundry');
    host.render();
    return true;
  }
  if (pick('#phone-loan-kur')) {
    click();
    host.cb.onTakeLoan('kur');
    return true;
  }
  if (pick('#phone-loan-bank')) {
    click();
    host.cb.onTakeLoan('bank');
    return true;
  }
  if (pick('#phone-loan-shark')) {
    click();
    host.cb.onTakeLoan('rentenir');
    return true;
  }
  if (pick('#phone-toggle-loan-autodebit')) {
    click();
    host.cb.onToggleLoanAutoDebit?.();
    host.render();
    return true;
  }
  if (pick('#phone-repay-full')) {
    click();
    host.showInstallmentForm = false;
    host.cb.onRepayLoan();
    return true;
  }
  if (pick('#phone-toggle-installment')) {
    click();
    host.showInstallmentForm = !host.showInstallmentForm;
    host.render();
    return true;
  }
  if (pick('#phone-repay-custom')) {
    click();
    const inputEl = host.screenEl.querySelector<HTMLInputElement>('#phone-installment-input');
    host.cb.onRepayLoan(inputEl ? Number(inputEl.value) : 0);
    return true;
  }
  const quickChip = pick('.loan-quick-chip');
  if (quickChip) {
    click();
    const inputEl = host.screenEl.querySelector<HTMLInputElement>('#phone-installment-input');
    if (inputEl && quickChip.dataset.cicil) inputEl.value = quickChip.dataset.cicil;
    return true;
  }
  if (pick('#phone-emg-sell')) {
    click();
    host.cb.onEmergencySellFurniture();
    return true;
  }
  if (pick('#phone-emg-daily')) {
    click();
    host.cb.onEmergencyDailyRent();
    return true;
  }
  if (pick('#phone-emg-advance')) {
    click();
    host.cb.onEmergencyAdvanceRent();
    return true;
  }
  const investGoalBtn = pick('[data-invest-goal]');
  if (investGoalBtn) {
    click();
    const goalId = investGoalBtn.dataset.investGoal;
    if (goalId === 'reksa_kos' || goalId === 'dana_renovasi_megah') {
      host.cb.onStartInvestmentGoal?.(goalId as LateGameInvestmentGoalId);
    }
    return true;
  }
  const investDepositBtn = pick('[data-invest-deposit]');
  if (investDepositBtn) {
    click();
    const amount = Number(investDepositBtn.dataset.investDeposit);
    if (Number.isFinite(amount)) host.cb.onDepositInvestmentGoal?.(amount);
    return true;
  }
  if (pick('[data-invest-cancel]')) {
    click();
    host.cb.onCancelInvestmentGoal?.();
    return true;
  }
  return false;
}

function handlePhoneShopSection(ctx: PhoneClickCtx): boolean {
  const { host, st, pick, click, goHome } = ctx;
  // ── Toko Online ──
  const shopCatBtn = pick('[data-shop-cat]');
  if (shopCatBtn) {
    click();
    host.shopCategory = shopCatBtn.dataset.shopCat as ShopCategoryTab;
    host.render();
    return true;
  }
  const renovBtn = pick('[data-renov-filter]');
  if (renovBtn) {
    click();
    host.renovasiFilter = renovBtn.dataset.renovFilter as RenovasiFilter;
    host.render();
    return true;
  }
  const toggleInstalledBtn = pick('[data-shop-toggle-installed]');
  if (toggleInstalledBtn) {
    click();
    host.showInstalledItems = !host.showInstalledItems;
    host.render();
    return true;
  }
  const paintBtn = pick('[data-shop-paint]');
  if (paintBtn) {
    host.cb.onBuyPaint(host.shopRoomIdx, paintBtn.dataset.shopPaint as WallPaintId);
    return true;
  }
  const stockBtn = pick('[data-shop-stock]');
  if (stockBtn) {
    host.cb.onInstallStock(host.shopRoomIdx, stockBtn.dataset.shopStock as FurnitureType);
    return true;
  }
  const fleaBtn = pick('[data-flea-buy]');
  if (fleaBtn && fleaBtn.dataset.fleaBuy) {
    host.cb.onBuyFleaMarketOffer?.(host.shopRoomIdx, fleaBtn.dataset.fleaBuy);
    return true;
  }
  const buyBtn = pick('[data-shop-buy]');
  if (buyBtn) {
    const mode = buyBtn.dataset.delivery === 'instant' ? 'instant' : 'regular';
    const quote = furniturePurchasePreview(st, host.shopRoomIdx, buyBtn.dataset.shopBuy ?? '', mode);
    if (!quote || buyBtn.hasAttribute('disabled') || !approvePurchase(host.screenEl, buyBtn, quote)) return true;
    host.cb.onBuyFurniture(host.shopRoomIdx, buyBtn.dataset.shopBuy as FurnitureType, mode);
    return true;
  }
  const extPaintBtn = pick('[data-ext-paint]');
  if (extPaintBtn) {
    host.cb.onBuyExteriorPaint(
      extPaintBtn.dataset.extPaint as 'default' | 'putih' | 'sage' | 'terakota' | 'biru' | 'krem_cerah'
    );
    return true;
  }
  const upgBtn = pick('[data-shop-upg]');
  if (upgBtn) {
    if (upgBtn.hasAttribute('disabled') || !approvePurchase(host.screenEl, upgBtn, upgradePurchasePreview(st, upgBtn.dataset.shopUpg ?? ''))) return true;
    host.cb.onBuyUpgrade(upgBtn.dataset.shopUpg as GlobalUpgradeType);
    return true;
  }
  if (pick('#phone-shop-side-biz')) {
    click();
    host.cb.onOpenSideBusiness();
    return true;
  }
  if (pick('#phone-adopt-cat')) {
    host.cb.onAdoptPetCat();
    return true;
  }
  if (pick('#phone-adopt-dog')) {
    host.cb.onAdoptPetDog();
    return true;
  }
  if (pick('#phone-hire-staff')) {
    host.cb.onHireStaff();
    return true;
  }
  if (pick('#phone-hire-laundry-staff')) {
    host.cb.onHireLaundryStaff();
    return true;
  }
  const salaryBtn = pick('[data-staff-salary]');
  if (salaryBtn) {
    click();
    host.cb.onNegotiateStaffSalary?.(
      salaryBtn.dataset.staffSalary as StaffId,
      Number(salaryBtn.dataset.staffOffer ?? 0)
    );
    host.render();
    return true;
  }
  const payArrearsBtn = pick('[data-pay-staff-arrears]');
  if (payArrearsBtn) {
    click();
    host.cb.onPayStaffArrears?.();
    host.render();
    return true;
  }
  const upgradeBagBtn = pick('[data-upgrade-bag]');
  if (upgradeBagBtn && !upgradeBagBtn.hasAttribute('disabled')) {
    click();
    host.cb.onUpgradeBag?.();
    host.render();
    return true;
  }
  const staffAutoBtn = pick('[data-staff-automation]');
  if (staffAutoBtn && !staffAutoBtn.hasAttribute('disabled')) {
    click();
    host.cb.onBuyStaffAutomation?.(staffAutoBtn.dataset.staffAutomation as 'ujangAutoMaintain' | 'riniAutoLaundry');
    host.render();
    return true;
  }
  const toolUpgradeBtn = pick('[data-tool-upgrade]');
  if (toolUpgradeBtn && !toolUpgradeBtn.hasAttribute('disabled')) {
    click();
    host.cb.onBuyToolUpgrade?.(toolUpgradeBtn.dataset.toolUpgrade as 'autoSprinkler' | 'proFishingRod');
    host.render();
    return true;
  }
  const buyPlantBtn = pick('[data-buy-plant]');
  if (buyPlantBtn) {
    const kind = buyPlantBtn.dataset.buyPlant;
    if ((kind !== 'maple' && kind !== 'bonsai') || buyPlantBtn.hasAttribute('disabled')) return true;
    const mode = buyPlantBtn.dataset.delivery === 'instant' ? 'instant' : 'regular';
    if (!approvePurchase(host.screenEl, buyPlantBtn, plantPurchasePreview(st, kind, mode))) return true;
    host.cb.onBuyPlant(kind, mode);
    return true;
  }
  const placePlantBtn = pick('[data-place-plant]');
  if (placePlantBtn) {
    host.cb.onPlacePlant(placePlantBtn.dataset.placePlant as 'bonsai' | 'maple');
    return true;
  }
  if (pick('#phone-remove-nearest-plant')) {
    host.cb.onRemoveNearestPlant();
    return true;
  }
  const kosThemeBtn = pick('[data-kos-theme]');
  if (kosThemeBtn) {
    host.cb.onBuyKosTheme?.(kosThemeBtn.dataset.kosTheme as KosThemeId);
    host.render();
    return true;
  }
  const yardDecorBtn = pick('[data-yard-decor]');
  if (yardDecorBtn) {
    host.cb.onBuyYardDecor?.(yardDecorBtn.dataset.yardDecor as YardDecorId);
    host.render();
  }
  return false;
}

