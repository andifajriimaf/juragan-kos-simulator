import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KOS_THEME_CATALOG } from '../src/data/data.ts';
import type { GameState } from '../src/types.ts';
import { renderKosThemeApp } from '../src/ui/phone/shopTab.ts';

function makeThemeState(testMode: boolean, kosTheme: GameState['kosTheme']): GameState {
  return {
    money: 0,
    testMode,
    upgrades: { lantai_2: false },
    rooms: [],
    kosTheme,
    unlockedThemes: ['klasik'],
  } as unknown as GameState;
}

test('kartu tema menampilkan palet dinding, genteng, dan lisnya sendiri', () => {
  const html = renderKosThemeApp(makeThemeState(true, 'japandi'));

  for (const theme of KOS_THEME_CATALOG) {
    const previewColors =
      `--theme-preview-wall:#${theme.wallHex.toString(16).padStart(6, '0')};` +
      `--theme-preview-roof:#${theme.roofHex.toString(16).padStart(6, '0')};` +
      `--theme-preview-lis:#${theme.fasciaHex.toString(16).padStart(6, '0')};`;
    assert.ok(html.includes(`data-theme-preview="${theme.id}"`));
    assert.ok(html.includes(previewColors));
  }
});

test('kartu tema membedakan tema aktif dan terkunci tanpa mengganti tema tersimpan', () => {
  const activeState = makeThemeState(true, 'japandi');
  const savedTheme = activeState.kosTheme;
  const activeHtml = renderKosThemeApp(activeState);
  assert.match(activeHtml, /class="phone-theme-preview is-active" data-theme-preview="japandi"/);
  assert.match(activeHtml, /phone-theme-preview-state[^>]*>Aktif<\/span>/);
  assert.equal(activeState.kosTheme, savedTheme);

  const lockedHtml = renderKosThemeApp(makeThemeState(false, 'klasik'));
  assert.match(lockedHtml, /class="phone-theme-preview is-locked" data-theme-preview="minimalis"/);
  assert.match(lockedHtml, /phone-theme-preview-state[^>]*>Terkunci<\/span>/);
});
