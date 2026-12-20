import assert from 'node:assert/strict';
import test from 'node:test';
import { generateProspectiveTenant } from '../src/data/data.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  LAUNDRY_KILAT_RATE_MULTIPLIER,
  LAUNDRY_RAIN_SPAWN_DELAY_MULT,
  applyTenantLaundryReward,
  getLaundrySpawnDelayMultiplier,
  laundryPricePerItem,
  pickLaundryServiceTier,
  pickTenantLaundrySubscriber,
} from '../src/game/economy/laundryService.ts';
import {
  ROOM_LAMP_REPAIR_COST,
  computeBulkRoomMaintenanceSummary,
  computeRoomClass,
  getHighestAvailableRoomClass,
  performBulkRoomMaintenance,
} from '../src/game/economy/roomRent.ts';
import { renderHomeTab, renderOperationalSummaryCard } from '../src/ui/phone/homeTab.ts';
import { buildRoomsListHtml } from '../src/ui/modals/roomsModal.ts';
import { ensureActiveCommunityOrder } from '../src/game/sideZone/communityOrderRules.ts';

test('#6 Laundry: tarif Reguler vs Kilat, lonjakan hujan, langganan penghuni, & bonus kepuasan/sewa', () => {
  const regStd = laundryPricePerItem(false, 'reguler');
  const kilatStd = laundryPricePerItem(false, 'kilat');
  assert.equal(laundryPricePerItem(false), regStd);
  assert.ok(kilatStd > regStd);
  assert.equal(kilatStd % 1_000, 0);
  assert.equal(kilatStd, Math.round((regStd * LAUNDRY_KILAT_RATE_MULTIPLIER) / 1_000) * 1_000);

  const regLux = laundryPricePerItem(true, 'reguler');
  const kilatLux = laundryPricePerItem(true, 'kilat');
  assert.ok(kilatLux > regLux);
  assert.equal(kilatLux % 1_000, 0);

  assert.equal(getLaundrySpawnDelayMultiplier('rain'), LAUNDRY_RAIN_SPAWN_DELAY_MULT);
  assert.equal(getLaundrySpawnDelayMultiplier('sunny'), 1);
  assert.equal(pickLaundryServiceTier('rain', () => 0.4), 'kilat');
  assert.equal(pickLaundryServiceTier('sunny', () => 0.4), 'reguler');
  assert.equal(pickLaundryServiceTier('sunny', () => 0.2), 'kilat');

  const st = createInitialState();
  assert.equal(pickTenantLaundrySubscriber(st, new Set(), () => 0.1), null);

  const tenant = generateProspectiveTenant(false);
  tenant.satisfaction = 70;
  tenant.rentStatus = 'late';
  st.rooms[0].tenant = tenant;

  const sub = pickTenantLaundrySubscriber(st, new Set(), () => 0.1);
  assert.ok(sub !== null);
  assert.equal(sub.roomId, st.rooms[0].id);
  assert.equal(sub.name, tenant.name);
  assert.equal(
    pickTenantLaundrySubscriber(st, new Set([tenant.name]), () => 0.1),
    null
  );

  const reward = applyTenantLaundryReward(st, st.rooms[0].id);
  assert.equal(reward.applied, true);
  assert.equal(reward.satisfactionAfter, 78);
  assert.equal(reward.rentImproved, true);
  assert.equal(st.rooms[0].tenant?.satisfaction, 78);
  assert.equal(st.rooms[0].tenant?.rentStatus, 'due');

  // Penghuni yang sudah mencicil sebagian sewa tetap berstatus 'late' agar sisa cicilan tidak tertagih penuh lagi
  tenant.rentStatus = 'late';
  tenant.partialRentPaid = 200_000;
  const partialReward = applyTenantLaundryReward(st, st.rooms[0].id);
  assert.equal(partialReward.applied, true);
  assert.equal(partialReward.rentImproved, false);
  assert.equal(tenant.rentStatus, 'late');

  const noop = applyTenantLaundryReward(st, undefined);
  assert.equal(noop.applied, false);
});

test('#7 Kelas Kamar otomatis (Ekonomis/Nyaman/VIP), segmen calon penyewa, & Aksi Massal', () => {
  const st = createInitialState();
  const r0 = st.rooms[0];
  assert.equal(computeRoomClass(r0).id, 'ekonomis');

  Object.assign(r0.furniture, { kasur: true, kipas: true, meja: true, lemari: true, karpet: true });
  r0.wallPaint = 'sage';
  assert.equal(computeRoomClass(r0).id, 'nyaman');

  Object.assign(r0.furniture, {
    kasur_mewah: true,
    ac: true,
    meja_bagus: true,
    lemari: true,
    shower: true,
    wastafel: true,
    karpet: true,
  });
  r0.wallPaint = 'modern';
  assert.equal(computeRoomClass(r0).id, 'vip');

  assert.equal(getHighestAvailableRoomClass(st.rooms), 'vip');
  const vipProspect = generateProspectiveTenant(true, [300_000, 900_000], [], 'vip');
  assert.ok(['wfh', 'kreator', 'desainer', 'karyawan'].includes(vipProspect.archetype));
  assert.ok(vipProspect.dailyBudget >= 900_000);

  const ecoProspect = generateProspectiveTenant(false, [350_000], [], 'ekonomis');
  assert.ok(['mahasiswa', 'anak_rantau'].includes(ecoProspect.archetype));

  // Aksi Massal: perbaiki semua barang aus & lampu putus sekaligus
  for (const room of st.rooms) room.lampBroken = false;
  r0.furnitureCondition = { kasur_mewah: 20, ac: 15 };
  r0.lampBroken = true;
  const t = generateProspectiveTenant(true);
  t.satisfaction = 65;
  r0.tenant = t;

  const summary = computeBulkRoomMaintenanceSummary(st);
  assert.equal(summary.brokenFurnitureCount, 2);
  assert.equal(summary.brokenLampCount, 1);
  assert.equal(summary.totalItems, 3);
  assert.ok(summary.totalCost > ROOM_LAMP_REPAIR_COST);

  st.money = 10_000;
  const failRes = performBulkRoomMaintenance(st);
  assert.equal(failRes.ok, false);
  assert.match(failRes.reason ?? '', /Saldo belum cukup/);

  st.money = 5_000_000;
  const beforeSpent = st.totalSpent ?? 0;
  const okRes = performBulkRoomMaintenance(st);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.repairedFurniture, 2);
  assert.equal(okRes.fixedLamps, 1);
  assert.equal(r0.lampBroken, false);
  assert.equal(r0.furnitureCondition?.ac, 100);
  assert.equal(r0.tenant?.satisfaction, 71);
  assert.equal(st.totalSpent, beforeSpent + okRes.totalCost);

  const modalHtml = buildRoomsListHtml(st, st.risk!);
  assert.match(modalHtml, /Kelas VIP/);
  assert.match(modalHtml, /Remote Worker/);
});

test('#10 & QA Fix: Beranda HP punya ikon Tugas & Album (data-app="tugas") + Kartu Ringkasan Operasional', () => {
  const st = createInitialState();
  st.day = 3;
  st.sideBusiness = 'laundry';
  st.laundry = {
    held: null,
    todayCustomersServed: 0,
    todayClothesWashed: 0,
    todayRevenue: 0,
    totalRevenue: 0,
    machines: [
      { status: 'done', progress: 1, clothesCount: 4, customerId: 'c1', customerName: 'Budi' },
      { status: 'idle', progress: 0, clothesCount: 0, customerId: null, customerName: '' },
    ],
    customers: [
      {
        id: 'c1',
        name: 'Budi',
        clothesCount: 4,
        status: 'waiting_pickup',
        serviceTier: 'kilat',
        deadlineSeconds: 50,
        shirtColor: 0x336699,
        pantsColor: 0x222222,
        skinColor: 0xf1c27d,
        hairColor: 0x221100,
        isFemale: false,
        hasHijab: false,
      },
    ],
  };
  st.risk!.laundrySupplies = 5;

  const t = generateProspectiveTenant(false);
  t.rentStatus = 'due';
  t.complaint = {
    id: 'cmp1',
    kind: 'pipa_bocor',
    message: 'Kran kamar mandi menetes',
    rewardMoney: 40_000,
    repairCost: 25_000,
    resolved: false,
  };
  st.rooms[0].tenant = t;

  // Penuhi pesanan komunitas aktif agar badge angka di ikon Tugas & Album menyala
  const order = ensureActiveCommunityOrder(st);
  st.leftLotGarden = {
    plots: [],
    harvestStock: {
      kangkung: 10,
      cabai: 10,
      tomat: 10,
      jagung: 10,
      sawi: 10,
      wortel: 10,
    },
    totalHarvested: 0,
  };
  if (order.requirements.some((req) => req.kind === 'fish')) {
    const fishReq = order.requirements.find((req) => req.kind === 'fish');
    if (fishReq && fishReq.kind === 'fish') {
      st.leftLotFishing = {
        lastFishedDay: st.day,
        castsToday: fishReq.qty,
        totalCaught: fishReq.qty,
        fishStock: { [fishReq.itemId]: fishReq.qty },
      };
    }
  }

  const html = renderHomeTab(st, { phoneTheme: 'daylight', showPhoneGuide: false });
  assert.match(html, /data-app="tugas"/);
  assert.match(html, /Tugas &amp; Album|Tugas/);
  assert.match(html, /data-ops-summary="1"/);
  assert.match(html, /Ringkasan Operasional/);
  assert.match(html, /Blok A 1\/3/);
  assert.match(html, /1 selesai/);
  assert.match(html, /1 antre/);
  assert.match(html, /Deterjen <b>5 pcs<\/b> ⚠️/);

  const opsCard = renderOperationalSummaryCard(st, 1, 2);
  assert.match(opsCard, /data-app="billing"/);
  assert.match(opsCard, /data-app="wa"/);
  assert.match(opsCard, /data-app="tugas"/);
  assert.match(opsCard, /data-app="bank"/);
});
