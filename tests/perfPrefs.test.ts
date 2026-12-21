import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fpsCapLabel,
  getBatterySaver,
  getFpsCap,
  minFrameMsForFps,
  nextFpsCap,
  parseFpsCap,
  resolveFpsTarget,
  setBatterySaver,
  setFpsCap,
} from '../src/game/core/perfPrefs.ts';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
  };
}

test('parseFpsCap menerima nilai valid & jatuh ke otomatis', () => {
  assert.equal(parseFpsCap('30'), 30);
  assert.equal(parseFpsCap('45'), 45);
  assert.equal(parseFpsCap('60'), 60);
  assert.equal(parseFpsCap('auto'), 'auto');
  assert.equal(parseFpsCap('90'), 'auto');
  assert.equal(parseFpsCap(null), 'auto');
});

test('siklus & label batas FPS', () => {
  assert.equal(nextFpsCap('auto'), 30);
  assert.equal(nextFpsCap(30), 45);
  assert.equal(nextFpsCap(45), 60);
  assert.equal(nextFpsCap(60), 'auto');
  assert.equal(fpsCapLabel('auto'), 'Otomatis');
  assert.equal(fpsCapLabel(45), '45 FPS');
});

test('otomatis mengikuti preset, dan mode hemat baterai selalu 30', () => {
  assert.equal(resolveFpsTarget('auto', 'hemat', false), 30);
  assert.equal(resolveFpsTarget('auto', 'standar', false), 45);
  assert.equal(resolveFpsTarget('auto', 'tinggi', false), 60);
  assert.equal(resolveFpsTarget(60, 'hemat', false), 60);
  assert.equal(resolveFpsTarget(60, 'tinggi', true), 30);
});

test('jarak frame mengikuti batas FPS', () => {
  assert.equal(minFrameMsForFps(30), 33);
  assert.equal(minFrameMsForFps(60), 17);
});

test('preferensi tersimpan & terbaca kembali', () => {
  const storage = memoryStorage();
  assert.equal(getFpsCap(storage), 'auto');
  setFpsCap(storage, 45);
  assert.equal(getFpsCap(storage), 45);
  assert.equal(getBatterySaver(storage), false);
  setBatterySaver(storage, true);
  assert.equal(getBatterySaver(storage), true);
  setBatterySaver(storage, false);
  assert.equal(getBatterySaver(storage), false);
});
