// Layar Beranda HP Juragan: widget saldo/kamar, grid aplikasi dan panduan.

import { newApp } from './hubData.ts';
import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { computeBulkRoomMaintenanceSummary, getRoomBlock } from '../../game/economy/roomRent.ts';
import { getCommunityOrderProgress } from '../../game/sideZone/communityOrderRules.ts';
import { ACHIEVEMENTS } from '../../story/achievements.ts';
import { getCollectionBookSummary } from '../../story/collectionBook.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { escapeHtml } from '../html.ts';
import { getCalendarDate } from './calendarTab.ts';
import type { PhoneTheme } from './themeTab.ts';
import { renderQuickActionsCard } from './quickActionsCard.ts';
import { renderActionRecommendationsCard } from './actionRecommendationsCard.ts';

export interface PhoneGuideStep {
  appId: string;
  title: string;
  desc: string;
}

/** Urutan panduan interaktif per-menu HP (gaya spotlight seperti Panduan Awal). */
export const PHONE_GUIDE_STEPS: readonly PhoneGuideStep[] = [
  { appId: 'wa', title: 'WhatsApp', desc: 'Baca chat, kabar, permintaan, & keluhan dari anak kos maupun warga sekitar.' },
  { appId: 'calendar', title: 'Kalender', desc: 'Lihat jadwal event RT, musim, & tanggal jatuh tempo sewa (tiap tanggal bisa diklik).' },
  { appId: 'billing', title: 'Tagihan', desc: 'Cek penghuni yang jatuh tempo sewa & kirim pengingat WA sekali ketuk.' },
  { appId: 'rooms', title: 'Kamar Kos', desc: 'Pantau status kamar, penghuni, fasilitas terpasang, & kondisi kebersihan tiap kamar.' },
  { appId: 'peta', title: 'Peta Kos', desc: 'Lihat denah area kos, posisi pemain, kamar, dan lokasi penting di sekitar kos.' },
  { appId: 'bank', title: 'm-Banking', desc: 'Cek saldo, sub-menu Ringkasan & Keuangan (grafik arus kas bulanan), Pinjaman, serta Mutasi.' },
  { appId: 'laporan', title: 'Laporan', desc: 'Pantau ringkasan performa mingguan, pemasukan, pengeluaran, dan perkembangan rating kos.' },
  { appId: 'shop', title: 'Toko Online', desc: 'Beli kasur, AC, kipas, cat, perlengkapan kamar, hingga Peliharaan (Kucing / Anjing Pug).' },
  { appId: 'renovasi', title: 'Renovasi', desc: 'Upgrade kos bertahap: taman, kolam, Lantai 2, Blok B, Lift, hingga Laundry Kiloan.' },
  { appId: 'staf', title: 'Staf Kos', desc: 'Rekrut & kelola staf kebersihan/operasional supaya kos tetap terurus saat makin ramai.' },
  { appId: 'rival', title: 'Prestasi & Rival', desc: 'Pantau persaingan dengan Juragan Somad & klaim hadiah prestasi uang tunai.' },
  { appId: 'tugas', title: 'Tugas & Album', desc: 'Cek Agenda Harian, Pesanan Komunitas RT 04, Favorit NPC, & Buku Koleksi Album RT 04.' },
  { appId: 'cuaca', title: 'Cuaca & Jam', desc: 'Cek prakiraan enam jam sebelum keluar kos.' },
  { appId: 'usaha', title: 'Usaha Saya', desc: 'Pantau stok kios dan mesin laundry, lalu isi ulang deterjen.' },
  { appId: 'panduan', title: 'Panduan Juragan', desc: 'Buka petunjuk ini kapan saja untuk menemukan menu.' },
  { appId: 'theme', title: 'Tema HP', desc: 'Ganti tampilan layar beranda HP sesukamu (Daylight, Glass, atau Superapp).' },
];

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
  peta: { title: 'Tips Peta Kos', desc: 'Titik kuning menandakan posisimu sekarang—pakai denah untuk cek kamar & fasilitas sekitar.' },
  bank: { title: 'Tips m-Banking', desc: 'Cek arus kas, mutasi transaksi, dan opsi pinjaman modal darurat di sub-menu atas.' },
  laporan: { title: 'Tips Laporan', desc: 'Bandingkan pemasukan & pengeluaran mingguan untuk menjaga arus kas kos tetap sehat.' },
  cuaca: { title: 'Tips Cuaca & Jam', desc: 'Cek jam in-game, cuaca sekarang, perkiraan 6 jam ke depan, & jam terbit/terbenam matahari.' },
  shop: { title: 'Tips Toko Online', desc: 'Pilih target kamar di atas lalu beli kasur, kipas/AC, atau cat untuk menaikkan tarif sewa.' },
  renovasi: { title: 'Tips Renovasi', desc: 'Upgrade bertahap membuka Lantai 2, Blok B, hingga Laundry Kiloan untuk penghasilan ekstra.' },
  staf: { title: 'Tips Staf Kos', desc: 'Staf membantu menyapu dan menjaga operasional harian saat kamar makin penuh.' },
  rival: { title: 'Tips Prestasi & Rival', desc: 'Klaim hadiah prestasi uang tunai di sini sambil memantau progres melawan Kos Melati.' },
  tugas: { title: 'Tips Tugas Harian', desc: 'Ketuk tugas yang belum selesai untuk langsung diarahkan ke lokasinya.' },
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
  return `<div class="phone-ctx-tip" role="status">
    <div class="phone-ctx-tip-copy">
      <strong>${escapeHtml(tip.title)}:</strong> ${escapeHtml(tip.desc)}
    </div>
    <button type="button" class="phone-ctx-tip-btn" id="btn-dismiss-phone-tip" data-tip-app="${escapeHtml(tip.appId)}">Paham</button>
  </div>`;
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
  const tugasBadgeCount = (orderProg.canFulfill ? 1 : 0) + claimableAlbumCount;
  const cal = getCalendarDate(st.day);
  const occCount = st.rooms.filter((r) => !!r.tenant).length;
  const totalRooms = st.rooms.length;
  const weatherLabel = st.weather === 'rain' ? 'Hujan' : st.weather === 'snow' ? 'Salju' : 'Cerah';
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

  const ctx: HomeSectionCtx = { st, theme, cal, weatherLabel, kosTitle, occCount, totalRooms, unreadWa, dueCount, claimableAchCount, tugasBadgeCount, highlightAppId: activeStep?.appId ?? null, svgWa, svgCal, svgBill, svgBank, svgShop, svgTheme, svgRival };
  const heroHtml = renderHomeHero(ctx);
  const opsHtml = renderOperationalSummaryCard(st, dueCount, unreadWa);
  const apps = renderHomeApps(ctx);

  return `
      <div class="phone-home theme-${theme}${tourActive ? ' tour-active' : ''}">
        ${heroHtml}
        <div class="hp-tools"><button data-app="notices">🔔 Notifikasi</button><button id="hp-settings">⚙ Pengaturan</button></div>
        ${apps.primary}
        ${opsHtml}
        ${renderQuickActionsCard(st)}
        ${renderActionRecommendationsCard(st)}
        ${apps.more}
        ${guideHtml}
        <div class="phone-quick-note">
          <div class="phone-quick-text">
            <div class="phone-quick-title">Panduan HP</div>
            <div class="phone-quick-sub">Kenali fungsi tiap menu HP</div>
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

/** #10 Kartu Ringkasan Operasional Juragan: okupansi Blok A/B, tagihan, keluhan, & status Laundry + aksi cepat. */
export function renderOperationalSummaryCard(
  st: GameState,
  dueCount: number,
  unreadWa: number
): string {
  const blockARooms = st.rooms.filter((r) => getRoomBlock(r) === 'A');
  const blockBRooms = st.rooms.filter((r) => getRoomBlock(r) === 'B');
  const occA = blockARooms.filter((r) => Boolean(r.tenant)).length;
  const occB = blockBRooms.filter((r) => Boolean(r.tenant)).length;
  const complaintCount = st.rooms.filter(
    (r) => Boolean(r.tenant?.complaint && !r.tenant.complaint.resolved)
  ).length;
  const bulkMaint = computeBulkRoomMaintenanceSummary(st);

  const hasLaundry = st.sideBusiness === 'laundry' || Boolean(st.laundry);
  const laundryMachines = st.laundry?.machines ?? [];
  const laundryCustomers = st.laundry?.customers ?? [];
  const laundryDone = laundryMachines.filter((m) => m.status === 'done').length;
  const laundryQueue = laundryCustomers.length;
  const detergentStock = st.risk?.laundrySupplies ?? 0;

  const occText =
    blockBRooms.length > 0
      ? `Blok A ${occA}/${blockARooms.length} · Blok B ${occB}/${blockBRooms.length}`
      : `Blok A ${occA}/${blockARooms.length}`;

  const laundryLine = hasLaundry
    ? `<div class="phone-ops-mini-laundry">🧺 <b>${laundryDone} selesai</b> · <b>${laundryQueue} antre</b> · Deterjen <b>${detergentStock} pcs</b>${detergentStock < 8 ? ' ⚠️' : ''}</div>`
    : '';

  // Ikon aksi kecil (satu baris) supaya kartu tetap mini tapi pintasan ke aplikasi HP tetap ada.
  const quickBtns: string[] = [];
  if (dueCount > 0) {
    quickBtns.push(`<button type="button" class="phone-ops-mini-btn" data-app="billing" title="Tagihan (${dueCount})" aria-label="Buka Tagihan">💰</button>`);
  }
  if (complaintCount > 0 || unreadWa > 0) {
    quickBtns.push(`<button type="button" class="phone-ops-mini-btn" data-app="wa" title="WhatsApp (${complaintCount > 0 ? `${complaintCount} keluhan` : unreadWa})" aria-label="Buka WhatsApp">💬</button>`);
  }
  if (bulkMaint.totalItems > 0) {
    quickBtns.push(`<button type="button" class="phone-ops-mini-btn" data-app="rooms" title="Kamar perlu servis (${bulkMaint.totalItems})" aria-label="Buka Kamar Kos">🔧</button>`);
  }
  quickBtns.push(`<button type="button" class="phone-ops-mini-btn" data-app="tugas" title="Agenda & Album" aria-label="Buka Agenda & Album">📋</button>`);
  if (hasLaundry && detergentStock < 8) {
    quickBtns.push(`<button type="button" class="phone-ops-mini-btn" data-app="usaha" title="Restok Deterjen" aria-label="Buka Usaha Saya">🧴</button>`);
  }
  // Akses cepat m-Banking tetap ada di kartu ringkasan operasional.
  quickBtns.push(`<button type="button" class="phone-ops-mini-btn" data-app="bank" title="m-Banking" aria-label="Buka m-Banking">🏦</button>`);

  // Mini: satu strip ringkas saja supaya grid aplikasi di Beranda tidak terdorong ke bawah.
  return `
          <div class="phone-ops-card phone-ops-mini" data-ops-summary="1">
            <span class="phone-ops-mini-title">📊 Ringkasan Operasional</span>
            <span class="phone-ops-mini-pill">🏠 ${occText}</span>
            <span class="phone-ops-mini-pill ${dueCount > 0 ? 'warn' : 'ok'}" title="Tagihan jatuh tempo">💰 ${dueCount}</span>
            <span class="phone-ops-mini-pill ${complaintCount > 0 ? 'danger' : 'ok'}" title="Keluhan aktif">🔧 ${complaintCount}</span>
            ${bulkMaint.totalItems > 0 ? `<span class="phone-ops-mini-pill warn" title="Kamar perlu servis">🛠 ${bulkMaint.totalItems}</span>` : ''}
            ${unreadWa > 0 ? `<span class="phone-ops-mini-pill" title="Pesan WA belum dibaca">💬 ${unreadWa}</span>` : ''}
            ${quickBtns.join('')}
            ${laundryLine}
          </div>
        `;
}

function renderHomeApps(ctx: HomeSectionCtx): { primary: string; more: string } {
  const { st, unreadWa, dueCount, claimableAchCount, tugasBadgeCount, highlightAppId, svgWa, svgCal, svgBill, svgBank, svgShop, svgTheme, svgRival } = ctx;
  const svgRenov = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M7 18.5 18 8l11 10.5" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.5 16v13h15V16" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M15.5 29v-6.5h5V29M22.5 9.5h4v4" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const svgStaff = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><circle cx="15" cy="13" r="4.5" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><path d="M7.5 27.5c.8-4.2 3.8-6.5 7.5-6.5s6.7 2.3 7.5 6.5" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/><circle cx="24.5" cy="14.5" r="3.2" stroke="#fff" stroke-width="1.9"/><path d="M23.5 21.3c2.5.4 4.5 2.1 5.2 5.2" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/></svg>`;
  const svgRooms = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M6 16.5 18 7l12 9.5v12.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V16.5Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M14.5 31v-8.5h7V31" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
  const svgReport = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><rect x="7" y="5.5" width="22" height="25" rx="4" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><path d="M12 24v-4.5M17 24v-8M22 24v-5.5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M11.5 11.5h8" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`;
  const svgMap = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M6 10.5 13 8l10 3 7-2.5v17L23 28l-10-3-7 2.5v-17Z" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M13 8v17M23 11v17" stroke="#fff" stroke-width="1.8"/><path d="M18 5.5a4 4 0 0 0-4 4c0 3 4 6 4 6s4-3 4-6a4 4 0 0 0-4-4Z" fill="#fff"/><circle cx="18" cy="9.5" r="1.4" fill="#0f766e"/></svg>`;
  const svgTugas = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><rect x="7" y="6" width="22" height="24" rx="4" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><path d="M12 13.5l2 2 4-4M12 21.5l2 2 4-4M20.5 14h4M20.5 22h4" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const svgCuaca = `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M11.5 13.5V8.5a3 3 0 0 1 6 0v9" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="14.5" cy="21" r="3.6" fill="#fff" fill-opacity="0.85"/><path d="M23.5 17.2a4.8 4.8 0 0 1 4.6-3.4 5.2 5.2 0 0 1 5 3.9 3.6 3.6 0 0 1-.8 7.1h-9.7a3.8 3.8 0 0 1 .9-7.6Z" fill="#fff" fill-opacity="0.24" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M24 28.5l-1 2M28 28.5l-1 2M32 28.5l-1 2" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`;
  const apps = [
    { id: 'wa', color: 'wa', label: 'WhatsApp', short: 'WA', icon: svgWa, count: unreadWa },
    { id: 'calendar', color: 'cal', label: 'Kalender', icon: svgCal },
    { id: 'billing', color: 'bill', label: 'Tagihan', icon: svgBill, count: dueCount },
    { id: 'rooms', color: 'rooms', label: 'Kamar Kos', short: 'Kamar', icon: svgRooms },
    { id: 'tugas', color: 'report', label: 'Tugas & Album', short: 'Tugas', icon: svgTugas, count: tugasBadgeCount },
    { id: 'peta', color: 'map', label: 'Peta Kos', short: 'Peta', icon: svgMap },
    { id: 'bank', color: 'bank', label: 'm-Banking', short: 'Bank', icon: svgBank },
    { id: 'laporan', color: 'report', label: 'Laporan', short: 'Lapor', icon: svgReport },
    { id: 'cuaca', color: 'weather', label: 'Cuaca & Jam', short: 'Cuaca', icon: svgCuaca },
    { id: 'shop', color: 'shop', label: 'Toko Online', short: 'Toko', icon: svgShop },
    { id: 'renovasi', color: 'renov', label: 'Renovasi', short: 'Renov', icon: svgRenov },
    { id: 'staf', color: 'staff', label: 'Staf Kos', short: 'Staf', icon: svgStaff },
    { id: 'rival', color: 'rival', label: 'Prestasi & Rival', short: 'Prestasi', icon: svgRival, count: claimableAchCount },
    { id: 'usaha', color: 'shop', label: 'Usaha Saya', short: 'Usaha', icon: '🏪' },
    { id: 'panduan', color: 'map', label: 'Panduan Juragan', short: 'Panduan', icon: '📖' },
    { id: 'theme', color: 'theme', label: 'Tema HP', short: 'Tema HP', icon: svgTheme },
  ];
  // Ikon dikelompokkan per fungsi supaya beranda HP Juragan rapi & gampang dicari (UX-56).
  const sections: { title: string; ids: readonly string[] }[] = [
    { title: 'Operasional Harian', ids: ['wa', 'billing', 'rooms', 'tugas'] },
    { title: 'Kelola Kos', ids: ['bank', 'laporan', 'calendar', 'peta'] },
    { title: 'Usaha & Toko', ids: ['shop', 'renovasi', 'staf', 'usaha'] },
    { title: 'Lainnya', ids: ['rival', 'cuaca', 'panduan', 'theme'] },
  ];
  const renderApp = ({ id, color, label, short, icon, count = 0 }: (typeof apps)[number]) => {
    const name = escapeHtml(label);
    const isSpot = highlightAppId === id;
    return `
      <button type="button" class="phone-app-icon${isSpot ? ' tour-spotlight' : ''}" data-app="${id}" aria-label="${name}${newApp(st, id) ? ' baru' : ''}${count > 0 ? ` (${count})` : ''}">
        ${newApp(st, id) ? '<span class="hp-new">Baru</span>' : ''}
        <span class="phone-app-glyph app-${color}" aria-hidden="true">${icon}</span>
        <span class="phone-app-label" aria-hidden="true">${short ? `<span class="phone-app-label-full">${name}</span><span class="phone-app-label-short">${short}</span>` : name}</span>
        ${count > 0 ? `<span class="phone-app-badge" aria-hidden="true">${Math.min(count, 99)}${count > 99 ? '+' : ''}</span>` : ''}
      </button>`;
  };
  const used = new Set<string>();
  const groups = sections
    .map((sec) => {
      const items = sec.ids.flatMap(id => apps.filter(app => app.id === id));
      for (const item of items) used.add(item.id);
      if (items.length === 0) return '';
      return `<div class="phone-app-section">
        <div class="phone-app-section-title" aria-hidden="true">${escapeHtml(sec.title)}</div>
        <div class="phone-app-grid hp-four">${items.map((app) => renderApp(app)).join('')}</div>
      </div>`;
    });
  const rest = apps.filter((app) => !used.has(app.id));
  const restHtml =
    rest.length > 0
      ? `<div class="phone-app-section">
        <div class="phone-app-section-title" aria-hidden="true">Lainnya</div>
        <div class="phone-app-grid">${rest.map((app) => renderApp(app)).join('')}</div>
      </div>`
      : '';
  return { primary: groups[0] ?? '', more: groups.slice(1).join('') + restHtml };
}

