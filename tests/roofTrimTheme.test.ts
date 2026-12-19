import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KOS_THEME_CATALOG } from '../src/data/data.ts';

const themes = ['klasik', 'minimalis', 'industrial', 'japandi', 'sultan'] as const;

test('setiap tema kos memiliki warna untuk bubungan, talang, dan lisplang', () => {
  for (const id of themes) {
    const theme = KOS_THEME_CATALOG.find((item) => item.id === id);
    assert.ok(theme, `tema ${id} tersedia`);
    assert.ok(Number.isInteger(theme.ridgeHex));
    assert.ok(Number.isInteger(theme.gutterHex));
    assert.ok(Number.isInteger(theme.fasciaHex));
  }
});

test('aksen emas Sultan dan kayu hangat Japandi tetap terjaga pada lis atap', () => {
  const japandi = KOS_THEME_CATALOG.find((theme) => theme.id === 'japandi')!;
  const sultan = KOS_THEME_CATALOG.find((theme) => theme.id === 'sultan')!;

  assert.equal(japandi.ribHex, 0xc87d32);
  assert.equal(japandi.ridgeHex, 0xc87d32);
  assert.equal(japandi.gutterHex, 0xa66b3f);
  assert.equal(japandi.fasciaHex, 0x9a5b2c);
  assert.equal(sultan.ribHex, 0xfbbf24);
  assert.equal(sultan.ridgeHex, 0xfbbf24);
  assert.equal(sultan.gutterHex, 0xd4a017);
  assert.equal(sultan.fasciaHex, 0xc88a1e);
});
