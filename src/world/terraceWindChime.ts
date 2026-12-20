// Lonceng angin kecil di tiang teras kos: hiasan 3D yang bergoyang pelan
// tertiup angin dan sesekali berbunyi "ting-ting" lembut. Hanya muncul setelah
// dibeli di Toko; ayunan memakai `elapsed` yang sudah ada dan timer bunyi
// memakai `dt` tanpa alokasi per frame. Geometri & material dibuat sekali.

import * as THREE from 'three';

export type WindChimeWeather = 'sunny' | 'rain' | 'snow';

/** Titik gantung di tengah balok teras (bawah balok y 3.01, tepat di tengah x 0) supaya terlihat jelas. */
export const WIND_CHIME_X = 0.0;
export const WIND_CHIME_Z = -1.25;
export const WIND_CHIME_PIVOT_Y = 3.01;
export const WIND_CHIME_HANGER_LENGTH = 0.14;
export const WIND_CHIME_TUBE_COUNT = 5;

/** Ayunan pelan 2 sumbu: sudut kecil (radian) dari sinus waktu yang ada. */
export const WIND_CHIME_SWING_AMP_Z = 0.055;
export const WIND_CHIME_SWING_SPEED_Z = 0.9;
export const WIND_CHIME_SWING_AMP_X = 0.032;
export const WIND_CHIME_SWING_SPEED_X = 0.67;

/** Rentang jeda antar bunyi "ting-ting" (detik) — sesekali saja. */
export const WIND_CHIME_MIN_GAP = 6;
export const WIND_CHIME_MAX_GAP = 14;
/** Saat hujan bunyinya lebih jarang (jeda dikali ini). */
export const WIND_CHIME_RAIN_GAP_MULT = 2.1;
/** Saat malam bunyinya lebih pelan dari siang. */
export const WIND_CHIME_NIGHT_VOLUME = 0.5;
/** Jam malam untuk bunyi lebih pelan (18.30–05.30). */
export const WIND_CHIME_NIGHT_START_HOUR = 18.5;
export const WIND_CHIME_NIGHT_END_HOUR = 5.5;

const TUBE_LENGTHS = [0.32, 0.26, 0.34, 0.24, 0.3] as const;

/** True saat jam malam (18.30–05.30) yang membuat bunyi lonceng lebih pelan. */
export function isWindChimeNightHour(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return h >= WIND_CHIME_NIGHT_START_HOUR || h < WIND_CHIME_NIGHT_END_HOUR;
}

/** Volume bunyi lonceng 0..1 dari jam yang sudah ada: lebih pelan saat malam. */
export function computeWindChimeVolume(hour: number): number {
  return isWindChimeNightHour(hour) ? WIND_CHIME_NIGHT_VOLUME : 1;
}

/** Jeda acak antar bunyi (detik): saat hujan lebih jarang. Murni, tanpa alokasi. */
export function rollWindChimeGap(
  weather: WindChimeWeather = 'sunny',
  random: () => number = Math.random
): number {
  const base = WIND_CHIME_MIN_GAP + random() * (WIND_CHIME_MAX_GAP - WIND_CHIME_MIN_GAP);
  return weather === 'rain' ? base * WIND_CHIME_RAIN_GAP_MULT : base;
}

/** Ayunan pelan kiri-kanan lonceng (radian) dari waktu yang sudah ada. */
export function computeWindChimeSwingZ(elapsed: number): number {
  return Math.sin(elapsed * WIND_CHIME_SWING_SPEED_Z) * WIND_CHIME_SWING_AMP_Z;
}

/** Ayunan pelan depan-belakang lonceng (radian) dari waktu yang sudah ada. */
export function computeWindChimeSwingX(elapsed: number): number {
  return Math.sin(elapsed * WIND_CHIME_SWING_SPEED_X + 1.3) * WIND_CHIME_SWING_AMP_X;
}

/**
 * Timer bunyi lonceng: hanya berbunyi "ting-ting" sesekali saat sudah dimiliki;
 * saat hujan lebih jarang & saat malam lebih pelan. `random` default-nya
 * Math.random (deterministik saat `?seed=` dipasang di main). Tanpa alokasi per frame.
 */
export class WindChimeTimer {
  /** Volume 0..1 bunyi pada update terakhir (0 = tidak berbunyi). */
  chimeVolume = 0;

  private ready = false;
  private nextChimeIn = 0;

  /** Hentikan timer (mis. saat lonceng belum dimiliki). */
  reset(): void {
    this.ready = false;
    this.nextChimeIn = 0;
    this.chimeVolume = 0;
  }

  update(
    dt: number,
    hour: number,
    weather: WindChimeWeather,
    owned: boolean,
    random: () => number = Math.random
  ): number {
    this.chimeVolume = 0;
    if (!owned) {
      if (this.ready) this.reset();
      return 0;
    }
    if (!this.ready) {
      this.ready = true;
      // Bunyi pertama baru muncul sesekali setelah jeda acak, bukan langsung.
      this.nextChimeIn = rollWindChimeGap(weather, random) * (0.35 + random() * 0.5);
    }
    if (dt <= 0) return 0;
    this.nextChimeIn -= dt;
    if (this.nextChimeIn > 0) return 0;
    this.nextChimeIn = rollWindChimeGap(weather, random);
    this.chimeVolume = computeWindChimeVolume(hour);
    return this.chimeVolume;
  }
}

export interface TerraceWindChimeRefs {
  readonly group: THREE.Group;
  readonly tubeMat: THREE.MeshStandardMaterial;
  readonly tubeGeo: THREE.CylinderGeometry;
  readonly tubes: readonly THREE.Mesh[];
}

/**
 * Bangun lonceng angin sekali: tali, cakram kayu, pipa logam (satu geometri &
 * satu material bersama), & pemukul kayu. Grup digantung di titik pivot balok
 * teras agar bisa bergoyang dari titik gantung; tersembunyi sampai dibeli.
 */
export function buildTerraceWindChime(parent: THREE.Object3D): TerraceWindChimeRefs {
  const group = new THREE.Group();
  group.name = 'kos-terrace-wind-chime';
  group.position.set(WIND_CHIME_X, WIND_CHIME_PIVOT_Y, WIND_CHIME_Z);
  group.visible = false;

  const stringMat = new THREE.MeshStandardMaterial({ color: 0x3a332c, roughness: 0.92 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.78 });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xc9d2dc,
    metalness: 0.85,
    roughness: 0.28,
  });

  // Tali penggantung dari balok teras ke cakram kayu.
  const hangerGeo = new THREE.CylinderGeometry(0.006, 0.006, WIND_CHIME_HANGER_LENGTH, 6);
  const hanger = new THREE.Mesh(hangerGeo, stringMat);
  hanger.name = 'terrace-wind-chime-hanger';
  hanger.position.y = -WIND_CHIME_HANGER_LENGTH / 2;
  group.add(hanger);

  const discY = -WIND_CHIME_HANGER_LENGTH - 0.011;
  const discGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.022, 12);
  const disc = new THREE.Mesh(discGeo, woodMat);
  disc.name = 'terrace-wind-chime-disc';
  disc.position.y = discY;
  group.add(disc);

  // Pipa logam: satu geometri satuan + satu material bersama, diskalakan per pipa.
  const tubeGeo = new THREE.CylinderGeometry(0.013, 0.013, 1, 8);
  const tubeTopY = discY - 0.011;
  const tubes: THREE.Mesh[] = [];
  for (let i = 0; i < WIND_CHIME_TUBE_COUNT; i++) {
    const angle = (i / WIND_CHIME_TUBE_COUNT) * Math.PI * 2;
    const len = TUBE_LENGTHS[i % TUBE_LENGTHS.length];
    const tube = new THREE.Mesh(tubeGeo, metalMat);
    tube.name = `terrace-wind-chime-tube-${i}`;
    tube.position.set(Math.cos(angle) * 0.065, tubeTopY - len / 2, Math.sin(angle) * 0.065);
    tube.scale.y = len;
    tube.castShadow = true;
    group.add(tube);
    tubes.push(tube);
  }

  // Pemukul kayu kecil di tengah agar lonceng terlihat nyata.
  const strikerStringGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.12, 6);
  const strikerString = new THREE.Mesh(strikerStringGeo, stringMat);
  strikerString.name = 'terrace-wind-chime-striker-string';
  strikerString.position.y = tubeTopY - 0.06;
  group.add(strikerString);
  const strikerGeo = new THREE.SphereGeometry(0.02, 8, 6);
  const striker = new THREE.Mesh(strikerGeo, woodMat);
  striker.name = 'terrace-wind-chime-striker';
  striker.position.y = tubeTopY - 0.12;
  group.add(striker);

  parent.add(group);
  return { group, tubeMat: metalMat, tubeGeo, tubes };
}

/**
 * Perbarui lonceng angin tiap frame: terlihat hanya jika sudah dimiliki dan
 * bergoyang pelan memakai `elapsed` yang sudah ada, tanpa alokasi.
 */
export function updateTerraceWindChime(
  refs: TerraceWindChimeRefs | null,
  elapsed: number,
  owned: boolean
): void {
  if (!refs) return;
  refs.group.visible = owned;
  if (!owned) return;
  refs.group.rotation.z = computeWindChimeSwingZ(elapsed);
  refs.group.rotation.x = computeWindChimeSwingX(elapsed);
}
