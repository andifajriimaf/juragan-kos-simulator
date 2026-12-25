import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyVersionedSaveMigrations,
  CURRENT_SAVE_VERSION,
  detectSaveVersion,
  MOTOR_CANOPY_REFUND,
} from '../src/game/save/saveMigration.ts';
import type { GameState } from '../src/types.ts';
import { createEmptyFurniture, createEmptyInventory } from '../src/game/core/furniture.ts';

function makeMinimalState(overrides: Partial<GameState> = {}): GameState {
  return {
    saveVersion: 1,
    kosName: 'Kos Lama',
    player: {
      name: 'Bu Siti',
      gender: 'female',
      useIbuKosModel: true,
      bodyBuild: 52,
      heightRatio: 48,
      accessory: 'none',
      skinColor: 0xe8be9e,
      shirtColor: 0xe07a5f,
      pantsColor: 0x3d405b,
      hairColor: 0x1f1b18,
      hairStyle: 'long',
      outfitStyle: 'polo',
    },
    money: 2_500_000,
    galonStock: 3,
    tokenQuota: 3,
    day: 45,
    timeOfDay: 9,
    rating: 4.3,
    reputation: 72,
    rooms: [
      { id: 101, name: 'Kamar 101', floor: 1, block: 'A', wallPaint: 'krem', doorOpen: false, lampBroken: false, furniture: createEmptyFurniture(true), tenant: null },
      { id: 401, name: 'Kamar 401', floor: 1, block: 'B', wallPaint: 'krem', doorOpen: false, lampBroken: false, furniture: createEmptyFurniture(true), tenant: null },
    ],
    inventory: createEmptyInventory(),
    upgrades: {
      rak_sepatu: false,
      dispenser_bersama: false,
      jemuran_bersama: false,
      wifi_pro: false,
      cctv_gerbang: false,
      talang_air: false,
      mcb_baru: false,
      taman_mewah: false,
      fasad_mewah: false,
      lantai_2: true,
      lahan_baru: true,
      blok_b_lantai_2: true,
      lift: false,
      kolam_mewah: false,
      laundry_mewah: false,
      panel_surya: false,
      filter_tandon: false,
    },
    sideBusiness: 'laundry',
    laundry: { customers: [], machines: [], held: null, todayCustomersServed: 0, todayClothesWashed: 0, todayRevenue: 0, totalRevenue: 0 },
    wifiBroken: false,
    trashSpots: [],
    prospectiveTenant: null,
    nightGuest: { active: false, roomIndex: 0, name: '' },
    ojolOrder: { active: false, roomIndex: 0, tenantName: '', itemLabel: '', orderType: 'food', pickedUp: false },
    totalEarned: 45_000_000,
    tenantsServed: 18,
    risk: {
      loanBalance: 0,
      loanSource: 'none',
      loanInterestRate: 0,
      criticalDebtStartDay: null,
      powerCutUntilDay: 0,
      staffStrikeUntilDay: 46,
      forceCollectDates: [],
      badReviewPenaltyUntilDay: 0,
      evictDisciplineUntilDay: 0,
      emergencyRescueStartDay: null,
      lateRepairsCount: 0,
      forceCollectTotalCount: 0,
      laundrySupplies: 20,
      warungSupplies: 10,
      rentMarkupPct: 0,
      bonusStarterRecipe: false,
    },
    ...overrides,
  };
}

test('detectSaveVersion returns 0 for legacy saves without saveVersion', () => {
  assert.equal(detectSaveVersion({}), 0);
  assert.equal(detectSaveVersion({ saveVersion: undefined }), 0);
  assert.equal(detectSaveVersion({ saveVersion: 1 }), 1);
  assert.equal(detectSaveVersion({ saveVersion: 2.8 }), 2);
});

test('v1 -> v2 migration fixes Blok B Lantai 2 floor and initializes unpaidStaffSalary', () => {
  const legacy = makeMinimalState({ saveVersion: 1 });
  const migrated = applyVersionedSaveMigrations(legacy, 1);

  assert.equal(migrated.saveVersion, CURRENT_SAVE_VERSION);
  assert.equal(migrated.rooms[1].floor, 2);
  assert.equal(migrated.rooms[1].block, 'B');
  assert.equal(migrated.risk?.unpaidStaffSalary, 0);
});

test('v2 -> v3 migration refunds the removed motor canopy decor', () => {
  const legacy = makeMinimalState({
    saveVersion: 2,
    money: 100_000,
  });
  legacy.yardDecor = { motor_canopy: true, gazebo_taman: true } as never;
  const migrated = applyVersionedSaveMigrations(legacy, 2);

  assert.equal(migrated.saveVersion, CURRENT_SAVE_VERSION);
  assert.equal(migrated.money, 100_000 + MOTOR_CANOPY_REFUND);
  assert.equal((migrated.yardDecor as Record<string, boolean>).motor_canopy, undefined);
  assert.equal(Boolean(migrated.yardDecor?.gazebo_taman), true);
});

test('v2 -> v3 migration leaves money alone when the canopy was never bought', () => {
  const legacy = makeMinimalState({ saveVersion: 2, money: 100_000 });
  const migrated = applyVersionedSaveMigrations(legacy, 2);
  assert.equal(migrated.money, 100_000);
});

test('v3 -> v4 migration menormalkan nama default lama tanpa mengubah nama kustom', () => {
  const basePlayer = makeMinimalState().player;

  const pria = applyVersionedSaveMigrations(
    makeMinimalState({ saveVersion: 3, player: { ...basePlayer, name: 'Pemilik Pria' } }),
    3
  );
  assert.equal(pria.saveVersion, CURRENT_SAVE_VERSION);
  assert.equal(pria.player.name, 'Pria');

  const wanita = applyVersionedSaveMigrations(
    makeMinimalState({ saveVersion: 3, player: { ...basePlayer, name: 'Pemilik Wanita' } }),
    3
  );
  assert.equal(wanita.player.name, 'Wanita');

  const custom = applyVersionedSaveMigrations(
    makeMinimalState({ saveVersion: 3, player: { ...basePlayer, name: 'Bu Siti' } }),
    3
  );
  assert.equal(custom.player.name, 'Bu Siti');
});

test('migration preserves higher saveVersion from newer builds', () => {
  const future = makeMinimalState({ saveVersion: 9 });
  const migrated = applyVersionedSaveMigrations(future, 9);
  assert.equal(migrated.saveVersion, 9);
});
