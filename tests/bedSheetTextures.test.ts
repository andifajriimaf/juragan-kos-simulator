import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  allSheetPatterns,
  sheetPaletteForTheme,
  sheetPatternForRoom,
  sheetRoleColor,
} from '../src/world/bedSheetTextures.ts';

test('motif sprei bergilir per kamar dan tidak kembar pada 3 kamar berurutan', () => {
  const a = sheetPatternForRoom(0);
  const b = sheetPatternForRoom(1);
  const c = sheetPatternForRoom(2);
  assert.notEqual(a, b);
  assert.notEqual(b, c);
  assert.notEqual(a, c);
  assert.equal(sheetPatternForRoom(3), a);
  assert.equal(sheetPatternForRoom(11), c);
  // Indeks negatif pun tetap deterministik
  assert.equal(sheetPatternForRoom(-1), sheetPatternForRoom(2));
});

test('palet sprei mengikuti tema kos: biru standar, hijau jawa, pink mewah', () => {
  const klasik = sheetPaletteForTheme('klasik');
  const japandi = sheetPaletteForTheme('japandi');
  const sultan = sheetPaletteForTheme('sultan');
  assert.equal(klasik.main, 0x0284c7);
  assert.equal(japandi.main, 0x2f855a);
  assert.equal(sultan.main, 0xf472b6);
  // Tema tak dikenal jatuh ke biru standar, bukan kosong
  assert.equal(sheetPaletteForTheme('entah').main, klasik.main);
  // Tiap peran punya warna berbeda supaya lipatan & runner tetap kontras
  assert.notEqual(sheetRoleColor(klasik, 'main'), sheetRoleColor(klasik, 'accent'));
  assert.notEqual(sheetRoleColor(klasik, 'main'), sheetRoleColor(klasik, 'deep'));
});

test('tersedia tiga motif kain: garis, kotak, batik', () => {
  assert.deepEqual([...allSheetPatterns()], ['stripes', 'checks', 'batik']);
});
