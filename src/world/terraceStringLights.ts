// Untaian lampu hias kecil di tepi atap teras kos: menyala hangat dan berkelip
// pelan saat malam (18.30–05.30), lebih redup saat hujan, dan padam siang hari.
// Geometri & material bohlam dibuat sekali lalu dibagikan ke semua bohlam;
// animasi kelip memakai waktu yang sudah ada (elapsed) tanpa alokasi per frame.

import * as THREE from 'three';

export type StringLightsWeather = 'sunny' | 'rain' | 'cloudy';

export const STRING_LIGHTS_ON_HOUR = 18.5;
export const STRING_LIGHTS_OFF_HOUR = 5.5;
/** Pengali kecerahan bohlam saat hujan (lebih redup). */
export const STRING_LIGHTS_RAIN_DIM = 0.55;
/** Kedipan pelan: kecerahan dasar + amplitudo sinus (0..1). */
export const STRING_LIGHTS_TWINKLE_BASE = 0.74;
export const STRING_LIGHTS_TWINKLE_AMP = 0.26;
export const STRING_LIGHTS_TWINKLE_SPEED = 1.8;

export const TERRACE_STRING_LIGHTS_X_MIN = -6.5;
export const TERRACE_STRING_LIGHTS_X_MAX = 6.5;
export const TERRACE_STRING_LIGHTS_Y = 2.98;
export const TERRACE_STRING_LIGHTS_Z = -0.47;
export const TERRACE_STRING_LIGHTS_SAGS = 5;
export const TERRACE_STRING_LIGHTS_SAG_DEPTH = 0.16;
export const TERRACE_STRING_LIGHTS_BULB_COUNT = 21;
const WIRE_SEGMENTS = 65;

export interface TerraceStringLightsRefs {
  readonly group: THREE.Group;
  readonly bulbMat: THREE.MeshBasicMaterial;
  readonly bulbs: THREE.InstancedMesh;
  readonly wire: THREE.Line;
  /** Warna hangat & warna padam (scratch, diisi sekali saat dibuat). */
  readonly warmColor: THREE.Color;
  readonly offColor: THREE.Color;
  /** Buffer warna instance untuk kelip per bohlam (tanpa alokasi per frame). */
  readonly colorArr: Float32Array | null;
  readonly colorAttr: THREE.InstancedBufferAttribute | null;
  /** Status terakhir agar siang hari tidak menulis ulang buffer tiap frame. */
  lastLit: boolean;
}

function smoothLights(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

/** True saat jam malam untaian lampu menyala (18.30–05.30). */
export function isTerraceStringLightsHour(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return h >= STRING_LIGHTS_ON_HOUR || h < STRING_LIGHTS_OFF_HOUR;
}

/**
 * Kecerahan untaian 0..1 dari jam & cuaca yang sudah ada: padam siang hari,
 * menyala penuh saat malam, lebih redup saat hujan, dengan transisi halus
 * 18.30–19.00 dan 05.00–05.30. Murni, tanpa alokasi.
 */
export function computeTerraceStringLightsLevel(
  hour: number,
  weather: StringLightsWeather = 'sunny'
): number {
  const h = ((hour % 24) + 24) % 24;
  let level = 0;
  if (h >= 19 || h < 5) level = 1;
  else if (h >= STRING_LIGHTS_ON_HOUR) level = smoothLights((h - STRING_LIGHTS_ON_HOUR) / 0.5);
  else if (h >= 5 && h < STRING_LIGHTS_OFF_HOUR) level = 1 - smoothLights((h - 5) / 0.5);
  if (level <= 0) return 0;
  if (weather === 'rain') level *= STRING_LIGHTS_RAIN_DIM;
  return level;
}

/** Kecerahan satu bohlam pada waktu & indeks tertentu (kedipan sinus pelan 0..1). */
export function computeBulbTwinkle(elapsed: number, index: number): number {
  return (
    STRING_LIGHTS_TWINKLE_BASE +
    STRING_LIGHTS_TWINKLE_AMP * Math.sin(elapsed * STRING_LIGHTS_TWINKLE_SPEED + index * 1.37)
  );
}

/** Tinggi kawat/bohlam pada posisi x — menggantung lembut dalam 5 lengkungan. */
export function terraceStringLightsYAt(x: number): number {
  const span = TERRACE_STRING_LIGHTS_X_MAX - TERRACE_STRING_LIGHTS_X_MIN;
  const t = ((x - TERRACE_STRING_LIGHTS_X_MIN) / span) * TERRACE_STRING_LIGHTS_SAGS;
  const local = t - Math.floor(t);
  return TERRACE_STRING_LIGHTS_Y - Math.sin(local * Math.PI) * TERRACE_STRING_LIGHTS_SAG_DEPTH;
}

/** Bangun untaian lampu sekali; geometri & material bohlam dibagikan ke semua bohlam. */
export function buildTerraceStringLights(roofGroup: THREE.Group): TerraceStringLightsRefs {
  const group = new THREE.Group();
  group.name = 'kos-terrace-string-lights';
  // Tersembunyi sampai dibeli di Toko (dekor lampu_hias).
  group.visible = false;

  // Kawat tipis yang menggantung lembut di tepi atap teras.
  const wirePts = new Float32Array((WIRE_SEGMENTS + 1) * 3);
  for (let i = 0; i <= WIRE_SEGMENTS; i++) {
    const x =
      TERRACE_STRING_LIGHTS_X_MIN +
      ((TERRACE_STRING_LIGHTS_X_MAX - TERRACE_STRING_LIGHTS_X_MIN) * i) / WIRE_SEGMENTS;
    wirePts[i * 3] = x;
    wirePts[i * 3 + 1] = terraceStringLightsYAt(x);
    wirePts[i * 3 + 2] = TERRACE_STRING_LIGHTS_Z;
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.BufferAttribute(wirePts, 3));
  const wireMat = new THREE.LineBasicMaterial({ color: 0x4b3a2a });
  const wire = new THREE.Line(wireGeo, wireMat);
  wire.name = 'terrace-string-lights-wire';
  group.add(wire);

  // Satu geometri & satu material bohlam untuk seluruh untaian.
  const bulbGeo = new THREE.SphereGeometry(0.055, 8, 6);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false });
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, TERRACE_STRING_LIGHTS_BULB_COUNT);
  bulbs.name = 'terrace-string-lights-bulbs';
  bulbs.instanceMatrix.setUsage(THREE.StaticDrawUsage);

  const warmColor = new THREE.Color(0xffc46b);
  const offColor = new THREE.Color(0x6f5b3a);
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  for (let i = 0; i < TERRACE_STRING_LIGHTS_BULB_COUNT; i++) {
    const x =
      TERRACE_STRING_LIGHTS_X_MIN +
      ((TERRACE_STRING_LIGHTS_X_MAX - TERRACE_STRING_LIGHTS_X_MIN) * i) /
        (TERRACE_STRING_LIGHTS_BULB_COUNT - 1);
    dummy.position.set(x, terraceStringLightsYAt(x) - 0.055, TERRACE_STRING_LIGHTS_Z);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
    tmpColor.copy(offColor);
    bulbs.setColorAt(i, tmpColor);
  }
  bulbs.instanceMatrix.needsUpdate = true;
  const colorAttr = bulbs.instanceColor;
  if (colorAttr) colorAttr.needsUpdate = true;
  group.add(bulbs);
  roofGroup.add(group);

  return {
    group,
    bulbMat,
    bulbs,
    wire,
    warmColor,
    offColor,
    colorArr: colorAttr ? (colorAttr.array as Float32Array) : null,
    colorAttr,
    lastLit: false,
  };
}

/**
 * Perbarui nyala & kedipan untaian lampu tiap frame: memakai `elapsed` yang
 * sudah ada, tanpa alokasi. Saat siang (padam) buffer hanya ditulis sekali.
 */
export function updateTerraceStringLights(
  refs: TerraceStringLightsRefs | null,
  elapsed: number,
  hour: number,
  weather: StringLightsWeather = 'sunny'
): void {
  if (!refs) return;
  const level = computeTerraceStringLightsLevel(hour, weather);
  if (level <= 0) {
    if (!refs.lastLit) return;
    refs.lastLit = false;
    const arr = refs.colorArr;
    if (!arr) return;
    const off = refs.offColor;
    for (let i = 0; i < TERRACE_STRING_LIGHTS_BULB_COUNT; i++) {
      const k = i * 3;
      arr[k] = off.r;
      arr[k + 1] = off.g;
      arr[k + 2] = off.b;
    }
    if (refs.colorAttr) refs.colorAttr.needsUpdate = true;
    return;
  }
  refs.lastLit = true;
  const arr = refs.colorArr;
  if (!arr) return;
  const warm = refs.warmColor;
  const off = refs.offColor;
  for (let i = 0; i < TERRACE_STRING_LIGHTS_BULB_COUNT; i++) {
    const b = level * computeBulbTwinkle(elapsed, i);
    const k = i * 3;
    arr[k] = off.r + (warm.r - off.r) * b;
    arr[k + 1] = off.g + (warm.g - off.g) * b;
    arr[k + 2] = off.b + (warm.b - off.b) * b;
  }
  if (refs.colorAttr) refs.colorAttr.needsUpdate = true;
}
