// Gameplay landscape-only. Desktop remains an opt-in compatibility test.
export const VIEWPORT_PRESETS = {
  landscape: { width: 844, height: 390, mobile: true, deviceScaleFactor: 2, screenOrientation: { type: 'landscapePrimary', angle: 90 } },
  desktop: { width: 1366, height: 768, mobile: false, deviceScaleFactor: 1, screenOrientation: { type: 'landscapePrimary', angle: 0 } },
};

export function resolveSmokeViewport(name = 'landscape') {
  if (!Object.hasOwn(VIEWPORT_PRESETS, name)) {
    throw new Error(`Viewport tidak dikenal: ${name}. Pakai landscape|desktop.`);
  }
  return VIEWPORT_PRESETS[name as keyof typeof VIEWPORT_PRESETS];
}

// Mobile fixture: small phone, typical phone, landscape tablet; two text sizes each.
export function phoneFixtureViewports(includeDesktop = false): [number, number][] {
  const mobile: [number, number][] = [[800, 360], [844, 390], [1024, 768]];
  return includeDesktop ? [...mobile, [1366, 768]] : mobile;
}
