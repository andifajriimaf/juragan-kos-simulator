import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateProspectiveTenant } from '../src/data/data.ts';
import { cookAtHome, kitchenMenu } from '../src/game/core/homeCooking.ts';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { ensureLeftLotGarden } from '../src/game/sideZone/gardenRules.ts';
import { getTenantAffinityKey, getNpcAffinity, canGiftNpcToday } from '../src/story/friendship.ts';
import { getTenantBirthdayDate, recordBirthdayMemory } from '../src/story/socialLifeEvents.ts';
import { renderCalendarTab } from '../src/ui/phone/calendarTab.ts';

function party() {
  const st = createInitialState();
  st.day = 34;
  const tenant = generateProspectiveTenant(false);
  Object.assign(tenant, { id: 'F', name: 'Sari', birthdayDate: 4, daysStayed: 3, satisfaction: 100 });
  st.rooms[0].tenant = tenant;
  return { st, tenant, key: getTenantAffinityKey('Sari', st.rooms[0].id, 31) };
}

test('Ultah berulang pada kalender 30 hari, bisa dirayakan saat kepuasan penuh, aman setelah reload', () => {
  const { st, tenant, key } = party();
  const menu = kitchenMenu(st, {});
  assert.equal(menu[0].birthdays[0].name, 'Sari');
  assert.match(renderCalendarTab(st, 4).html, /Nasi goreng kampung/);
  assert.doesNotMatch(renderCalendarTab(st, 5).html, /Nasi goreng kampung/);
  const result = cookAtHome(st, {}, 34, 'nasi', 'celebrate');
  assert.equal(result?.celebrated[0].gained, 5);
  assert.equal(tenant.satisfaction, 100);
  assert.equal(tenant.lastFavoriteMealDay, 34);
  assert.equal(st.story?.birthdayMemories?.length, 1);
  assert.ok(canGiftNpcToday(st, key));
  const loaded = migrateSave(JSON.stringify(st))!;
  assert.equal(getNpcAffinity(loaded, key), 5);
  assert.equal(loaded.rooms[0].tenant?.lastFavoriteMealDay, 34);
  assert.equal(cookAtHome(loaded, {}, 34, 'nasi', 'celebrate'), undefined);
  assert.equal(recordBirthdayMemory(loaded, key, 'Sari'), false);
});

test('Tanggal salah, menu salah, penghuni pindah, dan bahan habis tidak memotong jatah', () => {
  const { st, tenant } = party();
  assert.equal(cookAtHome(st, {}, 33, 'nasi', 'celebrate'), undefined);
  assert.equal(cookAtHome(st, {}, 34, 'mi', 'celebrate'), undefined);
  tenant.birthdayDate = 6;
  assert.equal(cookAtHome(st, {}, 34, 'nasi', 'celebrate'), undefined);
  delete tenant.birthdayDate;
  st.day = getTenantBirthdayDate(tenant);
  tenant.id = 'J';
  assert.equal(cookAtHome(st, {}, st.day, 'bakwan', 'celebrate'), undefined);
  const garden = ensureLeftLotGarden(st);
  garden.harvestStock = { jagung: 2 };
  st.rooms[0].tenant = null;
  assert.equal(cookAtHome(st, {}, st.day, 'bakwan', 'celebrate'), undefined);
  assert.equal(garden.harvestStock.jagung, 2);
  st.rooms[0].tenant = tenant;
  assert.ok(cookAtHome(st, {}, st.day, 'bakwan', 'celebrate'));
  assert.equal(garden.harvestStock.jagung, 1);
});

test('Dua penghuni satu menu dirayakan bersama, kado sebelumnya tidak menduplikasi album', () => {
  const { st, tenant, key } = party();
  recordBirthdayMemory(st, key, 'Sari');
  st.rooms[1].tenant = { ...tenant, id: 'P', name: 'Dimas' };
  st.rooms[2].tenant = { ...tenant, id: 'G', name: 'Ayu', satisfaction: 80 };
  const meal = cookAtHome(st, {}, st.day, 'nasi', 'celebrate');
  assert.deepEqual(meal?.celebrated.map(g => [g.name, g.newMemory]), [['Sari', false], ['Dimas', true]]);
  assert.equal(st.story?.birthdayMemories?.length, 2);
  assert.equal(st.rooms[2].tenant.satisfaction, 81);
  assert.equal(cookAtHome(st, {}, st.day, 'asem', 'celebrate'), undefined);
});
