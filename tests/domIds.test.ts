import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test('semua document.getElementById(...)! di src/main.ts ada di index.html atau template UI', () => {
  const html =
    readFileSync(resolve('index.html'), 'utf8') +
    '\n' +
    readFileSync(resolve('src/ui/settingsContent.ts'), 'utf8');
  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');

  const htmlIds = new Set<string>();
  for (const m of html.matchAll(/\bid=["']([^"']+)["']/g)) {
    htmlIds.add(m[1]);
  }

  const requiredIds = new Set<string>();
  for (const m of mainSrc.matchAll(/document\.getElementById\(\s*['"]([^'"]+)['"]\s*\)!/g)) {
    requiredIds.add(m[1]);
  }

  assert.ok(requiredIds.size >= 30, `diharapkan >=30 id wajib di main.ts, ketemu ${requiredIds.size}`);
  const missing = Array.from(requiredIds).filter((id) => !htmlIds.has(id));
  assert.deepEqual(missing, [], `ID yang dipakai dengan ! di src/main.ts tapi tidak ada di index.html: ${missing.join(', ')}`);
});
