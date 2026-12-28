// Lonceng angin kecil di tiang teras kos: hiasan 3D yang bergoyang pelan
// tertiup angin dan sesekali berbunyi "ting-ting" lembut. Hanya muncul setelah
// dibeli di Toko; ayunan memakai `elapsed` yang sudah ada dan timer bunyi
// memakai `dt` tanpa alokasi per frame. Geometri & material dibuat sekali.

import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';

export type WindChimeWeather = 'sunny' | 'rain' | 'cloudy';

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
  readonly tubes: THREE.InstancedMesh;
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

  const frame = new ColoredParts();
  const discY = -WIND_CHIME_HANGER_LENGTH - 0.011;
  const tubeTopY = discY - 0.011;
  frame.add(new THREE.CylinderGeometry(0.006, 0.006, WIND_CHIME_HANGER_LENGTH, 5, 1, true),
    0x855439, 0, -WIND_CHIME_HANGER_LENGTH / 2, 0);
  frame.add(new THREE.CylinderGeometry(0.073, 0.097, 0.029, 10), 0x985634, 0, discY, 0);
  frame.add(new THREE.CylinderGeometry(0.066, 0.078, 0.014, 10), 0x397660, 0, discY + 0.018, 0);
  // Tali tengah, pemukul kayu, dan pemberat daun di bawah pipa kuningan.
  frame.add(new THREE.CylinderGeometry(0.004, 0.004, 0.374, 4, 1, true), 0x815131, 0, tubeTopY - 0.187, 0);
  frame.add(new THREE.SphereGeometry(0.027, 6, 3), 0xcc8441, 0, tubeTopY - 0.12, 0);
  frame.add(new THREE.SphereGeometry(1, 6, 2).scale(0.036, 0.062, 0.013).rotateZ(0.28),
    0x3a8969, 0, tubeTopY - 0.412, 0);
  const wood = new THREE.Mesh(frame.finish(), new THREE.MeshStandardMaterial({ vertexColors: true }));
  wood.name = 'terrace-wind-chime-frame';
  group.add(wood);

  const tubeGeo = new THREE.CylinderGeometry(0.014, 0.014, 1, 6, 1, true);
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xffcb72, metalness: 0.46, roughness: 0.39 });
  const tubes = new THREE.InstancedMesh(tubeGeo, metalMat, WIND_CHIME_TUBE_COUNT);
  tubes.name = 'terrace-wind-chime-tubes';
  const transform = new THREE.Matrix4();
  for (let i = 0; i < tubes.count; i++) {
    const angle = i * Math.PI * 2 / tubes.count;
    const length = TUBE_LENGTHS[i % TUBE_LENGTHS.length];
    transform.makeScale(1, length, 1).setPosition(Math.cos(angle) * 0.065, tubeTopY - length / 2, Math.sin(angle) * 0.065);
    tubes.setMatrixAt(i, transform);
  }
  group.add(tubes);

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
