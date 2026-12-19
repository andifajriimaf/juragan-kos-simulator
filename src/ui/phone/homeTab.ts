// Layar Beranda HP Juragan: widget saldo/kamar, grid aplikasi dan panduan.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { ACHIEVEMENTS } from '../../story/achievements.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { escapeHtml } from '../html.ts';
import { countPendingDailyTasks } from '../../game/core/dailyTaskList.ts';
import { getCalendarDate } from './calendarTab.ts';
import type { PhoneTheme } from './themeTab.ts';

export interface HomeTabView {
  phoneTheme: PhoneTheme;
  showPhoneGuide: boolean;
}

/** HTML layar Beranda HP: hero widget, panduan, grid aplikasi, dan pemilih tema. */
export function renderHomeTab(st: GameState, view: HomeTabView): string {
  const unreadWa = (st.whatsappMessages || []).filter((m) => !m.read).length;
  const dueCount = st.rooms.filter(
    (r) => r.tenant && (r.tenant.rentStatus === 'due' || r.tenant.rentStatus === 'late')
  ).length;
  const spHome = ensureStoryProgress(st);
  const claimedSetHome = new Set(spHome.claimedAchievements || []);
  const claimableAchCount = ACHIEVEMENTS.filter((a) => !claimedSetHome.has(a.id) && a.isUnlocked(st)).length;
  const cal = getCalendarDate(st.day);
  const occCount = st.rooms.filter((r) => !!r.tenant).length;
  const totalRooms = st.rooms.length;
  const weatherLabel = st.weather === 'rain' ? 'Hujan' : st.weather === 'snow' ? 'Salju' : 'Cerah';
  const kosTitle = escapeHtml(st.kosName || 'Kos Berkah');
  const theme = view.phoneTheme;

  const guideSeen = typeof localStorage !== 'undefined' && localStorage.getItem('juragan_kos_phone_tour_v1') === '1';
  const guideHtml =
    !guideSeen || view.showPhoneGuide
      ? `
          <div class="phone-guide-card">
            <h4>Panduan Fitur HP Juragan</h4>
            <ul class="phone-guide-list">
              <li><b>Kalender:</b> Lihat jadwal event RT &amp; tanggal jatuh tempo sewa (tiap tanggal bisa diklik).</li>
              <li><b>WhatsApp:</b> Baca chat, kabar, &amp; keluhan dari anak kos.</li>
              <li><b>Tagihan:</b> Cek siapa yang jatuh tempo sewa &amp; kirim pengingat WA.</li>
              <li><b>m-Banking:</b> Cek saldo, riwayat kas, &amp; cicil/lunasi pinjaman.</li>
              <li><b>Keuangan:</b> Lihat ringkasan pemasukan &amp; pengeluaran tiap bulan dalam grafik arus kas.</li>
              <li><b>Toko Online:</b> Beli kasur, AC, cat, kamar mandi, &amp; Peliharaan (Kucing / Anjing Pug).</li>
              <li><b>Renovasi &amp; Staf:</b> Bangun Lantai 2, Blok B, Lift, Laundry, &amp; rekrut Staf Kos.</li>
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
  const svgFin = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M6.5 29.8h23" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><rect x="7.8" y="20" width="5.4" height="9.8" rx="1.6" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2"/><rect x="15.3" y="15" width="5.4" height="14.8" rx="1.6" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2"/><rect x="22.8" y="9.8" width="5.4" height="20" rx="1.6" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2"/></svg>`;
  const svgTheme = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M18 6a12 12 0 1 0 10.6 17.6c.7-1.4-.3-3.1-1.9-3.1h-2.2a2.5 2.5 0 0 1-2.5-2.5c0-.6.2-1.2.6-1.7A12 12 0 0 0 18 6Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><circle cx="13" cy="14" r="1.7" fill="#fff"/><circle cx="18" cy="11.5" r="1.7" fill="#fff"/><circle cx="11.5" cy="19.5" r="1.7" fill="#fff"/><circle cx="15.5" cy="24" r="1.7" fill="#fff"/></svg>`;
  const svgRival = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M12 7h12v7a6 6 0 0 1-12 0V7Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><path d="M12 10H8.5a3 3 0 0 0 3.5 5M24 10h3.5a3 3 0 0 1-3.5 5M18 20v5.5M13 28.5h10" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/></svg>`;

  const ctx: HomeSectionCtx = { st, theme, cal, weatherLabel, kosTitle, occCount, totalRooms, unreadWa, dueCount, claimableAchCount, svgWa, svgCal, svgBill, svgBank, svgFin, svgShop, svgTheme, svgRival };
  const heroHtml = renderHomeHero(ctx);
  const appsHtml = renderHomeApps(ctx);

  return `
      <div class="phone-home theme-${theme}">
        ${guideHtml}
        ${heroHtml}
        ${appsHtml}
        <div class="phone-quick-note">
          <div class="phone-quick-text">
            <div class="phone-quick-title">Panduan HP</div>
            <div class="phone-quick-sub">Tips belanja, tagihan &amp; ekspansi</div>
          </div>
          <div class="phone-quick-actions">
            <button type="button" class="phone-help-link" id="btn-open-phone-guide">Panduan</button>
          </div>
        </div>
      </div>
    `;
}
interface HomeSectionCtx {
  st: GameState;
  theme: HomeTabView['phoneTheme'];
  cal: ReturnType<typeof getCalendarDate>;
  weatherLabel: string;
  kosTitle: string;
  occCount: number;
  totalRooms: number;
  unreadWa: number;
  dueCount: number;
  claimableAchCount: number;
  svgWa: string;
  svgCal: string;
  svgBill: string;
  svgBank: string;
  svgFin: string;
  svgShop: string;
  svgTheme: string;
  svgRival: string;
}

function renderHomeHero(ctx: HomeSectionCtx): string {
  const { st, kosTitle, occCount, totalRooms, unreadWa } = ctx;
  return `
          <div class="phone-hero-widget">
            <div class="phone-hero-top">
              <div class="phone-hero-kos">${kosTitle}</div>
              <span class="phone-hero-rating">★ ${st.rating.toFixed(1)}</span>
            </div>
            <div class="phone-hero-bottom">
              <div class="phone-hero-bal">${formatRp(st.money)}</div>
              <div class="phone-hero-meta">${occCount}/${totalRooms} Kamar${unreadWa > 0 ? ` · ${unreadWa} WA` : ''}</div>
            </div>
          </div>
        `;
}

function renderHomeApps(ctx: HomeSectionCtx): string {
  const { st, unreadWa, dueCount, claimableAchCount, svgWa, svgCal, svgBill, svgBank, svgFin, svgShop, svgTheme, svgRival } = ctx;
  const svgRenov = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M7 18.5 18 8l11 10.5" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.5 16v13h15V16" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M15.5 29v-6.5h5V29M22.5 9.5h4v4" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const svgStaff = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><circle cx="15" cy="13" r="4.5" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><path d="M7.5 27.5c.8-4.2 3.8-6.5 7.5-6.5s6.7 2.3 7.5 6.5" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/><circle cx="24.5" cy="14.5" r="3.2" stroke="#fff" stroke-width="1.9"/><path d="M23.5 21.3c2.5.4 4.5 2.1 5.2 5.2" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/></svg>`;
  const svgRooms = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M6 16.5 18 7l12 9.5v12.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V16.5Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M14.5 31v-8.5h7V31" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
  const svgTugas = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><rect x="8.5" y="7.5" width="19" height="23" rx="3.2" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><rect x="13.5" y="4.8" width="9" height="5" rx="1.8" fill="#fff" stroke="#fff" stroke-width="1.6"/><path d="M13 16.5l2.4 2.4 4.4-4.6M13 23.2l2.4 2.4 4.4-4.6" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const svgReport = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><rect x="7" y="5.5" width="22" height="25" rx="4" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><path d="M12 24v-4.5M17 24v-8M22 24v-5.5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M11.5 11.5h8" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`;
  const svgMap = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M6 10.5 13 8l10 3 7-2.5v17L23 28l-10-3-7 2.5v-17Z" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M13 8v17M23 11v17" stroke="#fff" stroke-width="1.8"/><path d="M18 5.5a4 4 0 0 0-4 4c0 3 4 6 4 6s4-3 4-6a4 4 0 0 0-4-4Z" fill="#fff"/><circle cx="18" cy="9.5" r="1.4" fill="#0f766e"/></svg>`;
  const apps = [
    { id: 'wa', color: 'wa', label: 'WhatsApp', short: 'WA', icon: svgWa, count: unreadWa },
    { id: 'calendar', color: 'cal', label: 'Kalender', icon: svgCal },
    { id: 'tugas', color: 'task', label: 'Tugas', short: 'Tugas', icon: svgTugas, count: countPendingDailyTasks(st) },
    { id: 'billing', color: 'bill', label: 'Tagihan', icon: svgBill, count: dueCount },
    { id: 'rooms', color: 'rooms', label: 'Kamar Kos', short: 'Kamar', icon: svgRooms },
    { id: 'peta', color: 'map', label: 'Peta Kos', short: 'Peta', icon: svgMap },
    { id: 'bank', color: 'bank', label: 'm-Banking', short: 'Bank', icon: svgBank },
    { id: 'keuangan', color: 'fin', label: 'Keuangan', short: 'Uang', icon: svgFin },
    { id: 'laporan', color: 'report', label: 'Laporan', short: 'Lapor', icon: svgReport },
    { id: 'shop', color: 'shop', label: 'Toko Online', short: 'Toko', icon: svgShop },
    { id: 'renovasi', color: 'renov', label: 'Renovasi', short: 'Renov', icon: svgRenov },
    { id: 'staf', color: 'staff', label: 'Staf Kos', short: 'Staf', icon: svgStaff },
    { id: 'rival', color: 'rival', label: 'Rival & Misi', short: 'Rival', icon: svgRival, count: claimableAchCount },
    { id: 'theme', color: 'theme', label: 'Tema HP', short: 'Tema HP', icon: svgTheme },
  ];
  const renderApp = ({ id, color, label, short, icon, count = 0 }: (typeof apps)[number]) => {
    const name = escapeHtml(label);
    return `
      <button type="button" class="phone-app-icon" data-app="${id}" aria-label="${name}${count > 0 ? ` (${count})` : ''}">
        <span class="phone-app-glyph app-${color}" aria-hidden="true">${icon}</span>
        <span class="phone-app-label" aria-hidden="true">${short ? `<span class="phone-app-label-full">${name}</span><span class="phone-app-label-short">${short}</span>` : name}</span>
        ${count > 0 ? `<span class="phone-app-badge" aria-hidden="true">${Math.min(count, 99)}${count > 99 ? '+' : ''}</span>` : ''}
      </button>`;
  };
  return `<div class="phone-app-grid">${apps.map((app) => renderApp(app)).join('')}</div>`;
}

