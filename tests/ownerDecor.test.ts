import test from 'node:test';
import assert from 'node:assert/strict';
import { accessError, atOffset, halfDepth, halfWidth, placementError, readLayout, worldPoint,
  type Item } from '../src/game/core/ownerDecor.ts';
import { OWNER_ROOM_ANNEX_WIDTH, OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z } from '../src/game/core/ownerRoom.ts';

const bed: Item = { id: 'bed', x: -2.15, z: -1.35, width: 1.28, depth: 2.16, turn: 0, solid: true };
const chair: Item = { id: 'chair', x: 1.85, z: -1.48, width: 0.46, depth: 0.46, turn: 0, solid: false };
const desk: Item = { id: 'desk', x: 1.85, z: -2.2, width: 1.16, depth: 0.6, turn: 0, solid: true };

test('dekor menyaring save lama, properti tak dikenal, dan pose rusak', () => {
  assert.deepEqual(readLayout(undefined), {});
  assert.deepEqual(readLayout({ bed, chair: { ...chair, turn: 4 }, desk: { ...desk, z: NaN },
    unknown: chair, fan: { ...chair, x: '1' } }), { bed: { x: -2.15, z: -1.35, turn: 0 } });
});

test('dekor memutar jejak, titik bangkit dan arah duduk bersama furnitur', () => {
  const p = { ...bed, turn: 1 };
  assert.equal(halfWidth(p), 1.08);
  assert.equal(halfDepth(p), 0.64);
  for (const turn of [0, 1, 2, 3]) {
    const q = atOffset({ ...p, turn }, 0, 1);
    assert.ok(Math.abs(q.x - p.x - [0, 1, 0, -1][turn]) < 1e-8);
    assert.ok(Math.abs(q.z - p.z - [1, 0, -1, 0][turn]) < 1e-8);
  }
  const spot = worldPoint({ ...chair, turn: 1 }, 0, 0.76, Math.PI);
  assert.ok(Math.abs(spot.x - OWNER_ROOM_ORIGIN_X - chair.x - 0.76) < 1e-8);
  assert.equal(spot.z, OWNER_ROOM_ORIGIN_Z + chair.z);
  assert.equal(spot.facingYaw, Math.PI * 1.5);
});

test('dekor membatasi dinding, pintu, benturan, dan ruang yang belum dibeli', () => {
  const items = [bed, chair, desk];
  assert.equal(placementError(bed, items, 1), '');
  assert.match(placementError({ ...bed, x: 0, z: 1 }, items, 1), /pintu/);
  assert.match(placementError({ ...bed, x: 1.8 }, items, 1), /Bertabrakan/);
  assert.match(placementError({ ...bed, x: 4.6 }, items, 1), /luar/);
  assert.equal(placementError({ ...bed, x: 4.6 }, items, 2), '');
  assert.equal(placementError({ ...bed, id: 'rug', solid: false }, items, 1), '');
});

test('dekor memeriksa jalur keluar dari kasur dan kursi, termasuk setelah diputar', () => {
  assert.equal(accessError([bed, chair, desk], 1), '');
  assert.match(accessError([{ ...bed, turn: 2 }, chair, desk], 1), /kasur/);
  assert.match(accessError([bed, { ...chair, turn: 2 }, desk], 1), /kursi/);
  const barrier: Item = { ...desk, id: 'wardrobe', x: -1.2, z: 0, width: 0.5, depth: 5 };
  assert.match(accessError([barrier, bed, chair, desk], 1), /saklar/);
});

test('dekor Level 2–4 menolak sekat penuh di ruang terakhir, tetapi menerima jalur memutar', () => {
  for (const house of [2, 3, 4]) {
    const x = 3.2 + (house - 2) * OWNER_ROOM_ANNEX_WIDTH;
    const back = -1.7 - (house - 1) * 2.9;
    const count = Math.ceil((1.5 - back) / 1.6);
    const wall = Array.from({ length: count + 1 }, (_, i): Item => ({
      z: back + (1.5 - back) * i / count,
      id: `owned-${i + 1}`, x, width: 0.64, depth: 1.22, turn: 0, solid: true,
    }));
    const items = [bed, chair, desk, ...wall];
    assert.ok(items.every(p => !placementError(p, items, house)));
    assert.equal(accessError(items.filter(p => p.z >= -2.7), house), '', 'bisa memutar lewat belakang');
    assert.match(accessError(items, house), /ruang tambahan/);
    assert.equal(accessError(items.slice(0, -1), house), '');
  }
});
