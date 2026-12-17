import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canBuildBlockBFloor2,
  canBuildFloor2,
  canBuildLift,
  canBuyFasadMewah,
  canBuyRakSepatu,
  canBuyTamanMewah,
  canBuyWifiPro,
  canHireKosGuard,
  canOpenBlockB,
  canOpenLaundry,
  canUpgradeLaundryMewah,
  canUseKosTheme,
  ESSENTIAL_FURNITURE_COUNT,
  floor2FurnitureComplete,
  getNextExpansionReminder,
  getUpgradeRequirements,
  groundFloorFurnitureComplete,
  groundFloorFullyOccupied,
  hasKosGuard,
  isBuildingPainted,
  isHiddenUpgrade,
  isRoomEssentialsComplete,
  isRoomFloorFull,
  roomEssentialsCount,
} from '../src/game/progressionRules.ts';
import { createInitialState, createRoom } from '../src/game/save/saveState.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import type { GameState } from '../src/types.ts';

function fillRoom(state: GameState, id: number): void {
  const r = state.rooms.find((x) => x.id === id);
  assert.ok(r, `kamar ${id} ada`);
  r.tenant = {
    name: 'Penghuni Uji', wallet: 1_000_000, agreedRent: 500_000, depositPaid: 500_000,
    satisfaction: 80, trait: 'ramah', preferredFurniture: [], dreamCategory: '',
    missedPayments: 0, matchScore: 90, lastSatisfactionDelta: 0, wishSummary: '',
  } as unknown as NonNullable<GameState['rooms'][number]['tenant']>;
}

function furnishEssentials(state: GameState, ids: number[], upgraded = false): void {
  for (const id of ids) {
    const r = state.rooms.find((x) => x.id === id);
    assert.ok(r, `kamar ${id} ada`);
    if (upgraded) {
      r.furniture.kasur_mewah = true;
      r.furniture.ac = true;
      r.furniture.meja_bagus = true;
    } else {
      r.furniture.kasur = true;
      r.furniture.kipas = true;
      r.furniture.meja = true;
    }
    r.furniture.lemari = true;
    r.furniture.kloset = true;
  }
}

test('aturan 1: Lantai 2 butuh kamar dasar penuh + 5 kebutuhan pokok + Fasad Mewah terpasang', () => {
  const st = createInitialState();
  assert.equal(canBuildFloor2(st), false);
  for (const id of [101, 102, 103]) fillRoom(st, id);
  assert.equal(groundFloorFullyOccupied(st), true);
  assert.equal(isRoomFloorFull(st, st.rooms[0]), true);
  assert.equal(canBuildFloor2(st), false, '5 kebutuhan pokok belum lengkap');

  furnishEssentials(st, [101, 102, 103]);
  assert.equal(roomEssentialsCount(st.rooms[0]), 5);
  assert.equal(roomEssentialsCount(st.rooms[0]), ESSENTIAL_FURNITURE_COUNT);
  assert.equal(isRoomEssentialsComplete(st.rooms[0]), true);
  assert.equal(groundFloorFurnitureComplete(st), true);
  assert.equal(canBuildFloor2(st), false, 'Fasad Mewah belum terpasang');

  st.upgrades.fasad_mewah = true;
  assert.equal(canBuildFloor2(st), true);

  // Versi upgrade (Springbed, AC, Meja Setup) juga dihitung lengkap tanpa perlu versi dasar
  const stUp = createInitialState();
  for (const id of [101, 102, 103]) fillRoom(stUp, id);
  furnishEssentials(stUp, [101, 102, 103], true);
  stUp.upgrades.fasad_mewah = true;
  assert.equal(canBuildFloor2(stUp), true);

  // Salah satu dari 5 pokok hilang (misal kloset) -> gagal lagi
  st.rooms[0].furniture.kloset = false;
  assert.equal(canBuildFloor2(st), false);
});

test('aturan 2 & 3: Blok B & Lt.2 Blok B butuh kamar lantai sebelumnya penuh + 5 kebutuhan pokok lengkap', () => {
  const st = createInitialState();
  st.upgrades.lantai_2 = true;
  st.rooms.push(createRoom(201, 2, 'A'), createRoom(202, 2, 'A'), createRoom(203, 2, 'A'));
  assert.equal(canOpenBlockB(st), false);
  for (const id of [201, 202, 203]) fillRoom(st, id);
  assert.equal(canOpenBlockB(st), false, '7 kebutuhan pokok Lt.2 Blok A belum lengkap');
  furnishEssentials(st, [201, 202, 203]);
  assert.equal(floor2FurnitureComplete(st), true);
  assert.equal(canOpenBlockB(st), true);

  st.upgrades.lahan_baru = true;
  st.rooms.push(createRoom(301, 1, 'B'), createRoom(302, 1, 'B'), createRoom(303, 1, 'B'));
  assert.equal(canBuildBlockBFloor2(st), false);
  for (const id of [301, 302, 303]) fillRoom(st, id);
  assert.equal(canBuildBlockBFloor2(st), false, '7 kebutuhan pokok Lt.1 Blok B belum lengkap');
  furnishEssentials(st, [301, 302, 303], true);
  assert.equal(canBuildBlockBFloor2(st), true);
});

test('aturan 4 & checklist: laundry butuh penjaga kos dan checklist Renovasi akurat', () => {
  const st = createInitialState();
  assert.equal(hasKosGuard(st), false);
  st.staffHired = true;
  assert.equal(hasKosGuard(st), true);

  const lt2Reqs = getUpgradeRequirements(st, 'lantai_2');
  assert.equal(lt2Reqs.length, 3);
  assert.equal(lt2Reqs.every((r) => !r.met), true);

  const liftReqs = getUpgradeRequirements(st, 'lift');
  assert.equal(liftReqs.length, 2);
  assert.equal(liftReqs.every((r) => !r.met), true);

  const laundryPremReqs = getUpgradeRequirements(st, 'laundry_mewah');
  assert.equal(laundryPremReqs.length, 3);
  assert.equal(laundryPremReqs.every((r) => !r.met), true);
  st.sideBusiness = 'laundry';
  assert.equal(getUpgradeRequirements(st, 'laundry_mewah')[0].met, true);
  assert.equal(getUpgradeRequirements(st, 'laundry_mewah')[1].met, false);
});

test('pengingat Pak RT Hendra muncul berurutan saat syarat tiap tahap (1–6) terpenuhi, hanya 1x per tahap', () => {
  const st = createInitialState();
  assert.equal(getNextExpansionReminder(st), null);

  // Tahap 1: Lantai 2 Blok A (butuh kamar penuh + 7 pokok + Fasad Mewah)
  for (const id of [101, 102, 103]) fillRoom(st, id);
  furnishEssentials(st, [101, 102, 103]);
  assert.equal(getNextExpansionReminder(st), null, 'belum muncul sebelum Fasad Mewah');
  st.upgrades.fasad_mewah = true;
  assert.equal(getNextExpansionReminder(st)?.id, 'lantai_2');
  st.seenExpansionReminders = ['lantai_2'];
  assert.equal(getNextExpansionReminder(st), null, 'tidak spam setelah sudah tampil');

  // Tahap 2: Lahan Blok B -> arahkan ke depan papan lahan sebelah
  st.upgrades.lantai_2 = true;
  st.rooms.push(createRoom(201, 2, 'A'), createRoom(202, 2, 'A'), createRoom(203, 2, 'A'));
  for (const id of [201, 202, 203]) fillRoom(st, id);
  furnishEssentials(st, [201, 202, 203]);
  const lotRem = getNextExpansionReminder(st);
  assert.equal(lotRem?.id, 'lahan_baru');
  assert.equal(lotRem?.actionTarget, 'adjacent_lot');
  assert.equal(lotRem?.dismissLabel, 'Nanti Saja');
  st.seenExpansionReminders.push('lahan_baru');

  // Tahap 3: Lantai 2 Blok B (setelah Blok B dibeli & kamar 301–303 penuh + 7 pokok lengkap)
  st.upgrades.lahan_baru = true;
  st.rooms.push(createRoom(301, 1, 'B'), createRoom(302, 1, 'B'), createRoom(303, 1, 'B'));
  assert.equal(getNextExpansionReminder(st), null, 'lift belum siap sebelum Blok B Lt.2 & 1 penghuni');
  for (const id of [301, 302, 303]) fillRoom(st, id);
  furnishEssentials(st, [301, 302, 303], true);
  assert.equal(getNextExpansionReminder(st)?.id, 'blok_b_lantai_2');
  st.seenExpansionReminders.push('blok_b_lantai_2');

  // Tahap 4: Lift (butuh Blok B Lt.2 sudah dibangun + min 1 penghuni di 401–403)
  st.upgrades.blok_b_lantai_2 = true;
  st.rooms.push(createRoom(401, 2, 'B'), createRoom(402, 2, 'B'), createRoom(403, 2, 'B'));
  assert.equal(getNextExpansionReminder(st), null, 'lift belum siap sebelum ada 1 penghuni di 401–403');
  fillRoom(st, 401);
  assert.equal(getNextExpansionReminder(st)?.id, 'lift');
  st.seenExpansionReminders.push('lift');

  // Tahap 5: Buka Usaha Laundry Kiloan (Blok B + 301–303 penuh + Kang Ujang)
  st.staffHired = true;
  assert.equal(getNextExpansionReminder(st)?.id, 'laundry');
  st.seenExpansionReminders.push('laundry');

  // Tahap 6: Upgrade Laundry Premium (butuh Laundry dibuka + Mbak Rini + min 10 pelanggan)
  st.sideBusiness = 'laundry';
  assert.equal(getNextExpansionReminder(st), null, 'belum siap sebelum Mbak Rini & 10 pelanggan');
  st.laundryStaffHired = true;
  ensureStoryProgress(st).laundryServedCount = 10;
  assert.equal(getNextExpansionReminder(st)?.id, 'laundry_mewah');
  st.seenExpansionReminders.push('laundry_mewah');
  assert.equal(getNextExpansionReminder(st), null);
});

test('aturan renovasi berjenjang: Cat → Taman & Fasad Mewah, Lt.2 Penuh → Tema Kos, Blok B Lt.1 Penuh → Laundry', () => {
  const st = createInitialState();

  // Awal kumuh: belum dicat → Taman & Fasad Mewah terkunci
  assert.equal(isBuildingPainted(st), false);
  assert.equal(canBuyTamanMewah(st), false);
  assert.equal(canBuyFasadMewah(st), false);

  // Setelah Rapikan & Cat Bangunan → Taman terbuka, Fasad Mewah masih tunggu 101–103 penuh
  st.exteriorPaint = 'krem_cerah';
  assert.equal(isBuildingPainted(st), true);
  assert.equal(canBuyTamanMewah(st), true);
  assert.equal(canBuyFasadMewah(st), false);

  for (const id of [101, 102, 103]) fillRoom(st, id);
  assert.equal(canBuyFasadMewah(st), true);

  // Tema Kos butuh Lantai 2 jadi + kamar 201–203 penuh
  assert.equal(canUseKosTheme(st), false);
  st.upgrades.lantai_2 = true;
  st.rooms.push(createRoom(201, 2, 'A'), createRoom(202, 2, 'A'), createRoom(203, 2, 'A'));
  assert.equal(canUseKosTheme(st), false);
  for (const id of [201, 202, 203]) fillRoom(st, id);
  assert.equal(canUseKosTheme(st), true);

  // Kang Ujang butuh Blok B + kamar 301–303 penuh
  assert.equal(canHireKosGuard(st), false);
  st.upgrades.lahan_baru = true;
  st.rooms.push(createRoom(301, 1, 'B'), createRoom(302, 1, 'B'), createRoom(303, 1, 'B'));
  assert.equal(canHireKosGuard(st), false);
  for (const id of [301, 302, 303]) fillRoom(st, id);
  assert.equal(canHireKosGuard(st), true);

  // Laundry butuh Blok B + kamar 301–303 penuh + Kang Ujang
  assert.equal(canOpenLaundry(st), false);
  st.staffHired = true;
  assert.equal(canOpenLaundry(st), true);

  // Upgrade Laundry Premium butuh Laundry dibuka + Mbak Rini + min 10 pelanggan dilayani
  assert.equal(canUpgradeLaundryMewah(st), false);
  st.sideBusiness = 'laundry';
  assert.equal(canUpgradeLaundryMewah(st), false);
  st.laundryStaffHired = true;
  const sp = ensureStoryProgress(st);
  sp.laundryServedCount = 9;
  assert.equal(canUpgradeLaundryMewah(st), false);
  sp.laundryServedCount = 10;
  assert.equal(canUpgradeLaundryMewah(st), true);

  // Lift butuh Blok B Lantai 2 (401–403) + minimal 1 penghuni di Blok B Lt.2
  assert.equal(canBuildLift(st), false);
  st.upgrades.blok_b_lantai_2 = true;
  st.rooms.push(createRoom(401, 2, 'B'), createRoom(402, 2, 'B'), createRoom(403, 2, 'B'));
  assert.equal(canBuildLift(st), false);
  fillRoom(st, 401);
  assert.equal(canBuildLift(st), true);

  // WiFi Fiber butuh Blok A penuh (3/3) + komplain WiFi lemot di WA
  const stWifi = createInitialState();
  assert.equal(canBuyWifiPro(stWifi), false);
  fillRoom(stWifi, 101);
  stWifi.rooms[0].tenant!.complaint = { id: 'w1', kind: 'wifi_pro', message: 'WiFi lemot', rewardMoney: 0, resolved: false };
  assert.equal(canBuyWifiPro(stWifi), false, 'belum boleh beli sebelum Blok A penuh 3/3');
  fillRoom(stWifi, 102);
  fillRoom(stWifi, 103);
  assert.equal(canBuyWifiPro(stWifi), true);
  stWifi.rooms[0].tenant!.complaint.resolved = true;
  assert.equal(canBuyWifiPro(stWifi), false);

  // Rak Sepatu butuh diminta anak kos di WA
  assert.equal(canBuyRakSepatu(stWifi), false);
  stWifi.rooms[1].tenant!.complaint = { id: 'r1', kind: 'rak_sepatu', message: 'Minta rak sepatu', rewardMoney: 0, resolved: false };
  assert.equal(canBuyRakSepatu(stWifi), true);

  // CCTV, Talang Air, & Panel MCB sementara disembunyikan dari Toko
  assert.equal(isHiddenUpgrade('cctv_gerbang'), true);
  assert.equal(isHiddenUpgrade('talang_air'), true);
  assert.equal(isHiddenUpgrade('mcb_baru'), true);
  assert.equal(isHiddenUpgrade('wifi_pro'), false);
  assert.equal(isHiddenUpgrade('rak_sepatu'), false);
});
