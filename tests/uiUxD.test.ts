import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { GameState, TenantData } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  getActionRecommendations,
  MAX_ACTION_RECOMMENDATIONS,
} from '../src/game/core/actionRecommendations.ts';
import { renderActionRecommendationsCard } from '../src/ui/phone/actionRecommendationsCard.ts';
import {
  classifyNotificationAction,
  extractRoomIdFromMessage,
} from '../src/ui/notifications/notificationActions.ts';
import {
  createNotificationCenter,
  pushNotification,
  recentHistory,
} from '../src/ui/notifications/notificationCenter.ts';
import { renderNotices } from '../src/ui/phone/hubViews.ts';
import {
  buildDayChangeMoneyReport,
  formatMoneyChangeRow,
} from '../src/game/economy/dayChangeMoneyReport.ts';
import { buildMoneyChangeReportHtml } from '../src/ui/modals/daySummaryModal.ts';
import {
  compareFurnitureUpgrade,
  compareGlobalUpgrade,
  comparePaintUpgrade,
} from '../src/game/economy/upgradeComparison.ts';
import { renderRenovasiApp, renderShopTab } from '../src/ui/phone/shopTab.ts';
import {
  buildRoomBatchOverview,
  planBulkStockInstall,
} from '../src/game/economy/roomBatchManager.ts';
import { renderRoomBatchCard } from '../src/ui/phone/roomBatchCard.ts';
import { renderRoomsTab } from '../src/ui/phone/roomsTab.ts';
import { bulkInstallRoomStockAction, type RoomsActionHost } from '../src/ui/modals/roomsModal.ts';
import { getEligibleRentReminderIndices, getQuickActions } from '../src/game/core/quickActions.ts';
import { renderQuickActionsCard } from '../src/ui/phone/quickActionsCard.ts';
import { renderHomeTab } from '../src/ui/phone/homeTab.ts';
import { getEligibleBillingReminderIndices } from '../src/ui/phone/billingTab.ts';

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 't_uiux_d',
    name: 'Rina',
    archetype: 'karyawan',
    archetypeLabel: 'Karyawan',
    bio: 'Penghuni uji UI/UX',
    wishSummary: 'Kamar nyaman',
    preferredFurniture: [],
    excuse: 'Lagi kerja',
    dailyBudget: 700_000,
    shirtColor: 0x3b82f6,
    pantsColor: 0x1e293b,
    skinColor: 0xf1c27d,
    hairColor: 0x1f2937,
    hasHijab: false,
    hasCap: false,
    needsAC: false,
    wifiSensitive: false,
    messiness: 0.2,
    lateChance: 0.1,
    rentStatus: 'paid',
    daysStayed: 4,
    missedPayments: 0,
    agreedRent: 600_000,
    matchScore: 0,
    trait: 'ramah',
    satisfaction: 75,
    lastSatisfactionDelta: 0,
    ...overrides,
  };
}

function makeRoomsHost(st: GameState, calls: { toasts: string[]; saved: number; rating: number }): RoomsActionHost {
  const risk = st.risk ?? { loanBalance: 0 };
  return {
    currentState: () => st,
    toast: (msg) => {
      calls.toasts.push(msg);
    },
    ensureRisk: () => risk,
    adjustTenantSatisfaction: () => {},
    clampRating: (delta) => {
      calls.rating += delta;
    },
    syncAndSave: () => {
      calls.saved += 1;
    },
  };
}

test('D-31: rekomendasi tindakan mengikuti kondisi kos (prioritas & tombol tujuan)', () => {
  const st = createInitialState();
  st.money = 5_000_000;
  const start = getActionRecommendations(st, 6);
  const startIds = start.map((r) => r.id);
  assert.ok(startIds.includes('broken_lamp'));
  assert.ok(startIds.includes('empty_room_no_bed'));
  assert.ok(
    start.findIndex((r) => r.id === 'broken_lamp') < start.findIndex((r) => r.id === 'empty_room_no_bed'),
    'lampu mati lebih mendesak daripada kamar tanpa kasur'
  );
  const lampRec = start.find((r) => r.id === 'broken_lamp');
  assert.ok(lampRec);
  assert.equal(lampRec.app, 'rooms');
  assert.equal(lampRec.roomId, 103);
  assert.match(lampRec.title, /Ganti lampu Kamar 103/);

  // Kondisi kos bermasalah: nunggak mendesak, keluhan & saldo kurang ikut muncul.
  st.day = 10;
  st.rooms[0].tenant = makeTenant({
    name: 'Rina',
    rentStatus: 'late',
    missedPayments: 2,
    nextBillDay: 8,
    agreedRent: 600_000,
    satisfaction: 70,
  });
  st.rooms[0].tenant.complaint = {
    id: 'c1',
    kind: 'mati_lampu',
    message: 'Lampu kamar mati',
    rewardMoney: 0,
    resolved: false,
  };
  const recs = getActionRecommendations(st, 6);
  const ids = recs.map((r) => r.id);
  assert.equal(ids[0], 'late_rent');
  assert.ok(ids.includes('open_complaint'));
  const late = recs[0];
  assert.equal(late.app, 'billing');
  assert.equal(late.roomId, 101);
  assert.match(late.title, /Rina/);
  assert.match(late.reason, /Menunggak 2×/);
  const complaintRec = recs.find((r) => r.id === 'open_complaint');
  assert.ok(complaintRec);
  assert.equal(complaintRec.app, 'wa');
  assert.match(complaintRec.reason, /Lampu/);
  assert.equal(getActionRecommendations(st, 2).length, 2);
  assert.ok(getActionRecommendations(st, 99).length <= MAX_ACTION_RECOMMENDATIONS);

  const card = renderActionRecommendationsCard(st);
  assert.match(card, /data-action-recs="1"/);
  assert.match(card, /Rekomendasi:/);
  assert.match(card, /data-rec-app="billing" data-rec-room="101"/);
  assert.match(card, /Tagih Rina/);

  // Saldo kurang & stok deterjen menipis menambah rekomendasi keuangan/usaha.
  const st2 = createInitialState();
  st2.day = 10;
  st2.money = 0;
  st2.sideBusiness = 'laundry';
  st2.risk = { ...(st2.risk ?? { loanBalance: 0 }), laundrySupplies: 3 };
  const recs2 = getActionRecommendations(st2, 10);
  assert.ok(recs2.some((r) => r.id === 'cash_shortfall' && r.app === 'bank'));
  assert.ok(recs2.some((r) => r.id === 'laundry_supplies' && r.app === 'usaha'));
});

test('D-32: notifikasi penting menuju tindakan terkait di HP', () => {
  assert.deepEqual(classifyNotificationAction('peringatan', 'Kipas Kamar 102 tinggal 35% — servis preventif'), {
    app: 'rooms',
    label: 'Buka Kamar Kos',
    roomId: 102,
  });
  assert.equal(classifyNotificationAction('sukses', 'Sewa masuk +Rp 500.000')?.app, 'bank');
  assert.equal(classifyNotificationAction('peringatan', '2 tagihan jatuh tempo besok (Rp 950.000)')?.app, 'billing');
  assert.equal(classifyNotificationAction('peringatan', 'Laundry: stok deterjen menipis')?.app, 'usaha');
  assert.equal(classifyNotificationAction('peringatan', 'Keluhan baru dari Rina')?.app, 'wa');
  assert.equal(classifyNotificationAction('info', 'Kabar ringan saja'), null);
  assert.equal(classifyNotificationAction('peringatan', 'Pesan tanpa kata kunci khusus'), null);
  assert.equal(extractRoomIdFromMessage('Kamar 103 lampu mati'), 103);
  assert.equal(extractRoomIdFromMessage('tanpa nomor kamar'), undefined);

  const c = createNotificationCenter();
  const e = pushNotification(c, 'peringatan', 'Kipas Kamar 102 tinggal 35% — servis preventif', 1000);
  assert.ok(e);
  assert.equal(e.action?.app, 'rooms');
  assert.equal(e.action?.roomId, 102);
  const html = renderNotices(recentHistory(c, 10));
  assert.match(html, /data-map-room="102"/);
  assert.match(html, /Buka Kamar Kos/);

  const c2 = createNotificationCenter();
  pushNotification(c2, 'peringatan', '2 tagihan jatuh tempo besok (Rp 950.000)', 1000);
  const html2 = renderNotices(recentHistory(c2, 10));
  assert.match(html2, /Buka Tagihan/);
  assert.match(html2, /data-app="billing"/);

  // Riwayat lama tanpa `action` tetap diklasifikasi saat dirender.
  const html3 = renderNotices([{ level: 'peringatan', message: 'Saldo diprediksi kurang' }]);
  assert.match(html3, /Buka m-Banking/);
  // Tingkat info tetap tanpa tombol aksi.
  const html4 = renderNotices([{ level: 'info', message: 'Info ringan' }]);
  assert.equal(html4.includes('phone-notice-action'), false);
});

test('D-33: rincian perubahan uang saat pergantian hari', () => {
  const st = createInitialState();
  st.day = 4;
  st.money = 1_250_000;
  st.bankHistory = [
    { id: 't1', day: 3, title: 'Sewa Kamar 101', amount: 600_000, category: 'sewa' },
    { id: 't2', day: 3, title: 'Beli stok deterjen', amount: -150_000, category: 'belanja' },
    { id: 't3', day: 3, title: 'Cucian Laundry', amount: 45_000, category: 'usaha' },
    { id: 't4', day: 2, title: 'Sewa lama', amount: 500_000, category: 'sewa' },
  ];
  const report = buildDayChangeMoneyReport(st, 3);
  assert.equal(report.day, 3);
  assert.equal(report.txCount, 3);
  assert.equal(report.income, 645_000);
  assert.equal(report.expense, 150_000);
  assert.equal(report.net, 495_000);
  assert.equal(report.incomeCount, 2);
  assert.equal(report.expenseCount, 1);
  assert.equal(report.balanceAfter, 1_250_000);
  assert.equal(report.balanceBefore, 1_250_000 - 495_000);
  assert.equal(report.topIncomeTitle, 'Sewa Kamar 101');
  assert.equal(report.topExpenseTitle, 'Beli stok deterjen');
  assert.equal(report.rows.length, 3);
  const sewaRow = report.rows.find((r) => r.category === 'sewa');
  assert.ok(sewaRow);
  assert.equal(sewaRow.income, 600_000);
  assert.equal(sewaRow.count, 1);
  assert.equal(report.rows[0].category, 'sewa');
  assert.match(report.summary, /Uang naik \+Rp 495\.000/);
  assert.match(report.summary, /Sewa Kamar 101/);
  assert.match(report.advice, /Arus kas sehat/);
  assert.equal(formatMoneyChangeRow(sewaRow), 'Sewa kamar: +Rp 600.000 (1×)');
  const mixed = { category: 'lainnya' as const, label: 'Lain-lain', income: 10_000, expense: 5_000, net: 5_000, count: 2 };
  assert.equal(formatMoneyChangeRow(mixed), 'Lain-lain: +Rp 10.000 / −Rp 5.000 (2×)');

  const html = buildMoneyChangeReportHtml(report);
  assert.match(html, /Rincian Perubahan Uang Hari 3/);
  assert.match(html, /Saldo sebelum → sesudah/);
  assert.match(html, /Rp 755\.000/);
  assert.match(html, /Rp 1\.250\.000/);

  // Hari tanpa mutasi tetap dijelaskan & tidak menampilkan saldo palsu.
  const empty = buildDayChangeMoneyReport(st, 1);
  assert.equal(empty.txCount, 0);
  assert.match(empty.summary, /Belum ada mutasi tercatat di Hari 1/);
  const emptyHtml = buildMoneyChangeReportHtml(empty);
  assert.match(emptyHtml, /Rincian Perubahan Uang Hari 1/);
  assert.equal(emptyHtml.includes('Saldo sebelum → sesudah'), false);
});

test('D-34: perbandingan kondisi sebelum & sesudah upgrade', () => {
  const st = createInitialState();
  st.money = 9_000_000;
  const room = st.rooms[0];

  const furn = compareFurnitureUpgrade(st, room, 'ac');
  assert.ok(furn.rows.length >= 1);
  assert.match(furn.line, /📊 Sebelum → Sesudah: Sewa /);
  const rentRow = furn.rows.find((r) => r.label === 'Sewa');
  assert.ok(rentRow);
  const beforeRent = Number(rentRow.before.replace(/[^\d]/g, ''));
  const afterRent = Number(rentRow.after.replace(/[^\d]/g, ''));
  assert.ok(afterRent > beforeRent, 'sewa kamar naik setelah AC dipasang');
  assert.equal(rentRow.better, true);
  assert.ok(furn.rows.some((r) => r.label === 'Rating'));
  // Furnitur yang sudah terpasang tidak punya perbandingan lagi.
  assert.equal(compareFurnitureUpgrade(st, room, 'kasur').line, '');

  const paint = comparePaintUpgrade(st, room, 'biru');
  assert.match(paint.line, /Sewa Rp/);
  assert.equal(comparePaintUpgrade(st, room, 'krem').line, '');

  const floor2 = compareGlobalUpgrade(st, 'lantai_2');
  assert.ok(floor2.rows.some((r) => r.label === 'Kamar' && r.before === '3' && r.after === '6'));
  assert.ok(floor2.rows.some((r) => r.label === 'Sewa 10 hari' && r.better));
  assert.match(floor2.line, /Kamar 3 → 6/);

  const laundry = compareGlobalUpgrade(st, 'laundry_mewah');
  assert.ok(laundry.rows.some((r) => r.label === 'Tarif laundry/pcs' && /5\.000/.test(r.before) && /7\.000/.test(r.after)));
  assert.ok(laundry.rows.some((r) => r.label === 'Antrean laundry' && r.better));

  const filter = compareGlobalUpgrade(st, 'filter_tandon');
  assert.ok(filter.rows.some((r) => r.label === 'Keausan kamar mandi' && r.after === '55%'));

  // Panel Surya: hemat listrik 40% saat ada AC terisi.
  const st2 = createInitialState();
  st2.rooms[0].furniture.ac = true;
  st2.rooms[0].tenant = makeTenant({ name: 'Rina', rentStatus: 'paid' });
  const solar = compareGlobalUpgrade(st2, 'panel_surya');
  const elecRow = solar.rows.find((r) => r.label === 'Listrik harian');
  assert.ok(elecRow);
  assert.match(elecRow.before, /3\.500/);
  assert.match(elecRow.after, /2\.100/);
  assert.equal(elecRow.better, true);

  // Upgrade yang sudah dimiliki tidak menampilkan perbandingan.
  st.upgrades.taman_mewah = true;
  assert.equal(compareGlobalUpgrade(st, 'taman_mewah').line, '');

  const shopHtml = renderShopTab(st, {
    shopCategory: 'furnitur',
    shopRoomIdx: 0,
    renovasiFilter: 'all',
    showShopGuide: false,
  });
  assert.match(shopHtml, /📊 Sebelum → Sesudah/);
  const paintHtml = renderShopTab(st, {
    shopCategory: 'dekor_cat',
    shopRoomIdx: 0,
    renovasiFilter: 'all',
    showShopGuide: false,
  });
  assert.match(paintHtml, /phone-paint-compare/);
  const renovHtml = renderRenovasiApp(st, {
    shopCategory: 'furnitur',
    shopRoomIdx: 0,
    renovasiFilter: 'all',
    showShopGuide: false,
  });
  assert.match(renovHtml, /📊 Sebelum → Sesudah/);
});

test('D-35: pengelolaan semua kamar sekaligus (ringkasan, rencana stok, aksi massal)', () => {
  const st = createInitialState();
  st.rooms[0].tenant = makeTenant({ name: 'Rina', rentStatus: 'late', nextBillDay: st.day - 1 });
  st.rooms[0].furnitureCondition = { kasur: 20 };
  let overview = buildRoomBatchOverview(st);
  assert.equal(overview.total, 3);
  assert.equal(overview.occupied, 1);
  assert.equal(overview.empty, 2);
  assert.equal(overview.late, 1);
  assert.equal(overview.brokenLamps, 1);
  assert.equal(overview.damagedFurniture, 1);
  assert.equal(overview.needsBed, 2);
  assert.match(overview.summary, /3 kamar/);
  assert.match(overview.summary, /1 nunggak/);
  assert.match(overview.summary, /1 lampu mati/);
  assert.equal(overview.rows[0].tenantName, 'Rina');
  assert.equal(overview.rows[2].lampBroken, true);
  assert.equal(overview.rows[1].needsBed, true);

  st.inventory.kasur = 2;
  const plan = planBulkStockInstall(st);
  assert.equal(plan.totalItems, 2);
  assert.equal(plan.roomsTouched, 2);
  assert.deepEqual(
    plan.steps.map((s) => [s.roomId, s.furnitureId]),
    [
      [102, 'kasur'],
      [103, 'kasur'],
    ]
  );

  const calls = { toasts: [] as string[], saved: 0, rating: 0 };
  bulkInstallRoomStockAction(makeRoomsHost(st, calls));
  assert.equal(st.inventory.kasur, 0);
  assert.equal(st.rooms[1].furniture.kasur, true);
  assert.equal(st.rooms[2].furniture.kasur, true);
  assert.equal(calls.saved, 1);
  assert.match(calls.toasts[0], /2 stok furnitur terpasang ke 2 kamar sekaligus/);
  overview = buildRoomBatchOverview(st);
  assert.equal(overview.needsBed, 0);
  assert.equal(overview.ready, 2);

  // Tanpa stok: aksi massal memberi tahu & tidak menyimpan save.
  const callsEmpty = { toasts: [] as string[], saved: 0, rating: 0 };
  bulkInstallRoomStockAction(makeRoomsHost(st, callsEmpty));
  assert.equal(callsEmpty.saved, 0);
  assert.match(callsEmpty.toasts[0], /Tidak ada stok furnitur/);

  // Stok kipas baru tetap bisa dipasang massal ke kamar yang belum punya.
  st.inventory.kipas = 1;
  const cardHtml = renderRoomBatchCard(st);
  assert.match(cardHtml, /data-room-batch="1"/);
  assert.match(cardHtml, /Kelola Semua Kamar \(3\)/);
  assert.match(cardHtml, /data-batch-install="1"/);
  assert.match(cardHtml, /data-batch-remind="1"/);
  assert.match(cardHtml, /data-batch-maintain="1"/);
  assert.match(cardHtml, /data-batch-room="101"/);
  assert.match(cardHtml, /Fokus ke Kamar 101/);
  const roomsHtml = renderRoomsTab(st);
  assert.match(roomsHtml, /data-room-batch="1"/);
  assert.match(roomsHtml, /data-batch-install="1"/);
});

test('D-36: aksi cepat sesuai kondisi & hemat klik', () => {
  const st = createInitialState();
  st.timeOfDay = 9;
  const morning = getQuickActions(st);
  assert.equal(morning.some((a) => a.id === 'sweep'), true);
  assert.equal(morning.some((a) => a.id === 'water'), false);
  const sweep = morning.find((a) => a.id === 'sweep');
  assert.ok(sweep);
  assert.equal(sweep.icon, '🧹');

  st.timeOfDay = 15;
  const afternoon = getQuickActions(st);
  assert.equal(afternoon.some((a) => a.id === 'sweep'), false);
  assert.equal(afternoon.some((a) => a.id === 'water'), true);

  st.rooms[0].tenant = makeTenant({ name: 'Rina', rentStatus: 'due', nextBillDay: st.day });
  st.rooms[0].furnitureCondition = { kasur: 20 };
  st.sideBusiness = 'laundry';
  st.risk = { ...(st.risk ?? { loanBalance: 0 }), laundrySupplies: 2 };
  const full = getQuickActions(st);
  const ids = full.map((a) => a.id);
  assert.ok(full.every(action => !/kopi/i.test(action.label)));
  assert.ok(ids.includes('chase_rent'));
  assert.ok(ids.includes('bulk_maintain'));
  assert.ok(ids.includes('buy_supplies'));
  const chase = full.find((a) => a.id === 'chase_rent');
  assert.ok(chase);
  assert.equal(chase.count, 1);
  assert.match(chase.label, /Tagih \(1\)/);
  const supplies = full.find((a) => a.id === 'buy_supplies');
  assert.ok(supplies);
  assert.match(supplies.hint, /tinggal 2 pcs/);
  assert.deepEqual(getEligibleRentReminderIndices(st), getEligibleBillingReminderIndices(st));

  st.money = 0;
  const broke = getQuickActions(st);
  assert.equal(broke.find((a) => a.id === 'bulk_maintain')?.disabled, true);
  assert.equal(broke.find((a) => a.id === 'buy_supplies')?.disabled, true);

  const html = renderQuickActionsCard(st);
  assert.match(html, /data-quick-actions="1"/);
  assert.match(html, /data-quick-action="chase_rent"/);
  // Sapu, siram, kopi, & servis tidak lagi ditawarkan di Beranda HP.
  for (const hidden of ['sweep', 'water', 'coffee', 'bulk_maintain']) {
    assert.doesNotMatch(html, new RegExp(`data-quick-action="${hidden}"`));
  }
  const home = renderHomeTab(st, { phoneTheme: 'daylight', showPhoneGuide: false });
  assert.match(home, /data-quick-actions="1"/);
  assert.match(home, /data-quick-action="buy_supplies"/);
  assert.doesNotMatch(home, /data-quick-action="water"/);
});

test('D: wiring kartu rekomendasi, aksi cepat, aksi massal kamar, & notifikasi terpasang', () => {
  const actionsSrc = readFileSync(resolve('src/ui/phone/screenActions.ts'), 'utf8');
  assert.ok(actionsSrc.includes("pick('[data-quick-action]')"));
  assert.ok(actionsSrc.includes("host.cb.onTapDailyTask?.(id)"));
  assert.ok(actionsSrc.includes("pick('[data-batch-install]')"));
  assert.ok(actionsSrc.includes("pick('[data-batch-remind]')"));
  assert.ok(actionsSrc.includes("pick('[data-batch-maintain]')"));
  assert.ok(actionsSrc.includes('host.cb.onRoomsBulkInstall?.()'));

  const callbacksSrc = readFileSync(resolve('src/ui/phone/phoneCallbacks.ts'), 'utf8');
  assert.ok(callbacksSrc.includes('onRoomsBulkInstall: () => bulkInstallRoomStockAction(actionHost)'));

  const homeSrc = readFileSync(resolve('src/ui/phone/homeTab.ts'), 'utf8');
  assert.ok(homeSrc.includes('renderQuickActionsCard(st)'));
  assert.ok(homeSrc.includes('renderActionRecommendationsCard(st)'));

  const roomsSrc = readFileSync(resolve('src/ui/phone/roomsTab.ts'), 'utf8');
  assert.ok(roomsSrc.includes('renderRoomBatchCard(st)'));

  const modalSrc = readFileSync(resolve('src/ui/modals/daySummaryModal.ts'), 'utf8');
  assert.ok(modalSrc.includes('buildDayChangeMoneyReport(st, prevDay)'));
  assert.ok(modalSrc.includes('buildMoneyChangeReportHtml(moneyReport)'));

  const uiSrc = readFileSync(resolve('src/ui/phone/JuraganPhoneUI.ts'), 'utf8');
  assert.ok(uiSrc.includes('NotificationAction'));
});

test('Anggaran 10 hari di Toko dan Renovasi mengikuti kas tanpa memblokir belanja', () => {
  const st = createInitialState();
  const view = { shopCategory: 'furnitur', shopRoomIdx: 0, renovasiFilter: 'all', showShopGuide: false } as const;
  assert.doesNotMatch(renderShopTab(st, view), /data-shop-reserve/);
  st.rooms[0].tenant = makeTenant({ name: 'Rina', rentStatus: 'paid' });
  st.money = 0;
  for (const render of [renderShopTab, renderRenovasiApp]) {
    assert.match(render(st, view), /Cadangan kurang/);
    st.money = 10_000_000;
    assert.match(render(st, view), /Anggaran belanja/);
    st.money = 0;
  }
  st.testMode = true;
  assert.doesNotMatch(renderShopTab(st, view), /data-shop-reserve/);
});

test('8C: notifikasi yang menyebut banyak konteks menuju tindakan spesifik', () => {
  assert.equal(classifyNotificationAction('peringatan', 'Keluhan bayar sewa kamar 102')?.app, 'wa');
  assert.equal(classifyNotificationAction('peringatan', 'Paket Kamar 101 tiba')?.app, 'shop');
  assert.equal(classifyNotificationAction('peringatan', 'WiFi rusak')?.app, 'peta');
  assert.equal(classifyNotificationAction('peringatan', 'Cuaca badai')?.app, 'cuaca');
  assert.match(renderNotices([{level: 'peringatan', message: 'Tagihan Kamar 201 telat'}]), /data-rec-app="billing" data-rec-room="201"/);
});
