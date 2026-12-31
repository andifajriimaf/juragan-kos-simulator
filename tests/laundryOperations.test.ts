import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LaundryCustomer } from '../src/types.ts';
import { createInitialState, createDefaultLaundryState, migrateSave } from '../src/game/save/saveState.ts';
import { tickLaundrySystem } from '../src/game/laundryTick.ts';
import { closeLaundryShop } from '../src/game/core/laundryShop.ts';
import { computeLaundryNetProfit, getLaundryDailyCapacity } from '../src/game/economy/laundryAudit.ts';
import {
  nextLaundryCustomer, nextLaundryMachine, repairPrice, serviceMachine, startLaundryWash, syncLaundrySchedule,
} from '../src/game/economy/laundryOperations.ts';
import { collectAllDoneLaundryMachines } from '../src/ui/modals/laundryPanelModal.ts';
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
  return { st, l, risk, run, alerts };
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

test('Jadwal opsional mengikuti sif dan menghormati papan manual sampai batas berikutnya', () => {
  const { l, st, run } = setup();
  run(1);
  assert.equal(l.acceptingOrders, false);
  l.autoSchedule = true;
  run(1);
  assert.ok(l.acceptingOrders);
  closeLaundryShop(l);
  run(10);
  assert.equal(l.acceptingOrders, false);
  st.timeOfDay = 18;
  run(1);
  assert.equal(syncLaundrySchedule(l, true), true);
  assert.equal(syncLaundrySchedule(l, false), true);
  assert.equal(l.acceptingOrders, false);
});

test('Antrean Kilat yang masih bisa tepat waktu didahulukan juga saat penyerahan', () => {
  const { l } = setup();
  l.customers.push(customer('A', 0), customer('B', 20), customer('C', 10));
  l.machines.forEach((m,i) => Object.assign(m, { status: 'done', customerId: l.customers[i].id }));
  assert.equal(nextLaundryMachine(l, 'done'), 2);
  assert.equal(nextLaundryCustomer(l, 0, true), 2);
});
