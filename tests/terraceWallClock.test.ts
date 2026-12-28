import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { YARD_DECOR_CATALOG } from '../src/data/data.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { renderRenovasiApp } from '../src/ui/phone/shopTab.ts';
import { sfx } from '../src/audio/index.ts';
import {
  buildTerraceWallClock,
  computeWallClockTickSoundVolume,
  computeWallClockTickVolume,
  isPlayerNearTerraceWallClock,
  isWallClockTickNightHour,
  normalizeClockHour,
  updateTerraceWallClock,
  wallClockHourAngle,
  wallClockMinuteAngle,
  wallClockMinuteOfDay,
  WALL_CLOCK_DEPTH,
  WALL_CLOCK_TICK_NIGHT_VOLUME,
  WALL_CLOCK_TICK_RANGE,
  WALL_CLOCK_X,
  WALL_CLOCK_Y,
  WALL_CLOCK_Z,
} from '../src/world/terraceWallClock.ts';

const TAU = Math.PI * 2;

function yardDecorButtonHtml(html: string, id: string): string {
  const start = html.indexOf(`<button data-yard-decor="${id}"`);
  assert.ok(start >= 0, `tombol dekor ${id} ada di kartu Toko`);
  const end = html.indexOf('</button>', start);
  assert.ok(end >= 0, `tombol dekor ${id} tertutup rapi`);
  return html.slice(start, end + '</button>'.length);
}

test('jarum jam & menit mengikuti jam in-game 0–24', () => {
  assert.equal(normalizeClockHour(0), 0);
  assert.equal(normalizeClockHour(12), 12);
  assert.equal(normalizeClockHour(24), 0);
  assert.equal(normalizeClockHour(-6), 18);
  assert.equal(normalizeClockHour(26.5), 2.5);

  assert.equal(wallClockMinuteOfDay(0), 0);
  assert.equal(wallClockMinuteOfDay(12), 720);
  assert.equal(wallClockMinuteOfDay(24), 0);
  assert.equal(wallClockMinuteOfDay(-0.5), 1410);

  // Satu putaran penuh jarum jam per 24 jam in-game (angka 0 di atas, searah jarum jam).
  assert.ok(Math.abs(wallClockHourAngle(0)) < 1e-9);
  assert.ok(Math.abs(wallClockHourAngle(6) - TAU / 4) < 1e-9);
  assert.ok(Math.abs(wallClockHourAngle(12) - TAU / 2) < 1e-9);
  assert.ok(Math.abs(wallClockHourAngle(18) - (TAU * 3) / 4) < 1e-9);
  assert.ok(Math.abs(wallClockHourAngle(24)) < 1e-9);
  assert.ok(wallClockHourAngle(23.5) > wallClockHourAngle(18));
  assert.ok(wallClockHourAngle(0.5) > 0);

  // Jarum menit: satu putaran per jam in-game.
  assert.ok(Math.abs(wallClockMinuteAngle(7)) < 1e-9);
  assert.ok(Math.abs(wallClockMinuteAngle(7.25) - TAU / 4) < 1e-9);
  assert.ok(Math.abs(wallClockMinuteAngle(7.5) - TAU / 2) < 1e-9);
  assert.ok(Math.abs(wallClockMinuteAngle(7 + 59 / 60) - (TAU * 59) / 60) < 1e-6);
  // Menit bergerak tiap menit in-game, jam ikut maju pelan.
  assert.ok(wallClockMinuteAngle(15.1) > wallClockMinuteAngle(15));
  assert.ok(wallClockHourAngle(15.1) > wallClockHourAngle(15));
});

test('jam dinding dibuat sekali di dinding teras & jarum hanya diputar saat menit berubah', () => {
  const scene = new THREE.Group();
  const refs = buildTerraceWallClock(scene);

  assert.equal(refs.group.parent, scene);
  assert.equal(refs.group.name, 'kos-terrace-wall-clock');
  assert.equal(refs.group.position.x, WALL_CLOCK_X);
  assert.equal(refs.group.position.y, WALL_CLOCK_Y);
  assert.equal(refs.group.position.z, WALL_CLOCK_Z);
  assert.equal(refs.group.visible, false, 'tersembunyi sebelum dibeli di Toko');
  assert.equal(refs.hourHand.parent, refs.group);
  assert.equal(refs.minuteHand.parent, refs.group);
  assert.equal(refs.hourHand.material, refs.handMat, 'kedua jarum berbagi satu material');
  assert.equal(refs.minuteHand.material, refs.handMat);
  assert.notEqual(refs.hourHand.geometry, refs.minuteHand.geometry);
  const face = refs.group.getObjectByName('terrace-wall-clock-face') as THREE.Mesh | undefined;
  assert.ok(face, 'dial jam ada di grup');
  assert.ok(face.position.z > WALL_CLOCK_DEPTH / 2, 'dial di depan casing');
  assert.ok(refs.hourHand.position.z > face.position.z, 'jarum di depan dial');
  assert.ok(refs.minuteHand.position.z > refs.hourHand.position.z, 'jarum menit di depan jarum jam');
  // Tanpa canvas (lingkungan node) dial tetap ada tapi tanpa tekstur.
  assert.equal(refs.faceTexture, null);
  assert.equal(refs.lastMinute, -1);

  // Sebelum dibeli: tetap tersembunyi & jarum belum diputar.
  updateTerraceWallClock(refs, 12, false);
  assert.equal(refs.group.visible, false);
  assert.equal(refs.lastMinute, -1);
  assert.equal(refs.hourHand.rotation.z, 0);

  // Sudah dibeli: jam muncul & jarum langsung diputar sesuai jam.
  updateTerraceWallClock(refs, 12, true);
  assert.equal(refs.group.visible, true);
  assert.equal(refs.lastMinute, 720);
  assert.ok(Math.abs(refs.hourHand.rotation.z + TAU / 2) < 1e-9, 'jam 12 menunjuk ke bawah');
  assert.ok(Math.abs(refs.minuteHand.rotation.z) < 1e-9, 'menit 0 menunjuk ke atas');

  // Menit in-game sama: jarum tidak diputar ulang (hemat kerja per frame).
  const hourZ = refs.hourHand.rotation.z;
  const minuteZ = refs.minuteHand.rotation.z;
  updateTerraceWallClock(refs, 12);
  assert.equal(refs.hourHand.rotation.z, hourZ);
  assert.equal(refs.minuteHand.rotation.z, minuteZ);
  updateTerraceWallClock(refs, 12 + 0.0007);
  assert.equal(refs.hourHand.rotation.z, hourZ, 'masih menit yang sama');
  assert.equal(refs.minuteHand.rotation.z, minuteZ);

  // Menit in-game berubah: jarum menit melompat satu menit, jarum jam maju sedikit.
  updateTerraceWallClock(refs, 12 + 5 / 60);
  assert.equal(refs.lastMinute, 725);
  assert.ok(Math.abs(refs.minuteHand.rotation.z + (TAU * 5) / 60) < 1e-6);
  assert.ok(refs.hourHand.rotation.z < hourZ, 'jarum jam maju searah jarum jam');
  assert.ok(Math.abs(refs.hourHand.rotation.z + wallClockHourAngle(12 + 5 / 60)) < 1e-9);
  assert.ok(Math.abs(hourZ + wallClockHourAngle(12)) < 1e-9);

  // Aman tanpa refs.
  updateTerraceWallClock(null, 3);
});

test('jam dinding dijual di Toko setelah seluruh Blok A & Blok B dibangun', () => {
  const item = YARD_DECOR_CATALOG.find((d) => d.id === 'jam_dinding');
  assert.ok(item, 'jam dinding ada di katalog dekor Toko');
  assert.ok(item.price > 0);
  assert.equal(item.unlockLevel, 1);
  assert.equal(item.requiredUpgrade, 'blok_b_lantai_2');
  assert.ok(item.name.length > 0 && item.description.length > 0);

  const st = createInitialState();
  st.money = 5_000_000;
  st.upgrades.blok_b_lantai_2 = false;
  const view = {
    shopCategory: 'dekor_cat' as const,
    shopRoomIdx: 0,
    renovasiFilter: 'taman' as const,
    showShopGuide: false,
  };
  const lockedHtml = renderRenovasiApp(st, view);
  assert.match(lockedHtml, /Syarat: Bangun Lantai 2 Blok B/);
  const lockedBtn = yardDecorButtonHtml(lockedHtml, 'jam_dinding');
  assert.match(lockedBtn, /disabled/);
  assert.match(lockedBtn, /Terkunci/);
  assert.doesNotMatch(lockedBtn, /Rp 60\.000/);

  st.upgrades.blok_b_lantai_2 = true;
  const unlockedBtn = yardDecorButtonHtml(renderRenovasiApp(st, view), 'jam_dinding');
  assert.doesNotMatch(unlockedBtn, /disabled/);
  assert.match(unlockedBtn, /Rp 60\.000/);

  // Sudah dibeli: kartu Toko berubah "Terpasang".
  st.yardDecor = { jam_dinding: true };
  const ownedBtn = yardDecorButtonHtml(renderRenovasiApp(st, view), 'jam_dinding');
  assert.match(ownedBtn, /Terpasang/);
  assert.match(ownedBtn, /disabled/);
});

test('detak jam: volume lebih pelan saat malam, berhenti saat hujan deras atau pemain menjauh', () => {
  // Jam malam 18.30–05.30, senada hiasan teras lainnya.
  assert.equal(isWallClockTickNightHour(12), false);
  assert.equal(isWallClockTickNightHour(18.4), false);
  assert.equal(isWallClockTickNightHour(18.5), true);
  assert.equal(isWallClockTickNightHour(23), true);
  assert.equal(isWallClockTickNightHour(4), true);
  assert.equal(isWallClockTickNightHour(5.4), true);
  assert.equal(isWallClockTickNightHour(5.5), false);
  assert.equal(isWallClockTickNightHour(-1), true);

  assert.equal(computeWallClockTickVolume(12), 1);
  assert.equal(computeWallClockTickVolume(21), WALL_CLOCK_TICK_NIGHT_VOLUME);
  assert.ok(computeWallClockTickVolume(21) < computeWallClockTickVolume(12));

  // Jarak dengar ±6 m (horizontal dari jam di teras).
  assert.equal(isPlayerNearTerraceWallClock(WALL_CLOCK_X, WALL_CLOCK_Z), true);
  assert.equal(isPlayerNearTerraceWallClock(WALL_CLOCK_X + WALL_CLOCK_TICK_RANGE, WALL_CLOCK_Z), true);
  assert.equal(isPlayerNearTerraceWallClock(WALL_CLOCK_X - WALL_CLOCK_TICK_RANGE, WALL_CLOCK_Z), true);
  assert.equal(isPlayerNearTerraceWallClock(WALL_CLOCK_X + WALL_CLOCK_TICK_RANGE + 0.01, WALL_CLOCK_Z), false);
  assert.equal(isPlayerNearTerraceWallClock(WALL_CLOCK_X, WALL_CLOCK_Z + WALL_CLOCK_TICK_RANGE + 0.5), false);
  assert.equal(isPlayerNearTerraceWallClock(Number.NaN, WALL_CLOCK_Z), false);
  assert.equal(isPlayerNearTerraceWallClock(WALL_CLOCK_X, Number.NaN), false);

  // Volume detak: 0 saat hujan deras atau pemain jauh; tetap berbunyi saat salju.
  assert.equal(computeWallClockTickSoundVolume(12, 'rain', WALL_CLOCK_X, WALL_CLOCK_Z), 0);
  assert.equal(computeWallClockTickSoundVolume(12, 'sunny', WALL_CLOCK_X + 9, WALL_CLOCK_Z), 0);
  assert.equal(computeWallClockTickSoundVolume(12, 'sunny', WALL_CLOCK_X, WALL_CLOCK_Z), 1);
  assert.equal(computeWallClockTickSoundVolume(21, 'cloudy', WALL_CLOCK_X, WALL_CLOCK_Z), WALL_CLOCK_TICK_NIGHT_VOLUME);
});

test('jam berdetak tepat satu kali per menit in-game hanya saat dimiliki & pemain dekat', () => {
  const scene = new THREE.Group();
  const refs = buildTerraceWallClock(scene);
  const nearX = WALL_CLOCK_X;
  const nearZ = WALL_CLOCK_Z;

  // Belum dibeli: tidak ada detak walau pemain dekat & menit berganti.
  assert.equal(updateTerraceWallClock(refs, 12, false, nearX, nearZ, 'sunny'), 0);
  for (let m = 1; m <= 10; m++) {
    assert.equal(updateTerraceWallClock(refs, 12 + m / 60, false, nearX, nearZ, 'sunny'), 0);
  }
  assert.equal(refs.lastMinute, -1);

  // Baru dibeli: sinkronisasi pertama hanya memutar jarum, belum berdetak.
  assert.equal(updateTerraceWallClock(refs, 12, true, nearX, nearZ, 'sunny'), 0);
  assert.equal(refs.lastMinute, 720);
  assert.equal(updateTerraceWallClock(refs, 12 + 0.0007, true, nearX, nearZ, 'sunny'), 0);

  // Menit berganti saat pemain dekat: tepat satu detak volume penuh (siang cerah).
  assert.equal(updateTerraceWallClock(refs, 12 + 1 / 60, true, nearX, nearZ, 'sunny'), 1);
  // Dipanggil lagi di menit yang sama: tidak berdetak lagi.
  assert.equal(updateTerraceWallClock(refs, 12 + 1 / 60 + 0.0007, true, nearX, nearZ, 'sunny'), 0);
  // Menit berikutnya berdetak lagi.
  assert.equal(updateTerraceWallClock(refs, 12 + 2 / 60, true, nearX, nearZ, 'sunny'), 1);

  // Pemain menjauh (> 6 m): menit berganti tanpa detak.
  const farX = WALL_CLOCK_X + WALL_CLOCK_TICK_RANGE + 0.2;
  assert.equal(updateTerraceWallClock(refs, 12 + 3 / 60, true, farX, nearZ, 'sunny'), 0);
  // Kembali dekat: berdetak lagi di menit berikutnya.
  assert.equal(updateTerraceWallClock(refs, 12 + 4 / 60, true, nearX, nearZ, 'sunny'), 1);

  // Hujan deras: detak berhenti.
  assert.equal(updateTerraceWallClock(refs, 12 + 5 / 60, true, nearX, nearZ, 'rain'), 0);
  // Salju bukan hujan deras: tetap berdetak.
  assert.equal(updateTerraceWallClock(refs, 12 + 6 / 60, true, nearX, nearZ, 'cloudy'), 1);

  // Malam: volume lebih pelan.
  assert.equal(
    updateTerraceWallClock(refs, 21, true, nearX, nearZ, 'sunny'),
    WALL_CLOCK_TICK_NIGHT_VOLUME
  );
  assert.equal(
    updateTerraceWallClock(refs, 21 + 1 / 60, true, nearX, nearZ, 'sunny'),
    WALL_CLOCK_TICK_NIGHT_VOLUME
  );
  // Lewat tengah malam tetap lebih pelan.
  assert.equal(
    updateTerraceWallClock(refs, 0.5, true, nearX, nearZ, 'sunny'),
    WALL_CLOCK_TICK_NIGHT_VOLUME
  );

  // Tanpa posisi pemain / refs null: aman & tidak berdetak.
  assert.equal(updateTerraceWallClock(refs, 12, true), 0);
  assert.equal(updateTerraceWallClock(null, 12, true, nearX, nearZ, 'sunny'), 0);

  // Aman dipanggil tanpa AudioContext (lingkungan tes node).
  sfx.playClockTick(1);
  sfx.playClockTick(0.4);
  sfx.playClockTick(0);
});

test('detak jam tersambung ke AudioCore lewat callback dunia & main', () => {
  const worldSrc = readFileSync(resolve('src/world/KosWorld.ts'), 'utf8');
  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  const effectsSrc = readFileSync(resolve('src/audio/effects.ts'), 'utf8');
  assert.ok(worldSrc.includes('public onClockTick'), 'KosWorld punya callback onClockTick');
  assert.match(worldSrc, /this\.onClockTick\?\.\(volume\)/, 'KosWorld memanggil onClockTick dengan volume');
  assert.match(
    mainSrc,
    /this\.world\.onClockTick\s*=\s*\(volume\)\s*=>\s*\{\s*sfx\.playClockTick\(volume\);/,
    'main menyambungkan onClockTick ke sfx.playClockTick'
  );
  assert.match(effectsSrc, /playClockTick\(volume = 1\)/, 'SoundEffects punya detak jam prosedural');
});
