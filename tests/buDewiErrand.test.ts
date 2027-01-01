import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  acceptWaBuDewiRequest,
  cancelAcceptedBuDewiOrder,
  cleanupBuDewiOrderForVacatedRoom,
  computeBuDewiDeliveryPayout,
  declineWaBuDewiRequest,
  evaluateBuDewiDeadline,
  settleBuDewiDelivery,
  trySpawnWaBuDewiRequest,
} from '../src/game/economy/buDewiErrand.ts';
import { computeHudAlerts } from '../src/game/economy/roomRent.ts';
import type { GameState } from '../src/types.ts';

function makeStateWithTenant(): GameState {
  const st = createInitialState('normal');
  st.day = 4;
  st.timeOfDay = 18.5;
  st.money = 500_000;
  st.rooms[0].tenant = {
    id: 't_raka',
    name: 'Raka',
    archetype: 'mahasiswa',
    archetypeLabel: 'Mahasiswa',
    bio: 'Mahasiswa tenang',
    wishSummary: 'Kasur nyaman',
    preferredFurniture: [],
    excuse: 'Lagi nunggu transferan',
    dailyBudget: 500_000,
    shirtColor: 0x2563eb,
    pantsColor: 0x1e293b,
    skinColor: 0xf1c27d,
    hairColor: 0x1e1b18,
    hasHijab: false,
    hasCap: false,
    needsAC: false,
    wifiSensitive: false,
    messiness: 0.2,
    lateChance: 0.1,
    rentStatus: 'paid',
    daysStayed: 3,
    missedPayments: 0,
    agreedRent: 450_000,
    nextBillDay: 10,
    matchScore: 1,
    satisfaction: 78,
    activity: 'in_room',
  };
  return st;
}

test('WA Bu Dewi request spawns only in 17:00-20:30 for calm paid tenant without transferring cash yet', () => {
  const st = makeStateWithTenant();
  st.timeOfDay = 16.5;
  assert.equal(trySpawnWaBuDewiRequest(st, (b) => b, () => 0), null);

  st.timeOfDay = 18.5;
  const startMoney = st.money;
  const req = trySpawnWaBuDewiRequest(st, (b) => b, () => 0);
  assert.ok(req);
  assert.equal(st.money, startMoney);
  assert.equal(st.buDewiOrder?.status, 'pending_wa');
  assert.equal(st.buDewiOrder?.paidUpfront, false);
  assert.equal(st.buDewiOrder?.viaWa, true);
  // HUD should not show "Beli Titipan" before player accepts WA
  assert.equal(computeHudAlerts(st).buDewiStatus, 'none');

  // Cannot spawn a second request on the same day
  assert.equal(trySpawnWaBuDewiRequest(st, (b) => b, () => 0), null);
});

test('WA Bu Dewi request skips late/unhappy/complaint tenants', () => {
  const st = makeStateWithTenant();
  st.rooms[0].tenant!.rentStatus = 'late';
  assert.equal(trySpawnWaBuDewiRequest(st, (b) => b, () => 0), null);

  st.rooms[0].tenant!.rentStatus = 'paid';
  st.rooms[0].tenant!.satisfaction = 25;
  assert.equal(trySpawnWaBuDewiRequest(st, (b) => b, () => 0), null);
});

test('Accepting WA transfers upfront food cost and activates HUD; declining leaves money & satisfaction untouched', () => {
  const st1 = makeStateWithTenant();
  const req1 = trySpawnWaBuDewiRequest(st1, (b) => b, () => 0)!;
  const moneyBefore = st1.money;
  const acc = acceptWaBuDewiRequest(st1, req1.roomIndex);
  assert.ok(acc?.ok);
  assert.equal(st1.money, moneyBefore + req1.cost);
  assert.equal(st1.buDewiOrder?.status, 'accepted');
  assert.equal(st1.buDewiOrder?.paidUpfront, true);
  assert.equal(st1.buDewiOrder?.viaWa, true);
  assert.equal(computeHudAlerts(st1).buDewiStatus, 'buy');

  const st2 = makeStateWithTenant();
  const req2 = trySpawnWaBuDewiRequest(st2, (b) => b, () => 0)!;
  const moneyBefore2 = st2.money;
  const satBefore2 = st2.rooms[0].tenant!.satisfaction;
  const dec = declineWaBuDewiRequest(st2, req2.roomIndex);
  assert.ok(dec);
  assert.equal(st2.buDewiOrder, null);
  assert.equal(st2.money, moneyBefore2);
  assert.equal(st2.rooms[0].tenant!.satisfaction, satBefore2);
});

test('Cancelling accepted order before buying refunds upfront cash and blocks if already bought or broke', () => {
  const st = makeStateWithTenant();
  const req = trySpawnWaBuDewiRequest(st, (b) => b, () => 0)!;
  acceptWaBuDewiRequest(st, req.roomIndex);

  // Insufficient funds guard
  st.money = 1_000;
  const failFunds = cancelAcceptedBuDewiOrder(st, req.roomIndex);
  assert.equal(failFunds.ok, false);
  if (!failFunds.ok) assert.equal(failFunds.reason, 'insufficient_funds');

  // Normal cancel refunds exact cost
  st.money = 100_000;
  const okCancel = cancelAcceptedBuDewiOrder(st, req.roomIndex);
  assert.equal(okCancel.ok, true);
  if (okCancel.ok) assert.equal(okCancel.refunded, req.cost);
  assert.equal(st.money, 100_000 - req.cost);
  assert.equal(st.buDewiOrder, null);
});

test('21:30 deadline expires pending WA silently, refunds unbought accepted order, and keeps picked-up order with 50% tip', () => {
  // 1) Pending WA past 21:30 -> silent expire
  const stPending = makeStateWithTenant();
  trySpawnWaBuDewiRequest(stPending, (b) => b, () => 0);
  stPending.timeOfDay = 21.55;
  const r1 = evaluateBuDewiDeadline(stPending);
  assert.equal(r1.kind, 'expired_pending_wa');
  assert.equal(stPending.buDewiOrder, null);

  // 2) Accepted & unbought past 21:30 -> auto-refund & -4% sat
  const stUnbought = makeStateWithTenant();
  const req2 = trySpawnWaBuDewiRequest(stUnbought, (b) => b, () => 0)!;
  acceptWaBuDewiRequest(stUnbought, req2.roomIndex);
  const moneyAfterAccept = stUnbought.money;
  stUnbought.timeOfDay = 21.6;
  const r2 = evaluateBuDewiDeadline(stUnbought);
  assert.equal(r2.kind, 'expired_unbought');
  if (r2.kind === 'expired_unbought') {
    assert.equal(r2.refunded, req2.cost);
    assert.equal(r2.satisfactionDelta, -4);
  }
  assert.equal(stUnbought.money, moneyAfterAccept - req2.cost);
  assert.equal(stUnbought.buDewiOrder, null);

  // 3) Already bought (pickedUp) past 21:30 -> stays deliverable with 50% tip!
  const stBought = makeStateWithTenant();
  const req3 = trySpawnWaBuDewiRequest(stBought, (b) => b, () => 0)!;
  acceptWaBuDewiRequest(stBought, req3.roomIndex);
  stBought.buDewiOrder!.pickedUp = true;
  stBought.timeOfDay = 22.0;
  const r3 = evaluateBuDewiDeadline(stBought);
  assert.equal(r3.kind, 'none');
  assert.ok(stBought.buDewiOrder);

  const onTime = computeBuDewiDeliveryPayout(stBought.buDewiOrder!, 20.5);
  assert.equal(onTime.isLate, false);
  assert.equal(onTime.effectiveTip, req3.tip);
  assert.equal(onTime.satisfactionDelta, 12);

  const late = computeBuDewiDeliveryPayout(stBought.buDewiOrder!, 22.0);
  assert.equal(late.isLate, true);
  assert.ok(late.effectiveTip < req3.tip);
  assert.equal(late.satisfactionDelta, 6);
});

test('Vacating a room cleans up active Bu Dewi order and refunds unbought upfront cash', () => {
  const st = makeStateWithTenant();
  const req = trySpawnWaBuDewiRequest(st, (b) => b, () => 0)!;
  acceptWaBuDewiRequest(st, req.roomIndex);
  const moneyAfter = st.money;
  const cleaned = cleanupBuDewiOrderForVacatedRoom(st, req.roomIndex);
  assert.equal(cleaned.cleared, true);
  assert.equal(cleaned.refunded, req.cost);
  assert.equal(st.money, moneyAfter - req.cost);
  assert.equal(st.buDewiOrder, null);
});

test('door delivery locks tip at drop time and can only pay once', () => {
  const st = makeStateWithTenant();
  trySpawnWaBuDewiRequest(st, b => b, () => 0);
  acceptWaBuDewiRequest(st, 0);
  const order = st.buDewiOrder!;
  Object.assign(order, { pickedUp: true, placedAtDoor: true, deliveredHour: 21.5, notifiedViaWa: true });
  st.timeOfDay = 23;
  const before = st.money;
  assert.equal(settleBuDewiDelivery(st, order)?.effectiveTip, order.tip);
  assert.equal(settleBuDewiDelivery(st, order), null);
  assert.equal(st.money, before + order.tip);
});

test('expired WA cannot transfer cash and a spent advance is still refunded in full', () => {
  const st = makeStateWithTenant();
  trySpawnWaBuDewiRequest(st, b => b, () => 0);
  st.timeOfDay = 22;
  assert.equal(acceptWaBuDewiRequest(st, 0), null);
  st.timeOfDay = 19;
  acceptWaBuDewiRequest(st, 0);
  const cost = st.buDewiOrder!.cost;
  st.money = 500;
  st.timeOfDay = 22;
  evaluateBuDewiDeadline(st);
  evaluateBuDewiDeadline(st);
  assert.equal(st.money, 500 - cost);
});
