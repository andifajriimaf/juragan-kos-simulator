# Phase 12 — Final performance polish (mobile)

Target iOS / Android landscape. No new assets, no resolution, particle-count,
shadow, draw distance, NPC-count, model or quality-preset reduction. Depends on
Phase 11 (PR #264); merge #263 then #264 before this PR.

- PERF-36: reuse the fallback interaction pass for nearby locked-object prompts,
  preserving ordering, range, visibility, tie rules and live skip checks.
  Release scratch object references after each query. Not a global NPC index.
- PERF-37: seal an immutable collider prefix in Danau/Kebun and Pasar.
  Resizable expansion bounds, garden upgrade objects, vehicles and villagers
  remain dynamic; every dynamic suffix is checked.
- PERF-38: reuse the Kos static prefix in the exclusive combined-collider
  scratch array and rewrite only the dynamic suffix. Rebuild after appends.
- PERF-39: avoid a second synchronous read of the full main save during backup
  rotation. Retain all save guarantees, three backup slots and the same envelope.
  No change to critical writes, save schema or lifecycle flush semantics. Phase 10
  already bounds debounce; actual save serialization/jank still needs profiling.
- PERF-40: cache local transforms of static lake detail batches, the stone
  approach path and market road-marking group. Their parent transforms and
  animated objects remain live.
- PERF-41: report CPU render-submission p95 and shader program counts/growth
  from the opt-in benchmark. This identifies shader compilation suspects;
  it is not a GPU timer and no speculative shader-cache changes are applied.
- PERF-42: losslessly repack 25 existing mobile nature-pack PNGs (256/512 px).
  Exact decompressed IDAT scanlines, all non-IDAT chunks and CRCs verified;
  no resampling, metadata changes or new files. Saved 1,103,515 bytes
  (~1.05 MiB) on disk, not GPU texture memory. Desktop sources unchanged.
- PERF-43: add per-sample frame-time p95 to the existing map-matrix and
  30/60-minute soak diagnostics (map matrix provided by Phase 10).
  Real-device FPS, thermal, long-run stability and pixel capture comparisons
  remain unmeasured; do not claim a measured FPS increase.

Run on a Chrome-capable system after the three PRs are merged:
```sh
npm run test:e2e -- --skip-build --viewport=landscape
npm run test:e2e -- --benchmark --map-matrix --fixed-clock --preset=tinggi --fps=30 --diagnostic
npm run test:e2e -- --benchmark --map-matrix --fixed-clock --preset=standar --fps=30 --soak-minutes=30
npm run test:bench:android
```
Test iOS Safari and a real Android device before making thermal/performance claims.
