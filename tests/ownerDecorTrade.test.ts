import test from 'node:test';
import assert from 'node:assert/strict';
import { buyPlacedFurniture, layoutError, snapToRoom } from '../src/game/core/ownerDecorTrade.ts';
import { OWNER_FURNITURE_CATALOG, type OwnedFurniture } from '../src/game/core/ownerFurniture.ts';
import { halfWidth, placementError, type Item, type Layout } from '../src/game/core/ownerDecor.ts';

const preview: OwnedFurniture = { sku: 'beanbag', id: 'owned-1' };
const bag = { ...preview, ...OWNER_FURNITURE_CATALOG.beanbag, x: 1.55, z: 0.9, turn: 1 };
const pose: Layout = { 'owned-1': { x: bag.x, z: bag.z, turn: 1 } };
const balance = (money = 1250000) => ({ money, ownerDecor: {} as Layout,
  ownerFurniture: { nextId: 1, items: [] as OwnedFurniture[] } });

test('coba tidak mengubah dompet, konfirmasi membeli dan memasang persis sekali', () => {
  const wallet = balance();
  assert.equal(layoutError([bag], 1), '');
  assert.deepEqual(wallet, balance());
  assert.ok(buyPlacedFurniture(wallet, preview, pose, [bag], 1).ok);
  assert.equal(wallet.money, 1115000);
  assert.deepEqual(wallet.ownerDecor, pose);
  assert.deepEqual(wallet.ownerFurniture, { nextId: 2, items: [preview] });
  assert.equal(buyPlacedFurniture(wallet, preview, pose, [bag], 1).ok, false);
  assert.equal(wallet.money, 1115000);
});

test('saldo, posisi, dan akses divalidasi lagi tanpa mutasi bila batal', () => {
  for (const wallet of [balance(134999), balance()]) {
    const before = structuredClone(wallet);
    const p = { ...bag, x: 0, z: 1.3 };
    const blocked = { 'owned-1': p };
    assert.equal(buyPlacedFurniture(wallet, preview, blocked, [p], 1).ok, false);
    assert.equal(buyPlacedFurniture(wallet, preview, pose, [p], 1).ok, false);
    assert.equal(buyPlacedFurniture(wallet, preview, {}, [bag], 1).ok, false);
    if (wallet.money < bag.price) assert.equal(buyPlacedFurniture(wallet, preview, pose, [bag], 1).ok, false);
    assert.deepEqual(wallet, before);
  }
});

test('pembelian tidak boleh menyekat jalur terakhir atau menutup kaki kasur', () => {
  const wallet = balance();
  for (const house of [2, 3, 4]) {
    const x = 3.2 + (house - 2) * 2.3;
    const p = { ...bag, x, z: 0 };
    const rear = Array.from({ length: (house - 1) * 2 }, (_, i) => -1.5 - (i + 1) * 1.45);
    const items: Item[] = [p, ...[...rear, -1.5, 1.5].map((z, i): Item => ({
      ...OWNER_FURNITURE_CATALOG.wardrobe, id: `owned-${i+2}`, x, z, turn: 0,
    }))];
    assert.equal(layoutError(items, house, false), '');
    assert.match(layoutError(items, house), /ruang tambahan/);
    assert.equal(buyPlacedFurniture(wallet, preview, { 'owned-1': p }, items, house).ok, false);
  }
  const bed: Item = { id: 'bed', x: -2.15, z: -1.35, width: 1.28, depth: 2.16, turn: 0, solid: true };
  const p = { ...bag, x: -2.15, z: 0.25 };
  assert.match(layoutError([bed, p], 1), /kasur/);
  assert.deepEqual(wallet, balance());
});

test('snap memakai ukuran setelah rotasi dan batas setiap level', () => {
  for (const house of [1, 2, 3, 4]) for (const turn of [0, 1, 2, 3]) {
    const item = { ...bag, turn };
    const p = { ...item, ...snapToRoom(item, house, 50, -5) };
    assert.ok(Math.abs(p.x + halfWidth(p) - (3.5 + (house - 1) * 2.3)) < 1e-6);
    assert.equal(placementError(p, [], house), '');
    assert.equal(snapToRoom(item, house, 1.04, 0).x, 1);
  }
});
