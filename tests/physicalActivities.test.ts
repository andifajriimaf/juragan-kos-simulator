import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import { createPhoneCallbacks, type PhoneCallbacksHost } from '../src/ui/phone/phoneCallbacks.ts';
import { performTrashInteraction, performYardChoreInteraction, type YardTrashHost } from '../src/ui/interactions/yardTrash.ts';
import { computeDailyTaskSummary } from '../src/game/core/dailyTaskList.ts';
import { pinTarget, togglePin } from '../src/game/core/questAgenda.ts';
import { cookAtHome, favoriteRecipe } from '../src/game/core/homeCooking.ts';
import { toolOffer, buyToolUpgrade } from '../src/game/core/automationUpgrades.ts';
import { recordOutdoorActivity } from '../src/game/core/weeklyChallengeRules.ts';
import { buildDailyExtraTasks } from '../src/game/core/dailyTaskVariety.ts';
import { activityRecap } from '../src/game/core/activityRecap.ts';
import { STORY_CHAPTERS, ensureStoryProgress } from '../src/story/story.ts';

test('Ketuk tugas hanya memberi petunjuk, melacak lokasi adalah pilihan terpisah', () => {
  const state = createInitialState();
  const hints: string[] = [];
  const host = { state, closePhone() {}, toast(text: string) { hints.push(text); } };
  const cb = createPhoneCallbacks(host as unknown as PhoneCallbacksHost);
  state.timeOfDay = 8;
  const snapshot = structuredClone(state);
  cb.onTapDailyTask?.('sweep');
  assert.match(hints[0], /Cari sampah/);
  assert.deepEqual(state, snapshot);
  assert.ok(!pinTarget(state));
  togglePin(state, 'sweep');
  assert.equal(pinTarget(state)?.x, state.trashSpots[0].x);
  state.timeOfDay = snapshot.timeOfDay = 15;
  cb.onTapDailyTask?.('water');
  assert.match(hints[1], /pot di sudut pagar/);
  assert.deepEqual(state, snapshot);
  togglePin(state, 'water');
  assert.equal(pinTarget(state)?.z, 5.25);
});

test('Satu interaksi hanya menyapu satu sampah, siram tidak ikut menyapu', () => {
  const st = createInitialState();
  const chores = { day: st.day, sweptMorning: false, wateredAfternoon: false };
  const [one, two] = st.trashSpots;
  const inside = st.trashSpots.find(s => s.roomIndex !== null)!;
  inside.active = true;
  let near = '';
  let opens = 0;
  let finish = () => {};
  function open(_a: string, _b: string, done: () => void) { opens++; finish = done; }
  const host = {
    currentState: () => st, ensureDailyChores: () => chores,
    nearObject: (id: string) => id === near, openSweepCleanMinigame: open, openWateringMinigame: open,
    toast() {}, syncAndSave() {}, recordDailyActivity() {}, playPlayerGesture() {}, setPlayerHandProp() {},
    showReward() {}, spawnPlayerFeedback() {}, logBankTx() {}, clampRating() {}, scaleRewardByLevel: (x: number) => x,
  } as unknown as YardTrashHost;
  st.timeOfDay = 9;
  performTrashInteraction(host, one.id);
  assert.equal(opens, 0);
  near = 'trash_' + one.id;
  performTrashInteraction(host, one.id);
  near = '';
  finish();
  assert.ok(one.active);
  near = 'trash_' + one.id;
  performTrashInteraction(host, one.id);
  finish();
  assert.ok(!one.active && two.active && inside.active && chores.sweptMorning);
  const money = st.money;
  finish();
  assert.equal(st.money, money);
  const pot = 'corner_pot_-7.25_5.25';
  near = pot;
  performYardChoreInteraction(host, pot);
  st.timeOfDay = 14;
  near = '';
  performYardChoreInteraction(host, pot);
  assert.equal(opens, 2);
  near = pot;
  performYardChoreInteraction(host, pot);
  finish();
  assert.ok(chores.wateredAfternoon && two.active && inside.active);
  performYardChoreInteraction(host, pot);
  assert.equal(opens, 3);
  for (const spot of st.trashSpots) if (spot.roomIndex === null) spot.active = false;
  assert.ok(!computeDailyTaskSummary(st).tasks.some(t => t.id === 'sweep'));
});

test('Rotasi panen, catatan kemarin, diskon sesuai harga yang dibayar', () => {
  const st = createInitialState();
  st.day = 5;
  ensureStoryProgress(st).claimedChapters = [1, 2];
  st.leftLotGarden = { plots: [], totalHarvested: 11 };
  assert.equal(toolOffer(st, 'autoSprinkler').price, 1_250_000);
  assert.ok(!buildDailyExtraTasks(st).some(t => t.id === 'garden_crop'));
  st.leftLotGarden.totalHarvested++;
  recordOutdoorActivity(st, 'garden_crop');
  assert.ok(buildDailyExtraTasks(st).some(t => t.id === 'garden_crop' && t.done));
  st.money = 1_125_000;
  assert.equal(buyToolUpgrade(st, 'autoSprinkler').cost, 1_125_000);
  assert.equal(st.money, 0);
  st.dailyReportHistory = [{ day: 5, tasksDone: 1, rating: 4, complaintsTotal: 2, tasks: [{ id: 'garden_crop', done: true, title: 'Panen Sayur' }] }];
  st.day++;
  assert.match(activityRecap(st), /Panen Sayur/);
});

test('Menu favorit memberi bonus sekali, pilihan misi lama tetap sah', () => {
  const st = createInitialState();
  const tenant = generateProspectiveTenant(false);
  tenant.id = 'F';
  tenant.satisfaction = 70;
  st.rooms[0].tenant = tenant;
  const dish = favoriteRecipe(tenant);
  const result = cookAtHome(st, {}, st.day, dish.id, 'share');
  assert.ok(result);
  assert.equal(tenant.satisfaction, 70 + result.happiness + 2);
  assert.equal(tenant.lastFavoriteMealDay, st.day);
  assert.equal(cookAtHome(st, {}, st.day, dish.id, 'share'), undefined);
  const mission = STORY_CHAPTERS.find(c => c.id === 41)!.missions.find(m => m.id === 'l41_harvest')!;
  st.leftLotGarden = { plots: [], totalHarvested: 40 };
  assert.ok(mission.isDone(st));
  st.leftLotGarden.totalHarvested = 0;
  st.cookedRecipes = ['mi','nasi','asem','bakwan'];
  assert.ok(mission.isDone(st));
});
