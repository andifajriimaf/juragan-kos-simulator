import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  getProspectiveArrivalRateMultiplier,
  isProspectiveArrivalWindowOpen,
  PROSPECTIVE_ARRIVAL_END_HOUR,
  PROSPECTIVE_ARRIVAL_START_HOUR,
  PROSPECTIVE_INTRO_START_HOUR,
  SECONDS_PER_IN_GAME_HOUR,
  tickGameClockState,
  type GameClockTickHost,
} from '../src/game/core/gameClockTick.ts';

function createClockHost(overrides?: {
  timeOfDay?: number;
  timeSpeed?: 1 | 2 | 3;
  isSitting?: boolean;
}) {
  const state = createInitialState();
  state.timeOfDay = overrides?.timeOfDay ?? 6;
  let energySpent = 0;
  let hudUpdates = 0;
  const host: GameClockTickHost = {
    state,
    controls: { isSitting: overrides?.isSitting ?? false },
    timeSpeed: overrides?.timeSpeed ?? 1,
    laundryPanelOpen: true,
    buDewiRemindDay: 0,
    spendEnergy(amount: number) {
      energySpent += amount;
      state.energy = Math.max(0, (state.energy ?? 100) - amount);
    },
    updateHUD() {
      hudUpdates += 1;
    },
    logBankTx() {},
    syncAndSave() {},
    save() {},
    pushWaSimple() {},
    adjustTenantSatisfaction() {},
    scaleRewardByLevel(baseRp: number) {
      return baseRp;
    },
    toast() {},
  };
  return {
    host,
    getEnergySpent: () => energySpent,
    getHudUpdates: () => hudUpdates,
  };
}

describe('gameClockTick — laju waktu 45 detik per jam in-game (1×)', () => {
  it('konstanta SECONDS_PER_IN_GAME_HOUR bernilai 45 detik', () => {
    assert.equal(SECONDS_PER_IN_GAME_HOUR, 45);
  });

  it('pada 1×: 45 detik nyata memajukan 1 jam penuh (06.00 → 07.00) & menguras 5 energi saat tidak duduk', () => {
    const { host, getEnergySpent, getHudUpdates } = createClockHost({ timeOfDay: 6, timeSpeed: 1 });
    const res = tickGameClockState(host, 45);
    assert.equal(res.prevHour, 6);
    assert.equal(res.curHour, 7);
    assert.ok(Math.abs(host.state.timeOfDay - 7) < 1e-9);
    assert.equal(getEnergySpent(), 5);
    assert.equal(getHudUpdates(), 1);
    assert.equal(host.laundryPanelOpen, false);
  });

  it('pada 1×: 06.00–18.00 membutuhkan tepat 540 detik nyata (9 menit)', () => {
    const { host } = createClockHost({ timeOfDay: 6, timeSpeed: 1, isSitting: true });
    for (let i = 0; i < 540; i++) {
      tickGameClockState(host, 1);
    }
    assert.ok(Math.abs(host.state.timeOfDay - 18) < 1e-9);
  });

  it('pada 2× dan 3×: laju mengikuti pengali timeSpeed secara proporsional', () => {
    const h2 = createClockHost({ timeOfDay: 8, timeSpeed: 2, isSitting: true });
    tickGameClockState(h2.host, 45);
    assert.ok(Math.abs(h2.host.state.timeOfDay - 10) < 1e-9);

    const h3 = createClockHost({ timeOfDay: 8, timeSpeed: 3, isSitting: true });
    tickGameClockState(h3.host, 45);
    assert.ok(Math.abs(h3.host.state.timeOfDay - 11) < 1e-9);
  });

  it('tidak melebihi batas malam 23.5 (23:30) dan tidak menguras energi saat sedang duduk', () => {
    const { host, getEnergySpent } = createClockHost({ timeOfDay: 23.2, timeSpeed: 1, isSitting: true });
    tickGameClockState(host, 90);
    assert.equal(host.state.timeOfDay, 23.5);
    assert.equal(getEnergySpent(), 0);
  });

  it('deadline 21:30 hanya mengirim WA untuk titipan Bu Dewi yang berasal dari WA', () => {
    const runExpire = (viaWa: boolean) => {
      const { host } = createClockHost({ timeOfDay: 21.4, timeSpeed: 1, isSitting: true });
      const pushed: number[] = [];
      host.pushWaSimple = (roomIndex: number) => {
        pushed.push(roomIndex);
      };
      host.state.rooms[0].tenant = {
        name: 'Rina',
        archetypeLabel: 'Mahasiswi',
        rentStatus: 'paid',
        satisfaction: 75,
      } as unknown as NonNullable<(typeof host.state.rooms)[number]['tenant']>;
      host.state.buDewiOrder = {
        roomIndex: 0,
        tenantName: 'Rina',
        itemLabel: 'Pecel Lele',
        cost: 20_000,
        tip: 4_500,
        paidUpfront: true,
        status: 'accepted',
        viaWa,
        pickedUp: false,
        day: host.state.day,
      };
      tickGameClockState(host, 45);
      assert.equal(host.state.buDewiOrder, null);
      return pushed.length;
    };

    assert.equal(runExpire(false), 0);
    assert.equal(runExpire(true), 1);
  });
});

describe('isProspectiveArrivalWindowOpen — aturan jam datang calon penyewa kos', () => {
  it('konstanta jam datang sesuai: reguler 12.00–20.00 & pengecualian intro 08.00–20.00', () => {
    assert.equal(PROSPECTIVE_ARRIVAL_START_HOUR, 12);
    assert.equal(PROSPECTIVE_ARRIVAL_END_HOUR, 20);
    assert.equal(PROSPECTIVE_INTRO_START_HOUR, 8);
  });

  it('Hari 2+ (setelah punya penghuni pertama): pagi 06.00–11.59 bebas tanpa calon penyewa', () => {
    assert.equal(isProspectiveArrivalWindowOpen(2, 6, 1), false);
    assert.equal(isProspectiveArrivalWindowOpen(2, 8.5, 1), false);
    assert.equal(isProspectiveArrivalWindowOpen(5, 11.99, 3), false);
  });

  it('Hari 2+ (setelah punya penghuni pertama): calon penyewa boleh datang siang–malam 12.00–19.59 (batas tunggu 3 jam tuntas sebelum 23.30)', () => {
    assert.equal(isProspectiveArrivalWindowOpen(2, 12, 1), true);
    assert.equal(isProspectiveArrivalWindowOpen(2, 16.5, 2), true);
    assert.equal(isProspectiveArrivalWindowOpen(4, 19.99, 3), true);
    assert.equal(isProspectiveArrivalWindowOpen(4, 20, 3), false);
    assert.equal(isProspectiveArrivalWindowOpen(4, 23, 3), false);
  });

  it('Pengecualian Hari 1 (intro) & sebelum menerima penghuni pertama: boleh datang sejak 08.00', () => {
    assert.equal(isProspectiveArrivalWindowOpen(1, 7.9, 0), false);
    assert.equal(isProspectiveArrivalWindowOpen(1, 8, 0), true);
    assert.equal(isProspectiveArrivalWindowOpen(1, 10.5, 1), true);
    assert.equal(isProspectiveArrivalWindowOpen(2, 9, 0), true);
  });

  it('pengali laju kedatangan memperhitungkan promo (2×), spanduk (1.45×), & penalti review buruk (0.45×)', () => {
    assert.equal(getProspectiveArrivalRateMultiplier({ day: 3 }), 1);
    assert.ok(Math.abs(getProspectiveArrivalRateMultiplier({ day: 3, bannerInstalled: true }) - 1.45) < 1e-9);
    assert.ok(
      Math.abs(getProspectiveArrivalRateMultiplier({ day: 3, badReviewPenaltyUntilDay: 5 }) - 0.45) < 1e-9
    );
    assert.equal(getProspectiveArrivalRateMultiplier({ day: 6, badReviewPenaltyUntilDay: 5 }), 1);
    assert.ok(
      Math.abs(
        getProspectiveArrivalRateMultiplier({
          day: 3,
          promoDiscountActive: true,
          bannerInstalled: true,
          badReviewPenaltyUntilDay: 4,
        }) -
          2 * 1.45 * 0.45
      ) < 1e-9
    );
  });
});
