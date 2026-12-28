# Phase 11 — Advanced performance (mobile)
Keep existing assets, graphics presets, shadows, visual detail and gameplay.
Base: dev 65a0a47. Phase 10 / PR #263 is separate.

- PERF-26: index only immutable/append-only Kos static colliders; maintain the original resolution order, requery after pushes, check dynamic suffix linearly. Side maps and editable bounds retain conservative linear checks.
- PERF-27: defer uncached PMREM by at most 1 second during mobile input; cache hits remain immediate.
- PERF-28: wait at most 2 seconds for idle before releasing eligible side scenes; memory pressure takes priority and only one scene is released per pass.
- PERF-29: mark only explicitly owned GLB texture graphs (shops, vehicles, owner-room catalog); shared or cloned resources remain protected. Do not close possibly shared ImageBitmaps.
- PERF-30: dynamic particle buffer usage, upload active range only; retain full visual capacity.
- PERF-31: test actor kind and duplicates before expensive visibility ancestry checks.
- PERF-32: skip unchanged money formatting and temporary trash filter arrays; do not cache mission state that could become stale.
- PERF-33: opt-in PNG lossless repacker, dry-run by default. No asset files modified; verified decompressed IDAT bytes and all non-IDAT chunks are preserved.
- PERF-34: Phase 10 already prewarms day/night shaders. Further skip/reuse needs a measure of shader/material variations; no speculative cache invalidation change yet.
- PERF-35: benchmark/real-device thermal verification pending. Phase 10's map-matrix and the existing soak can run after both phases land.

Local validation: targeted regressions (19 passed) and build passed. CI required for HP landscape. No measured physical-device FPS or temperature gain claimed.
