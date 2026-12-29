# Phase 13 — Performance validation

Baseline: dev 33f0c55 (contains Phase 10–12 and later map updates).
No runtime graphics or assets changed. The benchmark uses a local test-mode
instance (12 occupied Kos rooms) without touching the production save.

## Scope

- PERF-44: Kos, Pasar, Danau/Kebun; 4 weather/time scenarios per map in matrix.
- PERF-45: per-window frame p95/p99, 1% low, jank, longest observed interval
  and stalls > 10 s (not hidden by the normal FPS filter). CPU submission
  and shader-program counts are diagnostic, not GPU execution time.
- PERF-46: post-GC heap and renderer geometry/texture counts; not measured
  GPU memory bytes. A short sample is not proof of no leaks.
- PERF-47: full 12-room endgame test fixture, including all blocks and Laundry.
- PERF-48: 34 measured cycles = at least 102 map transitions. Report elapsed
  transition times. In long runs the requested count is preserved.
- PERF-49: 30–60 minute soak option, excluding warmup; captures every sampled
  frame interval rather than silently truncating subsequent windows.
- PERF-50: optional physical Android battery percentage and battery temperature
  via adb; no inferred watts or CPU/GPU temperature. For iOS, use a real
  device in landscape and record FPS/frame time, memory, battery and thermal
  observations with Safari Web Inspector / Instruments. No device here.
- PERF-51: CI PR regression job on dev (short software-GPU sanity test).
  Long tests are opt-in via CI manual workflow_dispatch after this workflow
  is present on the applicable branch/default branch. A software-GPU FPS
  result is NOT a real-phone FPS certification.

## Commands

```sh
# Quick software browser functional/diagnostic check
npm run test:e2e -- --benchmark --validation-smoke --fixed-clock --diagnostic --preset=standar --fps=30 --report=performance-report.json
# Full matrix + 102 measured transitions
npm run test:e2e -- --benchmark --map-matrix --fixed-clock --transition-cycles=34 --diagnostic --report=performance-report.json
# Physical Android (USB debugging authorized, landscape, Chrome open)
npm run test:bench:android -- --map-matrix --fixed-clock --transition-cycles=34 --soak-minutes=30 --preset=standar --fps=30 --report=performance-report.json
```

Repeat on a medium and low-end physical Android and an actual iPhone with
identical preset and seed. Save reports separately (do not commit generated
reports). For a before/after comparison, compare the same scenario, device,
browser, refresh rate, preset and target FPS; compare p95, 1% low, peak
heap/resources and transition time rather than FPS average alone.

CI smoke gates boot, scenario switching, rendering, quality invariance, map
release, lifecycle/context restore and browser error checks; it does not
fail based on software-rendered FPS or certify short-run memory stability.
