# Phase 10 — Mobile performance stability
Baseline: dev 65a0a47. Keep all existing assets, presets, texture sizes, draw distance, particle capacity and shadow-map resolution.

## Changes
- Release all composer passes and side-zone GPU resources, including on teardown; expire unused side zones while another side zone is active.
- Retain bounded elapsed simulation time, collision substeps and accumulated NPC pose time; track sustained 60/90/120 Hz cadence changes.
- Skip invisible outdoor visual work in the owner room; retain state and clocks.
- Keep static matrices fixed, cull garden instance batches conservatively (animated seedlings excluded), filter collision and side-zone occlusion candidates before expensive tests.
- Avoid the redundant moving-camera temporal copy; keep temporal AA when still. Warm market lighting variants behind the existing map loader.
- Avoid updating undisplayed particles, repeat rain watering and inactive side-zone visual sync; cap autosave debounce latency; avoid repeated quality-preset application on PMREM refresh.
- Count full post-processing frame render stats and add an opt-in per-map/weather benchmark matrix and side-to-side disposal regression.

## Verification
- npm run build: passed.
- npm test: 1,432 passed; focused frame pacing, garden, collision time, save and side-zone tests passed separately (21).
- HP landscape E2E: blocked (Chrome/Chromium executable unavailable in this environment).
- No measured FPS gain, visual pixel comparison, device thermal or 30–60 min soak result yet. Do not promote to dev until required landscape E2E passes.
- Existing static batching and asset caches retained: do not merge large cross-map batches or recompress source assets without a verified benefit. No asset files edited.

Run on a machine with Chromium:
```sh
npm run test:e2e -- --skip-build --viewport=landscape
npm run test:e2e -- --benchmark --map-matrix --fixed-clock --preset=tinggi --fps=30 --diagnostic
npm run test:e2e -- --benchmark --map-matrix --fixed-clock --preset=standar --fps=30 --soak-minutes=30
```
Use a physical Android device for performance/thermal conclusions, and iOS Safari/device testing before claiming mobile parity.
