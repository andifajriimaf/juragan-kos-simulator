import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test('picker karakter memakai nama Wanita/Pria tanpa kata Pemilik', () => {
  const src = readFileSync(resolve('src/ui/CharacterCreator.ts'), 'utf8');
  assert.ok(!src.includes('picker-card-title">Pemilik'));
  assert.ok(!src.includes('Nama Pemilik'));
  assert.ok(!src.includes('tampilan pemilik'));
  assert.ok(src.includes("name: 'Wanita'"));
  assert.ok(src.includes("name: 'Pria'"));
  assert.ok(src.includes('>Nama Karakter</label>'));
});

test('picker karakter memakai judul game dari menu utama', () => {
  const src = readFileSync(resolve('src/ui/CharacterCreator.ts'), 'utf8');
  const html = readFileSync(resolve('index.html'), 'utf8');
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
  assert.ok(title && src.includes(title));
  assert.doesNotMatch(src, /Kos\s*Kita/i);
});
