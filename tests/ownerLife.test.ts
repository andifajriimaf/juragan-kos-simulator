import assert from 'node:assert/strict';
import test from 'node:test';
import {
  readOwnerLife,
  readLook,
  roomStats,
  awardDecor,
  designError,
  restAtHome,
  activityFor,
  guestComment,
} from '../src/game/core/ownerLife.ts';
import { weeklyItem, buyOwnerFurniture, readOwnerFurniture } from '../src/game/core/ownerFurniture.ts';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import type { Layout } from '../src/game/core/ownerDecor.ts';

const pose = { x: 1, z: -1, turn: 0 };
const layout: Layout = { bed: pose, chair: pose, desk: pose, sofa: pose, bookshelf: pose };
test('save lama, data rusak dan batas tiga desain atau pasang foto', () => {
  const life = readOwnerLife();
  assert.deepEqual(life.look, { wall: 0, floor: 0, lamp: 0, colors: {} });
  const photo = 'data:image/jpeg;base64,AAAA';
  const designs = Array(5).fill({ day: 5, tier: 3, layout });
  const album = Array(5).fill({ day: 4, before: photo, after: photo });
  const loaded = readOwnerLife({
    designs,
    album,
    awards: ['paint', 'paint', 'fake'],
    look: { wall: -1, floor: 42, lamp: 1, colors: { bed: 2, desk: 99, unknown: 2 } },
  });
  const state = { ...createInitialState(), ownerLife: loaded };
  assert.deepEqual(migrateSave(JSON.stringify(state))?.ownerLife, loaded);
  assert.equal(loaded.album.length, 3);
  assert.equal(loaded.designs.length, 3);
  assert.equal(loaded.designs[0]?.tier, 3);
  assert.deepEqual(loaded.awards, ['paint']);
  assert.deepEqual(loaded.look, { wall: 0, floor: 0, lamp: 1, colors: { bed: 2 } });
  assert.equal(
    readOwnerLife({
      album: [
        { before: 'https://example.invalid', after: photo },
        { before: photo, after: photo + 'a'.repeat(24000) },
      ],
    }).album.length,
    0,
  );
});
test('rotasi mingguan dan inventaris barang langka lintas minggu', () => {
  assert.deepEqual([1, 7, 8, 15, 22, 29].map(weeklyItem), [
    'lantern',
    'lantern',
    'orchid',
    'rattanLamp',
    'stool',
    'lantern',
  ]);
  const state = { ...createInitialState(), day: 8, money: 1_000_000 };
  assert.equal(buyOwnerFurniture(state, 'lantern').ok, false);
  assert.equal(state.money, 1_000_000);
  assert.equal(buyOwnerFurniture(state, 'orchid').ok, true);
  state.day = 22;
  assert.equal(readOwnerFurniture(state.ownerFurniture).items[0].sku, 'orchid');
  assert.equal(buyOwnerFurniture(state, 'orchid').ok, false);
});
test('kenyamanan menghitung barang terpasang, hadiah sekali dan kunjungan sesuai dekor', () => {
  const life = readOwnerLife();
  const inventory = readOwnerFurniture({ items: [{ id: 'owned-1', sku: 'orchid' }] });
  life.look = readLook({ wall: 2, floor: 1, lamp: 2, colors: { chair: 3 } });
  const s = roomStats(layout, life.look, inventory);
  assert.equal(s.green, false);
  assert.equal(awardDecor(life, s), 25000);
  const full = roomStats(
    { ...layout, 'owned-1': pose, 'partition-door-1': pose, 'partition-window-1': pose },
    life.look,
    inventory,
  );
  assert.ok(full.score >= 80 && full.score <= 100);
  assert.match(guestComment(full, 0), /pintu/);
  assert.match(guestComment(full, 1), /buku/);
  assert.equal(awardDecor(life, full), 35000 + 65000 + 95000);
  assert.equal(awardDecor(readOwnerLife(life), full), 0);
});
test('energi maksimal 100, satu bonus per kegiatan per hari, tidak hilang saat energi penuh', () => {
  const state = { ...createInitialState(), energy: 100, day: 1, ownerLife: readOwnerLife() };
  assert.equal(activityFor('owned-1', 'tv'), 'tv');
  assert.equal(activityFor('bookshelf'), 'read');
  assert.equal(activityFor('kitchen'), 'cook');
  assert.equal(restAtHome(state, 'sofa', layout), 0);
  state.energy = 98;
  assert.equal(restAtHome(state, 'sofa', layout), 2);
  assert.equal(state.energy, 100);
  state.energy = 10;
  assert.equal(restAtHome(state, 'sofa', layout), 0);
  const bonus = roomStats(layout, state.ownerLife.look).bonus;
  assert.equal(restAtHome(state, 'read', layout), 5 + bonus);
  state.day++;
  assert.equal(restAtHome(state, 'sofa', layout), 8 + bonus);
});
test('desain tidak menggandakan furnitur terjual atau menimpa rumah beda level', () => {
  const design = { tier: 2 as const, day: 1, layout: { ...layout, 'owned-1': pose }, look: readLook() };
  const inventory = readOwnerFurniture({ items: [{ id: 'owned-1', sku: 'plant' }] });
  assert.equal(designError(design, 2, layout, inventory), '');
  assert.match(designError(design, 2, layout, readOwnerFurniture(undefined)), /dijual/);
  assert.match(designError(design, 3, layout, inventory), /level/);
});
