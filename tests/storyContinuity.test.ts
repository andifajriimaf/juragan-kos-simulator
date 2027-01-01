import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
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
  assert.match(chapter(26).narrative, /301–303/);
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
