import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pauseMenuText } from '../src/ui/modals/pauseMenu.ts';

const base = { day: 12, level: 4, rating: 3.46, money: 1_250_000, testMode: false };

test('pause stats show day, level with rating, and money', () => {
  const info = pauseMenuText(base);
  assert.equal(info.day, 'Hari 12');
  assert.equal(info.level, 'Lv.4 · ★3.5');
  assert.match(info.money, /^Rp /);
});

test('save note mentions the last save time when known', () => {
  assert.match(pauseMenuText({ ...base, lastSavedClockText: '14.05' }).saveNote, /14\.05/);
  assert.match(pauseMenuText(base).saveNote, /Tersimpan otomatis/);
});

test('test mode explains itself and shows the exit button', () => {
  const info = pauseMenuText({ ...base, testMode: true });
  assert.match(info.saveNote, /Mode Tes/);
  assert.equal(info.showExitTest, true);
  assert.equal(pauseMenuText(base).showExitTest, false);
});
