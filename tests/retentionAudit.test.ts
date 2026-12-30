import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState, TenantData } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { ECONOMY_CONFIG } from '../src/data/economyConfig.ts';
import {
  DAILY_LOGIN_REWARDS,
  OFFLINE_LAUNDRY_PER_HOUR,
  OFFLINE_MAX_HOURS,
  OFFLINE_PER_OCCUPIED_ROOM_PER_HOUR,
  buildScaledLoginRewardTier,
  checkDailyLoginReward,
  claimDailyLoginReward,
  claimOfflineIncome,
  computeOfflineHourlyBreakdown,
  computeOfflineIncome,
  getLoginRewardProgressMultiplier,
  isTenantInArrears,
  touchLastSeenTimestamp,
} from '../src/game/core/retentionRules.ts';
import {
  evaluateOfflineArrears,
  evaluateOfflineCapBalance,
  evaluateOfflineIncomeBalance,
  evaluateOfflineLaundryRate,
  evaluateOfflineRoomRate,
} from '../src/game/core/retentionAudit.ts';
import {
  LOGIN_REWARD_MAX_VS_OP_COST,
  evaluateDailyLoginRewards,
  evaluateLoginRewardProgression,
} from '../src/game/core/loginRewardAudit.ts';
import {
  WEEKLY_CHALLENGE_LATE_GAME_LEVEL,
  ensureWeeklyChallengeState,
  evaluateWeeklyChallengeLateGame,
  getWeeklyChallengeScaling,
  getWeeklyChallengeWeek,
} from '../src/game/core/weeklyChallengeRules.ts';
import { buildReturnSummary } from '../src/game/core/returnSummary.ts';
import {
  renderRetentionEvalCard,
  renderReturnTargetBlock,
} from '../src/ui/phone/retentionAuditCard.ts';
import { renderTasksTab } from '../src/ui/phone/tasksTab.ts';

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 'tenant_ret_1',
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

function withTenants(count: number, overrides: Partial<TenantData> = {}): GameState {
  const st = createInitialState();
  for (let i = 0; i < count; i++) {
    st.rooms[i].tenant = makeTenant({
      id: `tenant_ret_${i + 1}`,
      name: `Penghuni ${i + 1}`,
      ...overrides,
    });
  }
  return st;
}

test('P4-46: evaluasi offline income kamar Rp 12.000/jam terhadap sewa kamar', () => {
  const rate = OFFLINE_PER_OCCUPIED_ROOM_PER_HOUR;
  assert.equal(rate, 12_000);

  const empty = evaluateOfflineRoomRate(createInitialState());
  assert.equal(empty.verdict, 'belum_ada_penghuni');
  assert.equal(empty.ratePerRoomPerHour, 12_000);
  assert.equal(empty.perDayIncome, 12_000 * OFFLINE_MAX_HOURS);
  assert.match(empty.summary, /12\.000/);

  const st = withTenants(1, { agreedRent: 500_000 });
  const ev = evaluateOfflineRoomRate(st);
  // Sewa 500.000 per 10 hari (240 jam) = 2.083/jam → rasio 12.000 / 2.083 ≈ 5,76×.
  assert.equal(ev.avgRentPerHour, Math.round(500_000 / 240));
  assert.equal(ev.ratio, 5.76);
  assert.equal(ev.perDayIncome, 96_000);
  assert.equal(ev.verdict, 'tinggi');
  assert.match(ev.summary, /12\.000/);
  assert.match(ev.summary, /5,76/);
  assert.match(ev.advice, /bonus retensi|tagih sewa/i);
});

test('P4-47: evaluasi offline income Laundry Rp 18.000/jam', () => {
  assert.equal(OFFLINE_LAUNDRY_PER_HOUR, 18_000);

  const inactive = evaluateOfflineLaundryRate(createInitialState());
  assert.equal(inactive.active, false);
  assert.equal(inactive.verdict, 'tidak_aktif');
  assert.equal(inactive.ratePerHour, 18_000);
  assert.match(inactive.summary, /18\.000/);

  const st = withTenants(1);
  st.sideBusiness = 'laundry';
  assert.equal(evaluateOfflineLaundryRate(st).active, false);
  st.laundry!.acceptingOrders = true;
  const ev = evaluateOfflineLaundryRate(st);
  assert.equal(ev.active, true);
  assert.equal(ev.ratePerHour, 18_000);
  assert.ok(Number.isFinite(ev.dailyEstimateNet));
  assert.ok(Number.isFinite(ev.avgNetPerHour));
  assert.ok(['wajar', 'terlalu_tinggi', 'terlalu_rendah'].includes(ev.verdict));
  assert.match(ev.summary, /18\.000/);
});

test('P4-48: offline income dari penghuni menunggak dipotong 50%', () => {
  assert.equal(isTenantInArrears({ rentStatus: 'late', missedPayments: 0 }), true);
  assert.equal(isTenantInArrears({ rentStatus: 'paid', missedPayments: 1 }), true);
  assert.equal(isTenantInArrears({ rentStatus: 'paid', missedPayments: 0 }), false);
  assert.equal(isTenantInArrears({ rentStatus: 'due', missedPayments: 0 }), false);

  const st = createInitialState();
  st.rooms[0].tenant = makeTenant({ id: 't_paid', name: 'Lancar', rentStatus: 'paid' });
  st.rooms[1].tenant = makeTenant({ id: 't_late', name: 'Nunggak', rentStatus: 'late' });

  const bd = computeOfflineHourlyBreakdown(st);
  assert.equal(bd.occupiedRooms, 2);
  assert.equal(bd.regularRooms, 1);
  assert.equal(bd.lateRooms, 1);
  assert.equal(bd.regularRoomRate, 12_000);
  assert.equal(bd.lateRoomRate, 6_000);
  assert.equal(bd.totalRate, 18_000);

  const ev = evaluateOfflineArrears(st);
  assert.equal(ev.verdict, 'ada_menunggak');
  assert.equal(ev.occupiedRooms, 2);
  assert.equal(ev.lateRooms, 1);
  assert.deepEqual(ev.lateRoomIds, [st.rooms[1].id]);
  assert.equal(ev.fullHourly, 24_000);
  assert.equal(ev.effectiveHourly, 18_000);
  assert.equal(ev.withheldHourly, 6_000);
  assert.equal(ev.lateSharePct, 50);
  assert.match(ev.summary, /50%/);
  assert.match(ev.summary, /menunggak/);

  // Klaim 2 jam offline: hanya dihitung 18.000/jam × 2 = 36.000.
  const t0 = new Date(2026, 6, 1, 8, 0).getTime();
  touchLastSeenTimestamp(st, t0);
  const preview = computeOfflineIncome(st, t0 + 2 * 3_600_000);
  assert.equal(preview.hourlyRate, 18_000);
  assert.equal(preview.lateRooms, 1);
  assert.equal(preview.amount, 36_000);

  // Semua bayar lancar → tidak ada potongan.
  const allPaid = withTenants(2);
  const ok = evaluateOfflineArrears(allPaid);
  assert.equal(ok.verdict, 'tidak_ada_menunggak');
  assert.equal(ok.withheldHourly, 0);
  assert.equal(ok.effectiveHourly, 24_000);
});

test('P4-49: evaluasi batas maksimal offline 8 jam terhadap keseimbangan ekonomi', () => {
  const empty = evaluateOfflineCapBalance(createInitialState());
  assert.equal(empty.verdict, 'belum_ada_penghuni');
  assert.equal(empty.capHours, OFFLINE_MAX_HOURS);

  // 3 kamar × Rp 500.000/10 hari = Rp 150.000/hari sewa; offline 8 jam = Rp 288.000 → 1,92× sewa.
  const st = withTenants(3, { agreedRent: 500_000 });
  const ev = evaluateOfflineCapBalance(st);
  assert.equal(ev.capHours, 8);
  assert.equal(ev.hourlyRate, 36_000);
  assert.equal(ev.maxOfflineIncome, 288_000);
  assert.equal(ev.dailyRentIncome, 150_000);
  assert.equal(ev.ratioToRent, 1.92);
  assert.equal(ev.verdict, 'terlalu_besar');
  assert.match(ev.summary, /8 jam/);
  assert.match(ev.summary, /288\.000/);

  // Sewa Rp 1.000.000/10 hari = Rp 100.000/hari; offline maks Rp 96.000 → 0,96× → wajar.
  const wajar = evaluateOfflineCapBalance(withTenants(1, { agreedRent: 1_000_000 }));
  assert.equal(wajar.ratioToRent, 0.96);
  assert.equal(wajar.verdict, 'wajar');
  assert.equal(wajar.dailyOpCost, ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost);
  assert.ok(wajar.ratioToOpCost > 0);
});

test('P4-50: evaluasi hadiah login 7 hari (total, rata-rata, kurva, & biaya operasional)', () => {
  const ev = evaluateDailyLoginRewards();
  assert.equal(ev.days, 7);
  assert.equal(ev.totalMoney, 510_000);
  assert.equal(ev.avgMoneyPerDay, 72_857);
  assert.equal(ev.day1Money, 25_000);
  assert.equal(ev.day7Money, 150_000);
  assert.equal(ev.day7VsDay1, 6);
  assert.equal(ev.monotonicMoney, true);
  assert.equal(ev.totalLaundrySupplies, 15);
  assert.equal(ev.totalReputation, 9);
  assert.equal(ev.totalRating, 0.05);
  assert.equal(ev.weeklyOpCost, ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost * 7);
  assert.equal(ev.moneyVsOpCost, Math.round((ev.totalMoney / ev.weeklyOpCost) * 100) / 100);
  assert.ok(ev.moneyVsOpCost <= LOGIN_REWARD_MAX_VS_OP_COST);
  assert.equal(ev.verdict, 'wajar');
  assert.match(ev.summary, /510\.000/);
  assert.match(ev.summary, /72\.857/);
  assert.match(ev.advice, /bonus retensi/i);
});

test('P4-51: hadiah login menyesuaikan perkembangan pemain (bab & cabang, maks ×2)', () => {
  const fresh = createInitialState();
  assert.equal(getLoginRewardProgressMultiplier(fresh), 1);
  assert.equal(buildScaledLoginRewardTier(DAILY_LOGIN_REWARDS[0], fresh).money, 25_000);
  const freshEv = evaluateLoginRewardProgression(fresh);
  assert.equal(freshEv.verdict, 'dasar');
  assert.equal(freshEv.multiplier, 1);

  // 5 bab diklaim → ×1,4: Hari 1 35.000, Hari 7 210.000, deterjen 6 → 9.
  const mid = createInitialState();
  ensureStoryProgress(mid).claimedChapters = [1, 2, 3, 4, 5];
  assert.equal(getLoginRewardProgressMultiplier(mid), 1.4);
  const midEv = evaluateLoginRewardProgression(mid);
  assert.equal(midEv.verdict, 'berkembang');
  assert.equal(midEv.claimedChapters, 5);
  assert.equal(midEv.scaledDay1Tier.money, 35_000);
  assert.equal(midEv.scaledDay7Tier.money, 210_000);
  assert.equal(midEv.scaledDay7Tier.laundrySupplies, 9);
  assert.match(midEv.summary, /210\.000/);
  assert.match(midEv.scaledDay7Tier.summary, /Stok Deterjen \+9/);

  // Cabang Prestige 2 menambah +10% → ×1,5.
  mid.branchCount = 2;
  assert.equal(getLoginRewardProgressMultiplier(mid), 1.5);

  // Klaim aktual memakai tier terskala.
  const dayMs = new Date(2026, 7, 1, 9, 0).getTime();
  const before = mid.money;
  const check = checkDailyLoginReward(mid, dayMs);
  assert.equal(check.canClaim, true);
  assert.equal(check.tier.money, Math.round((DAILY_LOGIN_REWARDS[0].money * 1.5) / 1_000) * 1_000);
  const claimed = claimDailyLoginReward(mid, dayMs);
  assert.equal(claimed.claimed, true);
  assert.equal(mid.money, before + claimed.tier.money);

  // Cap pengali ×2 walau bab sudah banyak.
  const maxed = createInitialState();
  ensureStoryProgress(maxed).claimedChapters = Array.from({ length: 60 }, (_, i) => i + 1);
  assert.equal(getLoginRewardProgressMultiplier(maxed), 2);
  assert.equal(evaluateLoginRewardProgression(maxed).verdict, 'maksimal');
});

test('P4-52: ringkasan target berikutnya saat pemain kembali bermain', () => {
  const fresh = createInitialState();
  const summary = buildReturnSummary(fresh);
  assert.equal(summary.headline, '🎯 Target Berikutnya');
  assert.ok(summary.items.length >= 2 && summary.items.length <= 4);
  assert.ok(summary.items.some((i) => i.id.startsWith('chapter_')));
  assert.ok(summary.items.some((i) => i.id.startsWith('daily_')));
  assert.ok(summary.key.startsWith('return:1:'));
  for (const item of summary.items) {
    assert.ok(item.title.length > 0 && item.detail.length > 0 && item.menuHint.length > 0);
  }

  // Penghuni menunggak & hadiah mingguan siap klaim muncul sebagai target.
  const st = withTenants(1, { rentStatus: 'late' });
  st.weeklyChallenge = {
    week: 1,
    kind: 'collect_rent',
    title: 'Tagih Sewa Tepat Waktu 3× minggu ini',
    target: 3,
    progress: 3,
    rewardMoney: 65_000,
    rewardRating: 0.12,
    rewardLabel: 'Rp 65.000 + 0,12★',
    claimed: false,
  };
  const s2 = buildReturnSummary(st);
  assert.ok(s2.items.some((i) => i.id.startsWith('arrears_')));
  assert.ok(s2.items.some((i) => i.id === 'weekly_claim_1'));

  const html = renderReturnTargetBlock(fresh);
  assert.match(html, /Target Berikutnya/);
  assert.match(html, /HP → Tugas/);
});

test('P4-53: tantangan mingguan diskalakan untuk pemain late game', () => {
  assert.equal(getWeeklyChallengeWeek(1), 1);
  assert.equal(getWeeklyChallengeWeek(7), 1);
  assert.equal(getWeeklyChallengeWeek(8), 2);

  const fresh = createInitialState();
  const freshScaling = getWeeklyChallengeScaling(fresh);
  assert.equal(freshScaling.level, 1);
  assert.equal(freshScaling.isLateGame, false);
  assert.equal(freshScaling.targetMultiplier, 1);
  assert.equal(freshScaling.rewardMultiplier, 1);
  const freshWc = ensureWeeklyChallengeState(fresh);
  assert.equal(freshWc.week, 1);
  assert.equal(freshWc.kind, 'repair_or_clean');
  assert.equal(freshWc.target, 4);
  assert.equal(freshWc.rewardMoney, 55_000);
  assert.equal(freshWc.rewardLabel, 'Rp 55.000 + 0,10★');
  assert.equal(evaluateWeeklyChallengeLateGame(fresh).verdict, 'sesuai');

  // Level 6 (5 bab diklaim) = late game → target ×1,1 (4 → 5), hadiah ×1,5 (55.000 → 82.500).
  const late = createInitialState();
  ensureStoryProgress(late).claimedChapters = [1, 2, 3, 4, 5];
  const lateScaling = getWeeklyChallengeScaling(late);
  assert.equal(lateScaling.level, WEEKLY_CHALLENGE_LATE_GAME_LEVEL);
  assert.equal(lateScaling.isLateGame, true);
  assert.equal(lateScaling.targetMultiplier, 1.1);
  assert.equal(lateScaling.rewardMultiplier, 1.5);
  const lateWc = ensureWeeklyChallengeState(late);
  assert.equal(lateWc.target, 5);
  assert.equal(lateWc.rewardMoney, 82_500);
  assert.equal(lateWc.rewardLabel, 'Rp 82.500 + 0,10★');
  assert.equal(evaluateWeeklyChallengeLateGame(late).verdict, 'sesuai');

  // Tantangan lama yang belum diskalakan terdeteksi terlalu ringan.
  const stale = evaluateWeeklyChallengeLateGame(late, { ...lateWc, target: 4 });
  assert.equal(stale.verdict, 'terlalu_ringan');
  assert.match(stale.summary, /ideal 5/);

  // Idempoten di minggu yang sama; minggu berikutnya memilih tantangan berikutnya.
  const sameWeek = ensureWeeklyChallengeState(late);
  assert.equal(sameWeek, lateWc);
  late.day = 8;
  const nextWeek = ensureWeeklyChallengeState(late);
  assert.equal(nextWeek.week, 2);
  assert.equal(nextWeek.kind, 'collect_rent');
  assert.equal(nextWeek.target, Math.ceil(3 * 1.1));

  const html = renderTasksTab(late);
  assert.match(html, /Tantangan mingguan/);
  assert.match(html, /ideal/);
});

test('P4-54: sisa konfigurasi offline income Warung Pecel sudah dibersihkan', async () => {
  const st = withTenants(1);
  const t0 = new Date(2026, 7, 10, 8, 0).getTime();
  touchLastSeenTimestamp(st, t0);
  const preview = computeOfflineIncome(st, t0 + 2 * 3_600_000);
  assert.equal('hasWarung' in preview, false);
  // Tanpa Laundry: hanya kamar terisi (12.000/jam × 2 jam = 24.000).
  assert.equal(preview.amount, 24_000);

  // Warung/Kios lama tidak lagi menambah tarif offline.
  const kios = withTenants(1);
  kios.sideBusiness = 'kios';
  touchLastSeenTimestamp(kios, t0);
  assert.equal(computeOfflineIncome(kios, t0 + 2 * 3_600_000).amount, 24_000);

  const mod = await import('../src/game/core/retentionRules.ts');
  assert.equal('OFFLINE_WARUNG_PER_HOUR' in mod, false);

  const report = evaluateOfflineIncomeBalance(st);
  assert.match(report.warungNote, /Warung Pecel nonaktif/);

  // Klaim offline menambah uang sesuai preview & reset timestamp.
  const before = st.money;
  const claimed = claimOfflineIncome(st, t0 + 2 * 3_600_000);
  assert.equal(claimed.eligible, true);
  assert.equal(st.money, before + 24_000);
});

test('kartu retensi & motivasi bermain tampil di HP Juragan → Tugas', () => {
  const st = withTenants(3);
  const html = renderRetentionEvalCard(st);
  assert.match(html, /Evaluasi Retensi & Motivasi Bermain/);
  assert.match(html, /Offline kamar per jam/);
  assert.match(html, /Offline Laundry per jam/);
  assert.match(html, /Penghuni menunggak/);
  assert.match(html, /Batas offline 8 jam/);
  assert.match(html, /Hadiah login 7 hari/);
  assert.match(html, /Skala hadiah login/);
  assert.match(html, /Tantangan mingguan late game/);
  assert.match(html, /Warung Pecel nonaktif/);

  const tasksHtml = renderTasksTab(st);
  assert.match(tasksHtml, /Evaluasi Retensi & Motivasi Bermain/);
});

test('8C: tunggakan prioritas dan hanya sisa pembayaran dihitung', () => {
  const st = withTenants(2, { rentStatus: 'late', agreedRent: 500_000, partialRentPaid: 200_000 });
  const target = buildReturnSummary(st).items[0];
  assert.match(target.id, /^arrears_/);
  assert.match(target.detail, /600[.,]000/);
});
