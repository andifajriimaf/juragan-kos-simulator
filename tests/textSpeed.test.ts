import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getTextSpeed,
  isTextSpeedId,
  setTextSpeed,
  TEXT_SPEED_KEY,
  TEXT_SPEED_ORDER,
  TEXT_SPEEDS,
  typingDurationMs,
  visibleChars,
} from '../src/ui/settings/textSpeed.ts';

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    map,
  };
}

test('semua preset punya label dan urutan dari instan ke lambat', () => {
  for (const id of TEXT_SPEED_ORDER) {
    assert.equal(TEXT_SPEEDS[id].id, id);
    assert.ok(TEXT_SPEEDS[id].label.length > 0);
  }
  assert.equal(TEXT_SPEEDS.instan.msPerChar, 0);
  assert.ok(TEXT_SPEEDS.cepat.msPerChar < TEXT_SPEEDS.normal.msPerChar);
  assert.ok(TEXT_SPEEDS.normal.msPerChar < TEXT_SPEEDS.lambat.msPerChar);
});

test('tanpa setelan tersimpan dipakai Cepat, bukan Instan', () => {
  const s = fakeStorage();
  assert.equal(getTextSpeed(s).id, 'cepat');
});

test('nilai asing di storage diabaikan', () => {
  const s = fakeStorage({ [TEXT_SPEED_KEY]: 'kilat' });
  assert.equal(getTextSpeed(s).id, 'cepat');
  assert.equal(isTextSpeedId('kilat'), false);
});

test('setTextSpeed menulis ke storage dan terbaca lagi', () => {
  const s = fakeStorage();
  setTextSpeed('lambat', s);
  assert.equal(s.map.get(TEXT_SPEED_KEY), 'lambat');
  assert.equal(getTextSpeed(s).id, 'lambat');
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
  assert.equal(getTextSpeed(broken).id, 'cepat');
  assert.doesNotThrow(() => setTextSpeed('instan', broken));
});

test('visibleChars: instan langsung penuh, kecepatan lain tumbuh per karakter', () => {
  assert.equal(visibleChars(0, 10, 0), 10);
  assert.equal(visibleChars(0, 10, 24), 1);
  assert.equal(visibleChars(23, 10, 24), 1);
  assert.equal(visibleChars(24, 10, 24), 2);
  assert.equal(visibleChars(10_000, 10, 24), 10);
  assert.equal(visibleChars(0, 0, 24), 0);
});

test('typingDurationMs nol untuk instan dan kosong', () => {
  assert.equal(typingDurationMs(20, 0), 0);
  assert.equal(typingDurationMs(0, 24), 0);
  assert.equal(typingDurationMs(20, 24), 19 * 24);
});
