import { DefaultLoadingManager } from 'three';
import { trackAssetLoads, type AssetLoadSnapshot } from './assetLoadDiagnostics.ts';

/** Count the real loading-manager lifecycle, including GLTF parse and embedded textures. */
export const mapAssetSnapshot = trackAssetLoads(DefaultLoadingManager);

export const MAP_ASSET_TIMEOUT_MS = 45_000;
const QUIET_MS = 180;
const POLL_MS = 80;

export interface MapAssetProgress {
  loaded: number;
  total: number;
  errors: string[];
}

export function mapAssetProgress(start: AssetLoadSnapshot, current: AssetLoadSnapshot): MapAssetProgress {
  const pending = current.pending.reduce((sum, item) => sum + item.count, 0);
  const initialPending = start.pending.reduce((sum, item) => sum + item.count, 0);
  const total = Math.max(initialPending + current.totalStarted - start.totalStarted, pending);
  return { loaded: Math.max(0, total - pending), total, errors: current.errors.filter(url => !start.errors.includes(url)) };
}

/** A short quiet period allows chained loads and async scene mounts to settle.
 * Optional failed assets use the existing scene fallbacks; an unfinished load
 * must never silently open an incomplete map. */
export async function waitForMapAssets(
  start: AssetLoadSnapshot,
  onProgress: (progress: MapAssetProgress) => void,
  signal: AbortSignal,
  snapshot = mapAssetSnapshot,
  timeout = MAP_ASSET_TIMEOUT_MS,
): Promise<MapAssetProgress> {
  const startedAt = Date.now();
  while (!signal.aborted) {
    const current = snapshot();
    const progress = mapAssetProgress(start, current);
    onProgress(progress);
    if (current.pending.length === 0 && Date.now() - current.lastActivityMs >= QUIET_MS) return progress;
    if (Date.now() - Math.max(startedAt, current.lastActivityMs) >= timeout || Date.now() - startedAt >= 120_000) {
      throw new Error('Map asset loading timed out');
    }
    await new Promise<void>(resolve => setTimeout(resolve, POLL_MS));
  }
  throw new DOMException('Map loading cancelled', 'AbortError');
}

/** Bound shader warm-up separately: failed compilation falls back to the first render. */
export async function warmMapShaders(compile: () => Promise<unknown>, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  try {
    await Promise.race([
      compile(),
      new Promise<void>(resolve => {
        abort = resolve;
        signal.addEventListener('abort', abort, { once: true });
        timer = setTimeout(resolve, 2500);
      }),
    ]);
  } catch {
    // WebGL implementation may not support parallel compilation.
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (abort) signal.removeEventListener('abort', abort);
  }
}

/** A dynamic import can stall before the Three loading manager starts tracking.
 * Late completion may warm an inactive scene, but cannot move the player. */
export async function withMapBuildDeadline<T>(build: () => Promise<T>, signal: AbortSignal, timeout = MAP_ASSET_TIMEOUT_MS): Promise<T> {
  if (signal.aborted) throw new DOMException('Map loading cancelled', 'AbortError');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  try {
    return await Promise.race([
      build(),
      new Promise<never>((_, reject) => {
        abort = () => reject(new DOMException('Map loading cancelled', 'AbortError'));
        signal.addEventListener('abort', abort, { once: true });
        timer = setTimeout(() => reject(new Error('Map module timed out')), timeout);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (abort) signal.removeEventListener('abort', abort);
  }
}
