// Layar Beranda (home) HP Juragan: widget saldo/kamar, grid aplikasi, panduan, dan
// pemilih tema HP. Dipindah dari `JuraganPhoneUI.renderHome` supaya tiap aplikasi HP
// punya modul sendiri (SRP). Isi & perilakunya tidak diubah, hanya pindah file.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { ACHIEVEMENTS } from '../../story/achievements.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { escapeHtml } from '../html.ts';
import { getCalendarDate } from './calendarTab.ts';

export interface HomeTabView {
  phoneTheme: 'daylight' | 'glass' | 'superapp';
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
              <li><b>Toko Online:</b> Beli kasur, AC, cat, kamar mandi, Peliharaan (Kucing / Anjing Pug), Staf Kang Ujang, &amp; renovasi besar.</li>
              <li><b>Kamar Kos:</b> Cek status semua kamar, penyewa, harga sewa, &amp; kondisi fasilitas.</li>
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
  const svgRooms = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M6 16.5 18 7l12 9.5v12.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V16.5Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M14.5 31v-8.5h7V31" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
  const svgRival = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M12 7h12v7a6 6 0 0 1-12 0V7Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><path d="M12 10H8.5a3 3 0 0 0 3.5 5M24 10h3.5a3 3 0 0 1-3.5 5M18 20v5.5M13 28.5h10" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/></svg>`;

  const ctx: HomeSectionCtx = { st, theme, cal, weatherLabel, kosTitle, occCount, totalRooms, unreadWa, dueCount, claimableAchCount, svgWa, svgCal, svgBill, svgBank, svgShop, svgRooms, svgRival };
  const heroHtml = renderHomeHero(ctx);
  const appsHtml = renderHomeApps(ctx);

  return `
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
  svgShop: string;
  svgRooms: string;
  svgRival: string;
}

function renderHomeHero(ctx: HomeSectionCtx): string {
  const { st, theme, cal, weatherLabel, kosTitle, occCount, totalRooms, unreadWa } = ctx;
  return     theme === 'superapp'
      ? `
          <div class="phone-hero-widget">
            <div class="phone-hero-top">
              <div class="phone-hero-date">${cal.dayName}, ${cal.date} ${cal.monthName} · Hari ${st.day} · ${weatherLabel}</div>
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
              <div class="phone-hero-date">${cal.dayName}, ${cal.date} ${cal.monthName} · Hari ${st.day} · ${weatherLabel}</div>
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
              <div class="phone-hero-date">${cal.dayName}, ${cal.date} ${cal.monthName} · Hari ${st.day}</div>
              <span class="phone-hero-rating">${weatherLabel} · ★ ${st.rating.toFixed(1)}</span>
            </div>
            <div class="phone-hero-kos">Dompet ${kosTitle}</div>
            <div class="phone-hero-bal">${formatRp(st.money)}</div>
            <div class="phone-hero-meta">${occCount}/${totalRooms} Kamar Terisi${unreadWa > 0 ? ` · ${unreadWa} WA Baru` : ''}</div>
          </div>
        `;;
}

function renderHomeApps(ctx: HomeSectionCtx): string {
  const { theme, unreadWa, dueCount, claimableAchCount, occCount, totalRooms, svgWa, svgCal, svgBill, svgBank, svgShop, svgRooms, svgRival } = ctx;
  return     theme === 'superapp'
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
            <button class="phone-app-feature app-rooms" data-app="rooms">
              <span class="phone-app-feature-ico" aria-hidden="true">${svgRooms}</span>
              <span class="phone-app-feature-title">Kamar Kos</span>
              <span class="phone-app-feature-sub">${occCount}/${totalRooms} Kamar Terisi</span>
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
            <button class="phone-app-icon" data-app="rooms">
              <span class="phone-app-glyph app-rooms" aria-hidden="true">${svgRooms}</span>
              <span class="phone-app-label">Kamar Kos</span>
            </button>
            <button class="phone-app-icon" data-app="rival">
              <span class="phone-app-glyph app-rival" aria-hidden="true">${svgRival}</span>
              ${claimableAchCount > 0 ? `<span class="phone-app-badge">${claimableAchCount}</span>` : ''}
              <span class="phone-app-label">Rival &amp; Misi</span>
            </button>
          </div>
        `;;
}

