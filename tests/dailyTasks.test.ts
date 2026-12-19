import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { computeDailyTaskSummary, isDailyTaskId } from '../src/game/core/dailyTaskList.ts';
import { renderTasksTab } from '../src/ui/phone/tasksTab.ts';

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
  assert.match(half.tasks[2].hint, /\(1\/3\)/);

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
