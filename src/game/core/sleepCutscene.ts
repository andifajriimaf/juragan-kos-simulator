// Timeline & pose animasi tidur Juragan di kasur Rumah Juragan. Murni tanpa
// DOM/Three.js supaya bisa diuji unit test, & hasilnya ditulis in-place agar
// render loop tidak mengalokasikan objek baru tiap frame.

import {
  OWNER_ROOM_BED_LOCAL,
  OWNER_ROOM_ORIGIN_X,
  OWNER_ROOM_ORIGIN_Z,
} from './ownerRoom.ts';

/** Lama Juragan melompat naik ke kasur & berbaring (detik). */
export const SLEEP_CLIMB_SEC = 0.9;
/** Lama Juragan tidur berbaring sebelum layar menggelap & ganti hari (detik). */
export const SLEEP_LIE_SEC = 3.2;
/** Total animasi tidur sebelum ganti hari (detik). */
export const SLEEP_TOTAL_SEC = SLEEP_CLIMB_SEC + SLEEP_LIE_SEC;
/** Satu siklus napas saat tidur (detik) — dipakai badan & selimut agar seirama. */
export const SLEEP_BREATH_PERIOD_SEC = 1.6;
/** Naik-turun badan mengikuti napas saat berbaring (meter). */
export const SLEEP_BREATH_RISE = 0.014;
/** Puncak lompatan kecil saat naik ke kasur (meter). */
export const SLEEP_HOP_HEIGHT = 0.45;
/** Bagian awal fase naik (0..1) saat badan mulai rebah ke kasur. */
export const SLEEP_LIE_START = 0.42;
/** Bagian awal fase naik (0..1) saat badan selesai berputar menghadap langit. */
export const SLEEP_TURN_END = 0.38;

/**
 * Posisi dunia saat Juragan berbaring di kasur Rumah Juragan. Titik origin
 * `playerRoot` ada di telapak kaki, jadi posisinya digeser 0,76 m ke ujung kaki
 * kasur supaya kepala (1,52 m dari kaki) mendarat tepat di bantal.
 */
export const OWNER_BED_SLEEP_POSE = {
  x: OWNER_ROOM_ORIGIN_X + OWNER_ROOM_BED_LOCAL.x,
  y: 0.78,
  z: OWNER_ROOM_ORIGIN_Z + OWNER_ROOM_BED_LOCAL.z + 0.76,
  /** Rotasi X playerRoot saat telentang (0 = berdiri tegak). */
  lieAngle: -Math.PI / 2,
} as const;

/** Pose Juragan pada satu frame animasi tidur (diisi in-place, tanpa alokasi). */
export interface SleepCutscenePose {
  x: number;
  y: number;
  z: number;
  /** Hadap badan (rotation.y pemain); 0 = telentang menghadap langit. */
  yaw: number;
  /** Rotasi X pemain (0 = berdiri, -π/2 = berbaring telentang). */
  lieAngle: number;
  /** 0 = masih berdiri, 1 = sudah berbaring penuh (dipakai efek selimut & Zzz). */
  lieBlend: number;
  /** Getaran napas -1..1 saat berbaring (selimut ikut naik-turun). */
  breath: number;
  /** 0..1 progres keseluruhan animasi tidur. */
  progress: number;
  /** True setelah animasi selesai (siap layar menggelap & ganti hari). */
  done: boolean;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smooth01(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(from: number, to: number, t: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return from + diff * t;
}

/**
 * Hitung pose Juragan pada detik ke-`elapsedSec` sejak tombol Tidur ditekan:
 * melompat naik ke kasur sambil berputar, lalu rebah telentang & bernapas.
 */
export function writeSleepCutscenePose(
  out: SleepCutscenePose,
  elapsedSec: number,
  startX: number,
  startY: number,
  startZ: number,
  startYaw: number
): void {
  const t = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const climb = clamp01(t / SLEEP_CLIMB_SEC);
  const eased = smooth01(climb);
  const lieBlend = smooth01((climb - SLEEP_LIE_START) / (1 - SLEEP_LIE_START));
  const lieTime = t - SLEEP_CLIMB_SEC;
  const breathWave =
    lieTime > 0 ? Math.sin((lieTime / SLEEP_BREATH_PERIOD_SEC) * Math.PI * 2) * lieBlend : 0;

  out.x = lerp(startX, OWNER_BED_SLEEP_POSE.x, eased);
  out.z = lerp(startZ, OWNER_BED_SLEEP_POSE.z, eased);
  out.y =
    lerp(startY, OWNER_BED_SLEEP_POSE.y, eased) +
    Math.sin(climb * Math.PI) * SLEEP_HOP_HEIGHT +
    breathWave * SLEEP_BREATH_RISE;
  out.yaw = lerpAngle(startYaw, 0, clamp01(climb / SLEEP_TURN_END));
  out.lieAngle = lieBlend > 0 ? OWNER_BED_SLEEP_POSE.lieAngle * lieBlend : 0;
  out.lieBlend = lieBlend;
  out.breath = breathWave;
  out.progress = t >= SLEEP_TOTAL_SEC ? 1 : t / SLEEP_TOTAL_SEC;
  out.done = t >= SLEEP_TOTAL_SEC;
}
