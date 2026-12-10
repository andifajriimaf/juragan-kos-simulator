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

function escHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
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
import { ENDING_CATALOG } from '../storyEndings';
import { ACHIEVEMENTS } from '../storyAchievements';
import { getDailyVillageGossip } from '../storyGossip';
import { CHARACTER_ARCS } from '../storyArcs';
import {
  ensureStoryProgress,
  getCurrentPlayerLevel,
  getRivalStats,
} from '../story';
import { computeMinInstallment, ECONOMY_CONFIG, getRatingTierInfo } from '../economyConfig';
import {
  canNegotiateStaffSalary,
  getStaffMorale,
  getStaffSalary,
  salaryOfferOptions,
} from '../game/staffSalary';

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

const FEMALE_NAME_RE =
  /dinda|siti|rina|ayu|putri|lestari|nadia|sari|tari|bella|mega|maya|citra|dewi|intan|wulan|nisa|tia|tiara|fitri|zahra|mbah|darmi|dina|luna|rani|siska|vivi|linda|sinta|ani|yuni|laila|farah|amel|cinta|nina|ibu|nenek/i;

export function makeUniqueNpcAvatar(
  name: string,
  role = '',
  shirtColorHex?: number,
  skinColorHex?: number
): string {
  const hash = [...name].reduce((acc, ch) => ((acc * 31 + ch.charCodeAt(0)) >>> 0), 7);
  const isFemale = FEMALE_NAME_RE.test(name);
  const isElder = /mbah|darmi|nenek|pak rt|hendra/i.test(name);
  const isOjol = /ucok|ojol|kurir/i.test(name + ' ' + role);
  const isRival = /melati|saingan|rival/i.test(name + ' ' + role);

  const bgPalette = ['#fde68a', '#bae6fd', '#fbcfe8', '#bbf7d0', '#ddd6fe', '#fed7aa', '#fecdd3', '#a7f3d0'];
  const bg = isOjol ? '#bbf7d0' : isRival ? '#fecdd3' : bgPalette[hash % bgPalette.length];

  const skinPool = ['#f3c6a5', '#e7b18c', '#d89b72', '#f7d2b6'];
  const skin =
    typeof skinColorHex === 'number'
      ? '#' + (skinColorHex & 0xffffff).toString(16).padStart(6, '0')
      : skinPool[hash % skinPool.length];

  const shirtPool = ['#2563eb', '#dc2626', '#059669', '#7c3aed', '#d97706', '#0d9488', '#e11d48', '#334155'];
  const shirt = isOjol
    ? '#16a34a'
    : typeof shirtColorHex === 'number'
      ? '#' + (shirtColorHex & 0xffffff).toString(16).padStart(6, '0')
      : shirtPool[(hash >> 2) % shirtPool.length];

  const hair = isElder ? '#64748b' : ['#1e1b18', '#3b2417', '#27272a', '#4a2c1a'][hash % 4];
  const hasGlasses = /skripsi|kantor|dosen|it|pak rt|hendra|mbah|darmi/i.test(name + ' ' + role) || hash % 5 === 0;
  const hasHijab = isFemale && !isElder && hash % 3 === 0;
  const hasPeci = /pak rt|hendra/i.test(name);
  const hasMustache = !isFemale && (isElder || /ucok|bapak|pak/i.test(name));

  const hairBack = hasHijab
    ? `<ellipse cx="32" cy="36" rx="18" ry="20" fill="${shirt}"/>`
    : isFemale
      ? `<path d="M15 32 C14 14,50 14,49 32 L50 47 C45 50,19 50,14 47 Z" fill="${hair}"/>`
      : `<path d="M17 28 C17 13,47 13,47 28 C44 21,20 21,17 28 Z" fill="${hair}"/>`;

  const hairFront = hasHijab
    ? `<path d="M16 28 C18 14,46 14,48 28 C44 20,20 20,16 28 Z" fill="${shirt}"/>`
    : isFemale
      ? `<path d="M17 26 C20 14,44 14,47 26 C42 20,28 19,17 26 Z" fill="${hair}"/>`
      : hasPeci
        ? `<rect x="19" y="10" width="26" height="11" rx="3" fill="#18181b"/>`
        : `<path d="M18 25 C21 14,43 14,46 25 C40 19,24 19,18 25 Z" fill="${hair}"/>`;

  const glassesSvg = hasGlasses
    ? `<g stroke="#1e293b" stroke-width="1.5" fill="rgba(255,255,255,0.22)"><circle cx="26" cy="30" r="4.2"/><circle cx="38" cy="30" r="4.2"/><line x1="30.2" y1="30" x2="33.8" y2="30"/></g>`
    : '';
  const mustacheSvg = hasMustache
    ? `<path d="M27 36 Q32 34 37 36" stroke="${hair}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`
    : '';
  const smileSvg = isRival
    ? `<path d="M28 39 Q32 37 36 39" stroke="#9f1239" stroke-width="1.6" stroke-linecap="round" fill="none"/>`
    : `<path d="M28 38 Q32 41.5 36 38" stroke="#9a3412" stroke-width="1.6" stroke-linecap="round" fill="none"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="${bg}"/>${hairBack}<path d="M14 64 C16 49,48 49,50 64 Z" fill="${shirt}"/><rect x="28" y="42" width="8" height="8" rx="3" fill="${skin}"/><circle cx="32" cy="30" r="13.5" fill="${skin}"/>${hairFront}<circle cx="26.5" cy="30" r="1.8" fill="#1e293b"/><circle cx="37.5" cy="30" r="1.8" fill="#1e293b"/>${glassesSvg}${mustacheSvg}${smileSvg}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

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

  private getCalendarDate(day: number) {
    const monthIdx = Math.floor((day - 1) / 30);
    const dateInMonth = ((day - 1) % 30) + 1;
    const months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
    ];
    return {
      date: dateInMonth,
      monthName: months[monthIdx % 12],
      monthNum: monthIdx + 1,
    };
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
      this.renderHome(st);
    } else if (this.activeTab === 'wa') {
      this.renderWhatsApp(st);
    } else if (this.activeTab === 'calendar') {
      this.renderCalendar(st);
    } else if (this.activeTab === 'billing') {
      this.renderBilling(st);
    } else if (this.activeTab === 'bank') {
      this.renderBank(st);
    } else if (this.activeTab === 'shop') {
      this.renderShop(st);
    } else if (this.activeTab === 'rival') {
      this.renderRivalAndAchievements(st);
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

  private renderHome(st: GameState) {
    const unreadWa = (st.whatsappMessages || []).filter((m) => !m.read).length;
    const dueCount = st.rooms.filter(
      (r) => r.tenant && (r.tenant.rentStatus === 'due' || r.tenant.rentStatus === 'late')
    ).length;
    const spHome = ensureStoryProgress(st);
    const claimedSetHome = new Set(spHome.claimedAchievements || []);
    const claimableAchCount = ACHIEVEMENTS.filter((a) => !claimedSetHome.has(a.id) && a.isUnlocked(st)).length;
    const cal = this.getCalendarDate(st.day);
    const occCount = st.rooms.filter((r) => !!r.tenant).length;
    const totalRooms = st.rooms.length;
    const weatherLabel = st.weather === 'rain' ? 'Hujan' : st.weather === 'snow' ? 'Salju' : 'Cerah';
    const kosTitle = escHtml(st.kosName || 'Kos Berkah');
    const theme = this.phoneTheme;

    const guideSeen = typeof localStorage !== 'undefined' && localStorage.getItem('juragan_kos_phone_tour_v1') === '1';
    const guideHtml =
      !guideSeen || this.showPhoneGuide
        ? `
          <div class="phone-guide-card">
            <h4>Panduan Fitur HP Juragan</h4>
            <ul class="phone-guide-list">
              <li><b>Kalender:</b> Lihat jadwal event RT &amp; tanggal jatuh tempo sewa (tiap tanggal bisa diklik).</li>
              <li><b>WhatsApp:</b> Baca chat, kabar, &amp; keluhan dari anak kos.</li>
              <li><b>Tagihan:</b> Cek siapa yang jatuh tempo sewa &amp; kirim pengingat WA.</li>
              <li><b>m-Banking:</b> Cek saldo, riwayat kas, &amp; cicil/lunasi pinjaman.</li>
              <li><b>Toko Online:</b> Beli kasur, AC, cat, kamar mandi, Peliharaan (Kucing / Anjing Pug), Staf Kang Ujang, &amp; renovasi besar.</li>
              <li><b>Rival &amp; Prestasi:</b> Saingi Juragan Somad &amp; klaim bonus uang prestasi!</li>
            </ul>
            <button type="button" class="phone-guide-btn" id="btn-dismiss-phone-guide">Paham, Mulai Pakai HP!</button>
          </div>
        `
        : '';

    const svgWa = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M18 4.5C10.55 4.5 4.5 10.35 4.5 17.56c0 2.66.83 5.14 2.25 7.2L5.2 30.8l6.3-1.62A13.6 13.6 0 0 0 18 30.62c7.45 0 13.5-5.85 13.5-13.06C31.5 10.35 25.45 4.5 18 4.5Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M14.3 12.6c-.35-.75-.72-.77-1.05-.78h-.9c-.32 0-.82.12-1.25.6-.43.47-1.64 1.6-1.64 3.9s1.68 4.52 1.91 4.83c.24.31 3.24 5.15 8.01 7.01 3.96 1.55 4.77 1.24 5.63 1.16.86-.08 2.77-1.13 3.16-2.22.39-1.09.39-2.03.27-2.22-.12-.2-.43-.31-.9-.55-.47-.23-2.77-1.36-3.2-1.52-.43-.16-.74-.23-1.05.24-.31.47-1.21 1.52-1.48 1.83-.27.31-.55.35-1.01.12-.47-.24-1.98-.73-3.77-2.32-1.39-1.24-2.34-2.77-2.61-3.24-.27-.47-.03-.72.2-.95.21-.21.47-.55.7-.82.24-.27.31-.47.47-.78.16-.31.08-.58-.04-.82-.12-.23-1.02-2.53-1.43-3.44Z" fill="#fff"/></svg>`;
    const svgCal = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><rect x="5" y="7" width="26" height="24" rx="5" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.2"/><path d="M5 13.5h26" stroke="#fff" stroke-width="2.2"/><path d="M12 4.5v5M24 4.5v5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><text x="18" y="25.5" text-anchor="middle" fill="#fff" font-size="11.5" font-weight="800" font-family="system-ui, sans-serif">${cal.date}</text></svg>`;
    const svgBill = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M8 5.5h20a1.5 1.5 0 0 1 1.5 1.5v23.5l-3.8-2.4-3.8 2.4-3.9-2.4-3.9 2.4-3.8-2.4-3.8 2.4V7A1.5 1.5 0 0 1 8 5.5Z" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M12 12.5h12M12 17.5h8M12 22.5h10" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="24.5" cy="18.5" r="4.2" fill="#fde047" stroke="#fff" stroke-width="1.4"/></svg>`;
    const svgBank = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M18 5.5 5.5 12v2.5h25V12L18 5.5Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M9.5 15v10.5M15 15v10.5M21 15v10.5M26.5 15v10.5" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><rect x="5.5" y="26.5" width="25" height="3.5" rx="1.5" fill="#fff"/></svg>`;
    const svgShop = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M8.5 13h19l-1.6 16.5a2.2 2.2 0 0 1-2.2 2H12.3a2.2 2.2 0 0 1-2.2-2L8.5 13Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M13 13v-2.2a5 5 0 0 1 10 0V13" stroke="#fff" stroke-width="2.3" stroke-linecap="round"/><path d="M14.5 19.5h7M18 16v7" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    const svgRival = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M12 7h12v7a6 6 0 0 1-12 0V7Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><path d="M12 10H8.5a3 3 0 0 0 3.5 5M24 10h3.5a3 3 0 0 1-3.5 5M18 20v5.5M13 28.5h10" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/></svg>`;

    const heroHtml =
      theme === 'superapp'
        ? `
          <div class="phone-hero-widget">
            <div class="phone-hero-top">
              <div class="phone-hero-date">${cal.date} ${cal.monthName} · Hari ${st.day} · ${weatherLabel}</div>
              <span class="phone-hero-rating">★ ${st.rating.toFixed(1)}</span>
            </div>
            <div class="phone-hero-bal">${formatRp(st.money)}</div>
            <div class="phone-hero-meta">${kosTitle} · ${occCount}/${totalRooms} Kamar Terisi</div>
          </div>
        `
        : theme === 'glass'
        ? `
          <div class="phone-hero-widget">
            <div class="phone-hero-top">
              <div class="phone-hero-date">${cal.date} ${cal.monthName} · Hari ${st.day} · ${weatherLabel}</div>
              <span class="phone-hero-rating">★ ${st.rating.toFixed(1)}</span>
            </div>
            <div class="phone-hero-kos">${kosTitle}</div>
            <div class="phone-hero-bal">${formatRp(st.money)}</div>
            <div class="phone-hero-meta">
              <span>${occCount}/${totalRooms} Kamar</span>
              <span>·</span>
              <span>${unreadWa > 0 ? `${unreadWa} WA Baru` : 'Semua WA Terbaca'}</span>
            </div>
          </div>
        `
        : `
          <div class="phone-hero-widget">
            <div class="phone-hero-top">
              <div class="phone-hero-date">${cal.date} ${cal.monthName} · Hari ${st.day}</div>
              <span class="phone-hero-rating">${weatherLabel} · ★ ${st.rating.toFixed(1)}</span>
            </div>
            <div class="phone-hero-kos">Dompet ${kosTitle}</div>
            <div class="phone-hero-bal">${formatRp(st.money)}</div>
            <div class="phone-hero-meta">${occCount}/${totalRooms} Kamar Terisi${unreadWa > 0 ? ` · ${unreadWa} WA Baru` : ''}</div>
          </div>
        `;

    const appsHtml =
      theme === 'superapp'
        ? `
          <div class="phone-app-quick-row">
            <button class="phone-app-icon phone-app-mini" data-app="wa">
              <span class="phone-app-glyph app-wa" aria-hidden="true">${svgWa}</span>
              ${unreadWa > 0 ? `<span class="phone-app-badge">${unreadWa}</span>` : ''}
              <span class="phone-app-label">WA</span>
            </button>
            <button class="phone-app-icon phone-app-mini" data-app="calendar">
              <span class="phone-app-glyph app-cal" aria-hidden="true">${svgCal}</span>
              <span class="phone-app-label">Kalender</span>
            </button>
            <button class="phone-app-icon phone-app-mini" data-app="billing">
              <span class="phone-app-glyph app-bill" aria-hidden="true">${svgBill}</span>
              ${dueCount > 0 ? `<span class="phone-app-badge">${dueCount}</span>` : ''}
              <span class="phone-app-label">Tagihan</span>
            </button>
            <button class="phone-app-icon phone-app-mini" data-app="bank">
              <span class="phone-app-glyph app-bank" aria-hidden="true">${svgBank}</span>
              <span class="phone-app-label">Bank</span>
            </button>
          </div>
          <div class="phone-app-feature-row">
            <button class="phone-app-feature app-shop" data-app="shop">
              <span class="phone-app-feature-ico" aria-hidden="true">${svgShop}</span>
              <span class="phone-app-feature-title">Toko Online</span>
              <span class="phone-app-feature-sub">Furnitur, Cat, Pet &amp; Renovasi</span>
            </button>
            <button class="phone-app-feature app-rival" data-app="rival">
              ${claimableAchCount > 0 ? `<span class="phone-app-badge">${claimableAchCount}</span>` : ''}
              <span class="phone-app-feature-ico" aria-hidden="true">${svgRival}</span>
              <span class="phone-app-feature-title">Rival &amp; Misi</span>
              <span class="phone-app-feature-sub">Saingi Somad &amp; Klaim Bonus</span>
            </button>
          </div>
        `
        : `
          <div class="phone-app-grid">
            <button class="phone-app-icon" data-app="wa">
              <span class="phone-app-glyph app-wa" aria-hidden="true">${svgWa}</span>
              ${unreadWa > 0 ? `<span class="phone-app-badge">${unreadWa}</span>` : ''}
              <span class="phone-app-label">WhatsApp</span>
            </button>
            <button class="phone-app-icon" data-app="calendar">
              <span class="phone-app-glyph app-cal" aria-hidden="true">${svgCal}</span>
              <span class="phone-app-label">Kalender</span>
            </button>
            <button class="phone-app-icon" data-app="billing">
              <span class="phone-app-glyph app-bill" aria-hidden="true">${svgBill}</span>
              ${dueCount > 0 ? `<span class="phone-app-badge">${dueCount}</span>` : ''}
              <span class="phone-app-label">Tagihan</span>
            </button>
            <button class="phone-app-icon" data-app="bank">
              <span class="phone-app-glyph app-bank" aria-hidden="true">${svgBank}</span>
              <span class="phone-app-label">m-Banking</span>
            </button>
            <button class="phone-app-icon" data-app="shop">
              <span class="phone-app-glyph app-shop" aria-hidden="true">${svgShop}</span>
              <span class="phone-app-label">Toko Online</span>
            </button>
            <button class="phone-app-icon" data-app="rival">
              <span class="phone-app-glyph app-rival" aria-hidden="true">${svgRival}</span>
              ${claimableAchCount > 0 ? `<span class="phone-app-badge">${claimableAchCount}</span>` : ''}
              <span class="phone-app-label">Rival &amp; Misi</span>
            </button>
          </div>
        `;

    this.screenEl.innerHTML = `
      <div class="phone-home theme-${theme}">
        ${guideHtml}
        ${heroHtml}
        ${appsHtml}
        <div class="phone-bottom-dock">
          <div class="phone-theme-switcher" role="group" aria-label="Pilih Tema HP">
            <span class="phone-theme-lbl">Tema</span>
            <button type="button" class="phone-theme-chip ${theme === 'glass' ? 'active' : ''}" data-phone-theme="glass">Glass</button>
            <button type="button" class="phone-theme-chip ${theme === 'daylight' ? 'active' : ''}" data-phone-theme="daylight">Daylight</button>
            <button type="button" class="phone-theme-chip ${theme === 'superapp' ? 'active' : ''}" data-phone-theme="superapp">Pro</button>
          </div>
          <div class="phone-quick-note">
            <div class="phone-quick-text">
              <div class="phone-quick-title">Panduan HP Juragan</div>
              <div class="phone-quick-sub">Tips belanja, tagihan &amp; keluhan anak kos</div>
            </div>
            <button type="button" class="phone-help-link" id="btn-open-phone-guide">Lihat</button>
          </div>
        </div>
      </div>
    `;
  }

  private rivalAchTab: 'active' | 'claimed' | 'all' = 'active';

  private renderRivalAndAchievements(st: GameState) {
    const rival = getRivalStats(st);
    const sp = ensureStoryProgress(st);
    const claimedSet = new Set(sp.claimedAchievements || []);

    const enriched = ACHIEVEMENTS.map((ach) => ({
      ach,
      claimed: claimedSet.has(ach.id),
      unlocked: ach.isUnlocked(st),
    }));
    // Sort: claimable first -> locked (active) -> claimed last
    const sorted = [...enriched].sort((a, b) => {
      const rank = (x: typeof a) => (x.unlocked && !x.claimed ? 0 : !x.claimed ? 1 : 2);
      return rank(a) - rank(b);
    });
    const activeCount = enriched.filter((x) => !x.claimed).length;
    const claimedCount = enriched.filter((x) => x.claimed).length;
    const filtered = sorted.filter((x) => {
      if (this.rivalAchTab === 'active') return !x.claimed;
      if (this.rivalAchTab === 'claimed') return x.claimed;
      return true;
    });

    const achRows =
      filtered.length > 0
        ? filtered
            .map(({ ach, claimed, unlocked }) => {
              const actionHtml = claimed
                ? `<span class="bill-badge ok">Diklaim</span>`
                : unlocked
                  ? `<button type="button" class="cal-remind-btn" style="background:#f59e0b;" data-claim-ach="${ach.id}">Klaim +${formatRp(ach.rewardMoney)}</button>`
                  : `<span class="bill-badge" style="background:#e2e8f0;color:#475569;">Terkunci</span>`;
              return `
        <div class="bill-card" style="${unlocked && !claimed ? 'border-color:#f59e0b;background:#fffbeb;' : ''}">
          <div class="cal-detail-top">
            <strong>${ach.title}</strong>
            ${actionHtml}
          </div>
          <div class="cal-detail-desc">${ach.desc} · Hadiah +${formatRp(ach.rewardMoney)} &amp; +${ach.rewardRating.toFixed(2)}★</div>
        </div>
      `;
            })
            .join('')
        : `<div class="bill-card" style="text-align:center;color:#64748b;">Semua pencapaian di kategori ini sudah tuntas!</div>`;

    const tier = getRatingTierInfo(st.rating);
    const arcIds = ['dimas', 'sari', 'ucok', 'rina_tono', 'mbah_darmi'] as const;
    const arcBadges = arcIds
      .map((id) => {
        const def = CHARACTER_ARCS[id];
        const done = sp.completedCharacterArcs?.includes(id);
        const failed = sp.failedCharacterArcs?.includes(id);
        const activeRoom = st.rooms.find((r) => r.tenant?.storyArcId === id);
        const step = activeRoom?.tenant?.storyArcStep ?? 0;
        const status = done
          ? 'Selesai ✓'
          : failed
          ? 'Gagal ✕'
          : activeRoom
          ? `Kamar ${activeRoom.id} · ${step}/3`
          : 'Belum datang';
        return `<div style="display:flex;justify-content:space-between;font-size:11.5px;padding:3px 0;border-bottom:1px dashed #e2e8f0;"><span><b>${def.name}</b> (${def.roleLabel})</span><span style="color:${done ? '#15803d' : failed ? '#dc2626' : '#475569'};font-weight:700;">${status}</span></div>`;
      })
      .join('');
    const buyMelatiBtn =
      rival.kosMelatiActive && !rival.bought
        ? `<button type="button" id="phone-buy-melati" class="phone-shop-btn buy" style="margin-top:8px;width:100%;">Beli Lahan Kos Melati (${st.testMode ? 'GRATIS · Mode Tes' : formatRp(ECONOMY_CONFIG.kosMelati.buyoutPrice)})</button>`
        : rival.bought
        ? `<div style="margin-top:6px;font-size:11.5px;font-weight:700;color:#15803d;">✓ Lahan Kos Melati resmi milikmu!</div>`
        : '';

    const claimableAchCount = enriched.filter((x) => x.unlocked && !x.claimed).length;

    const rivalTabContent =
      this.rivalTab === 'rival'
        ? `
          <div class="bill-card" style="background:linear-gradient(135deg,#eef2ff,#f5f3ff);border-color:#c4b5fd;">
            <div class="cal-detail-top">
              <strong>${escHtml(st.kosName || 'Kos Berkah')} vs ${escHtml(rival.rivalKosName)}</strong>
              <span class="cal-pill ${rival.isWinning ? 'event' : 'due'}">${rival.bought ? 'Diakuisisi!' : rival.isWinning ? 'Unggul!' : 'Tertinggal'}</span>
            </div>
            <div class="rival-vs-grid">
              <div class="rival-vs-col">
                <div class="rival-vs-lbl">Kos Kamu</div>
                <div class="rival-vs-val">★ ${st.rating.toFixed(2)}</div>
                <div class="rival-vs-sub">${rival.playerOccupied} penghuni · Skor ${rival.playerScore}</div>
              </div>
              <div class="rival-vs-col">
                <div class="rival-vs-lbl">${escHtml(rival.rivalName)}</div>
                <div class="rival-vs-val">★ ${rival.rivalRating.toFixed(2)}</div>
                <div class="rival-vs-sub">${rival.rivalOccupied} penghuni · ${formatRp(rival.rivalRent)}/10 hari</div>
              </div>
            </div>
            ${buyMelatiBtn}
          </div>
          <div class="bill-card" style="border-left:4px solid ${tier.badgeColor};">
            <div class="cal-detail-top">
              <strong style="color:${tier.badgeColor};">${tier.label}</strong>
              <span class="bill-badge" style="background:${tier.badgeColor};color:#fff;">Reputasi ${st.reputation ?? 60}/100</span>
            </div>
            <div class="cal-detail-desc">${tier.effectsSummary}</div>
          </div>
          <div class="bill-card" style="background:#fffbeb;border-color:#fde68a;">
            <div style="font-weight:800;font-size:12px;color:#92400e;margin-bottom:3px;">📰 Gosip Kampung RT 04</div>
            <div class="cal-detail-desc" style="color:#78350f;">${getDailyVillageGossip(st)}</div>
          </div>
          ${(() => {
            const reviews = st.cariKosReviews || [];
            const revRows =
              reviews.length === 0
                ? `<div class="phone-empty" style="padding:10px;">Belum ada ulasan CariKos. Layani penghuni dengan baik agar review bintang 5 bermunculan!</div>`
                : reviews
                    .slice(0, 6)
                    .map(
                      (rv) => `
                    <div class="cal-detail-card" style="background:#ffffff;border-color:#e7e5e4;margin-bottom:6px;padding:9px 11px;">
                      <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:700;color:#1c1917;">
                        <span>${rv.author} · <span style="color:#0284c7;">${rv.tag}</span></span>
                        <span style="color:#d97706;">${'★'.repeat(rv.stars)}${'☆'.repeat(5 - rv.stars)}</span>
                      </div>
                      <div style="font-size:11.5px;color:#57534e;margin-top:3px;">"${rv.text}"</div>
                    </div>
                  `
                    )
                    .join('');
            return `<div class="phone-sub-heading">Review CariKos (${st.rating.toFixed(2)}★)</div>${revRows}`;
          })()}
        `
        : this.rivalTab === 'cerita'
        ? `
          <div class="bill-card">
            <div style="font-weight:800;font-size:12px;color:#0f172a;margin-bottom:6px;">📖 Cerita Pribadi Anak Kos (${sp.completedCharacterArcs?.length ?? 0}/${Object.keys(CHARACTER_ARCS).length})</div>
            ${arcBadges}
          </div>
          <div class="bill-card">
            <div style="font-weight:800;font-size:12px;color:#0f172a;margin-bottom:6px;">🏁 Koleksi Ending (${sp.seenEndings?.length ?? 0}/${ENDING_CATALOG.length})</div>
            ${ENDING_CATALOG.map((e) => {
              const seen = (sp.seenEndings ?? []).includes(e.id);
              return `<div style="display:flex;gap:7px;padding:5px 0;border-bottom:1px dashed #e2e8f0;font-size:11.5px;color:${seen ? '#166534' : '#78716c'};">
                <span>${seen ? '✅' : '🔒'}</span>
                <div><b>${seen ? e.title : 'Ending belum tercapai'}</b><div style="font-size:11px;color:#57534e;">${seen ? 'Sudah tercapai' : e.hint}</div></div>
              </div>`;
            }).join('')}
          </div>
          <div class="bill-card">
            <div style="font-weight:800;font-size:12px;color:#0f172a;margin-bottom:6px;">🎓 Alumni Kos (${sp.alumni?.length ?? 0})</div>
            ${
              (sp.alumni?.length ?? 0) === 0
                ? `<div style="font-size:11.5px;color:#78716c;">Belum ada alumni. Penghuni yang pindah baik-baik akan tercatat di sini &amp; merekomendasikan kos.</div>`
                : (sp.alumni ?? [])
                    .slice(-6)
                    .reverse()
                    .map(
                      (a) => `<div style="display:flex;justify-content:space-between;font-size:11.5px;color:#44403c;padding:4px 0;border-bottom:1px dashed #e2e8f0;">
                        <b>${escHtml(a.name)}</b><span>K.${a.roomId} · Hari ${a.day}</span>
                      </div>`
                    )
                    .join('')
            }
          </div>
        `
        : `
          ${(() => {
            const ev = st.activeSeasonEvent;
            const wc = st.weeklyChallenge;
            const evHtml = ev
              ? `<div class="cal-detail-card" style="background:#eff6ff;border-color:#93c5fd;margin-bottom:8px;">
                  <div class="cal-detail-title" style="color:#1e3a8a;">Event Musiman: ${ev.label}</div>
                  <div class="cal-detail-desc" style="color:#1e40af;">${ev.desc}</div>
                  ${
                    ev.kind === 'lebaran' && !ev.thrPaid
                      ? `<button id="phone-pay-thr" class="phone-shop-btn buy" style="margin-top:6px;width:100%;">Bagi THR Lebaran (Rp 150.000 · +0,20★)</button>`
                      : ''
                  }
                </div>`
              : '';
            const wcHtml = wc
              ? `<div class="cal-detail-card" style="background:#f0fdf4;border-color:#86efac;margin-bottom:8px;">
                  <div class="cal-detail-title" style="color:#166534;">Target Mingguan #${wc.week} (${wc.progress}/${wc.target})</div>
                  <div class="cal-detail-desc" style="color:#15803d;">${wc.title} · Hadiah: <b>${wc.rewardLabel}</b></div>
                  ${
                    wc.claimed
                      ? `<div style="font-size:11px;font-weight:700;color:#15803d;margin-top:4px;">Sudah diklaim!</div>`
                      : wc.progress >= wc.target
                        ? `<button id="phone-claim-weekly" class="phone-shop-btn buy" style="margin-top:6px;width:100%;">Klaim Hadiah Mingguan</button>`
                        : ''
                  }
                </div>`
              : '';
            return `${evHtml}${wcHtml}`;
          })()}
          <div class="shop-tabs" style="margin:2px 0 8px;">
            <button type="button" class="shop-tab ${this.rivalAchTab === 'active' ? 'active' : ''}" data-ach-tab="active">Aktif (${activeCount})</button>
            <button type="button" class="shop-tab ${this.rivalAchTab === 'claimed' ? 'active' : ''}" data-ach-tab="claimed">Selesai (${claimedCount})</button>
            <button type="button" class="shop-tab ${this.rivalAchTab === 'all' ? 'active' : ''}" data-ach-tab="all">Semua</button>
          </div>
          ${achRows}
        `;

    this.screenEl.innerHTML = `
      <div class="phone-app-header rival-header">
        <button id="phone-go-home" class="phone-back-btn">←</button>
        <div style="flex:1;min-width:0;">
          <div class="wa-chat-name">Rival &amp; Prestasi</div>
        </div>
        <div class="shop-bal-pill">★ ${st.rating.toFixed(2)}</div>
      </div>
      <div class="phone-sub-tabs rival-tabs">
        <button type="button" class="phone-sub-tab ${this.rivalTab === 'rival' ? 'active' : ''}" data-rival-tab="rival">Rival</button>
        <button type="button" class="phone-sub-tab ${this.rivalTab === 'cerita' ? 'active' : ''}" data-rival-tab="cerita">Cerita</button>
        <button type="button" class="phone-sub-tab ${this.rivalTab === 'prestasi' ? 'active' : ''}" data-rival-tab="prestasi">Prestasi${claimableAchCount > 0 ? ` <span class="sub-tab-dot">${claimableAchCount}</span>` : ''}</button>
      </div>
      <div class="phone-scroll-body phone-clean-body">
        ${rivalTabContent}
      </div>
    `;
  }

  private renderWhatsApp(st: GameState) {
    const allMsgs = [...(st.whatsappMessages || [])];
    // Guarantee EVERY room with an active unresolved complaint always appears in WhatsApp
    // (even if an older chat was trimmed or a complaint was created without a WA entry).
    st.rooms.forEach((room, roomIndex) => {
      const cmp = room.tenant?.complaint;
      if (!cmp || cmp.resolved || !room.tenant) return;
      const hasMsg = allMsgs.some((m) => m.roomIndex === roomIndex && m.complaintId === cmp.id);
      if (!hasMsg) {
        allMsgs.push({
          id: `wa_sync_${cmp.id}_${roomIndex}`,
          roomIndex,
          roomId: room.id,
          senderName: room.tenant.name,
          senderRole: room.tenant.archetypeLabel,
          avatarUrl: '',
          day: st.day,
          timeLabel: 'Baru',
          text: cmp.message,
          read: false,
          complaintId: cmp.id,
        });
      }
    });
    const getThreadKey = (m: (typeof allMsgs)[number]) => `${m.senderName}::${m.roomId}`;

    // Group all messages by NPC (senderName + roomId) into 1 conversation thread per NPC, newest thread first
    const threadMap = new Map<string, typeof allMsgs>();
    for (const m of allMsgs) {
      const k = getThreadKey(m);
      const arr = threadMap.get(k);
      if (arr) {
        arr.push(m);
        threadMap.delete(k);
        threadMap.set(k, arr);
      } else {
        threadMap.set(k, [m]);
      }
    }
    const threads = [...threadMap.entries()]
      .map(([key, items]) => ({
        key,
        items, // chronological (oldest -> newest)
        latest: items[items.length - 1],
      }))
      .reverse()
      .sort((a, b) => {
        const roomA = st.rooms[a.latest.roomIndex];
        const roomB = st.rooms[b.latest.roomIndex];
        const openA =
          roomA?.tenant?.complaint &&
          !roomA.tenant.complaint.resolved &&
          a.items.some((m) => m.complaintId === roomA.tenant?.complaint?.id)
            ? 1
            : 0;
        const openB =
          roomB?.tenant?.complaint &&
          !roomB.tenant.complaint.resolved &&
          b.items.some((m) => m.complaintId === roomB.tenant?.complaint?.id)
            ? 1
            : 0;
        return openB - openA;
      });

    const activeThread = this.activeWaMsgId
      ? threads.find((t) => t.key === this.activeWaMsgId) ?? null
      : null;

    if (activeThread) {
      const latest = activeThread.latest;
      const room = st.rooms[latest.roomIndex];
      const complaint = room?.tenant?.complaint;
      const hasComplaintInThread = activeThread.items.some((m) => Boolean(m.complaintId));
      const isMatchingComplaint = Boolean(
        complaint &&
          !complaint.resolved &&
          activeThread.items.some((m) => m.complaintId === complaint.id)
      );

      let actionHtml = '';
      if (isMatchingComplaint && complaint && room) {
        if (complaint.repairCost && complaint.repairCost > 0) {
          const canAfford = st.money >= complaint.repairCost;
          actionHtml = `
            <div class="wa-action-card">
              <div class="wa-action-title">Tindakan Perbaikan Darurat</div>
              <div class="wa-action-sub">Biaya tukang &amp; suku cadang: <b>−${formatRp(complaint.repairCost)}</b></div>
              <button data-wa-action="repair" data-wa-room="${latest.roomIndex}" class="btn-danger" ${canAfford ? '' : 'disabled'}>
                Panggil Tukang &amp; Perbaiki (−${formatRp(complaint.repairCost)})
              </button>
            </div>
          `;
        } else {
          const fulfilled =
            (complaint.kind === 'ac' && Boolean(room.furniture.ac)) ||
            (complaint.kind === 'paint' && room.wallPaint === complaint.targetPaint) ||
            (complaint.kind === 'wifi_pro' && Boolean(st.upgrades.wifi_pro));
          actionHtml = fulfilled
            ? `
              <div class="wa-action-card">
                <div class="wa-action-title">Permintaan Sudah Terpenuhi!</div>
                <button data-wa-action="claim" data-wa-room="${latest.roomIndex}" class="btn-success">
                  Konfirmasi Selesai (+0,25★ Rating &amp; Sewa Naik)
                </button>
              </div>
            `
            : `
              <div class="wa-action-card">
                <div class="wa-action-title">Permintaan Upgrade Kamar ${room.id}</div>
                <div class="wa-action-sub">Buka Toko untuk pasang barang/cat yang diminta (+0,25★ Rating &amp; sewa kamar naik)</div>
                <button data-wa-action="shop" data-wa-room="${latest.roomIndex}" data-wa-kind="${complaint.kind}" class="btn-primary">Buka Toko [B]</button>
              </div>
            `;
        }
      } else if (hasComplaintInThread) {
        actionHtml = `<div class="wa-resolved-pill">✓ Keluhan sebelumnya sudah ditangani!</div>`;
      }
      if (room?.tenant && (room.tenant.rentStatus === 'late' || room.tenant.rentStatus === 'due')) {
        const isLate = room.tenant.rentStatus === 'late';
        const lateLimit = ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays;
        const lateDays = Math.min(Math.max(1, room.tenant.missedPayments ?? 1), lateLimit);
        actionHtml += `
          <div class="wa-action-card">
            <div class="wa-action-title">${
              isLate ? `Sewa Menunggak ${lateDays}/${lateLimit} hari!` : 'Sewa Jatuh Tempo'
            }</div>
            <div class="wa-action-sub">${
              isLate
                ? typeof room.tenant.politePayDay === 'number'
                  ? `Sudah janji bayar Hari ${room.tenant.politePayDay}. Kalau tidak ditepati, ${escHtml(room.tenant.name)} langsung dipersilakan keluar (batas nunggak ${lateLimit} hari).`
                  : `Kalau nunggak sampai hari ke-${lateLimit}, ${escHtml(room.tenant.name)} dipersilakan keluar — deposit jadi pengaman. Tagih sekarang via WA.`
                : `Kirim penagihan lewat WA agar ${escHtml(room.tenant.name)} langsung transfer ke m-Banking.`
            }</div>
            <button data-wa-action="chase-rent" data-wa-room="${latest.roomIndex}" class="phone-btn-primary">${
              isLate ? 'Tagih Ulang Tunggakan via WA' : 'Tagih Sewa via WA (Transfer Bank)'
            }</button>
          </div>
        `;
      }

      const bubblesHtml = activeThread.items
        .map((m) =>
          m.isReminder || m.id.startsWith('wa_pkg_')
            ? `
              ${
                m.replyText
                  ? `<div class="wa-bubble outgoing"><div class="wa-bubble-text">${escHtml(m.replyText)}</div><div class="wa-bubble-time">Juragan ✓✓</div></div>`
                  : ''
              }
              ${
                m.text
                  ? `<div class="wa-bubble incoming"><div class="wa-bubble-text">${escHtml(m.text)}</div><div class="wa-bubble-time">Hari ${m.day} · ${escHtml(m.timeLabel)}</div></div>`
                  : ''
              }
            `
            : `
              <div class="wa-bubble incoming">
                <div class="wa-bubble-text">${escHtml(m.text)}</div>
                <div class="wa-bubble-time">Hari ${m.day} · ${escHtml(m.timeLabel)}</div>
              </div>
              ${
                m.replyText
                  ? `<div class="wa-bubble outgoing"><div class="wa-bubble-text">${escHtml(m.replyText)}</div><div class="wa-bubble-time">Juragan ✓✓</div></div>`
                  : ''
              }
            `
        )
        .join('');

      const avatarSrc = makeUniqueNpcAvatar(
        latest.senderName,
        latest.senderRole,
        room?.tenant?.shirtColor,
        room?.tenant?.skinColor
      );

      this.screenEl.innerHTML = `
        <div class="phone-app-header wa-header">
          <button id="wa-back" class="phone-back-btn">←</button>
          <img class="wa-avatar-sm" src="${avatarSrc}" alt="${escHtml(latest.senderName)}" />
          <div>
            <div class="wa-chat-name">${escHtml(latest.senderName)}</div>
            <div class="wa-chat-sub">${latest.roomId > 0 ? `Kamar ${latest.roomId} · ` : ''}${escHtml(latest.senderRole)}</div>
          </div>
        </div>
        <div class="wa-thread" id="wa-thread-scroll">
          ${bubblesHtml}
          ${actionHtml}
        </div>
      `;

      const threadScroll = document.getElementById('wa-thread-scroll');
      if (threadScroll) threadScroll.scrollTop = threadScroll.scrollHeight;
      return;
    }

    const listHtml =
      threads.length === 0
        ? `<div class="phone-empty">Belum ada pesan WhatsApp dari anak kos.</div>`
        : threads
            .map(({ key, items, latest }) => {
              const room = st.rooms[latest.roomIndex];
              const isOpen = Boolean(
                room?.tenant?.complaint &&
                  !room.tenant.complaint.resolved &&
                  items.some((m) => m.complaintId === room.tenant?.complaint?.id)
              );
              const title = latest.roomId > 0 ? `${latest.senderName} (Kmr ${latest.roomId})` : latest.senderName;
              const avatarSrc = makeUniqueNpcAvatar(
                latest.senderName,
                latest.senderRole,
                room?.tenant?.shirtColor,
                room?.tenant?.skinColor
              );
              return `
                <button class="wa-list-item" data-mid="${key.replace(/"/g, '&quot;')}">
                  <img class="wa-avatar" src="${avatarSrc}" alt="${latest.senderName}" />
                  <div class="wa-list-body">
                    <div class="wa-list-top">
                      <span class="wa-list-name">${title}</span>
                      <span class="wa-list-time">H-${latest.day}</span>
                    </div>
                    <div class="wa-list-preview">${latest.text || latest.replyText || ''}</div>
                  </div>
                  ${isOpen ? `<span class="wa-open-dot" title="Perlu ditangani">!</span>` : ''}
                </button>
              `;
            })
            .join('');

    const pendingPkg =
      st.ojolOrder?.active && st.ojolOrder.placedAtDoor && !st.ojolOrder.notifiedViaWa
        ? { kind: 'ojol' as const, roomIndex: st.ojolOrder.roomIndex, tenantName: st.ojolOrder.tenantName, itemLabel: st.ojolOrder.itemLabel, rewardText: 'Tip' }
        : st.buDewiOrder && st.buDewiOrder.pickedUp && st.buDewiOrder.placedAtDoor && !st.buDewiOrder.notifiedViaWa
          ? {
              kind: 'kresek' as const,
              roomIndex: st.buDewiOrder.roomIndex,
              tenantName: st.buDewiOrder.tenantName,
              itemLabel: st.buDewiOrder.itemLabel,
              rewardText: `${formatRp(st.buDewiOrder.cost + st.buDewiOrder.tip)}`,
            }
          : null;
    const pkgRoom = pendingPkg ? st.rooms[pendingPkg.roomIndex] : null;
    const pkgBannerHtml = pendingPkg
      ? `
        <div class="wa-action-card" style="margin:8px 10px 4px;background:#ecfdf5;border:1px solid #86efac;">
          <div class="wa-action-title" style="color:#166534;">${pendingPkg.kind === 'kresek' ? '🛍️ Kresek Makanan' : '📦 Paket'} di Depan Pintu Kamar ${pkgRoom?.id ?? ''}</div>
          <div class="wa-action-sub" style="color:#15803d;"><b>${pendingPkg.itemLabel}</b> untuk <b>${pendingPkg.tenantName}</b> sudah kamu taruh di depan pintu.</div>
          <button id="wa-btn-notify-pkg" class="btn-success" style="margin-top:6px;">
            📱 Kabari ${pendingPkg.tenantName} via WA (${pendingPkg.kind === 'kresek' ? `Ganti + Tip ${pendingPkg.rewardText}` : 'Dapat Tip'})
          </button>
        </div>
      `
      : '';

    const unreadCount = allMsgs.filter((m) => !m.read).length;
    const waGuideHtml = this.showWaGuide
      ? `
        <div class="phone-guide-card" style="margin:8px 10px 4px;">
          <h4>Panduan WhatsApp Juragan</h4>
          <ul class="phone-guide-list">
            <li><b>1 Ruang per Penghuni:</b> Semua chat dari anak kos yang sama otomatis tergabung rapi.</li>
            <li><b>Keluhan &amp; Tagihan:</b> Ketuk chat bertanda <b>!</b> lalu tekan tombol tindakan di bawah ruang chat.</li>
            <li><b>Info Paket COD:</b> Saat kamu taruh paket di depan pintu kamar terkunci, tombol <b>Kabari via WA (+Tip)</b> muncul di sini.</li>
          </ul>
          <button type="button" class="phone-btn-primary" id="btn-dismiss-wa-guide" style="margin-top:6px;">Tutup ✓</button>
        </div>
      `
      : '';

    this.screenEl.innerHTML = `
      <div class="phone-app-header wa-header">
        <button id="phone-go-home" class="phone-back-btn">←</button>
        <div style="flex:1;min-width:0;">
          <div class="wa-chat-name">WhatsApp Juragan</div>
          <div class="wa-chat-sub">${unreadCount > 0 ? `${unreadCount} pesan belum dibaca` : `${threads.length} ruang chat aktif`}</div>
        </div>
        <button id="btn-toggle-wa-guide" class="shop-help-btn ${this.showWaGuide ? 'active' : ''}" type="button" title="Panduan WhatsApp">?</button>
      </div>
      ${waGuideHtml}
      ${pkgBannerHtml}
      <div class="wa-list">${listHtml}</div>
    `;
  }

  private getCalendarEventsForDate(dateNum: number): { title: string; desc: string; badge: string }[] {
    const events: { title: string; desc: string; badge: string }[] = [];
    if (dateNum === 1) {
      events.push({
        title: 'Hari Gajian & Awal Bulan',
        desc: 'Awal bulan! Penghuni biasanya siap melunasi sewa bulanan tepat waktu.',
        badge: 'Gajian',
      });
    }
    if (dateNum === 6 || dateNum === 13 || dateNum === 20 || dateNum === 27) {
      events.push({
        title: 'Malam Minggu Rame',
        desc: 'Suasana kos lebih ramai & rawan ada tamu lewat jam malam di teras.',
        badge: 'Mingguan',
      });
    }
    if (dateNum === 7 || dateNum === 14 || dateNum === 21 || dateNum === 28) {
      events.push({
        title: 'Kerja Bakti RT 04',
        desc: 'Sapuin sampah di halaman & depan gerbang biar kos bersih & Rating naik!',
        badge: 'RT 04',
      });
    }
    if (dateNum === 15) {
      events.push({
        title: 'Inspeksi Pak RT Hendra',
        desc: 'Pak RT keliling cek kerapian lingkungan & ketertiban kos-kosan.',
        badge: 'Event',
      });
    }
    if (dateNum === 25) {
      events.push({
        title: 'Evaluasi Fasilitas Kamar',
        desc: 'Cocok untuk cat ulang & tambah furnitur di Toko Online agar tarif sewa naik.',
        badge: 'Tips',
      });
    }
    return events;
  }

  private renderCalendar(st: GameState) {
    const cal = this.getCalendarDate(st.day);
    if (this.selectedCalDate === null || this.selectedCalDate < 1 || this.selectedCalDate > 30) {
      this.selectedCalDate = cal.date;
    }
    const selDate = this.selectedCalDate;

    // Map billing date (1..30) -> room entries due on that date
    const lateLimit = ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays;
    const dueByDate = new Map<
      number,
      {
        roomIdx: number;
        roomId: number;
        name: string;
        rent: number;
        status: string;
        remain: number;
        lateDays: number;
      }[]
    >();
    st.rooms.forEach((r, roomIdx) => {
      if (!r.tenant) return;
      const t = r.tenant;
      const billDay = t.nextBillDay ?? st.day;
      const d = ((billDay - 1) % 30) + 1;
      const rent = t.agreedRent || computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme);
      const arr = dueByDate.get(d) || [];
      arr.push({
        roomIdx,
        roomId: r.id,
        name: t.name,
        rent,
        status: t.rentStatus,
        remain: billDay - st.day,
        lateDays: Math.max(1, t.missedPayments ?? 1),
      });
      dueByDate.set(d, arr);
    });

    let cells = '';
    for (let d = 1; d <= 30; d++) {
      const isToday = d === cal.date;
      const isSelected = d === selDate;
      const dueRooms = dueByDate.get(d);
      const dayEvents = this.getCalendarEventsForDate(d);
      const hasDue = Boolean(dueRooms && dueRooms.length > 0);
      const hasEvent = dayEvents.length > 0;
      cells += `
        <button type="button" class="cal-cell ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''} ${hasDue ? 'has-due' : ''} ${hasEvent ? 'has-event' : ''}" data-cal-date="${d}">
          <span class="cal-num">${d}</span>
          <span class="cal-markers">
            ${hasDue ? `<span class="cal-mark-due" title="${dueRooms!.length} tagihan sewa"></span>` : ''}
            ${hasEvent ? `<span class="cal-mark-event" title="${dayEvents[0].title}"></span>` : ''}
          </span>
        </button>
      `;
    }

    // Selected date detail card
    const selDue = dueByDate.get(selDate) || [];
    const selEvents = this.getCalendarEventsForDate(selDate);
    let selBodyHtml = '';
    if (selEvents.length > 0) {
      selBodyHtml += selEvents
        .map(
          (ev) => `
          <div class="cal-detail-item event">
            <div class="cal-detail-top">
              <strong>${ev.title}</strong>
              <span class="cal-pill event">${ev.badge}</span>
            </div>
            <div class="cal-detail-desc">${ev.desc}</div>
          </div>
        `
        )
        .join('');
    }
    if (selDue.length > 0) {
      selBodyHtml += selDue
        .map(
          (item) => `
          <div class="cal-detail-item due">
            <div class="cal-detail-top">
              <strong>Tagihan Kamar ${item.roomId} · ${item.name}</strong>
              <span class="cal-pill due">${formatRp(item.rent)}</span>
            </div>
            <div class="cal-detail-foot">
              <span>${
                item.status === 'late'
                  ? `Nunggak ${Math.min(item.lateDays, lateLimit)}/${lateLimit} hari`
                  : item.status === 'due' || item.remain <= 0
                    ? 'Jatuh tempo hari ini'
                    : `Jatuh tempo ${item.remain} hari lagi`
              }</span>
              <button type="button" class="cal-remind-btn" data-cal-remind="${item.roomIdx}">Ingatkan WA</button>
            </div>
          </div>
        `
        )
        .join('');
    }
    if (!selBodyHtml) {
      selBodyHtml = `<div class="cal-detail-empty">Tidak ada jadwal event atau tagihan sewa di tanggal ${selDate}.</div>`;
    }

    this.screenEl.innerHTML = `
      <div class="phone-app-header cal-header">
        <button id="phone-go-home" class="phone-back-btn">←</button>
        <div>
          <div class="wa-chat-name">${cal.monthName} (Bulan ${cal.monthNum})</div>
          <div class="wa-chat-sub">Klik tanggal untuk lihat event &amp; tagihan</div>
        </div>
      </div>
      <div class="phone-scroll-body">
        <div class="cal-legend">
          <span><i class="cal-mark-due"></i> Tagihan Sewa</span>
          <span><i class="cal-mark-event"></i> Event Kos</span>
          <span><i class="cal-mark-today"></i> Hari Ini</span>
        </div>
        <div class="cal-grid">${cells}</div>
        <div class="cal-detail-card">
          <div class="cal-detail-head">
            <span>Tanggal ${selDate} ${cal.monthName}</span>
            ${selDate === cal.date ? '<span class="cal-today-tag">Hari Ini</span>' : ''}
          </div>
          ${selBodyHtml}
        </div>
      </div>
    `;
  }

  private renderBilling(st: GameState) {
    const occupied = st.rooms.filter((r) => r.tenant);
    const totalMonthly = occupied.reduce((acc, r) => {
      const rent =
        r.tenant!.agreedRent ||
        computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme);
      return acc + rent;
    }, 0);
    const lateCount = occupied.filter((r) => r.tenant!.rentStatus === 'late').length;
    const dueCount = occupied.filter((r) => r.tenant!.rentStatus === 'due').length;
    const paidCount = occupied.length - lateCount - dueCount;

    const rowsHtml = occupied
      .map((r) => {
        const t = r.tenant!;
        const roomIdx = st.rooms.indexOf(r);
        const rent =
          t.agreedRent ||
          computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme);
        const itemCount = Object.values(r.furniture).filter(Boolean).length;
        const billDay = t.nextBillDay ?? st.day;
        const remain = Math.max(0, billDay - st.day);
        const lateLimit = ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays;
        const lateDays = Math.min(Math.max(1, t.missedPayments ?? 1), lateLimit);
        const statusBadge =
          t.rentStatus === 'late'
            ? `<span class="bill-badge late">Nunggak ${lateDays}/${lateLimit} hr</span>`
            : t.rentStatus === 'due'
              ? `<span class="bill-badge due">Jatuh Tempo</span>`
              : `<span class="bill-badge paid">Lunas · ${remain} hr</span>`;
        const reminderSent = t.rentStatus === 'paid' && t.lastScheduleReminderBillDay === billDay;
        const reminderTooEarly = t.rentStatus === 'paid' && remain > 2;
        const reminderDisabled = reminderSent || reminderTooEarly;
        const btnCls =
          t.rentStatus === 'late'
            ? 'bill-remind-btn urgent'
            : t.rentStatus === 'due'
              ? 'bill-remind-btn warn'
              : reminderDisabled
                ? 'bill-remind-btn sent'
                : 'bill-remind-btn';
        const promiseNote =
          t.rentStatus === 'late' && typeof t.politePayDay === 'number'
            ? ` · <b style="color:#b45309;">janji bayar H.${t.politePayDay}</b>`
            : '';
        return `
          <div class="bill-card ${t.rentStatus}">
            <div class="bill-card-top">
              <div class="bill-room-col">
                <div class="bill-room">Kamar ${r.id} · ${escHtml(t.name)}</div>
                <div class="bill-meta">${itemCount} barang · <b>${formatRp(rent)}</b>/10 hari${promiseNote}</div>
              </div>
              ${statusBadge}
            </div>
            <button class="${btnCls}" data-remind="${roomIdx}"${reminderDisabled ? ' disabled' : ''}>
              ${
                t.rentStatus === 'late'
                  ? '🔔 Tagih Tunggakan via WA'
                  : t.rentStatus === 'due'
                    ? '💳 Tagih Sewa via WA'
                    : reminderSent
                      ? '✓ Pengingat Terkirim'
                      : reminderTooEarly
                        ? '📅 Pengingat aktif H-2'
                        : '📅 Kirim Pengingat Jadwal'
              }
            </button>
          </div>
        `;
      })
      .join('');

    this.screenEl.innerHTML = `
      <div class="phone-app-header bill-header">
        <button id="phone-go-home" class="phone-back-btn">←</button>
        <div>
          <div class="wa-chat-name">Tagihan &amp; Sewa Kos</div>
          <div class="wa-chat-sub">${occupied.length} kamar terisi</div>
        </div>
      </div>
      <div class="phone-scroll-body">
        <div class="bill-hero-card">
          <div class="bill-hero-lbl">POTENSI SEWA BULANAN</div>
          <div class="bill-hero-val">${formatRp(totalMonthly)}</div>
          <div class="bill-hero-pills">
            <span class="bill-hero-pill paid">✓ ${paidCount} Lunas</span>
            ${dueCount > 0 ? `<span class="bill-hero-pill due">⏳ ${dueCount} Jatuh Tempo</span>` : ''}
            ${lateCount > 0 ? `<span class="bill-hero-pill late">⚠ ${lateCount} Nunggak</span>` : ''}
          </div>
        </div>
        ${rowsHtml || '<div class="phone-empty">Belum ada anak kos yang menempati kamar.</div>'}
      </div>
    `;
  }

  private renderBank(st: GameState) {
    const allTx = st.bankHistory || [];
    const history = [...allTx].reverse().slice(0, 25);
    const sewaIn = allTx.filter((t) => t.amount > 0 && t.category === 'sewa').reduce((s, t) => s + t.amount, 0);
    const usahaIn = allTx.filter((t) => t.amount > 0 && t.category !== 'sewa').reduce((s, t) => s + t.amount, 0);
    const totalOut = st.totalSpent || allTx.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0);
    const netProfit = st.totalEarned - totalOut;
    const promoOn = Boolean(st.promoDiscountActive);
    const tier = getRatingTierInfo(st.rating);
    const occRooms = st.rooms.filter((r) => r.tenant);
    const acCount = occRooms.filter((r) => r.furniture.ac).length;
    const fanCount = occRooms.filter((r) => r.furniture.kipas || r.block === 'B').length;
    const mb = ECONOMY_CONFIG.monthlyBills;
    const estElec = mb.baseElectricity + acCount * mb.perAcElectricity + fanCount * mb.perFanOrTvElectricity;
    const estWater = mb.baseWater + occRooms.length * mb.perOccupiedRoomWater;
    const estStaff =
      (st.staffHired ? getStaffSalary(st, 'ujang') : 0) +
      (st.laundryStaffHired && st.sideBusiness === 'laundry' ? getStaffSalary(st, 'rini') : 0);
    const estMonthlyTotal = estElec + estWater + mb.rtAndTrashFee + estStaff;
    const risk = st.risk;
    const loanBal = risk?.loanBalance ?? 0;
    const loanSource = risk?.loanSource ?? 'none';
    const unpaidStaffArrears = risk?.unpaidStaffSalary ?? 0;
    const discountMult = st.story?.ucokCourierActive ? 0.8 : 1;
    const laundryPackCost = Math.round(ECONOMY_CONFIG.sideBusiness.laundrySupplyPackCost * discountMult);
    const warungPackCost = Math.round(ECONOMY_CONFIG.sideBusiness.warungSupplyPackCost * discountMult);
    const criticalLeft =
      risk?.criticalDebtStartDay != null
        ? Math.max(0, ECONOMY_CONFIG.debt.criticalDebtDays - (st.day - risk.criticalDebtStartDay))
        : null;
    const txHtml =
      history.length === 0
        ? `<div class="phone-empty">Belum ada mutasi transaksi rekening.</div>`
        : history
            .map(
              (tx) => `
              <div class="bank-tx-row">
                <div>
                  <div class="bank-tx-title">${tx.title}</div>
                  <div class="bank-tx-sub">Hari ${tx.day} · ${tx.category.toUpperCase()}</div>
                </div>
                <div class="bank-tx-amt ${tx.amount >= 0 ? 'in' : 'out'}">
                  ${tx.amount >= 0 ? '+' : '−'}${formatRp(Math.abs(tx.amount))}
                </div>
              </div>
            `
            )
            .join('');

    const loanCardHtml = `
      <div class="bill-card" style="background:${loanBal > 0 || st.money < 0 ? '#fef2f2' : '#ffffff'};border-color:${loanBal > 0 || st.money < 0 ? '#fca5a5' : '#e2e8f0'};">
        <div style="font-weight:800;font-size:12.5px;color:${loanBal > 0 || st.money < 0 ? '#991b1b' : '#0f172a'};margin-bottom:4px;">
          🏦 Pinjaman &amp; Penyelamatan Kas ${criticalLeft !== null ? `· KRITIS ${criticalLeft} HARI LAGI!` : ''}
        </div>
        <div class="cal-detail-desc">
          Utang Aktif: <b>${formatRp(loanBal)}</b>${loanBal > 0 ? ` (${loanSource === 'rentenir' ? 'Rentenir 20%/bln' : loanSource === 'kur' ? 'KUR Ekspansi 5%/bln' : 'Bank/RT 10%/bln'})` : ' (Bebas utang)'}
        </div>
        ${
          unpaidStaffArrears > 0
            ? `<div style="margin-top:6px;padding:7px 9px;border-radius:8px;background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;font-size:11px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span>⚠️ Tunggakan Gaji Staf: <b>${formatRp(unpaidStaffArrears)}</b></span>
                <button data-pay-staff-arrears="1" class="phone-shop-btn ${st.money >= unpaidStaffArrears ? 'buy' : 'locked'}" style="padding:4px 10px;font-size:11px;" ${st.money >= unpaidStaffArrears ? '' : 'disabled'}>Lunasi Gaji</button>
              </div>`
            : ''
        }
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
          ${
            loanBal > 0
              ? (() => {
                  const minCicil = computeMinInstallment(loanBal);
                  const quarter = Math.min(loanBal, Math.max(minCicil, Math.round((loanBal * 0.25) / 10_000) * 10_000));
                  const half = Math.min(loanBal, Math.max(minCicil, Math.round((loanBal * 0.5) / 10_000) * 10_000));
                  const defaultCicil = Math.min(loanBal, Math.max(minCicil, Math.min(Math.max(0, st.money), quarter)));
                  const autoDebitOn = Boolean(risk?.loanAutoDebit);
                  return `
                    <div style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:9px;background:${autoDebitOn ? '#f0fdf4' : '#f8fafc'};border:1px solid ${autoDebitOn ? '#86efac' : '#cbd5e1'};margin-bottom:4px;">
                      <div style="font-size:11px;line-height:1.35;color:#1e293b;">
                        <b>Auto-Debit Bulanan:</b> <span style="color:${autoDebitOn ? '#15803d' : '#64748b'};font-weight:800;">${autoDebitOn ? 'AKTIF' : 'NONAKTIF'}</span><br/>
                        <span style="color:#64748b;font-size:10px;">Potong otomatis min. ${formatRp(minCicil)} tiap 30 hari jika saldo cukup</span>
                      </div>
                      <button type="button" id="phone-toggle-loan-autodebit" class="phone-shop-btn ${autoDebitOn ? 'buy' : ''}" style="white-space:nowrap;width:auto;padding:5px 10px;font-size:11px;${autoDebitOn ? 'background:#16a34a;' : 'background:#e2e8f0;color:#334155;'}">${autoDebitOn ? 'ON' : 'OFF'}</button>
                    </div>
                    <button id="phone-repay-full" class="phone-shop-btn buy" style="flex:1;background:linear-gradient(135deg,#16a34a,#15803d);">Lunasin (${formatRp(loanBal)})</button>
                    <button id="phone-toggle-installment" class="phone-shop-btn" style="flex:1;background:${this.showInstallmentForm ? '#0f172a' : '#ea580c'};color:#fff;">${this.showInstallmentForm ? 'Tutup Cicilan' : 'Nyicil Utang'}</button>
                    ${
                      this.showInstallmentForm
                        ? `
                          <div class="loan-installment-box" style="width:100%;margin-top:6px;padding:8px;border-radius:10px;background:#fff;border:1px solid #fecaca;">
                            <div style="font-size:11px;color:#475569;margin-bottom:5px;display:flex;justify-content:space-between;gap:6px;">
                              <span>Minimal cicil: <b style="color:#b91c1c;">${formatRp(minCicil)}</b></span>
                              <span>Kas: <b style="color:#0f172a;">${formatRp(Math.max(0, st.money))}</b></span>
                            </div>
                            <div style="display:flex;gap:6px;align-items:center;">
                              <input id="phone-installment-input" type="number" inputmode="numeric" min="${minCicil}" max="${loanBal}" step="10000" value="${defaultCicil}" style="flex:1;min-width:0;padding:7px 9px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:13px;font-weight:700;color:#0f172a;" />
                              <button id="phone-repay-custom" class="phone-shop-btn buy" style="white-space:nowrap;width:auto;padding:8px 12px;">Bayar Cicilan</button>
                            </div>
                            <div style="display:flex;gap:5px;margin-top:6px;">
                              <button type="button" class="loan-quick-chip" data-cicil="${minCicil}">Min (${formatRp(minCicil)})</button>
                              <button type="button" class="loan-quick-chip" data-cicil="${quarter}">25%</button>
                              <button type="button" class="loan-quick-chip" data-cicil="${half}">50%</button>
                            </div>
                          </div>
                        `
                        : ''
                    }
                  `;
                })()
              : tier.loanAllowed
              ? `${
                  !st.upgrades.lantai_2 && occRooms.length >= 3
                    ? `<button id="phone-loan-kur" class="phone-shop-btn buy" style="flex:1;background:linear-gradient(135deg,#15803d,#16a34a);">🏗️ KUR Lantai 2 +Rp 2.500.000 (5%/bln)</button>`
                    : ''
                }<button id="phone-loan-bank" class="phone-shop-btn buy" style="flex:1;">Pinjam Bank +${formatRp(ECONOMY_CONFIG.debt.bankLoanAmount)} (10%/bln)</button>`
              : `<button id="phone-loan-shark" class="phone-shop-btn buy" style="flex:1;background:#b91c1c;">Bank Menolak! Pinjam Rentenir +${formatRp(ECONOMY_CONFIG.debt.sharkLoanAmount)} (20%/bln)</button>`
          }
        </div>
        ${
          st.money < 0 || criticalLeft !== null || loanBal > 0
            ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:7px;">
                <button id="phone-emg-sell" class="phone-shop-btn" style="flex:1;background:#f59e0b;color:#fff;font-size:10.5px;">Jual Barang (50%)</button>
                <button id="phone-emg-daily" class="phone-shop-btn" style="flex:1;background:#0284c7;color:#fff;font-size:10.5px;">Sewa Harian</button>
                <button id="phone-emg-advance" class="phone-shop-btn" style="flex:1;background:#7c3aed;color:#fff;font-size:10.5px;">Bayar Muka</button>
              </div>`
            : ''
        }
      </div>
    `;

    const bankTabContent =
      this.bankTab === 'ringkasan'
        ? `
          <div class="bank-card">
            <div class="bank-card-lbl">SALDO REKENING AKTIF</div>
            <div class="bank-card-bal">${formatRp(st.money)}</div>
            <div class="bank-card-stats">
              <span>Masuk: <b>${formatRp(st.totalEarned)}</b></span>
              <span>Keluar: <b>${formatRp(totalOut)}</b></span>
            </div>
          </div>
          <div class="bank-report-grid">
            <div class="bank-report-box">
              <div class="bank-report-lbl">Sewa Kos</div>
              <div class="bank-report-val in">+${formatRp(sewaIn)}</div>
            </div>
            <div class="bank-report-box">
              <div class="bank-report-lbl">Usaha &amp; Bonus</div>
              <div class="bank-report-val in">+${formatRp(usahaIn)}</div>
            </div>
            <div class="bank-report-box">
              <div class="bank-report-lbl">Laba Bersih</div>
              <div class="bank-report-val ${netProfit >= 0 ? 'in' : 'out'}">${netProfit >= 0 ? '+' : '−'}${formatRp(Math.abs(netProfit))}</div>
            </div>
          </div>
          <div class="bill-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
              <strong style="font-size:12px;color:#0f172a;">⚡ Estimasi Tagihan (10 Hari)</strong>
              <span style="font-size:12px;font-weight:800;color:#1d4ed8;">${formatRp(estMonthlyTotal)}/10 hari</span>
            </div>
            <div class="cal-detail-desc" style="line-height:1.55;">
              Listrik (${acCount} AC, ${fanCount} Kipas): <b>${formatRp(estElec)}</b> · Air: <b>${formatRp(estWater)}</b><br/>
              Iuran RT: <b>${formatRp(mb.rtAndTrashFee)}</b>${estStaff > 0 ? ` · Staf: <b>${formatRp(estStaff)}</b>` : ''} · PBB/thn: <b>${formatRp(mb.annualPbbTax)}</b>
            </div>
          </div>
          ${
            st.sideBusiness !== 'none'
              ? `<div class="bill-card" style="background:#ecfeff;border-color:#a5f3fc;">
                  <div style="font-weight:800;font-size:12px;color:#155e75;margin-bottom:4px;">📦 Stok Bahan Usaha (${st.story?.ucokCourierActive ? 'Diskon 20%!' : 'Untung ±30%'})</div>
                  <div class="cal-detail-desc">
                    ${st.sideBusiness === 'laundry' ? `Stok Deterjen: <b>${risk?.laundrySupplies ?? 0} pakaian</b>` : `Stok Warung: <b>${risk?.warungSupplies ?? 0} porsi</b>`}
                  </div>
                  <button id="phone-buy-supplies" class="phone-shop-btn buy" style="margin-top:6px;width:100%;">
                    ${st.sideBusiness === 'laundry' ? `Beli Stok Deterjen +${ECONOMY_CONFIG.sideBusiness.laundrySupplyPackUnits} pcs (${st.testMode ? 'GRATIS' : formatRp(laundryPackCost)})` : `Beli Bahan Warung +${ECONOMY_CONFIG.sideBusiness.warungSupplyPackUnits} porsi (${st.testMode ? 'GRATIS' : formatRp(warungPackCost)})`}
                  </button>
                </div>`
              : ''
          }
          <div class="bank-promo-card ${promoOn ? 'active' : ''}">
            <div style="min-width:0;">
              <div class="phone-shop-card-name">Promo Diskon 15% Kamar</div>
              <div style="font-size:10.5px;color:#64748b;margin-top:2px;">${promoOn ? 'Aktif — calon penyewa 2× lebih cepat!' : 'Tarik calon penghuni 2× lebih cepat'}</div>
            </div>
            <button id="phone-toggle-promo" class="phone-shop-btn ${promoOn ? 'done' : 'buy'}" style="width:auto;padding:7px 12px;margin-top:0;">
              ${promoOn ? 'Aktif ✓' : 'Aktifkan'}
            </button>
          </div>
        `
        : this.bankTab === 'pinjaman'
        ? `
          ${loanCardHtml}
          <div class="bill-card" style="border-left:4px solid ${tier.badgeColor};">
            <div class="cal-detail-top">
              <strong style="color:${tier.badgeColor};">${tier.label}</strong>
              <span style="font-size:11px;font-weight:700;color:#475569;">Reputasi ${st.reputation ?? 60}/100</span>
            </div>
            <div class="cal-detail-desc">${tier.effectsSummary}</div>
          </div>
        `
        : `
          <div class="phone-sub-heading" style="margin-top:0;">Riwayat Mutasi (${history.length})</div>
          ${txHtml}
        `;

    this.screenEl.innerHTML = `
      <div class="phone-app-header bank-header">
        <button id="phone-go-home" class="phone-back-btn">←</button>
        <div style="flex:1;min-width:0;">
          <div class="wa-chat-name">m-Banking</div>
          <div class="wa-chat-sub">${escHtml(st.player.name)}</div>
        </div>
        <div class="shop-bal-pill">${formatRp(st.money)}</div>
      </div>
      <div class="phone-sub-tabs bank-tabs">
        <button type="button" class="phone-sub-tab ${this.bankTab === 'ringkasan' ? 'active' : ''}" data-bank-tab="ringkasan">Ringkasan</button>
        <button type="button" class="phone-sub-tab ${this.bankTab === 'pinjaman' ? 'active' : ''}" data-bank-tab="pinjaman">Pinjaman${loanBal > 0 ? ' <span class="sub-tab-dot danger">!</span>' : ''}</button>
        <button type="button" class="phone-sub-tab ${this.bankTab === 'mutasi' ? 'active' : ''}" data-bank-tab="mutasi">Mutasi</button>
      </div>
      <div class="phone-scroll-body phone-clean-body">
        ${bankTabContent}
      </div>
    `;
  }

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
