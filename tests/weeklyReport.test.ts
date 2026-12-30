import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  buildWeeklyReport,
  recordDailyReportSnapshot,
  REPORT_HISTORY_MAX,
  weekIndexOfDay,
} from '../src/game/core/weeklyReport.ts';
import { renderReportTab } from '../src/ui/phone/reportTab.ts';

function setChores(st: GameState, overrides: Partial<NonNullable<GameState['dailyChores']>>): void {
  st.dailyChores = {
    day: st.day,
    sweptMorning: false,
    wateredAfternoon: false,
    codDelivered: false,
    coffeeSoldCount: 0,
    coffeeTenantIds: [],
    galonRefilled: false,
    ...overrides,
  };
}

test('minggu laporan 7 hari mulai Hari 1 dan panah minggu dibatasi ke minggu ini', () => {
  assert.equal(weekIndexOfDay(1), 0);
  assert.equal(weekIndexOfDay(7), 0);
  assert.equal(weekIndexOfDay(8), 1);
  assert.equal(weekIndexOfDay(15), 2);

  const st = createInitialState();
  st.day = 15;
  const cur = buildWeeklyReport(st, 0);
  assert.equal(cur.weekIndex, 2);
  assert.equal(cur.weekNumber, 3);
  assert.equal(cur.startDay, 15);
  assert.equal(cur.endDay, 21);
  assert.equal(cur.isCurrentWeek, true);
  assert.equal(cur.canGoPrev, true);
  assert.equal(cur.canGoNext, false);
  assert.equal(cur.days.length, 1, 'minggu ini hanya sampai hari ini');

  const prev = buildWeeklyReport(st, -1);
  assert.equal(prev.weekNumber, 2);
  assert.equal(prev.startDay, 8);
  assert.equal(prev.endDay, 14);
  assert.equal(prev.canGoPrev, true);
  assert.equal(prev.canGoNext, true);
  assert.equal(prev.days.length, 7);

  const oldest = buildWeeklyReport(st, -9);
  assert.equal(oldest.weekNumber, 1);
  assert.equal(oldest.startDay, 1);
  assert.equal(oldest.canGoPrev, false);
  assert.equal(oldest.canGoNext, true);
});

test('ringkasan mingguan menjumlah pemasukan, pengeluaran, tugas, keluhan, & perubahan rating', () => {
  const st = createInitialState();
  st.day = 9;
  st.rating = 4.25;
  st.story = {
    ...(st.story ?? {
      prologueSeen: false,
      claimedChapters: [],
      completedSideStories: [],
      complaintsResolvedCount: 0,
      rentsCollectedCount: 0,
    }),
    complaintsResolvedCount: 5,
  };
  setChores(st, { sweptMorning: true, wateredAfternoon: true });
  st.dailyReportHistory = [
    { day: 7, tasksDone: 4, complaintsTotal: 2, rating: 4.0 },
    { day: 8, tasksDone: 2, complaintsTotal: 3, rating: 4.1 },
  ];
  st.bankHistory = [
    { id: 'd7', day: 7, title: 'Sewa Kamar 101', amount: 500_000, category: 'sewa' },
    { id: 'd8a', day: 8, title: 'Sewa Kamar 101', amount: 500_000, category: 'sewa' },
    { id: 'd8b', day: 8, title: 'Beli Furnitur', amount: -120_000, category: 'belanja' },
    { id: 'd9', day: 9, title: 'Bayar Listrik', amount: -50_000, category: 'lainnya' },
  ];

  const report = buildWeeklyReport(st, 0);
  assert.equal(report.startDay, 8);
  assert.equal(report.days.length, 2);
  assert.equal(report.incomeTotal, 500_000);
  assert.equal(report.expenseTotal, 170_000);
  assert.equal(report.tasksDoneTotal, 4);
  assert.equal(report.complaintsResolvedTotal, 3);
  assert.ok(Math.abs(report.ratingChange - 0.25) < 1e-9);
  assert.equal(report.hasData, true);

  const day8 = report.days[0];
  assert.equal(day8.day, 8);
  assert.equal(day8.income, 500_000);
  assert.equal(day8.expense, 120_000);
  assert.equal(day8.tasksDone, 2);
  assert.equal(day8.transactions.length, 2);
  const day9 = report.days[1];
  assert.equal(day9.tasksDone, 2);
  assert.equal(day9.expense, 50_000);
});

test('riwayat harian dicatat sekali per hari, dibatasi 56 hari, & reset minggu kosong', () => {
  const st = createInitialState();
  st.day = 3;
  setChores(st, { sweptMorning: true, codDelivered: true });
  recordDailyReportSnapshot(st);
  recordDailyReportSnapshot(st);
  assert.equal(st.dailyReportHistory?.length, 1);
  const snap = st.dailyReportHistory![0];
  assert.equal(snap.day, 3);
  assert.equal(snap.tasksDone, 2);
  assert.equal(snap.rating, st.rating);

  for (let d = 1; d <= 70; d++) {
    st.day = d;
    setChores(st, {});
    recordDailyReportSnapshot(st);
  }
  assert.equal(st.dailyReportHistory?.length, REPORT_HISTORY_MAX);
  assert.equal(st.dailyReportHistory!.every((s) => s.day >= 15), true);

  const fresh = createInitialState();
  const empty = buildWeeklyReport(fresh, 0);
  assert.equal(empty.hasData, false);
  assert.equal(empty.incomeTotal, 0);
  assert.equal(empty.expenseTotal, 0);
  assert.equal(empty.tasksDoneTotal, 0);
});

test('layar Laporan menampilkan header, ringkasan, baris hari, dan rincian transaksi', () => {
  const st = createInitialState();
  st.day = 3;
  setChores(st, { sweptMorning: true });
  st.bankHistory = [
    { id: 'a', day: 2, title: 'Sewa Kamar 101 (Budi)', amount: 500_000, category: 'sewa' },
    { id: 'b', day: 2, title: 'Beli Cat', amount: -50_000, category: 'belanja' },
    { id: 'c', day: 3, title: 'Bonus Kebersihan Pagi', amount: 2_500, category: 'lainnya' },
  ];
  st.dailyReportHistory = [{ day: 2, tasksDone: 1, complaintsTotal: 0, rating: st.rating }];

  const html = renderReportTab(st, { weekOffset: 0, selectedDay: 2 });
  assert.match(html, /class="phone-app-header report-header"/);
  assert.match(html, /Laporan Minggu Ini/);
  assert.match(html, /data-report-week="-1"/);
  assert.match(html, /data-report-week="1"/);
  assert.match(html, /Ringkasan 7 Hari/);
  assert.match(html, /Pemasukan/);
  assert.match(html, /\+Rp 500\.000/);
  assert.match(html, /−Rp 50\.000/);
  assert.equal((html.match(/data-report-day="/g) || []).length, 3);
  assert.match(html, /Sewa Kamar 101 \(Budi\)/);
  assert.match(html, /Beli Cat/);
  assert.match(html, /✓ 1\/4/);

  const detailLess = renderReportTab(st, { weekOffset: 0, selectedDay: 3 });
  assert.match(detailLess, /Bonus Kebersihan Pagi/);
  assert.match(detailLess, /✓ 1\/\d/);

  const emptyHtml = renderReportTab(createInitialState(), { weekOffset: 0, selectedDay: null });
  assert.match(emptyHtml, /Belum ada data laporan minggu ini\./);
  assert.ok(!emptyHtml.includes('data-report-day='));

  const prevWeek = renderReportTab({ ...st, day: 9 }, { weekOffset: -1, selectedDay: null });
  assert.match(prevWeek, /Laporan Minggu 1/);
  assert.match(prevWeek, /disabled aria-label="Minggu sebelumnya"/);
});

test('Laporan melintasi bulan, mengurutkan hari terbaru dan tidak membuat batang palsu untuk nominal nol', () => {
  const st = createInitialState();
  st.day = 31;
  st.bankHistory = [{ id: 'a', category: 'sewa', day: 31, amount: 125_000, title: 'Uji <sewa>' }];
  const html = renderReportTab(st, { weekOffset: 0, selectedDay: 31 });
  assert.match(html, /29 Jan–1 Feb/);
  assert.match(html, /data-report-day="31"[\s\S]*data-report-day="30"[\s\S]*data-report-day="29"/);
  assert.match(html, /Uji &lt;sewa&gt;/);
  assert.equal(html.match(/height:0%/g)?.length, 5);
  assert.equal(html.match(/height:100%/g)?.length, 1);
});
