import test from 'node:test';
import assert from 'node:assert/strict';
import { repairScene } from '../src/ui/modals/quickRepairMinigame.ts';
import { targets } from '../src/ui/modals/cozyChore.ts';

test('lima aksi servis membuka ilustrasi dan kontrol masing-masing', () => {
  assert.equal(repairScene('Restart Router WiFi'), 'wifi');
  assert.equal(repairScene('Perbaiki AC Kamar 101'), 'ac');
  assert.equal(repairScene('Pasang Bohlam Kamar 102'), 'bulb');
  assert.equal(repairScene('💧 Isi Ulang Galon Bersama'), 'jug');
  assert.equal(repairScene('Servis Darurat Kamar 103'), 'screws');
});

test('pot dan baut memiliki tiga sasaran sentuh bernama terpisah', () => {
  for (const label of ['Siram pot', 'Baut']) {
    const html = targets(3, label);
    assert.equal(html.match(/<button/g)?.length, 3);
    for (const number of [1, 2, 3]) assert.ok(html.includes(`aria-label="${label} ${number}"`));
  }
});
