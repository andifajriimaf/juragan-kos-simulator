import { favoriteRecipe } from '../../game/core/homeRecipes.ts';
import { agendaIcon, agendaMenu, agendaSheet } from './agendaUi.ts';
import { escapeHtml } from '../html.ts';
import type { GameState } from '../../types.ts';
import { computeRoomRent, formatRp } from '../../data/data.ts';
import {
  computeRemainingCycleDue,
  getContractPeriodLabel,
  getContractPeriodShort,
} from '../../game/economy/rentContracts.ts';
import { getRoomBlock } from '../../game/economy/roomRent.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { DAYS_PER_SEASON, getSeasonForDay, type SeasonId } from '../../game/core/seasons.ts';
import { activities } from '../../story/festivalPlay.ts';
import { getSeasonalFestivalForDay } from '../../story/events.ts';
import { SEASONAL_FESTIVAL_DAY, SEASONAL_FESTIVALS } from '../../story/events.ts';
import { getBirthdaysForDate } from '../../story/socialLifeEvents.ts';
import { ensureStoryProgress } from '../../story/story.ts';

export const WEEKDAY_NAMES = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'] as const;
export const WEEKDAY_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

/** Tahun pertama kalender kos. Hari 1 = Senin, 1 Januari 2024 (sama seperti kalender asli). */
export const CALENDAR_START_YEAR = 2024;

export interface CalendarDateInfo {
  date: number;
  monthName: string;
  monthNum: number;
  /** Tahun kalender kos, naik sendiri setelah Desember. */
  year: number;
  dayName: string;
  dayShort: string;
  weekdayIndex: number;
}

/** Mengembalikan nama hari (Senin..Minggu) untuk tanggal 1..30 (tgl 1 = Senin, tgl 6 = Sabtu/Malam Minggu, tgl 7 = Minggu). */
export function getWeekdayForDate(dateInMonth: number): { dayName: string; dayShort: string; weekdayIndex: number } {
  const idx = ((dateInMonth - 1) % 7 + 7) % 7;
  return {
    dayName: WEEKDAY_NAMES[idx],
    dayShort: WEEKDAY_SHORT[idx],
    weekdayIndex: idx,
  };
}

/** Bulan kos = 30 hari; hari ke-1 setiap bulan jadi tanggal 1. */
export function getCalendarDate(day: number): CalendarDateInfo {
  const monthIdx = Math.floor((day - 1) / 30);
  const dateInMonth = ((day - 1) % 30) + 1;
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  const wd = getWeekdayForDate(dateInMonth);
  return {
    date: dateInMonth,
    monthName: months[monthIdx % 12],
    monthNum: monthIdx + 1,
    year: CALENDAR_START_YEAR + Math.floor(monthIdx / 12),
    dayName: wd.dayName,
    dayShort: wd.dayShort,
    weekdayIndex: wd.weekdayIndex,
  };
}

export interface CalendarEventInfo {
  title: string;
  desc: string;
  badge: string;
}

/** Event tetap kos pada tanggal tertentu (gajian, malam minggu, kerja bakti, inspeksi RT). */
export function getCalendarEventsForDate(dateNum: number): CalendarEventInfo[] {
  const events: CalendarEventInfo[] = [];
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

export interface CalendarTabResult {
  html: string;
  /** Tanggal yang sedang dipilih; tetap dipakai saat layar dirender ulang. */
  selectedCalDate: number;
}

/** HTML layar Kalender: grid 30 tanggal + kartu detail tanggal terpilih. */
export function renderCalendarTab(st: GameState, selectedCalDate: number | null): CalendarTabResult {
  const cal = getCalendarDate(st.day);
  if (selectedCalDate === null || selectedCalDate < 1 || selectedCalDate > 30) {
    selectedCalDate = cal.date;
  }
  const selDate = selectedCalDate;

  // Kalender hanya menampilkan bulan berjalan (30 hari). Tagihan yang jatuh tempo
  // bulan depan (mis. kontrak 3 bulan/30 hari) tidak ditandai di bulan ini dulu
  // supaya tidak terlihat seperti peringatan dini.
  const monthStartDay = Math.floor((Math.max(1, st.day) - 1) / 30) * 30 + 1;
  const monthEndDay = monthStartDay + 29;
  const lateLimit = ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays;
  const dueByDate = new Map<
    number,
    {
      roomIdx: number;
      roomId: number;
      name: string;
      rent: number;
      /** Sisa yang masih harus dibayar setelah cicilan yang sudah masuk. */
      remaining: number;
      partialPaid: number;
      periodShort: string;
      periodLabel: string;
      status: string;
      remain: number;
      lateDays: number;
      reminderSent: boolean;
      reminderTooEarly: boolean;
    }[]
  >();
  st.rooms.forEach((r, roomIdx) => {
    if (!r.tenant) return;
    const t = r.tenant;
    const billDay = t.nextBillDay ?? st.day;
    const overdue = t.rentStatus === 'due' || t.rentStatus === 'late';
    let d: number;
    if (billDay < monthStartDay) {
      // Tunggakan dari bulan lalu tetap tampil di tanggal hari ini agar tidak hilang.
      if (!overdue) return;
      d = cal.date;
    } else if (billDay > monthEndDay) {
      return;
    } else {
      d = billDay - monthStartDay + 1;
    }
    const rent = t.agreedRent || computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme, getRoomBlock(r));
    const partialPaid = Math.max(0, t.partialRentPaid ?? 0);
    const remain = billDay - st.day;
    const reminderSent = t.rentStatus === 'paid' && t.lastScheduleReminderBillDay === billDay;
    const reminderTooEarly = t.rentStatus === 'paid' && remain > 2;
    const arr = dueByDate.get(d) || [];
    arr.push({
      roomIdx,
      roomId: r.id,
      name: t.name,
      rent,
      remaining: computeRemainingCycleDue(rent, partialPaid),
      partialPaid,
      periodShort: getContractPeriodShort(t.contractType),
      periodLabel: getContractPeriodLabel(t.contractType),
      status: t.rentStatus,
      remain,
      lateDays: Math.max(1, t.missedPayments ?? 1),
      reminderSent,
      reminderTooEarly,
    });
    dueByDate.set(d, arr);
  });

  // Grid 7 kolom (Senin–Minggu) supaya judul hari sejajar dengan tanggalnya.
  // Bulan kos 30 hari; sel kosong di awal/akhir hanya penjaga baris agar tetap rapi.
  const firstWeekday = getWeekdayForDate(1).weekdayIndex;
  const cellsArr: string[] = [];
  for (let i = 0; i < firstWeekday; i++) {
    cellsArr.push('<span class="cal-cell cal-cell-empty" aria-hidden="true"></span>');
  }
  for (let d = 1; d <= 30; d++) {
    const isToday = d === cal.date;
    const isSelected = d === selDate;
    const dueRooms = dueByDate.get(d);
    const dayEvents = getCalendarEventsForDate(d);
    const dayBirthdays = getBirthdaysForDate(st, d);
    const hasDue = Boolean(dueRooms && dueRooms.length > 0);
    const hasEvent = dayEvents.length > 0 || dayBirthdays.length > 0;
    const weekday = getWeekdayForDate(d);
    const isSunday = weekday.weekdayIndex === 6;
    const eventTitle = dayBirthdays.length > 0 ? `🎂 Ultah ${dayBirthdays[0].name}` : dayEvents[0]?.title ?? '';
    cellsArr.push(`
        <button type="button" class="cal-cell ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''} ${hasDue ? 'has-due' : ''} ${hasEvent ? 'has-event' : ''} ${isSunday ? 'is-sunday' : ''}" aria-pressed="${isSelected}" data-cal-date="${d}" aria-label="${weekday.dayName}, ${d} ${cal.monthName} ${cal.year}" ${isToday ? 'aria-current="date"' : ''}>
          <span class="cal-cell-day" aria-hidden="true">${weekday.dayShort}</span>
          <span class="cal-num">${d}</span>
          <span class="cal-markers">
            ${hasDue ? `<span class="cal-mark-due" title="${dueRooms?.length} tagihan sewa"></span>` : ''}
            ${hasEvent ? `<span class="cal-mark-event" title="${escapeHtml(eventTitle)}"></span>` : ''}
          </span>
        </button>
      `);
  }
  const tailBlanks = (7 - ((firstWeekday + 30) % 7)) % 7;
  for (let i = 0; i < tailBlanks; i++) {
    cellsArr.push('<span class="cal-cell cal-cell-empty" aria-hidden="true"></span>');
  }
  const cells = cellsArr.join('');
  const weekdaysHtml = WEEKDAY_SHORT.map(
    (label, idx) => `<span class="cal-weekday ${idx === 6 ? 'is-sunday' : ''}">${label}</span>`
  ).join('');
  const selWeekday = getWeekdayForDate(selDate);

  // Selected date detail card
  const selDue = dueByDate.get(selDate) || [];
  const selEvents = getCalendarEventsForDate(selDate);
  const selBirthdays = getBirthdaysForDate(st, selDate);
  let selBodyHtml = '';
  if (selBirthdays.length > 0) {
    selBodyHtml += selBirthdays
      .map((b) => {
        const tenant = b.roomId === undefined ? null : st.rooms.find(r => r.id === b.roomId)?.tenant;
        const dish = tenant && favoriteRecipe(tenant);
        const meal = dish ? `<div class="cal-detail-desc">${dish.icon} Favorit · <b>${dish.name}</b> · Bagikan dari dapur Rumah Juragan.</div>` : '';
        return `
          <div class="cal-detail-item event">
            <div class="cal-detail-top">
              <strong>🎂 Ulang Tahun ${escapeHtml(b.name)} (${b.role})</strong>
              <span class="cal-pill event">Ultah 2× ♥</span>
            </div>
            <div class="cal-detail-desc">Bingkisan saat ultah memberi 2× kedekatan dan kenangan di Album RT 04.</div>
            ${meal}
          </div>
        `;
      })
      .join('');
  }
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
              <strong>Tagihan Kamar ${item.roomId} · ${escapeHtml(item.name)}</strong>
              <span class="cal-pill due">${formatRp(item.remaining)}/${item.periodShort}</span>
            </div>
            ${
              item.partialPaid > 0
                ? `<div class="cal-detail-desc">Sisa ${formatRp(item.remaining)} dari ${formatRp(item.rent)} · cicilan ${formatRp(item.partialPaid)} sudah masuk.</div>`
                : ''
            }
            <div class="cal-detail-foot">
              <span>${
                item.status === 'late'
                  ? `Nunggak ${Math.min(item.lateDays, lateLimit)}/${lateLimit} hari`
                  : item.status === 'due' || item.remain <= 0
                    ? 'Jatuh tempo hari ini'
                    : `Jatuh tempo ${item.remain} hari lagi`
              } · ${item.periodLabel}</span>
              <button type="button" class="cal-remind-btn" data-cal-remind="${item.roomIdx}"${
                item.reminderSent || item.reminderTooEarly
                  ? ' disabled style="background:#cbd5e1;color:#475569;cursor:not-allowed;"'
                  : ''
              }>${
                item.reminderSent
                  ? '✓ Terkirim'
                  : item.reminderTooEarly
                    ? '📅 Pengingat H-2'
                    : 'Ingatkan WA'
              }</button>
            </div>
          </div>
        `
      )
      .join('');
  }
  if (!selBodyHtml) {
    selBodyHtml = `<div class="cal-detail-empty">Tidak ada jadwal event atau tagihan sewa di tanggal ${selDate}.</div>`;
  }

  const dateTitle = `${selWeekday.dayName}, ${selDate} ${cal.monthName}`;
  const firstBill = selDue[0];
  const headline = selBirthdays.length ? 'Ultah ' + selBirthdays[0].name
    : selEvents[0]?.title ?? (firstBill ? 'Tagihan sewa' : 'Tidak ada agenda');
  const rentLabel = firstBill && (firstBill.status === 'late' ? 'Menunggak'
    : firstBill.remain <= 0 ? 'Jatuh tempo' : 'H-' + firstBill.remain);
  const subtitle = firstBill
    ? selDue.length > 1 ? `${selDue.length} tagihan sewa` : `Sewa ${firstBill.roomId} · ${rentLabel}`
    : selDate === cal.date ? 'Hari ini' : dateTitle;
  const todayButton = selDate === cal.date ? '' :
    `<button class="hp-card" type="button" data-cal-date="${cal.date}">Kembali ke hari ini</button>`;
  const help = agendaMenu('Kalender kos', 'info', `
    <p>Bulan kalender 30 hari · siklus sewa standar 10 hari (mingguan 5 hari · 3 bulan 30 hari).
    Titik hijau menandai acara dan titik oranye menandai sewa. Ketuk kartu tanggal untuk rinciannya.</p>
    ${todayButton}${renderRt04FestivalCalendarCard(st)}`);
  const day = agendaSheet(dateTitle, `
    <span class="agenda-card">
      <span class="agenda-tile water">${agendaIcon(selWeekday.weekdayIndex === 6 ? 'sweep' : 'cal')}</span>
      <span class="agenda-copy">${escapeHtml(headline)}<small>${subtitle}</small></span>
      ${agendaIcon('next')}
    </span>`, selBodyHtml + todayButton);
  const festival = getSeasonalFestivalForDay(st.day);
  const play = festival && activities[festival.festival.season];
  const stamped = festival && st.story?.festivalStamps?.[festival.festival.season] === festival.seasonCycleKey;
  const html = `
      <div class="phone-app-header cal-header" data-agenda>
        ${agendaIcon('cal')}
        <div class="agenda-copy">${cal.monthName} ${cal.year}<small>${selWeekday.dayName}, ${selDate}<span class="agenda-month-name"> ${cal.monthName}</span></small></div>
        ${help}
      </div>
      <div class="phone-scroll-body agenda-body">
        ${play ? `<button type="button" class="btn-success" style="width:100%;min-height:44px" data-festival-today>${play.stamp} ${stamped ? 'Main ulang' : 'Ikut festival'} · ${play.title}</button>` : ''}
        <div class="agenda-month">
          <div class="cal-weekdays">${weekdaysHtml}</div>
          <div class="cal-grid">${cells}</div>
          <div class="cal-legend">
            <span><i class="cal-mark-event"></i> Acara</span>
            <span><i class="cal-mark-due"></i> Sewa</span>
          </div>
        </div>
        ${day}
      </div>
    `;
  return { html, selectedCalDate: selDate };
}

const SEASON_ORDER: readonly SeasonId[] = ['spring', 'summer', 'autumn', 'winter'];
const SEASON_LABEL: Record<SeasonId, string> = {
  spring: '🌱 Pancaroba Kering',
  summer: '☀️ Kemarau',
  autumn: '🍃 Pancaroba Basah',
  winter: '🌧️ Hujan',
};

/** Ringkasan Kalender RT 04: musim aktif, hitung mundur Festival 4 Musim, & status keikutsertaan. */
export function renderRt04FestivalCalendarCard(st: GameState): string {
  const seasonMeta = getSeasonForDay(st.day);
  const daysToFest =
    seasonMeta.dayInSeason <= SEASONAL_FESTIVAL_DAY
      ? SEASONAL_FESTIVAL_DAY - seasonMeta.dayInSeason
      : DAYS_PER_SEASON - seasonMeta.dayInSeason + SEASONAL_FESTIVAL_DAY;
  const currentFest = SEASONAL_FESTIVALS[SEASON_ORDER[(SEASON_ORDER.indexOf(seasonMeta.id) + (seasonMeta.dayInSeason > SEASONAL_FESTIVAL_DAY ? 1 : 0)) % 4]];
  const sp = ensureStoryProgress(st);
  const seen = sp.seenSeasonalFestivals ?? [];
  const countdownText =
    daysToFest === 0
      ? `🎉 Hari ini! ${currentFest.title}`
      : `⏳ ${daysToFest} hari lagi → ${currentFest.title}`;

  const rows = SEASON_ORDER.map((sid) => {
    const fest = SEASONAL_FESTIVALS[sid];
    const participated = seen.some((k) => k.startsWith(`${sid}_`));
    const isNow = sid === seasonMeta.id;
    return `
      <div class="cal-detail-item ${isNow ? 'event' : ''}" style="padding:7px 8px;">
        <div class="cal-detail-top">
          <strong style="font-size:11.5px;">${SEASON_LABEL[sid]} · Hari ke-${SEASONAL_FESTIVAL_DAY}</strong>
          <span class="cal-pill ${participated ? 'event' : ''}" style="font-size:10px;">${participated ? 'Sudah Ikut ✓' : isNow ? 'Musim Ini' : 'Akan Datang'}</span>
        </div>
        <div class="cal-detail-desc" style="font-size:11px;">${fest.title}<br>${activities[sid].title} · ${sp.festivalStamps?.[sid] ? activities[sid].stamp + ' Cap terkumpul' : 'Belum ada cap'}</div>
      </div>`;
  }).join('');

  return `
    <div class="cal-detail-card" style="margin-top:8px;">
      <div class="cal-detail-head">
        <span>🗓️ Kalender RT 04 · Festival 4 Musim</span>
        <span class="cal-today-tag">${SEASON_LABEL[seasonMeta.id]} (${seasonMeta.dayInSeason}/${DAYS_PER_SEASON})</span>
      </div>
      <div class="cal-detail-desc" style="margin-bottom:6px;font-weight:700;color:#0f766e;">${countdownText}</div>
      ${rows}
    </div>`;
}
