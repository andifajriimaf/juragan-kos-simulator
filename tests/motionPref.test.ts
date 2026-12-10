import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyReducedMotionToBody,
  getMotionPreference,
  isMotionPreference,
  MOTION_PREF_KEY,
  resolveReducedMotion,
  setMotionPreference,
} from '../src/ui/settings/motionPref.ts';

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    map,
  };
}

function fakeClassList() {
  const set = new Set<string>();
  return {
    add: (c: string) => void set.add(c),
    remove: (c: string) => void set.delete(c),
    contains: (c: string) => set.has(c),
    has: (c: string) => set.has(c),
    size: () => set.size,
  };
}

test('tanpa setelan tersimpan, animasi mengikuti setelan OS', () => {
  const s = fakeStorage();
  assert.equal(getMotionPreference(s), 'auto');
  assert.equal(resolveReducedMotion('auto', true), true);
  assert.equal(resolveReducedMotion('auto', false), false);
});

test('pilihan Kurangi berlaku walau OS tidak meminta', () => {
  assert.equal(resolveReducedMotion('reduce', false), true);
  const s = fakeStorage();
  setMotionPreference('reduce', s);
  assert.equal(s.map.get(MOTION_PREF_KEY), 'reduce');
  assert.equal(getMotionPreference(s), 'reduce');
});

test('nilai asing di storage diabaikan dan kembali ke auto', () => {
  const s = fakeStorage({ [MOTION_PREF_KEY]: 'kadang' });
  assert.equal(isMotionPreference('kadang'), false);
  assert.equal(getMotionPreference(s), 'auto');
});

test('storage yang melempar error tidak bikin crash', () => {
  const broken = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(getMotionPreference(broken), 'auto');
  assert.doesNotThrow(() => setMotionPreference('reduce', broken));
});

test('class body reduce-motion dipasang dan dilepas sesuai pilihan', () => {
  const list = fakeClassList();
  applyReducedMotionToBody(true, list);
  assert.equal(list.contains('reduce-motion'), true);
  applyReducedMotionToBody(false, list);
  assert.equal(list.contains('reduce-motion'), false);
});
