import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BLOCK_B_VIP_MULTIPLIER,
  computeRoomRent,
  FURNITURE_CATALOG,
  MAX_ROOM_RENT,
  MAX_ROOM_RENT_BLOCK_B,
} from '../src/data/data.ts';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { computeEffectiveRoomRent, MIN_EFFECTIVE_ROOM_RENT } from '../src/game/economy/roomRent.ts';
import {
  applyGlobalUpgradeRentAdjustment,
  applyManualCustomRentDelta,
  applyRoomUpgradeRentAdjustment,
  computeMiddleCounterRent,
  computeNegotiationOfferRent,
  computeRoomEffectiveRentForState,
  finalizeBillingCycleForTenant,
  resolveRentNegotiation,
} from '../src/game/economy/rentUpgrade.ts';
import type { GameState, TenantData } from '../src/types.ts';

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 't_test_1',
    name: 'Budi',
    archetype: 'mahasiswa',
    archetypeLabel: 'Mahasiswa',
    bio: 'Anak kos uji',
    wishSummary: 'Kamar rapi',
    preferredFurniture: [],
    excuse: 'Belum gajian',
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
    daysStayed: 3,
    missedPayments: 0,
    agreedRent: 250_000,
    matchScore: 0,
    trait: 'rapi',
    satisfaction: 74,
    lastSatisfactionDelta: 0,
    ...overrides,
  };
}

function makeState(): GameState {
  const st = createInitialState();
  st.day = 5;
  st.timeOfDay = 10;
  st.rating = 4.0; // tier multiplier 1.0 (Kos Nyaman)
  st.rooms[0].furniture.kasur = true;
  st.rooms[0].wallPaint = 'krem';
  return st;
}

test('Block B VIP gives +35% rent bonus over Block A and scales up to MAX_ROOM_RENT_BLOCK_B', () => {
  const st = makeState();
  const furn = { ...st.rooms[0].furniture, kasur: true, lemari: true, meja: true };
  const rentA = computeRoomRent(furn, 'krem', false, 'klasik', 'A');
  const rentB = computeRoomRent(furn, 'krem', false, 'klasik', 'B');
  assert.equal(rentB, Math.round((rentA * BLOCK_B_VIP_MULTIPLIER) / 5_000) * 5_000);
  assert.ok(rentB > rentA);

  // Fully furnished luxury rooms: Blok A caps at Rp 1.800.000 while Blok B VIP reaches Rp 2.800.000
  const fullFurn = Object.fromEntries(FURNITURE_CATALOG.map((f) => [f.id, true])) as typeof st.rooms[0]['furniture'];
  const fullA = computeRoomRent(fullFurn, 'sage', true, 'sultan', 'A');
  const fullB = computeRoomRent(fullFurn, 'sage', true, 'sultan', 'B');
  assert.equal(fullA, MAX_ROOM_RENT);
  assert.equal(fullB, MAX_ROOM_RENT_BLOCK_B);
  assert.ok(fullB > fullA);

  // Effective rent respects both floor and per-block ceiling
  assert.equal(computeEffectiveRoomRent(100_000, 1.0, -20, -100_000, 'A'), MIN_EFFECTIVE_ROOM_RENT);
  assert.equal(computeEffectiveRoomRent(1_800_000, 1.5, 25, 150_000, 'A'), MAX_ROOM_RENT);
  assert.equal(computeEffectiveRoomRent(2_500_000, 1.5, 25, 150_000, 'B'), MAX_ROOM_RENT_BLOCK_B);
});

test('Empty room upgrade does not send WA and immediately updates room effective rent', () => {
  const st = makeState();
  st.rooms[0].tenant = null;
  st.rooms[0].furniture.lemari = true;
  const res = applyRoomUpgradeRentAdjustment(st, 0, 'Lemari Kayu', { furnitureId: 'lemari' });
  assert.equal(res.status, 'empty');
  assert.equal((st.whatsappMessages ?? []).length, 0);
  assert.equal(res.newRent, computeRoomEffectiveRentForState(st, st.rooms[0]));
});

test('Occupied bed-only room upgraded within budget schedules pendingRent for next cycle & sends 1 WA', () => {
  const st = makeState();
  const initialRent = computeRoomEffectiveRentForState(st, st.rooms[0]);
  st.rooms[0].tenant = makeTenant({ agreedRent: initialRent, dailyBudget: 700_000 });

  // Add wardrobe + desk on the same day → should consolidate into 1 WA summary message
  st.rooms[0].furniture.lemari = true;
  const r1 = applyRoomUpgradeRentAdjustment(st, 0, 'Lemari Kayu', { furnitureId: 'lemari' });
  assert.equal(r1.status, 'accepted');
  assert.equal(st.rooms[0].tenant.agreedRent, initialRent, 'current cycle agreedRent stays unchanged');
  assert.equal(st.rooms[0].tenant.pendingRent, r1.newRent);
  assert.equal((st.whatsappMessages ?? []).length, 1);

  st.rooms[0].furniture.meja = true;
  const r2 = applyRoomUpgradeRentAdjustment(st, 0, 'Meja Belajar', { furnitureId: 'meja' });
  assert.equal(r2.status, 'accepted');
  const waMsgs = st.whatsappMessages ?? [];
  assert.equal(waMsgs.length, 1, 'same-day upgrades consolidate into 1 WA message');
  assert.ok(waMsgs[0].text.includes('Lemari Kayu'));
  assert.ok(waMsgs[0].text.includes('Meja Belajar'));
  assert.equal(st.rooms[0].tenant.pendingRent, r2.newRent);
});

test('Upgrading basic bed to luxury bed only charges the difference (no double counting)', () => {
  const st = makeState();
  const baseWithBasicBed = computeRoomRent(st.rooms[0].furniture, 'krem', false, 'klasik', 'A');
  const onlyLuxuryBed = computeRoomRent(
    { ...st.rooms[0].furniture, kasur: false, kasur_mewah: true },
    'krem',
    false,
    'klasik',
    'A'
  );
  const bothBeds = computeRoomRent(
    { ...st.rooms[0].furniture, kasur: true, kasur_mewah: true },
    'krem',
    false,
    'klasik',
    'A'
  );
  assert.equal(bothBeds, onlyLuxuryBed);
  assert.ok(bothBeds > baseWithBasicBed);

  st.rooms[0].tenant = makeTenant({ agreedRent: baseWithBasicBed, dailyBudget: 900_000 });
  st.rooms[0].furniture.kasur_mewah = true;
  const res = applyRoomUpgradeRentAdjustment(st, 0, 'Kasur Springbed Mewah', { furnitureId: 'kasur_mewah' });
  assert.equal(res.status, 'accepted');
  assert.equal(res.satisfactionDelta, 8);
});

test('Over-budget AC upgrade triggers WA negotiation; accept_offer sets offerRent, insist_full schedules move-out for pelit', () => {
  const st = makeState();
  st.rooms[0].tenant = makeTenant({ agreedRent: 250_000, dailyBudget: 350_000, trait: 'pelit' });
  st.rooms[0].furniture.ac = true;

  const res = applyRoomUpgradeRentAdjustment(st, 0, 'AC Split', { furnitureId: 'ac' });
  assert.equal(res.status, 'negotiating');
  assert.ok(st.rooms[0].tenant.rentNegotiation);
  assert.equal(st.rooms[0].tenant.rentNegotiation.status, 'pending');
  assert.ok(res.offerRent! > 250_000 && res.offerRent! < res.newRent);
  const waMsgs = st.whatsappMessages ?? [];
  assert.equal(waMsgs.length, 1);
  assert.equal(waMsgs[0].isRentNegotiation, true);

  // Branch A: accept_offer
  const acc = resolveRentNegotiation(st, 0, 'accept_offer');
  assert.equal(acc.ok, true);
  assert.equal(acc.outcome, 'accepted_offer');
  assert.equal(st.rooms[0].tenant.pendingRent, res.offerRent);
  assert.equal(st.rooms[0].tenant.moveOutOnCycleEnd, false);

  // Branch B: insist_full on pelit tenant → polite move-out at end of current billing cycle
  st.rooms[0].furniture.kasur_mewah = true;
  const res2 = applyRoomUpgradeRentAdjustment(st, 0, 'Kasur Mewah', { furnitureId: 'kasur_mewah' });
  assert.equal(res2.status, 'negotiating');
  const ins = resolveRentNegotiation(st, 0, 'insist_full');
  assert.equal(ins.ok, true);
  assert.equal(ins.outcome, 'will_move_out');
  assert.equal(st.rooms[0].tenant.moveOutOnCycleEnd, true);

  // Tenant stays until billing cycle finishes, then vacates cleanly on payment
  const fin = finalizeBillingCycleForTenant(st, 0);
  assert.equal(fin.movedOut, true);
  assert.equal(st.rooms[0].tenant, null);
});

test('Story-arc tenant never moves out on insist_full so story arc is never broken', () => {
  const st = makeState();
  st.rooms[0].tenant = makeTenant({
    name: 'Mbah Darmi',
    agreedRent: 250_000,
    dailyBudget: 300_000,
    storyArcId: 'mbah_darmi',
    storyArcDone: false,
  });
  st.rooms[0].furniture.ac = true;
  const res = applyRoomUpgradeRentAdjustment(st, 0, 'AC Split', { furnitureId: 'ac' });
  assert.equal(res.status, 'negotiating');

  const ins = resolveRentNegotiation(st, 0, 'insist_full');
  assert.equal(ins.ok, true);
  assert.equal(ins.outcome, 'insisted_story_stayed');
  assert.equal(st.rooms[0].tenant?.moveOutOnCycleEnd, false);
  assert.equal(st.rooms[0].tenant?.pendingRent, res.newRent);
});

test('Due/late tenant keeps old agreedRent for current bill and promotes pendingRent after payment', () => {
  const st = makeState();
  st.rooms[0].tenant = makeTenant({ agreedRent: 250_000, rentStatus: 'late', dailyBudget: 800_000 });
  st.rooms[0].wallPaint = 'sage';
  const res = applyRoomUpgradeRentAdjustment(st, 0, 'Cat Hijau Sage', { wallPaint: 'sage' });
  assert.equal(res.status, 'accepted');
  assert.equal(st.rooms[0].tenant.agreedRent, 250_000, 'late bill stays at old price');
  assert.ok((st.rooms[0].tenant.pendingRent ?? 0) > 250_000);

  const fin = finalizeBillingCycleForTenant(st, 0);
  assert.equal(fin.movedOut, false);
  assert.equal(fin.promotedRent, res.newRent);
  assert.equal(st.rooms[0].tenant?.agreedRent, res.newRent);
  assert.equal(st.rooms[0].tenant?.pendingRent, undefined);
});

test('Active complaint fulfillment defers WA to avoid duplicate messages', () => {
  const st = makeState();
  st.rooms[0].tenant = makeTenant({
    agreedRent: 250_000,
    dailyBudget: 800_000,
    complaint: {
      id: 'cmp_1',
      kind: 'ac',
      message: 'Kamarnya panas, mau AC!',
      rewardMoney: 0,
      resolved: false,
    },
  });
  st.rooms[0].furniture.ac = true;
  const res = applyRoomUpgradeRentAdjustment(st, 0, 'AC Split', { furnitureId: 'ac' });
  assert.equal(res.status, 'complaint_deferred');
  assert.equal((st.whatsappMessages ?? []).length, 0, 'no duplicate WA when fulfilling active complaint');
  assert.ok((st.rooms[0].tenant.pendingRent ?? 0) > 250_000);
});

test('Global upgrades only raise occupied rooms whose new rent exceeds current agreedRent across Blok A & B', () => {
  const st = makeState();
  // Room 0 (Blok A) pays normal rent, Room 1 (Blok A) already pays very high match-bonus rent
  st.rooms[0].furniture.lemari = true;
  st.rooms[0].tenant = makeTenant({ name: 'Andi', agreedRent: 250_000, dailyBudget: 800_000 });
  st.rooms[1].furniture.kasur = true;
  st.rooms[1].tenant = makeTenant({ name: 'Sultan', agreedRent: 1_500_000, dailyBudget: 2_000_000 });
  // Room 2 simulated as Blok B VIP
  st.rooms[2].id = 301;
  st.rooms[2].block = 'B';
  st.rooms[2].furniture.kasur = true;
  st.rooms[2].furniture.lemari = true;
  st.rooms[2].tenant = makeTenant({ name: 'Rina', agreedRent: 300_000, dailyBudget: 900_000 });

  st.upgrades.fasad_mewah = true;
  const sum = applyGlobalUpgradeRentAdjustment(st, 'Fasad Mewah');
  assert.equal(sum.affectedCount, 2);
  assert.ok((st.rooms[0].tenant.pendingRent ?? 0) > 250_000);
  assert.equal(st.rooms[1].tenant.pendingRent, undefined, 'never lowers higher agreedRent');
  assert.ok((st.rooms[2].tenant.pendingRent ?? 0) > (st.rooms[0].tenant.pendingRent ?? 0), 'Blok B VIP > Blok A');
});

test('Manual customRentDelta decrease immediately lowers agreedRent (+6% sat); increase schedules pendingRent', () => {
  const st = makeState();
  st.rooms[0].tenant = makeTenant({ agreedRent: 400_000, satisfaction: 70 });

  const down = applyManualCustomRentDelta(st, 0, -50_000);
  assert.equal(down.changed, true);
  assert.equal(st.rooms[0].tenant.agreedRent, 350_000);
  assert.equal(st.rooms[0].tenant.satisfaction, 76);

  const up = applyManualCustomRentDelta(st, 0, 50_000);
  assert.equal(up.changed, true);
  assert.equal(st.rooms[0].tenant.agreedRent, 350_000, 'manual increase applies next cycle');
  assert.equal(st.rooms[0].tenant.pendingRent, 450_000);
});

test('Legacy save without pendingRent migrates cleanly', () => {
  const st = makeState();
  st.rooms[0].tenant = makeTenant({ agreedRent: 300_000 });
  const raw = JSON.stringify(st);
  const migrated = migrateSave(raw);
  assert.ok(migrated);
  assert.equal(migrated.rooms[0].tenant?.agreedRent, 300_000);
  assert.equal(migrated.rooms[0].tenant?.pendingRent, undefined);
});

test('Early-game low-rating floor clamp does not spam WA when effective rent stays at Rp 250.000', () => {
  const st = makeState();
  st.rating = 2.0; // 0.75x multiplier
  st.rooms[0].tenant = makeTenant({ agreedRent: MIN_EFFECTIVE_ROOM_RENT });
  st.rooms[0].furniture.lemari = true;
  const res = applyRoomUpgradeRentAdjustment(st, 0, 'Lemari Kayu', { furnitureId: 'lemari' });
  assert.equal(res.status, 'no_increase');
  assert.equal((st.whatsappMessages ?? []).length, 0);
});

test('Realistic negotiation floor: 800k target never drops to 300k even for low-budget pelit tenant', () => {
  const lowBudgetPelit = makeTenant({ agreedRent: 250_000, dailyBudget: 260_000, trait: 'pelit' });
  const offer = computeNegotiationOfferRent(lowBudgetPelit, 250_000, 800_000);
  assert.ok(offer >= 560_000, `expected realistic offer >= 560k, got ${offer}`);
  assert.ok(offer < 800_000, `expected offer < 800k, got ${offer}`);
  const mid = computeMiddleCounterRent(offer, 800_000);
  assert.ok(mid > offer && mid < 800_000, `expected middle between ${offer} and 800k, got ${mid}`);
});

test('Two-round negotiation: counter_middle deals immediately for ramah or advances cleanly to round 2 for pelit', () => {
  // 1. Friendly tenant accepts middle counter immediately
  const st1 = makeState();
  st1.rooms[0].tenant = makeTenant({ agreedRent: 350_000, dailyBudget: 300_000, trait: 'ramah' });
  st1.rooms[0].furniture.ac = true;
  st1.rooms[0].furniture.kasur_mewah = true;
  st1.rooms[0].furniture.meja_bagus = true;
  const up1 = applyRoomUpgradeRentAdjustment(st1, 0, 'AC', { furnitureId: 'ac' });
  assert.equal(up1.status, 'negotiating');
  const r1 = resolveRentNegotiation(st1, 0, 'counter_middle');
  assert.equal(r1.ok, true);
  assert.equal(r1.outcome, 'accepted_middle');
  assert.equal(st1.rooms[0].tenant.rentNegotiation, null);
  assert.ok((st1.rooms[0].tenant.pendingRent ?? 0) > (up1.offerRent ?? 0));

  // 2. Pelit tenant counters once more in Round 2, then resolves cleanly with accept_offer
  const st2 = makeState();
  st2.rooms[0].tenant = makeTenant({ agreedRent: 400_000, dailyBudget: 350_000, trait: 'pelit' });
  st2.rooms[0].furniture.ac = true;
  st2.rooms[0].furniture.kasur_mewah = true;
  const up2 = applyRoomUpgradeRentAdjustment(st2, 0, 'AC', { furnitureId: 'ac' });
  assert.equal(up2.status, 'negotiating');
  const offer1 = up2.offerRent ?? 0;

  const r2 = resolveRentNegotiation(st2, 0, 'counter_middle');
  assert.equal(r2.ok, true);
  assert.equal(r2.outcome, 'countered_round2');
  assert.equal(st2.rooms[0].tenant.rentNegotiation?.round, 2);
  assert.ok((r2.nextOfferRent ?? 0) > offer1, 'round 2 offer should move upward');
  // Exactly one active negotiation WA message
  const activeWaCount = (st2.whatsappMessages ?? []).filter((m) => m.isRentNegotiation).length;
  assert.equal(activeWaCount, 1);

  const r2Final = resolveRentNegotiation(st2, 0, 'accept_offer');
  assert.equal(r2Final.ok, true);
  assert.equal(r2Final.outcome, 'accepted_offer');
  assert.equal(r2Final.finalRent, r2.nextOfferRent);
  assert.equal(st2.rooms[0].tenant.rentNegotiation, null);
});
