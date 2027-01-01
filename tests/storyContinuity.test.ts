import test from 'node:test';
import assert from 'node:assert/strict';
import { getBirthdaysForDate, isNpcBirthdayToday, buildSeasonalNewspaperIfDue, markSeasonalNewspaperSeen, renderSeasonalNewspaperHtml } from '../src/story/socialLifeEvents.ts';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { getAvailableSideStoriesForTenant } from '../src/game/tenant/tenantStoryAudit.ts';
import { ensureStoryProgress, STORY_CHAPTERS } from '../src/story/story.ts';
import { getEndingSummary } from '../src/story/endings.ts';
import { STORY_MILESTONES } from '../src/story/milestones.ts';
import { pickDilemmaForState } from '../src/story/dilemmas.ts';
import { getDailyVillageGossip } from '../src/story/gossip.ts';

test('Cerita staf dan alumni mengikuti keadaan kos', () => {
  const st = createInitialState();
  const sp = ensureStoryProgress(st);
  const available = () => getAvailableSideStoriesForTenant(['kenangan_penghuni_lama_Ayu'], {name:'Ayu', daysStayed:65}, {}, st).map(s => s.id);
  const ids = ['staf_mbak_rini_lembur', 'laundry_numpuk_akhir_pekan', 'staf_kang_ujang_libur', 'alumni_kembali', 'reuni_alumni_kos'];
  assert.ok(ids.every(id => !available().includes(id)));
  st.sideBusiness = 'laundry';
  assert.ok(available().includes('laundry_numpuk_akhir_pekan'));
  assert.ok(!available().includes('staf_mbak_rini_lembur'));
  st.staffHired = st.laundryStaffHired = true;
  sp.alumni = [{name:'Budi', day:2, roomId:101, archetype:'karyawan'}];
  assert.ok(ids.every(id => available().includes(id)));
});

test('Somad tidak memulai persaingan lagi setelah berdamai atau akuisisi', () => {
  for (const flag of [{kosMelatiBought:true}, {kosMelatiDefeated:true}, {rivalSomadStage:3}, {seenMilestones:['rival_act3_defeat']}]) {
    const st = createInitialState();
    Object.assign(ensureStoryProgress(st), flag);
    st.upgrades.lantai_2 = st.upgrades.lahan_baru = true;
    assert.ok(!STORY_MILESTONES.some(m => m.id.startsWith('rival_act') && m.isTriggered(st)));
    assert.ok(!getAvailableSideStoriesForTenant([], {name:'Ayu', daysStayed:2}, {}, st).some(s => s.id === 'spanduk_somad_lahan_kiri'));
    for (st.day = 4; st.day < 60; st.day++) {
      assert.notEqual(pickDilemmaForState(st)?.id, 'perang_harga_melati');
      assert.doesNotMatch(getDailyVillageGossip(st), /rebut anak kos|lagi sombong/);
    }
  }
});

test('Narasi bab sejalan dengan urutan usaha dan petunjuk lokasi', () => {
  const chapter = (id: number) => STORY_CHAPTERS.find(c => c.id === id)!;
  assert.doesNotMatch(chapter(14).narrative, /Laundry|Mbak Rini/);
  assert.deepEqual(chapter(26).missions.map(m => m.id), ['l26_shared_facilities']);
  assert.doesNotMatch(chapter(26).objectiveLabel, /Laundry/);
  assert.match(chapter(30).narrative, /301–303/);
  assert.match(chapter(30).narrative, /Kalau belum/);
  for (const c of STORY_CHAPTERS) assert.doesNotMatch([c.narrative, c.title, c.objectiveLabel, ...c.missions.map(m => m.label)].join(' '), /Lahan Kiri/);
});

test('Ringkasan saat permainan berlanjut tidak mengarang akuisisi, kemenangan atau penyitaan', () => {
  const st = createInitialState();
  st.rating = 4.5;
  st.reputation = 80;
  const sp = ensureStoryProgress(st);
  sp.completedCharacterArcs = ['dimas', 'sari', 'ucok'];
  assert.equal(getEndingSummary(st).id, 'emas');
  assert.doesNotMatch(getEndingSummary(st).body, /Kos Melati/);
  sp.kosMelatiBought = true;
  assert.match(getEndingSummary(st).body, /Kos Melati/);
  st.money = -1;
  assert.ok(st.risk);
  st.risk.loanBalance = 100;
  assert.equal(getEndingSummary(st).id, 'bangkrut');
  assert.match(getEndingSummary(st).title, /Terancam/);
});

test('Target 35 pelanggan mengikuti pembukaan laundry dan menghormati progres lama', () => {
  const st = createInitialState();
  const sp = ensureStoryProgress(st);
  const missions = STORY_CHAPTERS[29].missions;
  assert.deepEqual(missions.map(m => m.id), ['l30_laundry', 'l30_served']);
  st.sideBusiness = 'laundry';
  sp.laundryServedCount = 34;
  assert.equal(missions[1].isDone(st), false);
  assert.equal(missions[1].progressText(st), '34/35');
  sp.laundryServedCount++;
  assert.ok(missions.every(m => m.isDone(st)));
  sp.laundryServedCount = 0;
  sp.missionDoneLatch = ['l26_served'];
  const saved = migrateSave(JSON.stringify(st));
  assert.ok(saved && missions[1].isDone(saved));
});

test('Kalender dan hadiah ulang tahun hanya untuk staf yang hadir', () => {
  const st = createInitialState();
  st.day = 12;
  assert.equal(isNpcBirthdayToday(st, 'kang_ujang'), false);
  st.staffHired = true;
  assert.ok(isNpcBirthdayToday(st, 'kang_ujang'));
  st.day = 19;
  assert.equal(getBirthdaysForDate(st, 19).length, 0);
  st.laundryStaffHired = true;
  assert.equal(isNpcBirthdayToday(st, 'mbak_rini'), false);
  st.sideBusiness = 'laundry';
  assert.ok(isNpcBirthdayToday(st, 'mbak_rini'));
  st.laundryStaffHired = false;
  assert.equal(isNpcBirthdayToday(st, 'mbak_rini'), false);
});

test('Koran mengikuti perubahan kos dan menghindari berita rival serta laundry yang tidak relevan', () => {
  for (const flag of [{ kosMelatiBought: true }, { kosMelatiDefeated: true }]) {
    const st = createInitialState();
    Object.assign(ensureStoryProgress(st), flag);
    const headlines = new Set<string>();
    for (st.day = 11; st.day <= 91; st.day += 10) {
      const issue = buildSeasonalNewspaperIfDue(st);
      assert.ok(issue);
      assert.doesNotMatch(renderSeasonalNewspaperHtml(issue), /Melati|Somad|laundry|rival/i);
      assert.ok(!headlines.has(issue.headline));
      headlines.add(issue.headline);
      markSeasonalNewspaperSeen(st, issue.seasonIndex, issue);
      assert.equal(buildSeasonalNewspaperIfDue(st), null);
    }
    const saved = migrateSave(JSON.stringify(st));
    assert.ok(saved);
    saved.day = 101;
    saved.sideBusiness = 'laundry';
    ensureStoryProgress(saved).bestLaundryDayRevenue = 55000;
    const issue = buildSeasonalNewspaperIfDue(saved);
    assert.ok(issue);
    assert.match(issue.headline, /laundry/i);
    markSeasonalNewspaperSeen(saved, issue.seasonIndex);
    saved.day = 111;
    assert.doesNotMatch(buildSeasonalNewspaperIfDue(saved)?.headline ?? '', /rekor/i);
  }
});
