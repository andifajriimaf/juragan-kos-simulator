import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { TenantData } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { BILLING_CYCLE_DAYS } from '../src/data/economyConfig.ts';
import { formatRoomDoorDaysLeft, getRoomDoorInfo } from '../src/game/core/roomDoorLabel.ts';

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 't_label_1',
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
    ...overrides,
  };
}

test('kamar terisi menampilkan nama penyewa dan sisa hari sewa', () => {
  const st = createInitialState();
  st.day = 4;
  st.rooms[0].tenant = makeTenant({ name: 'Sari', nextBillDay: 10 });
  const info = getRoomDoorInfo(st, 0);
  assert.ok(info);
  assert.equal(info.roomId, 101);
  assert.equal(info.tenantName, 'Sari');
  assert.equal(info.daysLeft, 6);
  assert.equal(formatRoomDoorDaysLeft(info.daysLeft), 'Sisa sewa 6 hari');
});

test('kamar kosong atau indeks tidak valid tidak punya label', () => {
  const st = createInitialState();
  assert.equal(getRoomDoorInfo(st, 0), null);
  assert.equal(getRoomDoorInfo(st, 99), null);
  assert.equal(getRoomDoorInfo(st, -1), null);
});

test('tanpa nextBillDay, sisa sewa memakai siklus tagihan berikutnya', () => {
  const st = createInitialState();
  st.day = 12;
  st.rooms[1].tenant = makeTenant({ name: 'Andi' });
  const info = getRoomDoorInfo(st, 1);
  assert.ok(info);
  assert.equal(info.daysLeft, BILLING_CYCLE_DAYS);
  assert.equal(formatRoomDoorDaysLeft(info.daysLeft), `Sisa sewa ${BILLING_CYCLE_DAYS} hari`);
});

test('tagihan yang sudah jatuh tempo tidak menghasilkan sisa hari negatif', () => {
  const st = createInitialState();
  st.day = 15;
  st.rooms[0].tenant = makeTenant({ name: 'Rina', nextBillDay: 11, rentStatus: 'late', missedPayments: 4 });
  const info = getRoomDoorInfo(st, 0);
  assert.ok(info);
  assert.equal(info.daysLeft, 0);
  assert.equal(formatRoomDoorDaysLeft(info.daysLeft), 'Sisa sewa 0 hari');
  assert.equal(formatRoomDoorDaysLeft(-3), 'Sisa sewa 0 hari');
});
