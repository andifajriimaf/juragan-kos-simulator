/** Real Three LoadingManager lifecycle, including GLTF parse and embedded textures.
 * Enabled only by the E2E runner, before any model loading begins. */
export interface AssetLoadLifecycle {
  itemStart(url: string): void;
  itemEnd(url: string): void;
  itemError(url: string): void;
}

export interface AssetLoadSnapshot {
  pending: { url: string; count: number }[];
  errors: string[];
  unmatchedEnds: string[];
  lastActivityMs: number;
  totalStarted: number;
}

export function trackAssetLoads(manager: AssetLoadLifecycle, now = Date.now): () => AssetLoadSnapshot {
  const pending = new Map<string, number>();
  const errors = new Set<string>();
  const unmatchedEnds = new Set<string>();
  let lastActivityMs = now();
  let totalStarted = 0;
  const start = manager.itemStart.bind(manager);
  const end = manager.itemEnd.bind(manager);
  const error = manager.itemError.bind(manager);
  manager.itemStart = (url) => {
    pending.set(url, (pending.get(url) ?? 0) + 1);
    totalStarted++;
    lastActivityMs = now();
    start(url);
  };
  manager.itemEnd = (url) => {
    const count = pending.get(url) ?? 0;
    if (count > 1) pending.set(url, count - 1);
    else if (count === 1) pending.delete(url);
    else unmatchedEnds.add(url);
    lastActivityMs = now();
    end(url);
  };
  manager.itemError = (url) => {
    errors.add(url);
    lastActivityMs = now();
    error(url);
  };
  return () => ({
    pending: [...pending].map(([url, count]) => ({ url, count })),
    errors: [...errors],
    unmatchedEnds: [...unmatchedEnds],
    lastActivityMs,
    totalStarted,
  });
}

type AssetDiagnosticWindow = Window & {
  __kosE2EAssetDiagnostics?: boolean;
  __kosAssetLoadSnapshot?: () => AssetLoadSnapshot;
};

export function installAssetLoadDiagnostics(manager: AssetLoadLifecycle): void {
  if (typeof window === 'undefined') return;
  const target: AssetDiagnosticWindow = window;
  if (target.__kosE2EAssetDiagnostics !== true || target.__kosAssetLoadSnapshot) return;
  target.__kosAssetLoadSnapshot = trackAssetLoads(manager);
}
