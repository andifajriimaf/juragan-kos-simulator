import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createInitialState } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import type { TenantData } from '../src/types.ts';
import {
  buildRentContractOptions,
  getContractShortLabel,
  isPeakRentSeason,
  nextContractBillDay,
} from '../src/game/economy/rentContracts.ts';
import {
  areRoomsAdjacent,
  computeHarmonyRentBonus,
  evaluateAllNeighborPairs,
  getRoomChemistrySummary,
  pickNeighborClashForWaMediation,
} from '../src/game/tenant/neighborChemistry.ts';
import {
  buildSeasonalNewspaperIfDue,
  getBirthdaysForDate,
  getCalendarDateNumber,
  getTenantBirthdayDate,
  isNpcBirthdayToday,
  markSeasonalNewspaperSeen,
  renderSeasonalNewspaperHtml,
  tryCreateTenantReferralProspect,
  tryTriggerAlumniGiftEvent,
} from '../src/story/socialLifeEvents.ts';
import { addNpcAffinity, applyNpcGift, getTenantAffinityKey } from '../src/story/friendship.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { renderCalendarTab } from '../src/ui/phone/calendarTab.ts';
import { renderCollectionAlbumCard } from '../src/ui/phone/tasksTab.ts';

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    ...generateProspectiveTenant(false, [500_000], []),
    name: 'Budi Santoso',
    archetype: 'mahasiswa',
    archetypeLabel: 'Mahasiswa',
    trait: 'ramah',
    dailyBudget: 600_000,
    rentStatus: 'paid',
    daysStayed: 5,
    nextBillDay: 11,
    agreedRent: 500_000,
    satisfaction: 88,
    movedInDay: 1,
    ...overrides,
  };
}

describe('#33 Jalur Referensi Teman Penghuni Puas', () => {
  it('menghadirkan calon penyewa instan dengan kepuasan awal +10% jika penghuni puas >=85% & hati >=3', () => {
    const st = createInitialState();
    st.day = 6;
    st.rooms[0].tenant = makeTenant({ name: 'Raka Pratama', satisfaction: 90, movedInDay: 1 });
    st.prospectiveTenant = null;
    // Naikkan kedekatan ke >= 3 hati (threshold hati ke-3 = 55)
    const key = getTenantAffinityKey('Raka Pratama', st.rooms[0].id, 1);
    addNpcAffinity(st, key, 60);

    const res = tryCreateTenantReferralProspect(st, [500_000], ['Raka Pratama']);
    assert.equal(res.triggered, true);
    assert.equal(res.referrerName, 'Raka Pratama');
    assert.ok(res.prospect);
    assert.equal(res.prospect.referredByName, 'Raka Pratama');
    assert.ok((res.prospect.satisfaction ?? 0) >= 82);
    assert.ok(res.waMessage && res.waMessage.includes(res.prospect.name));

    // Cooldown 5 hari mencegah spam di hari berikutnya
    st.day = 7;
    st.prospectiveTenant = null;
    const second = tryCreateTenantReferralProspect(st, [500_000], ['Raka Pratama']);
    assert.equal(second.triggered, false);
  });

  it('tidak memicu referensi jika hati < 3 atau kepuasan < 85%', () => {
    const st = createInitialState();
    st.day = 6;
    st.rooms[0].tenant = makeTenant({ name: 'Dina', satisfaction: 78, movedInDay: 1 });
    addNpcAffinity(st, getTenantAffinityKey('Dina', st.rooms[0].id, 1), 80);
    assert.equal(tryCreateTenantReferralProspect(st, [500_000], ['Dina']).triggered, false);
  });
});

describe('#34 Kontrak Sewa Fleksibel', () => {
  it('menyediakan paket Bulanan, 3 Bulan DP (-5% cair di muka), & Mingguan (+20% / +25% musim ramai)', () => {
    const normalOpts = buildRentContractOptions(500_000, 2);
    assert.equal(isPeakRentSeason(2), false);
    assert.equal(normalOpts.length, 3);

    const monthly = normalOpts.find((o) => o.type === 'monthly')!;
    const quarterly = normalOpts.find((o) => o.type === 'quarterly')!;
    const weekly = normalOpts.find((o) => o.type === 'weekly')!;

    assert.equal(monthly.upfrontPayment, 500_000);
    assert.equal(quarterly.upfrontPayment, 1_425_000); // 3 * 500rb * 0.95
    assert.equal(weekly.upfrontPayment, 300_000); // 250rb * 1.2

    // Musim ramai jelang Festival RT 04 (hari ke-5..7 musim)
    assert.equal(isPeakRentSeason(6), true);
    const peakWeekly = buildRentContractOptions(500_000, 6).find((o) => o.type === 'weekly')!;
    assert.equal(peakWeekly.isPeakSeasonBonus, true);
    assert.ok(peakWeekly.upfrontPayment > weekly.upfrontPayment);

    assert.equal(nextContractBillDay(10, 'monthly'), 20);
    assert.equal(nextContractBillDay(10, 'quarterly'), 40);
    assert.equal(nextContractBillDay(10, 'weekly'), 15);
    assert.equal(getContractShortLabel(undefined), 'Kontrak Bulanan');
  });
});

describe('#35 Chemistry Antar-Kamar', () => {
  it('memberikan Bonus Harmoni Blok (+5% sewa & kepuasan stabil) untuk tetangga cocok', () => {
    const st = createInitialState();
    st.rooms[0].tenant = makeTenant({ name: 'Andi', archetype: 'mahasiswa' });
    st.rooms[1].tenant = makeTenant({ name: 'Bima', archetype: 'mahasiswa' });

    assert.equal(areRoomsAdjacent(st.rooms[0], st.rooms[1]), true);
    const pairs = evaluateAllNeighborPairs(st.rooms);
    assert.equal(pairs.length, 1);
    assert.equal(pairs[0].kind, 'harmony');

    const chem = getRoomChemistrySummary(st.rooms, st.rooms[0].id);
    assert.equal(chem.hasHarmony, true);
    assert.equal(chem.rentBonusMultiplier, 1.05);
    assert.equal(chem.satisfactionDailyDelta, 1);
    assert.equal(computeHarmonyRentBonus(st.rooms, st.rooms[0].id, 600_000), 30_000);
  });

  it('mendeteksi gesekan kebiasaan tetangga & memilih pasangan untuk mediasi WA', () => {
    const st = createInitialState();
    st.day = 8;
    st.rooms[0].tenant = makeTenant({ name: 'Rio', archetype: 'gamer' });
    st.rooms[1].tenant = makeTenant({ name: 'Sinta', archetype: 'karyawan' });

    const chem = getRoomChemistrySummary(st.rooms, st.rooms[0].id);
    assert.equal(chem.hasClash, true);
    assert.equal(chem.satisfactionDailyDelta, -1);

    const clash = pickNeighborClashForWaMediation(st);
    assert.ok(clash);
    assert.equal(clash.kind, 'clash');
  });
});

describe('#38 Hari Ulang Tahun Penghuni & NPC', () => {
  it('menandai ulang tahun di Kalender RT 04, memberi 2x hati, WA spesial, & kartu kenangan di Album', () => {
    const st = createInitialState();
    st.day = 5; // Tanggal 5 = ulang tahun Bu Dewi
    assert.equal(getCalendarDateNumber(st.day), 5);
    assert.equal(isNpcBirthdayToday(st, 'bu_dewi'), true);

    const birthdays = getBirthdaysForDate(st, 5);
    assert.ok(birthdays.some((b) => b.key === 'bu_dewi'));

    // Kalender RT 04 menampilkan kartu ulang tahun Bu Dewi
    const calTab = renderCalendarTab(st, 5);
    assert.ok(calTab.html.includes('Ulang Tahun Bu Dewi'));
    assert.ok(calTab.html.includes('Ultah 2× ♥'));

    // Beri bingkisan tepat di hari ultah Bu Dewi -> 2x delta + WA spesial + kenangan Album RT 04
    st.money = 100_000;
    const giftRes = applyNpcGift(st, 'bu_dewi', 'kopi_hangat');
    assert.equal(giftRes.applied, true);
    assert.equal(giftRes.isBirthday, true);
    assert.equal(giftRes.delta, 24); // base 12 * 2 pada hari ultah
    assert.ok(giftRes.birthdayWaReply && giftRes.birthdayWaReply.includes('Bu Dewi'));

    const albumHtml = renderCollectionAlbumCard(st);
    assert.ok(albumHtml.includes('Kartu Kenangan Ulang Tahun'));
    assert.ok(albumHtml.includes('Bu Dewi'));

    // Penghuni save lama tanpa birthdayDate tetap punya tanggal lahir deterministik
    const bDate = getTenantBirthdayDate({ name: 'Nadia' });
    assert.ok(bDate >= 1 && bDate <= 30);
    assert.equal(getTenantBirthdayDate({ name: 'Nadia' }), bDate);
  });
});

describe('#41 Kabar & Oleh-Oleh Alumni', () => {
  it('mengirim kabar sukses + hadiah (tip/bibit/testimoni 5 bintang) dengan cooldown 6 hari', () => {
    const st = createInitialState();
    st.day = 15;
    const sp = ensureStoryProgress(st);
    sp.alumni = [{ name: 'Fajar', archetype: 'karyawan', roomId: 101, day: 10 }];

    // rng < 0.45 memicu event; roll 0.1 -> tip_money
    let step = 0;
    const fixedRng = () => [0.2, 0.0, 0.1][step++] ?? 0.1;
    const moneyBefore = st.money;
    const res = tryTriggerAlumniGiftEvent(st, fixedRng);
    assert.equal(res.triggered, true);
    assert.equal(res.kind, 'tip_money');
    assert.equal(res.alumniName, 'Fajar');
    assert.equal(st.money, moneyBefore + 120_000);
    assert.ok(res.waMessage && res.waMessage.includes('Fajar'));

    // Cooldown 6 hari
    st.day = 18;
    assert.equal(tryTriggerAlumniGiftEvent(st, () => 0.1).triggered, false);
  });
});

describe('#43 Koran RT 04 Akhir Musim', () => {
  it('terbit 1 halaman saat pergantian musim (hari 11, 21, ...) dengan rekor pribadi & tajuk Rival Somad', () => {
    const st = createInitialState();
    st.day = 10; // Masih akhir musim pertama, belum ganti musim
    assert.equal(buildSeasonalNewspaperIfDue(st), null);

    st.day = 11; // Hari pertama musim ke-2!
    st.rooms[0].tenant = makeTenant({ name: 'Lestari', daysStayed: 10 });
    st.leftLotShippingBin = {
      items: [],
      totalShippedCount: 5,
      totalShippedEarned: 200_000,
      bestPayoutAmount: 175_000,
    };
    ensureStoryProgress(st).bestLaundryDayRevenue = 95_000;

    const issue = buildSeasonalNewspaperIfDue(st);
    assert.ok(issue);
    assert.equal(issue.seasonIndex, 1);
    assert.equal(issue.bestShippingPayout, 175_000);
    assert.equal(issue.bestLaundryDayRevenue, 95_000);
    assert.ok(issue.longestTenantName.includes('Lestari'));

    const html = renderSeasonalNewspaperHtml(issue);
    assert.ok(html.includes('data-seasonal-newspaper="1"'));
    assert.ok(html.includes('KORAN RT 04'));
    assert.ok(html.includes('Lestari'));

    markSeasonalNewspaperSeen(st, issue.seasonIndex);
    assert.equal(buildSeasonalNewspaperIfDue(st), null);
  });
});
