import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandomComplaintForRoom } from '../src/game/tenant/complaints.ts';
import { getWallPaint } from '../src/data/data.ts';
import type { RoomState } from '../src/types.ts';

function room(id: number, ac: boolean): RoomState {
  return { id, furniture: { ac } } as RoomState;
}

function sequence(...values: number[]): () => number {
  let i = 0;
  return () => values[i++] ?? 0;
}

test('complaint id includes the day, room and a random suffix', () => {
  const cmp = createRandomComplaintForRoom(room(103, false), 7, sequence(0, 0.5));
  assert.equal(cmp.id, `emg_7_103_${Math.floor(0.5 * 999)}`);
  assert.equal(cmp.resolved, false);
});

test('AC rooms can get a leaking-AC complaint, rooms without AC never do', () => {
  const withAc = createRandomComplaintForRoom(room(101, true), 3, sequence(0.99, 0));
  assert.equal(withAc.kind, 'ac_bocor');
  assert.ok((withAc.repairCost ?? 0) > 0);

  for (const roll of [0, 0.24, 0.49, 0.74, 0.99]) {
    const cmp = createRandomComplaintForRoom(room(102, false), 3, sequence(roll, 0));
    assert.notEqual(cmp.kind, 'ac_bocor');
  }
});

test('paint complaint refunds the paint price plus a bonus', () => {
  const cmp = createRandomComplaintForRoom(room(101, false), 3, sequence(0.99, 0));
  assert.equal(cmp.kind, 'paint');
  assert.equal(cmp.targetPaint, 'sage');
  assert.equal(cmp.rewardMoney, getWallPaint('sage').price + 10_000);
});
