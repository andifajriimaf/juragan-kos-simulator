import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSelfChecks } from '../src/game/core/selfChecks.ts';

test('semua cek logika inti lolos (sama dengan ?selftest=1 di browser)', () => {
  const results = runSelfChecks();
  const failed = results.filter((r) => !r.pass);
  assert.deepEqual(
    failed.map((r) => r.name),
    [],
    `cek gagal: ${failed.map((r) => `${r.name} (${r.detail})`).join(' | ')}`
  );
  assert.ok(results.length >= 15, `diharapkan >=15 cek, dapat ${results.length}`);
});
