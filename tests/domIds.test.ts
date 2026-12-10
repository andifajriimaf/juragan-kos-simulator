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

test('semua document.getElementById(...) di src/ ada di index.html atau template UI', () => {
  // Template HTML di dalam kelas UI juga "merender" id, jadi ikut dibaca sebagai sumber id.
  const texts = [readFileSync(resolve('index.html'), 'utf8'), ...collectSources(resolve('src'))];

  const htmlIds = new Set<string>();
  const requiredIds = new Set<string>();
  for (const text of texts) {
    // ID bisa dibuat lewat markup, `el.id = '...'`, atau `setAttribute('id', ...)`.
    for (const m of text.matchAll(/\bid=["']([^"']+)["']/g)) htmlIds.add(m[1]);
    for (const m of text.matchAll(/\.id\s*=\s*['"]([^'"]+)['"]/g)) htmlIds.add(m[1]);
    for (const m of text.matchAll(/setAttribute\(\s*['"]id['"]\s*,\s*['"]([^'"]+)['"]\s*\)/g)) htmlIds.add(m[1]);
    // Semua lookup id statis (dengan atau tanpa `!`). Yang tanpa `!` gagal diam-diam
    // (mis. joystick/tombol HP tidak terpasang) jadi justru lebih berbahaya.
    for (const m of text.matchAll(/document\.getElementById\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      requiredIds.add(m[1]);
    }
  }

  assert.ok(requiredIds.size >= 60, `diharapkan >=60 id wajib di src/, ketemu ${requiredIds.size}`);
  const missing = Array.from(requiredIds)
    .filter((id) => !htmlIds.has(id))
    .sort();
  assert.deepEqual(missing, [], `ID yang dipakai tapi tidak pernah dirender: ${missing.join(', ')}`);
});
