import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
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
});
