import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import {
  DAY1_COMPLETE_REWARD_KEY,
  DAY1_REWARD_ENERGY,
  DAY1_REWARD_MONEY,
  DEBT_GUIDE_LOAN_KEY,
  DEBT_GUIDE_MINUS_KEY,
  FEATURE_GUIDES,
  FIRST_TENANT_TUTORIAL_KEY,
  RENT_CYCLE_GUIDE_KEY,
  TUTORIAL_REWARD_ENERGY,
  TUTORIAL_REWARD_KEY,
  TUTORIAL_REWARD_MONEY,
  claimDay1CompletionReward,
  claimTutorialReward,
  getFirstTenantTutorialStage,
  getSeenFeatureGuides,
  hasFirstTenant,
  isDay1CompletionRewardClaimed,
  isFeatureGuideAvailable,
  isTutorialRewardClaimed,
  markDebtGuideSeen,
  markFeatureGuideSeen,
  markRentCycleGuideSeen,
  nextPendingFeatureGuide,
  readyRoomIds,
  setFirstTenantTutorialStage,
  shouldAwardDay1CompletionReward,
  shouldShowDebtGuide,
  shouldShowRentCycleGuide,
  shouldStartFirstTenantTutorial,
} from '../src/game/core/onboardingGuide.ts';
import { renderFirstTenantGuideCard } from '../src/ui/help/onboardingGuideUI.ts';

function makeStorage(): {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
} {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

test('tutorial penghuni pertama berjalan bertahap dan tersimpan di storage', () => {
  const st = createInitialState();
  const storage = makeStorage();
  assert.equal(getFirstTenantTutorialStage(storage), 'idle');
  assert.equal(hasFirstTenant(st), false);
  assert.equal(shouldStartFirstTenantTutorial(st, 'idle'), false);

  st.prospectiveTenant = generateProspectiveTenant(false);
  assert.equal(shouldStartFirstTenantTutorial(st, 'idle'), true);
  setFirstTenantTutorialStage(storage, 'greet');
  assert.equal(getFirstTenantTutorialStage(storage), 'greet');
  assert.equal(storage.getItem(FIRST_TENANT_TUTORIAL_KEY), 'greet');
  assert.equal(shouldStartFirstTenantTutorial(st, 'greet'), false);

  // Wawancara dibuka → lanjut ke langkah penempatan kamar.
  setFirstTenantTutorialStage(storage, 'place');
  assert.equal(getFirstTenantTutorialStage(storage), 'place');
  assert.equal(hasFirstTenant(st), false);

  // Penghuni pertama berhasil ditempatkan → tutorial tuntas.
  st.tenantsServed = 1;
  setFirstTenantTutorialStage(storage, 'done');
  assert.equal(getFirstTenantTutorialStage(storage), 'done');
  assert.equal(hasFirstTenant(st), true);
  assert.equal(shouldStartFirstTenantTutorial(st, 'done'), false);
});

test('readyRoomIds hanya kamar kosong yang sudah ada kasurnya', () => {
  const st = createInitialState();
  const ids = readyRoomIds(st);
  assert.ok(ids.includes(101), 'Kamar 101 punya kasur bawaan');
  for (const id of ids) {
    const room = st.rooms.find((r) => r.id === id);
    assert.ok(room && !room.tenant, `Kamar ${id} harus kosong`);
    assert.ok(room.furniture.kasur || room.furniture.kasur_mewah, `Kamar ${id} harus punya kasur`);
  }
  // Kalau kamar 101 diisi penghuni, kamar itu tidak lagi jadi target penempatan.
  st.rooms[0].tenant = generateProspectiveTenant(false);
  assert.ok(!readyRoomIds(st).includes(101));
});

test('kartu tutorial penghuni pertama punya tombol lewati & langkah, bebas tanpa menyebut kamar palsu', () => {
  const greet = renderFirstTenantGuideCard('greet', [101]);
  assert.match(greet, /Panduan Penghuni Pertama \(1\/2\)/);
  assert.match(greet, /gerbang/i);
  assert.match(greet, /id="btn-onboarding-guide-skip"/);
  assert.match(greet, /id="btn-onboarding-guide-next"/);

  const place = renderFirstTenantGuideCard('place', [101, 102]);
  assert.match(place, /Panduan Penghuni Pertama \(2\/2\)/);
  assert.match(place, /Kamar 101, 102/);
  assert.match(place, /btn-onboarding-guide-skip/);
});

test('penjelasan siklus sewa 10 hari tampil sekali setelah penghuni pertama masuk', () => {
  const st = createInitialState();
  const storage = makeStorage();
  assert.equal(shouldShowRentCycleGuide(st, storage), false);

  st.tenantsServed = 1;
  assert.equal(shouldShowRentCycleGuide(st, storage), true);
  markRentCycleGuideSeen(storage);
  assert.equal(storage.getItem(RENT_CYCLE_GUIDE_KEY), '1');
  assert.equal(shouldShowRentCycleGuide(st, storage), false);
});

test('penjelasan uang habis & utang masing-masing tampil sekali', () => {
  const st = createInitialState();
  st.money = -5_000;
  const storage = makeStorage();
  assert.equal(shouldShowDebtGuide(st, 'minus', storage), true);
  assert.equal(shouldShowDebtGuide(st, 'loan', storage), false);

  markDebtGuideSeen(storage, 'minus');
  assert.equal(storage.getItem(DEBT_GUIDE_MINUS_KEY), '1');
  assert.equal(shouldShowDebtGuide(st, 'minus', storage), false);
  assert.equal(shouldShowDebtGuide(st, 'loan', storage), false);

  st.risk = { ...(st.risk ?? { loanBalance: 0 }), loanBalance: 750_000 };
  assert.equal(shouldShowDebtGuide(st, 'loan', storage), true);
  markDebtGuideSeen(storage, 'loan');
  assert.equal(storage.getItem(DEBT_GUIDE_LOAN_KEY), '1');
  assert.equal(shouldShowDebtGuide(st, 'loan', storage), false);
});

test('panduan kontekstual fitur baru muncul sekali saat Lantai 2 terbuka', () => {
  const st = createInitialState();
  const storage = makeStorage();
  assert.ok(FEATURE_GUIDES.length >= 5);
  assert.equal(nextPendingFeatureGuide(st, storage), null);

  // Penuhi kamar 101–103 + 5 kebutuhan pokok → Lantai 2 Blok A terbuka.
  for (const room of st.rooms) {
    room.tenant = generateProspectiveTenant(false);
    room.furniture.kasur = true;
    room.furniture.kipas = true;
    room.furniture.meja = true;
    room.furniture.lemari = true;
    room.furniture.kloset = true;
  }
  assert.equal(isFeatureGuideAvailable(st, 'lantai_2'), true);
  assert.equal(isFeatureGuideAvailable(st, 'lahan_baru'), false);
  const next = nextPendingFeatureGuide(st, storage);
  assert.equal(next?.id, 'lantai_2');

  markFeatureGuideSeen(storage, 'lantai_2');
  assert.deepEqual(getSeenFeatureGuides(storage), ['lantai_2']);
  assert.equal(nextPendingFeatureGuide(st, storage), null);
});

test('hadiah menuntaskan tutorial hanya diberikan sekali', () => {
  const st = createInitialState();
  st.energy = 50;
  const moneyBefore = st.money;
  const storage = makeStorage();
  assert.equal(isTutorialRewardClaimed(storage), false);

  const first = claimTutorialReward(st, storage);
  assert.equal(first.granted, true);
  assert.equal(first.money, TUTORIAL_REWARD_MONEY);
  assert.equal(st.money, moneyBefore + TUTORIAL_REWARD_MONEY);
  assert.equal(st.energy, Math.min(100, 50 + TUTORIAL_REWARD_ENERGY));
  assert.equal(storage.getItem(TUTORIAL_REWARD_KEY), '1');

  const second = claimTutorialReward(st, storage);
  assert.equal(second.granted, false);
  assert.equal(st.money, moneyBefore + TUTORIAL_REWARD_MONEY);
  assert.equal(isTutorialRewardClaimed(storage), true);
});

test('hadiah menyelesaikan Hari 1 diberikan sekali saat hari berganti ke Hari 2', () => {
  const st = createInitialState();
  st.day = 1;
  st.energy = 60;
  const storage = makeStorage();

  // Hari 1 belum selesai → belum boleh dapat hadiah.
  assert.equal(shouldAwardDay1CompletionReward(st, storage), false);
  assert.equal(claimDay1CompletionReward(st, storage).granted, false);
  assert.equal(isDay1CompletionRewardClaimed(storage), false);

  // Pemain tidur dan menyelesaikan Hari 1 → Hari 2.
  st.day = 2;
  const moneyBefore = st.money;
  assert.equal(shouldAwardDay1CompletionReward(st, storage), true);
  const first = claimDay1CompletionReward(st, storage);
  assert.equal(first.granted, true);
  assert.equal(first.money, DAY1_REWARD_MONEY);
  assert.equal(st.money, moneyBefore + DAY1_REWARD_MONEY);
  assert.equal(st.energy, Math.min(100, 60 + DAY1_REWARD_ENERGY));
  assert.equal(storage.getItem(DAY1_COMPLETE_REWARD_KEY), '1');
  assert.equal(isDay1CompletionRewardClaimed(storage), true);

  // Hari-hari berikutnya tidak dobel.
  const second = claimDay1CompletionReward(st, storage);
  assert.equal(second.granted, false);
  assert.equal(st.money, moneyBefore + DAY1_REWARD_MONEY);
  assert.equal(shouldAwardDay1CompletionReward(st, storage), false);
});
