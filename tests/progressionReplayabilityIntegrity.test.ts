import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameState, TenantData } from '../src/types.ts';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { buildRecentTaskHistory, computeDailyTaskSummary } from '../src/game/core/dailyTaskList.ts';
import { getDailyTaskVariant } from '../src/game/core/dailyTaskVariety.ts';
import { buildWeeklyReport, recordDailyReportSnapshot } from '../src/game/core/weeklyReport.ts';
import { buildReturnSummary } from '../src/game/core/returnSummary.ts';
import { buildWeeklyChallengeState, ensureWeeklyChallengeState, evaluateWeeklyChallengeLateGame } from '../src/game/core/weeklyChallengeRules.ts';
import { renderTasksTab } from '../src/ui/phone/tasksTab.ts';
import { renderReportTab } from '../src/ui/phone/reportTab.ts';
import { renderRivalTab } from '../src/ui/phone/rivalTab.ts';
import { ensureStoryProgress } from '../src/story/story.ts';

function chores(st: GameState, patch: Partial<NonNullable<GameState['dailyChores']>> = {}): void {
  st.dailyChores = {
    day: st.day, sweptMorning: false, wateredAfternoon: false, codDelivered: false,
    coffeeSoldCount: 0, coffeeTenantIds: [], galonRefilled: false, ...patch,
  };
}

function historyHtml(st: GameState): string {
  return renderTasksTab(st).split('data-phone-section="history"')[1]?.split('</details>')[0] ?? '';
}

test('progression: buying facilities cannot change historical task denominators', () => {
  const st = createInitialState();
  st.day = 2;
  chores(st, { sweptMorning: true, wateredAfternoon: true });
  assert.equal(computeDailyTaskSummary(st).total, 3);
  recordDailyReportSnapshot(st);
  st.day = 3;
  st.hasPetCat = true;
  st.upgrades.dispenser_bersama = true;
  const past = buildRecentTaskHistory(st).find(d => d.day === 2);
  assert.equal(past?.total, 3);
  assert.equal(past?.done, 2);
  assert.equal(buildWeeklyReport(st).days.find(d => d.day === 2)?.tasksTotal, 3);
  assert.equal(computeDailyTaskSummary(st).total, 5);
});

test('progression: historic completion count survives lost facilities', () => {
  const st = createInitialState();
  st.day = 2;
  st.hasPetCat = true;
  st.petCatPettedDay = 2;
  st.upgrades.dispenser_bersama = true;
  chores(st, { sweptMorning: true, wateredAfternoon: true, codDelivered: true, galonRefilled: true });
  assert.equal(computeDailyTaskSummary(st).doneCount, 5);
  recordDailyReportSnapshot(st);
  st.day = 3;
  st.hasPetCat = false;
  st.upgrades.dispenser_bersama = false;
  const past = buildRecentTaskHistory(st).find(d => d.day === 2);
  assert.equal(past?.done, 5);
  assert.equal(past?.total, 5);
});

test('progression: historical task detail keeps yesterday variant and does not invent new tasks', () => {
  const st = createInitialState();
  st.day = 1;
  const title = getDailyTaskVariant('sweep', st.day).title;
  chores(st, { sweptMorning: true });
  recordDailyReportSnapshot(st);
  do { st.day++; } while (getDailyTaskVariant('sweep', st.day).title === title && st.day < 7);
  st.hasPetCat = true;
  st.upgrades.dispenser_bersama = true;
  const html = historyHtml(st);
  assert.ok(html.includes(title + ' ✓'), html);
  assert.ok(!html.includes('Main dengan Peliharaan'), html);
  assert.ok(!html.includes('Isi Galon Bersama'), html);
});

test('progression: new historical task details persist after real save migration', () => {
  const st = createInitialState();
  st.day = 2;
  st.hasPetCat = true;
  st.petCatPettedDay = 2;
  recordDailyReportSnapshot(st);
  st.day++;
  st.hasPetCat = false;
  const restored = migrateSave(JSON.stringify(st));
  assert.ok(restored);
  assert.ok(historyHtml(restored).includes('Main dengan Peliharaan ✓'));
  assert.equal(buildRecentTaskHistory(restored).find(d => d.day === 2)?.total, 4);
});

test('progression: legacy snapshot without detailed denominator retains completed count', () => {
  const st = createInitialState();
  st.day = 4;
  st.dailyReportHistory = [{ day: 3, tasksDone: 6, complaintsTotal: 0, rating: st.rating }];
  const past = buildRecentTaskHistory(st).find(d => d.day === 3);
  assert.equal(past?.done, 6);
  assert.equal(past?.total, 6);
  assert.equal(buildWeeklyReport(st).days.find(d => d.day === 3)?.tasksTotal, 6);
});

test('progression: weekly aggregate sums actual per-day task slots', () => {
  const st = createInitialState();
  chores(st, { sweptMorning: true });
  recordDailyReportSnapshot(st);
  st.day = 2;
  st.hasPetCat = true;
  st.upgrades.dispenser_bersama = true;
  chores(st, { sweptMorning: true });
  const report = buildWeeklyReport(st);
  assert.deepEqual(report.days.map(d => d.tasksTotal), [3, 5]);
  assert.match(renderReportTab(st, { weekOffset: 0, selectedDay: null }), /2\/8 tugas/);
});

test('progression: recorded zero-progress day is still visible in weekly report', () => {
  const st = createInitialState();
  recordDailyReportSnapshot(st);
  st.day = 2;
  assert.equal(buildWeeklyReport(st).hasData, true);
  assert.match(renderReportTab(st, { weekOffset: 0, selectedDay: null }), /data-report-day="1"/);
});

test('progression: late-game weekly title matches its scaled target', () => {
  const st = createInitialState();
  ensureStoryProgress(st).claimedChapters = Array.from({ length: 14 }, (_, i) => i + 1);
  const wc = buildWeeklyChallengeState(st);
  assert.equal(wc.target, 8);
  assert.match(wc.title, /8×/);
  st.weeklyChallenge = { ...wc, title: 'Juragan Rajin: Perbaiki / Bersihkan 4× minggu ini' };
  const html = renderTasksTab(st);
  assert.match(html, /Bersihkan 8× minggu ini/);
  const rival = renderRivalTab(st, { rivalTab: 'prestasi', rivalAchTab: 'all' });
  assert.match(rival, /Bersihkan 8× minggu ini/);
});

test('progression: weekly assessment compares same challenge kind during condition changes', () => {
  const st = createInitialState();
  const wc = ensureWeeklyChallengeState(st);
  st.rooms[0].tenant = { rentStatus: 'late', missedPayments: 1 } as TenantData;
  const audit = evaluateWeeklyChallengeLateGame(st);
  assert.equal(wc.kind, 'repair_or_clean');
  assert.equal(audit.expected.kind, wc.kind);
  assert.equal(audit.verdict, 'sesuai');
  assert.equal(st.weeklyChallenge, wc);
});

test('progression: expired weekly reward is not presented as currently claimable', () => {
  const st = createInitialState();
  const wc = ensureWeeklyChallengeState(st);
  wc.progress = wc.target;
  st.day = 8;
  assert.ok(!buildReturnSummary(st).items.some(i => i.id === 'weekly_claim_1'));
  assert.ok(!renderTasksTab(st).includes('id="phone-claim-weekly"'));
  assert.ok(!renderRivalTab(st, { rivalTab: 'prestasi', rivalAchTab: 'all' }).includes('id="phone-claim-weekly"'));
  assert.equal(st.weeklyChallenge, wc, 'read-only screen must not erase stored data');
});

test('progression: return summary after 14:00 selects watering rather than missed sweeping', () => {
  const st = createInitialState();
  st.timeOfDay = 17;
  const next = buildReturnSummary(st).items.find(i => i.id.startsWith('daily_'));
  assert.equal(next?.id, 'daily_1_water');
});

test('progression: available package takes precedence over a task not yet open', () => {
  const st = createInitialState();
  st.timeOfDay = 10;
  chores(st, { sweptMorning: true });
  st.rooms[0].tenant = { name: 'Budi', satisfaction: 72, rentStatus: 'paid', missedPayments: 0 } as TenantData;
  st.ojolOrder = { active:true, roomIndex:0, tenantName:'Budi', itemLabel:'Buku', pickedUp:false, orderType:'package' };
  const next = buildReturnSummary(st).items.find(i => i.id.startsWith('daily_'));
  assert.equal(next?.id, 'daily_1_package');
  assert.match(next?.detail ?? '', /Budi/);
});
