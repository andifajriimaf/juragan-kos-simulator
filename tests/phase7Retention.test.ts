import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { createNamedArcTenant, ensureStoryProgress } from '../src/story/story.ts';
import { getAvailableSideStoriesForTenant } from '../src/game/tenant/tenantStoryAudit.ts';
import { completeSideStoryChoice, reconcileTenantArc, completeTenantArcFollowup } from '../src/game/tenant/sideStoryChoice.ts';
import { addNpcAffinity, getTenantAffinityKey } from '../src/story/friendship.ts';
import { ACHIEVEMENTS } from '../src/story/achievements.ts';
import { getEndingSummary, recordEndingAtMilestone, recordEndingIfNeeded } from '../src/story/endings.ts';
import { renderRivalTab } from '../src/ui/phone/rivalTab.ts';

test('P7-01 followup is scoped to tenant and selected branch; repeat grants nothing', () => {
  const st = createInitialState();
  const t = createNamedArcTenant('sari');
  t.daysStayed = 30;
  const sp = ensureStoryProgress(st);
  assert.equal(completeSideStoryChoice(st, 101, t, 'telat_gajian', 'A'), true);
  assert.equal(completeSideStoryChoice(st, 101, t, 'telat_gajian', 'B'), false);
  assert.equal(sp.sideStoryChoices?.[`telat_gajian_${t.name}`], 'A');
  const available = getAvailableSideStoriesForTenant(sp.completedSideStories, t, sp.sideStoryChoices);
  assert.ok(available.some(s => s.id === 'gajian_terima_kasih'));
  assert.ok(!available.some(s => s.id === 'gajian_rencana_baru'));
  assert.ok(!getAvailableSideStoriesForTenant(sp.completedSideStories, { name: 'Orang lain', daysStayed: 30 }, sp.sideStoryChoices).some(s => s.requiresCompleted === 'telat_gajian'));
  assert.notEqual(t.loyalty, undefined);
  const restored = migrateSave(JSON.stringify(st));
  assert.equal(restored?.story?.sideStoryChoices?.[`telat_gajian_${t.name}`], 'A');
});

test('P7-01 reconcile is one-time; max affinity followup is gated', () => {
  const st = createInitialState();
  const t = createNamedArcTenant('dimas');
  t.storyArcFailed = true;
  assert.ok(reconcileTenantArc(st, 101, t));
  assert.equal(reconcileTenantArc(st, 101, t), false);
  assert.equal(t.storyArcFailed, true);
  t.storyArcDone = true;
  assert.equal(completeTenantArcFollowup(st, 101, t), false);
  addNpcAffinity(st, getTenantAffinityKey(t.name, 101, st.day - t.daysStayed), 100);
  assert.equal(completeTenantArcFollowup(st, 101, t), true);
  assert.equal(completeTenantArcFollowup(st, 101, t), false);
});

test('P7-02 cosmetic trophy progress and secret achievement render', () => {
  const st = createInitialState();
  const sp = ensureStoryProgress(st);
  const all = ACHIEVEMENTS.find(a => a.id === 'level_100_complete');
  assert.ok(all);
  sp.claimedChapters = Array.from({ length: 99 }, (_, i) => i + 1);
  assert.equal(all.isUnlocked(st), false);
  sp.claimedChapters.push(100);
  assert.equal(all.isUnlocked(st), true);
  assert.equal(all.rewardMoney, 0);
  const html = renderRivalTab(st, { rivalTab: 'prestasi', rivalAchTab: 'all' });
  assert.match(html, /Piala Legenda Abadi/);
  assert.match(html, /Prestasi Rahasia/);
  assert.doesNotMatch(html, /Penutur Segala Kisah/);
});

test('P7-03 ending keeps real milestone history instead of auto collecting', () => {
  const st = createInitialState();
  const sp = ensureStoryProgress(st);
  sp.endingSeen = true;
  assert.equal(recordEndingAtMilestone(st, 'rival'), 'seimbang');
  st.reputation = 90;
  sp.completedCharacterArcs = ['dimas', 'sari', 'ucok'];
  assert.equal(recordEndingIfNeeded(st), null);
  assert.deepEqual(sp.seenEndings, ['seimbang']);
  assert.equal(recordEndingAtMilestone(st, 'epilogue'), 'emas');
  assert.equal(recordEndingAtMilestone(st, 'epilogue'), null);
  assert.equal(sp.endingHistory?.length, 2);
  assert.equal(sp.endingHistory?.[0]?.reputation, 60);
  assert.equal(recordEndingAtMilestone(st, 'bankruptcy'), 'bangkrut');
  assert.equal(recordEndingAtMilestone(st, 'bankruptcy'), null);
  assert.equal(migrateSave(JSON.stringify(st))?.story?.endingHistory?.length, 3);
});

test('P7-03 business ending requires business success and excludes test mode', () => {
  const st = createInitialState();
  st.reputation = 20;
  assert.notEqual(getEndingSummary(st).id, 'bisnis');
  st.totalEarned = 5_000_000;
  assert.equal(getEndingSummary(st).id, 'bisnis');
  st.testMode = true;
  assert.equal(recordEndingAtMilestone(st, 'epilogue'), null);
});
