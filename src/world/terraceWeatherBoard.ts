// Papan prakiraan cuaca kecil di dinding teras kos, tepat di samping jam
// dinding: menampilkan 3 jam perkiraan cuaca terdekat dari siklus musim &
// cuaca yang sudah ada (`buildWeatherForecast`) beserta jam matahari
// terbit/terbenam. Seluruh isi papan (header, 3 baris perkiraan, & baris
// terbit/terbenam) digambar ke satu tekstur kanvas bersama; gambar hanya
// diperbarui saat jam in-game (blok jam) atau hari berubah, jadi tidak ada
// kerja maupun alokasi per frame saat jam masih sama.

import * as THREE from 'three';
import type { WeatherId } from '../game/core/seasons.ts';
import { formatClock } from '../data/data.ts';
import {
  buildWeatherForecast,
  WEATHER_SUNRISE_HOUR,
  WEATHER_SUNSET_HOUR,
} from '../game/core/weatherApp.ts';
import { WALL_CLOCK_RADIUS, WALL_CLOCK_X, WALL_CLOCK_Y, WALL_CLOCK_Z } from './terraceWallClock.ts';

/** Ukuran papan (meter) — kecil & ringkas di samping jam dinding. */
export const WEATHER_BOARD_WIDTH = 0.44;
export const WEATHER_BOARD_HEIGHT = 0.4;
/** Jarak celah antara papan & tepi jam dinding (meter). */
export const WEATHER_BOARD_GAP = 0.09;
/** Posisi papan di dinding teras, di kiri jam dinding (tidak menutupi jam atau sekat kamar). */
export const WEATHER_BOARD_Y = WALL_CLOCK_Y;
export const WEATHER_BOARD_Z = WALL_CLOCK_Z;
export const WEATHER_BOARD_X = WALL_CLOCK_X - WALL_CLOCK_RADIUS - WEATHER_BOARD_GAP - WEATHER_BOARD_WIDTH / 2;
/** Jumlah jam perkiraan yang tampil di papan. */
export const WEATHER_BOARD_HOURS = 3;
/** Ukuran kanvas tekstur bersama papan. */
export const WEATHER_BOARD_CANVAS_W = 360;
export const WEATHER_BOARD_CANVAS_H = 320;

export interface TerraceWeatherBoardRefs {
  readonly group: THREE.Group;
  readonly canvas: HTMLCanvasElement | null;
  readonly texture: THREE.CanvasTexture | null;
  /** Hari terakhir yang sudah digambar (-1 = belum pernah). */
  lastDay: number;
  /** Jam in-game terakhir (0..23) yang sudah digambar (-1 = belum pernah). */
  lastHour: number;
  lastWeather?: WeatherId;
  lastExtremeRain?: boolean;
}

function drawWeatherBoard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  day: number,
  hour: number,
  currentWeather?: WeatherId,
  extremeRain = false
): void {
  const forecast = buildWeatherForecast(day, hour, WEATHER_BOARD_HOURS, currentWeather, extremeRain);

  ctx.clearRect(0, 0, w, h);
  // Kertas papan biru langit lembut + bingkai tipis.
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  // Header biru langit.
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, w, 56);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f0f9ff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('PRAKIRAAN CUACA', w / 2, 29);

  // 3 jam perkiraan cuaca terdekat: ikon + jam (mis. hujan + 15.00) + label.
  const rowTop = 64;
  const rowH = 50;
  const rowGap = 6;
  for (let i = 0; i < forecast.length; i++) {
    const f = forecast[i];
    const y = rowTop + i * (rowH + rowGap);
    ctx.fillStyle = f.weather === 'rain' ? '#bae6fd' : f.weather === 'cloudy' ? '#cbd5e1' : '#f0f9ff';
    ctx.fillRect(14, y, w - 28, rowH);
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, y, w - 28, rowH);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = '30px sans-serif';
    ctx.fillText(f.icon, 26, y + rowH / 2);
    ctx.fillStyle = '#0c4a6e';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(formatClock(f.hour), 92, y + rowH / 2 + 1);
    ctx.fillStyle = '#0369a1';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText(f.label, 216, y + rowH / 2 + 1);
  }

  // Jam matahari terbit & terbenam mengikuti siklus pagi/malam yang sudah ada.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#075985';
  ctx.font = 'bold 23px sans-serif';
  ctx.fillText(`🌅 Terbit ${formatClock(WEATHER_SUNRISE_HOUR)}`, w / 2, 252);
  ctx.fillText(`🌇 Terbenam ${formatClock(WEATHER_SUNSET_HOUR)}`, w / 2, 290);
}

/**
 * Bangun papan prakiraan cuaca sekali: alas & bingkai kayu, lalu satu bidang
 * wajah bertekstur kanvas (satu tekstur untuk seluruh isi papan).
 */
export function buildTerraceWeatherBoard(parent: THREE.Object3D): TerraceWeatherBoardRefs {
  const group = new THREE.Group();
  group.name = 'kos-terrace-weather-board';
  group.position.set(WEATHER_BOARD_X, WEATHER_BOARD_Y, WEATHER_BOARD_Z);

  const backMat = new THREE.MeshStandardMaterial({ color: 0x5b3a1c, roughness: 0.82 });
  const back = new THREE.Mesh(
    new THREE.BoxGeometry(WEATHER_BOARD_WIDTH, WEATHER_BOARD_HEIGHT, 0.03),
    backMat
  );
  back.name = 'terrace-weather-board-backing';
  back.castShadow = true;
  group.add(back);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x8a5528, roughness: 0.74 });
  const frameHGeo = new THREE.BoxGeometry(WEATHER_BOARD_WIDTH + 0.04, 0.035, 0.045);
  const frameVGeo = new THREE.BoxGeometry(0.035, WEATHER_BOARD_HEIGHT + 0.04, 0.045);
  const topFrame = new THREE.Mesh(frameHGeo, frameMat);
  topFrame.position.set(0, WEATHER_BOARD_HEIGHT / 2 + 0.004, 0.006);
  const bottomFrame = new THREE.Mesh(frameHGeo, frameMat);
  bottomFrame.position.set(0, -WEATHER_BOARD_HEIGHT / 2 - 0.004, 0.006);
  const leftFrame = new THREE.Mesh(frameVGeo, frameMat);
  leftFrame.position.set(-WEATHER_BOARD_WIDTH / 2 - 0.004, 0, 0.006);
  const rightFrame = new THREE.Mesh(frameVGeo, frameMat);
  rightFrame.position.set(WEATHER_BOARD_WIDTH / 2 + 0.004, 0, 0.006);
  group.add(topFrame, bottomFrame, leftFrame, rightFrame);

  const faceW = WEATHER_BOARD_WIDTH - 0.06;
  const faceH = WEATHER_BOARD_HEIGHT - 0.06;

  let canvas: HTMLCanvasElement | null = null;
  let texture: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = WEATHER_BOARD_CANVAS_W;
    canvas.height = WEATHER_BOARD_CANVAS_H;
    const ctx = canvas.getContext('2d');
    // Gambar awal: diperbarui lagi oleh `updateTerraceWeatherBoard` saat state pertama masuk.
    if (ctx) drawWeatherBoard(ctx, WEATHER_BOARD_CANVAS_W, WEATHER_BOARD_CANVAS_H, 1, 7);
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
  }

  const faceMat = texture
    ? new THREE.MeshBasicMaterial({ map: texture })
    : new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), faceMat);
  face.name = 'terrace-weather-board-face';
  face.position.set(0, 0, 0.021);
  group.add(face);

  parent.add(group);
  return { group, canvas, texture, lastDay: -1, lastHour: -1 };
}

/**
 * Perbarui papan prakiraan cuaca dari `state.day` & `state.timeOfDay`.
 * Teks & ikon hanya digambar ulang saat jam in-game (blok jam) atau hari
 * berubah — tanpa kerja maupun alokasi per frame saat jam masih sama.
 */
export function updateTerraceWeatherBoard(
  refs: TerraceWeatherBoardRefs | null,
  day: number,
  hour: number,
  currentWeather?: WeatherId,
  extremeRain = false
): void {
  if (!refs) return;
  const safeDay = Math.max(1, Math.floor(Number.isFinite(day) ? day : 1));
  const safeHour = Math.floor((((Number.isFinite(hour) ? hour : 0) % 24) + 24) % 24);
  if (safeDay === refs.lastDay && safeHour === refs.lastHour && currentWeather === refs.lastWeather && extremeRain === refs.lastExtremeRain) return;
  refs.lastDay = safeDay;
  refs.lastHour = safeHour;
  refs.lastWeather = currentWeather;
  refs.lastExtremeRain = extremeRain;
  if (!refs.canvas || !refs.texture) return;
  const ctx = refs.canvas.getContext('2d');
  if (!ctx) return;
  drawWeatherBoard(ctx, refs.canvas.width, refs.canvas.height, safeDay, safeHour, currentWeather, extremeRain);
  refs.texture.needsUpdate = true;
}
