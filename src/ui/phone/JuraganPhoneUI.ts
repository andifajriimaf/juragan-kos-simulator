import type { DeliveryMode } from '../../game/sideZone/marketRules.ts';
import { dismissPurchasePreview } from './purchasePreview.ts';
import { closeSlimMenu } from './slimControls.ts';
import { PhoneViewMemory } from './viewMemory.ts';
import { filterApps, renderPinnedIcons, setFinder, setOverview } from './appShortcuts.ts';
import { filterPhoneRows } from './hubFilters.ts';
import { renderPhoneErrorState } from '../uiStates.ts';
import { visitApp } from './hubData.ts';
import { renderBusiness, renderGuide, renderNotices } from './hubViews.ts';
import type { NotificationAction } from '../notifications/notificationActions.ts';
import {
  FurnitureType,
  GameState,
  GlobalUpgradeType,
  KosThemeId,
  LateGameInvestmentGoalId,
  EndgameGoalId,
  DailyTaskFocusId,
  RoomState,
  StaffId,
  WallPaintId,
  YardDecorId,
} from '../../types';

import { formatClock } from '../../data/data';
import { sfx } from '../../audio';
import { renderBillingTab, type BillingBlockFilter } from './billingTab.ts';
import { renderBankTab, type BankSubTab } from './bankTab.ts';
import { isPhoneTourActive, renderHomeParts, renderPhoneContextTip } from './homeTab.ts';
import { renderCalendarTab } from './calendarTab.ts';
import { renderTasksTab } from './tasksTab.ts';
import { renderRoomsTab } from './roomsTab.ts';
import { renderReportTab } from './reportTab.ts';
import { renderWeatherApp } from './weatherTab.ts';
import { renderMapTab } from './mapTab.ts';
import type { FastTravelTargetId, KosMapPlayerPos } from '../../game/core/kosMap.ts';
import type { MapPinId, MapZoneId } from './mapLayout.ts';
import type { DailyTaskId } from '../../game/core/dailyTaskList.ts';
import { renderRivalTab } from './rivalTab.ts';
import { handlePhoneScreenClick } from './screenActions.ts';
import { renderWhatsAppTab, type WaFilterMode } from './whatsAppTab.ts';
import { renderKosThemeApp, renderRenovasiApp, renderShopTab, renderStaffApp, type RenovasiFilter } from './shopTab.ts';
import { makeUniqueNpcAvatar } from '../dialogue/npcAvatar.ts';
import { PHONE_THEME_ENABLED, isPhoneTheme, PHONE_THEME_KEY, renderPhoneThemeTab, type PhoneTheme } from './themeTab.ts';

export type PhoneAppTab = 'home' | 'wa' | 'calendar' | 'tugas' | 'laporan' | 'cuaca' | 'peta' | 'rooms' | 'billing' | 'bank' | 'keuangan' | 'shop' | 'renovasi' | 'tema_kos' | 'staf' | 'rival' | 'theme' | 'usaha' | 'panduan' | 'notices';
export type { ShopCategoryTab };
import type { ShopCategoryTab } from './shopTab.ts';

export { makeUniqueNpcAvatar };

export interface PhoneCallbacks {
  onSettings?: () => void;
  phoneNotices?: () => readonly { level: string; message: string; action?: NotificationAction | null }[];
  onResolvePaidComplaint: (roomIndex: number) => void;
  onClaimWishReward: (roomIndex: number) => void;
  onOpenShop: () => void;
  onSendRentReminder: (roomIndex: number) => void;
  onLaundryPermission?: (id: string, allow: boolean) => void;
  onQuickReplyWa?: (msgId: string, replyText: string) => void;
  onResolveRentNegotiation?: (roomIndex: number, decision: 'accept_offer' | 'counter_middle' | 'insist_full') => void;
  onBuDewiWaAction?: (roomIndex: number, action: 'accept' | 'decline' | 'cancel') => void;
  onNotifyDoorPackage?: () => void;
  onMarkWaRead: (threadKey?: string) => void;
  onBuyPaint: (roomIndex: number, paintId: WallPaintId) => void;
  onBuyExteriorPaint: (paintId: 'default' | 'putih' | 'sage' | 'terakota' | 'biru' | 'krem_cerah') => void;
  onKosFocus?: (focus: string) => void;
  onTogglePromo: () => void;
  onInstallStock: (roomIndex: number, itemId: FurnitureType) => void;
  onBuyFurniture: (roomIndex: number, itemId: FurnitureType, mode: DeliveryMode) => void;
  onBuyFleaMarketOffer?: (roomIndex: number, offerId: string) => void;
  onBuyUpgrade: (upgId: GlobalUpgradeType) => void;
  onOpenSideBusiness: () => void;
  onClaimAchievement: (achievementId: string) => void;
  onAdoptPetCat: () => void;
  onAdoptPetDog: () => void;
  onHireStaff: () => void;
  onHireLaundryStaff: () => void;
  onNegotiateStaffSalary?: (id: StaffId, offer: number) => void;
  onPayStaffArrears?: () => void;
  onUpgradeBag?: () => void;
  onBuyStaffAutomation?: (id: 'ujangAutoMaintain' | 'riniAutoLaundry') => void;
  onBuyToolUpgrade?: (id: 'autoSprinkler' | 'proFishingRod') => void;
  onBuyPlant: (kind: 'bonsai' | 'maple', mode: DeliveryMode) => void;
  onPlacePlant: (kind: 'bonsai' | 'maple') => void;
  onRemoveNearestPlant: () => void;
  onSomadChoice?: (choice: 'duel' | 'team') => void;
  onBuyKosMelati: () => void;
  onTakeLoan: (kind: 'bank' | 'rentenir' | 'kur') => void;
  onRepayLoan: (amount?: number) => void;
  onToggleLoanAutoDebit?: () => void;
  onBuySupplies: (kind: 'laundry' | 'warung') => void;
  onEmergencySellFurniture: () => void;
  onEmergencyDailyRent: () => void;
  onEmergencyAdvanceRent: () => void;
  /** Target investasi akhir permainan (opsional): pilih, setor, atau batalkan. */
  onStartInvestmentGoal?: (id: LateGameInvestmentGoalId) => void;
  onDepositInvestmentGoal?: (amount: number) => void;
  onCancelInvestmentGoal?: () => void;
  onBuyKosTheme?: (themeId: KosThemeId) => void;
  onBuyYardDecor?: (decorId: YardDecorId) => void;
  onVillageFund?: (level: number) => void;
  onRoomsMarkup?: (nextPct: number) => void;
  onRoomsRentDelta?: (roomIdx: number, step: number) => void;
  onRoomsInstall?: (roomIdx: number, itemId: FurnitureType) => void;
  onRoomsRepair?: (roomIdx: number, itemId: FurnitureType) => void;
  onRoomsFixLamp?: (roomIdx: number) => void;
  onRoomsLayout?: (roomIdx: number) => void;
  onRoomsBulkMaintain?: () => void;
  /** D-35: pasang semua stok furnitur ke kamar yang belum memilikinya sekaligus. */
  onRoomsBulkInstall?: () => void;
  onChooseWeekly?: (kind: string, week: number) => void;
  onClaimWeeklyChallenge?: () => void;
  onKosChoice?: (day: number, kind: string, choice: number) => void;
  onInviteAlumni?: (index: number, kind: 'reuni' | 'berbagi') => void;
  onFulfillCommunityOrder?: () => void;
  onClaimAlbumMilestone?: (milestoneId: 'half' | 'full') => void;
  onPayLebaranThr?: () => void;
  onFestivalToday?: () => void;
  onOpenRooms?: (roomId?: number) => void;
  /** Lompat cepat (fast travel) dari Peta Kos ke titik strategis. */
  onFastTravel?: (targetId: FastTravelTargetId) => void;
  /** Masuk ke Rumah Juragan (Kamar Pemilik) dari pin Peta Kos. */
  onOpenOwnerRoom?: () => void;
  /** Ketuk baris tugas di aplikasi Tugas (lihat petunjuk lokasi). */
  onTapDailyTask?: (taskId: DailyTaskId) => void;
  /** P4-03: pilih fokus target aktivitas harian (seimbang / bersih / sosial). */
  onSelectDailyTaskFocus?: (focusId: DailyTaskFocusId) => void;
  /** P4-05: klaim hadiah tantangan aktivitas harian late game. */
  onClaimDailyTaskChallenge?: () => void;
  /** P4-21/22: klaim hadiah target akhir (setelah fasilitas lengkap / pasca level maksimal). */
  onLegacyPath?: (id: string) => void;
  onClaimEndgameGoal?: (id: EndgameGoalId) => void;
  onClose: () => void;
}

type PhoneOrigin = {
  activeTab: PhoneAppTab;
  activeWaMsgId: string | null;
  roomsFocusRoomId: number | null;
  bankTab: BankSubTab;
  mapSelectedPin: MapPinId | null;
  sheetIndex: number;
};

export class JuraganPhoneUI {
  private readonly origins: PhoneOrigin[] = [];
  private lastHome: ReturnType<typeof renderHomeParts> | null = null;
  private transition?: Animation;
  private returning = false;
  private readonly abort = new AbortController();
  private overlay: HTMLElement;
  private deviceEl: HTMLElement | null = null;
  // State di bawah ini juga dibaca & diubah handler klik di `./phone/screenActions.ts`,
  // jadi sengaja tidak `private` agar cocok dengan interface `PhoneScreenHost`.
  screenEl: HTMLElement;
  activeTab: PhoneAppTab = 'home';
  activeWaMsgId: string | null = null;
  selectedCalDate: number | null = null;
  /** Laporan Mingguan: offset minggu (0 = minggu ini, -1 = minggu lalu) & hari yang dibuka. */
  reportWeekOffset = 0;
  selectedReportDay: number | null = null;
  roomsFocusRoomId: number | null = null;
  billingBlock: BillingBlockFilter = 'all';
  shopCategory: ShopCategoryTab = 'furnitur';
  bankTab: BankSubTab = 'ringkasan';
  rivalTab: 'rival' | 'cerita' | 'prestasi' = 'rival';
  renovasiFilter: RenovasiFilter = 'kategori';
  taskView = 'daily';
  shopRoomIdx = 0;
  showPhoneGuide = false;
  phoneGuideStep = 0;
  showShopGuide = false;
  showInstalledItems = false;
  showWaGuide = false;
  waFilter: WaFilterMode = 'all';
  showInstallmentForm = false;
  phoneTheme: PhoneTheme = 'daylight';
  state: GameState | null = null;
  /** Pin lokasi yang sedang dipilih di Peta Kos (menampilkan kartu aksi ringkas). */
  mapSelectedPin: MapPinId | null = null;
  /** Posisi pemain di dunia untuk penanda "Kamu" di Peta Kos (referensi langsung, tanpa alokasi). */
  private playerPos: KosMapPlayerPos | null = null;
  private mapZone: MapZoneId = 'kos';
  private mapOwnerRoom = false;
  cb: PhoneCallbacks;

  public navigateBack(): void {
    if (this.isTourLocked()) return;
    sfx.playClick();
    if (this.screenEl.querySelector('.phone-overview:not([hidden])')) {
      setOverview(this.screenEl, false);
      return;
    }
    if (this.screenEl.querySelector('.app-finder:not([hidden])')) {
      setFinder(this.screenEl, false);
      return;
    }
    if (closeSlimMenu(this.screenEl) || dismissPurchasePreview(this.screenEl)) return;
    if (this.activeTab === 'wa' && this.activeWaMsgId) {
      this.activeWaMsgId = null;
      this.render();
    } else if (this.activeTab !== 'home') {
      const sheet = this.screenEl.querySelector<HTMLDetailsElement>('.agenda-sheet[open]');
      if (sheet) {
        sheet.open = false;
        return;
      }
      if (this.activeTab === 'peta' && this.mapSelectedPin) {
        this.mapSelectedPin = null;
      } else if (this.activeTab === 'renovasi' && this.renovasiFilter !== 'kategori' &&
        !['wa', 'usaha'].includes(this.origins.at(-1)?.activeTab ?? '')) {
        this.renovasiFilter = 'kategori';
        this.returning = true;
      } else if (this.activeTab === 'bank' && this.bankTab !== 'ringkasan') {
        this.bankTab = 'ringkasan';
      } else {
        const origin = this.origins.pop();
        this.activeTab = origin?.activeTab ?? 'home';
        this.activeWaMsgId = origin?.activeWaMsgId ?? null;
        if (origin) {
          this.roomsFocusRoomId = origin.roomsFocusRoomId;
          this.bankTab = origin.bankTab;
          this.mapSelectedPin = origin.mapSelectedPin;
        }
        this.returning = true;
        this.render();
        if (origin && origin.sheetIndex >= 0) {
          const sheet = this.screenEl.querySelectorAll<HTMLDetailsElement>('.agenda-sheet')[origin.sheetIndex];
          if (sheet) sheet.open = true;
        }
        return;
      }
      this.render();
    } else {
      this.close();
    }
  }

  constructor(cb: PhoneCallbacks) {
    this.cb = cb;
    this.overlay = document.getElementById('phone-overlay')!;
    this.screenEl = document.getElementById('phone-screen-body')!;
    this.deviceEl = document.getElementById('phone-device');
    try {
      const savedTheme = PHONE_THEME_ENABLED && localStorage.getItem(PHONE_THEME_KEY);
      if (isPhoneTheme(savedTheme)) this.phoneTheme = savedTheme;
    } catch {
      // ignore storage errors
    }

    document.getElementById('phone-nav-back')?.addEventListener('click', () => this.navigateBack(), { signal: this.abort.signal });
    document.getElementById('phone-home-bar')?.addEventListener('click', () => {
      if (this.isTourLocked()) return;
      sfx.playClick();
      this.activeTab = 'home';
      this.activeWaMsgId = null;
      this.render();
    }, { signal: this.abort.signal });
    document.getElementById('phone-nav-close')?.addEventListener('click', () => {
      if (this.isTourLocked()) return;
      sfx.playClick();
      this.close();
    }, { signal: this.abort.signal });
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) {
        if (this.isTourLocked()) return;
        sfx.playClick();
        this.close();
      }
    }, { signal: this.abort.signal });
    // Satu listener untuk seluruh isi layar HP (event delegation).
    // Render cukup mengganti innerHTML, jadi tidak ada listener baru tiap render.
    this.screenEl.addEventListener('click', (e) => this.handleScreenClick(e), { signal: this.abort.signal });
    this.screenEl.addEventListener('input', e => {
      if (e.target instanceof HTMLInputElement && e.target.matches('[data-app-query]')) filterApps(e.target);
      if (this.state && e.target instanceof HTMLElement && e.target.matches('[data-hp-filter]')) {
        filterPhoneRows(this.screenEl, this.state);
      }
    }, { signal: this.abort.signal });
    this.screenEl.addEventListener('change', (e) => {
      const target = e.target;
      if (this.state && target instanceof HTMLSelectElement && target.matches('[data-hp-filter]')) {
        filterPhoneRows(this.screenEl, this.state);
        if (target.dataset.hpFilter === 'status') {
          closeSlimMenu(this.screenEl);
          this.screenEl.querySelector('.phone-rooms-body')?.scrollTo(0, 0);
        }
      } else if (target instanceof HTMLSelectElement && target.id === 'phone-shop-room-select') {
        sfx.playClick();
        this.shopRoomIdx = Number(target.value);
        this.render();
      }
    }, { signal: this.abort.signal });
  }

  /** Removes every phone listener registered in the constructor. */
  public dispose(): void {
    this.transition?.cancel();
    this.abort.abort();
    if (this.closeTimer) {
      window.clearTimeout(this.closeTimer);
      this.closeTimer = 0;
    }
  }

  public get visible(): boolean {
    return !this.overlay.classList.contains('hidden');
  }

  /** Simpan referensi posisi pemain agar Peta Kos bisa menampilkan penanda "Kamu". */
  public setPlayerPosition(
    pos: KosMapPlayerPos | null,
    zone: MapZoneId = 'kos',
    ownerRoom = false
  ): void {
    this.playerPos = pos;
    this.mapZone = zone;
    this.mapOwnerRoom = ownerRoom;
  }

  public open(state: GameState, tab: PhoneAppTab = 'home') {
    this.origins.length = 0;
    if (this.state !== state) {
      this.viewMemory.clear();
      this.lastRenderKey = null;
    }
    this.state = state;
    this.activeTab = tab;
    if (tab === 'tugas') this.taskView = 'daily';
    if (tab === 'peta') this.lastRenderKey = null;
    if (tab === 'renovasi') this.renovasiFilter = 'kategori';
    if (tab === 'bank') this.bankTab = 'ringkasan';
    this.activeWaMsgId = null;
    this.mapSelectedPin = null;
    if (tab !== 'rooms') this.roomsFocusRoomId = null;
    // Buka lagi saat animasi tutup masih berjalan: batalkan, jangan sampai HP yang baru
    // dibuka ikut disembunyikan oleh timer tutup yang tertunda.
    if (this.closeTimer) {
      window.clearTimeout(this.closeTimer);
      this.closeTimer = 0;
      this.deviceEl?.classList.remove('phone-closing');
    }
    this.overlay.classList.remove('hidden');
    if (tab === 'wa') {
      this.cb.onMarkWaRead();
    }
    this.render();
  }

  public openWaThread(key: string): void {
    this.activeTab = 'wa';
    this.waFilter = 'all';
    this.activeWaMsgId = key;
    this.cb.onMarkWaRead(key);
    this.render();
  }

  public refresh(state: GameState) {
    if (this.state !== state) {
      this.origins.length = 0;
      this.viewMemory.clear();
      this.lastRenderKey = null;
    }
    this.state = state;
    if (this.visible && !this.closeTimer) this.render();
  }

  private isTourLocked(): boolean {
    return this.activeTab === 'home' && isPhoneTourActive(this.showPhoneGuide);
  }

  /** Timer animasi tutup 140 ms; non-nol berarti HP sedang dalam proses menutup. */
  private closeTimer = 0;

  public close(force = false) {
    if (!force && this.isTourLocked()) return;
    // Sudah tertutup atau sedang beranimasi tutup: jangan panggil onClose dua kali.
    if (this.closeTimer || !this.visible) return;
    this.screenEl.querySelector<HTMLDialogElement>('dialog.village[open]')?.close();
    const dev = this.deviceEl;
    const reduced = typeof document !== 'undefined' && document.body.classList.contains('reduce-motion');
    // Status game (kontrol, modal, pengingat) pulih lebih dulu supaya pemanggil yang langsung
    // membuka modal lain tidak ditimpa 140 ms kemudian; overlay HP hanya memutar animasi tutup.
    this.cb.onClose();
    const release = () => {
      if (this.lastRenderKey) this.viewMemory.capture(this.screenEl, this.lastRenderKey);
      this.lastRenderKey = null;
      this.lastHome = null;
      this.transition?.cancel();
      this.transition = undefined;
      this.screenEl.replaceChildren();
    };
    if (dev && !reduced) {
      dev.classList.add('phone-closing');
      this.closeTimer = window.setTimeout(() => {
        this.closeTimer = 0;
        dev.classList.remove('phone-closing');
        this.overlay.classList.add('hidden');
        release();
      }, 140);
      return;
    }
    this.overlay.classList.add('hidden');
    release();
  }

  private readonly viewMemory = new PhoneViewMemory();
  private lastRenderKey: string | null = null;

  private getRenderKey(): string {
    switch (this.activeTab) {
      case 'tugas': return 'tugas:' + this.taskView;
      case 'shop':
        return `shop:${this.shopCategory}:${this.shopRoomIdx}`;
      case 'renovasi':
        return `renovasi:${this.renovasiFilter}`;
      case 'bank':
        return `bank:${this.bankTab}`;
      case 'billing':
        return `billing:${this.billingBlock}`;
      case 'rival':
        return `rival:${this.rivalTab}:${this.rivalAchTab}`;
      case 'wa':
        return `wa:${this.activeWaMsgId ?? 'list'}:${this.waFilter}`;
      case 'laporan':
        return `laporan:${this.reportWeekOffset}`;
      case 'rooms':
        return `rooms:${this.activeTab === 'rooms' ? (this.roomsFocusRoomId ?? 'x') : 'x'}`;
      default:
        return this.activeTab;
    }
  }

  render() {
    const st = this.state;
    if (!st) return;

    if (this.activeTab === 'keuangan') {
      this.activeTab = 'bank';
      this.bankTab = 'keuangan';
    }
    const renderKey = this.getRenderKey();
    const sameView = this.lastRenderKey === renderKey;
    const focus = this.lastRenderKey ? this.viewMemory.capture(this.screenEl, this.lastRenderKey) : null;
    const focusRoom = this.activeTab === 'rooms' && !sameView && this.roomsFocusRoomId !== null;
    const statusTime = document.getElementById('phone-status-time');
    const clock = formatClock(st.timeOfDay);
    if (statusTime && statusTime.textContent !== clock) statusTime.textContent = clock;
    if (this.deviceEl) {
      if (this.deviceEl.dataset.phoneTheme !== this.phoneTheme) this.deviceEl.dataset.phoneTheme = this.phoneTheme;
      this.deviceEl.classList.toggle('phone-tour-locked', this.isTourLocked());
    }

    const slim = this.activeTab === 'wa' || this.activeTab === 'rooms' || this.activeTab === 'shop';
    this.screenEl.classList.toggle('phone-slim', slim);
    visitApp(st, this.activeTab);
    if (this.activeTab === 'home') this.origins.length = 0;
    else this.lastHome = null;
    // Animasi hanya saat berganti aplikasi, tanpa memaksa browser menghitung layout.
    if (this.lastRenderKey && this.lastRenderKey.split(':')[0] !== this.activeTab) {
      this.transition?.cancel();
      if (!document.body.classList.contains('reduce-motion') && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const back = this.returning || this.activeTab === 'home';
        this.transition = this.screenEl.animate?.([
          { opacity: 0.72, transform: `translateX(${back ? -6 : 6}px)` },
          { opacity: 1, transform: 'none' },
        ], { duration: 140, easing: 'ease-out' });
      }
    }
    this.returning = false;
    try {
    if (this.activeTab === 'usaha') {
      this.screenEl.innerHTML = renderBusiness(st);
    } else if (this.activeTab === 'panduan') {
      this.screenEl.innerHTML = renderGuide();
    } else if (this.activeTab === 'notices') {
      this.screenEl.innerHTML = renderNotices(this.cb.phoneNotices?.() ?? [], st);
    } else if (PHONE_THEME_ENABLED && this.activeTab === 'theme') {
      this.screenEl.innerHTML = renderPhoneThemeTab(this.phoneTheme);
    } else if (this.activeTab === 'home') {
      const next = renderHomeParts(st, {
        phoneTheme: this.phoneTheme,
        showPhoneGuide: this.showPhoneGuide,
        phoneGuideStep: this.phoneGuideStep,
      });
      // Saldo/rating berubah tanpa perubahan ikon atau aksi: pertahankan DOM grid dan fokus.
      const hero = sameView ? this.screenEl.querySelector('.phone-hero-widget') : null;
      if (hero && this.lastHome?.wrapper === next.wrapper && this.lastHome.content === next.content) {
        if (this.lastHome.hero !== next.hero) hero.outerHTML = next.hero.trim();
        this.lastHome = next;
        return;
      }
      const keepOverview = sameView && this.screenEl.querySelector('.phone-overview:not([hidden])');
      this.lastHome = next;
      this.screenEl.innerHTML = next.wrapper + next.hero + next.content;
      renderPinnedIcons(this.screenEl);
      if (keepOverview) setOverview(this.screenEl, true);
      const spot = this.screenEl.querySelector<HTMLElement>('.phone-app-icon.tour-spotlight');
      if (spot && typeof spot.scrollIntoView === 'function') {
        spot.scrollIntoView({ block: 'start' });
      }
    } else if (this.activeTab === 'wa') {
      const out = renderWhatsAppTab(st, {
        activeWaMsgId: this.activeWaMsgId,
        showWaGuide: this.showWaGuide,
        waFilter: this.waFilter,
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
    } else if (this.activeTab === 'tugas') {
      this.screenEl.innerHTML = renderTasksTab(st, this.taskView);
    } else if (this.activeTab === 'laporan') {
      this.screenEl.innerHTML = renderReportTab(st, {
        weekOffset: this.reportWeekOffset,
        selectedDay: this.selectedReportDay,
      });
    } else if (this.activeTab === 'cuaca') {
      this.screenEl.innerHTML = renderWeatherApp(st);
    } else if (this.activeTab === 'peta') {
      const expanded = !sameView || !!this.screenEl.querySelector('dialog.village[open]');
      this.screenEl.innerHTML = renderMapTab(st, {
        playerPos: this.playerPos,
        zone: this.mapZone,
        ownerRoom: this.mapOwnerRoom,
        selectedPin: this.mapSelectedPin,
      });
      const village = this.screenEl.querySelector<HTMLDialogElement>('dialog.village');
      if (expanded && village?.showModal && village.isConnected) {
        const card = this.screenEl.querySelector('.atlas-layer');
        if (card) village.append(card);
        village.oncancel = event => {
          if (this.mapSelectedPin) {
            event.preventDefault();
            this.navigateBack();
          }
        };
        village.showModal();
      }
    } else if (this.activeTab === 'rooms') {
      this.screenEl.innerHTML = renderRoomsTab(st, this.roomsFocusRoomId);
      const focusId = this.roomsFocusRoomId;
      if (focusRoom && focusId !== null) {
        const card = document.getElementById(`room-card-${focusId}`);
        if (card && typeof card.scrollIntoView === 'function') {
          card.scrollIntoView({ block: 'start' });
        }
      }
    } else if (this.activeTab === 'billing') {
      this.screenEl.innerHTML = renderBillingTab(st, this.billingBlock);
    } else if (this.activeTab === 'bank') {
      this.screenEl.innerHTML = renderBankTab(st, {
        bankTab: this.bankTab,
        showInstallmentForm: this.showInstallmentForm,
      });
    } else if (this.activeTab === 'shop') {
      if (this.shopRoomIdx >= st.rooms.length) this.shopRoomIdx = 0;
      if (this.shopCategory === 'renovasi') {
        this.screenEl.innerHTML = renderRenovasiApp(st, {
          shopCategory: 'renovasi',
          shopRoomIdx: this.shopRoomIdx,
          renovasiFilter: this.renovasiFilter,
          showShopGuide: this.showShopGuide,
          showInstalledItems: this.showInstalledItems,
        });
      } else if (this.shopCategory === 'staf') {
        this.screenEl.innerHTML = renderStaffApp(st);
      } else {
        this.screenEl.innerHTML = renderShopTab(st, {
          shopCategory: this.shopCategory,
          shopRoomIdx: this.shopRoomIdx,
          renovasiFilter: this.renovasiFilter,
          showShopGuide: this.showShopGuide,
          showInstalledItems: this.showInstalledItems,
        });
      }
    } else if (this.activeTab === 'renovasi') {
      if (this.shopRoomIdx >= st.rooms.length) this.shopRoomIdx = 0;
      this.screenEl.innerHTML = renderRenovasiApp(st, {
        shopCategory: 'renovasi',
        shopRoomIdx: this.shopRoomIdx,
        renovasiFilter: this.renovasiFilter,
        showShopGuide: this.showShopGuide,
        showInstalledItems: this.showInstalledItems,
      });
    } else if (this.activeTab === 'tema_kos') {
      this.screenEl.innerHTML = renderKosThemeApp(st);
    } else if (this.activeTab === 'staf') {
      this.screenEl.innerHTML = renderStaffApp(st);
    } else if (this.activeTab === 'rival') {
      this.screenEl.innerHTML = renderRivalTab(st, {
        rivalTab: this.rivalTab,
        rivalAchTab: this.rivalAchTab,
      });
    }
    } catch {
      // State error yang konsisten bila salah satu layar HP gagal dirender.
      this.screenEl.innerHTML = renderPhoneErrorState();
    }

    if (!slim && this.activeTab !== 'home') {
      const tipHtml = renderPhoneContextTip(this.activeTab);
      if (tipHtml) {
        const content = this.screenEl.querySelector('.renov-info, .phone-scroll-body, .wa-list, .wa-thread') ?? this.screenEl;
        content.insertAdjacentHTML('beforeend', tipHtml);
      }
    }

    // Deep link kamar dan spotlight tutorial mengalahkan posisi scroll lama.
    const followTarget = focusRoom || (this.activeTab === 'home' && this.isTourLocked());
    if (!focusRoom && this.viewMemory.restore(this.screenEl, renderKey, sameView ? focus : null)) {
      filterPhoneRows(this.screenEl, st);
    }
    if (!followTarget && !(this.activeTab === 'wa' && this.activeWaMsgId !== null)) {
      this.viewMemory.restoreScroll(this.screenEl, renderKey);
    }
    if ((this.activeTab === 'shop' && this.showShopGuide) ||
        (this.activeTab === 'wa' && this.showWaGuide && !this.activeWaMsgId)) {
      const guide = this.screenEl.querySelector('.phone-guide-card');
      guide?.scrollIntoView({ block: 'start' });
    }
    this.lastRenderKey = renderKey;

  }

  rivalAchTab: 'active' | 'claimed' | 'all' = 'active';


  // Semua tombol di dalam layar HP ditangani di sini lewat satu listener
  // (event delegation di constructor), jadi render tidak perlu memasang
  // ulang listener tiap kali innerHTML diganti.
  private handleScreenClick(ev: MouseEvent): void {
    const { activeTab, activeWaMsgId, roomsFocusRoomId, bankTab, mapSelectedPin } = this;
    const sheet = ev.target instanceof Element ? ev.target.closest('.agenda-sheet[open]') : null;
    const sheetIndex = sheet ? Array.from(this.screenEl.querySelectorAll('.agenda-sheet')).indexOf(sheet) : -1;
    const depth = this.origins.length;
    handlePhoneScreenClick(ev, this);
    if (this.activeTab === activeTab || activeTab === 'home' || this.activeTab === 'home') return;
    if (this.origins.length < depth) return;
    // Potong siklus A → B → A dan batasi riwayat ke satu entri per aplikasi.
    const previous = this.origins.findIndex(origin => origin.activeTab === this.activeTab);
    if (previous >= 0) this.origins.length = previous;
    else this.origins.push({ activeTab, activeWaMsgId, roomsFocusRoomId, bankTab, mapSelectedPin, sheetIndex });
  }

}

export function roomFurnishSummary(room: RoomState): number {
  return Object.values(room.furniture).filter(Boolean).length;
}
