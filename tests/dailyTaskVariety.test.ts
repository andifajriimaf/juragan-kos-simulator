import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { computeDailyTaskSummary } from '../src/game/core/dailyTaskList.ts';
import {
  DAILY_TASK_VARIANTS,
  buildDailyExtraTasks,
  evaluateIdleWait,
  formatWaitDuration,
  getDailyTaskBonusPct,
  getDailyTaskChallenge,
  getDailyTaskFocus,
  getDailyTaskFocusOption,
  getDailyTaskLevel,
  getDailyTaskVariant,
  markDailyTaskChallengeClaimed,
  setDailyTaskFocus,
} from '../src/game/core/dailyTaskVariety.ts';
import { renderTasksTab } from '../src/ui/phone/tasksTab.ts';

function withChores(
  st: GameState,
  overrides: Partial<NonNullable<GameState['dailyChores']>> = {}
): NonNullable<GameState['dailyChores']> {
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
  return st.dailyChores;
}

test('P4-01: rotasi varian harian memperkaya 4 aktivitas tanpa mengubah progres inti', () => {
  const coreIds = ['sweep', 'water', 'coffee', 'package'] as const;
  for (const id of coreIds) {
    const pool = DAILY_TASK_VARIANTS[id];
    assert.ok(pool.length >= 3, `varian ${id} minimal 3`);
    const seen = new Set<string>();
    for (let day = 1; day <= 60; day++) seen.add(getDailyTaskVariant(id, day).id);
    assert.ok(seen.size >= 2, `varian ${id} berganti antar hari`);
  }

  const titles = new Set<string>();
  for (let day = 1; day <= 12; day++) {
    const st = createInitialState();
    st.day = day;
    const sum = computeDailyTaskSummary(st);
    assert.equal(sum.total, 4);
    assert.deepEqual(
      sum.tasks.map((t) => t.id),
      ['sweep', 'water', 'coffee', 'package']
    );
    assert.equal(sum.tasks.every((t) => !t.done), true);
    titles.add(sum.tasks.map((t) => t.title).join('|'));
  }
  assert.ok(titles.size >= 2, 'judul tugas berubah antar hari');

  // Progres 4 tugas inti tetap dibaca dari dailyChores yang sama seperti sebelumnya.
  const st = createInitialState();
  withChores(st, { sweptMorning: true, coffeeSoldCount: 1 });
  const sum = computeDailyTaskSummary(st);
  assert.equal(sum.doneCount, 2);
  assert.equal(sum.tasks[0].done, true);
  assert.equal(sum.tasks[1].done, false);
  assert.equal(sum.tasks[2].done, true);
  assert.equal(sum.tasks[3].done, false);
  assert.equal(sum.tasks[0].variantId, getDailyTaskVariant('sweep', 1).id);
  assert.ok(sum.tasks[0].bonusLabel !== undefined);

  // Bonus varian hanya berlaku sebelum batas jamnya.
  let dayWithTimeBonus = 0;
  for (let day = 1; day <= 60 && dayWithTimeBonus === 0; day++) {
    const v = getDailyTaskVariant('sweep', day);
    if (v.bonusPct > 0 && v.bonusBeforeHour > 0) dayWithTimeBonus = day;
  }
  assert.ok(dayWithTimeBonus > 0, 'harus ada hari dengan varian sapu berbatas jam');
  const variant = getDailyTaskVariant('sweep', dayWithTimeBonus);
  const early = createInitialState();
  early.day = dayWithTimeBonus;
  early.timeOfDay = Math.max(0, variant.bonusBeforeHour - 0.5);
  const late = createInitialState();
  late.day = dayWithTimeBonus;
  late.timeOfDay = variant.bonusBeforeHour + 0.5;
  assert.ok(getDailyTaskBonusPct(early, 'sweep') >= variant.bonusPct);
  assert.equal(getDailyTaskBonusPct(late, 'sweep'), 0);
});

test('P4-02: tugas tambahan muncul sesuai level & fasilitas yang sudah dimiliki', () => {
  assert.equal(computeDailyTaskSummary(createInitialState()).total, 4);

  // Laundry Kiloan (Blok B + usaha Laundry aktif).
  const laundry = createInitialState();
  laundry.upgrades.lahan_baru = true;
  laundry.sideBusiness = 'laundry';
  const sumLaundry = computeDailyTaskSummary(laundry);
  assert.equal(sumLaundry.total, 5);
  const laundryTask = sumLaundry.tasks.find((t) => t.id === 'laundry');
  assert.equal(laundryTask?.done, false);
  assert.equal(laundryTask?.extra, true);
  laundry.laundry!.todayCustomersServed = 1;
  assert.equal(computeDailyTaskSummary(laundry).tasks.find((t) => t.id === 'laundry')?.done, true);

  // Dispenser Galon Bersama.
  const dispenser = createInitialState();
  dispenser.upgrades.dispenser_bersama = true;
  assert.equal(computeDailyTaskSummary(dispenser).tasks.find((t) => t.id === 'dispenser')?.done, false);
  withChores(dispenser, { galonRefilled: true });
  const sumDispenser = computeDailyTaskSummary(dispenser);
  assert.equal(sumDispenser.total, 5);
  assert.equal(sumDispenser.tasks.find((t) => t.id === 'dispenser')?.done, true);

  // Peliharaan kucing.
  const pet = createInitialState();
  pet.hasPetCat = true;
  assert.equal(computeDailyTaskSummary(pet).tasks.find((t) => t.id === 'pet')?.done, false);
  pet.petCatPettedDay = pet.day;
  assert.equal(computeDailyTaskSummary(pet).tasks.find((t) => t.id === 'pet')?.done, true);

  // Level 3 (bab 1–2 selesai) membuka tugas bantu warga.
  const lv3 = createInitialState();
  assert.equal(getDailyTaskLevel(lv3), 1);
  ensureStoryProgress(lv3).claimedChapters = [1, 2];
  assert.equal(getDailyTaskLevel(lv3), 3);
  const sumLv3 = computeDailyTaskSummary(lv3);
  assert.equal(sumLv3.total, 5);
  assert.equal(sumLv3.tasks.find((t) => t.id === 'street')?.done, false);
  withChores(lv3, { streetHelpCount: 1 });
  assert.equal(computeDailyTaskSummary(lv3).tasks.find((t) => t.id === 'street')?.done, true);
  assert.deepEqual(
    buildDailyExtraTasks(lv3).map((t) => t.id),
    ['street']
  );

  // Tugas tambahan ikut tampil di layar Tugas tanpa mengubah 4 baris tugas inti.
  const html = renderTasksTab(laundry);
  assert.match(html, /class="task-extra-row done"/);
  assert.match(html, /data-extra-task="laundry"/);
  assert.equal((html.match(/data-task="/g) || []).length, 4);
});

test('P4-03: pilihan fokus target aktivitas harian sesuai strategi pemain', () => {
  const st = createInitialState();
  assert.equal(getDailyTaskFocus(st), 'seimbang');
  assert.equal(getDailyTaskFocusOption('bersih').bonusPct, 30);
  const baseSweep = getDailyTaskBonusPct(st, 'sweep');
  const baseWater = getDailyTaskBonusPct(st, 'water');
  const baseCoffee = getDailyTaskBonusPct(st, 'coffee');
  const basePackage = getDailyTaskBonusPct(st, 'package');

  assert.equal(setDailyTaskFocus(st, 'bersih'), true);
  assert.equal(getDailyTaskFocus(st), 'bersih');
  assert.equal(getDailyTaskBonusPct(st, 'sweep'), baseSweep + 30);
  assert.equal(getDailyTaskBonusPct(st, 'water'), baseWater + 30);
  assert.equal(getDailyTaskBonusPct(st, 'coffee'), baseCoffee);
  assert.equal(getDailyTaskBonusPct(st, 'package'), basePackage);

  assert.equal(setDailyTaskFocus(st, 'sosial'), true);
  assert.equal(getDailyTaskBonusPct(st, 'coffee'), baseCoffee + 30);
  assert.equal(getDailyTaskBonusPct(st, 'package'), basePackage + 30);
  assert.equal(getDailyTaskBonusPct(st, 'sweep'), baseSweep);

  // Pilihan hanya berlaku hari itu; ganti hari kembali ke Seimbang.
  st.day += 1;
  assert.equal(getDailyTaskFocus(st), 'seimbang');
  assert.equal(setDailyTaskFocus(st, 'ngawur' as never), false);

  const html = renderTasksTab(st);
  assert.equal((html.match(/data-task-focus="/g) || []).length, 3);
  assert.match(html, /data-task-focus="bersih"/);
  assert.match(html, /class="task-focus-chip active"[^>]*aria-pressed="true"/);
});

test('P4-04: evaluasi waktu kosong saat menunggu penghuni atau pelanggan', () => {
  // Hari 1 pukul 07.30: calon penghuni baru datang 08.00 & Kamar 101 siap huni.
  const before = evaluateIdleWait(createInitialState());
  assert.equal(before.active, true);
  assert.equal(before.kind, 'prospective_before');
  assert.ok(before.hoursLeft > 0 && before.hoursLeft <= 1);
  assert.match(before.title, /Waktu kosong/);
  assert.ok(before.suggestions.includes('Sapu halaman'));

  // Siang: jendela kedatangan calon penghuni sedang buka.
  const midday = createInitialState();
  midday.timeOfDay = 13;
  const open = evaluateIdleWait(midday);
  assert.equal(open.kind, 'prospective_window');
  assert.ok(open.hoursLeft > 0 && open.hoursLeft <= 7);

  // Calon penghuni sudah menunggu di gerbang: hitung sisa batas 3 jam.
  const gate = createInitialState();
  gate.timeOfDay = 13;
  gate.prospectiveTenant = { name: 'Budi' } as unknown as GameState['prospectiveTenant'];
  gate.prospectiveArrivedHour = 11.5;
  gate.prospectiveArrivedDay = 1;
  const waiting = evaluateIdleWait(gate);
  assert.equal(waiting.kind, 'prospective_gate');
  assert.ok(waiting.hoursLeft > 0 && waiting.hoursLeft <= 1.5);
  assert.match(waiting.detail, /Budi/);

  // Laundry buka tapi belum ada pelanggan: tunggu pelanggan dengan saran aktivitas.
  const laundry = createInitialState();
  laundry.timeOfDay = 9;
  laundry.upgrades.lahan_baru = true;
  laundry.sideBusiness = 'laundry';
  const shop = evaluateIdleWait(laundry);
  assert.equal(shop.kind, 'laundry_open');
  assert.ok(shop.hoursLeft > 0);
  assert.match(shop.detail, /Laundry buka/);

  assert.equal(formatWaitDuration(2.25), '2 j 15 mnt');
  assert.equal(formatWaitDuration(0.5), '30 mnt');
  assert.equal(formatWaitDuration(3), '3 j');
});

test('P4-05: tantangan aktivitas harian late game muncul mulai level 6 & diklaim sekali', () => {
  assert.equal(getDailyTaskChallenge(createInitialState()), null);

  const late = createInitialState();
  ensureStoryProgress(late).claimedChapters = [1, 2, 3, 4, 5];
  assert.equal(getDailyTaskLevel(late), 6);
  const challenge = getDailyTaskChallenge(late);
  assert.ok(challenge !== null);
  if (!challenge) return;
  assert.equal(challenge.done, false);
  assert.equal(challenge.claimed, false);
  assert.equal(challenge.progress, 0);

  // Selesaikan progres sesuai jenis tantangan hari itu.
  const c = withChores(late);
  if (challenge.def.id === 'rajin_5') c.comboCount = 5;
  else if (challenge.def.id === 'kopi_2') c.coffeeSoldCount = 2;
  else if (challenge.def.id === 'warga_3') c.streetHelpCount = 3;
  else {
    c.galonSoldCount = 2;
    c.tokenSoldCount = 1;
  }
  const done = getDailyTaskChallenge(late);
  assert.equal(done?.done, true);
  assert.equal(done?.progress, challenge.def.target);

  const html = renderTasksTab(late);
  assert.match(html, /class="task-challenge-card done"/);
  assert.match(html, /data-claim-daily-challenge="1"/);

  markDailyTaskChallengeClaimed(late);
  assert.equal(getDailyTaskChallenge(late)?.claimed, true);
  const htmlClaimed = renderTasksTab(late);
  assert.match(htmlClaimed, /Sudah diklaim/);
  assert.equal(htmlClaimed.includes('data-claim-daily-challenge'), false);

  // Ganti hari: tantangan baru, belum diklaim.
  late.day += 1;
  const next = getDailyTaskChallenge(late);
  assert.ok(next !== null);
  assert.equal(next?.claimed, false);
});
