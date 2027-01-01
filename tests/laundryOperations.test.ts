import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LaundryCustomer } from '../src/types.ts';
import { createInitialState, createDefaultLaundryState, migrateSave } from '../src/game/save/saveState.ts';
import { answerLaundryWa, requestLaundryWa } from '../src/game/economy/laundryWa.ts';
import { tickLaundrySystem } from '../src/game/laundryTick.ts';
import { closeLaundryShop } from '../src/game/core/laundryShop.ts';
import { computeLaundryNetProfit, getLaundryDailyCapacity } from '../src/game/economy/laundryAudit.ts';
import {
  nextLaundryCustomer, nextLaundryMachine, repairPrice, serviceMachine, startLaundryWash,
} from '../src/game/economy/laundryOperations.ts';
import { collectAllDoneLaundryMachines } from '../src/ui/modals/laundryPanelModal.ts';
import { acceptLaundryOrder, laundryOrderRate } from '../src/game/economy/laundryService.ts';
import { machineStatus } from '../src/ui/laundryStatus.ts';

function customer(id: string, seconds?: number): LaundryCustomer {
  return { id, name: id, clothesCount: 3, status: 'waiting_dropoff', shirtColor: 0, pantsColor: 0,
    skinColor: 0, hairColor: 0, isFemale: false, hasHijab: false,
    serviceTier: seconds === undefined ? 'reguler' : 'kilat', deadlineSeconds: seconds };
}

function setup(st = createInitialState('normal')) {
  st.sideBusiness = 'laundry';
  st.laundryStaffHired = true;
  st.timeOfDay = 10;
  const l = st.laundry ??= createDefaultLaundryState();
  const risk = st.risk ??= { loanBalance: 0, laundrySupplies: 3 };
  const alerts: string[] = [];
  const noop = () => {};
  const host = {
    state: st, laundrySyncTimer: 0, world: { isLaundryStaffAtTarget: () => true,
      setLaundryStaffTask: noop, syncMachineProgress: noop, syncState: noop },
    laundryStaffJob: { phase: 'idle' as const, pauseTimer: 0, customerId: null, machineIdx: -1, customerName: '', clothesCount: 0 },
    ensureLaundry: () => l, ensureRisk: () => risk, isLaundryOpen: () => !!l.acceptingOrders,
    spawnLaundryCustomer: noop, getKosAttractivenessDelayFactor: () => 1,
    logBankTx: noop, clampRating: noop, save: noop, toast: (msg: string) => alerts.push(msg),
  };
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) tickLaundrySystem(host, 0.1);
  };
  return { st, l, risk, run, alerts, host };
}

test('Dua mesin tidak bisa memakai stok yang sama dan Kilat terdekat diproses dulu', () => {
  const { l, risk, run, alerts } = setup();
  risk.laundrySupplies = 3;
  l.acceptingOrders = true;
  l.customers.push(customer('A'), customer('B', 50), customer('C', 18));
  run(35);
  assert.equal(l.machines[0].customerId, 'C');
  assert.equal(l.machines[1].status, 'idle');
  assert.equal(risk.laundrySupplies, 0);
  run(150);
  assert.equal(l.todayClothesWashed, 3);
  assert.equal(l.todayCustomersServed, 1);
  assert.equal(alerts.filter(s => s.includes('menipis')).length, 1);
  assert.equal(alerts.filter(s => s.includes('tinggal')).length, 1);
  assert.equal(alerts.filter(s => s.includes('selesai')).length, 1);
  assert.equal(nextLaundryCustomer(l, 2), -1);
});

test('Rini menerima tiga pakaian sebelum upgrade dan menagih Rp15.000 setelah upgrade', () => {
  const { st, l, run } = setup();
  l.acceptingOrders = true;
  const c = customer('A');
  l.customers.push(c);
  run(4);
  assert.equal(c.acceptedPricePerItem, 5000);
  st.upgrades.laundry_mewah = true;
  run(200);
  assert.equal(l.todayCustomersServed, 1);
  assert.equal(l.todayRevenue, 15000);
});

test('Tarif mengikuti saat serah terima, tetap sama setelah reload dan ambil semua', () => {
  const { st, l } = setup();
  const old = customer('A'), queued = customer('B');
  l.acceptingOrders = true;
  l.customers.push(old, queued);
  acceptLaundryOrder(st, old);
  st.upgrades.laundry_mewah = true;
  assert.equal(laundryOrderRate(st, queued), 7000);
  acceptLaundryOrder(st, queued);
  for (const [i, c] of l.customers.entries()) {
    Object.assign(l.machines[i], { status: 'done', customerId: c.id, clothesCount: 3 });
  }
  const saved = migrateSave(JSON.stringify(st))!;
  assert.deepEqual(saved.laundry!.customers.map(c => laundryOrderRate(saved, c)), [5000, 7000]);
  assert.equal(collectAllDoneLaundryMachines(saved, saved.laundry!).totalEarned, 15000 + 21000);
  assert.equal(collectAllDoneLaundryMachines(saved, saved.laundry!).totalEarned, 0);
});

test('Save lama mengunci tarif Kilat saat dimuat dan menghitung tip hanya saat selesai', () => {
  const { st, l } = setup();
  const c = customer('A', 24);
  c.status = 'waiting_pickup';
  l.customers.push(c);
  Object.assign(l.machines[0], { status: 'done', customerId: c.id, clothesCount: 3 });
  const saved = migrateSave(JSON.stringify(st))!;
  saved.upgrades.laundry_mewah = true;
  assert.equal(saved.laundry!.customers[0].acceptedPricePerItem, 7000);
  assert.equal(collectAllDoneLaundryMachines(saved, saved.laundry!).totalEarned, 21000 + 5000);
});

test('Rini melanjutkan cucian setelah pergantian sif, restok dan muat ulang', () => {
  const { st, l, run, risk } = setup();
  risk.laundrySupplies = 3;
  l.acceptingOrders = true;
  l.customers.push(customer('B'));
  run(2);
  assert.equal(l.machines[0].status, 'prep_wash');
  st.timeOfDay = 18;
  run(1);
  closeLaundryShop(l);
  risk.laundrySupplies = 0;
  const save = migrateSave(JSON.stringify(st));
  assert.ok(save);
  const restored = setup(save);
  restored.run(10);
  assert.equal(restored.l.machines[0].status, 'prep_wash');
  restored.risk.laundrySupplies = 10;
  restored.run(180);
  assert.equal(restored.l.todayCustomersServed, 1);
  assert.equal(restored.risk.laundrySupplies, 7);
  assert.equal(restored.l.customers.length, 0);
});

test('Cuci manual, simpan lalu Ambil Semua hanya sekali memotong deterjen dan menghitung telat', () => {
  const { st, l, risk } = setup();
  const m = l.machines[0];
  l.customers.push({ ...customer('A', 0), status: 'waiting_pickup' });
  Object.assign(m, { status: 'prep_wash', customerId: 'A', clothesCount: 3 });
  risk.laundrySupplies = 2;
  assert.equal(startLaundryWash(l, m, risk), false);
  risk.laundrySupplies = 10;
  assert.ok(startLaundryWash(l, m, risk));
  assert.equal(startLaundryWash(l, m, risk), false);
  m.status = 'done';
  const restored = migrateSave(JSON.stringify(st));
  assert.ok(restored?.laundry);
  assert.equal(collectAllDoneLaundryMachines(restored, restored.laundry).servedCount, 1);
  assert.equal(collectAllDoneLaundryMachines(restored, restored.laundry).servedCount, 0);
  assert.equal(restored.risk?.laundrySupplies, 7);
  assert.equal(restored.laundry.todayLate, 1);
});

test('Kerusakan menahan cucian baru, servis tercatat sekali dan mesin aktif tetap bisa selesai', () => {
  const { st, l, risk, run, alerts } = setup();
  l.customers.push(customer('B'));
  l.acceptingOrders = true;
  for (const m of l.machines) m.condition = 29;
  assert.equal(getLaundryDailyCapacity(st), 0);
  run(10);
  assert.equal(l.customers[0].status, 'waiting_dropoff');
  assert.equal(alerts.filter(a => a.includes('servis')).length, 1);
  const m = l.machines[1];
  const cost = repairPrice(m);
  const before = computeLaundryNetProfit(st).netProfit;
  st.money = cost - 1;
  assert.equal(serviceMachine(st, 1, cost), false);
  st.money = cost;
  assert.equal(serviceMachine(st, 1, 0), false);
  assert.ok(serviceMachine(st, 1, cost));
  assert.equal(serviceMachine(st, 1, cost), false);
  assert.equal(st.money, 0);
  assert.equal(computeLaundryNetProfit(st).netProfit, before - cost);
  risk.laundrySupplies = 5;
  run(25);
  assert.equal(m.status, 'washing');
  m.condition = 15;
  assert.equal(serviceMachine(st, 1, repairPrice(m)), false);
  assert.match(machineStatus(st, m), /%.*dtk/);
  run(180);
  assert.equal(l.todayCustomersServed, 1);
});

test('Rini meminta izin sekali per sif, menunggu jawaban, dan menjaga cucian saat tutup', () => {
  const { l, st, run } = setup();
  st.player.gender = 'female';
  st.timeOfDay = 7.99;
  run(1);
  assert.equal(st.whatsappMessages?.length ?? 0, 0);
  st.timeOfDay = 8;
  run(10);
  const open = st.whatsappMessages?.at(-1);
  assert.ok(open && open.laundryPermission === 'open');
  assert.match(open.text, /^Mbak,/);
  assert.equal(l.acceptingOrders, false);
  assert.ok(answerLaundryWa(st, open.id, false));
  assert.equal(l.acceptingOrders, false);
  st.timeOfDay = 11;
  run(1);
  assert.equal(st.whatsappMessages?.length, 1);
  assert.ok(answerLaundryWa(st, open.id, true));
  assert.equal(answerLaundryWa(st, open.id, true), false);
  assert.ok(l.acceptingOrders);
  st.timeOfDay = 18;
  run(10);
  const close = st.whatsappMessages?.at(-1);
  assert.ok(close && close.laundryPermission === 'close');
  assert.match(close.text, /^Mbak,/);
  assert.equal(st.whatsappMessages?.length, 2);
  assert.ok(l.acceptingOrders);
  l.customers.push(customer('A'), { ...customer('B'), status: 'waiting_pickup' });
  const saved = migrateSave(JSON.stringify(st));
  assert.ok(saved?.laundry);
  assert.equal(requestLaundryWa(saved), undefined);
  assert.ok(answerLaundryWa(saved, close.id, true));
  assert.equal(saved.laundry.acceptingOrders, false);
  assert.deepEqual(saved.laundry.customers.map(c => c.id), ['B']);
  saved.day++;
  saved.timeOfDay = 8;
  assert.ok(requestLaundryWa(saved));
});

test('Sapaan Mas, izin kedaluwarsa, mogok dan staf belum direkrut', () => {
  const { st, l, run } = setup();
  st.player.gender = 'male';
  st.player.useIbuKosModel = false;
  st.laundryStaffHired = false;
  run(1);
  assert.equal(requestLaundryWa(st), undefined);
  st.laundryStaffHired = true;
  run(1);
  const msg = st.whatsappMessages?.at(-1);
  assert.ok(msg);
  assert.match(msg.text, /^Mas,/);
  st.staffStrikeDays = { rini: st.day };
  assert.equal(answerLaundryWa(st, msg.id, true), false);
  st.staffStrikeDays = {};
  st.timeOfDay = 18;
  assert.equal(answerLaundryWa(st, msg.id, true), false);
  st.timeOfDay = 9;
  st.day++;
  assert.equal(answerLaundryWa(st, msg.id, true), false);
  assert.equal(l.acceptingOrders, false);
});

test('Izin tutup lebih awal melalui WA bertahan sampai besok', () => {
  const { st, l, run } = setup();
  l.acceptingOrders = true;
  const close = requestLaundryWa(st, true);
  assert.ok(close);
  assert.equal(l.acceptingOrders, true);
  assert.ok(answerLaundryWa(st, close.id, true));
  run(1);
  assert.equal(l.acceptingOrders, false);
  assert.equal(requestLaundryWa(st), undefined);
});

test('Antrean Kilat yang masih bisa tepat waktu didahulukan juga saat penyerahan', () => {
  const { l } = setup();
  l.customers.push(customer('A', 0), customer('B', 20), customer('C', 10));
  l.machines.forEach((m,i) => Object.assign(m, { status: 'done', customerId: l.customers[i].id }));
  assert.equal(nextLaundryMachine(l, 'done'), 2);
  assert.equal(nextLaundryCustomer(l, 0, true), 2);
});

test('Rini berjalan ke mesin dulu dan tidak menimpa tindakan pemain saat sampai', () => {
  const { l, run, host } = setup();
  const c = customer('Ani');
  c.status = 'waiting_pickup';
  l.customers.push(c);
  const m = l.machines[1];
  Object.assign(m, { status: 'washed', customerId: c.id, clothesCount: 3 });
  host.world.isLaundryStaffAtTarget = () => false;
  run(10);
  assert.equal(host.laundryStaffJob.phase, 'to_dryer');
  assert.equal(m.status, 'washed');
  host.world.isLaundryStaffAtTarget = () => true;
  run(1);
  assert.equal(m.status, 'drying');
  m.status = 'washed';
  host.world.isLaundryStaffAtTarget = () => false;
  run(11);
  assert.equal(host.laundryStaffJob.phase, 'to_dryer');
  m.status = 'idle';
  m.customerId = null;
  host.world.isLaundryStaffAtTarget = () => true;
  run(1);
  assert.equal(m.status, 'idle');
  assert.equal(l.todayRevenue, 0);
});
