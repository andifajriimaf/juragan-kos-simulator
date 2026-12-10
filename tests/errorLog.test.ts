import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearErrorLog,
  formatErrorReport,
  loadErrorLog,
  MAX_ERROR_LOG_ENTRIES,
  recordRuntimeError,
} from '../src/game/core/errorLog.ts';

function makeStore() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
}

test('recordRuntimeError persists entries and caps ring buffer at MAX_ERROR_LOG_ENTRIES', () => {
  const store = makeStore();
  for (let i = 1; i <= MAX_ERROR_LOG_ENTRIES + 5; i++) {
    recordRuntimeError({ source: 'error', message: `Err #${i}`, at: `2026-12-08T00:00:${String(i).padStart(2, '0')}Z` }, store);
  }
  const list = loadErrorLog(store);
  assert.equal(list.length, MAX_ERROR_LOG_ENTRIES);
  assert.equal(list[0].message, 'Err #6');
  assert.equal(list[list.length - 1].message, `Err #${MAX_ERROR_LOG_ENTRIES + 5}`);

  clearErrorLog(store);
  assert.equal(loadErrorLog(store).length, 0);
});

test('formatErrorReport includes metadata and entries cleanly', () => {
  const emptyReport = formatErrorReport([], { appVersion: '0.2.0', saveVersion: 2, day: 12 });
  assert.match(emptyReport, /Versi App: 0\.2\.0 \| Save v2 \| Hari 12/);
  assert.match(emptyReport, /Belum ada error tercatat/);

  const report = formatErrorReport(
    [{ at: '2026-12-08T07:00:00Z', source: 'rejection', message: 'Network failed', detail: 'fetch /x' }],
    { appVersion: '0.2.0', saveVersion: 2, day: 12, userAgent: 'Android Chrome' }
  );
  assert.match(report, /1\. \[2026-12-08T07:00:00Z\] \(rejection\) Network failed \| fetch \/x/);
});

test('recordRuntimeError deduplicates repeated identical errors with a count', () => {
  const store = makeStore();
  recordRuntimeError({ source: 'error', message: 'WebGL context lost', at: '2026-12-08T07:00:01Z' }, store);
  recordRuntimeError({ source: 'error', message: 'WebGL context lost', at: '2026-12-08T07:00:02Z' }, store);
  recordRuntimeError({ source: 'error', message: 'WebGL context lost', at: '2026-12-08T07:00:03Z' }, store);
  const list = loadErrorLog(store);
  assert.equal(list.length, 1);
  assert.equal(list[0].count, 3);
  assert.equal(list[0].at, '2026-12-08T07:00:03Z');
  const report = formatErrorReport(list, { appVersion: '0.2.0', saveVersion: 2, day: 5 });
  assert.match(report, /\(×3\) WebGL context lost/);
});
