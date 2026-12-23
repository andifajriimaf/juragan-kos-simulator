import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  applyReducedMotionToBody,
  getMotionPreference,
  isMotionPreference,
  isReducedMotionActive,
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

test('F6-08: Kurangi Animasi dipakai konsisten di intro, cutscene, & efek 3D', () => {
  const reduceStore = fakeStorage({ [MOTION_PREF_KEY]: 'reduce' });
  assert.equal(isReducedMotionActive(reduceStore), true);
  assert.equal(isReducedMotionActive(fakeStorage()), false);

  const introSrc = readFileSync(resolve('src/ui/introReveal.ts'), 'utf8');
  assert.ok(introSrc.includes('isReducedMotionActive()'));
  assert.equal(introSrc.includes("window.matchMedia?.('(prefers-reduced-motion: reduce)')"), false);

  const cinematicSrc = readFileSync(resolve('src/ui/dialogue/cinematic.ts'), 'utf8');
  assert.ok(cinematicSrc.includes('isReducedMotionActive()'));
  assert.equal(cinematicSrc.includes('matchMedia'), false);

  const introCutsceneSrc = readFileSync(resolve('src/ui/intro/introCutscene.ts'), 'utf8');
  assert.ok(introCutsceneSrc.includes('const reducedMotion = isReducedMotionActive()'));
  assert.ok(introCutsceneSrc.includes('if (reducedMotion) {'));

  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  assert.ok(mainSrc.includes('if (isReducedMotionActive()) {'));

  const html = readFileSync(resolve('index.html'), 'utf8');
  assert.ok(html.includes("localStorage.getItem('juragan_kos_reduce_motion_v1') === 'reduce'"));

  // Efek 3D (feedback, orbit kamera, gestur penghuni, cutscene Pak RT) memakai helper yang sama.
  const pakRtSrc = readFileSync(resolve('src/world/pakRtIntroSystem.ts'), 'utf8');
  assert.ok(pakRtSrc.includes('isReducedMotionActive()'));
  for (const file of [
    'src/world/feedback.ts',
    'src/controls/cinematicOrbit.ts',
    'src/world/tenantRoamController.ts',
  ]) {
    assert.ok(readFileSync(resolve(file), 'utf8').includes('isReducedMotionActive('), file);
  }
});
