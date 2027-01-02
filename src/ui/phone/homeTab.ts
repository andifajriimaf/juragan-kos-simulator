import { todayInvitation } from '../../game/tenant/courtyard.ts';
// Layar Beranda HP Juragan: ikon aplikasi dan panduan.

import { getCurrentWeeklyChallenge } from '../../game/core/weeklyChallengeRules.ts';
import { shortcuts } from './appShortcuts.ts';
import { newApp } from './hubData.ts';
import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { getCommunityOrderProgress } from '../../game/sideZone/communityOrderRules.ts';
import { ACHIEVEMENTS } from '../../story/achievements.ts';
import { getCollectionBookSummary } from '../../story/collectionBook.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { escapeHtml } from '../html.ts';
import { getCalendarDate } from './calendarTab.ts';
import { PHONE_THEME_ENABLED, type PhoneTheme } from './themeTab.ts';
import { renderQuickActionsCard } from './quickActionsCard.ts';
import { renderActionRecommendationsCard } from './actionRecommendationsCard.ts';

export interface PhoneGuideStep {
  appId: string;
  title: string;
  desc: string;
}

// Grid dan panduan membaca urutan yang sama, dari kiri ke kanan lalu ke bawah.
const HOME_SECTIONS = [
  { title: 'Operasional Harian', apps: [
    { appId: 'wa', title: 'WhatsApp', desc: 'Baca pesan penghuni dan kabar dari warga.' },
    { appId: 'billing', title: 'Tagihan', desc: 'Ingatkan penghuni yang belum bayar sewa lewat WA.' },
    { appId: 'rooms', title: 'Kamar Kos', desc: 'Cek penghuni, fasilitas, dan kebersihan tiap kamar.' },
    { appId: 'tugas', title: 'Tugas & Album', desc: 'Cek agenda, pesanan warga, kesukaan mereka, dan koleksi RT 04.' },
  ] },
  { title: 'Kelola Kos', apps: [
    { appId: 'bank', title: 'm-Banking', desc: 'Cek saldo, arus kas, pinjaman, dan riwayat transaksi.' },
    { appId: 'laporan', title: 'Laporan', desc: 'Lihat pemasukan, pengeluaran, dan rating kos minggu ini.' },
    { appId: 'calendar', title: 'Kalender', desc: 'Ketuk tanggal untuk melihat acara RT, musim, dan jatuh tempo sewa.' },
    { appId: 'peta', title: 'Peta Kos', desc: 'Temukan posisi kamu, kamar, dan tempat penting di sekitar kos.' },
  ] },
  { title: 'Usaha & Toko', apps: [
    { appId: 'shop', title: 'Toko Online', desc: 'Belanja perlengkapan kamar atau adopsi teman berbulu.' },
    { appId: 'renovasi', title: 'Renovasi', desc: 'Tambah taman, lantai, atau blok baru saat kosmu berkembang.' },
    { appId: 'staf', title: 'Staf Kos', desc: 'Rekrut staf untuk membantu merawat kos.' },
    { appId: 'usaha', title: 'Usaha Saya', desc: 'Pantau stok kios dan mesin laundry, lalu isi ulang deterjen.' },
  ] },
  { title: 'Lainnya', apps: [
    { appId: 'rival', title: 'Prestasi & Rival', desc: 'Lihat posisi Juragan Somad dan ambil hadiah prestasimu.' },
    { appId: 'cuaca', title: 'Cuaca & Jam', desc: 'Cek prakiraan enam jam sebelum keluar kos.' },
    { appId: 'panduan', title: 'Panduan Juragan', desc: 'Buka petunjuk ini kapan saja untuk menemukan menu.' },
    { appId: 'theme', title: 'Tema HP', desc: 'Ganti tampilan layar beranda HP sesukamu (Daylight, Glass, atau Superapp).' },
  ] },
] as const;

type HomeAppId = (typeof HOME_SECTIONS)[number]['apps'][number]['appId'];
export const visibleSections = HOME_SECTIONS.map(({ title, apps }) => ({
  title,
  apps: apps.filter(app => app.appId !== 'theme' || PHONE_THEME_ENABLED),
}));

export const PHONE_GUIDE_STEPS: readonly PhoneGuideStep[] = visibleSections.flatMap(section => section.apps);

export const PHONE_TOUR_SEEN_KEY = 'juragan_kos_phone_tour_v1';
export const PHONE_TIPS_SEEN_KEY = 'juragan_kos_phone_tips_v1';
let phoneTourDismissedInSession = false;
const dismissedAppTipsInSession = new Set<string>();

/** Tips kontekstual singkat yang tampil 1× saat pemain pertama kali membuka aplikasi tertentu. */
export const PHONE_APP_TIPS: Readonly<Record<string, { title: string; desc: string }>> = {
  wa: { title: 'Tips WhatsApp', desc: 'Ketuk chat untuk membalas cepat, bantu pesanan penghuni, atau tangani keluhan anak kos.' },
  calendar: { title: 'Tips Kalender', desc: 'Ketuk tanggal untuk melihat jadwal jatuh tempo sewa, acara RT, dan pergantian musim.' },
  billing: { title: 'Tips Tagihan', desc: 'Kirim pengingat WA sekali ketuk ke penghuni yang jatuh tempo agar sewa cepat cair.' },
  rooms: { title: 'Tips Kamar Kos', desc: 'Pantau kebersihan, fasilitas, dan tarif sewa kamar. Gunakan filter di atas untuk cari cepat.' },
  peta: { title: 'Tips Peta Kos', desc: 'Penanda “Kamu” menunjukkan posisimu. Ketuk tujuan atau nomor kamar di bawah peta.' },
  bank: { title: 'Tips m-Banking', desc: 'Cek arus kas, mutasi transaksi, dan opsi pinjaman modal darurat lewat ringkasan Bank.' },
  laporan: { title: 'Tips Laporan', desc: 'Bandingkan pemasukan & pengeluaran mingguan untuk menjaga arus kas kos tetap sehat.' },
  cuaca: { title: 'Tips Cuaca & Jam', desc: 'Cek jam in-game, cuaca sekarang, perkiraan 6 jam ke depan, & jam terbit/terbenam matahari.' },
  shop: { title: 'Tips Toko Online', desc: 'Pilih target kamar di atas lalu beli kasur, kipas/AC, atau cat untuk menaikkan tarif sewa.' },
  renovasi: { title: 'Tips Renovasi', desc: 'Upgrade bertahap membuka Lantai 2, Blok B, hingga Laundry Kiloan untuk penghasilan ekstra.' },
  staf: { title: 'Tips Staf Kos', desc: 'Staf membantu menyapu dan menjaga operasional harian saat kamar makin penuh.' },
  rival: { title: 'Tips Prestasi & Rival', desc: 'Klaim hadiah prestasi uang tunai di sini sambil memantau progres melawan Kos Melati.' },
  tugas: { title: 'Tips Tugas Harian', desc: 'Ketuk tugas untuk melihat petunjuk, melacak, atau menuju lokasinya.' },
};

function loadSeenAppTips(): Set<string> {
  const seen = new Set<string>(dismissedAppTipsInSession);
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(PHONE_TIPS_SEEN_KEY);
      if (raw) {
        const arr = JSON.parse(raw) as unknown;
        if (Array.isArray(arr)) {
          for (const item of arr) {
            if (typeof item === 'string') seen.add(item);
          }
        }
      }
    }
  } catch {
    // ignore storage parse error
  }
  return seen;
}

/** Kembalikan tip kontekstual untuk tab aplikasi HP jika belum pernah dilihat (backward-compatible dengan save lama). */
export function getContextualPhoneTip(appId: string): { appId: string; title: string; desc: string } | null {
  const tip = PHONE_APP_TIPS[appId];
  if (!tip) return null;
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(PHONE_TOUR_SEEN_KEY) === '1') {
      return null;
    }
  } catch {
    // ignore
  }
  if (loadSeenAppTips().has(appId)) return null;
  return { appId, title: tip.title, desc: tip.desc };
}

/** Tandai tip kontekstual aplikasi tertentu sudah dipahami. */
export function dismissContextualPhoneTip(appId: string): void {
  dismissedAppTipsInSession.add(appId);
  try {
    if (typeof localStorage !== 'undefined') {
      const seen = loadSeenAppTips();
      seen.add(appId);
      localStorage.setItem(PHONE_TIPS_SEEN_KEY, JSON.stringify(Array.from(seen)));
    }
  } catch {
    // ignore storage errors; in-memory set keeps it dismissed this session
  }
}

/** Render banner tip kontekstual kompak (non-blocking) di atas konten aplikasi HP. */
export function renderPhoneContextTip(appId: string): string {
  const tip = getContextualPhoneTip(appId);
  if (!tip) return '';
  return `<details class="hp-card phone-tip-section"><summary>${escapeHtml(tip.title)}</summary>
    <div class="phone-ctx-tip" role="status">
    <div class="phone-ctx-tip-copy">${escapeHtml(tip.desc)}</div>
    <button type="button" class="phone-ctx-tip-btn" id="btn-dismiss-phone-tip" data-tip-app="${escapeHtml(tip.appId)}">Paham</button>
  </div></details>`;
}

/** Tandai Panduan HP selesai/dilewati; fallback memori sesi hanya dipakai jika localStorage gagal. */
export function markPhoneTourDismissed(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PHONE_TOUR_SEEN_KEY, '1');
      if (localStorage.getItem(PHONE_TOUR_SEEN_KEY) === '1') {
        phoneTourDismissedInSession = false;
        return;
      }
    }
  } catch {
    // ignore storage errors; fallback in-memory flag prevents lockout
  }
  phoneTourDismissedInSession = true;
}

/** Reset state sesi Panduan HP & tips kontekstual (khusus unit test). */
export function resetPhoneTourSessionForTests(): void {
  phoneTourDismissedInSession = false;
  dismissedAppTipsInSession.clear();
}

/**
 * True hanya saat pemain membuka ulang Panduan HP secara manual (`showPhoneGuide = true`).
 * Saat pertama kali membuka HP, pemain langsung bebas memakai aplikasi & dipandu tips kontekstual singkat per aplikasi.
 */
export function isPhoneTourActive(showPhoneGuide: boolean): boolean {
  return Boolean(showPhoneGuide) && !phoneTourDismissedInSession;
}

export interface HomeTabView {
  phoneTheme: PhoneTheme;
  showPhoneGuide: boolean;
  phoneGuideStep?: number;
}

/** HTML layar Beranda HP: hero widget, panduan per-menu, dan grid aplikasi. */
export function renderHomeTab(st: GameState, view: HomeTabView): string {
  const { wrapper, hero, content } = renderHomeParts(st, view);
  return wrapper + hero + content;
}

export function renderHomeParts(st: GameState, view: HomeTabView) {
  const unreadWa = (st.whatsappMessages || []).filter((m) => !m.read).length;
  const dueCount = st.rooms.filter(
    (r) => r.tenant && (r.tenant.rentStatus === 'due' || r.tenant.rentStatus === 'late')
  ).length;
  const spHome = ensureStoryProgress(st);
  const claimedSetHome = new Set(spHome.claimedAchievements || []);
  const claimableAchCount = ACHIEVEMENTS.filter((a) => !claimedSetHome.has(a.id) && a.isUnlocked(st)).length;
  const orderProg = getCommunityOrderProgress(st);
  const albumSummary = getCollectionBookSummary(st);
  const claimableAlbumCount = albumSummary.milestones.filter((m) => m.unlocked && !m.claimed).length;
  const weekly = getCurrentWeeklyChallenge(st);
  const tugasBadgeCount = (orderProg.canFulfill ? 1 : 0) + claimableAlbumCount +
    (weekly && weekly.progress >= weekly.target && !weekly.claimed ? 1 : 0);
  const cal = getCalendarDate(st.day);
  const occCount = st.rooms.filter((r) => !!r.tenant).length;
  const totalRooms = st.rooms.length;
  const kosTitle = escapeHtml(st.kosName || 'Kos Berkah');
  const theme = view.phoneTheme;

  const tourActive = isPhoneTourActive(view.showPhoneGuide);
  const stepIdx = Math.max(0, Math.min(PHONE_GUIDE_STEPS.length - 1, view.phoneGuideStep ?? 0));
  const activeStep = tourActive ? PHONE_GUIDE_STEPS[stepIdx] : null;
  const isLastStep = stepIdx === PHONE_GUIDE_STEPS.length - 1;

  const guideHtml = activeStep
    ? `
          <div class="phone-tour-card" role="dialog" aria-label="Panduan HP">
            <div class="phone-tour-step">Panduan HP (${stepIdx + 1}/${PHONE_GUIDE_STEPS.length})</div>
            <div class="phone-tour-title">${escapeHtml(activeStep.title)}</div>
            <p class="phone-tour-desc">${escapeHtml(activeStep.desc)}</p>
            <div class="phone-tour-actions">
              <button type="button" class="phone-tour-skip" id="btn-dismiss-phone-guide">Lewati</button>
              <div class="phone-tour-nav">
                ${stepIdx > 0 ? '<button type="button" class="phone-tour-prev" id="btn-prev-phone-guide">←</button>' : ''}
                <button type="button" class="phone-tour-next" id="btn-next-phone-guide">${isLastStep ? 'Mulai Pakai HP!' : 'Lanjut →'}</button>
              </div>
            </div>
          </div>
        `
    : '';

  const svgWa = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M18 4.5C10.55 4.5 4.5 10.35 4.5 17.56c0 2.66.83 5.14 2.25 7.2L5.2 30.8l6.3-1.62A13.6 13.6 0 0 0 18 30.62c7.45 0 13.5-5.85 13.5-13.06C31.5 10.35 25.45 4.5 18 4.5Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M14.3 12.6c-.35-.75-.72-.77-1.05-.78h-.9c-.32 0-.82.12-1.25.6-.43.47-1.64 1.6-1.64 3.9s1.68 4.52 1.91 4.83c.24.31 3.24 5.15 8.01 7.01 3.96 1.55 4.77 1.24 5.63 1.16.86-.08 2.77-1.13 3.16-2.22.39-1.09.39-2.03.27-2.22-.12-.2-.43-.31-.9-.55-.47-.23-2.77-1.36-3.2-1.52-.43-.16-.74-.23-1.05.24-.31.47-1.21 1.52-1.48 1.83-.27.31-.55.35-1.01.12-.47-.24-1.98-.73-3.77-2.32-1.39-1.24-2.34-2.77-2.61-3.24-.27-.47-.03-.72.2-.95.21-.21.47-.55.7-.82.24-.27.31-.47.47-.78.16-.31.08-.58-.04-.82-.12-.23-1.02-2.53-1.43-3.44Z" fill="#fff"/></svg>`;
  const svgCal = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><rect x="5" y="7" width="26" height="24" rx="5" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.2"/><path d="M5 13.5h26" stroke="#fff" stroke-width="2.2"/><path d="M12 4.5v5M24 4.5v5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><text x="18" y="25.5" text-anchor="middle" fill="#fff" font-size="11.5" font-weight="800" font-family="system-ui, sans-serif">${cal.date}</text></svg>`;
  const svgBill = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M8 5.5h20a1.5 1.5 0 0 1 1.5 1.5v23.5l-3.8-2.4-3.8 2.4-3.9-2.4-3.9 2.4-3.8-2.4-3.8 2.4V7A1.5 1.5 0 0 1 8 5.5Z" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M12 12.5h12M12 17.5h8M12 22.5h10" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="24.5" cy="18.5" r="4.2" fill="#fde047" stroke="#fff" stroke-width="1.4"/></svg>`;
  const svgBank = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M18 5.5 5.5 12v2.5h25V12L18 5.5Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M9.5 15v10.5M15 15v10.5M21 15v10.5M26.5 15v10.5" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><rect x="5.5" y="26.5" width="25" height="3.5" rx="1.5" fill="#fff"/></svg>`;
  const svgShop = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M8.5 13h19l-1.6 16.5a2.2 2.2 0 0 1-2.2 2H12.3a2.2 2.2 0 0 1-2.2-2L8.5 13Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M13 13v-2.2a5 5 0 0 1 10 0V13" stroke="#fff" stroke-width="2.3" stroke-linecap="round"/><path d="M14.5 19.5h7M18 16v7" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>`;
  const svgTheme = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M18 6a12 12 0 1 0 10.6 17.6c.7-1.4-.3-3.1-1.9-3.1h-2.2a2.5 2.5 0 0 1-2.5-2.5c0-.6.2-1.2.6-1.7A12 12 0 0 0 18 6Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><circle cx="13" cy="14" r="1.7" fill="#fff"/><circle cx="18" cy="11.5" r="1.7" fill="#fff"/><circle cx="11.5" cy="19.5" r="1.7" fill="#fff"/><circle cx="15.5" cy="24" r="1.7" fill="#fff"/></svg>`;
  const svgRival = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M12 7h12v7a6 6 0 0 1-12 0V7Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><path d="M12 10H8.5a3 3 0 0 0 3.5 5M24 10h3.5a3 3 0 0 1-3.5 5M18 20v5.5M13 28.5h10" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/></svg>`;

  const ctx: HomeSectionCtx = { st, kosTitle, occCount, totalRooms, unreadWa, dueCount, claimableAchCount, tugasBadgeCount, highlightAppId: activeStep?.appId ?? null, svgWa, svgCal, svgBill, svgBank, svgShop, svgTheme, svgRival };
  const heroHtml = renderHomeHero(ctx);
  const apps = renderHomeApps(ctx);

  const wrapper = `<div class="phone-home theme-${theme}${tourActive ? ' tour-active' : ''}">
    ${tourActive ? '' : shortcuts(PHONE_GUIDE_STEPS)}
    ${apps}
    ${guideHtml}
    <div class="phone-overview" hidden>`;
  const content = `
      ${renderQuickActionsCard(st)}
      ${renderActionRecommendationsCard(st)}
    </div>
  </div>`;
  return { wrapper, hero: heroHtml, content };
}

interface HomeSectionCtx {
  st: GameState;
  kosTitle: string;
  occCount: number;
  totalRooms: number;
  unreadWa: number;
  dueCount: number;
  claimableAchCount: number;
  tugasBadgeCount: number;
  highlightAppId: string | null;
  svgWa: string;
  svgCal: string;
  svgBill: string;
  svgBank: string;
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
  const { st, unreadWa, dueCount, claimableAchCount, tugasBadgeCount, highlightAppId, svgWa, svgCal, svgBill, svgBank, svgShop, svgTheme, svgRival } = ctx;
  const svgRenov = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M7 18.5 18 8l11 10.5" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.5 16v13h15V16" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M15.5 29v-6.5h5V29M22.5 9.5h4v4" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const svgStaff = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><circle cx="15" cy="13" r="4.5" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><path d="M7.5 27.5c.8-4.2 3.8-6.5 7.5-6.5s6.7 2.3 7.5 6.5" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/><circle cx="24.5" cy="14.5" r="3.2" stroke="#fff" stroke-width="1.9"/><path d="M23.5 21.3c2.5.4 4.5 2.1 5.2 5.2" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/></svg>`;
  const svgRooms = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M6 16.5 18 7l12 9.5v12.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V16.5Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M14.5 31v-8.5h7V31" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
  const svgReport = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><rect x="7" y="5.5" width="22" height="25" rx="4" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><path d="M12 24v-4.5M17 24v-8M22 24v-5.5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M11.5 11.5h8" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`;
  const svgMap = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M6 10.5 13 8l10 3 7-2.5v17L23 28l-10-3-7 2.5v-17Z" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M13 8v17M23 11v17" stroke="#fff" stroke-width="1.8"/><path d="M18 5.5a4 4 0 0 0-4 4c0 3 4 6 4 6s4-3 4-6a4 4 0 0 0-4-4Z" fill="#fff"/><circle cx="18" cy="9.5" r="1.4" fill="#0f766e"/></svg>`;
  const svgTugas = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><rect x="7" y="6" width="22" height="24" rx="4" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><path d="M12 13.5l2 2 4-4M12 21.5l2 2 4-4M20.5 14h4M20.5 22h4" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const svgCuaca = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M11.5 13.5V8.5a3 3 0 0 1 6 0v9" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="14.5" cy="21" r="3.6" fill="#fff" fill-opacity="0.85"/><path d="M23.5 17.2a4.8 4.8 0 0 1 4.6-3.4 5.2 5.2 0 0 1 5 3.9 3.6 3.6 0 0 1-.8 7.1h-9.7a3.8 3.8 0 0 1 .9-7.6Z" fill="#fff" fill-opacity="0.24" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M24 28.5l-1 2M28 28.5l-1 2M32 28.5l-1 2" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`;
  const icons: Record<HomeAppId, { color: string; short?: string; compact?: string; icon: string; count?: number }> = {
    wa: { color: 'wa', short: 'WA', icon: svgWa, count: unreadWa },
    calendar: { color: 'cal', compact: 'Jadwal', icon: svgCal },
    billing: { color: 'bill', compact: 'Tagih', icon: svgBill, count: dueCount },
    rooms: { color: 'rooms', short: 'Kamar', icon: svgRooms },
    tugas: { color: 'report', short: 'Tugas', icon: svgTugas, count: tugasBadgeCount },
    peta: { color: 'map', short: 'Peta', icon: svgMap },
    bank: { color: 'bank', short: 'Bank', icon: svgBank },
    laporan: { color: 'report', short: 'Lapor', icon: svgReport },
    cuaca: { color: 'weather', short: 'Cuaca', icon: svgCuaca },
    shop: { color: 'shop', short: 'Toko', icon: svgShop },
    renovasi: { color: 'renov', short: 'Renov', icon: svgRenov },
    staf: { color: 'staff', short: 'Staf', icon: svgStaff },
    rival: { color: 'rival', short: 'Prestasi', compact: 'Piala', icon: svgRival, count: claimableAchCount + (todayInvitation(st) ? 1 : 0) },
    usaha: { color: 'shop', short: 'Usaha', icon: '🏪' },
    panduan: { color: 'map', short: 'Panduan', compact: 'Tips', icon: '📖' },
    theme: { color: 'theme', short: 'Tema HP', icon: svgTheme },
  };
  const renderApp = ({ appId: id, title: label }: PhoneGuideStep & { appId: HomeAppId }) => {
    const { color, short, compact, icon, count = 0 } = icons[id];
    const name = escapeHtml(label);
    const regular = short
      ? `<span class="phone-app-label-full">${name}</span><span class="phone-app-label-short">${short}</span>`
      : name;
    const displayLabel = compact
      ? `<span class="phone-label-regular">${regular}</span><span class="phone-label-compact">${compact}</span>`
      : regular;
    const fresh = newApp(st, id);
    const isSpot = highlightAppId === id;
    return `
      <button type="button" class="phone-app-icon${isSpot ? ' tour-spotlight' : ''}" data-app="${id}" aria-label="${name}${fresh ? ' baru' : ''}${count > 0 ? ` (${count})` : ''}">
        ${fresh && !count ? '<span class="hp-new" aria-hidden="true"></span>' : ''}
        <span class="phone-app-glyph app-${color}" aria-hidden="true">${icon}</span>
        <span class="phone-app-label" aria-hidden="true">${displayLabel}</span>
        ${count > 0 ? `<span class="phone-app-badge" aria-hidden="true">${Math.min(count, 99)}${count > 99 ? '+' : ''}</span>` : ''}
      </button>`;
  };
  const rows = visibleSections.map(({ apps }) => apps.map(renderApp));
  const tool = (attrs: string, name: string, label: string, color: string, path: string) =>
    `<button type="button" class="phone-app-icon phone-tool" ${attrs} aria-label="${name}">
      <span class="phone-app-glyph" style="--daylight-icon:${color}" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>
      </span>
      <span class="phone-app-label" aria-hidden="true">${label}</span>
    </button>`;
  if (!highlightAppId) {
    const tools = [
      tool('data-app="notices"', 'Notifikasi', 'Notif', '#c16960', 'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5z M10 20q2 2 4 0'),
      tool('data-overview aria-expanded="false"', 'Ringkasan kos dan aksi cepat', 'Kos', '#528f73', 'M4 21V4h12v17M16 10h4v11M2 21h20M8 8h1m3 0h1M8 12h1m3 0h1M9 21v-5h3v5'),
      tool('data-find-app aria-expanded="false"', 'Cari aplikasi dan atur favorit', 'Cari', '#568891', 'M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0M15 15l6 6'),
      tool('id="btn-open-phone-guide"', 'Ulangi Panduan HP', 'Tur', '#ca9039', 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17h.01'),
      tool('id="hp-settings"', 'Setelan (Pengaturan)', 'Atur', '#9576a0', 'M4 6h4m4 0h8M4 12h9m4 0h3M4 18h2m4 0h10M10 4v4m5 2v4m-7 2v4'),
    ];
    const last = rows[rows.length - 1];
    last.push(...tools.splice(0, 4 - last.length));
    rows.push(tools);
  }
  return rows.map(row => `<div class="phone-app-grid hp-four">${row.join('')}</div>`).join('');
}
