// Jam dinding di dinding teras kos: menampilkan jam in-game (0–24) dengan jarum
// jam & menit yang mengikuti state.timeOfDay. Dial 24 jam digambar sekali ke
// tekstur kanvas; jarum hanya diputar ulang saat menit in-game berubah, jadi
// tidak ada kerja maupun alokasi per frame. Saat menit in-game berganti, jam
// juga memberi detak "tik-tok" lembut bila sudah dibeli, pemain sedang dekat
// jam (±6 m), dan tidak sedang hujan deras.

import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';

/** Posisi jam di dinding depan teras (di antara pintu Kamar 102 & sekat kamar). */
export const WALL_CLOCK_X = -1.2;
export const WALL_CLOCK_Y = 1.95;
export const WALL_CLOCK_Z = -3.36;
/** Jari-jari casing jam (meter) & tebal casing. */
export const WALL_CLOCK_RADIUS = 0.21;
export const WALL_CLOCK_DEPTH = 0.05;
/** Satu putaran jarum jam = 24 jam in-game; dial diberi angka 0–23. */
export const WALL_CLOCK_HOUR_MARKS = 24;
export const WALL_CLOCK_FACE_SIZE = 256;

export type WallClockTickWeather = 'sunny' | 'rain' | 'cloudy';

/** Jarak maksimum pemain (meter) agar detak jam terdengar dari teras. */
export const WALL_CLOCK_TICK_RANGE = 6;
/** Saat malam detak jam lebih pelan (0..1). */
export const WALL_CLOCK_TICK_NIGHT_VOLUME = 0.45;
/** Jam malam untuk detak lebih pelan (18.30–05.30, sama dengan hiasan teras lain). */
export const WALL_CLOCK_TICK_NIGHT_START_HOUR = 18.5;
export const WALL_CLOCK_TICK_NIGHT_END_HOUR = 5.5;

export interface TerraceWallClockRefs {
  readonly group: THREE.Group;
  /** Tekstur dial (null bila canvas tidak tersedia, mis. saat unit test). */
  readonly faceTexture: THREE.CanvasTexture | null;
  readonly hourHand: THREE.Mesh;
  readonly minuteHand: THREE.Mesh;
  readonly handMat: THREE.Material;
  /** Menit in-game terakhir yang sudah dipakai memutar jarum (-1 = belum pernah). */
  lastMinute: number;
}

/** Jam in-game dinormalkan ke 0..24 (aman untuk nilai negatif / lewat 24). */
export function normalizeClockHour(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  return h;
}

/** Menit in-game 0..1439 — dipakai sebagai pemicu "menit berubah". */
export function wallClockMinuteOfDay(hour: number): number {
  const minute = Math.round(normalizeClockHour(hour) * 60);
  return minute >= 24 * 60 ? 0 : minute;
}

/** Sudut jarum jam (radian, searah jarum jam dari angka 0 di atas) — satu putaran per 24 jam. */
export function wallClockHourAngle(hour: number): number {
  return (wallClockMinuteOfDay(hour) / (24 * 60)) * Math.PI * 2;
}

/** Sudut jarum menit (radian, searah jarum jam dari angka 0 di atas). */
export function wallClockMinuteAngle(hour: number): number {
  return ((wallClockMinuteOfDay(hour) % 60) / 60) * Math.PI * 2;
}

/** True saat jam malam (18.30–05.30) yang membuat detak jam lebih pelan. */
export function isWallClockTickNightHour(hour: number): boolean {
  const h = normalizeClockHour(hour);
  return h >= WALL_CLOCK_TICK_NIGHT_START_HOUR || h < WALL_CLOCK_TICK_NIGHT_END_HOUR;
}

/** Volume detak jam 0..1: lebih pelan saat malam. */
export function computeWallClockTickVolume(hour: number): number {
  return isWallClockTickNightHour(hour) ? WALL_CLOCK_TICK_NIGHT_VOLUME : 1;
}

/** True bila pemain berada dalam jarak dengar detak jam (horizontal, ±6 m). */
export function isPlayerNearTerraceWallClock(
  playerX: number,
  playerZ: number,
  range = WALL_CLOCK_TICK_RANGE
): boolean {
  if (!Number.isFinite(playerX) || !Number.isFinite(playerZ)) return false;
  const dx = playerX - WALL_CLOCK_X;
  const dz = playerZ - WALL_CLOCK_Z;
  return dx * dx + dz * dz <= range * range;
}

/**
 * Volume detak jam 0..1 saat menit in-game berganti; 0 = tidak berbunyi.
 * Berhenti saat hujan deras atau pemain menjauh dari jam, dan lebih pelan saat malam.
 */
export function computeWallClockTickSoundVolume(
  hour: number,
  weather: WallClockTickWeather = 'sunny',
  playerX = Number.NaN,
  playerZ = Number.NaN
): number {
  if (weather === 'rain') return 0;
  if (!isPlayerNearTerraceWallClock(playerX, playerZ)) return 0;
  return computeWallClockTickVolume(hour);
}

function drawClockFace(ctx: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  const outer = size * 0.48;

  ctx.fillStyle = '#356353';
  ctx.fillRect(0, 0, size, size);
  const faceGrad = ctx.createRadialGradient(c, c - size * 0.12, size * 0.05, c, c, outer);
  faceGrad.addColorStop(0, '#fff9dd');
  faceGrad.addColorStop(1, '#fae1b2');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.arc(c, c, outer, 0, Math.PI * 2);
  ctx.fill();

  // Cincin tipis di tepi dial.
  ctx.strokeStyle = '#b07537';
  ctx.lineWidth = size * 0.008;
  ctx.beginPath();
  ctx.arc(c, c, outer * 0.94, 0, Math.PI * 2);
  ctx.stroke();

  // Tanda jam: tebal tiap 6 jam, tipis tiap jam.
  for (let i = 0; i < WALL_CLOCK_HOUR_MARKS; i++) {
    const a = (i / WALL_CLOCK_HOUR_MARKS) * Math.PI * 2;
    const sin = Math.sin(a);
    const cos = Math.cos(a);
    const major = i % 6 === 0;
    const r1 = outer * (major ? 0.8 : 0.86);
    const r2 = outer * 0.92;
    ctx.strokeStyle = major ? '#3f2a17' : '#8a6b4a';
    ctx.lineWidth = major ? size * 0.015 : size * 0.007;
    ctx.beginPath();
    ctx.moveTo(c + sin * r1, c - cos * r1);
    ctx.lineTo(c + sin * r2, c - cos * r2);
    ctx.stroke();
  }

  // Angka 0–23 (jam in-game 0–24): 0 di atas, 12 di bawah, searah jarum jam.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < WALL_CLOCK_HOUR_MARKS; i++) {
    const a = (i / WALL_CLOCK_HOUR_MARKS) * Math.PI * 2;
    const rr = outer * 0.68;
    const x = c + Math.sin(a) * rr;
    const y = c - Math.cos(a) * rr;
    const major = i % 6 === 0;
    ctx.fillStyle = major ? '#173f35' : '#503729';
    ctx.font = `${major ? 'bold ' : ''}${Math.round(size * (major ? 0.078 : 0.056))}px sans-serif`;
    ctx.fillText(String(i), x, y);
  }

  // Penanda siang & malam tetap terbaca ketika jarum pendek lewat.
  const sunY = c + outer * 0.39;
  ctx.fillStyle = '#d7792a';
  ctx.beginPath();
  ctx.arc(c, sunY, size * 0.033, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    ctx.fillRect(c + Math.sin(a) * size * 0.048 - 1, sunY + Math.cos(a) * size * 0.048 - 1, 2, 2);
  }
  ctx.fillStyle = '#305d54';
  ctx.beginPath();
  ctx.arc(c, c - outer * 0.39, size * 0.037, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff5d9';
  ctx.beginPath();
  ctx.arc(c + size * 0.015, c - outer * 0.41, size * 0.031, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Bangun jam dinding sekali: casing kayu, bezel kuningan, dial bertekstur
 * (digambar sekali), lalu dua jarum yang berbagi satu material. Tersembunyi
 * sampai dibeli di Toko Online.
 */
export function buildTerraceWallClock(parent: THREE.Object3D): TerraceWallClockRefs {
  const group = new THREE.Group();
  group.name = 'kos-terrace-wall-clock';
  group.position.set(WALL_CLOCK_X, WALL_CLOCK_Y, WALL_CLOCK_Z);
  group.visible = false;

  const frame = new ColoredParts();
  const radius = WALL_CLOCK_RADIUS;
  const front = WALL_CLOCK_DEPTH / 2;
  frame.add(new THREE.CylinderGeometry(radius, radius * 0.97, WALL_CLOCK_DEPTH, 24, 1, true)
    .rotateX(Math.PI / 2), 0x98572f, 0, 0, 0);
  frame.add(new THREE.RingGeometry(radius * 0.895, radius, 24), 0x2f6451, 0, 0, front);
  frame.add(new THREE.RingGeometry(radius * 0.9, radius * 0.935, 24), 0xf1ba63, 0, 0, front + 0.001);
  frame.add(new THREE.SphereGeometry(0.016, 8, 3), 0xda953b, 0, 0, front + 0.022);
  const casing = new THREE.Mesh(frame.finish(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 }));
  casing.name = 'terrace-wall-clock-casing';
  group.add(casing);

  let faceTexture: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = WALL_CLOCK_FACE_SIZE;
    canvas.height = WALL_CLOCK_FACE_SIZE;
    const ctx = canvas.getContext('2d');
    if (ctx) drawClockFace(ctx, WALL_CLOCK_FACE_SIZE);
    faceTexture = new THREE.CanvasTexture(canvas);
    faceTexture.colorSpace = THREE.SRGBColorSpace;
  }

  // Dial memakai peta tekstur yang sama sebagai emissiveMap supaya jam tetap
  // terbaca samar di malam hari tanpa lampu tambahan.
  const faceMat = faceTexture
    ? new THREE.MeshStandardMaterial({
        map: faceTexture,
        emissive: 0xffffff,
        emissiveMap: faceTexture,
        emissiveIntensity: 0.18,
        roughness: 0.86,
        metalness: 0,
      })
    : new THREE.MeshStandardMaterial({ color: 0xf3e6cd, roughness: 0.86, metalness: 0 });

  const face = new THREE.Mesh(new THREE.CircleGeometry(WALL_CLOCK_RADIUS * 0.9, 24), faceMat);
  face.name = 'terrace-wall-clock-face';
  face.position.z = WALL_CLOCK_DEPTH / 2 + 0.002;
  group.add(face);

  // Dua jarum berbagi satu material gelap; geometri dibuat sekali masing-masing
  // dan digeser agar berputar dari titik tengah dial.
  const handMat = new THREE.MeshStandardMaterial({ color: 0x213932, roughness: 0.5, metalness: 0.2 });
  const hourGeo = new THREE.BoxGeometry(0.027, WALL_CLOCK_RADIUS * 0.5, 0.008);
  hourGeo.translate(0, WALL_CLOCK_RADIUS * 0.25, 0);
  const hourHand = new THREE.Mesh(hourGeo, handMat);
  hourHand.name = 'terrace-wall-clock-hour-hand';
  hourHand.position.z = WALL_CLOCK_DEPTH / 2 + 0.009;
  group.add(hourHand);

  const minuteGeo = new THREE.BoxGeometry(0.017, WALL_CLOCK_RADIUS * 0.72, 0.008);
  minuteGeo.translate(0, WALL_CLOCK_RADIUS * 0.36, 0);
  const minuteHand = new THREE.Mesh(minuteGeo, handMat);
  minuteHand.name = 'terrace-wall-clock-minute-hand';
  minuteHand.position.z = WALL_CLOCK_DEPTH / 2 + 0.016;
  group.add(minuteHand);

  parent.add(group);
  return { group, faceTexture, hourHand, minuteHand, handMat, lastMinute: -1 };
}

/**
 * Perbarui jam dinding dari `state.timeOfDay`. Jam hanya terlihat setelah
 * dibeli, dan jarumnya hanya diputar saat menit in-game berubah (tanpa
 * alokasi per frame). Mengembalikan volume 0..1 bila detak "tik-tok" perlu
 * dibunyikan pada menit in-game yang baru berganti (0 = tidak berbunyi):
 * hanya saat sudah dibeli, pemain dekat jam (±6 m), & tidak hujan deras.
 */
export function updateTerraceWallClock(
  refs: TerraceWallClockRefs | null,
  hour: number,
  owned = true,
  playerX = Number.NaN,
  playerZ = Number.NaN,
  weather: WallClockTickWeather = 'sunny'
): number {
  if (!refs) return 0;
  refs.group.visible = owned;
  if (!owned) return 0;
  const minute = wallClockMinuteOfDay(hour);
  if (minute === refs.lastMinute) return 0;
  const alreadySynced = refs.lastMinute !== -1;
  refs.lastMinute = minute;
  // Sumbu +Z jam menghadap pemain, jadi putaran searah jarum jam = sudut negatif.
  refs.hourHand.rotation.z = -wallClockHourAngle(hour);
  refs.minuteHand.rotation.z = -wallClockMinuteAngle(hour);
  // Sinkronisasi pertama (baru dibeli/dimuat) hanya memutar jarum, belum berdetak.
  if (!alreadySynced) return 0;
  return computeWallClockTickSoundVolume(hour, weather, playerX, playerZ);
}
