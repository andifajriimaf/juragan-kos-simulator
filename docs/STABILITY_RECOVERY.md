# Mobile stability & recovery

- Production service worker uses a build-generated SHA-256 manifest per asset. Unchanged files can survive releases; incorrect bytes are rejected and transient network failures retry once. The app shell remains paired with its installed worker. CacheStorage may still be evicted by the OS.
- The map loading screen protects scene construction and real asset lifecycle, with an inactivity and hard deadline. The browser may reuse shaders, but compiled GPU binaries are not persistently portable. Optional fallback geometry appears only after download failure.
- Inactive side-zone memory is reclaimed by idle time, with a shorter threshold after sustained resource growth; the active map and chosen graphic preset are never automatically discarded.
- Safe position recovery only acts on invalid coordinates or sustained penetration; regular wall contact is not treated as a crash. Existing tenant waypoint recovery remains in place.
- Recovery for a lost WebGL context is automatic where the browser restores it; repeated errors show an explicit reload option and preserve the last valid save. Main-thread stalls are detected when execution resumes, not while JavaScript is completely blocked.
- Transactions use the existing save backup and day journal. Scoped touch guards complement existing phone and domain-level reward guards.

## Verification

```sh
npm run build
npm test
node scripts/asset-cache-regression.mjs
npm run test:e2e
npm run test:e2e -- --skip-build --benchmark --garden-transition
# 34 full map cycles = 102 portal transitions, including idle disposal
npm run test:e2e -- --skip-build --benchmark --transition-cycles=34
npm run test:soak30
npm run test:soak60
```

The last three are intentionally long-running GPU/CPU validation jobs. Unit tests and headless WebGL cannot replace physical iOS/Android testing for RAM pressure, background suspension, or GPU driver failures.
