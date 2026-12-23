import { renderTodaySuggestion } from '../src/ui/phone/todaySuggestion.ts';
import { createRoom } from '../src/game/save/saveState.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState, TenantData } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { ensureStoryProgress, MAX_STORY_LEVEL, STORY_CHAPTERS } from '../src/story/story.ts';
import { claimEndgameGoal } from '../src/game/core/endgameGoals.ts';
import { GLOBAL_UPGRADES } from '../src/data/data.ts';
import { renderTasksTab } from '../src/ui/phone/tasksTab.ts';
import {
  buildPostTutorialObjectives,
  evaluateFirst30Minutes,
} from '../src/game/core/firstSessionAudit.ts';
import {
  evaluateDailyRepetition,
  evaluateLongTermConsequences,
  evaluateRentWaitingActivities,
} from '../src/game/core/playLoopAudit.ts';
import {
  CONTEXTUAL_EVENTS,
  evaluateContextualEvents,
  getContextualEventChance,
  pickContextualEvent,
} from '../src/game/core/contextualEvents.ts';
import {
  ensureWeeklyChallengeState,
  evaluateWeeklyChallengeDynamism,
  pickDynamicWeeklyChallengeDef,
  pickWeeklyChallengeDef,
} from '../src/game/core/weeklyChallengeRules.ts';
import {
  evaluateLateGameActivities,
  evaluateLevelUnlockPacing,
  evaluatePostMaxAchievements,
} from '../src/game/core/lateGameProgressAudit.ts';
import { evaluateIdleWait } from '../src/game/core/dailyTaskVariety.ts';
import { recordTenantDecision } from '../src/game/tenant/tenantLoyalty.ts';
import {
  renderGameplayProgressionCard,
  renderPostTutorialCard,
} from '../src/ui/phone/gameplayProgressionCard.ts';

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 'tenant_gameplay_1',
    name: 'Budi Santoso',
    archetype: 'karyawan',
    archetypeLabel: 'Karyawan',
    bio: 'Karyawan kantoran',
    wishSummary: 'Kamar nyaman',
    preferredFurniture: [],
    excuse: 'Lagi nunggu gajian',
    dailyBudget: 600_000,
    hasHijab: false,
    hasCap: false,
    needsAC: false,
    wifiSensitive: false,
    lateChance: 0.05,
    messiness: 0.1,
    satisfaction: 80,
    rentStatus: 'paid',
    missedPayments: 0,
    daysStayed: 3,
    nextBillDay: 11,
    agreedRent: 250_000,
    matchScore: 0,
    shirtColor: 0x3b82f6,
    pantsColor: 0x1e293b,
    hairColor: 0x1f2937,
    skinColor: 0xf1c27d,
    ...overrides,
  };
}

test('B-11: tonggak 30 menit pertama menunjukkan langkah berikutnya', () => {
  const st = createInitialState('normal');
  const fresh = evaluateFirst30Minutes(st);
  assert.equal(fresh.total, 7);
  assert.equal(fresh.doneCount, 0);
  assert.equal(fresh.next?.id, 'lamp');
  assert.equal(fresh.verdict, 'mulai');
  assert.match(fresh.advice, /lampu/i);
  assert.match(fresh.summary, /berikutnya/);

  // Hari 3 tanpa penghuni pertama → terdeteksi terlambat.
  const late = createInitialState('normal');
  late.day = 3;
  late.timeOfDay = 7.5;
  assert.equal(evaluateFirst30Minutes(late).verdict, 'terlambat');
  assert.match(evaluateFirst30Minutes(late).advice, /Penghuni pertama belum masuk/);

  // Selesaikan semua tonggak → selesai & 100%.
  const done = createInitialState('normal');
  for (const room of done.rooms) room.lampBroken = false;
  done.rooms[1].furniture.kipas = true;
  done.rooms[0].tenant = makeTenant();
  const sp = ensureStoryProgress(done);
  sp.waOpenedCount = 1;
  sp.dailyActivityCount = 1;
  sp.rentsCollectedCount = 1;
  sp.claimedChapters = [1];
  const full = evaluateFirst30Minutes(done);
  assert.equal(full.doneCount, 7);
  assert.equal(full.next, null);
  assert.equal(full.verdict, 'selesai');
  assert.equal(full.percent, 100);
  assert.equal(full.reachedMinute, 30);
  assert.match(full.advice, /tujuan setelah tutorial/i);
});

test('B-12: tujuan setelah tutorial jelas & fokus berpindah sesuai progres', () => {
  const fresh = createInitialState('normal');
  const hidden = buildPostTutorialObjectives(fresh);
  assert.equal(hidden.visible, false);
  assert.equal(hidden.primary, null);
  assert.match(hidden.advice, /Hari 1/);

  const st = createInitialState('normal');
  ensureStoryProgress(st).claimedChapters = [1];
  const obj = buildPostTutorialObjectives(st);
  assert.equal(obj.visible, true);
  assert.ok(obj.primary);
  assert.equal(obj.primary?.id, 'tenant2');
  assert.ok(obj.goals.length >= 5);
  assert.match(obj.headline, /Tujuan Setelah Tutorial/);
  assert.match(obj.summary, /Tujuan setelah tutorial/);
  assert.match(obj.advice, /Fokus dulu ke/);

  // Progres: 2 penghuni + Bab 2 + sewa + WA/keluhan selesai → fokus ke usaha pertama.
  st.rooms[0].tenant = makeTenant();
  st.rooms[1].tenant = makeTenant({ id: 'tenant_gameplay_2', name: 'Sari' });
  const sp = ensureStoryProgress(st);
  sp.claimedChapters = [1, 2];
  sp.rentsCollectedCount = 1;
  sp.waOpenedCount = 1;
  sp.complaintsResolvedCount = 1;
  const next = buildPostTutorialObjectives(st);
  assert.equal(next.primary?.id, 'first_business');

  // Buka Laundry → fokus pindah ke rating 3.2★.
  st.sideBusiness = 'laundry';
  const rating = buildPostTutorialObjectives(st);
  assert.equal(rating.primary?.id, 'rating32');
});

test('B-13: rutinitas harian monoton terdeteksi & saran fokus variasi', () => {
  const st = createInitialState('normal');
  st.day = 5;
  st.dailyReportHistory = [
    { day: 1, tasksDone: 4, complaintsTotal: 0, rating: st.rating },
    { day: 2, tasksDone: 4, complaintsTotal: 0, rating: st.rating },
    { day: 3, tasksDone: 4, complaintsTotal: 0, rating: st.rating },
    { day: 4, tasksDone: 4, complaintsTotal: 0, rating: st.rating },
  ];
  const mono = evaluateDailyRepetition(st);
  assert.equal(mono.fullDays, 4);
  assert.equal(mono.focusId, 'seimbang');
  assert.equal(mono.verdict, 'monoton');
  assert.match(mono.advice, /berulang/i);
  assert.ok(['seimbang', 'bersih', 'sosial'].includes(mono.suggestedFocus));
  assert.ok(mono.variantCount >= 1);

  // Ganti fokus harian → rutinitas tidak lagi monoton.
  st.dailyTaskFocus = { day: st.day, focusId: 'bersih' };
  const varied = evaluateDailyRepetition(st);
  assert.equal(varied.focusId, 'bersih');
  assert.equal(varied.verdict, 'bervariasi');

  // Tugas tambahan & otomasi ikut mengurangi repetisi.
  const assisted = createInitialState('normal');
  assisted.upgrades.dispenser_bersama = true;
  assisted.staffAutomation = { ujangAutoMaintain: true };
  const assist = evaluateDailyRepetition(assisted);
  assert.ok(assist.extraTaskCount >= 1);
  assert.ok(assist.automationOwned >= 1);
});

test('B-14: kejadian acak kontekstual mengikuti kondisi kos & kesulitan', () => {
  const fresh = createInitialState('normal');
  const audit = evaluateContextualEvents(fresh);
  assert.equal(audit.rows.length, CONTEXTUAL_EVENTS.length);
  assert.equal(audit.availableCount, 2);
  assert.equal(audit.rows.find((r) => r.id === 'warga_protes_sampah')?.available, true);
  assert.equal(audit.rows.find((r) => r.id === 'kamar_sepi')?.available, true);
  assert.equal(audit.rows.find((r) => r.id === 'warga_puji_bersih')?.available, false);
  assert.equal(audit.bestId, 'warga_protes_sampah');
  assert.match(audit.summary, /kejadian kontekstual aktif/);

  // Undian: roll 0 memilih kejadian pertama yang aktif; roll tinggi tidak memicu.
  assert.equal(pickContextualEvent(fresh, 0)?.id, 'warga_protes_sampah');
  assert.equal(pickContextualEvent(fresh, 0.999), null);
  // Tanpa event negatif → tidak ada kejadian negatif yang dipilih.
  assert.equal(pickContextualEvent(fresh, 0, false), null);

  // Kos bersih + penghuni puas → kejadian positif kontekstual aktif.
  const clean = createInitialState('normal');
  for (const spot of clean.trashSpots) spot.active = false;
  clean.rating = 3.5;
  clean.rooms[0].tenant = makeTenant({ satisfaction: 90 });
  const cleanAudit = evaluateContextualEvents(clean);
  assert.equal(cleanAudit.rows.find((r) => r.id === 'warga_puji_bersih')?.available, true);
  assert.equal(cleanAudit.rows.find((r) => r.id === 'penghuni_setia')?.available, true);
  assert.equal(cleanAudit.rows.find((r) => r.id === 'kamar_sepi')?.available, false);
  assert.equal(pickContextualEvent(clean, 0)?.id, 'warga_puji_bersih');

  // Peluang negatif mengikuti tingkat kesulitan.
  const protes = CONTEXTUAL_EVENTS.find((d) => d.id === 'warga_protes_sampah');
  assert.ok(protes);
  if (protes) {
    const santai = createInitialState('santai');
    const normal = createInitialState('normal');
    const ketat = createInitialState('ketat');
    assert.ok(getContextualEventChance(protes, ketat) > getContextualEventChance(protes, normal));
    assert.ok(getContextualEventChance(protes, normal) > getContextualEventChance(protes, santai));
    assert.equal(getContextualEventChance(protes, ketat), Math.min(0.95, 0.32 * 1.25));
  }
});

test('B-15: keputusan pemain diproyeksikan ke konsekuensi jangka panjang', () => {
  const fresh = createInitialState('normal');
  const before = evaluateLongTermConsequences(fresh);
  assert.equal(before.rows.length, 5);
  assert.equal(before.decisionsLogged, 0);
  assert.equal(before.atRiskTenants, 0);
  assert.equal(before.verdict, 'aman');

  const st = createInitialState('normal');
  st.rooms[0].tenant = makeTenant({
    satisfaction: 45,
    rentStatus: 'late',
    missedPayments: 5,
  });
  recordTenantDecision(st, st.rooms[0].id, st.rooms[0].tenant, 'usir');
  recordTenantDecision(st, st.rooms[0].id, st.rooms[0].tenant, 'tagih_penuh');
  const risky = evaluateLongTermConsequences(st);
  assert.equal(risky.decisionsLogged, 2);
  assert.equal(risky.negativeDecisions, 2);
  assert.equal(risky.positiveDecisions, 0);
  assert.ok(risky.atRiskTenants >= 1);
  assert.notEqual(risky.verdict, 'aman');
  assert.notEqual(risky.rows.find((r) => r.id === 'nunggak')?.status, 'aman');
  assert.match(risky.advice, /keluhan|tunggakan|loyalitas/i);
});

test('B-16: aktivitas menunggu pembayaran sewa & jenis tunggu baru di idle card', () => {
  const fresh = createInitialState('normal');
  const emptyWait = evaluateRentWaitingActivities(fresh);
  assert.equal(emptyWait.waitingCount, 0);
  assert.match(emptyWait.summary, /Belum ada pembayaran sewa yang ditunggu/);
  assert.match(emptyWait.advice, /Belum ada yang menunggak/);

  const st = createInitialState('normal');
  st.day = 5;
  st.timeOfDay = 10;
  st.rooms[0].tenant = makeTenant({
    rentStatus: 'late',
    missedPayments: 3,
    politePayDay: 7,
  });
  const wait = evaluateRentWaitingActivities(st);
  assert.equal(wait.waitingCount, 1);
  assert.equal(wait.waitingTenants[0]?.name, 'Budi Santoso');
  assert.equal(wait.waitingTenants[0]?.status, 'Menunggak');
  assert.equal(wait.waitingTenants[0]?.daysLeft, 2);
  assert.ok(wait.activities.some((a) => a.id === 'wa' && a.available));
  assert.ok(wait.availableCount > 0);
  assert.match(wait.summary, /Menunggu pembayaran 1 penghuni/);
  assert.match(wait.advice, /Sambil menunggu/);

  // Kartu waktu kosong mengenali status menunggu pembayaran sewa.
  const idle = evaluateIdleWait(st);
  assert.equal(idle.active, true);
  assert.equal(idle.kind, 'rent_payment');
  assert.match(idle.title, /Menunggu pembayaran sewa Budi Santoso/);
  assert.ok(Array.isArray(idle.suggestions));

  // Jatuh tempo besok juga terdeteksi.
  const due = createInitialState('normal');
  due.day = 10;
  due.rooms[0].tenant = makeTenant({ rentStatus: 'paid', nextBillDay: 11 });
  const dueWait = evaluateRentWaitingActivities(due);
  assert.equal(dueWait.waitingTenants[0]?.status, 'Jatuh tempo');
  assert.equal(dueWait.waitingTenants[0]?.daysLeft, 1);
});

test('B-17: kecepatan level & kesiapan pembukaan fitur dievaluasi', () => {
  const st = createInitialState('normal');
  const report = evaluateLevelUnlockPacing(st);
  assert.equal(report.level, 1);
  assert.equal(report.maxLevel, MAX_STORY_LEVEL);
  assert.equal(report.claimedChapters, 0);
  assert.equal(report.avgDaysPerLevel, 0);
  assert.equal(report.unlocks.length, 7);
  assert.equal(report.verdict, 'wajar');
  assert.equal(report.nextUnlock?.id, 'lantai_2');
  assert.equal(report.nextUnlock?.status, 'terkunci');
  assert.match(report.summary, new RegExp(`Level 1/${MAX_STORY_LEVEL}`));

  const paced = createInitialState('normal');
  paced.day = 10;
  ensureStoryProgress(paced).claimedChapters = [1, 2, 3, 4, 5];
  const pr = evaluateLevelUnlockPacing(paced);
  assert.equal(pr.level, 6);
  assert.equal(pr.claimedChapters, 5);
  assert.equal(pr.avgDaysPerLevel, 2);
  assert.equal(pr.remainingLevels, MAX_STORY_LEVEL - 5);
  assert.equal(pr.estimatedDaysToMax, 2 * (MAX_STORY_LEVEL - 5));
  assert.equal(pr.verdict, 'cepat');

  // Fitur yang sudah dibeli berstatus terbuka & bukan nextUnlock lagi.
  const opened = createInitialState('normal');
  opened.upgrades.lantai_2 = true;
  const op = evaluateLevelUnlockPacing(opened);
  assert.equal(op.unlocks.find((u) => u.id === 'lantai_2')?.status, 'terbuka');
  assert.notEqual(op.nextUnlock?.id, 'lantai_2');
});

test('B-18: tantangan mingguan dinamis mengikuti kondisi kos tanpa merusak rotasi', () => {
  const fresh = createInitialState('normal');
  const basePick = pickDynamicWeeklyChallengeDef(fresh);
  assert.equal(basePick.dynamic, false);
  assert.equal(basePick.def.kind, pickWeeklyChallengeDef(1).kind);
  const freshWc = ensureWeeklyChallengeState(fresh);
  assert.equal(freshWc.kind, 'repair_or_clean');
  assert.equal(freshWc.target, 4);
  assert.equal(freshWc.rewardMoney, 55_000);
  assert.equal(Boolean(freshWc.dynamic), false);

  // Penghuni menunggak → tantangan dinamis tagih sewa walau minggu 1.
  const dyn = createInitialState('normal');
  dyn.rooms[0].tenant = makeTenant({ rentStatus: 'late', missedPayments: 2 });
  const pick = pickDynamicWeeklyChallengeDef(dyn);
  assert.equal(pick.dynamic, true);
  assert.equal(pick.def.kind, 'collect_rent');
  assert.match(pick.reason, /menunggak/i);
  const wc = ensureWeeklyChallengeState(dyn);
  assert.equal(wc.kind, 'collect_rent');
  assert.equal(wc.dynamic, true);
  assert.match(wc.dynamicReason ?? '', /menunggak/i);
  assert.match(wc.title, /Tagih Sewa Tepat Waktu/);

  const report = evaluateWeeklyChallengeDynamism(dyn);
  assert.equal(report.verdict, 'dinamis');
  assert.equal(report.currentKind, 'collect_rent');
  assert.equal(report.suggestion.def.kind, 'collect_rent');
  assert.match(report.advice, /dinamis/i);

  // Dua penghuni kurang puas → tantangan perbaiki/bersihkan; laporan minta pembaruan.
  const pending = createInitialState('normal');
  pending.rooms[0].tenant = makeTenant({ satisfaction: 45 });
  pending.rooms[1].tenant = makeTenant({ id: 'tenant_gameplay_2', name: 'Sari', satisfaction: 50 });
  const pendReport = evaluateWeeklyChallengeDynamism(pending);
  assert.equal(pendReport.suggestion.def.kind, 'repair_or_clean');
  assert.equal(pendReport.suggestion.dynamic, true);
  assert.equal(pendReport.verdict, 'perlu_pembaruan');
  assert.match(pendReport.advice, /Kondisi kos berubah/);
});

test('B-19: aktivitas akhir dievaluasi setelah 12 kamar & Laundry terbuka', () => {
  const fresh = createInitialState('normal');
  const early = evaluateLateGameActivities(fresh);
  assert.equal(early.rows.length, 11);
  assert.equal(early.allRoomsOpen, false);
  assert.equal(early.allBusinessesOpen, false);
  assert.equal(early.unlockedCount, 0);
  assert.equal(early.verdict, 'sepi');
  assert.match(early.advice, /Selesaikan ekspansi kamar/);

  const late = createInitialState('normal');
  for (const up of GLOBAL_UPGRADES) late.upgrades[up.id] = true;
  late.sideBusiness = 'laundry';
  late.staffHired = true;
  late.day = 30;
  late.money = 2_000_000;
  late.accreditation = { tier: 4, lastInspectionDay: 28, lastScore: 95 };
  late.branchCount = 2;
  late.rooms = Array.from({ length: 12 }, (_, i) => ({
    ...late.rooms[0],
    id: 101 + i,
    tenant: null,
  }));
  ensureStoryProgress(late).claimedChapters = STORY_CHAPTERS.map((c) => c.id);
  late.weeklyChallenge = {
    week: 1,
    kind: 'repair_or_clean',
    title: 'Juragan Rajin',
    target: 4,
    progress: 1,
    rewardMoney: 55_000,
    rewardRating: 0.1,
    rewardLabel: 'Rp 55.000 + 0,10★',
    claimed: false,
  };
  const full = evaluateLateGameActivities(late);
  assert.equal(full.allRoomsOpen, true);
  assert.equal(full.allBusinessesOpen, true);
  assert.ok(full.unlockedCount >= 6);
  assert.equal(full.verdict, 'kaya');
  assert.equal(full.rows.find((r) => r.id === 'laundry')?.unlocked, true);
  assert.equal(full.rows.find((r) => r.id === 'legend_targets')?.unlocked, true);
  assert.match(full.advice, /Semua kamar & usaha sudah terbuka/);
});

test('B-20: target pencapaian jangka panjang baru setelah level maksimal', () => {
  const fresh = createInitialState('normal');
  const before = evaluatePostMaxAchievements(fresh);
  assert.equal(before.active, false);
  assert.equal(before.total, 0);
  assert.equal(before.nextId, null);
  assert.match(before.summary, /100 bab cerita/);

  const maxed = createInitialState('normal');
  ensureStoryProgress(maxed).claimedChapters = STORY_CHAPTERS.map((c) => c.id);
  const audit = evaluatePostMaxAchievements(maxed);
  assert.equal(audit.active, true);
  assert.ok(audit.total >= 10, 'target pasca level maksimal bertambah');
  for (const id of [
    'legend_income_500',
    'legend_tenants_100',
    'legend_reputation_100',
    'legend_accreditation_4',
    'legend_branch_2',
  ]) {
    assert.ok(audit.rows.some((r) => r.id === id), `target ${id} tersedia`);
  }
  assert.equal(audit.done, 0);
  assert.equal(audit.nextId, 'legend_income_150');
  assert.match(audit.advice, /Kejar target/);

  // Penuhi target baru & klaim salah satunya.
  maxed.totalEarned = 500_000_000;
  maxed.tenantsServed = 100;
  maxed.reputation = 100;
  maxed.accreditation = { tier: 4, lastInspectionDay: 28, lastScore: 95 };
  maxed.branchCount = 2;
  const ready = evaluatePostMaxAchievements(maxed);
  for (const id of [
    'legend_income_500',
    'legend_tenants_100',
    'legend_reputation_100',
    'legend_accreditation_4',
    'legend_branch_2',
  ]) {
    assert.equal(ready.rows.find((r) => r.id === id)?.done, true, `target ${id} selesai`);
  }
  const claim = claimEndgameGoal(maxed, 'legend_income_500');
  assert.equal(claim.ok, true);
  assert.equal(claim.goal?.id, 'legend_income_500');
  const afterClaim = evaluatePostMaxAchievements(maxed);
  assert.equal(afterClaim.rows.find((r) => r.id === 'legend_income_500')?.claimed, true);
  assert.ok(afterClaim.claimed >= 1);
  assert.notEqual(afterClaim.nextId, 'legend_income_500');
});

test('kartu tujuan setelah tutorial & evaluasi gameplay tampil di HP → Tugas', () => {
  const st = createInitialState('normal');
  const freshHtml = renderTasksTab(st);
  assert.equal(freshHtml.includes('gp-posttut-card'), false);
  assert.match(freshHtml, /Panduan perkembangan kos/);
  assert.match(freshHtml, /30 menit pertama/);
  assert.match(freshHtml, /Tujuan setelah tutorial/);
  assert.match(freshHtml, /Variasi aktivitas harian/);
  assert.match(freshHtml, /Kejadian acak kontekstual/);
  assert.match(freshHtml, /Konsekuensi jangka panjang/);
  assert.match(freshHtml, /Aktivitas menunggu pembayaran sewa/);
  assert.match(freshHtml, /Kecepatan level &amp; pembukaan fitur/);
  assert.match(freshHtml, /Tantangan mingguan dinamis/);
  assert.match(freshHtml, /Aktivitas setelah semua kamar &amp; usaha terbuka/);
  assert.match(freshHtml, /Target jangka panjang pasca level maksimal/);
  assert.ok(freshHtml.includes('🎮'));

  // Setelah Bab 1: kartu tujuan setelah tutorial tampil dengan penanda FOKUS.
  ensureStoryProgress(st).claimedChapters = [1];
  const tutorialCard = renderPostTutorialCard(st);
  assert.match(tutorialCard, /Tujuan Setelah Tutorial/);
  assert.match(tutorialCard, /FOKUS/);
  assert.match(renderGameplayProgressionCard(st), /Panduan perkembangan kos/);

  const html = renderTasksTab(st);
  assert.match(html, /gp-posttut-card/);
  assert.match(html, /Tujuan Setelah Tutorial/);
  assert.match(html, /FOKUS/);
});

test('Saran awal, rotasi saat kos penuh, dan tombol fokus sesuai kondisi', () => {
  const st = createInitialState('normal');
  assert.match(renderTodaySuggestion(st), /103/);
  st.rooms[2].lampBroken = false;
  st.rooms[0].lampBroken = true;
  assert.match(renderTodaySuggestion(st), /101/);
  st.rooms[0].lampBroken = false;
  ensureStoryProgress(st).claimedChapters = [1];
  st.day = 5;
  st.dailyReportHistory = [1, 2, 3, 4].map(day => ({ day, tasksDone: 4, complaintsTotal: 0, rating: 4 }));
  assert.match(renderTodaySuggestion(st), /data-task-focus="bersih"/);
  st.sideBusiness = 'laundry';
  for (let i = 0; i < 9; i++) st.rooms.push(createRoom(201 + i, 2, 'A', true, false));
  st.money = 2_000_000;
  const first = renderTodaySuggestion(st);
  assert.ok(first.length > 0);
  st.day++;
  assert.notEqual(renderTodaySuggestion(st), first);
  assert.doesNotMatch(renderTasksTab(st), /\(B-\d+\)/);
});
