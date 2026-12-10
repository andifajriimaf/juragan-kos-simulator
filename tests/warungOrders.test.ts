import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWarungOrderSpec } from '../src/game/economy/warungOrders.ts';

test('each menu main picks the right food, grill flag and label', () => {
  const ayam = getWarungOrderSpec('Pecel Ayam + Nasi + Es Teh Manis');
  assert.equal(ayam.mainId, 'ayam');
  assert.equal(ayam.mainLabel, '🍗 Pecel Ayam');
  assert.equal(ayam.isGrill, false);

  const lele = getWarungOrderSpec('Pecel Lele + Nasi + Susu');
  assert.equal(lele.mainId, 'lele');
  assert.equal(lele.mainLabel, '🐟 Pecel Lele');
  assert.equal(lele.isGrill, false);

  for (const name of ['Sate Usus + Nasi + Kopi', 'Sate Kulit Ayam + Nasi + Es Teh Manis']) {
    const sate = getWarungOrderSpec(name);
    assert.ok(sate.mainId === 'sate_usus' || sate.mainId === 'sate_kulit');
    assert.equal(sate.isGrill, true);
  }
});

test('the drink is read from the item name with iced tea as default', () => {
  assert.equal(getWarungOrderSpec('Pecel Ayam + Nasi + Kopi').drinkId, 'kopi');
  assert.equal(getWarungOrderSpec('Pecel Ayam + Nasi + Kopi').drinkLabel, '☕ Kopi');
  assert.equal(getWarungOrderSpec('Pecel Lele + Nasi + Susu').drinkId, 'susu');
  assert.equal(getWarungOrderSpec('Pecel Lele + Nasi + Susu').drinkLabel, '🥛 Susu');
  assert.equal(getWarungOrderSpec('Pecel Ayam + Nasi + Es Teh Manis').drinkId, 'es_teh');
  assert.equal(getWarungOrderSpec('Pecel Ayam + Nasi + Es Teh Manis').drinkLabel, '🧊 Es Teh Manis');
});

test('sate kulit is the fallback for an unknown main', () => {
  assert.equal(getWarungOrderSpec('Makanan Misterius').mainId, 'sate_kulit');
});
