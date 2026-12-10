import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

function collectSources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectSources(full));
    else if (entry.name.endsWith('.ts')) out.push(readFileSync(full, 'utf8'));
  }
  return out;
}

function readAppSources(): string[] {
  return [...collectSources(resolve('src')), readFileSync(resolve('index.html'), 'utf8')];
}

/**
 * Kelas bug yang pernah muncul saat main: handler klik terpasang untuk `[data-...]`
 * yang tombolnya tidak pernah dirender (atau namanya berubah) → tombol terasa mati.
 * Test ini memastikan setiap selector data-* punya atribut yang benar-benar ditulis.
 */
test('setiap selector [data-...] yang dipakai JS punya atribut yang benar-benar dirender', () => {
  const consumers = new Set<string>();
  const producers = new Set<string>();
  for (const text of readAppSources()) {
    for (const m of text.matchAll(/\[data-([a-z0-9-]+)\]/g)) consumers.add(m[1]);
    for (const m of text.matchAll(/(?<!\[)data-([a-z0-9-]+)/g)) producers.add(m[1]);
  }

  // Ambang menjaga agar scan tetap membaca file UI (mis. kalau folder pindah).
  // Sempat 44; modal Toko lama dihapus, jadi selector lamanya (data-paint-room,
  // data-buy-paint, data-install-stock, data-buy-furn, data-buy-upg) ikut hilang.
  assert.ok(consumers.size >= 30, `diharapkan >=30 selector data-*, ketemu ${consumers.size}`);
  const missing = Array.from(consumers)
    .filter((name) => !producers.has(name))
    .sort();
  assert.deepEqual(missing, [], `selector data-* tanpa tombol yang dirender: ${missing.join(', ')}`);
});
