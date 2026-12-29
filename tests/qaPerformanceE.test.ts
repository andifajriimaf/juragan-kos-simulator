import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  SOAK_MIN_MINUTES,
  SOAK_MIN_SAMPLES,
  analyzeSoakSamples,
  type SoakSample,
} from '../src/game/core/soakAudit.ts';
import {
  FPS_DEFAULT_TARGET,
  FPS_JANK_PCT_WARN,
  analyzeFrameTimes,
} from '../src/game/core/fpsStability.ts';
import {
  FIVE_YEAR_DAYS,
  FULL_FEATURE_SCENARIOS,
  FULL_FEATURE_SIDE_BUSINESSES,
  THREE_YEAR_DAYS,
  YEARLY_REPORT_DAYS,
  runLongRunAudit,
  runLongRunScenario,
} from '../src/game/economy/longRunAudit.ts';

function makeSoakSeries(step: (min: number) => Partial<SoakSample>, endMin = 60): SoakSample[] {
  const out: SoakSample[] = [];
  for (let m = 0; m <= endMin; m += 5) {
    const override = step(m);
    out.push({
      elapsedMin: m,
      heapMb: override.heapMb ?? 120,
      geometries: override.geometries ?? 840,
      textures: override.textures ?? 300,
      fps: override.fps ?? 30,
    });
  }
  return out;
}

test('E-37: soak 30–60 menit stabil bebas kebocoran; heap/GPU yang naik ditandai', () => {
  const stable = makeSoakSeries((m) => ({
    heapMb: 120 + (m % 10 === 0 ? 0.4 : -0.2),
    geometries: 840 + (m % 2),
    textures: 310 - (m % 3),
    fps: 30 - (m % 4),
  }));
  const ok = analyzeSoakSamples(stable);
  assert.equal(ok.sampleCount, stable.length);
  assert.equal(ok.durationMin, 60);
  assert.equal(ok.shortDuration, false);
  assert.equal(ok.leaked, false);
  assert.deepEqual(ok.issues, []);
  assert.ok(Math.abs(ok.heapSlopeMbPerMin) < 0.3);
  assert.ok(Math.abs(ok.heapGrowthMb) < 2);
  assert.ok(ok.fpsAvg !== null && ok.fpsAvg > 25);
  assert.ok(ok.fpsMin !== null && ok.fpsMin <= ok.fpsAvg);
  assert.match(ok.summary, /Soak 60\.0 mnt/);
  assert.match(ok.summary, /FPS/);
  assert.match(ok.advice, /Tidak ada indikasi kebocoran/i);

  // Heap bocor linear + geometri & tekstur menumpuk → terdeteksi.
  const leaking = makeSoakSeries((m) => ({
    heapMb: 100 + m * 0.8,
    geometries: 500 + m * 2,
    textures: 200 + m,
    fps: 28,
  }));
  const bad = analyzeSoakSamples(leaking);
  assert.equal(bad.leaked, true);
  assert.ok(bad.heapGrowthMb > 40);
  assert.ok(bad.heapSlopeMbPerMin > 0.5);
  assert.ok(bad.geometryDelta > 6);
  assert.ok(bad.textureDelta > 6);
  assert.ok(bad.issues.length >= 2);
  assert.ok(bad.issues.some((i) => /Heap naik/.test(i)));
  assert.ok(bad.issues.some((i) => /Geometri GPU/.test(i)));
  assert.ok(bad.issues.some((i) => /Tekstur GPU/.test(i)));
  assert.match(bad.advice, /kebocoran/i);

  // Soak singkat (< 30 mnt) belum menyimpulkan bocor & memberi saran durasi.
  const short = analyzeSoakSamples([
    { elapsedMin: 0, heapMb: 100, geometries: 500, textures: 200 },
    { elapsedMin: 2, heapMb: 130, geometries: 600, textures: 300 },
    { elapsedMin: 4, heapMb: 160, geometries: 700, textures: 400 },
    { elapsedMin: 6, heapMb: 190, geometries: 800, textures: 500 },
  ]);
  assert.equal(short.shortDuration, true);
  assert.equal(short.leaked, false);
  assert.match(short.advice, /--soak-minutes=30/);
  assert.equal(SOAK_MIN_MINUTES, 30);
  assert.equal(SOAK_MIN_SAMPLES, 4);

  // Sampel kosong / tidak valid aman tanpa error.
  const empty = analyzeSoakSamples([]);
  assert.equal(empty.sampleCount, 0);
  assert.equal(empty.leaked, false);
  assert.match(empty.summary, /Belum ada sampel soak/);
  const broken = analyzeSoakSamples([{ elapsedMin: 0, heapMb: Number.NaN, geometries: 1, textures: 1 }]);
  assert.equal(broken.sampleCount, 0);
});

test('E-38: analisis FPS membedakan stabil, cukup, & berat dari delta frame', () => {
  const smooth = Array.from({ length: 300 }, (_, i) => 33.2 + (i % 3) * 0.4);
  const ok = analyzeFrameTimes(smooth, { targetFps: 30 });
  assert.equal(ok.frames, 300);
  assert.equal(ok.targetFps, 30);
  assert.equal(ok.verdict, 'halus');
  assert.ok(ok.avgFps > 29 && ok.avgFps < 31);
  assert.ok(ok.low1Fps > 21);
  assert.ok(ok.jankPct < 2);
  assert.equal(ok.jankFrames, 0);
  assert.deepEqual(ok.issues, []);
  assert.match(ok.summary, /1% low/);
  assert.match(ok.advice, /Stabil/);

  // Sedikit frame tersendat (1% low rendah) → vonis cukup.
  const mild = Array.from({ length: 250 }, (_, i) => (i % 25 === 0 ? 70 : 33.4));
  const cukup = analyzeFrameTimes(mild, { targetFps: 30 });
  assert.equal(cukup.verdict, 'cukup');
  assert.match(cukup.advice, /cukup/i);
  assert.ok(cukup.jankPct <= FPS_JANK_PCT_WARN + 0.01);

  // Banyak frame tersendat berat → jank tinggi & vonis berat.
  const janky = Array.from({ length: 240 }, (_, i) => (i % 6 === 0 ? 160 : 33.4));
  const bad = analyzeFrameTimes(janky, { targetFps: 30 });
  assert.equal(bad.verdict, 'berat');
  assert.ok(bad.jankFrames >= 30);
  assert.ok(bad.jankPct > 12);
  assert.ok(bad.p95FrameMs >= 100);
  assert.ok(bad.low1Fps < 15);
  assert.ok(bad.issues.length > 0);
  assert.match(bad.advice, /kewalahan/);

  // Target bawaan 30 FPS; sampel sedikit diberi catatan; jeda > 10 dtk diabaikan.
  assert.equal(FPS_DEFAULT_TARGET, 30);
  const few = analyzeFrameTimes([33, 33, 33]);
  assert.equal(few.targetFps, 30);
  assert.ok(few.issues.some((i) => /Sampel frame sedikit/.test(i)));
  const withGap = analyzeFrameTimes([33, 33, 33, 33, 60_000, 33, 33]);
  assert.equal(withGap.frames, 6);
  const empty = analyzeFrameTimes([]);
  assert.equal(empty.frames, 0);
  assert.match(empty.summary, /Belum ada sampel frame/);
  const broken = analyzeFrameTimes([Number.NaN, -5, 0, 33]);
  assert.equal(broken.frames, 1);
});

test('E-39: simulasi 5 tahun seluruh fitur aktif deterministik, buku kas cocok, & pengembangan lengkap', () => {
  assert.equal(FIVE_YEAR_DAYS, 1825);
  assert.equal(THREE_YEAR_DAYS, 1095);
  assert.deepEqual([...YEARLY_REPORT_DAYS], [365, 730, 1095, 1460, 1825]);
  assert.equal(FULL_FEATURE_SIDE_BUSINESSES.laundry, true);
  assert.equal(FULL_FEATURE_SIDE_BUSINESSES.garden, true);
  assert.equal(FULL_FEATURE_SIDE_BUSINESSES.fishing, true);
  assert.equal(FULL_FEATURE_SIDE_BUSINESSES.warung, true);
  assert.ok(FULL_FEATURE_SCENARIOS.some((s) => s.expectFullDevelopment));

  const audit = runLongRunAudit(FIVE_YEAR_DAYS);
  assert.equal(audit.days, 1825);
  assert.equal(audit.scenarios.length, FULL_FEATURE_SCENARIOS.length);
  assert.deepEqual(audit.issues, []);
  assert.equal(audit.ok, true);
  assert.match(audit.summary, /5\.0 thn/);

  for (const row of audit.scenarios) {
    assert.equal(row.deterministic, true, `${row.id} deterministik`);
    assert.equal(row.finite, true, `${row.id} angka terhingga`);
    assert.equal(row.bookkeeping, true, `${row.id} buku kas cocok`);
    assert.equal(row.yearly.length, YEARLY_REPORT_DAYS.length);
    assert.deepEqual(
      row.yearly.map((r) => r.day),
      [...YEARLY_REPORT_DAYS]
    );
    assert.equal(row.final.day, FIVE_YEAR_DAYS);
    assert.ok(row.final.tenantsMovedIn > 0);
    assert.equal(row.final.money, row.openingCash + row.final.totalIncome - row.final.totalExpense);
    assert.equal(row.final.roomsOccupied + row.final.roomsVacant, row.final.roomsTotal);
    assert.match(row.summary, /1825 hari/);
  }

  const sultan = audit.scenarios.find((s) => s.id === 'sultan');
  assert.ok(sultan);
  assert.equal(sultan.final.roomsTotal, 12);
  assert.equal(sultan.final.expansionsBuilt, 3);
  assert.equal(sultan.final.fasadMewah, true);
  assert.ok(sultan.final.acUpgrades >= 3);
  assert.ok(sultan.final.sideIncome > 0);
  assert.equal(sultan.final.bankruptcyDay, null);
  assert.ok(sultan.yearly[0].sideIncome > 0);
  assert.ok(sultan.yearly[4].sideIncome > 0);

  // 3 tahun memakai snapshot tahunan pertama saja (365, 730, 1095).
  const threeYear = runLongRunScenario(FULL_FEATURE_SCENARIOS[0], THREE_YEAR_DAYS);
  assert.equal(threeYear.final.day, THREE_YEAR_DAYS);
  assert.deepEqual(
    threeYear.yearly.map((r) => r.day),
    [365, 730, 1095]
  );
  assert.equal(threeYear.bookkeeping, true);

  // Skenario pasif tidak bisa memenuhi target pengembangan → temuan terdeteksi.
  const lazy = runLongRunScenario(
    {
      id: 'pasif_target',
      label: 'Pasif dengan target pengembangan',
      difficulty: 'normal',
      playStyle: 'pasif',
      reserve: 0,
      expectFullDevelopment: true,
    },
    365
  );
  assert.equal(lazy.final.expansionsBuilt, 0);
  assert.ok(lazy.issues.length > 0);
  assert.ok(lazy.issues.some((i) => /Pengembangan belum lengkap/.test(i)));
  assert.ok(lazy.issues.some((i) => /Fasad Mewah/.test(i)));
  assert.equal(lazy.bookkeeping, true);
});

test('E: skrip benchmark memakai audit soak & FPS (E-37/E-38) dan wiring modul terpasang', () => {
  const bench = readFileSync(resolve('scripts/phase2-benchmark.mjs'), 'utf8');
  assert.ok(bench.includes("from '../src/game/core/soakAudit.ts'"));
  assert.ok(bench.includes('analyzeSoakSamples('));
  assert.ok(bench.includes("from './performance-validation.ts'"));
  assert.ok(bench.includes('summarizeFrameWindow('));
  const validation = readFileSync(resolve('scripts/performance-validation.ts'), 'utf8');
  assert.ok(validation.includes("from '../src/game/core/fpsStability.ts'"));
  assert.ok(validation.includes('analyzeFrameTimes('));
  assert.ok(bench.includes('soak.leaked'));
  assert.ok(bench.includes('__fpsProbe'));
  assert.ok(bench.includes('--soak-minutes='));

  const sim = readFileSync(resolve('src/game/economy/economySimulator.ts'), 'utf8');
  assert.ok(sim.includes('readonly reportDays?: readonly number[]'));
  assert.ok(sim.includes('options.reportDays ?? LONG_REPORT_DAYS'));
});

test('Batas pertumbuhan heap dan laju diperiksa terpisah', () => {
  const slowLeak = analyzeSoakSamples(makeSoakSeries(m => ({ heapMb: 100 + m * 0.2 })));
  assert.ok(slowLeak.heapSlopeMbPerMin < 0.35 && slowLeak.heapGrowthMb > 8);
  assert.ok(slowLeak.leaked);
  const rapid = analyzeSoakSamples(makeSoakSeries(m => ({ heapMb: [100, 98, 96, 104, 112, 110, 104][m / 5] }), 30));
  assert.ok(rapid.heapGrowthMb <= 8 && rapid.heapSlopeMbPerMin > 0.35);
  assert.ok(rapid.leaked);
});
