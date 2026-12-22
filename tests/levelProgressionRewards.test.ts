import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { ensureStoryProgress, getActiveChapter, MAX_STORY_LEVEL, STORY_CHAPTERS } from '../src/story/story.ts';
import {
  auditChapterRewards,
  evaluateChapterEffort,
  recommendedChapterReward,
  requiredCostRp,
  REWARD_COST_COVER_PCT,
} from '../src/game/core/chapterDifficulty.ts';
import {
  getMissionLatch,
  isChapterReadyToClaim,
  isMissionDone,
  isMissionLatched,
  latchChapterMissions,
  summarizeChapterMissions,
} from '../src/game/core/missionProgress.ts';
import { computeLevelXpProgress, XP_RULE_SHORT } from '../src/game/core/levelProgress.ts';
import { findChapterBlockers } from '../src/game/core/missionBlockers.ts';
import {
  areAllChaptersClaimed,
  claimEndgameGoal,
  getEndgamePhase,
  getEndgamePlan,
  nextEndgameGoalLabel,
} from '../src/game/core/endgameGoals.ts';
import { GLOBAL_UPGRADES } from '../src/data/data.ts';

function chapter(id: number) {
  const ch = STORY_CHAPTERS[id - 1];
  assert.ok(ch, `bab ${id} harus ada`);
  return ch;
}

test('P4-16: penjelasan XP tersedia & XP = jumlah misi bab aktif', () => {
  const st = createInitialState('normal');
  const xp = computeLevelXpProgress(st);
  assert.equal(xp.level, 1);
  assert.equal(xp.xpMax, chapter(1).missions.length);
  assert.match(xp.explain, /misi bab ini tercapai/);
  assert.match(XP_RULE_SHORT, /bukan uang/);

  // XP tidak dipakai untuk belanja: uang tidak berubah saat XP dibaca.
  const moneyBefore = st.money;
  computeLevelXpProgress(st);
  assert.equal(st.money, moneyBefore);
});

test('P4-17: XP & centang tidak turun saat kondisi misi berubah setelah tercapai', () => {
  const st = createInitialState('normal');
  const ch = chapter(1);
  // Selesaikan 2 misi bab 1: sampah bersih & lampu tidak rusak.
  st.trashSpots = st.trashSpots.map((t) => ({ ...t, active: false }));
  st.rooms = st.rooms.map((r) => ({ ...r, lampBroken: false }));
  const before = computeLevelXpProgress(st);
  assert.equal(before.xp, 2);
  assert.equal(isMissionLatched(st, 'l1_trash'), true);
  assert.equal(getMissionLatch(st).includes('l1_lamp'), true);

  // Kondisi berubah lagi (sampah baru muncul & lampu rusak) — XP harus tetap 2.
  st.trashSpots = st.trashSpots.map((t, i) => (i === 0 ? { ...t, active: true } : t));
  st.rooms = st.rooms.map((r, i) => (i === 0 ? { ...r, lampBroken: true } : r));
  const after = computeLevelXpProgress(st);
  assert.equal(after.xp, 2, 'XP tidak boleh turun setelah misi pernah tercapai');
  assert.equal(after.latched, 2);
  assert.equal(isMissionDone(st, ch.missions[0]), true, 'misi yang pernah tercapai tetap dihitung selesai');
});

test('P4-17: bab bisa diklaim walau kondisi misi sudah berubah setelah tercapai', () => {
  const st = createInitialState('normal');
  // Semua misi bab 1 dipaksa tercapai.
  st.trashSpots = st.trashSpots.map((t) => ({ ...t, active: false }));
  st.rooms = st.rooms.map((r) => ({ ...r, lampBroken: false }));
  st.pulledWeedIds = ['a', 'b', 'c', 'd', 'e'];
  st.rooms[0].tenant = { name: 'Tamu', rentStatus: 'paid' } as never;
  // `l1_upgrade` minta minimal 2 furnitur: kasur bawaan + kipas.
  st.rooms[0].furniture = { ...st.rooms[0].furniture, kasur: true, kipas: true };
  const summary = summarizeChapterMissions(st, chapter(1));
  assert.equal(summary.total, 5);
  assert.equal(summary.ready, true, `misi belum lengkap: ${JSON.stringify(summary)}`);

  // Rating/sampah berubah lagi setelah dikunci: klaim tetap boleh.
  st.trashSpots = st.trashSpots.map((t) => ({ ...t, active: true }));
  assert.equal(isChapterReadyToClaim(st, chapter(1)), true);
});

test('P4-18: setiap bab punya skor & jenjang kesulitan yang masuk akal', () => {
  for (const ch of STORY_CHAPTERS) {
    const effort = evaluateChapterEffort(ch);
    assert.ok(effort.score >= 1 && effort.score <= 100, `skor bab ${ch.id} dalam 0–100`);
    assert.ok(['ringan', 'sedang', 'berat', 'epik'].includes(effort.tier));
    assert.ok(effort.notes.length > 0);
  }
  assert.equal(evaluateChapterEffort(chapter(1)).tier, 'ringan');
  assert.equal(evaluateChapterEffort(chapter(100)).tier, 'epik');
  // Bab ekspansi harus terasa lebih berat daripada bab harian.
  assert.ok(evaluateChapterEffort(chapter(10)).score > evaluateChapterEffort(chapter(2)).score);
});

test('P4-19: hadiah bab menutup minimal 35% biaya wajibnya', () => {
  assert.equal(REWARD_COST_COVER_PCT, 0.35);
  // Level 10 menuntut Lantai 2 (Rp 2,2 jt) → hadiah minimal Rp 770 rb.
  assert.equal(requiredCostRp(chapter(10)), 2_200_000);
  assert.ok(recommendedChapterReward(chapter(10)) >= 770_000);
  // Level 20 menuntut Lahan Blok B (Rp 3,8 jt) → hadiah minimal Rp 1,33 jt.
  assert.equal(requiredCostRp(chapter(20)), 3_800_000);
  assert.ok(recommendedChapterReward(chapter(20)) >= 1_330_000);

  const audit = auditChapterRewards(STORY_CHAPTERS);
  assert.equal(audit.length, MAX_STORY_LEVEL);
  const failing = audit.filter((row) => !row.ok);
  assert.deepEqual(
    failing.map((r) => `Lv.${r.id} hadiah ${r.rewardMoney} < ${r.coveragePct}% dari ${r.costRp}`),
    [],
    'semua bab harus lolos audit hadiah'
  );
});

test('P4-20: misi yang mustahil / menunggu lama terdeteksi dengan alasan & solusi', () => {
  // Bab 80 minta 12 kamar terisi; kos baru 3 kamar → mustahil.
  const small = createInitialState('normal');
  const blockers = findChapterBlockers(small, chapter(80));
  const blocked = blockers.find((b) => b.missionId === 'l80_tenants');
  assert.ok(blocked, 'misi 12 kamar harus terdeteksi');
  assert.equal(blocked?.severity, 'blocked');
  assert.match(blocked?.reason ?? '', /punya 3 kamar/);
  assert.ok((blocked?.fix ?? '').length > 10);

  // Bab 30 butuh Laundry, padahal usaha belum dibuka → "slow" dengan cara membukanya.
  const laundryBlocker = findChapterBlockers(small, chapter(30)).find((b) => b.missionId === 'l30_laundry');
  assert.ok(laundryBlocker);
  assert.equal(laundryBlocker?.severity, 'slow');
  assert.match(laundryBlocker?.reason ?? '', /Lahan Blok B|Kang Ujang|301–303/);

  // Bab 6 hanya minta melengkapi 5 pokok kamar — tidak ada misi yang macet.
  const bab6 = findChapterBlockers(createInitialState('normal'), chapter(6));
  assert.equal(bab6.length, 0);
});

test('P4-21: target akhir muncul setelah seluruh fasilitas terbuka', () => {
  const st = createInitialState('normal');
  assert.equal(getEndgamePhase(st), 'locked');
  assert.equal(getEndgamePlan(st).goals.length, 0);

  // Buka semua fasilitas + 12 kamar + Laundry.
  for (const up of GLOBAL_UPGRADES) {
    st.upgrades[up.id] = true;
  }
  st.sideBusiness = 'laundry';
  st.rooms = Array.from({ length: 12 }, (_, i) => ({ ...st.rooms[0], id: 101 + i }));
  assert.equal(getEndgamePhase(st), 'facilities');
  const plan = getEndgamePlan(st);
  assert.ok(plan.goals.length >= 4, 'ada beberapa target lanjutan');
  assert.equal(plan.goals.every((g) => g.def.phase === 'facilities'), true);
  assert.equal(plan.note.length > 10, true);

  // Target yang belum selesai tidak bisa diklaim.
  const pending = plan.goals.find((g) => !g.done);
  assert.ok(pending);
  const rejected = claimEndgameGoal(st, pending!.def.id);
  assert.equal(rejected.ok, false);
  assert.ok(rejected.reason && rejected.reason.length > 0);
});

test('P4-22: setelah level maksimal muncul target Legenda & bisa diklaim sekali', () => {
  const st = createInitialState('normal');
  ensureStoryProgress(st).claimedChapters = STORY_CHAPTERS.map((c) => c.id);
  assert.equal(areAllChaptersClaimed(st), true);
  assert.equal(getEndgamePhase(st), 'post_max');

  const plan = getEndgamePlan(st);
  assert.ok(plan.goals.length >= 4);
  assert.equal(plan.goals.every((g) => g.def.phase === 'post_max'), true);
  assert.ok(plan.headline.toLowerCase().includes('legenda'));

  // Selesaikan target omset Rp 150 juta lalu klaim.
  st.totalEarned = 150_000_000;
  const moneyBefore = st.money;
  const claim = claimEndgameGoal(st, 'legend_income_150');
  assert.equal(claim.ok, true);
  assert.equal(claim.goal?.id, 'legend_income_150');
  assert.equal(st.money, moneyBefore + claim.rewardRp);

  // Klaim kedua harus ditolak (tidak dobel).
  const again = claimEndgameGoal(st, 'legend_income_150');
  assert.equal(again.ok, false);
  assert.match(again.reason ?? '', /sudah diklaim/);

  // Progres target lain memakai angka nyata dari state.
  const mewah = getEndgamePlan(st).goals.find((g) => g.def.id === 'legend_mewah_rooms');
  assert.ok(mewah);
  assert.equal(mewah?.progress, 0);
  assert.ok(nextEndgameGoalLabel(st));
});

test('P4-21/22: kartu Target Akhir & penjelasan XP tampil di aplikasi Tugas', async () => {
  const { renderTasksTab } = await import('../src/ui/phone/tasksTab.ts');
  const st = createInitialState('normal');
  // Fase terkunci: kartu belum tampil.
  assert.equal(renderTasksTab(st).includes('task-endgame-card'), false);
  assert.match(renderTasksTab(st), /bukan uang/);

  ensureStoryProgress(st).claimedChapters = STORY_CHAPTERS.map((c) => c.id);
  st.totalEarned = 150_000_000;
  const html = renderTasksTab(st);
  assert.match(html, /task-endgame-card/);
  assert.match(html, /data-claim-endgame="legend_income_150"/);
  assert.match(html, /Legenda/);
});

test('P4-17: latar belakang bab aktif tetap dilaporkan walau sudah dikunci', () => {
  const st = createInitialState('normal');
  const active = getActiveChapter(st);
  assert.ok(active);
  const added = latchChapterMissions(st, active!);
  assert.equal(added, 0, 'tidak ada misi baru tercapai di awal');
  assert.equal(isMissionLatched(st, 'l1_trash'), false);
});
