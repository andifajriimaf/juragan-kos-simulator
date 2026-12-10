// Cek logika inti sekarang di `src/game/core/selfChecks.ts` supaya bisa dijalankan CI (tests/selfChecks.test.ts).
// File ini hanya menampilkan hasilnya di browser lewat `?selftest=1`.

import { runSelfChecks, type SelfTestResult } from '../game/core/selfChecks';

export type { SelfTestResult } from '../game/core/selfChecks';

/** Tetap diekspor untuk main.ts: menjalankan semua cek logika inti pada build yang sedang jalan. */
export function runSelfTests(): SelfTestResult[] {
  return runSelfChecks();
}

/** Tampilkan hasil self-test di console, toast, dan modal sederhana. */
export function showSelfTestResults(
  results: SelfTestResult[],
  onToast: (msg: string, variant?: 'ok' | 'warn' | 'danger') => void
) {
  // eslint-disable-next-line no-console
  console.table(results);
  const failed = results.filter((r) => !r.pass);
  onToast(
    failed.length === 0
      ? `Self-test lolos semua (${results.length} cek).`
      : `Self-test: ${failed.length}/${results.length} gagal — cek console.`,
    failed.length === 0 ? 'ok' : 'danger'
  );
  const rows = results
    .map(
      (r) =>
        `<div style="padding:6px 8px;border-radius:8px;background:${r.pass ? '#f0fdf4' : '#fef2f2'};color:${r.pass ? '#166534' : '#991b1b'};font-size:12.5px;font-weight:700;margin-bottom:4px;">${r.pass ? '✓' : '✗'} ${r.name}<div style="font-weight:400;font-size:11.5px;color:#57534e;">${r.detail}</div></div>`
    )
    .join('');
  return rows;
}
