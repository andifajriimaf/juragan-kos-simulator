/** Only warm a small subset of shared/map-specific files via the SW. No GLTF
 * decode, textures or scene allocations, and skip metered/slow connections. */
export function prefetchMapNetworkAssets(): void {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.controller) return;
  const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; type?: string } }).connection;
  if (net?.saveData || net?.type === 'cellular' || /^(slow-2g|2g|3g)$/.test(net?.effectiveType ?? '')) return;
  navigator.serviceWorker.controller.postMessage({ type: 'PREFETCH_MAP_ASSETS' });
}
