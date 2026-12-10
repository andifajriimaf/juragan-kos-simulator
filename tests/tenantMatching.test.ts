import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateTenantRoomMatch, generateProspectiveTenant, roomHasBed } from '../src/data/data.ts';
import { createEmptyFurniture } from '../src/game/core/furniture.ts';
import type { RoomState, TenantData } from '../src/types.ts';

function room(overrides: Partial<RoomState> = {}): RoomState {
  return { wallPaint: 'krem', furniture: {}, ...overrides } as RoomState;
}

function tenant(overrides: Partial<TenantData> = {}): TenantData {
  return { preferredFurniture: [], ...overrides } as TenantData;
}

test('a tenant with no wishes gets no match bonus', () => {
  const result = evaluateTenantRoomMatch(tenant(), room());
  assert.equal(result.totalWishes, 0);
  assert.equal(result.matchedCount, 0);
  assert.equal(result.bonusRent, 0);
  assert.deepEqual(result.labels, []);
});

test('paint wish is checked against the room paint', () => {
  const ok = evaluateTenantRoomMatch(tenant({ preferredPaint: 'sage' }), room({ wallPaint: 'sage' }));
  assert.equal(ok.matchedCount, 1);
  assert.match(ok.labels[0], /^✓/);

  const bad = evaluateTenantRoomMatch(tenant({ preferredPaint: 'sage' }), room({ wallPaint: 'krem' }));
  assert.equal(bad.matchedCount, 0);
  assert.match(bad.labels[0], /^○/);
});

test('upgraded furniture satisfies the basic wish', () => {
  const cases: [string, Record<string, boolean>][] = [
    ['kasur', { kasur_mewah: true }],
    ['meja', { meja_bagus: true }],
    ['kipas', { ac: true }],
  ];
  for (const [wish, furniture] of cases) {
    const result = evaluateTenantRoomMatch(tenant({ preferredFurniture: [wish as never] }), room({ furniture }));
    assert.equal(result.matchedCount, 1, `${wish} should be satisfied by its upgrade`);
  }
});

test('partial match pays per item, full match adds the completion bonus', () => {
  const partial = evaluateTenantRoomMatch(
    tenant({ preferredFurniture: ['kasur', 'ac'] }),
    room({ furniture: { ...createEmptyFurniture(), kasur: true } })
  );
  assert.equal(partial.matchedCount, 1);
  assert.equal(partial.totalWishes, 2);
  assert.equal(partial.bonusRent, 15_000);

  const full = evaluateTenantRoomMatch(
    tenant({ preferredFurniture: ['kasur', 'ac'] }),
    room({ furniture: { ...createEmptyFurniture(), kasur: true, ac: true } })
  );
  assert.equal(full.matchedCount, 2);
  assert.equal(full.bonusRent, 2 * 15_000 + 25_000);
});

test('roomHasBed accepts a basic or upgraded bed only', () => {
  assert.equal(roomHasBed(room({ furniture: { ...createEmptyFurniture(), kasur: true } })), true);
  assert.equal(roomHasBed(room({ furniture: { ...createEmptyFurniture(), kasur_mewah: true } })), true);
  assert.equal(roomHasBed(room({ furniture: { ...createEmptyFurniture(), meja: true } })), false);
});

test('prospective tenants stay within game bounds and never demand AC when no AC room exists', () => {
  for (let i = 0; i < 40; i++) {
    const t = generateProspectiveTenant(false);
    assert.equal(t.needsAC, false);
    assert.ok(!t.preferredFurniture.includes('ac'));
    assert.ok(t.dailyBudget >= 200_000 && t.dailyBudget <= 900_000);
    assert.ok(t.name.length > 0);
    assert.ok(t.dailyBudget % 10_000 === 0);
  }
});

test('budget follows an available room rent when one is given', () => {
  const t = generateProspectiveTenant(true, [400_000]);
  assert.ok(t.dailyBudget >= 400_000);
  assert.ok(t.dailyBudget <= 460_000 + 10_000);
});
