import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState, TenantData } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { ECONOMY_CONFIG } from '../src/data/economyConfig.ts';
import { advanceToNextDay, type AdvanceDayHost, type BankTxCategory, type DayTenant } from '../src/ui/advanceDay.ts';
import type { AdvanceDayCtx } from '../src/ui/advanceDay/types.ts';
import { advanceDayClockAndStreak, settleSideBusinessAndOvernight } from '../src/ui/advanceDay/overnight.ts';
import { settleTenDayBillingAndStaff } from '../src/ui/advanceDay/tenDayBilling.ts';
import { applyFurnitureWearRoom, settleCleanlinessRatingBump, settleTenantsAndRating } from '../src/ui/advanceDay/tenantRentDay.ts';
import { settleMorningSurprises } from '../src/ui/advanceDay/morningSurprises.ts';

interface MockCalls {
  checkpoints: number;
  bankTxs: { title: string; amount: number; category: BankTxCategory }[];
  ratingDeltas: { delta: number; source?: string }[];
  waMessages: { roomIndex: number; text: string; senderName?: string }[];
  weeklyProgress: string[];
  despawnNightGuest: number;
  clearGreeted: number;
  bankruptcyReasons: string[];
  daySummaries: { events: string[]; billHtml: string }[];
  syncAndSave: number;
}

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 'tenant_test_1',
    name: 'Budi Santoso',
    archetype: 'karyawan',
    archetypeLabel: 'Karyawan',
    bio: 'Karyawan kantoran',
    wishSummary: 'Kamar nyaman',
    preferredFurniture: [],
    excuse: 'Lagi nunggu gajian',
    dailyBudget: 600_000,
    hasHijab: false,
    hasCap: false,
    needsAC: false,
    wifiSensitive: false,
    trait: 'rapi',
    lateChance: 0.05,
    messiness: 0.1,
    satisfaction: 85,
    rentStatus: 'paid',
    missedPayments: 0,
    daysStayed: 3,
    nextBillDay: 11,
    agreedRent: 500_000,
    matchScore: 0,
    shirtColor: 0x3b82f6,
    pantsColor: 0x1e293b,
    hairColor: 0x1f2937,
    skinColor: 0xf1c27d,
    ...overrides,
  };
}

function createHarness(st: GameState): { host: AdvanceDayHost; ctx: AdvanceDayCtx; calls: MockCalls } {
  const calls: MockCalls = {
    checkpoints: 0,
    bankTxs: [],
    ratingDeltas: [],
    waMessages: [],
    weeklyProgress: [],
    despawnNightGuest: 0,
    clearGreeted: 0,
    bankruptcyReasons: [],
    daySummaries: [],
    syncAndSave: 0,
  };

  const ensureRisk = (): NonNullable<GameState['risk']> => {
    st.risk ??= {
      loanBalance: 0,
      loanSource: 'none',
      loanInterestRate: 0,
      criticalDebtStartDay: null,
      powerCutUntilDay: 0,
      staffStrikeUntilDay: 0,
      evictDisciplineUntilDay: 0,
      emergencyRescueStartDay: null,
      laundrySupplies: 10,
      warungSupplies: 10,
      badReviewPenaltyUntilDay: 0,
    };
    return st.risk;
  };

  const ensureLaundry = (): NonNullable<GameState['laundry']> => {
    if (!st.laundry) {
      const laundry: NonNullable<GameState['laundry']> = {
        machines: [
          {
            status: 'washing',
            customerId: 'c1',
            customerName: 'Rina',
            clothesCount: 3,
            progress: 0.5,
            condition: 100,
          },
        ],
        customers: [],
        held: null,
        todayRevenue: 45_000,
        totalRevenue: 45_000,
        todayClothesWashed: 9,
        todayCustomersServed: 3,
      };
      st.laundry = laundry;
      return laundry;
    }
    return st.laundry;
  };

  const host: AdvanceDayHost = {
    currentState: () => st,
    ensureRisk,
    ensureLaundry,
    saveChapterCheckpoint: () => {
      calls.checkpoints += 1;
    },
    logBankTx: (title, amount, category) => {
      calls.bankTxs.push({ title, amount, category });
    },
    clampRating: (delta, source) => {
      calls.ratingDeltas.push({ delta, source });
      st.rating = Math.max(0, Math.min(5, +(st.rating + delta).toFixed(2)));
    },
    adjustTenantSatisfaction: (t: DayTenant, delta: number) => {
      t.satisfaction = Math.max(0, Math.min(100, (t.satisfaction ?? 75) + delta));
    },
    addCariKosReview: () => {},
    pushWaSimple: (roomIndex, text, senderOverride) => {
      calls.waMessages.push({ roomIndex, text, senderName: senderOverride?.name });
    },
    pushWaComplaint: () => {},
    scaleRewardByLevel: (baseRp) => baseRp,
    recordWeeklyProgress: (kind) => {
      calls.weeklyProgress.push(kind);
    },
    ensureWeeklyChallenge: () => {},
    updateSeasonEventOnNewDay: () => {},
    maybeTriggerSocialDrama: () => {},
    portraitImageForTenant: () => '',
    despawnNightGuestImmediate: () => {
      calls.despawnNightGuest += 1;
    },
    clearGreetedStreetNpcs: () => {
      calls.clearGreeted += 1;
    },
    getAvailableRoomRents: () => [500_000],
    getExistingTenantNames: () => st.rooms.filter((r) => r.tenant).map((r) => r.tenant!.name),
    openBankruptcyModal: (reasonTitle) => {
      calls.bankruptcyReasons.push(reasonTitle);
    },
    openDaySummaryModal: (events, billHtml) => {
      calls.daySummaries.push({ events, billHtml });
    },
    syncAndSave: () => {
      calls.syncAndSave += 1;
    },
  };

  const ctx: AdvanceDayCtx = {
    host,
    st,
    rooms: st.rooms,
    trashSpots: st.trashSpots,
    events: [],
    risk: ensureRisk(),
    sp: ensureStoryProgress(st),
    monthlyBillSummaryHtml: '',
    bankruptcyTriggered: null,
    occupiedCount: st.rooms.filter((r) => r.tenant).length,
  };

  return { host, ctx, calls };
}

test('fase overnight: reset laundry, operasional harian, penalti WiFi, & pelunasan kresek Bu Dewi di pintu', () => {
  const st = createInitialState();
  st.money = 500_000;
  st.sideBusiness = 'laundry';
  st.laundry!.acceptingOrders = true;
  st.laundry!.doorOpen = true;
  st.laundry!.nextArrivalSeconds = 3;
  Object.assign(st.laundry!.machines[1], { status: 'drying', progress: 0.45, customerId: 'c2' });
  st.wifiBroken = true;
  st.buDewiOrder = {
    roomIndex: 0,
    tenantName: 'Budi',
    itemLabel: 'Pecel Lele',
    cost: 20_000,
    tip: 5_000,
    paidUpfront: true,
    status: 'accepted',
    pickedUp: true,
    placedAtDoor: true,
    notifiedViaWa: false,
    day: 1,
  };
  const { ctx, calls } = createHarness(st);

  settleSideBusinessAndOvernight(ctx);

  const l = st.laundry!;
  assert.equal(l.todayRevenue, 0);
  assert.equal(l.todayCustomersServed, 0);
  assert.equal(l.machines[0].status, 'idle');
  assert.ok((l.machines[0].condition ?? 100) < 100);
  assert.equal(l.acceptingOrders, false);
  assert.equal(l.doorOpen, false);
  assert.equal(l.machines[1].status, 'drying');
  assert.equal(l.machines[1].progress, 0.45);
  assert.equal(l.machines[1].customerId, 'c2');
  assert.equal(l.nextArrivalSeconds, 0);
  assert.equal(calls.despawnNightGuest, 1);
  assert.ok(calls.ratingDeltas.some((d) => d.delta === -0.18));
  assert.equal(st.buDewiOrder, null);
  assert.equal(
    st.money,
    500_000 - ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost + 5_000
  );
});

test('fase jam & streak: majukan hari ke 07.00 dan cairkan bonus streak kos ramah di hari ke-2+', () => {
  const st = createInitialState();
  st.day = 4;
  st.timeOfDay = 23.5;
  st.happyStreakDays = 1;
  st.money = 100_000;
  st.rooms[0].tenant = makeTenant({ satisfaction: 90 });
  const { ctx, calls } = createHarness(st);

  advanceDayClockAndStreak(ctx);

  assert.equal(st.day, 5);
  assert.equal(st.timeOfDay, 7.0);
  assert.equal(st.happyStreakDays, 2);
  assert.equal(st.money, 108_000);
  assert.ok(calls.bankTxs.some((tx) => tx.title.includes('Bonus Streak Kos Ramah')));
});

test('fase tagihan 10 hari & staf: potong tagihan rutin di hari ke-11 dan Kang Ujang sapu halaman', () => {
  const st = createInitialState();
  st.day = 11;
  st.money = 2_000_000;
  st.staffHired = true;
  st.rooms[0].tenant = makeTenant();
  st.trashSpots = [
    { id: 't_yard', roomIndex: null, x: 0, z: 0, active: true },
    { id: 't_room', roomIndex: 0, x: 1, z: 1, active: true },
  ];
  const { ctx, calls } = createHarness(st);

  settleTenDayBillingAndStaff(ctx);

  assert.ok(ctx.monthlyBillSummaryHtml.includes('Tagihan 10 Hari'));
  assert.ok(st.money < 2_000_000);
  assert.equal(st.trashSpots[0].active, false);
  assert.equal(st.trashSpots[1].active, true);
  assert.equal(calls.clearGreeted, 1);
  assert.ok(calls.waMessages.some((w) => w.senderName === 'Kang Ujang'));
});

test('fase penghuni: keausan furnitur, pelunasan janji bayar, & bonus rating kebersihan', () => {
  const st = createInitialState();
  st.day = 6;
  st.money = 100_000;
  st.trashSpots = [];
  st.rooms[0].furniture.kasur = true;
  st.rooms[0].furnitureCondition = { kasur: 25 };
  st.rooms[0].tenant = makeTenant({
    rentStatus: 'late',
    politePayDay: 6,
    agreedRent: 400_000,
    partialRentPaid: 100_000,
    satisfaction: 88,
    messiness: 0,
  });
  const { ctx, calls } = createHarness(st);

  const hasBroken = applyFurnitureWearRoom(st, st.rooms[0], ctx.events);
  assert.equal(hasBroken, true);

  st.rooms[0].furnitureCondition = { kasur: 95 };
  settleTenantsAndRating(ctx);

  assert.equal(st.rooms[0].tenant?.rentStatus, 'paid');
  assert.equal(st.money, 400_000);
  assert.ok(calls.weeklyProgress.includes('collect_rent'));

  ctx.trashSpots = [];
  ctx.occupiedCount = 1;
  settleCleanlinessRatingBump(ctx);
  assert.ok(calls.ratingDeltas.some((d) => d.delta === 0.04 && d.source === 'cleanliness'));
});

test('fase kejutan pagi: reset energi 100, picu bangkrut setelah 14 hari saldo minus, & pulihkan misi darurat', () => {
  const st = createInitialState();
  st.day = 20;
  st.energy = 15;
  st.money = -50_000;
  st.rating = 2.5;
  const { ctx } = createHarness(st);
  ctx.risk.criticalDebtStartDay = 6;
  ctx.risk.emergencyRescueStartDay = 17;

  settleMorningSurprises(ctx);

  assert.equal(st.energy, 100);
  assert.equal(ctx.risk.emergencyRescueStartDay, null);
  assert.ok(ctx.bankruptcyTriggered?.includes('14 hari'));
});

test('advanceToNextDay: menjalankan seluruh fase dan membuka modal ringkasan atau bangkrut', () => {
  const stNormal = createInitialState();
  stNormal.day = 2;
  stNormal.money = 500_000;
  const normal = createHarness(stNormal);

  advanceToNextDay(normal.host);

  assert.equal(stNormal.day, 3);
  assert.equal(normal.calls.checkpoints, 1);
  assert.equal(normal.calls.syncAndSave, 1);
  assert.equal(normal.calls.daySummaries.length, 1);
  assert.equal(normal.calls.bankruptcyReasons.length, 0);

  const stBankrupt = createInitialState();
  stBankrupt.day = 20;
  stBankrupt.money = -100_000;
  const bankrupt = createHarness(stBankrupt);
  bankrupt.ctx.risk.criticalDebtStartDay = 6;

  advanceToNextDay(bankrupt.host);

  assert.equal(bankrupt.calls.bankruptcyReasons.length, 1);
  assert.equal(bankrupt.calls.daySummaries.length, 0);
});

test('misi rating darurat tetap berjalan pada rating 1,5–1,99 hingga target 2,0', () => {
  const st = createInitialState();
  st.day = 20;
  st.rating = 1.8;
  const { ctx } = createHarness(st);
  ctx.risk.emergencyRescueStartDay = st.day - ECONOMY_CONFIG.ratingTiers.emergencyRescueDays;
  settleMorningSurprises(ctx);
  assert.match(ctx.bankruptcyTriggered ?? '', /Selamatkan Nama Kos/);
});

for (const [scenario, pickedUp, payoutReceived, delta] of [
  ['unspent advance', false, false, -23_000],
  ['sleeping recipient, late delivery', true, false, 2_500],
  ['WA already paid', true, true, 0],
] as const) {
  test('overnight warung settlement: ' + scenario, () => {
    const st = createInitialState();
    st.money = 100_000;
    st.rooms[0].tenant = makeTenant({ activity: 'sleeping' });
    st.buDewiOrder = {
      roomIndex: 0, tenantName: 'Budi', itemLabel: 'Pecel', cost: 23_000, tip: 4_500,
      paidUpfront: true, status: 'accepted', day: st.day, pickedUp, placedAtDoor: pickedUp,
      deliveredHour: pickedUp ? 22 : undefined, notifiedViaWa: pickedUp, payoutReceived,
    };
    const {ctx, calls} = createHarness(st);
    settleSideBusinessAndOvernight(ctx);
    assert.equal(st.money, 100_000 - ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost + delta);
    assert.deepEqual(calls.bankTxs.filter(tx => tx.title.includes('Bu Dewi')).map(tx => tx.amount), delta ? [delta] : []);
    assert.equal(st.buDewiOrder, null);
  });
}

test('Kos Karyawan mengurangi peluang telat sejak pagi tanpa mengubah tarif kontrak', () => {
  // Peluang dasar setelah loyalitas sekitar 12%, turun ke sekitar 10% dengan spesialisasi.
  for (const ready of [false, true]) {
    const st = createInitialState();
    st.day = 6;
    const room = st.rooms[0];
    room.tenant = makeTenant({ nextBillDay: st.day });
    Object.assign(room.furniture, { lemari: true, ac: ready });
    const { ctx } = createHarness(st);
    const original = Math.random;
    try {
      Math.random = () => 0.11;
      settleTenantsAndRating(ctx);
    } finally {
      Math.random = original;
    }
    assert.equal(st.kosIdentity, ready ? 'karyawan' : undefined);
    assert.equal(room.tenant.rentStatus, ready ? 'due' : 'late');
    assert.equal(room.tenant.agreedRent, 500000);
  }
});
