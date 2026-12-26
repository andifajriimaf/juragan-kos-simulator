// Jalankan dengan node --experimental-strip-types scripts/phase4-economy.mjs
// Uji sensitivitas, bukan perkiraan persentase pemain. Semua strategi memakai seed 1–20.
// Kontrak bergilir. Level 6 setelah hari 90 adalah asumsi skenario, bukan progres cerita.
// Model hanya menghitung kos. Kebangkrutan di sini khusus krisis kas, bukan rating.
// Setelah disita, saldo proyeksi tidak dipakai untuk menentukan keberhasilan pemain.
import { DIFFICULTY_ORDER } from '../src/game/core/difficulty.ts';
import { SIM_PLAY_STYLES, simulateEconomy } from '../src/game/economy/economySimulator.ts';

const scenarios = [];
const checkpoints = [7, 30, 90, 365, 730, 1095];
for (const difficulty of DIFFICULTY_ORDER) {
  for (const playStyle of SIM_PLAY_STYLES) {
    for (const reserve of [0, 500_000]) {
      const runs = Array.from({ length: 20 }, (_, i) => ({
        difficulty, playStyle, reserve, days: 1095, seed: i + 1, contract: 'mixed',
        level: day => day <= 90 ? 1 : 6,
        reportDays: checkpoints,
      }));
      const results = runs.map(options => simulateEconomy(options));
      const failed = results.filter(r => r.final.bankruptcyDay !== null);
      // Mulai ulang dengan profil hemat dan modal awal preset. Tidak membawa utang/properti lama.
      const retries = failed.map(r => simulateEconomy({
        ...runs[r.seed - 1], playStyle: 'hemat', seed: r.seed + 20, days: 365,
      }));
      const countFailed = day => results.filter(r => (r.final.bankruptcyDay ?? Infinity) <= day).length;
      scenarios.push({
        difficulty, playStyle, reserve,
        belowReserve: results.filter(r => r.final.daysBelowReserve > 0).length,
        avgDaysBelowReserve: results.reduce((n, r) => n + r.final.daysBelowReserve, 0) / results.length,
        checkpoints: checkpoints.map(day => {
          const alive = results.map(r => r.reports.find(report => report.day === day))
            .filter(report => report && report.bankruptcyDay === null);
          return {
            day,
            survived: alive.length,
            minCash: alive.length ? Math.min(...alive.map(report => report.money)) : null,
            maxCash: alive.length ? Math.max(...alive.map(report => report.money)) : null,
            fullDevelopment: alive.filter(report => report.roomsTotal === 12).length,
          };
        }),
        failed365: countFailed(365), failed730: countFailed(730), failed1095: countFailed(1095),
        recoveredBeforeFailure: results.filter(r => r.final.recoveredCrises > 0).length,
        restarted: retries.length,
        survivedRestart365: retries.filter(r => r.final.bankruptcyDay === null).length,
      });
    }
  }
}
console.log(JSON.stringify(scenarios, null, 2));
