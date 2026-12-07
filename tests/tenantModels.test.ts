import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  pickDynamicTenantGlb,
  SMOOTH_FEMALE_GLBS,
  SMOOTH_MALE_GLBS,
} from '../src/world/tenantModels.ts';

test('archetype overrides pick a matching model', () => {
  assert.equal(pickDynamicTenantGlb('Rina', true, 'kreator').url, './models/smooth/kreator.glb');
  assert.equal(pickDynamicTenantGlb('Rina', true, 'karyawan').url, './models/smooth/karyawati.glb');
  assert.equal(pickDynamicTenantGlb('Bayu', false, 'gamer').url, './models/smooth/gamer.glb');
  assert.equal(pickDynamicTenantGlb('Bayu', false, 'mahasiswa').url, './models/smooth/mahasiswa.glb');
  assert.equal(pickDynamicTenantGlb('Bayu', false, 'karyawan').url, './models/smooth/karyawan.glb');
});

test('the same name always gets the same model', () => {
  assert.deepEqual(pickDynamicTenantGlb('Dimas', false), pickDynamicTenantGlb('Dimas', false));
  assert.deepEqual(pickDynamicTenantGlb('Sari', true), pickDynamicTenantGlb('Sari', true));
});

test('gender picks from the right pool', () => {
  for (const name of ['A', 'Budi', 'Zaki', 'Ucok']) {
    assert.ok(SMOOTH_MALE_GLBS.includes(pickDynamicTenantGlb(name, false).url));
  }
  for (const name of ['A', 'Sari', 'Rina', 'Nadia']) {
    assert.ok(SMOOTH_FEMALE_GLBS.includes(pickDynamicTenantGlb(name, true).url));
  }
});

test('height is always a sane character height', () => {
  for (const female of [true, false]) {
    const { height } = pickDynamicTenantGlb('X', female);
    assert.ok(height > 1.5 && height < 1.8);
  }
});
