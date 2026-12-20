import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import {
  canSleepNow,
  computeSprintEnergyAfter,
  EARLY_SLEEP_HOUR,
  hasActiveLaundryWork,
  needsEarlySleepConfirmation,
  NORMAL_SLEEP_HOUR,
  SPRINT_ENERGY_DRAIN_PER_SEC,
  SPRINT_ENERGY_FLOOR,
} from '../src/game/core/sleepRules.ts';
import {
  checkDailyLoginReward,
  claimDailyLoginReward,
  claimOfflineIncome,
  computeOfflineIncome,
  OFFLINE_LAUNDRY_PER_HOUR,
  OFFLINE_MAX_HOURS,
  OFFLINE_PER_OCCUPIED_ROOM_PER_HOUR,
  OFFLINE_WARUNG_PER_HOUR,
  touchLastSeenTimestamp,
} from '../src/game/core/retentionRules.ts';
import { renderRt04FestivalCalendarCard } from '../src/ui/phone/calendarTab.ts';
import {
  applyNpcGift,
  FAVORITE_GIFT_BONUS,
  getFavoriteGiftForNpc,
  getTenantAffinityKey,
} from '../src/story/friendship.ts';
import { getCollectionBookSummary, recordDiscoveredCrop, recordDiscoveredFish } from '../src/story/collectionBook.ts';
import { renderCollectionAlbumCard } from '../src/ui/phone/tasksTab.ts';
import {
  buyStaffAutomation,
  buyToolUpgrade,
  getRiniLaundrySpeedMultiplier,
  runUjangMorningAutomation,
  STAFF_AUTOMATION_CATALOG,
  TOOL_UPGRADE_CATALOG,
} from '../src/game/core/automationUpgrades.ts';
import { advanceLeftLotGardenDay, harvestGardenPlot, plantGardenCrop } from '../src/game/sideZone/gardenRules.ts';
import { recordLandedFishingCatch, rollFishingCatch } from '../src/game/sideZone/fishingRules.ts';

describe('Item #7: Tidur lebih awal 18.00 & konsumsi energi lebih longgar', () => {
  it('mengizinkan tidur mulai jam 18.00 dengan konfirmasi sampai 20.59', () => {
    assert.equal(EARLY_SLEEP_HOUR, 18);
    assert.equal(NORMAL_SLEEP_HOUR, 21);
    assert.equal(canSleepNow(17.9, 60, false), false);
    assert.equal(canSleepNow(18.0, 60, false), true);
    assert.equal(canSleepNow(21.0, 60, false), true);
    assert.equal(canSleepNow(2.0, 60, false), true);
    assert.equal(canSleepNow(12.0, 0, false), true);
    assert.equal(canSleepNow(12.0, 60, true), true);

    assert.equal(needsEarlySleepConfirmation(18.0, 60, false), true);
    assert.equal(needsEarlySleepConfirmation(20.5, 60, false), true);
    assert.equal(needsEarlySleepConfirmation(21.0, 60, false), false);
    assert.equal(needsEarlySleepConfirmation(18.5, 0, false), false);
    assert.equal(needsEarlySleepConfirmation(18.5, 60, true), false);
  });

  it('konsumsi energi lari lebih santai dan berhenti di lantai 8%', () => {
    assert.ok(SPRINT_ENERGY_DRAIN_PER_SEC < 1.5);
    const after2s = computeSprintEnergyAfter(50, 2);
    assert.ok(Math.abs(after2s - (50 - 2 * SPRINT_ENERGY_DRAIN_PER_SEC)) < 1e-6);
    assert.equal(computeSprintEnergyAfter(10, 10), SPRINT_ENERGY_FLOOR);
  });

  it('hasActiveLaundryWork mendeteksi cucian dipegang, pelanggan menunggu, atau mesin berjalan', () => {
    const st = createInitialState();
    assert.equal(hasActiveLaundryWork(st), false);
    st.sideBusiness = 'laundry';
    st.laundry = {
      machines: [
        { id: 0, status: 'idle', customerId: null, customerName: '', clothesCount: 0, progress: 0 },
      ],
      customers: [],
      held: null,
      todayRevenue: 0,
      todayCustomersServed: 0,
      todayClothesWashed: 0,
      doorOpen: false,
    };
    assert.equal(hasActiveLaundryWork(st), false);
    st.laundry.machines[0].status = 'washing';
    assert.equal(hasActiveLaundryWork(st), true);
    st.laundry.machines[0].status = 'idle';
    st.laundry.held = { customerId: 'c1', customerName: 'Rina', clothesCount: 4, stage: 'dirty' };
    assert.equal(hasActiveLaundryWork(st), true);
  });
});

describe('Item #10: Daily Login Streak 7 hari, Offline Income cap 8 jam, & Kalender RT 04', () => {
  it('Daily Login Streak bertambah per hari kalender, tidak bisa klaim 2x di hari sama, dan reset bila bolong', () => {
    const st = createInitialState();
    const startMoney = st.money;
    const d1 = new Date(2026, 4, 1, 9, 0).getTime();
    const d2 = new Date(2026, 4, 2, 9, 0).getTime();
    const d5 = new Date(2026, 4, 5, 9, 0).getTime();

    const first = claimDailyLoginReward(st, d1);
    assert.equal(first.claimed, true);
    assert.equal(first.streak, 1);
    assert.equal(st.money, startMoney + first.tier.money);

    // Hari yang sama tidak bisa klaim lagi
    const dup = claimDailyLoginReward(st, d1 + 3_600_000);
    assert.equal(dup.claimed, false);

    // Hari berikutnya naik ke streak 2
    const second = claimDailyLoginReward(st, d2);
    assert.equal(second.claimed, true);
    assert.equal(second.streak, 2);

    // Bolong 3 hari → reset ke hari 1
    const afterGap = claimDailyLoginReward(st, d5);
    assert.equal(afterGap.claimed, true);
    assert.equal(afterGap.streak, 1);
  });

  it('Streak hari ke-7 memberi bonus mingguan lalu kembali ke hari 1 di hari ke-8', () => {
    const st = createInitialState();
    let dayMs = new Date(2026, 5, 1, 10, 0).getTime();
    for (let i = 1; i <= 7; i++) {
      const res = claimDailyLoginReward(st, dayMs);
      assert.equal(res.claimed, true);
      assert.equal(res.streak, i);
      dayMs += 86_400_000;
    }
    const day8 = checkDailyLoginReward(st, dayMs);
    assert.equal(day8.canClaim, true);
    assert.equal(day8.nextStreak, 1);
  });

  it('Offline Income butuh minimal 30 menit, dikap maksimal 8 jam, dan reset setelah diklaim', () => {
    const st = createInitialState();
    st.rooms[0].tenant = generateProspectiveTenant(false, [500_000]);
    st.warungTendaOwned = true;
    st.sideBusiness = 'laundry';

    const t0 = new Date(2026, 5, 10, 8, 0).getTime();
    touchLastSeenTimestamp(st, t0);

    // Di bawah 30 menit → tidak eligible
    const tooSoon = computeOfflineIncome(st, t0 + 20 * 60_000);
    assert.equal(tooSoon.eligible, false);
    assert.equal(tooSoon.amount, 0);

    // 48 jam offline → tetap dikap di 8 jam
    const capped = computeOfflineIncome(st, t0 + 48 * 3_600_000);
    assert.equal(capped.eligible, true);
    assert.equal(capped.cappedHours, OFFLINE_MAX_HOURS);
    const expected =
      (OFFLINE_PER_OCCUPIED_ROOM_PER_HOUR + OFFLINE_WARUNG_PER_HOUR + OFFLINE_LAUNDRY_PER_HOUR) *
      OFFLINE_MAX_HOURS;
    assert.equal(capped.amount, expected);

    const beforeMoney = st.money;
    const claimed = claimOfflineIncome(st, t0 + 48 * 3_600_000);
    assert.equal(claimed.eligible, true);
    assert.equal(st.money, beforeMoney + expected);

    // Langsung cek ulang setelah klaim → tidak eligible lagi
    assert.equal(computeOfflineIncome(st, t0 + 48 * 3_600_000 + 1000).eligible, false);
  });

  it('Kalender RT 04 menampilkan jadwal Festival 4 Musim & status musim aktif', () => {
    const st = createInitialState();
    st.day = 5;
    const html = renderRt04FestivalCalendarCard(st);
    assert.ok(html.includes('Kalender RT 04'));
    assert.ok(html.includes('Festival Musim Semi'));
    assert.ok(html.includes('Festival Musim Panas'));
    assert.ok(html.includes('Festival Musim Gugur'));
    assert.ok(html.includes('Festival Musim Salju'));
  });
});

describe('Item #11: Bingkisan Favorit per NPC & Buku Koleksi / Album RT 04', () => {
  it('bingkisan favorit per NPC warga memberi bonus kedekatan lebih tinggi & reaksi unik', () => {
    const st = createInitialState();
    st.money = 500_000;
    st.leftLotGarden = { plots: [], totalHarvested: 3 };
    st.leftLotFishing = { lastFishedDay: 1, castsToday: 0, totalCaught: 2, bestCatchId: 'lele', fishStock: { lele: 2 } };

    assert.equal(getFavoriteGiftForNpc('bu_dewi'), 'sayur_kebun');
    assert.equal(getFavoriteGiftForNpc('pak_rt'), 'ikan_kolam');
    assert.equal(getFavoriteGiftForNpc('kang_ujang'), 'ikan_kolam');
    assert.equal(getFavoriteGiftForNpc('mbak_rini'), 'kopi_hangat');

    const favBuDewi = applyNpcGift(st, 'bu_dewi', 'sayur_kebun');
    assert.equal(favBuDewi.applied, true);
    assert.equal(favBuDewi.isFavorite, true);
    assert.equal(favBuDewi.delta, 18 + FAVORITE_GIFT_BONUS);

    const nonFavMbakRini = applyNpcGift(st, 'mbak_rini', 'sayur_kebun');
    assert.equal(nonFavMbakRini.applied, true);
    assert.equal(nonFavMbakRini.isFavorite, false);
    assert.equal(nonFavMbakRini.delta, 18);

    // Penghuni punya bingkisan favorit deterministik + reaksi favorit (★)
    const tenantKey = getTenantAffinityKey('Dimas', 101, 1);
    const tenantFav = getFavoriteGiftForNpc(tenantKey);
    const tenantGift = applyNpcGift(st, tenantKey, tenantFav);
    assert.equal(tenantGift.applied, true);
    assert.equal(tenantGift.isFavorite, true);
    assert.ok(tenantGift.reactionText.includes('★'));
  });

  it('Buku Koleksi mencatat ikan (tanpa sampah), hasil panen kebun, & Heart Events', () => {
    const st = createInitialState();
    st.money = 500_000;

    // Tangkap sepatu tua tidak masuk koleksi, tangkap gurame masuk koleksi
    assert.equal(recordDiscoveredFish(st, 'sepatu_tua'), false);
    recordLandedFishingCatch(st, 'gurame', true, 3.8);
    assert.equal(recordDiscoveredCrop(st, 'kangkung'), true);

    // Panen tomat di kebun otomatis mencatat ke Buku Koleksi
    plantGardenCrop(st, 0, 'tomat');
    st.leftLotGarden!.plots[0].growthDays = 3;
    harvestGardenPlot(st, 0, 'sell');

    const summary = getCollectionBookSummary(st);
    assert.equal(summary.fishFound, 1);
    assert.equal(summary.cropsFound, 2);
    assert.ok(summary.fish.find((f) => f.id === 'gurame')?.discovered);
    assert.ok(summary.crops.find((c) => c.id === 'tomat')?.discovered);

    const html = renderCollectionAlbumCard(st);
    assert.ok(html.includes('Buku Koleksi / Album RT 04'));
    assert.ok(html.includes('Gurame Babon'));
    assert.ok(html.includes('Tomat Segar'));
  });
});

describe('Item #12: Otomasi Staf & Money Sink Alat Kebun/Pancing', () => {
  it('Otomasi Kang Ujang butuh rekrut dulu, lalu otomatis bereskan sampah, lampu, & WiFi tiap pagi', () => {
    const st = createInitialState();
    st.money = 5_000_000;

    // Belum rekrut Kang Ujang → ditolak
    assert.equal(buyStaffAutomation(st, 'ujangAutoMaintain').ok, false);

    st.staffHired = true;
    const bought = buyStaffAutomation(st, 'ujangAutoMaintain');
    assert.equal(bought.ok, true);
    assert.equal(bought.cost, STAFF_AUTOMATION_CATALOG.ujangAutoMaintain.price);

    // Pasang sampah halaman, lampu putus, & WiFi merah
    st.trashSpots[0].active = true;
    st.rooms[0].lampBroken = true;
    st.wifiBroken = true;

    const report = runUjangMorningAutomation(st);
    assert.equal(report.ran, true);
    assert.ok(report.trashCleared >= 1);
    assert.ok(report.lampsFixed >= 1);
    assert.equal(report.wifiFixed, true);
    assert.ok(st.rooms.every((r) => !r.lampBroken));
    assert.equal(st.wifiBroken, false);
  });

  it('Otomasi Mbak Rini menggandakan kecepatan laundry menjadi 2x', () => {
    const st = createInitialState();
    st.money = 5_000_000;
    assert.equal(getRiniLaundrySpeedMultiplier(st), 1);

    st.laundryStaffHired = true;
    assert.equal(getRiniLaundrySpeedMultiplier(st), 1);

    const bought = buyStaffAutomation(st, 'riniAutoLaundry');
    assert.equal(bought.ok, true);
    assert.equal(getRiniLaundrySpeedMultiplier(st), 2);
  });

  it('Penyiram Otomatis menumbuhkan kebun tanpa disiram manual & Joran Pro meningkatkan peluang ikan langka', () => {
    const st = createInitialState();
    st.money = 5_000_000;

    plantGardenCrop(st, 0, 'kangkung');
    const boughtSprinkler = buyToolUpgrade(st, 'autoSprinkler');
    assert.equal(boughtSprinkler.ok, true);
    assert.equal(boughtSprinkler.cost, TOOL_UPGRADE_CATALOG.autoSprinkler.price);

    // Tidak disiram manual & tidak hujan → tetap tumbuh berkat Penyiram Otomatis
    const adv = advanceLeftLotGardenDay(st, false);
    assert.equal(adv.grownCount, 1);
    assert.equal(st.leftLotGarden!.plots[0].growthDays, 1);

    // Joran Pro meningkatkan rasio Gurame Babon Langka secara signifikan
    const boughtRod = buyToolUpgrade(st, 'proFishingRod');
    assert.equal(boughtRod.ok, true);
    let rareNormal = 0;
    let rarePro = 0;
    const samples = 200;
    for (let i = 0; i < samples; i++) {
      const r = i / samples;
      if (rollFishingCatch(r, false, false).id === 'gurame') rareNormal++;
      if (rollFishingCatch(r, false, true).id === 'gurame') rarePro++;
    }
    assert.ok(rarePro > rareNormal, `Expected pro rod rare catches (${rarePro}) > normal (${rareNormal})`);
  });
});
