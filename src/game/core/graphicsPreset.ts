// 3 Preset Grafis (Hemat / Standar / Tinggi) tersimpan di Pengaturan.
// Mengatur shadow map, kepadatan prop/NPC/partikel cuaca, & jarak pandang —
// TANPA pernah menurunkan pixelRatio secara dinamis (sesuai AGENTS.md).

export type GraphicsPresetId = 'hemat' | 'standar' | 'tinggi';

export const GRAPHICS_PRESET_ORDER: readonly GraphicsPresetId[] = ['hemat', 'standar', 'tinggi'];

/** Batas pixel ratio statis per kelas perangkat (tidak diturunkan dinamis saat frame drop). */
export const MOBILE_PIXEL_RATIO_CAP = 1.0;
export const DESKTOP_PIXEL_RATIO_CAP = 1.5;

/** Batas ukuran shadow map matahari: 512px di mobile/tablet (hemat fill-rate), 2048px di desktop. */
export const MOBILE_SHADOW_MAP_SIZE = 512;
export const DESKTOP_SHADOW_MAP_SIZE = 2048;

/** Ukuran shadow map efektif untuk preset & kelas perangkat (0 = bayangan nonaktif). */
export function resolveShadowMapSize(preset: GraphicsPresetId, isMobileGpu: boolean): number {
  const cfg = GRAPHICS_PRESETS[preset];
  if (!cfg.shadowsEnabled || cfg.shadowMapSize <= 0) return 0;
  return isMobileGpu
    ? Math.min(cfg.shadowMapSize, MOBILE_SHADOW_MAP_SIZE)
    : Math.min(cfg.shadowMapSize, DESKTOP_SHADOW_MAP_SIZE);
}

export interface GraphicsPresetConfig {
  readonly id: GraphicsPresetId;
  readonly label: string;
  readonly shortLabel: string;
  readonly desc: string;
  readonly shadowsEnabled: boolean;
  /** Ukuran shadow map (0 = nonaktif). */
  readonly shadowMapSize: number;
  readonly maxStreetWalkers: number;
  readonly maxTrafficVehicles: number;
  /** Skala jumlah partikel hujan (0..1) tanpa realokasi buffer. */
  readonly weatherParticleScale: number;
  /** Kuadrat jarak cull interior kamar di mobile/GPU hemat. */
  readonly roomCullDistSq: number;
  /** Jarak pandang kamera (`camera.far`); menjaga rasio far/near <= 700. */
  readonly cameraFar: number;
  /** Post-processing hanya aktif di desktop pada preset Tinggi. */
  readonly postProcessDesktop: boolean;
  /** Refresh berkala PMREM environment map saat fase langit berubah. */
  readonly envRefreshEnabled: boolean;
  /** Batas FPS bawaan preset ini (dipakai saat pemain memilih "Otomatis"). */
  readonly targetFps: 30 | 45 | 60;
  /** Ambang jarak (meter) animasi penghuni penuh; di atasnya animasi di-throttle. */
  readonly tenantAnimNearDist: number;
  /** Ambang jarak (meter) animasi penghuni seperempat laju. */
  readonly tenantAnimMidDist: number;
}

export const GRAPHICS_PRESETS: Readonly<Record<GraphicsPresetId, GraphicsPresetConfig>> = {
  hemat: {
    id: 'hemat',
    label: 'Hemat',
    shortLabel: 'Ringan (Hemat)',
    desc: 'Tanpa bayangan berat, lalu lintas & partikel ringan, jarak pandang hemat — resolusi tetap tajam 1,0×.',
    shadowsEnabled: false,
    shadowMapSize: 0,
    maxStreetWalkers: 2,
    maxTrafficVehicles: 2,
    weatherParticleScale: 0.45,
    roomCullDistSq: 121,
    cameraFar: 145,
    postProcessDesktop: false,
    envRefreshEnabled: false,
    targetFps: 30,
    tenantAnimNearDist: 8,
    tenantAnimMidDist: 15,
  },
  standar: {
    id: 'standar',
    label: 'Standar',
    shortLabel: 'Standar',
    desc: 'Seimbang untuk HP & desktop: bayangan 1024px, lalu lintas sedang, & jarak pandang nyaman.',
    shadowsEnabled: true,
    shadowMapSize: 1024,
    maxStreetWalkers: 5,
    maxTrafficVehicles: 4,
    weatherParticleScale: 0.78,
    roomCullDistSq: 196,
    cameraFar: 185,
    postProcessDesktop: false,
    envRefreshEnabled: true,
    targetFps: 45,
    tenantAnimNearDist: 11,
    tenantAnimMidDist: 20,
  },
  tinggi: {
    id: 'tinggi',
    label: 'Tinggi',
    shortLabel: 'Tinggi',
    desc: 'Kualitas maksimal: bayangan tajam 2048px, lalu lintas & partikel penuh, & jarak pandang jauh.',
    shadowsEnabled: true,
    shadowMapSize: 2048,
    maxStreetWalkers: 99,
    maxTrafficVehicles: 99,
    weatherParticleScale: 1.0,
    roomCullDistSq: 400,
    cameraFar: 220,
    postProcessDesktop: true,
    envRefreshEnabled: true,
    targetFps: 60,
    tenantAnimNearDist: 14,
    tenantAnimMidDist: 26,
  },
};

export function isGraphicsPresetId(val: unknown): val is GraphicsPresetId {
  return val === 'hemat' || val === 'standar' || val === 'tinggi';
}

/** Parse nilai tersimpan di localStorage (mendukung migrasi nilai lama 'lite' & 'standard'). */
export function parseGraphicsPreset(
  raw: string | null | undefined,
  defaultPreset: GraphicsPresetId
): GraphicsPresetId {
  if (isGraphicsPresetId(raw)) return raw;
  if (raw === 'lite') return 'hemat';
  if (raw === 'standard') return 'standar';
  return defaultPreset;
}

/** Preset default yang aman per kelas perangkat saat pertama kali main. */
export function defaultGraphicsPresetForDevice(isAndroid: boolean, isMobile: boolean): GraphicsPresetId {
  if (isAndroid) return 'hemat';
  if (isMobile) return 'standar';
  return 'tinggi';
}

/** Urutan siklus cepat: hemat -> standar -> tinggi -> hemat. */
export function nextGraphicsPreset(current: GraphicsPresetId): GraphicsPresetId {
  const idx = GRAPHICS_PRESET_ORDER.indexOf(current);
  return GRAPHICS_PRESET_ORDER[(idx + 1) % GRAPHICS_PRESET_ORDER.length];
}
