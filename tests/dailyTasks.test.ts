import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  buildRecentTaskHistory,
  computeDailyTaskSummary,
  countPendingDailyTasks,
  DAILY_TASKS_ALL_DONE_TOAST,
  isDailyTaskId,
  markDailyTasksCelebrated,
  shouldCelebrateDailyTasks,
} from '../src/game/core/dailyTaskList.ts';
import { recordDailyReportSnapshot } from '../src/game/core/weeklyReport.ts';
import { renderTasksTab } from '../src/ui/phone/tasksTab.ts';
import { renderHomeTab } from '../src/ui/phone/homeTab.ts';

function withChores(overrides: Partial<NonNullable<GameState['dailyChores']>>): GameState {
  const st = createInitialState();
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
  return st;
}

test('daftar tugas harian berisi 4 kegiatan dengan progres dari dailyChores', () => {
  const fresh = computeDailyTaskSummary(createInitialState());
  assert.deepEqual(
    fresh.tasks.map((t) => t.id),
    ['sweep', 'water', 'coffee', 'package']
  );
  assert.equal(fresh.total, 4);
  assert.equal(fresh.doneCount, 0);
  assert.equal(fresh.percent, 0);
  assert.equal(fresh.tasks.every((t) => !t.done), true);

  const st = withChores({ sweptMorning: true, coffeeSoldCount: 1 });
  const half = computeDailyTaskSummary(st);
  assert.equal(half.doneCount, 2);
  assert.equal(half.percent, 50);
  assert.equal(half.tasks[0].done, true);
  assert.equal(half.tasks[1].done, false);
  assert.equal(half.tasks[2].done, true);
  assert.equal(half.tasks[3].done, false);
  assert.match(half.tasks[2].hint, /Kopi hangat sudah ditraktir/);

  const all = computeDailyTaskSummary(
    withChores({ sweptMorning: true, wateredAfternoon: true, coffeeSoldCount: 2, codDelivered: true })
  );
  assert.equal(all.doneCount, 4);
  assert.equal(all.percent, 100);
});

test('progres tugas otomatis ter-reset saat dailyChores milik hari sebelumnya', () => {
  const st = withChores({ sweptMorning: true, wateredAfternoon: true, coffeeSoldCount: 2, codDelivered: true });
  const before = computeDailyTaskSummary(st);
  assert.equal(before.doneCount, 4);
  st.day += 1;
  const next = computeDailyTaskSummary(st);
  assert.equal(next.doneCount, 0);
  assert.equal(next.percent, 0);
  assert.notEqual(next.key, before.key);
});

test('kunci ringkasan berubah saat progres tugas berubah', () => {
  const a = computeDailyTaskSummary(withChores({}));
  const b = computeDailyTaskSummary(withChores({ sweptMorning: true }));
  const c = computeDailyTaskSummary(withChores({ sweptMorning: true, coffeeSoldCount: 1 }));
  assert.notEqual(a.key, b.key);
  assert.notEqual(b.key, c.key);
  assert.equal(a.key, computeDailyTaskSummary(withChores({})).key);
  assert.equal(isDailyTaskId('sweep'), true);
  assert.equal(isDailyTaskId('other'), false);
});

test('layar Tugas menampilkan header hijau, persentase, progress bar, dan centang selesai', () => {
  const empty = renderTasksTab(createInitialState());
  assert.match(empty, /class="phone-app-header task-header"/);
  assert.match(empty, /Tugas Hari Ini/);
  assert.match(empty, /0%/);
  assert.match(empty, /task-progress-bar/);
  assert.equal((empty.match(/data-task="/g) || []).length, 4);
  assert.equal((empty.match(/class="task-row"/g) || []).length, 4);

  const html = renderTasksTab(withChores({ sweptMorning: true, coffeeSoldCount: 1 }));
  assert.match(html, /50%/);
  assert.match(html, /width:50%/);
  assert.equal((html.match(/class="task-row done"/g) || []).length, 2);
  assert.equal((html.match(/class="task-row"/g) || []).length, 2);
  assert.match(html, /class="task-row-check done"[^>]*>✓/);
  assert.match(html, /data-task="package"/);
});

function tugasButtonHtml(st: GameState): string {
  const html = renderHomeTab(st, { phoneTheme: 'daylight', showPhoneGuide: false });
  const at = html.indexOf('data-app="tugas"');
  assert.notEqual(at, -1);
  const btnStart = html.lastIndexOf('<button', at);
  const btnEnd = html.indexOf('</button>', at);
  return html.slice(btnStart, btnEnd);
}

test('sisa tugas harian dihitung 4 dikurangi yang selesai dan reset saat ganti hari', () => {
  assert.equal(countPendingDailyTasks(createInitialState()), 4);
  assert.equal(countPendingDailyTasks(withChores({ sweptMorning: true, coffeeSoldCount: 1 })), 2);
  assert.equal(
    countPendingDailyTasks(
      withChores({ sweptMorning: true, wateredAfternoon: true, coffeeSoldCount: 2, codDelivered: true })
    ),
    0
  );

  const st = withChores({ sweptMorning: true, wateredAfternoon: true, coffeeSoldCount: 2, codDelivered: true });
  st.day += 1;
  assert.equal(countPendingDailyTasks(st), 4);
});

test('badge sisa tugas tampil di ikon Tugas beranda dan hilang saat semua selesai', () => {
  const fresh = tugasButtonHtml(createInitialState());
  assert.match(fresh, /aria-label="Tugas \(4\)"/);
  assert.match(fresh, /class="phone-app-badge" aria-hidden="true">4<\/span>/);

  const half = tugasButtonHtml(withChores({ sweptMorning: true, coffeeSoldCount: 1 }));
  assert.match(half, /aria-label="Tugas \(2\)"/);
  assert.match(half, /class="phone-app-badge" aria-hidden="true">2<\/span>/);

  const done = tugasButtonHtml(
    withChores({ sweptMorning: true, wateredAfternoon: true, coffeeSoldCount: 2, codDelivered: true })
  );
  assert.match(done, /aria-label="Tugas"/);
  assert.equal(done.includes('phone-app-badge'), false);

  const st = withChores({ sweptMorning: true, coffeeSoldCount: 1 });
  st.day += 1;
  const nextDay = tugasButtonHtml(st);
  assert.match(nextDay, /aria-label="Tugas \(4\)"/);
  assert.match(nextDay, /class="phone-app-badge" aria-hidden="true">4<\/span>/);
});

test('perayaan semua tugas tuntas hanya sekali per hari dan siap lagi besok', () => {
  assert.equal(DAILY_TASKS_ALL_DONE_TOAST, '🎉 Semua Tugas Harian Tuntas!');
  assert.equal(shouldCelebrateDailyTasks(createInitialState()), false);
  assert.equal(
    shouldCelebrateDailyTasks(withChores({ sweptMorning: true, wateredAfternoon: true, coffeeSoldCount: 1 })),
    false
  );

  const st = withChores({
    sweptMorning: true,
    wateredAfternoon: true,
    coffeeSoldCount: 1,
    codDelivered: true,
  });
  assert.equal(shouldCelebrateDailyTasks(st), true);
  markDailyTasksCelebrated(st);
  assert.equal(st.dailyChores?.celebratedAllDone, true);
  assert.equal(shouldCelebrateDailyTasks(st), false);

  // Muat ulang save di hari yang sama: flag ikut tersimpan → tidak merayakan lagi.
  const loaded = JSON.parse(JSON.stringify(st)) as GameState;
  assert.equal(shouldCelebrateDailyTasks(loaded), false);

  // Ganti hari: flag lama tidak berlaku, siap merayakan lagi saat tugas baru rampung.
  loaded.day += 1;
  assert.equal(shouldCelebrateDailyTasks(loaded), false);
  const nextChores: NonNullable<GameState['dailyChores']> = {
    day: loaded.day,
    sweptMorning: true,
    wateredAfternoon: true,
    codDelivered: true,
    coffeeSoldCount: 1,
    coffeeTenantIds: [],
    galonRefilled: false,
    celebratedAllDone: false,
  };
  loaded.dailyChores = nextChores;
  assert.equal(shouldCelebrateDailyTasks(loaded), true);
  nextChores.celebratedAllDone = true;
  assert.equal(shouldCelebrateDailyTasks(loaded), false);

  // Chores lama (hari sebelumnya) yang belum dibersihkan tidak memicu perayaan.
  const stale = withChores({
    sweptMorning: true,
    wateredAfternoon: true,
    coffeeSoldCount: 1,
    codDelivered: true,
  });
  stale.day += 1;
  assert.equal(shouldCelebrateDailyTasks(stale), false);
});

function taskHistoryCell(html: string, day: number): string {
  const at = html.indexOf(`data-task-history-day="${day}"`);
  assert.notEqual(at, -1);
  const cellStart = html.lastIndexOf('<div', at);
  const cellEnd = html.indexOf('</div>', at);
  return html.slice(cellStart, cellEnd);
}

test('strip riwayat tugas berisi 7 hari terakhir dengan hari ini paling terang', () => {
  const fresh = createInitialState();
  const freshDays = buildRecentTaskHistory(fresh);
  assert.equal(freshDays.length, 7);
  assert.equal(freshDays[6].day, fresh.day);
  assert.equal(freshDays[6].isToday, true);
  assert.equal(freshDays[6].done, 0);
  assert.equal(freshDays[0].hasData, false);
  assert.equal(freshDays.every((d, i) => d.day === fresh.day - 6 + i), true);

  const st = createInitialState();
  st.day = 9;
  st.dailyReportHistory = [
    { day: 8, tasksDone: 2, complaintsTotal: 0, rating: st.rating },
    { day: 3, tasksDone: 4, complaintsTotal: 0, rating: st.rating },
  ];
  st.dailyChores = {
    day: st.day,
    sweptMorning: true,
    wateredAfternoon: false,
    codDelivered: false,
    coffeeSoldCount: 1,
    coffeeTenantIds: [],
    galonRefilled: false,
  };
  const days = buildRecentTaskHistory(st);
  assert.equal(days.length, 7);
  assert.deepEqual(
    days.map((d) => d.day),
    [3, 4, 5, 6, 7, 8, 9]
  );
  assert.equal(days[0].done, 4);
  assert.equal(days[0].total, 4);
  assert.equal(days[5].done, 2);
  assert.equal(days[6].isToday, true);
  assert.equal(days[6].done, 2);
  assert.equal(days[6].total, 4);
  assert.equal(days[1].hasData, false);
  assert.equal(days[1].done, 0);

  // Tidak mengubah progres tugas hari ini maupun riwayat yang tersimpan.
  assert.equal(computeDailyTaskSummary(st).doneCount, 2);
  assert.equal(st.dailyReportHistory.length, 2);

  const html = renderTasksTab(st);
  assert.match(html, /class="task-history"/);
  assert.match(html, /Riwayat 7 Hari/);
  assert.equal((html.match(/data-task-history-day="/g) || []).length, 7);
  assert.equal((html.match(/task-history-day today/g) || []).length, 1);
  const todayCell = taskHistoryCell(html, 9);
  assert.match(todayCell, /class="task-history-day today"/);
  assert.match(todayCell, /task-history-count">2\/4</);
  assert.match(todayCell, /task-history-label">Hari ini</);
  assert.match(todayCell, /aria-label="Hari ini: 2\/4 tugas selesai"/);
  const oldCell = taskHistoryCell(html, 8);
  assert.match(oldCell, /class="task-history-day"/);
  assert.equal(oldCell.includes(' today'), false);
  assert.match(oldCell, /task-history-count">2\/4</);
  assert.match(oldCell, /task-history-label">Hari 8</);
  const fullCell = taskHistoryCell(html, 3);
  assert.match(fullCell, /task-history-count">4\/4</);
});

test('riwayat tugas tercatat otomatis saat ganti hari dan ikut tersimpan di save', () => {
  const st = withChores({
    sweptMorning: true,
    wateredAfternoon: true,
    coffeeSoldCount: 1,
    codDelivered: true,
  });
  st.day = 4;
  st.dailyChores!.day = 4;
  recordDailyReportSnapshot(st);
  st.day = 5;

  const days = buildRecentTaskHistory(st);
  const yesterday = days[days.length - 2];
  const today = days[days.length - 1];
  assert.equal(yesterday.day, 4);
  assert.equal(yesterday.done, 4);
  assert.equal(yesterday.hasData, true);
  assert.equal(today.day, 5);
  assert.equal(today.isToday, true);
  assert.equal(today.done, 0, 'hari baru mulai dari 0 tanpa mengubah progres lama');

  const reloaded = JSON.parse(JSON.stringify(st)) as GameState;
  const reloadedDays = buildRecentTaskHistory(reloaded);
  assert.equal(reloadedDays[reloadedDays.length - 2].done, 4);
  assert.equal(reloadedDays[reloadedDays.length - 2].hasData, true);
  const html = renderTasksTab(reloaded);
  const oldCell = taskHistoryCell(html, 4);
  assert.match(oldCell, /task-history-count">4\/4</);
});
