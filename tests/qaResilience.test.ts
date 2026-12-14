import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  createTapDebounce,
  evaluateZeroSatisfactionMoveOut,
  MAX_BANK_TX_HISTORY,
  MAX_CARIKOS_REVIEWS,
  MAX_WA_HISTORY,
  pruneLongSessionHistory,
  resolveOvernightOjolOrder,
  shouldGuardBuyBedFirst,
  tickPendingRentNegotiations,
} from '../src/game/core/qaResilience.ts';
import { computeHudAlerts } from '../src/game/economy/roomRent.ts';
import { SaveManager } from '../src/game/save/saveManager.ts';
import type { TenantData } from '../src/types.ts';

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 't_qa',
    bio: 'Anak kos QA',
    preferredFurniture: [],
    excuse: '',
    pantsColor: 0x334155,
    skinColor: 0xf1c27d,
    hairColor: 0x1e293b,
    hasHijab: false,
    hasCap: false,
    wifiSensitive: false,
    messiness: 0.2,
    matchScore: 0,
    name: 'Budi',
    archetype: 'mahasiswa',
    archetypeLabel: 'Mahasiswa',
    dailyBudget: 500_000,
    agreedRent: 300_000,
    needsAC: false,
    lateChance: 0.1,
    rentStatus: 'paid',
    missedPayments: 0,
    daysStayed: 5,
    shirtColor: 0x2563eb,
    wishSummary: 'Kasur',
    satisfaction: 75,
    nextBillDay: 12,
    ...overrides,
  };
}

test('resolveOvernightOjolOrder cleans placedAtDoor, ghost package, and penalizes missed overnight package', () => {
  const st = createInitialState();
  st.rooms[0].tenant = makeTenant({ name: 'Rina' });

  // 1) Left at door: picked up cleanly
  st.ojolOrder = {
    ...st.ojolOrder,
    active: true,
    roomIndex: 0,
    tenantName: 'Rina',
    itemLabel: 'Sepatu',
    orderType: 'package',
    pickedUp: true,
    placedAtDoor: true,
    notifiedViaWa: false,
    arrivedDay: 1,
  };
  const r1 = resolveOvernightOjolOrder(st);
  assert.equal(r1.kind, 'picked_up_at_door');
  assert.equal(st.ojolOrder.active, false);

  // 2) Missed overnight while carried in hand
  st.ojolOrder = {
    ...st.ojolOrder,
    active: true,
    roomIndex: 0,
    tenantName: 'Rina',
    itemLabel: 'Buku',
    orderType: 'package',
    pickedUp: true,
    placedAtDoor: false,
    notifiedViaWa: false,
    arrivedDay: 1,
  };
  const r2 = resolveOvernightOjolOrder(st);
  assert.equal(r2.kind, 'missed_overnight');
  assert.equal(st.ojolOrder.active, false);
  assert.equal(st.ojolOrder.pickedUp, false);
  assert.ok(r2.waText && r2.eventText);

  // 3) Ghost package after tenant vacated
  st.rooms[0].tenant = null;
  st.ojolOrder = {
    ...st.ojolOrder,
    active: true,
    roomIndex: 0,
    tenantName: 'Rina',
    itemLabel: 'Buku',
    orderType: 'package',
    pickedUp: true,
    placedAtDoor: false,
    notifiedViaWa: false,
    arrivedDay: 1,
  };
  const r3 = resolveOvernightOjolOrder(st);
  assert.equal(r3.kind, 'ghost_cleaned');
  assert.equal(st.ojolOrder.active, false);
});

test('tickPendingRentNegotiations reminds at day +2 and expires at day +3', () => {
  const st = createInitialState();
  st.day = 5;
  st.rooms[0].tenant = makeTenant({
    name: 'Andi',
    agreedRent: 300_000,
    rentNegotiation: {
      proposedRent: 500_000,
      offerRent: 400_000,
      reasons: ['AC'],
      day: 5,
      status: 'pending',
    },
  });

  st.day = 6;
  assert.equal(tickPendingRentNegotiations(st).length, 0);

  st.day = 7; // +2 days -> reminder
  const remind = tickPendingRentNegotiations(st);
  assert.equal(remind.length, 1);
  assert.equal(remind[0].kind, 'remind');
  assert.ok(st.rooms[0].tenant?.rentNegotiation);

  st.day = 8; // +3 days -> expire cleanly
  const expired = tickPendingRentNegotiations(st);
  assert.equal(expired.length, 1);
  assert.equal(expired[0].kind, 'expired');
  assert.equal(st.rooms[0].tenant?.rentNegotiation, null);
  assert.equal(st.rooms[0].tenant?.agreedRent, 300_000);
});

test('evaluateZeroSatisfactionMoveOut vacates non-story tenant after 3 critical days but protects story-arc tenant', () => {
  const st = createInitialState();
  st.rooms[0].tenant = makeTenant({ name: 'Joko', satisfaction: 3 });
  st.rooms[1].tenant = makeTenant({ name: 'Mbah Darmi', satisfaction: 2, storyArcId: 'mbah_darmi', storyArcDone: false });

  assert.equal(evaluateZeroSatisfactionMoveOut(st, 0).movedOut, false);
  assert.equal(evaluateZeroSatisfactionMoveOut(st, 0).movedOut, false);
  const res3 = evaluateZeroSatisfactionMoveOut(st, 0);
  assert.equal(res3.movedOut, true);
  assert.equal(st.rooms[0].tenant, null);
  assert.ok(res3.reviewText && res3.waText);

  // Story tenant stays protected across 4 days
  for (let i = 0; i < 4; i++) {
    assert.equal(evaluateZeroSatisfactionMoveOut(st, 1).movedOut, false);
  }
  assert.ok(st.rooms[1].tenant);
});

test('shouldGuardBuyBedFirst prevents early-game softlock before buying first Kasur', () => {
  const st = createInitialState();
  st.rooms.forEach((r) => {
    r.tenant = null;
    r.furniture.kasur = false;
    r.furniture.kasur_mewah = false;
  });
  st.inventory = { ...st.inventory, kasur: 0, kasur_mewah: 0 };
  st.money = 450_000;

  assert.equal(shouldGuardBuyBedFirst(st, 200_000, false), true);
  assert.equal(shouldGuardBuyBedFirst(st, 350_000, true), false);
  assert.equal(shouldGuardBuyBedFirst(st, 50_000, false), false);

  st.rooms[0].furniture.kasur = true;
  assert.equal(shouldGuardBuyBedFirst(st, 200_000, false), false);
});

test('computeHudAlerts reports staffStrikeCount when hired staff is on strike', () => {
  const st = createInitialState();
  st.day = 10;
  st.staffHired = true;
  st.risk = {
    ...(st.risk ?? { loanBalance: 0, loanSource: 'none', loanInterestRate: 0 }),
    staffStrikeUntilDay: 12,
  };
  const alerts = computeHudAlerts(st);
  assert.equal(alerts.staffStrikeCount, 1);
  assert.ok(alerts.key.endsWith('|1'));
});

test('pruneLongSessionHistory trims bankHistory, whatsappMessages, and cariKosReviews to safe caps', () => {
  const st = createInitialState();
  st.bankHistory = Array.from({ length: 200 }, (_, i) => ({
    id: `tx_${i}`,
    day: i,
    title: `Tx ${i}`,
    amount: 1000,
    balanceAfter: 1000 * i,
    category: 'sewa' as const,
  }));
  st.whatsappMessages = Array.from({ length: 100 }, (_, i) => ({
    id: `wa_${i}`,
    roomId: 101,
    roomIndex: 0,
    senderName: 'Budi',
    senderRole: 'Mahasiswa',
    avatarUrl: '',
    text: `Msg ${i}`,
    day: i,
    timeLabel: '08:00',
    read: true,
  }));
  st.cariKosReviews = Array.from({ length: 80 }, (_, i) => ({
    id: `rev_${i}`,
    author: `User ${i}`,
    stars: 5,
    text: 'Mantap',
    day: i,
    tag: 'Umum',
  }));

  pruneLongSessionHistory(st);
  assert.equal(st.bankHistory?.length, MAX_BANK_TX_HISTORY);
  assert.equal(st.whatsappMessages?.length, MAX_WA_HISTORY);
  assert.equal(st.cariKosReviews?.length, MAX_CARIKOS_REVIEWS);
});

test('createTapDebounce blocks double-tap within window and allows after window or for different keys', () => {
  const allow = createTapDebounce(280);
  assert.equal(allow('buy:kasur', 1000), true);
  assert.equal(allow('buy:kasur', 1100), false);
  assert.equal(allow('buy:lemari', 1100), true);
  assert.equal(allow('buy:kasur', 1280), true);
});

test('SaveManager invokes onQuotaError when storage throws QuotaExceededError', () => {
  let quotaErrors = 0;
  const fullStorage: NonNullable<ConstructorParameters<typeof SaveManager>[0]> = {
    getItem: () => null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {},
  };
  const mgr = new SaveManager(fullStorage, undefined, () => {
    quotaErrors += 1;
  });
  const res = mgr.writeNow(createInitialState());
  assert.equal(res.ok, false);
  assert.equal(quotaErrors, 1);
});
