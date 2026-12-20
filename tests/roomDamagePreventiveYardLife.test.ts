import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { createInitialState } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import type { TenantData } from '../src/types.ts';
import {
  PREVENTIVE_SERVICE_DURATION_DAYS,
  PREVENTIVE_SERVICE_WEAR_SCALE,
  computePreventiveMaintenanceCost,
  getPreventiveMaintenanceDaysLeft,
  isPreventiveMaintenanceActive,
  runWeeklyPreventiveMaintenance,
} from '../src/game/core/preventiveMaintenance.ts';
import { createRandomComplaintForRoom } from '../src/game/tenant/complaints.ts';
import {
  formatRoomDoorDaysLeft,
  getRoomConditionIndicator,
  getRoomDoorInfo,
} from '../src/game/core/roomDoorLabel.ts';
import {
  createRoomLeakDrops,
  isRoomLampFaultActive,
  isRoomLeakActive,
  stepRoomDamageVisuals,
} from '../src/world/roomDamageFx.ts';
import { updateTenantActivities } from '../src/game/tenant/tenantSchedule.ts';
import {
  applyDailyYardPetHarmony,
  computeDailyYardPetHarmonyBonus,
  getTenantPetWarmReaction,
} from '../src/game/tenant/yardPetHarmony.ts';
import { applyFurnitureWearRoom } from '../src/ui/advanceDay/tenantRentDay.ts';

function makeDummyTenant(id: string, name: string, satisfaction = 78): TenantData {
  const base = generateProspectiveTenant(false, [500_000], []);
  return {
    ...base,
    id,
    name,
    rentStatus: 'paid',
    daysStayed: 5,
    nextBillDay: 12,
    satisfaction,
  };
}

test('Servis Preventif Mingguan Kang Ujang: syarat staf, biaya, pemulihan kondisi, & masa aktif 7 hari', () => {
  const st = createInitialState();
  st.day = 5;
  st.money = 500_000;
  for (const r of st.rooms) r.lampBroken = false;
  st.rooms[0].tenant = makeDummyTenant('t1', 'Budi');
  st.rooms[0].lampBroken = true;
  st.rooms[0].furniture.kasur = true;
  st.rooms[0].furniture.ac = true;
  st.rooms[0].furnitureCondition = { kasur: 50, ac: 40 };
  st.rooms[0].cheapRepairRiskUntilDay = { ac: 8 };

  // Tanpa Kang Ujang ditolak
  const noStaff = runWeeklyPreventiveMaintenance(st);
  assert.equal(noStaff.ok, false);
  assert.equal(isPreventiveMaintenanceActive(st), false);

  // Dengan Kang Ujang aktif -> berhasil
  st.staffHired = true;
  const expectedCost = computePreventiveMaintenanceCost(st);
  const res = runWeeklyPreventiveMaintenance(st);
  assert.equal(res.ok, true);
  assert.equal(res.costPaid, expectedCost);
  assert.equal(res.lampsFixed, 1);
  assert.equal(res.restoredItems, 2);
  assert.equal(st.rooms[0].lampBroken, false);
  assert.equal(st.rooms[0].furnitureCondition.kasur, 72);
  assert.equal(st.rooms[0].furnitureCondition.ac, 62);
  assert.equal(st.rooms[0].cheapRepairRiskUntilDay.ac, undefined);
  assert.equal(isPreventiveMaintenanceActive(st), true);
  assert.equal(getPreventiveMaintenanceDaysLeft(st), PREVENTIVE_SERVICE_DURATION_DAYS);

  // Jika Kang Ujang mogok -> perlindungan nonaktif
  st.staffStrikeDays = { ujang: st.day + 1 };
  assert.equal(isPreventiveMaintenanceActive(st), false);
  assert.equal(getPreventiveMaintenanceDaysLeft(st), 0);
});

test('Servis Preventif Mingguan meredam keausan furnitur harian (-65%) & keluhan kerusakan darurat', () => {
  const stNormal = createInitialState();
  stNormal.day = 10;
  stNormal.rooms[0].furniture.ac = true;
  stNormal.rooms[0].furnitureCondition = { ac: 100 };
  applyFurnitureWearRoom(stNormal, stNormal.rooms[0], []);
  const normalDrop = 100 - (stNormal.rooms[0].furnitureCondition.ac ?? 100);

  const stPrev = createInitialState();
  stPrev.day = 10;
  stPrev.staffHired = true;
  stPrev.risk = { loanBalance: 0, preventiveServiceUntilDay: 16 };
  stPrev.rooms[0].furniture.ac = true;
  stPrev.rooms[0].furnitureCondition = { ac: 100 };
  applyFurnitureWearRoom(stPrev, stPrev.rooms[0], []);
  const prevDrop = 100 - (stPrev.rooms[0].furnitureCondition.ac ?? 100);

  assert.ok(prevDrop < normalDrop, `Keausan preventif (${prevDrop}) harus < normal (${normalDrop})`);
  assert.ok(
    Math.abs(prevDrop / normalDrop - PREVENTIVE_SERVICE_WEAR_SCALE) < 0.15,
    'Rasio keausan preventif harus mendekati 0.35'
  );

  // Saat preventiveActive=true, createRandomComplaintForRoom tidak memunculkan kerusakan darurat
  for (let i = 0; i < 20; i++) {
    const cmp = createRandomComplaintForRoom(stPrev.rooms[0], 10, () => i / 20, 6, {
      preventiveActive: true,
    });
    assert.notEqual(cmp.kind, 'mati_lampu');
    assert.notEqual(cmp.kind, 'plafon_rusak');
    assert.notEqual(cmp.kind, 'ac_bocor');
  }
});

test('Indikator kondisi pintu kamar menampilkan tag kerusakan/keausan secara akurat', () => {
  const st = createInitialState();
  st.day = 4;
  st.rooms[0].tenant = makeDummyTenant('t1', 'Raka');
  st.rooms[0].furniture.kasur = true;
  st.rooms[0].furnitureCondition = { kasur: 95 };

  // Kondisi prima -> null
  assert.equal(getRoomConditionIndicator(st.rooms[0]).tag, null);
  assert.equal(formatRoomDoorDaysLeft(5, null), 'Sisa sewa 5 hari');

  // Mulai aus (<60%)
  st.rooms[0].furnitureCondition.kasur = 45;
  assert.equal(getRoomConditionIndicator(st.rooms[0]).tag, '⚠ Mulai Aus');

  // Rusak (<30%)
  st.rooms[0].furnitureCondition.kasur = 20;
  assert.equal(getRoomConditionIndicator(st.rooms[0]).tag, '🔧 Perlu Servis');

  // Keluhan bocor
  st.rooms[0].tenant!.complaint = {
    id: 'c1',
    kind: 'ac_bocor',
    message: 'AC bocor',
    rewardMoney: 0,
    repairCost: 135_000,
    resolved: false,
  };
  assert.equal(getRoomConditionIndicator(st.rooms[0]).tag, '💧 Bocor');

  // Lampu putus prioritas tertinggi
  st.rooms[0].lampBroken = true;
  const info = getRoomDoorInfo(st, 0);
  assert.ok(info);
  assert.equal(info.conditionTag, '⚡ Lampu Putus');
  assert.equal(formatRoomDoorDaysLeft(info.daysLeft, info.conditionTag), 'Sisa sewa 8 hari · ⚡ Lampu Putus');
});

test('stepRoomDamageVisuals menggerakkan kedipan lampu & tetesan air bocor tanpa alokasi', () => {
  const parent = new THREE.Group();
  const { leakDropsGroup, leakDrops } = createRoomLeakDrops(0, 0, parent);
  assert.equal(leakDrops.length, 3);
  assert.equal(leakDropsGroup.visible, false);

  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x450a0a, emissiveIntensity: 0.22 });
  const darknessBox = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.76 })
  );
  const leakPuddle = new THREE.Mesh(new THREE.CircleGeometry(0.5, 8), new THREE.MeshBasicMaterial());
  const rv = { centerX: 0, baseY: 0, bulbMat, darknessBox, leakPuddle, leakDropsGroup, leakDrops };

  const room = createInitialState().rooms[0];
  room.lampBroken = true;
  const tenant2 = makeDummyTenant('t2', 'Dina');
  tenant2.complaint = {
    id: 'c2',
    kind: 'plafon_rusak',
    message: 'Plafon bocor',
    rewardMoney: 0,
    repairCost: 175_000,
    resolved: false,
  };
  room.tenant = tenant2;
  assert.equal(isRoomLampFaultActive(room), true);
  assert.equal(isRoomLeakActive(room), true);

  leakDropsGroup.visible = true;
  const yBefore = leakDrops[0].position.y;
  stepRoomDamageVisuals(rv, room, 1.37, 0, false);
  assert.notEqual(leakDrops[0].position.y, yBefore);
  assert.ok(bulbMat.emissiveIntensity >= 0.08 && bulbMat.emissiveIntensity <= 0.6);
});

test('Halaman sore Taman/Kolam Mewah & peliharaan meningkatkan aktivitas & bonus kepuasan + review 5★', () => {
  const st = createInitialState();
  st.day = 8;
  st.timeOfDay = 17.2; // Jam sore puncak
  st.upgrades.taman_mewah = true;
  st.upgrades.kolam_mewah = true;
  st.hasPetCat = true;
  st.petCatName = 'Mochi';

  for (let i = 0; i < st.rooms.length; i++) {
    st.rooms[i].tenant = makeDummyTenant(`t${i}`, `Penghuni${i}`, 80);
  }
  updateTenantActivities(st);
  const outdoorCount = st.rooms.filter(
    (r) => r.tenant && (r.tenant.activity === 'garden_bench' || r.tenant.activity === 'chatting_yard')
  ).length;
  assert.ok(outdoorCount >= 1, 'Penghuni harus beraktivitas di halaman sore saat Taman/Kolam Mewah aktif');

  const summary = computeDailyYardPetHarmonyBonus(st);
  assert.equal(summary.satisfactionBonus, 3);
  assert.equal(summary.hasLuxuryYard, true);
  assert.equal(summary.hasPets, true);

  const reviews: Array<{ author: string; stars: number; text: string; tag: string }> = [];
  const events: string[] = [];
  const res = applyDailyYardPetHarmony(
    st,
    (author, stars, text, tag) => reviews.push({ author, stars, text, tag }),
    events,
    () => 0.1 // deterministik memicu review 5★
  );
  assert.equal(res.tenantsBoosted, st.rooms.length);
  assert.equal(res.reviewPosted, true);
  assert.equal(reviews.length, 1);
  assert.equal(reviews[0].stars, 5);
  assert.equal(st.rooms[0].tenant!.satisfaction, 83);

  const warm = getTenantPetWarmReaction('Raka', 'cat', 'Mochi');
  assert.equal(warm.satisfactionDelta, 2);
  assert.ok(warm.floatingText.includes('Raka') && warm.floatingText.includes('Mochi'));

  // Sanitasi nama pet dari karakter HTML agar aman di ringkasan/review
  st.petCatName = '<img src=x onerror=alert(1)>Mochi';
  const htmlEvents: string[] = [];
  const htmlReviews: string[] = [];
  applyDailyYardPetHarmony(
    st,
    (_a, _s, text) => htmlReviews.push(text),
    htmlEvents,
    () => 0.1
  );
  assert.ok(!htmlEvents.join('').includes('<') && !htmlReviews.join('').includes('<'));
});

test('Regresi review: 7 transisi malam penuh, selesaikan keluhan mati_lampu, & cat tidak minta warna sama', () => {
  const st = createInitialState();
  st.day = 5;
  st.staffHired = true;
  st.money = 500_000;
  for (const r of st.rooms) r.lampBroken = false;
  const tenant = makeDummyTenant('t1', 'Budi');
  tenant.complaint = {
    id: 'c-lamp',
    kind: 'mati_lampu',
    message: 'Lampu mati',
    rewardMoney: 0,
    repairCost: 95_000,
    resolved: false,
  };
  st.rooms[0].tenant = tenant;

  const res = runWeeklyPreventiveMaintenance(st);
  assert.equal(res.ok, true);
  assert.equal(res.lampsFixed, 1);
  assert.equal(tenant.complaint.resolved, true);
  assert.equal(st.story?.complaintsResolvedCount, 1);
  assert.equal(res.untilDay, 12);

  // Transisi malam ke-7 (day = 12) masih aktif; malam ke-8 (day = 13) berakhir
  st.day = 12;
  assert.equal(isPreventiveMaintenanceActive(st), true);
  st.day = 13;
  assert.equal(isPreventiveMaintenanceActive(st), false);

  // Kamar yang sudah dicat sage tidak diminta cat sage lagi saat preventif aktif
  st.rooms[0].wallPaint = 'sage';
  const cmp = createRandomComplaintForRoom(st.rooms[0], 10, () => 0.5, 6, { preventiveActive: true });
  assert.equal(cmp.kind, 'paint');
  assert.notEqual(cmp.targetPaint, 'sage');
});
