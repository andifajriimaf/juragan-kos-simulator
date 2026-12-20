// Jam dinding di dinding teras kos: menampilkan jam in-game (0–24) dengan jarum
// jam & menit yang mengikuti state.timeOfDay. Dial 24 jam digambar sekali ke
// tekstur kanvas; jarum hanya diputar ulang saat menit in-game berubah, jadi
// tidak ada kerja maupun alokasi per frame.

import * as THREE from 'three';

/** Posisi jam di dinding depan teras (di antara pintu Kamar 102 & sekat kamar). */
export const WALL_CLOCK_X = -1.2;
export const WALL_CLOCK_Y = 1.95;
export const WALL_CLOCK_Z = -3.36;
/** Jari-jari casing jam (meter) & tebal casing. */
export const WALL_CLOCK_RADIUS = 0.21;
export const WALL_CLOCK_DEPTH = 0.05;
/** Satu putaran jarum jam = 24 jam in-game; dial diberi angka 0–23. */
export const WALL_CLOCK_HOUR_MARKS = 24;
export const WALL_CLOCK_FACE_SIZE = 512;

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

function drawClockFace(ctx: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  const outer = size * 0.48;

  ctx.clearRect(0, 0, size, size);
  const faceGrad = ctx.createRadialGradient(c, c - size * 0.12, size * 0.05, c, c, outer);
  faceGrad.addColorStop(0, '#fffdf7');
  faceGrad.addColorStop(1, '#ecdcbe');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.arc(c, c, outer, 0, Math.PI * 2);
  ctx.fill();

  // Cincin tipis di tepi dial.
  ctx.strokeStyle = '#c2a271';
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
    ctx.fillStyle = major ? '#2f1d10' : '#5b4331';
    ctx.font = `${major ? 'bold ' : ''}${Math.round(size * (major ? 0.078 : 0.056))}px sans-serif`;
    ctx.fillText(String(i), x, y);
  }

  // Sentuhan kecil: garis matahari di angka 12 (siang) & bulan di angka 0 (malam).
  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.arc(c, c + outer * 0.46, size * 0.014, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.arc(c, c - outer * 0.46, size * 0.012, 0, Math.PI * 2);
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

  const caseMat = new THREE.MeshStandardMaterial({ color: 0x4a2c17, roughness: 0.72, metalness: 0.05 });
  const caseGeo = new THREE.CylinderGeometry(
    WALL_CLOCK_RADIUS,
    WALL_CLOCK_RADIUS * 0.97,
    WALL_CLOCK_DEPTH,
    28
  );
  const casing = new THREE.Mesh(caseGeo, caseMat);
  casing.name = 'terrace-wall-clock-casing';
  casing.rotation.x = Math.PI / 2;
  casing.castShadow = true;
  group.add(casing);

  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0xc9a227,
    roughness: 0.32,
    metalness: 0.85,
  });
  const bezel = new THREE.Mesh(
    new THREE.TorusGeometry(WALL_CLOCK_RADIUS * 0.95, 0.013, 8, 30),
    bezelMat
  );
  bezel.name = 'terrace-wall-clock-bezel';
  bezel.position.z = WALL_CLOCK_DEPTH / 2 - 0.004;
  group.add(bezel);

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

  const face = new THREE.Mesh(new THREE.CircleGeometry(WALL_CLOCK_RADIUS * 0.9, 32), faceMat);
  face.name = 'terrace-wall-clock-face';
  face.position.z = WALL_CLOCK_DEPTH / 2 + 0.002;
  group.add(face);

  // Dua jarum berbagi satu material gelap; geometri dibuat sekali masing-masing
  // dan digeser agar berputar dari titik tengah dial.
  const handMat = new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 0.5, metalness: 0.2 });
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

  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), bezelMat);
  cap.name = 'terrace-wall-clock-cap';
  cap.position.z = WALL_CLOCK_DEPTH / 2 + 0.022;
  group.add(cap);

  parent.add(group);
  return { group, faceTexture, hourHand, minuteHand, handMat, lastMinute: -1 };
}

/**
 * Perbarui jam dinding dari `state.timeOfDay`. Jam hanya terlihat setelah
 * dibeli, dan jarumnya hanya diputar saat menit in-game berubah (tanpa
 * alokasi per frame).
 */
export function updateTerraceWallClock(
  refs: TerraceWallClockRefs | null,
  hour: number,
  owned = true
): void {
  if (!refs) return;
  refs.group.visible = owned;
  if (!owned) return;
  const minute = wallClockMinuteOfDay(hour);
  if (minute === refs.lastMinute) return;
  refs.lastMinute = minute;
  // Sumbu +Z jam menghadap pemain, jadi putaran searah jarum jam = sudut negatif.
  refs.hourHand.rotation.z = -wallClockHourAngle(hour);
  refs.minuteHand.rotation.z = -wallClockMinuteAngle(hour);
}
